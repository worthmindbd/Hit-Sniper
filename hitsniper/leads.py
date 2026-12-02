"""Reads the leads CSV and normalizes website URLs/domains."""
from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

from .settings import Columns

ALIASES = {
    "website": ["website", "url", "domain", "site", "web", "homepage", "company website",
                "company_website", "website url", "company url", "company domain", "web site"],
    "company": ["company", "company name", "company_name", "business", "business name",
                "organization", "organisation", "account name", "name"],
    "first_name": ["first name", "first_name", "firstname", "contact first name", "fname"],
    "country": ["country", "country code", "country_code", "company country"],
}


@dataclass
class Lead:
    row_num: int
    data: dict[str, str]
    url: str | None
    domain: str | None


def normalize_url(raw: str) -> str | None:
    raw = (raw or "").strip().strip("/")
    if not raw or " " in raw:
        return None
    if "://" not in raw:
        raw = "https://" + raw
    parsed = urlparse(raw)
    if parsed.scheme not in ("http", "https"):
        return None
    host = (parsed.hostname or "").lower()
    if "." not in host:
        return None
    try:
        port = f":{parsed.port}" if parsed.port else ""
    except ValueError:
        return None
    return f"{parsed.scheme}://{host}{port}"


def domain_of(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def _detect(headers: list[str], key: str, override: str) -> str | None:
    if override:
        if override not in headers:
            raise ValueError(f"Column '{override}' (columns.{key}) not found in CSV. Columns: {headers}")
        return override
    lower = {h.lower().strip(): h for h in headers}
    for alias in ALIASES[key]:
        if alias in lower:
            return lower[alias]
    return None


def resolve_columns(headers: list[str], columns: Columns) -> dict[str, str | None]:
    resolved = {k: _detect(headers, k, getattr(columns, k)) for k in ALIASES}
    if not resolved["website"]:
        raise ValueError(f"Couldn't find a website column in CSV. Set columns.website in config. Columns: {headers}")
    if resolved["company"] == resolved["website"]:
        resolved["company"] = None
    return resolved


def _encoding(path: Path) -> str:
    """UTF-8 when the file is valid UTF-8, otherwise Windows-1252 (what Excel on Windows saves "CSV" as)."""
    try:
        path.read_bytes().decode("utf-8")
        return "utf-8-sig"
    except UnicodeDecodeError:
        return "cp1252"


def _reader(fh):
    sample = fh.read(8192)
    fh.seek(0)
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel
    reader = csv.DictReader(fh, dialect=dialect)
    return reader, [h for h in (reader.fieldnames or []) if h]


def preview(path: Path, rows: int = 5) -> dict:
    """Headers, auto-detected column mapping and a few sample rows (for the upload screen)."""
    with path.open(newline="", encoding=_encoding(path), errors="replace") as fh:
        reader, headers = _reader(fh)
        sample, count = [], 0
        for row in reader:
            count += 1
            if len(sample) < rows:
                sample.append({k: (v or "") for k, v in row.items() if k})
    detected = {k: _detect(headers, k, "") for k in ALIASES}
    if detected["company"] == detected["website"]:
        detected["company"] = None
    return {"headers": headers, "detected": detected, "sample": sample, "row_count": count}


def load_leads(path: Path, columns: Columns) -> tuple[list[Lead], dict[str, str | None]]:
    with path.open(newline="", encoding=_encoding(path), errors="replace") as fh:
        reader, headers = _reader(fh)
        cols = resolve_columns(headers, columns)
        leads = []
        for i, row in enumerate(reader, start=2):  # row 1 is the header
            data = {k: (v or "").strip() for k, v in row.items() if k}
            url = normalize_url(data.get(cols["website"], ""))
            leads.append(Lead(row_num=i, data=data, url=url, domain=domain_of(url) if url else None))
    return leads, cols
