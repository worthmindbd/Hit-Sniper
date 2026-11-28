"""Orchestrates the two phases: prepare (discover + write) and send (fill + captcha + submit)."""
from __future__ import annotations

import asyncio
import random
import re

from playwright.async_api import Page
from rich.console import Console

from . import db as S
from .browser import BrowserPool, pause
from .captcha import CaptchaError, TwoCaptcha, detect, inject
from .config import Config
from .db import DB
from .discovery import guess_paths, mentions_no_solicitation, open_site, rank_links, load, scan_page, summarize
from .forms import build_plan, fill, find_form, submit_and_verify
from .leads import domain_of, load_leads
from .llm import Gemini, LLMError

SPINTAX = re.compile(r"\[\[([^\[\]]+)\]\]")


def render_template(text: str, lead: dict, cols: dict) -> str:
    """{column} placeholders from the CSV (plus {company}, {first_name}), [[a|b|c]] spintax."""
    data = {k.lower(): v for k, v in lead["data"].items()}
    for key in ("company", "first_name", "country"):
        col = cols.get(key)
        data.setdefault(key, lead["data"].get(col, "") if col else "")
    data.setdefault("domain", lead["domain"] or "")
    if not data.get("company"):
        data["company"] = lead["domain"] or "your company"
    text = SPINTAX.sub(lambda m: random.choice(m.group(1).split("|")), text)
    return re.sub(r"\{([^{}]+)\}", lambda m: data.get(m.group(1).strip().lower(), m.group(0)), text)


class Runner:
    def __init__(self, cfg: Config, console: Console):
        self.cfg = cfg
        self.console = console
        self.db = DB(cfg.path(cfg.database))
        self.cols: dict = {}
        self._gemini: Gemini | None = None
        self.suppressed = self._load_suppression()

    # ------------------------------------------------------------------ helpers
    @property
    def gemini(self) -> Gemini:
        if self._gemini is None:
            self._gemini = Gemini(self.cfg)
        return self._gemini

    def _load_suppression(self) -> set[str]:
        path = self.cfg.path(self.cfg.compliance.suppression_file)
        if not path.exists():
            return set()
        items = set()
        for line in path.read_text().splitlines():
            line = line.split("#")[0].strip().lower()
            if line:
                items.add(domain_of(line) if "/" in line else line.removeprefix("www."))
        return items

    def _is_suppressed(self, domain: str, emails: list[dict] | None = None) -> bool:
        if domain in self.suppressed:
            return True
        return any(e["email"] in self.suppressed or e["email"].split("@")[1] in self.suppressed for e in emails or [])

    def load_csv(self) -> int:
        leads, self.cols = load_leads(self.cfg.path(self.cfg.leads_csv), self.cfg.columns)
        return self.db.add_leads(self.cfg.campaign, leads)

    def _country(self, lead: dict) -> str:
        col = self.cols.get("country")
        val = (lead["data"].get(col, "") if col else "").strip()
        return val.lower() if len(val) == 2 else ""

    def _log(self, lead: dict, symbol: str, msg: str) -> None:
        self.console.print(f"{symbol} [bold]{lead['domain'] or lead['url']}[/] {msg}")

    def _shot_path(self, lead: dict, tag: str) -> str:
        d = self.cfg.campaign_dir / "screenshots"
        d.mkdir(exist_ok=True)
        return str(d / f"{lead['row_num']:05d}_{lead['domain']}_{tag}.png")

    async def _write(self, lead: dict, summary: str) -> tuple[str, str]:
        if self.cfg.message.mode == "template":
            return (render_template(self.cfg.message.template_subject, lead, self.cols),
                    render_template(self.cfg.message.template_body, lead, self.cols))
        return await self.gemini.write_message(lead["data"], summary)

    # ------------------------------------------------------------------ prepare
    async def prepare(self, limit: int | None = None, retry: bool = False) -> None:
        added = self.load_csv()
        if added:
            self.console.print(f"Loaded [bold]{added}[/] new lead(s) from {self.cfg.leads_csv}")
        todo = self.db.leads(self.cfg.campaign, [S.PENDING] + ([S.ERROR] if retry else []))
        if limit:
            todo = todo[:limit]
        if not todo:
            self.console.print("Nothing to prepare.")
            return
        self.console.print(f"Visiting [bold]{len(todo)}[/] site(s) with concurrency {self.cfg.browser.concurrency}…\n")
        sem = asyncio.Semaphore(self.cfg.browser.concurrency)
        async with BrowserPool(self.cfg) as pool:
            async def worker(lead):
                async with sem:
                    try:
                        await self._prepare_one(pool, lead)
                    except Exception as e:  # noqa: BLE001 - one bad site must not stop the run
                        self.db.update(lead["id"], status=S.ERROR, reason="exception", detail=str(e)[:300])
                        self._log(lead, "[red]✗[/]", f"error: {str(e).splitlines()[0][:120]}")
            await asyncio.gather(*(worker(l) for l in todo))

    async def _prepare_one(self, pool: BrowserPool, lead: dict) -> None:
        cfg = self.cfg
        if self._is_suppressed(lead["domain"]):
            self.db.update(lead["id"], status=S.SKIPPED, reason="suppressed")
            return self._log(lead, "[dim]–[/]", "skipped: on suppression list")
        if self.db.recently_contacted(lead["domain"], cfg.limits.domain_cooldown_days, lead["id"]):
            self.db.update(lead["id"], status=S.SKIPPED, reason="recently_contacted")
            return self._log(lead, "[dim]–[/]", f"skipped: contacted in last {cfg.limits.domain_cooldown_days} days")

        async with pool.context(self._country(lead)) as ctx:
            page = await ctx.new_page()
            ok, problem = await open_site(page, lead["url"])
            if not ok:
                reason = "blocked" if problem.startswith("blocked") else "unreachable"
                self.db.update(lead["id"], status=S.SKIPPED, reason=reason, detail=problem)
                return self._log(lead, "[yellow]–[/]", f"skipped: {problem}")

            emails: dict[str, dict] = {}
            home = await scan_page(page)
            for e, t in home["emails"].items():
                emails.setdefault(e, {"email": e, "type": t, "found_on": page.url})
            summary = summarize(home)
            contact_links, about_url = rank_links(home["links"], lead["domain"])

            form = await find_form(page)
            contact_url = page.url if form else ""
            contact_text = home["text"]
            visited = {page.url.rstrip("/")}
            candidates = contact_links[:3] + ([] if contact_links else guess_paths(lead["url"]))
            budget = cfg.browser.max_pages_per_site - 1

            for url in candidates:
                if form or budget <= 0:
                    break
                if url.rstrip("/") in visited:
                    continue
                visited.add(url.rstrip("/"))
                budget -= 1
                ok, _ = await load(page, url)
                if not ok:
                    continue
                data = await scan_page(page)
                for e, t in data["emails"].items():
                    emails.setdefault(e, {"email": e, "type": t, "found_on": page.url})
                contact_text = data["text"]
                form = await find_form(page)
                if form:
                    contact_url = page.url

            if cfg.message.mode == "ai" and about_url and budget > 0 and about_url.rstrip("/") not in visited:
                if (await load(page, about_url))[0]:
                    summary += "\n\nABOUT PAGE:\n" + summarize(await scan_page(page), 1500)

        email_list = list(emails.values())
        if self._is_suppressed(lead["domain"], email_list):
            self.db.update(lead["id"], status=S.SKIPPED, reason="suppressed", emails=email_list)
            return self._log(lead, "[dim]–[/]", "skipped: on suppression list")
        if cfg.compliance.skip_no_solicitation and (hit := mentions_no_solicitation(contact_text)):
            self.db.update(lead["id"], status=S.SKIPPED, reason="no_solicitation", detail=f"page says '{hit}'",
                           emails=email_list, contact_url=contact_url)
            return self._log(lead, "[yellow]–[/]", f"skipped: site says '{hit}'")
        if not form and not email_list:
            self.db.update(lead["id"], status=S.SKIPPED, reason="no_form_no_email",
                           detail=f"checked {len(visited)} page(s)")
            return self._log(lead, "[yellow]–[/]", "skipped: no contact form or email found")

        subject = message = ""
        if form or cfg.message.generate_for_email_leads:
            try:
                subject, message = await self._write(lead, summary)
            except LLMError as e:
                self.db.update(lead["id"], status=S.ERROR, reason="llm_error", detail=str(e)[:300],
                               emails=email_list, contact_url=contact_url, has_form=int(bool(form)))
                return self._log(lead, "[red]✗[/]", f"message generation failed: {e}")

        status = S.READY if form else S.EMAIL_ONLY
        self.db.update(lead["id"], status=status, reason="", detail="", contact_url=contact_url,
                       has_form=int(bool(form)), emails=email_list, site_summary=summary[:4000],
                       subject=subject, message=message)
        bits = [f"form on {contact_url}" if form else "no form"]
        if email_list:
            bits.append(f"{len(email_list)} email(s): {', '.join(e['email'] for e in email_list[:3])}")
        self._log(lead, "[green]✓[/]", " · ".join(bits))

    # ------------------------------------------------------------------ send
    def apply_review(self, path) -> tuple[int, int]:
        """Reads review.csv edits: approve=no skips the lead; edited subject/message are used."""
        import csv
        approved = rejected = 0
        by_id = {l["id"]: l for l in self.db.leads(self.cfg.campaign, [S.READY])}
        with open(path, newline="", encoding="utf-8-sig") as fh:
            for row in csv.DictReader(fh):
                lead = by_id.get(int(row.get("lead_id") or 0))
                if not lead:
                    continue
                if (row.get("approve") or "").strip().lower() in ("no", "n", "0", "false", "skip"):
                    self.db.update(lead["id"], status=S.SKIPPED, reason="not_approved")
                    rejected += 1
                else:
                    self.db.update(lead["id"], subject=row.get("subject", lead["subject"]),
                                   message=row.get("message", lead["message"]))
                    approved += 1
        return approved, rejected

    async def send(self, dry_run: bool = False, retry_failed: bool = False, limit: int | None = None) -> None:
        self.load_csv()
        todo = self.db.leads(self.cfg.campaign, [S.READY] + ([S.FAILED] if retry_failed else []))
        caps = [x for x in [limit, self.cfg.limits.max_submissions_per_run] if x]
        if caps:
            todo = todo[:min(caps)]
        if not todo:
            self.console.print("Nothing ready to send. Run `prepare` first.")
            return
        solver = None
        if self.cfg.captcha.enabled and self.cfg.captcha.api_key:
            solver = TwoCaptcha(self.cfg.captcha.api_key, self.cfg.captcha.timeout_seconds)
        verb = "Dry-run filling" if dry_run else "Submitting"
        self.console.print(f"{verb} [bold]{len(todo)}[/] form(s)…\n")
        sem = asyncio.Semaphore(self.cfg.browser.concurrency)
        lo, hi = (self.cfg.browser.delay_between_leads + [0, 0])[:2]
        try:
            async with BrowserPool(self.cfg) as pool:
                async def worker(i, lead):
                    async with sem:
                        try:
                            await self._send_one(pool, solver, lead, dry_run)
                        except Exception as e:  # noqa: BLE001
                            self.db.update(lead["id"], status=S.FAILED, reason="exception", detail=str(e)[:300],
                                           attempts=lead["attempts"] + 1)
                            self._log(lead, "[red]✗[/]", f"error: {str(e).splitlines()[0][:120]}")
                        if i < len(todo) - 1 and not dry_run:
                            await asyncio.sleep(random.uniform(lo, hi))
                await asyncio.gather(*(worker(i, l) for i, l in enumerate(todo)))
        finally:
            if solver:
                await solver.close()

    async def _send_one(self, pool: BrowserPool, solver: TwoCaptcha | None, lead: dict, dry_run: bool) -> None:
        cfg = self.cfg
        if self.db.recently_contacted(lead["domain"], cfg.limits.domain_cooldown_days, lead["id"]):
            self.db.update(lead["id"], status=S.SKIPPED, reason="recently_contacted")
            return self._log(lead, "[dim]–[/]", "skipped: recently contacted")

        def fail(reason: str, detail: str = "", **extra):
            self.db.update(lead["id"], status=S.FAILED, reason=reason, detail=detail[:300],
                           attempts=lead["attempts"] + 1, **extra)
            self._log(lead, "[red]✗[/]", f"{reason}: {detail}")

        async with pool.context(self._country(lead)) as ctx:
            page: Page = await ctx.new_page()
            ok, problem = await load(page, lead["contact_url"])
            if not ok:
                return fail("unreachable", problem)
            form = await find_form(page)
            if not form:
                return fail("form_not_found", lead["contact_url"])

            plan = build_plan(form, cfg.sender, lead["subject"], lead["message"])
            if not plan.has_message_field:
                return fail("no_message_field", "form has no field for the message")
            if plan.unknown_required:
                try:
                    extra = await self.gemini.fill_fields(plan.unknown_required, lead["subject"], lead["message"])
                    plan.values.update({k: v for k, v in extra.items() if k in {f["key"] for f in plan.unknown_required}})
                except LLMError as e:
                    return fail("unknown_required_fields", str(e))
            problems = await fill(form, plan)
            if problems:
                self.console.print(f"  [dim]{lead['domain']}: {'; '.join(problems)}[/]")

            captcha = await detect([form.frame, page.main_frame])
            cost = 0.0
            if captcha:
                if dry_run:
                    pass
                elif not solver:
                    return fail("captcha_required", f"{captcha.type} (enable captcha + 2captcha key)", captcha=captcha.type)
                elif self.db.captcha_spend(cfg.campaign) >= cfg.captcha.max_spend_usd:
                    return fail("captcha_budget", f"spent ${cfg.captcha.max_spend_usd}", captcha=captcha.type)
                else:
                    self._log(lead, "[cyan]…[/]", f"solving {captcha.type}")
                    try:
                        token, cost = await solver.solve(captcha, page.url, pool.user_agent)
                    except (CaptchaError, Exception) as e:  # noqa: BLE001
                        return fail("captcha_failed", f"{captcha.type}: {e}", captcha=captcha.type)
                    await inject(form.frame if captcha.type != "recaptcha_v3" else page.main_frame, captcha, token)
                    if form.frame != page.main_frame:
                        await inject(page.main_frame, captcha, token)
                    await pause(0.5, 1.5)

            shot = self._shot_path(lead, "filled") if cfg.browser.screenshots else ""
            if shot:
                await page.screenshot(path=shot, full_page=True)
            if dry_run:
                note = f" (captcha: {captcha.type})" if captcha else ""
                self.db.update(lead["id"], screenshot=shot)
                return self._log(lead, "[blue]◌[/]", f"filled, not submitted{note} → {shot}")

            status, detail = await submit_and_verify(page, form)
            if cfg.browser.screenshots:
                shot = self._shot_path(lead, "after")
                try:
                    await page.screenshot(path=shot, full_page=True)
                except Exception:  # noqa: BLE001
                    pass

        sent_at = S.now() if status != "failed" else None
        new_status = {"sent": S.SENT, "sent_unconfirmed": S.SENT_UNCONFIRMED}.get(status, S.FAILED)
        self.db.update(lead["id"], status=new_status, reason="" if sent_at else "submit_failed", detail=detail[:300],
                       captcha=captcha.type if captcha else "", captcha_cost=lead["captcha_cost"] + cost,
                       screenshot=shot, attempts=lead["attempts"] + 1, sent_at=sent_at)
        symbol = {"sent": "[green]✓[/]", "sent_unconfirmed": "[yellow]?[/]"}.get(status, "[red]✗[/]")
        self._log(lead, symbol, f"{status}: {detail}")
