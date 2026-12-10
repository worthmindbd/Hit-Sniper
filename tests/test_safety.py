"""Regression tests for the safety rails: no double sends, fresh checks at send time, reply/opt-out accuracy,
link tagging, templates, and the web server's request checks."""
import email
import importlib
import sqlite3
from datetime import UTC
from pathlib import Path

import pytest

from hitsniper import db as S
from hitsniper.db import DB
from hitsniper.leads import Lead, load_leads
from hitsniper.llm import foreign_contact_details
from hitsniper.replies import is_automated, own_address
from hitsniper.runner import Runner, TemplateError, echoes_our_message, render_template, tag_links, template_problems
from hitsniper.settings import CampaignSettings, Columns, Settings, merge

NO_COLS = {"company": None, "website": None, "first_name": None, "country": None}


class Collect:
    def __init__(self):
        self.lines = []

    def log(self, level, message, lead=None):
        self.lines.append((level, message))

    def progress(self, done, total, **counts):
        pass


def campaign(db, *domains, approval=True):
    cs = CampaignSettings()
    cs.message.mode = "template"
    cs.message.require_approval = approval
    cid = db.create_campaign("c", cs)
    db.add_leads(cid, [Lead(row_num=i, data={}, url=f"https://{d}", domain=d) for i, d in enumerate(domains, 2)], NO_COLS)
    return cid


# ------------------------------------------------------------------ links & templates
@pytest.mark.parametrize("website,text,expect", [
    ("x.com", "See https://x.com and more", "See https://x.com/?utm_"),       # used to become https://https://
    ("https://x.com", "See x.com and more", "See https://x.com/?utm_"),       # used to be left untagged
    ("https://x.com", "See https://www.x.com.", "See https://x.com/?utm_"),
    ("https://x.com", "Pricing: https://x.com/pricing", "Pricing: https://x.com/pricing"),  # other pages untouched
    ("https://x.com", "Mail me@x.com", "Mail me@x.com"),                      # not inside an email address
    ("https://x.com", "Visit notx.com", "Visit notx.com"),
])
def test_tag_links(website, text, expect):
    s = merge(Settings(), {"sender": {"website": website}})
    out = tag_links(text, s, "C", 7)
    assert out.startswith(expect), out
    assert "https://https://" not in out


def test_template_fallbacks_and_problems():
    lead = {"domain": "a.com", "company": "", "first_name": "", "data": {"City": ""}}
    assert render_template("Hi {first_name|there},", lead) == "Hi there,"
    assert render_template("Hi {first_name},", lead) == "Hi ,"
    problems = template_problems("Hi {first_name}, {Missing} {first_name|x} {company}", lead)
    assert len(problems) == 2 and "{Missing}" in problems[1] and "{first_name}" in problems[0]
    assert template_problems("[[Hi|Hello]] {first_name|there}", lead) == []


async def test_template_problem_stops_message(db):
    cid = campaign(db, "a.com")
    c = db.campaign(cid)
    c["settings"].message.template_body = "Hi {first_name},"
    with pytest.raises(TemplateError, match="first_name"):
        await Runner(db, Settings(), c, Collect()).write(db.leads(cid)[0], "")


# ------------------------------------------------------------------ no double sends
def test_reset_keeps_cooldown_and_daily_cap(db):
    cid = campaign(db, "a.com")
    lead = db.leads(cid)[0]
    db.update_lead(lead["id"], status=S.SENT, sent_at=S.now())
    db.record("send", lead)
    from hitsniper.server import _apply_action
    _apply_action(db, db.lead(lead["id"]), "reset")
    assert db.lead(lead["id"])["sent_at"] is None
    assert db.recently_contacted("a.com", 90)   # the reset lead itself still counts
    assert db.sent_today() == 1
    db.delete_campaign(cid)
    assert db.recently_contacted("a.com", 90) and db.sent_today() == 1


async def test_prepare_picked_leads_skips_sent(db):
    cid = campaign(db, "a.com")
    lead = db.leads(cid)[0]
    db.update_lead(lead["id"], status=S.SENT, sent_at=S.now())
    rep = Collect()
    await Runner(db, Settings(), db.campaign(cid), rep).prepare(lead_ids=[lead["id"]])
    assert db.lead(lead["id"])["status"] == S.SENT
    assert "Nothing to prepare" in rep.lines[-1][1]


async def test_send_picked_leads_requires_approval(db):
    cid = campaign(db, "a.com")
    lead = db.leads(cid)[0]
    db.update_lead(lead["id"], status=S.READY, has_form=True, contact_url="https://a.com", approved=False)
    rep = Collect()
    await Runner(db, Settings(), db.campaign(cid), rep).send(lead_ids=[lead["id"]])
    assert db.lead(lead["id"])["status"] == S.READY
    assert any("approve them first" in m for _, m in rep.lines)


@pytest.mark.parametrize("change,why", [
    ({"approved": False}, "no longer approved"),
    ({"status": S.SKIPPED, "reason": "not_approved"}, "status changed"),
])
async def test_send_rechecks_lead_at_send_time(db, change, why):
    """A run can last hours: a lead rejected or unapproved after it was queued must not go out."""
    cid = campaign(db, "a.com")
    lead = db.leads(cid)[0]
    db.update_lead(lead["id"], status=S.READY, has_form=True, approved=True)
    queued = db.lead(lead["id"])
    db.update_lead(lead["id"], **change)
    rep = Collect()
    await Runner(db, Settings(), db.campaign(cid), rep)._send_one(None, None, queued, dry_run=False)  # type: ignore[arg-type]
    assert why in rep.lines[-1][1] and db.lead(lead["id"])["sent_at"] is None


async def test_send_rechecks_suppression_at_send_time(db):
    cid = campaign(db, "a.com")
    lead = db.leads(cid)[0]
    db.update_lead(lead["id"], status=S.READY, has_form=True, approved=True)
    runner = Runner(db, Settings(), db.campaign(cid), Collect())
    db.suppress(["a.com"], "opt-out")   # e.g. an opt-out arrives mid-run
    await runner._send_one(None, None, db.lead(lead["id"]), dry_run=False)  # type: ignore[arg-type]
    assert db.lead(lead["id"])["reason"] == "suppressed"


async def test_stop_ends_pause_early():
    import asyncio
    import time
    runner = Runner.__new__(Runner)
    runner._stopped = asyncio.Event()
    asyncio.get_running_loop().call_later(0.05, runner._stopped.set)
    t = time.monotonic()
    await runner._sleep(30)
    assert time.monotonic() - t < 1


# ------------------------------------------------------------------ replies
def test_own_address_and_automated():
    assert own_address("Me+hs12@X.com") == own_address("me@x.com")
    assert own_address("j.doe@gmail.com") == own_address("jdoe+hs3@googlemail.com")
    assert own_address("someone@gmail.com") != own_address("me@gmail.com")

    def msg(headers="", ctype="text/plain"):
        return email.message_from_string(f"Content-Type: {ctype}\n{headers}\n\nbody")
    assert is_automated(msg("Auto-Submitted: auto-replied"), "info@a.com", "Re: hi", "")
    assert not is_automated(msg("Auto-Submitted: no"), "info@a.com", "Re: hi", "Sounds good")
    assert is_automated(msg(), "noreply@a.com", "Hello", "")
    assert is_automated(msg(), "info@a.com", "Automatic reply: Quick idea", "")
    assert is_automated(msg(), "info@a.com", "Thanks", "This is an automated confirmation of your message.")
    assert is_automated(msg("List-Unsubscribe: <mailto:u@a.com>"), "news@a.com", "Our offers", "")
    assert not is_automated(msg(), "owner@a.com", "Re: Quick idea", "Sure, call me Tuesday.")
    sent = "Hi Acme team,\n\nI came across acme.com and had a quick idea for getting more enquiries.\n\nBest"
    assert echoes_our_message("Thanks! You wrote: I came across acme.com and had a quick idea for getting more enquiries.", sent)
    assert not echoes_our_message("Sure, let's talk.", sent)


async def test_reply_filters(db, monkeypatch):
    cid = campaign(db, "acme.com", "beta.io", "gamma.dev")
    a, b, g = db.leads(cid)
    for l in (a, b, g):
        db.update_lead(l["id"], status=S.SENT, sent_at=S.now(), message="Hi, I came across your site and had a quick idea for you.")
    msgs = [
        # sender uses Gmail: replies from other Gmail users must still count
        {"from": "owner@gmail.com", "to": [f"me+hs{a['id']}@gmail.com"], "subject": "Re", "date": S.now(), "text": "Yes please"},
        # opt-out from a free-mail address: the address itself is suppressed too
        {"from": "boss@gmail.com", "to": [f"me+hs{b['id']}@gmail.com"], "subject": "Re", "date": S.now(), "text": "Remove me."},
        # the form's auto-confirmation is not a reply
        {"from": "wordpress@gamma.dev", "to": [f"me+hs{g['id']}@gmail.com"], "subject": "Thanks", "date": S.now(),
         "text": "Thanks for contacting us", "automated": True},
        # our own sent mail is ignored
        {"from": "me@gmail.com", "to": ["x@gamma.dev"], "subject": "Hi", "date": S.now(), "text": "hello"},
    ]
    monkeypatch.setattr("hitsniper.runner.fetch_messages", lambda cfg, days: msgs)
    s = merge(Settings(), {"sender": {"email": "me@gmail.com"},
                           "imap": {"enabled": True, "host": "h", "username": "u", "password": "p"}})
    await Runner(db, s, None, Collect()).check_replies()
    a, b, g = db.leads(cid)
    assert a["replied_at"] and b["opted_out"] and not g["replied_at"]
    assert {"beta.io", "boss@gmail.com"} <= db.suppressed_values()


# ------------------------------------------------------------------ prompt injection, CSV, DB
def test_foreign_links_rejected():
    own = "https://mine.test\nme@mine.test\ncalendly.com/jane/15"
    assert foreign_contact_details("See https://mine.test/x, calendly.com/jane/15 or me@mine.test", own) == []
    assert set(foreign_contact_details("Go to evil.com/win or mail a@evil.com", own)) == {"evil.com", "a@evil.com"}


def test_cp1252_csv(tmp_path: Path):
    f = tmp_path / "l.csv"
    f.write_bytes("website,company\nacme.com,Caf\xe9 M\xfcller\n".encode("cp1252"))
    leads, _ = load_leads(f, Columns())
    assert leads[0].data["company"] == "Café Müller"


def test_search_escapes_wildcards(db):
    cid = campaign(db, "a.com", "b_c.com")
    assert db.count_leads(cid, search="_") == 1
    assert db.count_leads(cid, search="%") == 0


def test_migration_backfills_history(tmp_path: Path):
    path = tmp_path / "old.db"
    DB(path)  # creates tables at user_version 1
    conn = sqlite3.connect(path)
    conn.executescript("DROP TABLE history; DROP TABLE sessions; PRAGMA user_version=0;"
                       "INSERT INTO campaigns (name, created_at, updated_at) VALUES ('x', '', '');"
                       f"INSERT INTO leads (campaign_id,row_num,domain,data,sent_at,captcha_cost,created_at,updated_at) "
                       f"VALUES (1,2,'old.com','{{}}','{S.now()}',0.5,'','{S.now()}');")
    conn.commit()
    conn.close()
    d = DB(path)
    assert d.recently_contacted("old.com", 30) and d.sent_today() == 1 and d.captcha_spend() == 0.5


# ------------------------------------------------------------------ web server request checks
@pytest.fixture
def server(tmp_path, monkeypatch):
    monkeypatch.setenv("HITSNIPER_DATA", str(tmp_path))
    import hitsniper.paths
    importlib.reload(hitsniper.paths)
    import hitsniper.server
    importlib.reload(hitsniper.server)
    return hitsniper.server


def test_host_and_origin_checks(server):
    from fastapi.testclient import TestClient
    with TestClient(server.app, base_url="http://attacker.example") as c:   # DNS rebinding
        assert c.get("/api/campaigns").status_code == 403
    with TestClient(server.app, base_url="http://localhost") as c:
        assert c.post("/api/campaigns", json={"name": "x"}, headers={"Origin": "https://evil.example"}).status_code == 403
        assert c.post("/api/campaigns", json={"name": "x"}, headers={"Origin": "http://localhost:5173"}).status_code == 200
        assert c.post("/api/campaigns", json={"name": "y"}).status_code == 200   # CLI/curl: no Origin


async def test_empty_lead_ids_targets_nothing(db):
    cid = campaign(db, "a.com", "b.com", approval=False)
    a, b = db.leads(cid)
    db.update_lead(a["id"], status=S.READY, has_form=True, contact_url="https://a.com", approved=True)
    assert db.leads(cid, ids=[]) == []
    rep = Collect()
    await Runner(db, Settings(), db.campaign(cid), rep).prepare(lead_ids=[])
    assert db.lead(b["id"])["status"] == S.PENDING
    await Runner(db, Settings(), db.campaign(cid), rep).send(lead_ids=[])
    assert db.lead(a["id"])["status"] == S.READY and db.lead(a["id"])["sent_at"] is None


async def test_check_replies_ignores_uncontacted_and_old_mail(db, monkeypatch):
    from datetime import datetime, timedelta
    cid = campaign(db, "ready.com", "failed.com", "sent.com")
    ready, failed, sent = db.leads(cid)
    now_dt = datetime.now(UTC)
    sent_ts = now_dt.isoformat(timespec="seconds")
    old_ts = (now_dt - timedelta(days=5)).isoformat(timespec="seconds")
    db.update_lead(ready["id"], status=S.READY)
    db.update_lead(failed["id"], status=S.FAILED)
    db.update_lead(sent["id"], status=S.SENT, sent_at=sent_ts)
    msgs = [
        {"from": "owner@ready.com", "to": ["me@x.com"], "subject": "Hi", "date": sent_ts, "text": "No thanks"},
        {"from": "owner@failed.com", "to": ["me@x.com"], "subject": "Hi", "date": sent_ts, "text": "Interested"},
        {"from": "owner@sent.com", "to": ["me@x.com"], "subject": "Old thread", "date": old_ts, "text": "Old email"},
    ]
    monkeypatch.setattr("hitsniper.runner.fetch_messages", lambda cfg, days: msgs)
    s = merge(Settings(), {"sender": {"email": "me@x.com"},
                           "imap": {"enabled": True, "host": "h", "username": "u", "password": "p"}})
    await Runner(db, s, None, Collect()).check_replies()
    ready, failed, sent = db.leads(cid)
    assert not ready["replied_at"] and not failed["replied_at"] and not sent["replied_at"]
    assert "ready.com" not in db.suppressed_values()


def test_api_campaign_validation_and_404s(server):
    from fastapi.testclient import TestClient
    with TestClient(server.app, base_url="http://localhost") as c:
        cid = c.post("/api/campaigns", json={"name": "Valid"}).json()["id"]
        assert c.patch(f"/api/campaigns/{cid}", json={"name": "   "}).status_code == 422
        assert c.get("/api/campaigns/999999/leads").status_code == 404
        assert c.get("/api/campaigns/999999/review").status_code == 404
        assert c.post("/api/campaigns/999999/leads/bulk", json={"action": "approve"}).status_code == 404
        assert c.get("/api/campaigns/999999/emails").status_code == 404


def test_sessions_and_rate_limit(server, monkeypatch):
    from fastapi.testclient import TestClient
    monkeypatch.setenv("HITSNIPER_PASSWORD", "pw")
    with TestClient(server.app, base_url="http://localhost") as c:
        assert c.post("/api/auth/login", json={"password": "pw"}).status_code == 200
        token = c.cookies.get("hs_session")
        assert c.get("/api/campaigns").status_code == 200
        c.post("/api/auth/logout")
        c.cookies.set("hs_session", token)   # a copied cookie stops working after logout
        assert c.get("/api/campaigns").status_code == 401
        for _ in range(5):
            assert c.post("/api/auth/login", json={"password": "no"}).status_code == 401
        assert c.post("/api/auth/login", json={"password": "pw"}).status_code == 429


def _login(c, password: str, visitor: str) -> int:
    return c.post("/api/auth/login", json={"password": password}, headers={"X-Forwarded-For": visitor}).status_code


def test_login_limit_per_visitor_behind_trusted_proxy(server, monkeypatch):
    """Behind a reverse proxy every request comes from the proxy: one visitor's wrong guesses mustn't lock out
    the others. (TestClient connects from the address "testclient", standing in for the proxy here.)"""
    from fastapi.testclient import TestClient
    monkeypatch.setenv("HITSNIPER_PASSWORD", "pw")
    monkeypatch.setenv("HITSNIPER_TRUSTED_PROXIES", "testclient")
    with TestClient(server.app, base_url="http://localhost") as c:
        for _ in range(5):
            assert _login(c, "no", "1.1.1.1") == 401
        assert _login(c, "pw", "1.1.1.1") == 429       # the guesser is locked out
        assert _login(c, "pw", "2.2.2.2") == 200       # everyone else isn't
        # A client before the proxy can't pick its own address: the proxy appends the real one, and that counts.
        assert _login(c, "pw", "2.2.2.2, 1.1.1.1") == 429


def test_untrusted_forwarded_for_is_ignored(server, monkeypatch):
    """Without a trusted proxy, X-Forwarded-For is whatever the client wrote: changing it mustn't reset the limit."""
    from fastapi.testclient import TestClient
    monkeypatch.setenv("HITSNIPER_PASSWORD", "pw")
    with TestClient(server.app, base_url="http://localhost") as c:
        for i in range(5):
            assert _login(c, "no", f"10.0.0.{i}") == 401
        assert _login(c, "pw", "10.0.0.99") == 429


# ------------------------------------------------------------------ input validation
class _NoBrowser:
    def __init__(self, *_):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        pass


@pytest.mark.parametrize("limit", [-1, -2, 0, None])
async def test_send_limit_never_exceeds_daily_cap(db, monkeypatch, limit):
    """A negative limit used to slice from the end (todo[:-1]) and skip the daily cap."""
    cid = campaign(db, "a.com", "b.com", "c.com", approval=False)
    for lead in db.leads(cid):
        db.update_lead(lead["id"], status=S.READY, has_form=True, contact_url=lead["url"], approved=True)
    sent: list[int] = []

    async def fake_send(self, pool, solver, lead, dry_run, slot=None):
        sent.append(lead["id"])

    monkeypatch.setattr("hitsniper.runner.BrowserPool", _NoBrowser)
    monkeypatch.setattr(Runner, "_send_one", fake_send)
    s = merge(Settings(), {"limits": {"daily_cap": 1}, "browser": {"delay_min_seconds": 0, "delay_max_seconds": 0}})
    await Runner(db, s, db.campaign(cid), Collect()).send(limit=limit)
    assert len(sent) == 1


def test_api_rejects_bad_job_params_and_contact_urls(server):
    from fastapi.testclient import TestClient
    with TestClient(server.app, base_url="http://localhost") as c:
        cid = c.post("/api/campaigns", json={"name": "V"}).json()["id"]
        assert c.post(f"/api/campaigns/{cid}/jobs", json={"kind": "send", "limit": -1}).status_code == 422
        assert c.post(f"/api/campaigns/{cid}/jobs", json={"kind": "prepare", "since_days": 0}).status_code == 422
        assert c.post("/api/replies/check?since_days=100000").status_code == 422
        d = server.DB(server.db_path())
        d.add_leads(cid, [Lead(row_num=2, data={}, url="https://a.com", domain="a.com")], NO_COLS)
        lid = d.leads(cid)[0]["id"]
        for bad in ("javascript:alert(1)", "file:///etc/passwd", "a.com", ""):
            assert c.patch(f"/api/leads/{lid}", json={"contact_url": bad}).status_code == 422, bad
        assert c.patch(f"/api/leads/{lid}", json={"contact_url": "https://a.com/contact"}).status_code == 200
        # Only a message waiting to be sent can be approved (same rule as the "approve" action).
        assert c.patch(f"/api/leads/{lid}", json={"approved": True}).status_code == 409   # still pending
        d.update_lead(lid, status=S.READY, has_form=True)
        assert c.patch(f"/api/leads/{lid}", json={"approved": True}).json()["approved"] is True


def test_reply_body_with_unknown_charset():
    from hitsniper.replies import _body_text
    msg = email.message_from_string('Content-Type: text/plain; charset="x-unknown-8bit"\n\nNo thanks')
    assert _body_text(msg) == "No thanks"


def test_reply_html_entities_decoded():
    from hitsniper.replies import _body_text
    msg = email.message_from_string("Content-Type: text/html\n\n<p>Please&nbsp;remove me &amp; thanks</p>")
    assert "Please\xa0remove me & thanks" in _body_text(msg)
