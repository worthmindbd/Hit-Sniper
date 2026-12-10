"""Typed settings. Global settings and per-campaign settings are stored in SQLite and edited from the UI.

Secrets (API keys, passwords) fall back to environment variables / .env when left empty.
"""
from __future__ import annotations

import os
from typing import Literal

from pydantic import BaseModel, Field


class Sender(BaseModel):
    first_name: str = ""
    last_name: str = ""
    email: str = ""
    phone: str = ""
    company: str = ""
    website: str = ""
    job_title: str = ""
    city: str = ""
    country: str = ""

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()


class GeminiCfg(BaseModel):
    api_key: str = ""
    model: str = "gemini-flash-latest"
    temperature: float = Field(0.8, ge=0, le=2)


class CaptchaCfg(BaseModel):
    # off:      don't solve. Invisible captchas (reCAPTCHA v3, invisible v2, Turnstile) are still attempted —
    #           on a residential connection with a real browser they usually pass on their own.
    # manual:   like off, but visible challenges wait for you to solve them in the browser window (needs headed browser).
    # 2captcha: solve everything through the 2captcha API (for VPS / headless use).
    mode: Literal["off", "manual", "2captcha"] = "off"
    api_key: str = ""
    max_spend_usd: float = Field(5.0, ge=0)
    timeout_seconds: int = Field(180, ge=30, le=600)
    manual_wait_seconds: int = Field(120, ge=15, le=900)


class ProxyCfg(BaseModel):
    enabled: bool = False
    server: str = ""
    username: str = ""
    password: str = ""
    default_country: str = "us"


class BrowserCfg(BaseModel):
    headless: bool = True
    concurrency: int = Field(3, ge=1, le=16)
    page_timeout_seconds: int = Field(30, ge=5, le=120)
    delay_min_seconds: float = Field(20, ge=0)
    delay_max_seconds: float = Field(60, ge=0)
    max_pages_per_site: int = Field(5, ge=1, le=15)
    screenshots: bool = True


class LimitsCfg(BaseModel):
    max_submissions_per_run: int = Field(50, ge=1)
    daily_cap: int = Field(100, ge=1)
    domain_cooldown_days: int = Field(90, ge=0)


class ComplianceCfg(BaseModel):
    skip_no_solicitation: bool = True
    auto_suppress_opt_outs: bool = True


class TrackingCfg(BaseModel):
    plus_addressing: bool = False   # you@x.com -> you+hs123@x.com per lead, to attribute replies
    utm: bool = True                # tag your website link in messages with utm_* parameters


class ImapCfg(BaseModel):
    enabled: bool = False
    host: str = ""
    port: int = 993
    username: str = ""
    password: str = ""
    folder: str = "INBOX"


class Settings(BaseModel):
    environment: Literal["local", "cloud"] = "local"
    sender: Sender = Sender()
    gemini: GeminiCfg = GeminiCfg()
    captcha: CaptchaCfg = CaptchaCfg()
    proxy: ProxyCfg = ProxyCfg()
    browser: BrowserCfg = BrowserCfg()
    limits: LimitsCfg = LimitsCfg()
    compliance: ComplianceCfg = ComplianceCfg()
    tracking: TrackingCfg = TrackingCfg()
    imap: ImapCfg = ImapCfg()


class Columns(BaseModel):
    website: str = ""
    company: str = ""
    first_name: str = ""
    country: str = ""


DEFAULT_TEMPLATE = """[[Hi|Hello]] {company} team,

I came across {domain} and had a quick idea for getting more enquiries from your website.
Would you be open to a free 5-minute video audit?

Best regards"""


class MessageCfg(BaseModel):
    mode: Literal["ai", "template"] = "ai"
    persona: str = ""
    offer: str = ""
    instructions: str = ""
    max_words: int = Field(120, ge=30, le=400)
    signature: str = ""
    template_subject: str = "Quick idea for {company}"
    template_body: str = DEFAULT_TEMPLATE
    generate_for_email_leads: bool = True
    require_approval: bool = True


class CampaignSettings(BaseModel):
    message: MessageCfg = MessageCfg()
    columns: Columns = Columns()


# ---------------------------------------------------------------- secrets
SECRETS = {
    ("gemini", "api_key"): "GEMINI_API_KEY",
    ("captcha", "api_key"): "TWOCAPTCHA_API_KEY",
    ("proxy", "password"): "PROXY_PASSWORD",
    ("imap", "password"): "IMAP_PASSWORD",
}
CLEAR = "__clear__"


def effective(s: Settings) -> Settings:
    """Settings with empty secrets filled from environment variables."""
    s = s.model_copy(deep=True)
    for (section, key), env in SECRETS.items():
        sub = getattr(s, section)
        if not getattr(sub, key) and os.environ.get(env):
            setattr(sub, key, os.environ[env])
    return s


def public(s: Settings) -> dict:
    """Settings for the UI: secrets blanked out, with a flag saying whether each one is set and where from."""
    data = s.model_dump()
    secrets = {}
    for (section, key), env in SECRETS.items():
        stored = data[section][key]
        data[section][key] = ""
        secrets[f"{section}.{key}"] = {
            "set": bool(stored or os.environ.get(env)),
            "source": "settings" if stored else ("env" if os.environ.get(env) else None),
            "hint": f"…{stored[-4:]}" if len(stored) > 8 else ("set" if stored else ""),
            "env": env,
        }
    data["_secrets"] = secrets
    return data


def merge(current: Settings, incoming: dict) -> Settings:
    """Apply a UI update. An empty secret keeps the stored value; '__clear__' removes it."""
    incoming = {k: v for k, v in incoming.items() if not k.startswith("_")}
    for (section, key), _ in SECRETS.items():
        sec = incoming.get(section)
        if isinstance(sec, dict) and key in sec:
            if sec[key] == "":
                sec[key] = getattr(getattr(current, section), key)
            elif sec[key] == CLEAR:
                sec[key] = ""
    merged = current.model_dump()
    for k, v in incoming.items():
        if isinstance(v, dict) and isinstance(merged.get(k), dict):
            merged[k].update(v)
        else:
            merged[k] = v
    return Settings.model_validate(merged)


def readiness(s: Settings) -> list[dict]:
    """Checks shown on the dashboard. Proxy/captcha only matter in cloud mode."""
    e = effective(s)
    cloud = s.environment == "cloud"
    checks = [
        {"key": "sender", "label": "Sender details", "ok": bool(e.sender.email and e.sender.first_name),
         "required": True, "hint": "Add your name and email in Settings → Sender"},
        {"key": "gemini", "label": "Gemini API key", "ok": bool(e.gemini.api_key),
         "required": False, "hint": "Needed for AI-written messages (template mode works without it)"},
        {"key": "captcha", "label": "Captcha solving",
         "ok": (e.captcha.mode == "2captcha" and bool(e.captcha.api_key)) if cloud
               else (e.captcha.mode != "2captcha" or bool(e.captcha.api_key)),
         "required": cloud,
         "hint": "On a VPS, set captcha mode to 2captcha and add an API key" if cloud else "Optional locally — invisible captchas usually pass on a home connection"},
        {"key": "proxy", "label": "Residential proxy",
         "ok": (e.proxy.enabled and bool(e.proxy.server)) if cloud else (not e.proxy.enabled or bool(e.proxy.server)),
         "required": cloud,
         "hint": "Datacenter IPs get blocked — add a residential proxy" if cloud else "Optional locally — your home IP is already residential"},
        {"key": "imap", "label": "Inbox (reply tracking)", "ok": bool(e.imap.enabled and e.imap.host and e.imap.password),
         "required": False, "hint": "Connect your inbox to detect replies and opt-outs automatically"},
    ]
    if cloud and not e.browser.headless:
        checks.append({"key": "headless", "label": "Headless browser", "ok": False, "required": True,
                       "hint": "A VPS has no screen — turn on headless mode"})
    return checks
