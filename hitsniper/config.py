"""Loads config.yaml (with ${ENV_VAR} expansion and .env support) into typed settings."""
from __future__ import annotations

import os
import re
from dataclasses import dataclass, field, fields, is_dataclass
from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv

_ENV = re.compile(r"\$\{([A-Za-z0-9_]+)\}")


def _expand(value: Any) -> Any:
    if isinstance(value, str):
        return _ENV.sub(lambda m: os.environ.get(m.group(1), ""), value)
    if isinstance(value, dict):
        return {k: _expand(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_expand(v) for v in value]
    return value


@dataclass
class Columns:
    """Which CSV column holds what. Leave blank to auto-detect."""
    website: str = ""
    company: str = ""
    first_name: str = ""
    country: str = ""


@dataclass
class Sender:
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


@dataclass
class Message:
    mode: str = "ai"  # "ai" or "template"
    persona: str = ""
    offer: str = ""
    instructions: str = ""
    max_words: int = 120
    signature: str = ""
    template_subject: str = "Quick question for {company}"
    template_body: str = ""
    generate_for_email_leads: bool = True


@dataclass
class Gemini:
    api_key: str = ""
    model: str = "gemini-flash-latest"
    temperature: float = 0.8


@dataclass
class Captcha:
    enabled: bool = False
    api_key: str = ""
    max_spend_usd: float = 5.0
    timeout_seconds: int = 180


@dataclass
class Proxy:
    enabled: bool = False
    server: str = ""
    username: str = ""
    password: str = ""
    default_country: str = "us"


@dataclass
class Browser:
    headless: bool = True
    concurrency: int = 3
    page_timeout_seconds: int = 30
    delay_between_leads: list[float] = field(default_factory=lambda: [10, 30])
    max_pages_per_site: int = 5
    screenshots: bool = True


@dataclass
class Limits:
    max_submissions_per_run: int = 50
    domain_cooldown_days: int = 90


@dataclass
class Compliance:
    suppression_file: str = "suppression.txt"
    skip_no_solicitation: bool = True


@dataclass
class Config:
    campaign: str = "default"
    leads_csv: str = "leads.csv"
    output_dir: str = "output"
    database: str = "hitsniper.db"
    columns: Columns = field(default_factory=Columns)
    sender: Sender = field(default_factory=Sender)
    message: Message = field(default_factory=Message)
    gemini: Gemini = field(default_factory=Gemini)
    captcha: Captcha = field(default_factory=Captcha)
    proxy: Proxy = field(default_factory=Proxy)
    browser: Browser = field(default_factory=Browser)
    limits: Limits = field(default_factory=Limits)
    compliance: Compliance = field(default_factory=Compliance)

    base_dir: Path = field(default_factory=Path.cwd)

    def path(self, p: str) -> Path:
        path = Path(p)
        return path if path.is_absolute() else self.base_dir / path

    @property
    def campaign_dir(self) -> Path:
        d = self.path(self.output_dir) / self.campaign
        d.mkdir(parents=True, exist_ok=True)
        return d


def _build(cls, data: dict | None):
    data = data or {}
    known = {f.name: f for f in fields(cls)}
    unknown = set(data) - set(known)
    if unknown:
        raise ValueError(f"Unknown setting(s) in [{cls.__name__.lower()}]: {', '.join(sorted(unknown))}")
    kwargs = {}
    for name, value in data.items():
        f = known[name]
        sub = f.default_factory() if callable(f.default_factory) else None  # type: ignore[misc]
        kwargs[name] = _build(type(sub), value) if is_dataclass(sub) and isinstance(value, dict) else value
    return cls(**kwargs)


def load_config(path: str | Path) -> Config:
    path = Path(path).resolve()
    if not path.exists():
        raise FileNotFoundError(f"Config not found: {path}. Copy config.example.yaml to config.yaml first.")
    load_dotenv(path.parent / ".env")
    raw = _expand(yaml.safe_load(path.read_text()) or {})
    cfg = _build(Config, raw)
    cfg.base_dir = path.parent
    cfg.campaign = re.sub(r"[^A-Za-z0-9_.-]+", "-", cfg.campaign).strip("-") or "default"
    if cfg.message.mode not in ("ai", "template"):
        raise ValueError("message.mode must be 'ai' or 'template'")
    return cfg
