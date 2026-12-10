"""The work itself: prepare (discover + write), send (fill + captcha + submit), and reply checking.

Runner reports through a Reporter so the same code drives both the web UI (jobs) and the CLI.
"""
from __future__ import annotations

import asyncio
import random
import re
from typing import Protocol
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from playwright.async_api import Page

from . import db as S
from .browser import BrowserPool, pause
from .captcha import CaptchaError, TwoCaptcha, detect, inject, needs_human, wait_for_manual
from .db import DB
from .discovery import guess_paths, load, mentions_no_solicitation, open_site, rank_links, scan_page, summarize
from .forms import build_plan, fill, find_form, submit_and_verify
from .live import LiveHub
from .llm import Gemini, LLMError
from .paths import screenshots_dir
from .replies import PLUS_TAG, fetch_messages, is_opt_out, own_address
from .settings import CampaignSettings, Sender, Settings, effective
from .reports import REASONS
from .verify import verify_emails

SPINTAX = re.compile(r"\[\[([^\[\]]+)\]\]")
PLACEHOLDER = re.compile(r"\{([^{}|]+)(?:\|([^{}]*))?\}")
CAPTCHA_COST_ESTIMATE = 0.003  # USD per solve, reserved while a solve is in flight so parallel browsers can't overspend


class TemplateError(LLMError):
    reason = "template_error"


def echoes_our_message(text: str, sent: str) -> bool:
    """True when a "reply" quotes our own submitted message back (form auto-confirmations do)."""
    def norm(t: str) -> str:
        return re.sub(r"\s+", " ", t).strip().lower()
    body, ours = norm(text), norm(sent)
    return len(ours) >= 40 and any(norm(line) and len(norm(line)) >= 30 and norm(line) in body
                                   for line in sent.splitlines()[:6])


class Reporter(Protocol):
    def log(self, level: str, message: str, lead: dict | None = None) -> None: ...
    def progress(self, done: int, total: int, **counts: int) -> None: ...


def _template_data(lead: dict) -> dict[str, str]:
    data = {k.lower().strip(): v for k, v in lead["data"].items()}
    data["company"] = lead.get("company") or data.get("company") or lead["domain"] or "your company"
    data["first_name"] = lead.get("first_name") or data.get("first_name", "")
    data["domain"] = lead["domain"] or ""
    return data


def render_template(text: str, lead: dict) -> str:
    """{column} placeholders from the CSV (plus {company}, {first_name}, {domain}), {column|fallback} for empty
    values, [[a|b|c]] spintax. Unknown placeholders are left as they are (see template_problems)."""
    data = _template_data(lead)
    text = SPINTAX.sub(lambda m: random.choice(m.group(1).split("|")), text)

    def sub(m: re.Match) -> str:
        key, fallback = m.group(1).strip().lower(), m.group(2)
        if key not in data:
            return m.group(0)
        return data[key] or (fallback if fallback is not None else "")
    return PLACEHOLDER.sub(sub, text)


def template_problems(text: str, lead: dict) -> list[str]:
    """Placeholders that would go out broken for this lead: unknown columns, or empty values with no fallback."""
    data = _template_data(lead)
    out = []
    for m in PLACEHOLDER.finditer(SPINTAX.sub(lambda m: m.group(1), text)):
        key = m.group(1).strip().lower()
        if key not in data:
            out.append(f"{{{m.group(1)}}} isn't a column in this campaign's CSV")
        elif not data[key] and m.group(2) is None:
            out.append(f"{{{m.group(1)}}} is empty for {lead['domain'] or 'this lead'} — "
                       f"add a fallback like {{{m.group(1)}|there}}")
    return list(dict.fromkeys(out))


def tracked_sender(sender: Sender, settings: Settings, lead_id: int) -> Sender:
    if not settings.tracking.plus_addressing or "@" not in sender.email:
        return sender
    local, dom = sender.email.split("@", 1)
    return sender.model_copy(update={"email": f"{local.split('+')[0]}+hs{lead_id}@{dom}"})


def tag_links(message: str, settings: Settings, campaign_name: str, lead_id: int) -> str:
    """Adds utm_* parameters to links to the sender's website, written with or without https:// and www."""
    site = settings.sender.website.strip().rstrip("/")
    if not settings.tracking.utm or not site:
        return message
    u = urlparse(site if "://" in site else "https://" + site)
    host = (u.hostname or "").removeprefix("www.")
    if not host:
        return message
    q = dict(parse_qsl(u.query))
    q.update({"utm_source": "outreach", "utm_medium": "contact_form",
              "utm_campaign": re.sub(r"[^a-z0-9]+", "-", campaign_name.lower()).strip("-"), "utm_content": f"lead{lead_id}"})
    tagged = urlunparse(u._replace(path=u.path or "/", query=urlencode(q)))
    path = re.escape(u.path.rstrip("/"))
    # Not part of an email address or a longer host; not followed by more path or a query string.
    link = re.compile(rf"(?<![\w.@/-])(?:https?://)?(?:www\.)?{re.escape(host)}{path}/?(?![\w/?=&#-])", re.I)
    return link.sub(lambda _: tagged, message)


class Runner:
    def __init__(self, db: DB, settings: Settings, campaign: dict | None, reporter: Reporter,
                 live: LiveHub | None = None, job_id: int | None = None):
        self.db = db
        self.live = live
        self.job_id = job_id
        self.settings = effective(settings)
        self.campaign = campaign
        self.cs: CampaignSettings = campaign["settings"] if campaign else CampaignSettings()
        self.r = reporter
        self.cancelled = False
        self._stopped = asyncio.Event()
        self._gemini: Gemini | None = None
        self._captcha_lock = asyncio.Lock()
        self._captcha_inflight = 0
        self.counts: dict[str, int] = {}

    def stop(self) -> None:
        self.cancelled = True
        self._stopped.set()

    async def _sleep(self, seconds: float) -> None:
        """A pause that ends early when the job is stopped."""
        try:
            await asyncio.wait_for(self._stopped.wait(), seconds)
        except asyncio.TimeoutError:
            pass

    @property
    def gemini(self) -> Gemini:
        if self._gemini is None:
            self._gemini = Gemini(self.settings.gemini)
        return self._gemini

    # ------------------------------------------------------------------ helpers
    def _is_suppressed(self, domain: str, emails: list[dict] | None = None) -> bool:
        """Read fresh from the database each time, so opt-outs added during a long run take effect at once."""
        suppressed = self.db.suppressed_values()
        if domain in suppressed:
            return True
        return any(e["email"] in suppressed or e["email"].split("@")[1] in suppressed for e in emails or [])

    def _bump(self, key: str) -> None:
        self.counts[key] = self.counts.get(key, 0) + 1

    def _shot(self, lead: dict, tag: str) -> str:
        return str(screenshots_dir(lead["campaign_id"]) / f"{lead['id']}_{tag}.png")

    async def write(self, lead: dict, summary: str) -> tuple[str, str]:
        m = self.cs.message
        if m.mode == "template":
            if problems := template_problems(m.template_subject + "\n" + m.template_body, lead):
                raise TemplateError("; ".join(problems))
            return render_template(m.template_subject, lead), render_template(m.template_body, lead)
        return await self.gemini.write_message(self.settings.sender, m, lead["data"], summary)

    def _stage(self, slot: int | None, text: str) -> None:
        if self.live is not None:
            self.live.stage(slot, text)

    async def _watch(self, slot: int | None, page: Page) -> None:
        if self.live is not None:
            await self.live.attach(slot, page)

    def _outcome(self, lead_id: int, dry_run: bool = False) -> tuple[str, str]:
        lead = self.db.lead(lead_id)
        if not lead:
            return "Done", "info"
        if dry_run and lead["status"] == S.READY:
            return "Filled — not submitted (dry run)", "success"
        label = {
            S.READY: ("Contact form found", "success"), S.EMAIL_ONLY: ("Email collected, no form", "success"),
            S.SENT: ("Sent — confirmed", "success"), S.SENT_UNCONFIRMED: ("Submitted, no confirmation", "warn"),
            S.SKIPPED: ("Skipped", "skip"), S.FAILED: ("Failed", "error"), S.ERROR: ("Error", "error"),
        }.get(lead["status"], (lead["status"], "info"))
        detail = REASONS.get(lead["reason"], "")
        return (f"{label[0]} — {detail}" if detail else label[0]), label[1]

    async def _run_all(self, leads: list[dict], fn, pace: bool = False, dry_run: bool = False) -> None:
        """Runs fn(lead, slot) with N browsers in parallel. Each browser has a numbered slot for the live view."""
        total, done = len(leads), 0
        b = self.settings.browser
        n = max(1, min(b.concurrency, total))
        slots: asyncio.Queue[int] = asyncio.Queue()
        for i in range(n):
            slots.put_nowait(i)
        if self.live is not None:
            self.live.reset(n, self.job_id, b.headless)
        self.r.progress(0, total, **self.counts)

        async def worker(i: int, lead: dict):
            nonlocal done
            slot = await slots.get()
            try:
                if self.cancelled:
                    return
                if self.live is not None:
                    self.live.start(slot, lead)
                try:
                    await fn(lead, slot)
                except Exception as e:  # noqa: BLE001 - one bad site must not stop the run
                    await self._on_exception(lead, e)
                if self.live is not None:
                    self.live.finish(slot, *self._outcome(lead["id"], dry_run))
                done += 1
                self.r.progress(done, total, **self.counts)
                if pace and i < total - n and not self.cancelled and b.delay_max_seconds > 0:
                    wait = random.uniform(b.delay_min_seconds, max(b.delay_min_seconds, b.delay_max_seconds))
                    self._stage(slot, f"Pausing {wait:.0f}s before the next submission")
                    await self._sleep(wait)
                    self._stage(slot, "Waiting for the next site")
            finally:
                slots.put_nowait(slot)

        await asyncio.gather(*(worker(i, l) for i, l in enumerate(leads)))

    async def _on_exception(self, lead: dict, e: Exception) -> None:
        msg = str(e).splitlines()[0][:200] if str(e) else type(e).__name__
        status = S.ERROR if lead["status"] in (S.PENDING, S.ERROR) else S.FAILED
        self.db.update_lead(lead["id"], status=status, reason="exception", detail=msg, attempts=lead["attempts"] + 1)
        self._bump("errors")
        self.r.log("error", f"Unexpected error: {msg}", lead)

    # ------------------------------------------------------------------ prepare
    async def prepare(self, limit: int | None = None, retry: bool = False, lead_ids: list[int] | None = None) -> None:
        assert self.campaign
        if self.cs.message.mode == "ai":
            self.gemini  # fail fast if no key
        # Picked leads: only ones not visited yet or that crashed. Never re-prepare a sent lead (it would become
        # "ready" again and could be submitted twice); "Reset and visit again" is the explicit way to do that.
        statuses = [S.PENDING, S.ERROR] if (lead_ids is not None or retry) else [S.PENDING]
        todo = self.db.leads(self.campaign["id"], statuses=statuses, ids=lead_ids)
        if limit and limit > 0:
            todo = todo[:limit]
        if not todo:
            self.r.log("info", "Nothing to prepare — all leads have been visited.")
            return
        self.r.log("info", f"Visiting {len(todo)} website(s), {self.settings.browser.concurrency} at a time")
        async with BrowserPool(self.settings) as pool:
            await self._run_all(todo, lambda lead, slot: self._prepare_one(pool, lead, slot))
        self.r.log("info", "Prepare finished" if not self.cancelled else "Stopped")

    async def _prepare_one(self, pool: BrowserPool, lead: dict, slot: int | None = None) -> None:
        st = self.settings

        def skip(reason: str, text: str, **extra):
            self.db.update_lead(lead["id"], status=S.SKIPPED, reason=reason, **extra)
            self._bump("skipped")
            self.r.log("skip", text, lead)

        if self._is_suppressed(lead["domain"]):
            return skip("suppressed", "Skipped — on suppression list")
        if self.db.recently_contacted(lead["domain"], st.limits.domain_cooldown_days):
            return skip("recently_contacted", f"Skipped — contacted in the last {st.limits.domain_cooldown_days} days")

        async with pool.context(lead["country"]) as ctx:
            page = await ctx.new_page()
            await self._watch(slot, page)
            self._stage(slot, "Opening the website")
            ok, problem = await open_site(page, lead["url"])
            if not ok:
                reason = "blocked" if problem.startswith("blocked") else "unreachable"
                return skip(reason, f"Skipped — {problem}", detail=problem)

            emails: dict[str, dict] = {}
            self._stage(slot, "Scanning the homepage for a form and emails")
            home = await scan_page(page)
            for e, t in home["emails"].items():
                emails.setdefault(e, {"email": e, "type": t, "found_on": page.url})
            summary = summarize(home)
            contact_links, about_url = rank_links(home["links"], lead["domain"])

            form = await find_form(page)
            contact_url = page.url if form else ""
            texts = [home["text"]]
            visited = {page.url.rstrip("/")}
            candidates = contact_links[:3] + ([] if contact_links else guess_paths(lead["url"]))
            budget = st.browser.max_pages_per_site - 1

            for url in candidates:
                if form or budget <= 0 or self.cancelled:
                    break
                if url.rstrip("/") in visited:
                    continue
                visited.add(url.rstrip("/"))
                budget -= 1
                self._stage(slot, f"Checking {url.split('://', 1)[-1]}")
                ok, _ = await load(page, url)
                if not ok:
                    continue
                data = await scan_page(page)
                for e, t in data["emails"].items():
                    emails.setdefault(e, {"email": e, "type": t, "found_on": page.url})
                texts.append(data["text"])
                form = await find_form(page)
                if form:
                    contact_url = page.url

            if self.cs.message.mode == "ai" and about_url and budget > 0 and about_url.rstrip("/") not in visited:
                self._stage(slot, "Reading the About page for personalization")
                if (await load(page, about_url))[0]:
                    about_data = await scan_page(page)
                    texts.append(about_data["text"])
                    summary += "\n\nABOUT PAGE:\n" + summarize(about_data, 1500)

        self._stage(slot, "Checking email addresses")
        email_list = await verify_emails(list(emails.values())) if emails else []
        if self._is_suppressed(lead["domain"], email_list):
            return skip("suppressed", "Skipped — on suppression list", emails=email_list)
        if st.compliance.skip_no_solicitation and (hit := next((m for t in texts if (m := mentions_no_solicitation(t))), None)):
            return skip("no_solicitation", f"Skipped — site says “{hit}”", detail=f"Page says “{hit}”",
                        emails=email_list, contact_url=contact_url)
        if not form and not email_list:
            return skip("no_form_no_email", f"Skipped — no contact form or email found ({len(visited)} page(s) checked)",
                        detail=f"Checked {len(visited)} page(s)")

        subject = message = ""
        if form or self.cs.message.generate_for_email_leads:
            self._stage(slot, "Writing the message with Gemini" if self.cs.message.mode == "ai" else "Filling in the template")
            try:
                subject, message = await self.write(lead, summary)
            except LLMError as e:
                self.db.update_lead(lead["id"], status=S.ERROR, reason=getattr(e, "reason", "llm_error"),
                                    detail=str(e)[:300], emails=email_list, contact_url=contact_url, has_form=bool(form))
                self._bump("errors")
                return self.r.log("error", f"Message generation failed: {e}", lead)

        status = S.READY if form else S.EMAIL_ONLY
        self.db.update_lead(lead["id"], status=status, reason="", detail="", contact_url=contact_url, has_form=bool(form),
                            emails=email_list, site_summary=summary[:4000], subject=subject, message=message,
                            approved=not self.cs.message.require_approval)
        self._bump("forms" if form else "email_only")
        bits = [f"Contact form found on {contact_url}" if form else "No form"]
        if email_list:
            valid = [e["email"] for e in email_list if e.get("valid") is not False]
            bits.append(f"{len(email_list)} email(s)" + (f": {', '.join(valid[:3])}" if valid else " (none deliverable)"))
        self.r.log("success", " · ".join(bits), lead)

    # ------------------------------------------------------------------ send
    async def send(self, dry_run: bool = False, retry_failed: bool = False, limit: int | None = None,
                   lead_ids: list[int] | None = None) -> None:
        assert self.campaign
        st = self.settings
        approved = True if self.cs.message.require_approval else None
        if lead_ids is not None:
            picked = self.db.leads(self.campaign["id"], statuses=[S.READY, S.FAILED], ids=lead_ids)
            # A dry run of picked leads never submits, so it's allowed before approval (as it was).
            todo = [l for l in picked if dry_run or approved is None or l["approved"]]
            if skipped := len(picked) - len(todo):
                self.r.log("warn", f"{skipped} selected lead(s) not sent — approve them first (this campaign requires approval).")
        else:
            statuses = [S.READY] + ([S.FAILED] if retry_failed else [])
            todo = self.db.leads(self.campaign["id"], statuses=statuses, approved=approved)
        # Only positive caps count: a negative one would slice from the end (todo[:-1]) and skip the daily cap.
        caps = [x for x in [limit, st.limits.max_submissions_per_run] if x and x > 0]
        if not dry_run:
            remaining = st.limits.daily_cap - self.db.sent_today()
            if remaining <= 0:
                self.r.log("warn", f"Daily cap of {st.limits.daily_cap} submissions reached — try again tomorrow or raise it in Settings.")
                return
            caps.append(remaining)
        if caps:
            todo = todo[:min(caps)]
        if not todo:
            hint = " Approve messages in the Review tab first." if self.cs.message.require_approval else ""
            self.r.log("info", "Nothing ready to send." + hint)
            return

        solver = TwoCaptcha(st.captcha.api_key, st.captcha.timeout_seconds) \
            if st.captcha.mode == "2captcha" and st.captcha.api_key else None
        if st.captcha.mode == "manual" and st.browser.headless:
            self.r.log("warn", "Manual captcha mode needs a visible browser — turn off headless in Settings → Browser.")
        verb = "Dry run: filling" if dry_run else "Submitting"
        self.r.log("info", f"{verb} {len(todo)} form(s), {st.browser.concurrency} at a time")
        try:
            async with BrowserPool(st) as pool:
                await self._run_all(todo, lambda lead, slot: self._send_one(pool, solver, lead, dry_run, slot),
                                    pace=not dry_run, dry_run=dry_run)
        finally:
            if solver:
                await solver.close()
        self.r.log("info", "Send finished" if not self.cancelled else "Stopped — leads not yet started are still ready")

    def _still_sendable(self, lead: dict, dry_run: bool) -> str:
        """Why a lead queued at the start of the run must not be sent now ('' if it may). A run can last hours:
        the lead may have been rejected, unapproved or edited in the meantime."""
        if lead["status"] not in (S.READY, S.FAILED):
            return f"its status changed to {lead['status'].replace('_', ' ')}"
        if lead["sent_at"]:
            return "it was already submitted"
        if self.cs.message.require_approval and not dry_run and not lead["approved"]:
            return "it is no longer approved"
        return ""

    async def _send_one(self, pool: BrowserPool, solver: TwoCaptcha | None, queued: dict, dry_run: bool,
                        slot: int | None = None) -> None:
        st = self.settings
        lead = self.db.lead(queued["id"])
        if lead is None:
            return
        if why := self._still_sendable(lead, dry_run):
            self._bump("skipped")
            return self.r.log("skip", f"Not sent — {why} since the run started", lead)
        if self.db.recently_contacted(lead["domain"], st.limits.domain_cooldown_days):
            self.db.update_lead(lead["id"], status=S.SKIPPED, reason="recently_contacted")
            self._bump("skipped")
            return self.r.log("skip", f"Skipped — contacted in the last {st.limits.domain_cooldown_days} days", lead)
        if self._is_suppressed(lead["domain"], lead["emails"]):
            self.db.update_lead(lead["id"], status=S.SKIPPED, reason="suppressed")
            self._bump("skipped")
            return self.r.log("skip", "Skipped — on suppression list", lead)

        def fail(reason: str, detail: str = "", **extra):
            self.db.update_lead(lead["id"], status=S.FAILED, reason=reason, detail=detail[:300],
                                attempts=lead["attempts"] + 1, **extra)
            self._bump("failed")
            self.r.log("error", f"Failed ({reason.replace('_', ' ')}): {detail}", lead)

        sender = tracked_sender(st.sender, st, lead["id"])
        message = tag_links(lead["message"], st, self.campaign["name"], lead["id"])

        async with pool.context(lead["country"]) as ctx:
            page: Page = await ctx.new_page()
            await self._watch(slot, page)
            self._stage(slot, "Opening the contact page")
            ok, problem = await load(page, lead["contact_url"])
            if not ok:
                return fail("unreachable", problem)
            form = await find_form(page)
            if not form:
                return fail("form_not_found", f"No contact form on {lead['contact_url']} any more")

            plan = build_plan(form, sender, lead["subject"], message)
            if not plan.has_message_field:
                return fail("no_message_field", "The form has no field for a message")
            if plan.unknown_required:
                labels = ", ".join(f["label"] or f["name"] for f in plan.unknown_required)
                try:
                    extra = await self.gemini.fill_fields(sender, plan.unknown_required, lead["subject"], message)
                    keys = {f["key"] for f in plan.unknown_required}
                    plan.values.update({k: v for k, v in extra.items() if k in keys})
                    self.r.log("info", f"Gemini filled extra required field(s): {labels}", lead)
                except LLMError as e:
                    return fail("unknown_required_fields", f"Couldn't fill: {labels} ({e})")
            self._stage(slot, "Filling in the form")
            problems = await fill(form, plan)
            if problems:
                self.r.log("warn", "; ".join(problems), lead)

            captcha = await detect([form.frame, page.main_frame])
            cost = 0.0
            if captcha and not dry_run:
                human = needs_human(captcha)
                if solver:
                    async with self._captcha_lock:  # reserve budget so parallel browsers can't overspend
                        committed = self.db.captcha_spend() + self._captcha_inflight * CAPTCHA_COST_ESTIMATE
                        if committed + CAPTCHA_COST_ESTIMATE > st.captcha.max_spend_usd:
                            return fail("captcha_budget", f"Captcha budget of ${st.captcha.max_spend_usd} used up",
                                        captcha=captcha.type)
                        self._captcha_inflight += 1
                    self.r.log("info", f"Solving {captcha.type} with 2captcha…", lead)
                    self._stage(slot, f"Solving {captcha.type} with 2captcha")
                    try:
                        token, cost = await solver.solve(captcha, page.url, pool.user_agent)
                    except Exception as e:  # noqa: BLE001
                        return fail("captcha_failed", f"{captcha.type}: {e}", captcha=captcha.type)
                    finally:
                        self._captcha_inflight -= 1
                    if cost:
                        self.db.record("captcha", lead, cost)
                        self.db.update_lead(lead["id"], captcha_cost=lead["captcha_cost"] + cost)
                        lead["captcha_cost"] += cost
                    await inject(form.frame if captcha.type != "recaptcha_v3" else page.main_frame, captcha, token)
                    if form.frame != page.main_frame:
                        await inject(page.main_frame, captcha, token)
                    await pause(0.5, 1.5)
                elif human and st.captcha.mode == "manual" and not st.browser.headless:
                    await page.bring_to_front()
                    self._stage(slot, "Waiting for you to solve the captcha in the browser window")
                    self.r.log("action", f"Solve the {captcha.type} captcha in the browser window "
                                         f"(waiting {st.captcha.manual_wait_seconds}s)", lead)
                    if not await wait_for_manual([form.frame, page.main_frame], st.captcha.manual_wait_seconds):
                        return fail("captcha_timeout", "Captcha wasn't solved in time", captcha=captcha.type)
                elif human:
                    return fail("captcha_required", f"{captcha.type} needs solving — use 2captcha, or manual mode with a visible browser",
                                captcha=captcha.type)
                else:
                    self.r.log("info", f"Invisible {captcha.type} detected — letting the site's own check run", lead)

            filled = self._shot(lead, "filled") if st.browser.screenshots else ""
            if filled:
                await page.screenshot(path=filled, full_page=True)
            if dry_run:
                note = f" · captcha: {captcha.type}" if captcha else ""
                self.db.update_lead(lead["id"], screenshot_filled=filled)
                self._bump("filled")
                return self.r.log("success", f"Filled (not submitted){note}", lead)

            self._stage(slot, "Submitting and checking for a confirmation")
            status, detail = await submit_and_verify(page, form)
            after = ""
            if st.browser.screenshots:
                after = self._shot(lead, "after")
                try:
                    await page.screenshot(path=after, full_page=True)
                except Exception:  # noqa: BLE001
                    after = ""

        sent_at = S.now() if status != "failed" else None
        new_status = {"sent": S.SENT, "sent_unconfirmed": S.SENT_UNCONFIRMED}.get(status, S.FAILED)
        self.db.update_lead(lead["id"], status=new_status, reason="" if sent_at else "submit_failed", detail=detail[:300],
                            captcha=captcha.type if captcha else "", screenshot_filled=filled, screenshot_after=after,
                            attempts=lead["attempts"] + 1, sent_at=sent_at)
        if sent_at:
            self.db.record("send", lead, ts=sent_at)
        self._bump({"sent": "sent", "sent_unconfirmed": "unconfirmed"}.get(status, "failed"))
        level = {"sent": "success", "sent_unconfirmed": "warn"}.get(status, "error")
        label = {"sent": "Sent", "sent_unconfirmed": "Submitted (no confirmation seen)"}.get(status, "Failed")
        self.r.log(level, f"{label} — {detail}", lead)

    # ------------------------------------------------------------------ replies
    async def check_replies(self, since_days: int = 30) -> None:
        imap = self.settings.imap
        if not (imap.enabled and imap.host and imap.username and imap.password):
            self.r.log("warn", "Inbox isn't connected — add IMAP details in Settings → Reply tracking.")
            return
        self.r.log("info", f"Reading the last {since_days} days of {imap.folder} on {imap.host}…")
        messages = await asyncio.to_thread(fetch_messages, imap, since_days)
        self.r.log("info", f"Fetched {len(messages)} message(s), matching against leads")

        leads = [l for l in self.db.leads(light=True) if l["replied_at"] is None
                 and l["status"] in (S.SENT, S.SENT_UNCONFIRMED, S.EMAIL_ONLY)]
        by_id = {l["id"]: l for l in leads}
        by_domain: dict[str, list[dict]] = {}
        by_email: dict[str, dict] = {}
        for l in leads:
            if l["domain"]:
                by_domain.setdefault(l["domain"], []).append(l)
            for e in l["emails"]:
                by_email[e["email"]] = l
        own = own_address(self.settings.sender.email)

        found = opted = 0
        for i, m in enumerate(sorted(messages, key=lambda m: m["date"])):
            if not m["from"] or (own and own_address(m["from"]) == own):
                continue
            if m.get("automated"):  # form auto-confirmations, out-of-office, bounces, newsletters
                continue
            lead = None
            for addr in m["to"]:
                if (tag := PLUS_TAG.search(addr)) and int(tag.group(1)) in by_id:
                    lead = by_id[int(tag.group(1))]
                    break
            if lead is None:
                lead = by_email.get(m["from"])
            if lead is None:
                dom = m["from"].split("@")[-1].removeprefix("www.")
                candidates = by_domain.get(dom) or next(
                    (v for d, v in by_domain.items() if dom.endswith("." + d)), None)
                if candidates:
                    lead = next((c for c in candidates if c["sent_at"]), candidates[0])
            if lead is None or lead["id"] not in by_id:
                continue
            if lead["sent_at"] and m["date"] < lead["sent_at"]:
                continue
            if echoes_our_message(m["text"], (self.db.lead(lead["id"]) or {}).get("message", "")):
                continue  # the site's form mailed back a copy of what we submitted
            opt_out = is_opt_out(m["text"])
            self.db.update_lead(lead["id"], replied_at=m["date"], reply_from=m["from"], reply_subject=m["subject"][:300],
                                reply_snippet=m["text"][:1500], opted_out=opt_out)
            by_id.pop(lead["id"], None)
            found += 1
            note = ""
            if opt_out:
                opted += 1
                if self.settings.compliance.auto_suppress_opt_outs:
                    # The domain, and the address itself (it may be on gmail.com etc., not the lead's domain).
                    self.db.suppress([v for v in (lead["domain"], m["from"]) if v], source="opt-out",
                                     note=f"Reply from {m['from']}")
                    note = " — opted out, added to suppression list"
            self.r.log("success", f"Reply from {m['from']}: “{m['text'][:90]}”{note}", lead)
            self.r.progress(i + 1, len(messages), replies=found, opt_outs=opted)
        self.counts.update(replies=found, opt_outs=opted)
        self.r.progress(len(messages), len(messages), **self.counts)
        self.r.log("info", f"Found {found} new repl{'y' if found == 1 else 'ies'}" + (f", {opted} opt-out(s)" if opted else ""))
