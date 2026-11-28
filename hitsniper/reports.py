"""CSV exports (results / emails / skipped)."""
from __future__ import annotations

import csv
import io

from . import db as S
from .db import DB

REASONS = {
    "no_form_no_email": "No contact form or email found",
    "unreachable": "Website didn't load",
    "blocked": "Blocked by bot protection",
    "no_solicitation": "Site says no solicitations",
    "suppressed": "On suppression list",
    "recently_contacted": "Contacted recently (cooldown)",
    "duplicate_in_csv": "Duplicate domain in CSV",
    "invalid_url": "Missing or invalid website",
    "not_approved": "Rejected in review",
    "form_not_found": "Form disappeared",
    "no_message_field": "Form has no message field",
    "unknown_required_fields": "Couldn't fill required fields",
    "captcha_required": "Captcha needs solving",
    "captcha_failed": "Captcha solving failed",
    "captcha_timeout": "Captcha not solved in time",
    "captcha_budget": "Captcha budget used up",
    "submit_failed": "Submission rejected",
    "llm_error": "Message generation failed",
    "template_error": "Template placeholder missing or empty",
    "exception": "Unexpected error",
}

KINDS = ("results", "emails", "skipped")


def _csv(header: list[str], rows: list[dict]) -> str:
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=header, extrasaction="ignore")
    w.writeheader()
    w.writerows(rows)
    return buf.getvalue()


def export_csv(db: DB, cid: int, kind: str) -> str:
    leads = db.leads(cid)
    lead_cols: list[str] = []
    for l in leads:
        for k in l["data"]:
            if k not in lead_cols:
                lead_cols.append(k)

    def base(l: dict) -> dict:
        return {**l["data"], "row": l["row_num"], "domain": l["domain"] or "", "website": l["url"] or ""}

    if kind == "emails":
        rows = []
        for l in leads:
            for e in l["emails"]:
                rows.append({**base(l), "email": e["email"], "email_source": e["type"], "found_on": e["found_on"],
                             "deliverable": {True: "yes", False: "no"}.get(e.get("valid"), "unknown"),
                             "has_contact_form": "yes" if l["has_form"] else "no", "lead_status": l["status"],
                             "subject": l["subject"] if not l["has_form"] else "",
                             "message": l["message"] if not l["has_form"] else ""})
        return _csv(["row", "domain", "website", "email", "deliverable", "email_source", "found_on", "has_contact_form",
                     "lead_status", "subject", "message", *lead_cols], rows)

    if kind == "skipped":
        rows = [{**base(l), "reason": l["reason"], "reason_text": REASONS.get(l["reason"], l["reason"]),
                 "detail": l["detail"]} for l in leads if l["status"] == S.SKIPPED]
        return _csv(["row", "domain", "website", "reason", "reason_text", "detail", *lead_cols], rows)

    rows = [{**base(l), "status": l["status"], "reason": REASONS.get(l["reason"], l["reason"]), "detail": l["detail"],
             "contact_url": l["contact_url"], "emails": "; ".join(e["email"] for e in l["emails"]),
             "captcha": l["captcha"], "captcha_cost": f"{l['captcha_cost']:.4f}" if l["captcha_cost"] else "",
             "sent_at": l["sent_at"] or "", "replied_at": l["replied_at"] or "", "reply_from": l["reply_from"],
             "opted_out": "yes" if l["opted_out"] else "", "subject": l["subject"], "message": l["message"]}
            for l in leads]
    return _csv(["row", "domain", "website", "status", "reason", "detail", "contact_url", "emails", "captcha",
                 "captcha_cost", "sent_at", "replied_at", "reply_from", "opted_out", "subject", "message", *lead_cols], rows)
