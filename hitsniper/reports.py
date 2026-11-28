"""CSV exports and the end-of-run summary."""
from __future__ import annotations

import csv
from pathlib import Path

from rich.console import Console
from rich.table import Table

from . import db as S
from .config import Config
from .db import DB

REASONS = {
    "no_form_no_email": "No contact form or email found",
    "unreachable": "Website didn't load",
    "blocked": "Blocked by bot protection",
    "no_solicitation": "Site says no solicitations",
    "suppressed": "On suppression list",
    "recently_contacted": "Contacted recently (cooldown)",
    "duplicate_in_csv": "Duplicate domain in CSV",
    "invalid_url": "Missing/invalid website",
    "not_approved": "Rejected in review",
}


def _write(path: Path, header: list[str], rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=header, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def export(cfg: Config, db: DB) -> dict[str, Path]:
    out = cfg.campaign_dir
    leads = db.leads(cfg.campaign)
    lead_cols: list[str] = []
    for l in leads:
        for k in l["data"]:
            if k not in lead_cols:
                lead_cols.append(k)

    def base(l: dict) -> dict:
        return {**l["data"], "row": l["row_num"], "domain": l["domain"], "website": l["url"]}

    # every collected email, one row per address
    email_rows = []
    for l in leads:
        for e in l["emails"]:
            email_rows.append({**base(l), "email": e["email"], "email_source": e["type"], "found_on": e["found_on"],
                               "has_contact_form": "yes" if l["has_form"] else "no", "lead_status": l["status"],
                               "subject": l["subject"] if not l["has_form"] else "",
                               "message": l["message"] if not l["has_form"] else ""})
    paths = {
        "emails": out / "emails.csv",
        "skipped": out / "skipped.csv",
        "results": out / "results.csv",
        "review": out / "review.csv",
    }
    _write(paths["emails"], ["row", "domain", "website", "email", "email_source", "found_on", "has_contact_form",
                             "lead_status", "subject", "message", *lead_cols], email_rows)

    skipped = [{**base(l), "reason": l["reason"], "reason_text": REASONS.get(l["reason"], l["reason"]),
                "detail": l["detail"]} for l in leads if l["status"] == S.SKIPPED]
    _write(paths["skipped"], ["row", "domain", "website", "reason", "reason_text", "detail", *lead_cols], skipped)

    results = [{**base(l), "status": l["status"], "reason": l["reason"], "detail": l["detail"],
                "contact_url": l["contact_url"], "emails": "; ".join(e["email"] for e in l["emails"]),
                "captcha": l["captcha"], "captcha_cost": f"{l['captcha_cost']:.4f}" if l["captcha_cost"] else "",
                "sent_at": l["sent_at"] or "", "subject": l["subject"], "message": l["message"],
                "screenshot": l["screenshot"]} for l in leads]
    _write(paths["results"], ["row", "domain", "website", "status", "reason", "detail", "contact_url", "emails",
                              "captcha", "captcha_cost", "sent_at", "subject", "message", "screenshot", *lead_cols],
           results)
    return paths


def write_review(cfg: Config, db: DB) -> Path | None:
    ready = db.leads(cfg.campaign, [S.READY])
    if not ready:
        return None
    path = cfg.campaign_dir / "review.csv"
    rows = [{"lead_id": l["id"], "approve": "yes", "domain": l["domain"], "contact_url": l["contact_url"],
             "subject": l["subject"], "message": l["message"]} for l in ready]
    _write(path, ["lead_id", "approve", "domain", "contact_url", "subject", "message"], rows)
    return path


def summary(cfg: Config, db: DB, console: Console) -> None:
    counts = db.counts(cfg.campaign)
    total = sum(counts.values())
    t = Table(title=f"Campaign: {cfg.campaign}", show_header=True, header_style="bold")
    t.add_column("Status")
    t.add_column("Leads", justify="right")
    labels = [
        (S.SENT, "Sent (confirmed)"), (S.SENT_UNCONFIRMED, "Sent (unconfirmed)"),
        (S.READY, "Ready to send (form found)"), (S.EMAIL_ONLY, "Email only (no form)"),
        (S.FAILED, "Failed"), (S.ERROR, "Error during prepare"), (S.PENDING, "Not visited yet"),
        (S.SKIPPED, "Skipped"),
    ]
    for key, label in labels:
        if counts.get(key):
            t.add_row(label, str(counts[key]))
    t.add_row("[bold]Total[/]", f"[bold]{total}[/]")
    console.print()
    console.print(t)

    for status, title in ((S.SKIPPED, "Skipped"), (S.FAILED, "Failed")):
        reasons = db.reason_counts(cfg.campaign, status)
        if reasons:
            rt = Table(title=f"{title} — by reason", show_header=False)
            for r, n in reasons.items():
                rt.add_row(REASONS.get(r, r), str(n))
            console.print(rt)

    emails = sum(len(l["emails"]) for l in db.leads(cfg.campaign))
    spend = db.captcha_spend(cfg.campaign)
    console.print(f"Emails collected: [bold]{emails}[/]" + (f"   Captcha spend: [bold]${spend:.3f}[/]" if spend else ""))
    paths = export(cfg, db)
    console.print(f"\nReports in [bold]{cfg.campaign_dir}[/]:")
    console.print(f"  results.csv  – every lead with status\n  emails.csv   – all collected email addresses\n"
                  f"  skipped.csv  – skipped leads with reason")
    if paths["review"].exists():
        console.print("  review.csv   – messages awaiting your approval")
