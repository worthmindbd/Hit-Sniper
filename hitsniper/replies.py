"""Reply tracking over IMAP: finds replies from contacted leads and detects opt-outs."""
from __future__ import annotations

import email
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
        text = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
        if ctype == "text/plain":
            return text
        if ctype == "text/html" and not html:
            html = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", text, flags=re.S | re.I)
            html = re.sub(r"<br\s*/?>|</p>|</div>", "\n", html, flags=re.I)
            html = re.sub(r"<[^>]+>", " ", html)
    return html


def reply_text(body: str) -> str:
    """The new part of a reply: drop quoted lines and everything after 'On ... wrote:'."""
    out = []
    for line in body.splitlines():
        s = line.strip()
        if re.match(r"^(on .+wrote:|-----original message-----|from: .+|sent from my )", s, re.I):
            break
        if s.startswith(">"):
            continue
        out.append(s)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()


def is_opt_out(text: str) -> bool:
    first = text.strip().lower()[:400]
    return bool(OPT_OUT.search(first)) or re.fullmatch(r"(no|nope|no\.|stop)[.!]?", first.split("\n")[0].strip()) is not None


def fetch_messages(cfg: ImapCfg, since_days: int = 30, limit: int = 1000) -> list[dict]:
    """Blocking IMAP fetch (run in a thread). Returns recent messages with sender, recipients, subject and reply text."""
    since = (datetime.now(timezone.utc) - timedelta(days=since_days)).strftime("%d-%b-%Y")
    conn = imaplib.IMAP4_SSL(cfg.host, cfg.port, timeout=30) if cfg.port != 143 else imaplib.IMAP4(cfg.host, cfg.port, timeout=30)
    try:
        conn.login(cfg.username, cfg.password)
        status, _ = conn.select(f'"{cfg.folder}"', readonly=True)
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
                messages.append({
                    "from": (sender[0][1] if sender else "").lower(),
                    "to": [a.lower() for _, a in recipients if a],
                    "subject": _dec(msg.get("subject")),
                    "date": date,
                    "text": reply_text(_body_text(msg))[:2000],
                })
        return messages
    finally:
        try:
            conn.logout()
        except Exception:  # noqa: BLE001
            pass


def test_connection(cfg: ImapCfg) -> str:
    conn = imaplib.IMAP4_SSL(cfg.host, cfg.port, timeout=20) if cfg.port != 143 else imaplib.IMAP4(cfg.host, cfg.port, timeout=20)
    try:
        conn.login(cfg.username, cfg.password)
        status, data = conn.select(f'"{cfg.folder}"', readonly=True)
        if status != "OK":
            raise RuntimeError(f"Logged in, but can't open folder {cfg.folder!r}")
        return f"Connected — {int(data[0])} messages in {cfg.folder}"
    finally:
        try:
            conn.logout()
        except Exception:  # noqa: BLE001
            pass
