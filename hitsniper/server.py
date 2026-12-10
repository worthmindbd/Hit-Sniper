"""FastAPI server: JSON API for the web UI + serves the built frontend."""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import os
import secrets
import shutil
import time
import uuid
from contextlib import asynccontextmanager
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from urllib.parse import urlparse

from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, Field
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from . import db as S
from .db import DB
from .jobs import Busy, JobManager
from .leads import load_leads, preview
from .paths import WEB_DIST, data_dir, db_path, uploads_dir
from .reports import KINDS, REASONS, export_csv
from .settings import CampaignSettings, Columns, effective, merge, public, readiness

try:
    VERSION = version("hitsniper")
except PackageNotFoundError:  # running from a source checkout that isn't installed
    VERSION = "0.0.0"

MAX_UPLOAD_BYTES = 50 * 1024 * 1024
SESSION_DAYS = 30
LOGIN_ATTEMPTS, LOGIN_WINDOW_S = 5, 15 * 60
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
DEFAULT_TRUSTED_PROXIES = "127.0.0.1,::1"   # a reverse proxy on this machine

log = logging.getLogger("uvicorn.error")


# ------------------------------------------------------------------ client address behind a reverse proxy
def _trusted_proxies() -> str:
    return (os.environ.get("HITSNIPER_TRUSTED_PROXIES") or os.environ.get("FORWARDED_ALLOW_IPS")
            or DEFAULT_TRUSTED_PROXIES)


class ClientAddress:
    """Behind a reverse proxy every request arrives from the proxy's address, so the login limit would lock out
    every visitor at once. From a trusted proxy, the visitor's address is read from X-Forwarded-For instead (and
    the scheme from X-Forwarded-Proto). Anyone else's X-Forwarded-For is ignored: a client can write any value
    there, and believing it would let one person dodge the limit by changing it on each try."""

    def __init__(self, app) -> None:
        self.app = app
        self._trusted = ""
        self._proxy: ProxyHeadersMiddleware | None = None
        self._warned = False

    async def __call__(self, scope, receive, send) -> None:
        trusted = _trusted_proxies()
        if self._proxy is None or trusted != self._trusted:
            self._trusted, self._proxy = trusted, ProxyHeadersMiddleware(self.app, trusted_hosts=trusted)
        if scope["type"] == "http" and not self._warned:
            peer = (scope.get("client") or ("",))[0]
            if peer not in self._proxy.trusted_hosts and any(k == b"x-forwarded-for" for k, _ in scope["headers"]):
                self._warned = True
                log.warning("Requests from %s carry an X-Forwarded-For header, but that address isn't a trusted "
                            "proxy. If it's your reverse proxy, set HITSNIPER_TRUSTED_PROXIES=%s, or every visitor "
                            "shares one login limit.", peer, peer)
        await self._proxy(scope, receive, send)


# ------------------------------------------------------------------ auth (only when HITSNIPER_PASSWORD is set)
def _password() -> str:
    return os.environ.get("HITSNIPER_PASSWORD", "")


def _secret() -> bytes:
    f = data_dir() / ".session_secret"
    try:  # created owner-only from the start (write-then-chmod leaves it readable for a moment)
        fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        pass
    else:
        with os.fdopen(fd, "w") as fh:
            fh.write(secrets.token_hex(32))
    return f.read_bytes()


def _pw_hash() -> str:
    """Ties sessions to the current password: changing HITSNIPER_PASSWORD logs everyone out."""
    return hmac.new(_secret(), _password().encode(), hashlib.sha256).hexdigest()


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _authed(request: Request) -> bool:
    if not _password():
        return True
    token = request.cookies.get("hs_session", "")
    return bool(token) and request.app.state.db.session_valid(_token_hash(token), _pw_hash())


def _extra_hosts() -> set[str]:
    return {h.strip().lower() for h in os.environ.get("HITSNIPER_ALLOWED_HOSTS", "").split(",") if h.strip()}


def _hostname(value: str) -> str:
    return (urlparse(value if "//" in value else "//" + value).hostname or "").lower()


def _request_allowed(request: Request) -> str:
    """'' if the request may proceed, otherwise why not.

    Without a password the UI is only for this computer: other Host names are refused (stops DNS rebinding,
    where a website you visit points its own name at 127.0.0.1). With or without one, a browser request that
    changes something must come from the UI's own origin (stops other sites posting to it: CSRF)."""
    host = _hostname(request.headers.get("host", ""))
    # Behind a reverse proxy the public name arrives here. A cross-site page can't set this header.
    forwarded = {_hostname(h) for h in request.headers.get("x-forwarded-host", "").split(",") if h.strip()}
    allowed = _extra_hosts() | (LOCAL_HOSTS if not _password() else {host, *forwarded})
    if not _password() and host not in allowed:
        return f"Host {host!r} isn't allowed. Open the UI at http://localhost, or list the name in HITSNIPER_ALLOWED_HOSTS."
    origin = request.headers.get("origin")
    if request.method in UNSAFE_METHODS and origin and _hostname(origin) not in allowed:
        return "Cross-site request refused"
    return ""


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.db = DB(db_path())
    app.state.jobs = JobManager(app.state.db)
    yield


app = FastAPI(title="Hit-Sniper", version=VERSION, lifespan=lifespan)


@app.middleware("http")
async def auth_guard(request: Request, call_next):
    if problem := _request_allowed(request):
        return JSONResponse({"detail": problem}, status_code=403)
    path = request.url.path
    if path.startswith("/api/") and not path.startswith("/api/auth/") and not _authed(request):
        return JSONResponse({"detail": "Not logged in"}, status_code=401)
    return await call_next(request)


app.add_middleware(ClientAddress)  # added last, so it runs first: everything after it sees the visitor's address


def db(request: Request) -> DB:
    return request.app.state.db


def jobs(request: Request) -> JobManager:
    return request.app.state.jobs


def _campaign_or_404(d: DB, cid: int) -> dict:
    c = d.campaign(cid)
    if not c:
        raise HTTPException(404, "Campaign not found")
    return c


def _lead_or_404(d: DB, lead_id: int) -> dict:
    lead = d.lead(lead_id)
    if not lead:
        raise HTTPException(404, "Lead not found")
    return lead


# ------------------------------------------------------------------ auth routes
class Login(BaseModel):
    password: str


@app.get("/api/auth/status")
async def auth_status(request: Request):
    return {"required": bool(_password()), "authenticated": _authed(request)}


_failed_logins: dict[str, list[float]] = {}


@app.post("/api/auth/login")
async def login(body: Login, request: Request):
    if not _password():
        return {"ok": True}
    now_m = time.monotonic()
    if len(_failed_logins) > 500:
        for k in [k for k, ts in _failed_logins.items() if not any(now_m - t < LOGIN_WINDOW_S for t in ts)]:
            _failed_logins.pop(k, None)
    ip = request.client.host if request.client else "?"
    recent = [t for t in _failed_logins.get(ip, []) if now_m - t < LOGIN_WINDOW_S]
    if len(recent) >= LOGIN_ATTEMPTS:
        raise HTTPException(429, "Too many wrong passwords — wait 15 minutes and try again")
    if not hmac.compare_digest(body.password.encode(), _password().encode()):
        _failed_logins[ip] = [*recent, now_m]
        raise HTTPException(401, "Wrong password")
    _failed_logins.pop(ip, None)
    token = secrets.token_urlsafe(32)
    db(request).add_session(_token_hash(token), _pw_hash(), SESSION_DAYS)
    resp = JSONResponse({"ok": True})
    is_https = (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower() == "https"
    )
    resp.set_cookie("hs_session", token, httponly=True, samesite="lax", secure=is_https,
                    max_age=60 * 60 * 24 * SESSION_DAYS)
    return resp


@app.post("/api/auth/logout")
async def logout(request: Request):
    if token := request.cookies.get("hs_session"):
        db(request).delete_session(_token_hash(token))
    resp = JSONResponse({"ok": True})
    resp.delete_cookie("hs_session")
    return resp


# ------------------------------------------------------------------ system / dashboard
@app.get("/api/system")
async def system(request: Request):
    d = db(request)
    s = d.get_settings()
    return {
        "version": VERSION,
        "environment": s.environment,
        "checks": readiness(s),
        "job": jobs(request).snapshot(),
        "data_dir": str(data_dir()),
        "auth": bool(_password()),
        "sent_today": d.sent_today(),
        "daily_cap": s.limits.daily_cap,
    }


@app.get("/api/dashboard")
async def dashboard(request: Request):
    d = db(request)
    camps = []
    for c in d.campaigns():
        camps.append({"id": c["id"], "name": c["name"], "created_at": c["created_at"], "stats": d.stats(c["id"])})
    return {"stats": d.stats(), "activity": d.daily_activity(30), "campaigns": camps, "jobs": d.jobs(limit=8),
            "recent_leads": d.recent_leads(6)}


# ------------------------------------------------------------------ settings
@app.get("/api/settings")
async def get_settings(request: Request):
    return public(db(request).get_settings())


@app.put("/api/settings")
async def put_settings(request: Request):
    d = db(request)
    try:
        s = merge(d.get_settings(), await request.json())
    except Exception as e:  # noqa: BLE001 - pydantic validation errors
        raise HTTPException(422, str(e)) from e
    if s.browser.delay_max_seconds < s.browser.delay_min_seconds:
        raise HTTPException(422, "Max delay must be at least the min delay")
    d.save_settings(s)
    return public(s)


@app.post("/api/settings/test/{what}")
async def test_settings(what: str, request: Request):
    s = effective(db(request).get_settings())
    try:
        if what == "gemini":
            from .llm import Gemini
            await Gemini(s.gemini).ping()
            return {"ok": True, "message": f"Gemini is working ({s.gemini.model})"}
        if what == "captcha":
            from .captcha import TwoCaptcha
            if not s.captcha.api_key:
                return {"ok": False, "message": "No 2captcha API key set"}
            solver = TwoCaptcha(s.captcha.api_key)
            try:
                return {"ok": True, "message": f"2captcha balance: ${await solver.balance():.2f}"}
            finally:
                await solver.close()
        if what == "proxy":
            from .browser import BrowserPool
            if not s.proxy.enabled or not s.proxy.server:
                return {"ok": False, "message": "Proxy is disabled or has no server"}
            async with BrowserPool(s) as pool:
                ips = {}
                for label, use in (("direct", False), ("proxy", True)):
                    async with pool.context(use_proxy=use) as ctx:
                        page = await ctx.new_page()
                        await page.goto("https://api.ipify.org?format=json", timeout=30000)
                        ips[label] = json.loads(await page.inner_text("body"))["ip"]
            same = ips["direct"] == ips["proxy"]
            return {"ok": not same, "message": f"Proxy IP {ips['proxy']} (your IP {ips['direct']})"
                    + (" — proxy is NOT being used" if same else "")}
        if what == "imap":
            from .replies import test_connection
            if not (s.imap.host and s.imap.username and s.imap.password):
                return {"ok": False, "message": "Fill in host, username and password first"}
            return {"ok": True, "message": await asyncio.to_thread(test_connection, s.imap)}
        if what == "browser":
            from .browser import BrowserPool
            async with BrowserPool(s) as pool:
                async with pool.context(use_proxy=False) as ctx:
                    page = await ctx.new_page()
                    await page.set_content("<h1>ok</h1>")
            return {"ok": True, "message": "Browser launches correctly"}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "message": str(e).splitlines()[0][:300] if str(e) else type(e).__name__}
    raise HTTPException(404, "Unknown test")


# ------------------------------------------------------------------ campaigns
class CampaignIn(BaseModel):
    name: str
    copy_from: int | None = None


class CampaignPatch(BaseModel):
    name: str | None = None
    settings: CampaignSettings | None = None


def _campaign_out(d: DB, c: dict) -> dict:
    return {"id": c["id"], "name": c["name"], "created_at": c["created_at"], "updated_at": c["updated_at"],
            "settings": c["settings"].model_dump(), "stats": d.stats(c["id"])}


@app.get("/api/campaigns")
async def list_campaigns(request: Request):
    d = db(request)
    return [_campaign_out(d, c) for c in d.campaigns()]


@app.post("/api/campaigns")
async def create_campaign(body: CampaignIn, request: Request):
    d = db(request)
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "Name is required")
    source = d.campaign(body.copy_from) if body.copy_from else None
    settings = source["settings"] if source else None
    cid = d.create_campaign(name, settings)
    return _campaign_out(d, d.campaign(cid))


@app.get("/api/campaigns/{cid}")
async def get_campaign(cid: int, request: Request):
    d = db(request)
    c = _campaign_or_404(d, cid)
    out = _campaign_out(d, c)
    out["skip_reasons"] = [{"reason": r, "label": REASONS.get(r, r), "count": n} for r, n in d.reason_counts(cid, S.SKIPPED).items()]
    out["fail_reasons"] = [{"reason": r, "label": REASONS.get(r, r), "count": n} for r, n in d.reason_counts(cid, S.FAILED).items()]
    out["activity"] = d.daily_activity(14, cid)
    out["csv_columns"] = d.csv_columns(cid)
    return out


@app.patch("/api/campaigns/{cid}")
async def patch_campaign(cid: int, body: CampaignPatch, request: Request):
    d = db(request)
    _campaign_or_404(d, cid)
    name: str | None = None
    if body.name is not None:
        name = body.name.strip()
        if not name:
            raise HTTPException(422, "Name is required")
    d.update_campaign(cid, name, body.settings)
    return _campaign_out(d, d.campaign(cid))


@app.delete("/api/campaigns/{cid}")
async def delete_campaign(cid: int, request: Request):
    d = db(request)
    _campaign_or_404(d, cid)
    if (j := jobs(request).running()) and j.campaign_id == cid:
        raise HTTPException(409, "Stop the running job first")
    d.delete_campaign(cid)
    shutil.rmtree(data_dir() / "campaigns" / str(cid), ignore_errors=True)
    return {"ok": True}


# ------------------------------------------------------------------ CSV upload / import
@app.post("/api/campaigns/{cid}/upload")
async def upload_csv(cid: int, request: Request, file: UploadFile = File(...)):
    _campaign_or_404(db(request), cid)
    for old in uploads_dir().glob("*.csv"):  # uploads that were never imported
        if time.time() - old.stat().st_mtime > 24 * 3600:
            old.unlink(missing_ok=True)
    upload_id = uuid.uuid4().hex
    dest = uploads_dir() / f"{upload_id}.csv"
    size = 0
    with dest.open("wb") as fh:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_UPLOAD_BYTES:
                fh.close()
                dest.unlink(missing_ok=True)
                raise HTTPException(413, f"The file is larger than {MAX_UPLOAD_BYTES // 1024 // 1024} MB")
            fh.write(chunk)
    try:
        info = preview(dest)
    except Exception as e:  # noqa: BLE001
        dest.unlink(missing_ok=True)
        raise HTTPException(422, f"Couldn't read CSV: {e}") from e
    if not info["headers"]:
        dest.unlink(missing_ok=True)
        raise HTTPException(422, "The CSV has no header row")
    return {"upload_id": upload_id, "filename": file.filename, **info}


class ImportIn(BaseModel):
    upload_id: str
    columns: Columns


@app.post("/api/campaigns/{cid}/import")
async def import_csv(cid: int, body: ImportIn, request: Request):
    d = db(request)
    c = _campaign_or_404(d, cid)
    path = uploads_dir() / f"{Path(body.upload_id).name}.csv"
    if not path.exists():
        raise HTTPException(404, "Upload expired — please upload the file again")
    try:
        leads, cols = load_leads(path, body.columns)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    result = d.add_leads(cid, leads, cols)
    c["settings"].columns = Columns(**{k: v or "" for k, v in cols.items()})
    d.update_campaign(cid, settings=c["settings"])
    path.unlink(missing_ok=True)
    return result


# ------------------------------------------------------------------ leads
@app.get("/api/campaigns/{cid}/leads")
async def list_leads(cid: int, request: Request, status: str = "", q: str = "", page: int = 1, page_size: int = 50,
                     replied: bool | None = None, approved: bool | None = None):
    d = db(request)
    _campaign_or_404(d, cid)
    statuses = [s for s in status.split(",") if s] or None
    page_size = max(1, min(page_size, 500))
    total = d.count_leads(cid, statuses, q, replied, approved)
    items = d.leads(cid, statuses, search=q, replied=replied, approved=approved,
                    limit=page_size, offset=(max(page, 1) - 1) * page_size, light=True)
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@app.get("/api/campaigns/{cid}/review")
async def review_queue(cid: int, request: Request):
    d = db(request)
    _campaign_or_404(d, cid)
    return d.leads(cid, [S.READY])


@app.get("/api/leads/{lead_id}")
async def get_lead(lead_id: int, request: Request):
    d = db(request)
    lead = _lead_or_404(d, lead_id)
    lead["logs"] = d.lead_logs(lead_id)
    lead["reason_text"] = REASONS.get(lead["reason"], lead["reason"])
    lead["screenshot_filled"] = bool(lead["screenshot_filled"] and Path(lead["screenshot_filled"]).exists())
    lead["screenshot_after"] = bool(lead["screenshot_after"] and Path(lead["screenshot_after"]).exists())
    return lead


class LeadPatch(BaseModel):
    subject: str | None = None
    message: str | None = None
    approved: bool | None = None
    contact_url: str | None = None


def _web_url(url: str) -> bool:
    u = urlparse(url.strip())
    return u.scheme in ("http", "https") and bool(u.hostname)


@app.patch("/api/leads/{lead_id}")
async def patch_lead(lead_id: int, body: LeadPatch, request: Request):
    d = db(request)
    lead = _lead_or_404(d, lead_id)
    fields = body.model_dump(exclude_none=True)
    # The browser opens this address when sending, and the UI links to it: only web pages.
    if "contact_url" in fields and not _web_url(fields["contact_url"]):
        raise HTTPException(422, "The contact page must be an http(s):// address")
    # Same rule as the "approve" action: only a message waiting to be sent can be approved.
    if fields.get("approved") and lead["status"] not in (S.READY, S.FAILED):
        raise HTTPException(409, f"A {lead['status'].replace('_', ' ')} lead can't be approved")
    if fields:
        d.update_lead(lead_id, **fields)
    return await get_lead(lead_id, request)


class BulkAction(BaseModel):
    action: str
    ids: list[int] = []
    all_ready: bool = False


ACTIONS = {"approve", "unapprove", "reject", "retry", "reset", "mark_replied", "unmark_replied", "suppress", "unskip"}


def _apply_action(d: DB, lead: dict, action: str) -> None:
    lid = lead["id"]
    if action == "approve" and lead["status"] in (S.READY, S.FAILED):
        d.update_lead(lid, approved=True)
    elif action == "unapprove":
        d.update_lead(lid, approved=False)
    elif action == "reject" and lead["status"] in (S.READY, S.FAILED, S.EMAIL_ONLY, S.PENDING):
        d.update_lead(lid, status=S.SKIPPED, reason="not_approved", approved=False)
    elif action == "retry":
        if lead["status"] == S.FAILED or (lead["status"] == S.SKIPPED and lead["reason"] == "not_approved" and lead["has_form"]):
            d.update_lead(lid, status=S.READY, reason="", detail="")
        elif lead["status"] in (S.ERROR, S.SKIPPED):
            d.update_lead(lid, status=S.PENDING, reason="", detail="")
    elif action == "reset":
        d.update_lead(lid, status=S.PENDING, reason="", detail="", contact_url="", has_form=False, emails=[], subject="",
                      message="", approved=False, sent_at=None, screenshot_filled="", screenshot_after="")
    elif action == "mark_replied":
        d.update_lead(lid, replied_at=S.now(), reply_from=lead["reply_from"] or "marked manually")
    elif action == "unmark_replied":
        d.update_lead(lid, replied_at=None, reply_from="", reply_subject="", reply_snippet="", opted_out=False)
    elif action == "suppress":
        if lead["domain"]:
            d.suppress([lead["domain"]], source="manual", note=f"From campaign lead #{lid}")
        if lead["status"] in (S.PENDING, S.READY, S.EMAIL_ONLY, S.FAILED, S.ERROR):
            d.update_lead(lid, status=S.SKIPPED, reason="suppressed", approved=False)


@app.post("/api/leads/{lead_id}/action")
async def lead_action(lead_id: int, body: BulkAction, request: Request):
    d = db(request)
    if body.action not in ACTIONS:
        raise HTTPException(422, "Unknown action")
    _apply_action(d, _lead_or_404(d, lead_id), body.action)
    return await get_lead(lead_id, request)


@app.post("/api/campaigns/{cid}/leads/bulk")
async def bulk_action(cid: int, body: BulkAction, request: Request):
    d = db(request)
    _campaign_or_404(d, cid)
    if body.action not in ACTIONS:
        raise HTTPException(422, "Unknown action")
    leads = d.leads(cid, [S.READY]) if body.all_ready else d.leads(cid, ids=body.ids or [-1])
    for lead in leads:
        _apply_action(d, lead, body.action)
    return {"updated": len(leads)}


@app.get("/api/leads/{lead_id}/screenshot/{tag}")
async def screenshot(lead_id: int, tag: str, request: Request):
    lead = _lead_or_404(db(request), lead_id)
    path = lead.get(f"screenshot_{tag}") if tag in ("filled", "after") else None
    if not path or not Path(path).exists():
        raise HTTPException(404, "No screenshot")
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "no-cache"})


class PreviewIn(BaseModel):
    lead_id: int | None = None
    settings: CampaignSettings | None = None


@app.post("/api/campaigns/{cid}/preview-message")
async def preview_message(cid: int, body: PreviewIn, request: Request):
    """Write a sample message with the (possibly unsaved) campaign settings, for a real or a demo lead."""
    from .llm import LLMError
    from .runner import Runner, render_template, template_problems

    d = db(request)
    c = _campaign_or_404(d, cid)
    if body.settings:
        c = {**c, "settings": body.settings}
    lead = d.lead(body.lead_id) if body.lead_id else None
    if lead and lead["campaign_id"] != cid:
        lead = None
    if not lead:
        candidates = d.leads(cid, [S.READY, S.EMAIL_ONLY, S.SENT, S.SENT_UNCONFIRMED], limit=1)
        lead = candidates[0] if candidates else None
    demo = lead is None
    if demo:
        lead = {"id": 0, "domain": "brightplumbing.com", "company": "Bright Plumbing", "first_name": "", "data": {
            "company": "Bright Plumbing"}, "site_summary": "Title: Bright Plumbing – 24/7 emergency plumbers in Austin, TX\n"
            "Text: Family-run plumbers serving Austin since 1998. Water heaters, leak detection, drain cleaning."}
    m = c["settings"].message
    warnings: list[str] = []
    if m.mode == "template":
        # Show the result anyway, with what would make it fail for real leads.
        warnings = template_problems(m.template_subject + "\n" + m.template_body, lead)
        subject, message = render_template(m.template_subject, lead), render_template(m.template_body, lead)
    else:
        runner = Runner(d, d.get_settings(), c, reporter=None)  # type: ignore[arg-type]
        try:
            subject, message = await runner.write(lead, lead.get("site_summary", ""))
        except LLMError as e:
            raise HTTPException(422, str(e)) from e
    return {"subject": subject, "message": message, "lead": {"id": lead["id"], "domain": lead["domain"]}, "demo": demo,
            "warnings": warnings}


@app.get("/api/campaigns/{cid}/export/{kind}.csv")
async def export(cid: int, kind: str, request: Request):
    d = db(request)
    c = _campaign_or_404(d, cid)
    if kind not in KINDS:
        raise HTTPException(404)
    safe = "".join(ch if ch.isalnum() or ch in "-_" else "-" for ch in c["name"]).strip("-") or "campaign"
    return Response(export_csv(d, cid, kind), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{safe}-{kind}.csv"'})


@app.get("/api/campaigns/{cid}/emails")
async def campaign_emails(cid: int, request: Request, q: str = ""):
    d = db(request)
    _campaign_or_404(d, cid)
    out = []
    for l in d.leads(cid, search=q):
        for e in l["emails"]:
            out.append({**e, "lead_id": l["id"], "domain": l["domain"], "company": l["company"], "status": l["status"],
                        "has_form": l["has_form"], "replied": bool(l["replied_at"])})
    return out


# ------------------------------------------------------------------ jobs
class JobIn(BaseModel):
    kind: str
    limit: int | None = Field(None, ge=1)
    retry: bool = False
    retry_failed: bool = False
    lead_ids: list[int] | None = None
    since_days: int = Field(30, ge=1, le=365)


@app.post("/api/campaigns/{cid}/jobs")
async def start_job(cid: int, body: JobIn, request: Request):
    _campaign_or_404(db(request), cid)
    try:
        job_id = jobs(request).start(body.kind, cid, body.model_dump(exclude={"kind"}))
    except Busy as e:
        raise HTTPException(409, str(e)) from e
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    return db(request).job(job_id)


@app.post("/api/replies/check")
async def check_replies(request: Request, since_days: int = Query(30, ge=1, le=365)):
    try:
        job_id = jobs(request).start("check_replies", None, {"since_days": since_days})
    except Busy as e:
        raise HTTPException(409, str(e)) from e
    return db(request).job(job_id)


@app.get("/api/jobs")
async def list_jobs(request: Request, campaign_id: int | None = None, limit: int = 50):
    return db(request).jobs(campaign_id, limit)


@app.get("/api/jobs/current")
async def current_job(request: Request):
    return jobs(request).snapshot()


@app.get("/api/jobs/{job_id}")
async def get_job(job_id: int, request: Request, after: int = 0):
    d = db(request)
    job = d.job(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    running = jobs(request).running()
    if running and running.id == job_id:
        job["progress"] = running.progress
    job["logs"] = d.logs(job_id, after)
    return job


@app.post("/api/jobs/{job_id}/stop")
async def stop_job(job_id: int, request: Request):
    return {"ok": jobs(request).stop(job_id)}


@app.get("/api/jobs/{job_id}/events")
async def job_events(job_id: int, request: Request):
    manager = jobs(request)
    q = manager.subscribe(job_id)

    async def stream():
        if q is None:
            job = db(request).job(job_id)
            payload = {
                "type": "status",
                "status": job["status"] if job else "finished",
                "error": job["error"] if job else "",
                "stats": job["stats"] if job else {},
                "finished_at": job["finished_at"] if job else None,
            }
            yield f"data: {json.dumps(payload)}\n\n"
            return
        try:
            while True:
                try:
                    event = await asyncio.wait_for(q.get(), timeout=15)
                except TimeoutError:
                    yield ": ping\n\n"
                    continue
                if event is None:
                    break
                yield f"data: {json.dumps(event)}\n\n"
                if await request.is_disconnected():
                    break
        finally:
            manager.unsubscribe(job_id, q)

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ------------------------------------------------------------------ live view & resources
@app.get("/api/live")
async def live_status(request: Request):
    from .live import hub
    job = jobs(request).running()
    return {**hub.snapshot(), "running": bool(job and job.id == hub.job_id)}


@app.get("/api/live/frames")
async def live_frames(request: Request, fps: float = 4.0):
    """One SSE stream carrying every browser's latest screen (base64 JPEG), so any number of
    browsers costs a single connection (browsers allow only ~6 per site)."""
    from .live import hub
    interval = 1 / max(0.5, min(fps, 10))

    async def gen():
        sent: dict[int, int] = {}
        job = object()
        while not await request.is_disconnected():
            if hub.job_id != job:
                job, sent = hub.job_id, {}
            for slot in list(hub.slots):
                if slot.frame_b64 and sent.get(slot.index) != slot.frame_id:
                    sent[slot.index] = slot.frame_id
                    yield f"data: {json.dumps({'job': hub.job_id, 'slot': slot.index, 'id': slot.frame_id, 'jpeg': slot.frame_b64})}\n\n"
            await asyncio.sleep(interval)   # frame-rate cap
            if not await hub.wait(timeout=15):
                yield ": ping\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/system/resources")
async def system_resources(request: Request):
    from .resources import recommend, specs, usage
    s = db(request).get_settings()
    sp = specs()
    return {"specs": sp, "usage": usage(), "recommendation": recommend(sp, s.browser.headless),
            "concurrency": s.browser.concurrency, "headless": s.browser.headless}


# ------------------------------------------------------------------ suppression
class SuppressIn(BaseModel):
    values: list[str]
    note: str = ""


@app.get("/api/suppression")
async def get_suppression(request: Request):
    return db(request).suppression()


@app.post("/api/suppression")
async def add_suppression(body: SuppressIn, request: Request):
    vals = []
    for v in body.values:
        for part in v.replace(",", "\n").splitlines():
            part = part.strip().lower()
            if part.startswith("http"):
                from .leads import domain_of
                part = domain_of(part)
            if part:
                vals.append(part)
    return {"added": db(request).suppress(vals, "manual", body.note)}


@app.delete("/api/suppression/{value:path}")
async def delete_suppression(value: str, request: Request):
    db(request).unsuppress(value)
    return {"ok": True}


# ------------------------------------------------------------------ frontend
@app.get("/{path:path}", include_in_schema=False)
async def spa(path: str):
    if path.startswith("api/"):
        raise HTTPException(404)
    if not (WEB_DIST / "index.html").exists():
        return Response("<h2>Hit-Sniper UI isn't built yet.</h2><p>Run <code>cd web && npm install && npm run build</code>, "
                        "then reload. (API is running at <a href='/docs'>/docs</a>.)</p>", media_type="text/html")
    target = (WEB_DIST / path).resolve()
    if path and target.is_file() and WEB_DIST in target.parents:
        cache = "public, max-age=31536000, immutable" if "/assets/" in f"/{path}" else "no-cache"
        return FileResponse(target, headers={"Cache-Control": cache})
    return FileResponse(WEB_DIST / "index.html", headers={"Cache-Control": "no-cache"})
