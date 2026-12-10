"""Reply tracking over IMAP: finds replies from contacted leads and detects opt-outs."""
from __future__ import annotations

import email
import html as htmllib
import imaplib
import re
from datetime import datetime, timedelta, timezone
from email.header import decode_header, make_header
from email.utils import getaddresses, parsedate_to_datetime

from .settings import ImapCfg

PLUS_TAG = re.compile(r"\+hs(\d+)@", re.I)
OPT_OUT = re.compile(
    r"\b(unsubscribe|remove me|remove us|take me off|take us off|not interested|no thanks|no, thanks|"
    r"stop (emailing|contacting|messaging)|do not contact|don't contact|dont contact|please stop|opt out|opt-out)\b", re.I)

# Mail no person wrote: contact-form auto-confirmations, out-of-office, bounces, newsletters.
AUTO_SENDER = re.compile(r"^(no-?reply|do-?not-?reply|donotreply|mailer-daemon|postmaster|bounces?|notifications?|"
                         r"auto-?reply|autoresponder)([+.-]|@)", re.I)
AUTO_SUBJECT = re.compile(
    r"^\s*(auto(matic)?[ -]?(reply|response|answer)|autoreply|out of (the )?office|abwesenheit|r[ée]ponse automatique|"
    r"respuesta autom[áa]tica|delivery status notification|undeliver(able|ed)|mail delivery (failed|failure|subsystem)|"
    r"returned mail|failure notice)", re.I)
AUTO_BODY = re.compile(
    r"this is an? (automated|automatic|auto-generated)|do not reply to this (e-?mail|message)|"
    r"(automated|automatic) (reply|response|confirmation)|a copy of your (message|submission|enquiry|inquiry)", re.I)


def own_address(addr: str) -> str:
    """Comparable form of an address: lowercased, +tag removed (you+hs12@x.com → you@x.com), Gmail dots ignored."""
    addr = addr.strip().lower()
    if "@" not in addr:
        return ""
    local, dom = addr.rsplit("@", 1)
    local = local.split("+", 1)[0]
    if dom in ("gmail.com", "googlemail.com"):
        local, dom = local.replace(".", ""), "gmail.com"
    return f"{local}@{dom}"


def is_automated(msg: email.message.Message, sender: str, subject: str, text: str) -> bool:
    auto = (msg.get("auto-submitted") or "").strip().lower()
    if auto and auto != "no":
        return True
    if msg.get("x-autoreply") or msg.get("x-autorespond") or msg.get("list-id") or msg.get("list-unsubscribe"):
        return True
    if (msg.get("precedence") or "").strip().lower() in ("bulk", "junk", "list", "auto_reply"):
        return True
    if msg.get_content_type() == "multipart/report":  # delivery status / bounce
        return True
    return bool(AUTO_SENDER.match(sender) or AUTO_SUBJECT.match(subject) or AUTO_BODY.search(text[:600]))


def _dec(value: str | None) -> str:
    if not value:
        return ""
    try:
        return str(make_header(decode_header(value)))
    except Exception:  # noqa: BLE001
        return value


def _body_text(msg: email.message.Message) -> str:
    parts = msg.walk() if msg.is_multipart() else [msg]
    html = ""
    for part in parts:
        ctype = part.get_content_type()
        if part.get_content_disposition() == "attachment":
            continue
        try:
            payload = part.get_payload(decode=True)
        except Exception:  # noqa: BLE001
            continue
        if not payload:
            continue
        try:
            text = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
        except LookupError:  # a charset Python doesn't know (e.g. "unknown-8bit"): one bad mail mustn't stop the check
            text = payload.decode("utf-8", errors="replace")
        if ctype == "text/plain":
            return text
        if ctype == "text/html" and not html:
            html = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", text, flags=re.S | re.I)
            html = re.sub(r"<br\s*/?>|</p>|</div>", "\n", html, flags=re.I)
            html = htmllib.unescape(re.sub(r"<[^>]+>", " ", html))
    return html


def reply_text(body: str) -> str:
    """The new part of a reply: drop quoted lines and everything after 'On ... wrote:'."""
    lines = body.splitlines()
    out = []
    for i, line in enumerate(lines):
        s = line.strip()
        nxt = lines[i + 1].strip() if i + 1 < len(lines) else ""
        if re.match(r"^(on .+wrote:|-----original message-----|from: .+|sent from my )", s, re.I):
            break
        if re.match(r"^on .+", s, re.I) and re.match(r"^.*wrote:\s*$", nxt, re.I):
            break
        if s.startswith(">"):
            continue
        out.append(s)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()


def is_opt_out(text: str) -> bool:
    first = text.strip().lower()[:400]
    return bool(OPT_OUT.search(first)) or re.fullmatch(r"(no|nope|no\.|stop)[.!]?", first.split("\n")[0].strip()) is not None


def _mailbox(name: str) -> str:
    return '"' + name.replace("\\", "\\\\").replace('"', '\\"') + '"'


def _connect(cfg: ImapCfg, timeout: int) -> imaplib.IMAP4:
    """SSL, or on port 143 a plain connection upgraded with STARTTLS, so the password never travels unencrypted."""
    if cfg.port != 143:
        return imaplib.IMAP4_SSL(cfg.host, cfg.port, timeout=timeout)
    conn = imaplib.IMAP4(cfg.host, cfg.port, timeout=timeout)
    try:
        conn.starttls()
    except Exception as e:
        try:
            conn.shutdown()
        except Exception:  # noqa: BLE001
            pass
        raise RuntimeError(f"{cfg.host}:143 doesn't offer STARTTLS — use port 993 (SSL)") from e
    return conn


def fetch_messages(cfg: ImapCfg, since_days: int = 30, limit: int = 1000) -> list[dict]:
    """Blocking IMAP fetch (run in a thread). Returns recent messages with sender, recipients, subject and reply text."""
    since = (datetime.now(timezone.utc) - timedelta(days=since_days)).strftime("%d-%b-%Y")
    conn = _connect(cfg, 30)
    try:
        conn.login(cfg.username, cfg.password)
        status, _ = conn.select(_mailbox(cfg.folder), readonly=True)
        if status != "OK":
            raise RuntimeError(f"Can't open folder {cfg.folder!r}")
        _, data = conn.search(None, f"(SINCE {since})")
        ids = (data[0] or b"").split()[-limit:]
        messages = []
        for i in range(0, len(ids), 50):
            batch = b",".join(ids[i:i + 50]).decode()
            _, rows = conn.fetch(batch, "(BODY.PEEK[])")
            for row in rows:
                if not isinstance(row, tuple):
                    continue
                msg = email.message_from_bytes(row[1])
                recipients = getaddresses(msg.get_all("to", []) + msg.get_all("cc", []) +
                                          msg.get_all("delivered-to", []) + msg.get_all("x-original-to", []))
                sender = getaddresses(msg.get_all("from", []))
                try:
                    date = parsedate_to_datetime(msg.get("date")).astimezone(timezone.utc).isoformat(timespec="seconds")
                except Exception:  # noqa: BLE001
                    date = datetime.now(timezone.utc).isoformat(timespec="seconds")
                frm = (sender[0][1] if sender else "").lower()
                subject = _dec(msg.get("subject"))
                text = reply_text(_body_text(msg))[:2000]
                messages.append({
                    "from": frm,
                    "to": [a.lower() for _, a in recipients if a],
                    "subject": subject,
                    "date": date,
                    "text": text,
                    "automated": is_automated(msg, frm, subject, text),
                })
        return messages
    finally:
        try:
            conn.logout()
        except Exception:  # noqa: BLE001
            pass


def test_connection(cfg: ImapCfg) -> str:
    conn = _connect(cfg, 20)
    try:
        conn.login(cfg.username, cfg.password)
        status, data = conn.select(_mailbox(cfg.folder), readonly=True)
        if status != "OK":
            raise RuntimeError(f"Logged in, but can't open folder {cfg.folder!r}")
        return f"Connected — {int(data[0])} messages in {cfg.folder}"
    finally:
        try:
            conn.logout()
        except Exception:  # noqa: BLE001
            pass
