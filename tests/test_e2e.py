"""End-to-end against the local fake sites: prepare -> approve -> send, captcha detection, reply matching, API."""
import base64
import json

import pytest
from playwright.async_api import async_playwright

from hitsniper import db as S
from hitsniper.captcha import detect
from hitsniper.leads import Lead
from hitsniper.live import LiveHub
from hitsniper.runner import Runner
from hitsniper.settings import CampaignSettings, Settings, merge


class Collect:
    def __init__(self):
        self.lines = []

    def log(self, level, message, lead=None):
        self.lines.append((level, lead["domain"] if lead else "", message))

    def progress(self, done, total, **counts):
        pass


def make_campaign(db, port):
    cs = CampaignSettings()
    cs.message.mode = "template"
    cs.message.template_body = "Hi {company} team,\n\nSee https://mine.test\n\nBest"
    cid = db.create_campaign("e2e", cs)
    rows = [("s1", "Bright Plumbing", 1), ("s2", "Greenleaf", 2), ("s3", "Coming Soon", 3),
            ("s4", "Nova Dental", 4), ("s5", "Peak", 5)]
    leads = [Lead(row_num=i, data={"company": c}, url=f"http://127.0.0.{n}:{port}", domain=f"127.0.0.{n}")
             for i, (_, c, n) in enumerate(rows, start=2)]
    leads.append(Lead(row_num=9, data={"company": "Dup"}, url=f"http://127.0.0.1:{port}", domain="127.0.0.1"))
    db.add_leads(cid, leads, {"company": "company", "website": None, "first_name": None, "country": None})
    return cid


def settings():
    return merge(Settings(), {
        "sender": {"first_name": "Test", "last_name": "User", "email": "me@mine.test", "website": "https://mine.test"},
        "browser": {"delay_min_seconds": 0, "delay_max_seconds": 0, "page_timeout_seconds": 8, "concurrency": 3,
                    "screenshots": False},
        "tracking": {"plus_addressing": True},
    })


async def test_prepare_and_send(site, db):
    port, log = site
    cid = make_campaign(db, port)
    rep = Collect()
    hub = LiveHub()
    runner = Runner(db, settings(), db.campaign(cid), rep, live=hub, job_id=1)
    await runner.prepare()
    # live view: one slot per concurrent browser, screens captured, every lead accounted for
    assert len(hub.slots) == 3 and all(s.state == "idle" for s in hub.slots)
    assert sum(s.done for s in hub.slots) == 5  # 6 rows, one duplicate skipped at import
    assert any(s.frame_b64 and base64.b64decode(s.frame_b64)[:2] == b"\xff\xd8" for s in hub.slots)  # real JPEGs

    by_company = {l["company"]: l for l in db.leads(cid)}
    assert by_company["Bright Plumbing"]["status"] == S.READY
    assert by_company["Bright Plumbing"]["contact_url"].endswith("/contact.html")
    assert by_company["Nova Dental"]["status"] == S.READY          # form without a <form> tag
    assert by_company["Greenleaf"]["status"] == S.EMAIL_ONLY
    assert {e["email"] for e in by_company["Greenleaf"]["emails"]} == {
        "hello@greenleaf-landscaping.test", "sales@greenleaf-landscaping.test"}  # mailto + cloudflare-decoded; junk filtered
    assert by_company["Coming Soon"]["reason"] == "no_form_no_email"
    assert by_company["Peak"]["reason"] == "no_solicitation"
    assert by_company["Dup"]["reason"] == "duplicate_in_csv"

    # approval required by default: nothing goes out yet
    runner = Runner(db, settings(), db.campaign(cid), Collect())
    await runner.send()
    assert db.stats(cid)["sent"] == 0

    for l in db.leads(cid, [S.READY]):
        db.update_lead(l["id"], approved=True)
    log.write_text("")
    runner = Runner(db, settings(), db.campaign(cid), Collect())
    await runner.send()
    assert db.stats(cid)["by_status"][S.SENT] == 2

    posts = [json.loads(json.loads(line)["body"]) for line in log.read_text().splitlines()]
    cf7 = next(p for p in posts if "your-email" in p)
    lead_id = by_company["Bright Plumbing"]["id"]
    assert cf7["your-email"] == f"me+hs{lead_id}@mine.test"     # plus-addressing
    assert cf7["your-name"] == "Test User"
    assert cf7["hp_website"] == ""                              # honeypot untouched
    assert cf7["acceptance"] == "on" and "newsletter" not in cf7  # consent yes, newsletter no
    assert cf7["service"] == "other"                            # sensible dropdown choice
    assert "utm_content=lead" in cf7["your-message"]           # tagged link
    builder = next(p for p in posts if "fullname" in p)
    assert builder["fullname"] == "Test User"

    # cooldown: the same domain in another campaign is skipped
    cs2 = CampaignSettings()
    cs2.message.mode = "template"
    cid2 = db.create_campaign("second", cs2)
    db.add_leads(cid2, [Lead(row_num=2, data={}, url=f"http://127.0.0.1:{port}", domain="127.0.0.1")],
                 {"company": None, "website": None, "first_name": None, "country": None})
    r2 = Runner(db, settings(), db.campaign(cid2), Collect())
    await r2.prepare()
    assert db.leads(cid2)[0]["reason"] == "recently_contacted"


@pytest.mark.parametrize("html,kind,key", [
    ('<div class="g-recaptcha" data-sitekey="6Lc_v2" data-callback="ok"></div>', "recaptcha_v2", "6Lc_v2"),
    ('<script src="https://www.google.com/recaptcha/api.js?render=6Lc_v3"></script>', "recaptcha_v3", "6Lc_v3"),
    ('<div class="cf-turnstile" data-sitekey="0x4AAAAAAABBBBBB"></div>', "turnstile", "0x4AAAAAAABBBBBB"),
    ('<div class="h-captcha" data-sitekey="10000000-ffff"></div>', "hcaptcha", "10000000-ffff"),
])
async def test_captcha_detection(html, kind, key):
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        page = await b.new_page()
        await page.route("**/recaptcha/**", lambda r: r.abort())
        await page.set_content(html)
        info = await detect([page.main_frame])
        await b.close()
    assert info and info.type == kind and info.sitekey == key


async def test_reply_matching(db, monkeypatch):
    cid = db.create_campaign("replies", CampaignSettings())
    db.add_leads(cid, [Lead(row_num=2, data={}, url="https://acme.com", domain="acme.com"),
                       Lead(row_num=3, data={}, url="https://beta.io", domain="beta.io")],
                 {"company": None, "website": None, "first_name": None, "country": None})
    a, b = db.leads(cid)
    for l in (a, b):
        db.update_lead(l["id"], status=S.SENT, sent_at=S.now())
    msgs = [
        {"from": "owner@gmail.com", "to": [f"me+hs{a['id']}@mine.test"], "subject": "Re: hi", "date": S.now(),
         "text": "Sure, let's talk."},
        {"from": "info@beta.io", "to": ["me@mine.test"], "subject": "Re: hi", "date": S.now(), "text": "Not interested, remove me."},
    ]
    monkeypatch.setattr("hitsniper.runner.fetch_messages", lambda cfg, days: msgs)
    s = merge(settings(), {"imap": {"enabled": True, "host": "h", "username": "u", "password": "p"}})
    await Runner(db, s, None, Collect()).check_replies()
    a, b = db.leads(cid)
    assert a["replied_at"] and not a["opted_out"]
    assert b["replied_at"] and b["opted_out"]
    assert "beta.io" in db.suppressed_values()


def test_api_flow(tmp_path, monkeypatch):
    monkeypatch.setenv("HITSNIPER_DATA", str(tmp_path))
    import importlib

    import hitsniper.paths
    importlib.reload(hitsniper.paths)
    import hitsniper.server
    importlib.reload(hitsniper.server)
    from fastapi.testclient import TestClient

    with TestClient(hitsniper.server.app, base_url="http://localhost") as c:
        assert c.get("/api/auth/status").json() == {"required": False, "authenticated": True}
        cid = c.post("/api/campaigns", json={"name": "API"}).json()["id"]
        up = c.post(f"/api/campaigns/{cid}/upload", files={"file": ("l.csv", b"website,company\nacme.com,Acme\nacme.com,Again\n")}).json()
        assert up["detected"]["website"] == "website" and up["row_count"] == 2
        r = c.post(f"/api/campaigns/{cid}/import", json={"upload_id": up["upload_id"], "columns": {"website": "website", "company": "company"}}).json()
        assert r == {"added": 2, "duplicates": 1, "invalid": 0}
        leads = c.get(f"/api/campaigns/{cid}/leads?status=pending").json()
        assert leads["total"] == 1 and leads["items"][0]["company"] == "Acme"
        s = c.put("/api/settings", json={"gemini": {"api_key": "AIza-1234567890"}}).json()
        assert s["gemini"]["api_key"] == "" and s["_secrets"]["gemini.api_key"]["hint"] == "…7890"
        assert "text/csv" in c.get(f"/api/campaigns/{cid}/export/results.csv").headers["content-type"]
        assert c.get("/").status_code == 200

    monkeypatch.setenv("HITSNIPER_PASSWORD", "pw")
    with TestClient(hitsniper.server.app, base_url="http://localhost") as c:
        assert c.get("/api/campaigns").status_code == 401
        assert c.post("/api/auth/login", json={"password": "nope"}).status_code == 401
        assert c.post("/api/auth/login", json={"password": "pw"}).status_code == 200
        assert c.get("/api/campaigns").status_code == 200


def test_concurrency_recommendation():
    from hitsniper.resources import recommend
    laptop = {"cores_physical": 4, "cores_logical": 8, "ram_available_gb": 8.4}
    r = recommend(laptop)
    assert (r["recommended"], r["max"]) == (4, 8)
    low_mem = recommend({"cores_physical": 8, "cores_logical": 16, "ram_available_gb": 1.6})
    assert low_mem["recommended"] == 2 and low_mem["limit"] == "memory"
    assert recommend(laptop, headless=False)["recommended"] <= r["recommended"]


async def test_long_select_dedup_container_and_analytics_post():
    from hitsniper.forms import build_plan, find_form, submit_and_verify
    from hitsniper.settings import Sender

    opts = "".join(f'<option value="c{i}">Country {i}</option>' for i in range(60))
    html = f"""
    <div>
      <input type="email" name="email" required />
      <select name="country" required>
        <option value="">Select country</option>
        {opts}
        <option value="US">United States</option>
      </select>
      <textarea name="message" required></textarea>
      <textarea name="notes"></textarea>
      <button type="button" onclick="fetch('/g/collect', {{method: 'POST'}})">Send</button>
    </div>
    """
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        page = await b.new_page()
        await page.route("**/g/collect", lambda r: r.fulfill(status=204, body=""))
        await page.set_content(html)
        form = await find_form(page)
        assert form is not None
        plan = build_plan(form, Sender(email="a@b.com", country="US"), "Hi", "Hello there")
        assert any(v == "US" for v in plan.values.values())
        status, _ = await submit_and_verify(page, form, wait_s=1.5)
        await b.close()
    assert status == "failed"
