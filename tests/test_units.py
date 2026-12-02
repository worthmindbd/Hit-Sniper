"""Fast unit tests: settings, CSV parsing, field classification, templates, tracking, replies."""
from pathlib import Path

from hitsniper.forms import classify
from hitsniper.leads import load_leads, normalize_url, preview
from hitsniper.replies import is_opt_out, reply_text
from hitsniper.runner import render_template, tag_links, tracked_sender
from hitsniper.settings import CLEAR, Columns, Settings, merge, public, readiness


def field(**kw):
    return {"type": "text", "tag": "input", "label": "", "name": "", "id": "", "placeholder": "", "autocomplete": "", **kw}


def test_classify_fields():
    cases = {
        ("Full name", "fullname"): "full_name",
        ("", "lname"): "last_name",
        ("First Name", ""): "first_name",
        ("Company name", ""): "company",
        ("Your name", "your-name"): "full_name",
        ("Phone number", ""): "phone",
        ("Number of employees", ""): "unknown",
        ("Subject", ""): "subject",
    }
    for (label, name), want in cases.items():
        assert classify(field(label=label, name=name)) == want, (label, name)
    assert classify(field(type="email")) == "email"
    assert classify(field(tag="textarea")) == "message"


def test_normalize_url():
    assert normalize_url("example.com") == "https://example.com"
    assert normalize_url("https://WWW.Example.com/about/") == "https://www.example.com"
    assert normalize_url("http://127.0.0.1:8765/") == "http://127.0.0.1:8765"
    assert normalize_url("ftp://example.com") is None
    assert normalize_url("not a url") is None
    assert normalize_url("") is None


def test_csv_detection(tmp_path: Path):
    f = tmp_path / "leads.csv"
    f.write_text("Company Name;Web Site;First Name\nAcme;acme.com;Jo\nBeta;;\n")
    p = preview(f)
    assert p["detected"]["website"] == "Web Site" and p["detected"]["company"] == "Company Name"
    leads, cols = load_leads(f, Columns())
    assert [l.domain for l in leads] == ["acme.com", None]


def test_settings_secrets_roundtrip(monkeypatch):
    s = merge(Settings(), {"gemini": {"api_key": "AIza-secret-1234"}})
    pub = public(s)
    assert pub["gemini"]["api_key"] == "" and pub["_secrets"]["gemini.api_key"]["set"]
    # empty value from the UI keeps the stored secret; __clear__ removes it
    assert merge(s, {"gemini": {"api_key": "", "model": "x"}}).gemini.api_key == "AIza-secret-1234"
    assert merge(s, {"gemini": {"api_key": CLEAR}}).gemini.api_key == ""
    monkeypatch.setenv("GEMINI_API_KEY", "from-env")
    assert public(Settings())["_secrets"]["gemini.api_key"]["source"] == "env"


def test_readiness_cloud_requires_proxy_and_captcha():
    s = Settings(environment="cloud")
    failing = {c["key"] for c in readiness(s) if c["required"] and not c["ok"]}
    assert {"proxy", "captcha"} <= failing
    local = {c["key"] for c in readiness(Settings()) if c["required"] and not c["ok"]}
    assert "proxy" not in local and "captcha" not in local


def test_template_and_tracking():
    lead = {"id": 7, "domain": "acme.com", "company": "Acme", "first_name": "", "data": {"City": "Austin"}}
    assert render_template("Hi {company} in {city} ({domain}) {missing}", lead) == "Hi Acme in Austin (acme.com) {missing}"
    assert render_template("[[Hi|Hi]] there", lead) == "Hi there"
    s = merge(Settings(), {"sender": {"email": "me@x.com", "website": "https://x.com"}, "tracking": {"plus_addressing": True}})
    assert tracked_sender(s.sender, s, 7).email == "me+hs7@x.com"
    tagged = tag_links("Visit https://x.com today", s, "Spring Push", 7)
    assert "https://x.com/?utm_source=outreach" in tagged and "utm_campaign=spring-push" in tagged and "utm_content=lead7" in tagged


def test_reply_parsing():
    body = "Sounds interesting, call me.\n\nOn Mon, Jan 1, Me wrote:\n> original"
    assert reply_text(body) == "Sounds interesting, call me."
    wrapped = "Yes, let's chat!\n\nOn Mon, Jan 1, 2026 at 10:00 AM Me <me@x.com>\nwrote:\nHi team, original message"
    assert reply_text(wrapped) == "Yes, let's chat!"
    assert is_opt_out("Please remove me from your list")
    assert is_opt_out("No.")
    assert not is_opt_out("No problem, let's talk Tuesday")
