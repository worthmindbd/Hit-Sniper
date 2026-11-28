"""SQLite storage: settings, campaigns, leads, jobs + logs, suppression list."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

from .settings import CampaignSettings, Settings

SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    settings    TEXT NOT NULL DEFAULT '{}',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS leads (
    id                INTEGER PRIMARY KEY,
    campaign_id       INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    row_num           INTEGER NOT NULL,
    domain            TEXT,
    url               TEXT,
    company           TEXT NOT NULL DEFAULT '',
    first_name        TEXT NOT NULL DEFAULT '',
    country           TEXT NOT NULL DEFAULT '',
    data              TEXT NOT NULL,
    status            TEXT NOT NULL DEFAULT 'pending',
    reason            TEXT NOT NULL DEFAULT '',
    detail            TEXT NOT NULL DEFAULT '',
    contact_url       TEXT NOT NULL DEFAULT '',
    has_form          INTEGER NOT NULL DEFAULT 0,
    emails            TEXT NOT NULL DEFAULT '[]',
    site_summary      TEXT NOT NULL DEFAULT '',
    subject           TEXT NOT NULL DEFAULT '',
    message           TEXT NOT NULL DEFAULT '',
    approved          INTEGER NOT NULL DEFAULT 0,
    captcha           TEXT NOT NULL DEFAULT '',
    captcha_cost      REAL NOT NULL DEFAULT 0,
    screenshot_filled TEXT NOT NULL DEFAULT '',
    screenshot_after  TEXT NOT NULL DEFAULT '',
    attempts          INTEGER NOT NULL DEFAULT 0,
    sent_at           TEXT,
    replied_at        TEXT,
    reply_from        TEXT NOT NULL DEFAULT '',
    reply_subject     TEXT NOT NULL DEFAULT '',
    reply_snippet     TEXT NOT NULL DEFAULT '',
    opted_out         INTEGER NOT NULL DEFAULT 0,
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL,
    UNIQUE (campaign_id, row_num)
);
CREATE INDEX IF NOT EXISTS idx_leads_campaign_status ON leads (campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_leads_domain ON leads (domain);
CREATE TABLE IF NOT EXISTS jobs (
    id           INTEGER PRIMARY KEY,
    campaign_id  INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    kind         TEXT NOT NULL,
    status       TEXT NOT NULL,
    params       TEXT NOT NULL DEFAULT '{}',
    stats        TEXT NOT NULL DEFAULT '{}',
    error        TEXT NOT NULL DEFAULT '',
    started_at   TEXT NOT NULL,
    finished_at  TEXT
);
CREATE TABLE IF NOT EXISTS job_logs (
    id       INTEGER PRIMARY KEY,
    job_id   INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    ts       TEXT NOT NULL,
    level    TEXT NOT NULL,
    domain   TEXT NOT NULL DEFAULT '',
    lead_id  INTEGER,
    message  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_job_logs_job ON job_logs (job_id, id);
CREATE TABLE IF NOT EXISTS suppression (
    value     TEXT PRIMARY KEY,
    source    TEXT NOT NULL DEFAULT 'manual',
    note      TEXT NOT NULL DEFAULT '',
    added_at  TEXT NOT NULL
);
"""

# Lead lifecycle
PENDING = "pending"                    # not visited yet
READY = "ready"                        # contact form found, message written, waiting to send
EMAIL_ONLY = "email_only"              # no form, but email address(es) collected
SKIPPED = "skipped"                    # nothing usable / excluded (see reason)
ERROR = "error"                        # prepare step crashed; can be retried
SENT = "sent"                          # form submitted, confirmation detected
SENT_UNCONFIRMED = "sent_unconfirmed"  # submitted, no error but no clear confirmation
FAILED = "failed"                      # submission failed; can be retried
STATUSES = [PENDING, READY, EMAIL_ONLY, SKIPPED, ERROR, SENT, SENT_UNCONFIRMED, FAILED]

LEAD_JSON = ("data", "emails")


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _lead(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    for k in LEAD_JSON:
        if k in d:
            d[k] = json.loads(d[k])
    for k in ("has_form", "approved", "opted_out"):
        if k in d:
            d[k] = bool(d[k])
    return d


class DB:
    def __init__(self, path: Path):
        self.conn = sqlite3.connect(path, check_same_thread=False, timeout=30)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(SCHEMA)

    def q(self, sql: str, args: Iterable = ()) -> list[sqlite3.Row]:
        return self.conn.execute(sql, list(args)).fetchall()

    def x(self, sql: str, args: Iterable = ()) -> sqlite3.Cursor:
        cur = self.conn.execute(sql, list(args))
        self.conn.commit()
        return cur

    # ---------------------------------------------------------------- settings
    def get_settings(self) -> Settings:
        row = self.q("SELECT value FROM settings WHERE key='global'")
        return Settings.model_validate_json(row[0][0]) if row else Settings()

    def save_settings(self, s: Settings) -> None:
        self.x("INSERT INTO settings (key, value) VALUES ('global', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
               [s.model_dump_json()])

    # ---------------------------------------------------------------- campaigns
    def create_campaign(self, name: str, settings: CampaignSettings | None = None) -> int:
        s = settings or CampaignSettings()
        cur = self.x("INSERT INTO campaigns (name, settings, created_at, updated_at) VALUES (?,?,?,?)",
                     [name, s.model_dump_json(), now(), now()])
        return int(cur.lastrowid)

    def campaign(self, cid: int) -> dict | None:
        rows = self.q("SELECT * FROM campaigns WHERE id=?", [cid])
        if not rows:
            return None
        d = dict(rows[0])
        d["settings"] = CampaignSettings.model_validate_json(d["settings"])
        return d

    def campaign_by_name(self, name: str) -> dict | None:
        rows = self.q("SELECT id FROM campaigns WHERE name=? ORDER BY id DESC LIMIT 1", [name])
        return self.campaign(rows[0][0]) if rows else None

    def campaigns(self) -> list[dict]:
        out = []
        for r in self.q("SELECT * FROM campaigns ORDER BY id DESC"):
            d = dict(r)
            d["settings"] = CampaignSettings.model_validate_json(d["settings"])
            out.append(d)
        return out

    def update_campaign(self, cid: int, name: str | None = None, settings: CampaignSettings | None = None) -> None:
        if name is not None:
            self.x("UPDATE campaigns SET name=?, updated_at=? WHERE id=?", [name, now(), cid])
        if settings is not None:
            self.x("UPDATE campaigns SET settings=?, updated_at=? WHERE id=?", [settings.model_dump_json(), now(), cid])

    def delete_campaign(self, cid: int) -> None:
        self.x("DELETE FROM campaigns WHERE id=?", [cid])

    # ---------------------------------------------------------------- leads
    def add_leads(self, cid: int, leads, cols: dict[str, str | None]) -> dict[str, int]:
        """Append leads to a campaign. Duplicate domains (within the campaign) and bad URLs are recorded as skipped."""
        start = (self.q("SELECT COALESCE(MAX(row_num), 0) FROM leads WHERE campaign_id=?", [cid])[0][0]) + 1
        seen = {r[0] for r in self.q("SELECT domain FROM leads WHERE campaign_id=? AND domain IS NOT NULL", [cid])}
        stats = {"added": 0, "duplicates": 0, "invalid": 0}
        ts = now()

        def col(lead, key):
            c = cols.get(key)
            return lead.data.get(c, "").strip() if c else ""

        for i, lead in enumerate(leads):
            status, reason = PENDING, ""
            if not lead.url:
                status, reason = SKIPPED, "invalid_url"
                stats["invalid"] += 1
            elif lead.domain in seen:
                status, reason = SKIPPED, "duplicate_in_csv"
                stats["duplicates"] += 1
            if lead.domain:
                seen.add(lead.domain)
            country = col(lead, "country")
            self.conn.execute(
                "INSERT INTO leads (campaign_id,row_num,domain,url,company,first_name,country,data,status,reason,created_at,updated_at)"
                " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                [cid, start + i, lead.domain, lead.url, col(lead, "company"), col(lead, "first_name"),
                 country.lower() if len(country) == 2 else "", json.dumps(lead.data), status, reason, ts, ts])
            stats["added"] += 1
        self.conn.commit()
        return stats

    def lead(self, lead_id: int) -> dict | None:
        rows = self.q("SELECT * FROM leads WHERE id=?", [lead_id])
        return _lead(rows[0]) if rows else None

    def leads(self, cid: int | None = None, statuses: list[str] | None = None, ids: list[int] | None = None,
              approved: bool | None = None, search: str = "", replied: bool | None = None,
              limit: int | None = None, offset: int = 0, light: bool = False) -> list[dict]:
        sql, args = self._lead_filter(cid, statuses, ids, approved, search, replied)
        cols = "*" if not light else ("id,campaign_id,row_num,domain,url,company,first_name,country,status,reason,detail,"
                                      "contact_url,has_form,emails,subject,approved,captcha,captcha_cost,attempts,"
                                      "sent_at,replied_at,opted_out,updated_at,'{}' AS data")
        sql = f"SELECT {cols} FROM leads WHERE {sql} ORDER BY row_num"
        if limit:
            sql += f" LIMIT {int(limit)} OFFSET {int(offset)}"
        return [_lead(r) for r in self.q(sql, args)]

    def count_leads(self, cid: int | None = None, statuses: list[str] | None = None, search: str = "",
                    replied: bool | None = None, approved: bool | None = None) -> int:
        sql, args = self._lead_filter(cid, statuses, None, approved, search, replied)
        return self.q(f"SELECT COUNT(*) FROM leads WHERE {sql}", args)[0][0]

    @staticmethod
    def _lead_filter(cid, statuses, ids, approved, search, replied):
        where, args = ["1=1"], []
        if cid is not None:
            where.append("campaign_id=?")
            args.append(cid)
        if statuses:
            where.append(f"status IN ({','.join('?' * len(statuses))})")
            args += statuses
        if ids:
            where.append(f"id IN ({','.join('?' * len(ids))})")
            args += ids
        if approved is not None:
            where.append("approved=?")
            args.append(int(approved))
        if replied is not None:
            where.append("replied_at IS NOT NULL" if replied else "replied_at IS NULL")
        if search:
            where.append("(domain LIKE ? OR company LIKE ? OR emails LIKE ? OR first_name LIKE ?)")
            args += [f"%{search}%"] * 4
        return " AND ".join(where), args

    def update_lead(self, lead_id: int, **fields: Any) -> None:
        for k in LEAD_JSON:
            if k in fields:
                fields[k] = json.dumps(fields[k])
        for k in ("has_form", "approved", "opted_out"):
            if k in fields:
                fields[k] = int(bool(fields[k]))
        fields["updated_at"] = now()
        cols = ", ".join(f"{k}=?" for k in fields)
        self.x(f"UPDATE leads SET {cols} WHERE id=?", [*fields.values(), lead_id])

    def recently_contacted(self, domain: str, days: int, exclude_id: int) -> bool:
        if days <= 0 or not domain:
            return False
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds")
        return bool(self.q("SELECT 1 FROM leads WHERE domain=? AND id<>? AND sent_at IS NOT NULL AND sent_at>=? LIMIT 1",
                           [domain, exclude_id, cutoff]))

    def sent_today(self) -> int:
        start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0).isoformat(timespec="seconds")
        return self.q("SELECT COUNT(*) FROM leads WHERE sent_at>=?", [start])[0][0]

    def captcha_spend(self, cid: int | None = None) -> float:
        if cid is None:
            return float(self.q("SELECT COALESCE(SUM(captcha_cost),0) FROM leads")[0][0])
        return float(self.q("SELECT COALESCE(SUM(captcha_cost),0) FROM leads WHERE campaign_id=?", [cid])[0][0])

    def stats(self, cid: int | None = None) -> dict:
        where, args = ("WHERE campaign_id=?", [cid]) if cid is not None else ("", [])
        counts = {s: 0 for s in STATUSES}
        for status, n in self.q(f"SELECT status, COUNT(*) FROM leads {where} GROUP BY status", args):
            counts[status] = n
        row = self.q(f"""SELECT COUNT(*),
                    SUM(has_form),
                    SUM(CASE WHEN emails<>'[]' THEN 1 ELSE 0 END),
                    SUM(CASE WHEN replied_at IS NOT NULL THEN 1 ELSE 0 END),
                    SUM(opted_out),
                    SUM(CASE WHEN status='ready' AND approved=1 THEN 1 ELSE 0 END),
                    COALESCE(SUM(captcha_cost), 0)
                 FROM leads {where}""", args)[0]
        email_total = sum(len(json.loads(r[0])) for r in self.q(f"SELECT emails FROM leads {where}", args))
        total = row[0] or 0
        sent = counts[SENT] + counts[SENT_UNCONFIRMED]
        return {
            "total": total, "by_status": counts, "forms_found": row[1] or 0, "with_email": row[2] or 0,
            "emails": email_total, "replied": row[3] or 0, "opted_out": row[4] or 0, "approved_ready": row[5] or 0,
            "captcha_spend": round(row[6] or 0, 4), "sent": sent,
            "processed": total - counts[PENDING],
            "reply_rate": round((row[3] or 0) / sent * 100, 1) if sent else 0.0,
        }

    def reason_counts(self, cid: int, status: str) -> dict[str, int]:
        return {r[0]: r[1] for r in self.q(
            "SELECT reason, COUNT(*) FROM leads WHERE campaign_id=? AND status=? GROUP BY reason ORDER BY 2 DESC", [cid, status])}

    def daily_activity(self, days: int = 14, cid: int | None = None) -> list[dict]:
        start = (datetime.now(timezone.utc) - timedelta(days=days - 1)).date()
        where, args = ("AND campaign_id=?", [cid]) if cid is not None else ("", [])
        sent = {r[0]: r[1] for r in self.q(
            f"SELECT substr(sent_at,1,10), COUNT(*) FROM leads WHERE sent_at>=? {where} GROUP BY 1", [start.isoformat(), *args])}
        replied = {r[0]: r[1] for r in self.q(
            f"SELECT substr(replied_at,1,10), COUNT(*) FROM leads WHERE replied_at>=? {where} GROUP BY 1", [start.isoformat(), *args])}
        out = []
        for i in range(days):
            d = (start + timedelta(days=i)).isoformat()
            out.append({"date": d, "sent": sent.get(d, 0), "replied": replied.get(d, 0)})
        return out

    # ---------------------------------------------------------------- jobs
    def create_job(self, kind: str, cid: int | None, params: dict) -> int:
        return int(self.x("INSERT INTO jobs (campaign_id, kind, status, params, started_at) VALUES (?,?,?,?,?)",
                          [cid, kind, "running", json.dumps(params), now()]).lastrowid)

    def finish_job(self, job_id: int, status: str, stats: dict, error: str = "") -> None:
        self.x("UPDATE jobs SET status=?, stats=?, error=?, finished_at=? WHERE id=?",
               [status, json.dumps(stats), error, now(), job_id])

    def update_job_stats(self, job_id: int, stats: dict) -> None:
        self.x("UPDATE jobs SET stats=? WHERE id=?", [json.dumps(stats), job_id])

    def job(self, job_id: int) -> dict | None:
        rows = self.q("SELECT j.*, c.name AS campaign_name FROM jobs j LEFT JOIN campaigns c ON c.id=j.campaign_id WHERE j.id=?", [job_id])
        return self._job(rows[0]) if rows else None

    def jobs(self, cid: int | None = None, limit: int = 50) -> list[dict]:
        where, args = ("WHERE j.campaign_id=?", [cid]) if cid is not None else ("", [])
        return [self._job(r) for r in self.q(
            f"SELECT j.*, c.name AS campaign_name FROM jobs j LEFT JOIN campaigns c ON c.id=j.campaign_id {where} ORDER BY j.id DESC LIMIT ?",
            [*args, limit])]

    @staticmethod
    def _job(r) -> dict:
        d = dict(r)
        d["params"] = json.loads(d["params"])
        d["stats"] = json.loads(d["stats"])
        return d

    def mark_stale_jobs(self) -> None:
        """Jobs left 'running' by a crashed/killed process."""
        self.x("UPDATE jobs SET status='interrupted', finished_at=? WHERE status='running'", [now()])

    def add_log(self, job_id: int, level: str, message: str, domain: str = "", lead_id: int | None = None) -> dict:
        ts = now()
        cur = self.x("INSERT INTO job_logs (job_id, ts, level, domain, lead_id, message) VALUES (?,?,?,?,?,?)",
                     [job_id, ts, level, domain, lead_id, message])
        return {"id": cur.lastrowid, "ts": ts, "level": level, "domain": domain, "lead_id": lead_id, "message": message}

    def logs(self, job_id: int, after: int = 0, limit: int = 2000) -> list[dict]:
        return [dict(r) for r in self.q(
            "SELECT id, ts, level, domain, lead_id, message FROM job_logs WHERE job_id=? AND id>? ORDER BY id LIMIT ?",
            [job_id, after, limit])]

    def lead_logs(self, lead_id: int, limit: int = 100) -> list[dict]:
        return [dict(r) for r in self.q(
            "SELECT l.id, l.ts, l.level, l.message, j.kind FROM job_logs l JOIN jobs j ON j.id=l.job_id WHERE l.lead_id=? ORDER BY l.id DESC LIMIT ?",
            [lead_id, limit])]

    # ---------------------------------------------------------------- suppression
    def suppression(self) -> list[dict]:
        return [dict(r) for r in self.q("SELECT * FROM suppression ORDER BY added_at DESC")]

    def suppressed_values(self) -> set[str]:
        return {r[0] for r in self.q("SELECT value FROM suppression")}

    def suppress(self, values: Iterable[str], source: str = "manual", note: str = "") -> int:
        n = 0
        for v in values:
            v = v.strip().lower().removeprefix("www.")
            if not v:
                continue
            cur = self.conn.execute("INSERT OR IGNORE INTO suppression (value, source, note, added_at) VALUES (?,?,?,?)",
                                    [v, source, note, now()])
            n += cur.rowcount
        self.conn.commit()
        return n

    def unsuppress(self, value: str) -> None:
        self.x("DELETE FROM suppression WHERE value=?", [value])
