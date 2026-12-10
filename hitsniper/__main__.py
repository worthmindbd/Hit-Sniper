"""Command line: `hitsniper ui` starts the web app. The other commands run the same jobs from the terminal."""
from __future__ import annotations

import asyncio
import os
from pathlib import Path

import typer
from dotenv import load_dotenv
from rich.console import Console
from rich.table import Table

from .paths import ROOT, db_path

load_dotenv(ROOT / ".env")
load_dotenv(Path.cwd() / ".env")

app = typer.Typer(add_completion=False, no_args_is_help=True,
                  help="Hit-Sniper — contact-form outreach. Run `hitsniper ui` and open the browser.")
console = Console()

STYLE = {"success": "green", "error": "red", "warn": "yellow", "skip": "dim", "action": "bold cyan", "info": "blue"}
ICON = {"success": "✓", "error": "✗", "warn": "!", "skip": "–", "action": "→", "info": "·"}


class ConsoleReporter:
    def log(self, level: str, message: str, lead: dict | None = None) -> None:
        who = f"[bold]{lead['domain'] or lead['url']}[/] " if lead else ""
        console.print(f"[{STYLE.get(level, 'white')}]{ICON.get(level, '·')}[/] {who}{message}")

    def progress(self, done: int, total: int, **counts: int) -> None:
        pass


def _db():
    from .db import DB
    return DB(db_path())


def _campaign(d, name_or_id: str) -> dict:
    c = d.campaign(int(name_or_id)) if name_or_id.isdigit() else d.campaign_by_name(name_or_id)
    if not c:
        console.print(f"[red]Campaign {name_or_id!r} not found.[/] See `hitsniper campaigns`.")
        raise typer.Exit(1)
    return c


@app.command()
def ui(host: str = typer.Option("127.0.0.1", help="Use 0.0.0.0 on a VPS (requires HITSNIPER_PASSWORD)"),
       port: int = typer.Option(8000),
       reload: bool = typer.Option(False, help="Auto-reload on code changes (development)")):
    """Start the web UI."""
    import uvicorn
    if host not in ("127.0.0.1", "localhost") and not os.environ.get("HITSNIPER_PASSWORD"):
        console.print("[red]Refusing to listen on a public address without a password.[/] "
                      "Set HITSNIPER_PASSWORD in .env (or the environment) first.")
        raise typer.Exit(1)
    console.print(f"\n  [bold]Hit-Sniper[/] → [link=http://{host}:{port}]http://{'localhost' if host == '127.0.0.1' else host}:{port}[/link]\n")
    # Proxy headers are handled inside the app (see server.ClientAddress), configured by HITSNIPER_TRUSTED_PROXIES.
    uvicorn.run("hitsniper.server:app", host=host, port=port, reload=reload, log_level="warning",
                proxy_headers=False)


@app.command()
def campaigns():
    """List campaigns."""
    d = _db()
    t = Table("ID", "Name", "Leads", "Ready", "Sent", "Replied", "Emails")
    for c in d.campaigns():
        s = d.stats(c["id"])
        t.add_row(str(c["id"]), c["name"], str(s["total"]), str(s["by_status"]["ready"]), str(s["sent"]),
                  str(s["replied"]), str(s["emails"]))
    console.print(t)


@app.command("import")
def import_csv(csv_path: Path, campaign: str = typer.Option(..., "--campaign", "-C", help="Campaign name (created if new)")):
    """Import a leads CSV into a campaign."""
    from .leads import load_leads
    d = _db()
    c = d.campaign_by_name(campaign) or d.campaign(d.create_campaign(campaign))
    leads, cols = load_leads(csv_path, c["settings"].columns)
    r = d.add_leads(c["id"], leads, cols)
    console.print(f"Imported {r['added']} lead(s) into [bold]{c['name']}[/] (#{c['id']}) — "
                  f"{r['duplicates']} duplicate(s), {r['invalid']} invalid. Columns: {cols}")


def _run(campaign: str | None, coro_fn):
    from .runner import Runner
    d = _db()
    c = _campaign(d, campaign) if campaign else None
    runner = Runner(d, d.get_settings(), c, ConsoleReporter())
    try:
        asyncio.run(coro_fn(runner))
    except KeyboardInterrupt:
        console.print("[yellow]Interrupted.[/]")
    if c:
        s = d.stats(c["id"])
        console.print(f"\n[bold]{c['name']}[/]: {s['total']} leads · {s['by_status']['ready']} ready · {s['sent']} sent · "
                      f"{s['by_status']['email_only']} email-only · {s['by_status']['skipped']} skipped · "
                      f"{s['by_status']['failed']} failed · {s['emails']} emails")


@app.command()
def prepare(campaign: str = typer.Option(..., "--campaign", "-C"), limit: int = 0, retry: bool = False):
    """Visit sites, find forms + emails, write messages."""
    _run(campaign, lambda r: r.prepare(limit or None, retry))


@app.command()
def send(campaign: str = typer.Option(..., "--campaign", "-C"), limit: int = 0,
         dry_run: bool = typer.Option(False, "--dry-run"), retry_failed: bool = False):
    """Submit forms for approved leads."""
    _run(campaign, lambda r: r.send(dry_run, retry_failed, limit or None))


@app.command()
def replies(since_days: int = typer.Option(30, min=1, max=365)):
    """Check the inbox for replies and opt-outs."""
    _run(None, lambda r: r.check_replies(since_days))


@app.command()
def export(campaign: str = typer.Option(..., "--campaign", "-C"), out: Path = Path(".")):
    """Write results.csv, emails.csv and skipped.csv."""
    from .reports import KINDS, export_csv
    d = _db()
    c = _campaign(d, campaign)
    out.mkdir(parents=True, exist_ok=True)
    for kind in KINDS:
        (out / f"{kind}.csv").write_text(export_csv(d, c["id"], kind))
        console.print(f"Wrote {out / f'{kind}.csv'}")


if __name__ == "__main__":
    app()
