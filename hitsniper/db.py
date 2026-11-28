"""SQLite state: one row per lead per campaign, so runs can resume and never double-submit."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS leads (
    id            INTEGER PRIMARY KEY,
    campaign      TEXT NOT NULL,
    row_num       INTEGER NOT NULL,
    domain        TEXT,
    url           TEXT,
    data          TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'pending',
    reason        TEXT NOT NULL DEFAULT '',
    detail        TEXT NOT NULL DEFAULT '',
    contact_url   TEXT NOT NULL DEFAULT '',
    has_form      INTEGER NOT NULL DEFAULT 0,
    emails        TEXT NOT NULL DEFAULT '[]',
    site_summary  TEXT NOT NULL DEFAULT '',
    subject       TEXT NOT NULL DEFAULT '',
    message       TEXT NOT NULL DEFAULT '',
    captcha       TEXT NOT NULL DEFAULT '',
    captcha_cost  REAL NOT NULL DEFAULT 0,
    screenshot    TEXT NOT NULL DEFAULT '',
    attempts      INTEGER NOT NULL DEFAULT 0,
    sent_at       TEXT,
    updated_at    TEXT,
    UNIQUE (campaign, row_num)
);
CREATE INDEX IF NOT EXISTS idx_leads_domain ON leads (domain);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads (campaign, status);
"""

# Lead lifecycle
PENDING = "pending"          # not visited yet
READY = "ready"              # contact form found, message written, waiting to send
EMAIL_ONLY = "email_only"    # no form, but email address(es) collected
SKIPPED = "skipped"          # nothing usable / excluded (see reason)
ERROR = "error"              # prepare step crashed; retry with `prepare --retry`
SENT = "sent"                # form submitted, confirmation detected
SENT_UNCONFIRMED = "sent_unconfirmed"  # submitted, no error but no clear confirmation
FAILED = "failed"            # submission failed; retry with `send --retry-failed`


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class DB:
    def __init__(self, path: Path):
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(SCHEMA)

    def add_leads(self, campaign: str, leads) -> int:
        """Insert leads not yet in the DB. Returns number of new rows."""
        existing = {r["row_num"] for r in self.conn.execute(
            "SELECT row_num FROM leads WHERE campaign=?", (campaign,))}
        seen = {r["domain"] for r in self.conn.execute(
            "SELECT domain FROM leads WHERE campaign=? AND domain IS NOT NULL", (campaign,))}
        added = 0
        for lead in leads:
            if lead.row_num in existing:
                continue
            status, reason = PENDING, ""
            if not lead.url:
                status, reason = SKIPPED, "invalid_url"
            elif lead.domain in seen:
                status, reason = SKIPPED, "duplicate_in_csv"
            seen.add(lead.domain)
            self.conn.execute(
                "INSERT INTO leads (campaign,row_num,domain,url,data,status,reason,updated_at) VALUES (?,?,?,?,?,?,?,?)",
                (campaign, lead.row_num, lead.domain, lead.url, json.dumps(lead.data), status, reason, now()))
            added += 1
        self.conn.commit()
        return added

    def leads(self, campaign: str, statuses: list[str] | None = None) -> list[dict[str, Any]]:
        q, args = "SELECT * FROM leads WHERE campaign=?", [campaign]
        if statuses:
            q += f" AND status IN ({','.join('?' * len(statuses))})"
            args += statuses
        rows = self.conn.execute(q + " ORDER BY row_num", args).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["data"] = json.loads(d["data"])
            d["emails"] = json.loads(d["emails"])
            out.append(d)
        return out

    def update(self, lead_id: int, **fields: Any) -> None:
        if "emails" in fields:
            fields["emails"] = json.dumps(fields["emails"])
        fields["updated_at"] = now()
        cols = ", ".join(f"{k}=?" for k in fields)
        self.conn.execute(f"UPDATE leads SET {cols} WHERE id=?", [*fields.values(), lead_id])
        self.conn.commit()

    def recently_contacted(self, domain: str, days: int, exclude_id: int) -> bool:
        if days <= 0:
            return False
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds")
        row = self.conn.execute(
            "SELECT 1 FROM leads WHERE domain=? AND id<>? AND sent_at IS NOT NULL AND sent_at>=? LIMIT 1",
            (domain, exclude_id, cutoff)).fetchone()
        return row is not None

    def captcha_spend(self, campaign: str) -> float:
        row = self.conn.execute("SELECT COALESCE(SUM(captcha_cost),0) FROM leads WHERE campaign=?", (campaign,)).fetchone()
        return float(row[0])

    def counts(self, campaign: str) -> dict[str, int]:
        return {r[0]: r[1] for r in self.conn.execute(
            "SELECT status, COUNT(*) FROM leads WHERE campaign=? GROUP BY status", (campaign,))}

    def reason_counts(self, campaign: str, status: str) -> dict[str, int]:
        return {r[0]: r[1] for r in self.conn.execute(
            "SELECT reason, COUNT(*) FROM leads WHERE campaign=? AND status=? GROUP BY reason ORDER BY 2 DESC",
            (campaign, status))}
