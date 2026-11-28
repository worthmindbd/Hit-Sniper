"""Command line interface: `hitsniper prepare | send | run | report | check`."""
from __future__ import annotations

import asyncio
from pathlib import Path

import typer
from rich.console import Console

from .config import load_config
from .reports import summary, write_review
from .runner import Runner

app = typer.Typer(add_completion=False, help="Contact-form outreach: find forms, write messages, submit, collect emails.")
console = Console()
ConfigOpt = typer.Option("config.yaml", "--config", "-c", help="Path to config file")


def _runner(config: str) -> Runner:
    try:
        return Runner(load_config(config), console)
    except (FileNotFoundError, ValueError) as e:
        console.print(f"[red]{e}[/]")
        raise typer.Exit(1)


@app.command()
def prepare(config: str = ConfigOpt,
            limit: int = typer.Option(0, help="Only process this many leads"),
            retry: bool = typer.Option(False, help="Also retry leads that errored last time")):
    """Visit lead websites, find contact forms + emails, write messages. Nothing is submitted."""
    r = _runner(config)
    asyncio.run(r.prepare(limit or None, retry))
    review = write_review(r.cfg, r.db)
    summary(r.cfg, r.db, console)
    if review:
        console.print(f"\nReview/edit messages in [bold]{review}[/] (set approve=no to skip), then run "
                      f"[bold]hitsniper send[/] (try [bold]--dry-run[/] first).")


@app.command()
def send(config: str = ConfigOpt,
         dry_run: bool = typer.Option(False, "--dry-run", help="Fill forms and screenshot, but don't submit"),
         retry_failed: bool = typer.Option(False, help="Also retry previously failed submissions"),
         no_review: bool = typer.Option(False, "--no-review", help="Ignore review.csv"),
         limit: int = typer.Option(0, help="Max forms to submit this run")):
    """Submit contact forms for prepared leads."""
    r = _runner(config)
    review = r.cfg.campaign_dir / "review.csv"
    if review.exists() and not no_review and not dry_run:
        ok, no = r.apply_review(review)
        console.print(f"review.csv: {ok} approved, {no} rejected")
    asyncio.run(r.send(dry_run, retry_failed, limit or None))
    summary(r.cfg, r.db, console)


@app.command()
def run(config: str = ConfigOpt,
        limit: int = typer.Option(0, help="Only process this many leads"),
        dry_run: bool = typer.Option(False, "--dry-run", help="Don't submit")):
    """prepare + send in one go, skipping manual review."""
    r = _runner(config)

    async def both():
        await r.prepare(limit or None)
        await r.send(dry_run, False, limit or None)
    asyncio.run(both())
    summary(r.cfg, r.db, console)


@app.command()
def report(config: str = ConfigOpt):
    """Print the summary and regenerate results.csv / emails.csv / skipped.csv."""
    r = _runner(config)
    r.load_csv()
    summary(r.cfg, r.db, console)


@app.command()
def check(config: str = ConfigOpt):
    """Test the Gemini key, 2captcha balance and proxy."""
    r = _runner(config)
    cfg = r.cfg

    async def go():
        from .browser import BrowserPool
        from .captcha import TwoCaptcha
        from .leads import load_leads
        try:
            leads, cols = load_leads(cfg.path(cfg.leads_csv), cfg.columns)
            console.print(f"[green]✓[/] Leads CSV: {len(leads)} rows, columns → {cols}")
        except Exception as e:  # noqa: BLE001
            console.print(f"[red]✗[/] Leads CSV: {e}")
        if cfg.gemini.api_key:
            try:
                s, _ = await r.gemini.write_message({"company": "Acme Plumbing"}, "Title: Acme Plumbing – 24/7 emergency plumbers in Austin")
                console.print(f"[green]✓[/] Gemini ({cfg.gemini.model}) works. Sample subject: {s!r}")
            except Exception as e:  # noqa: BLE001
                console.print(f"[red]✗[/] Gemini: {e}")
        if cfg.captcha.enabled:
            solver = TwoCaptcha(cfg.captcha.api_key)
            try:
                console.print(f"[green]✓[/] 2captcha balance: ${await solver.balance():.2f}")
            except Exception as e:  # noqa: BLE001
                console.print(f"[red]✗[/] 2captcha: {e}")
            finally:
                await solver.close()
        else:
            console.print("[dim]–[/] Captcha solving disabled")
        async with BrowserPool(cfg) as pool:
            for label, use in (("Direct IP", False), ("Proxy IP", True)):
                if use and not cfg.proxy.enabled:
                    console.print("[dim]–[/] Proxy disabled")
                    continue
                try:
                    async with pool.context(use_proxy=use) as ctx:
                        page = await ctx.new_page()
                        await page.goto("https://api.ipify.org?format=json")
                        console.print(f"[green]✓[/] {label}: {await page.inner_text('body')}")
                except Exception as e:  # noqa: BLE001
                    console.print(f"[red]✗[/] {label}: {str(e).splitlines()[0]}")

    asyncio.run(go())


if __name__ == "__main__":
    app()
