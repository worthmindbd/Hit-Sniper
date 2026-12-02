"""Background jobs for the web UI: one job runs at a time; logs are stored and streamed live (SSE)."""
from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field

from .db import DB
from .live import hub
from .runner import Runner

KINDS = {"prepare", "send", "dry_run", "check_replies"}
LEVELS = {"info", "success", "warn", "error", "skip", "action"}


class Busy(Exception):
    pass


@dataclass
class Job:
    id: int
    kind: str
    campaign_id: int | None
    runner: Runner | None = None
    task: asyncio.Task | None = None
    subscribers: set[asyncio.Queue] = field(default_factory=set)
    progress: dict = field(default_factory=lambda: {"done": 0, "total": 0})
    last_saved: float = 0.0


class JobReporter:
    def __init__(self, manager: "JobManager", job: Job):
        self.m, self.job = manager, job

    def log(self, level: str, message: str, lead: dict | None = None) -> None:
        entry = self.m.db.add_log(self.job.id, level if level in LEVELS else "info", message,
                                  lead["domain"] or "" if lead else "", lead["id"] if lead else None)
        self.m.broadcast(self.job, {"type": "log", **entry})
        if lead:
            self.m.broadcast(self.job, {"type": "lead", "lead_id": lead["id"]})

    def progress(self, done: int, total: int, **counts: int) -> None:
        self.job.progress = {"done": done, "total": total, **counts}
        self.m.broadcast(self.job, {"type": "progress", **self.job.progress})
        if time.monotonic() - self.job.last_saved > 2 or done == total:
            self.m.db.update_job_stats(self.job.id, self.job.progress)
            self.job.last_saved = time.monotonic()


class JobManager:
    def __init__(self, db: DB):
        self.db = db
        self.current: Job | None = None
        db.mark_stale_jobs()

    def running(self) -> Job | None:
        if self.current and self.current.task and not self.current.task.done():
            return self.current
        return None

    def start(self, kind: str, campaign_id: int | None, params: dict) -> int:
        if kind not in KINDS:
            raise ValueError(f"Unknown job type {kind}")
        if (cur := self.running()) is not None:
            raise Busy(f"Another job is running ({cur.kind.replace('_', ' ')} #{cur.id}). Stop it or wait for it to finish.")
        campaign = self.db.campaign(campaign_id) if campaign_id else None
        if kind != "check_replies" and not campaign:
            raise ValueError("Campaign not found")
        job = Job(id=self.db.create_job(kind, campaign_id, params), kind=kind, campaign_id=campaign_id)
        job.runner = Runner(self.db, self.db.get_settings(), campaign, JobReporter(self, job), live=hub, job_id=job.id)
        job.task = asyncio.create_task(self._run(job, params))
        self.current = job
        return job.id

    async def _run(self, job: Job, params: dict) -> None:
        r = job.runner
        assert r
        status, error = "completed", ""
        try:
            if job.kind == "prepare":
                await r.prepare(params.get("limit") or None, params.get("retry", False), params.get("lead_ids"))
            elif job.kind in ("send", "dry_run"):
                await r.send(job.kind == "dry_run", params.get("retry_failed", False), params.get("limit") or None,
                             params.get("lead_ids"))
            elif job.kind == "check_replies":
                await r.check_replies(params.get("since_days", 30))
            if r.cancelled:
                status = "stopped"
        except asyncio.CancelledError:
            status = "stopped"
        except Exception as e:  # noqa: BLE001
            status, error = "failed", str(e)[:500]
            r.r.log("error", f"Job failed: {error}")
        finally:
            stats = {**job.progress, **r.counts}
            finished_at = self.db.finish_job(job.id, status, stats, error)
            self.broadcast(job, {"type": "status", "status": status, "error": error, "stats": stats,
                                 "finished_at": finished_at})
            for q in list(job.subscribers):
                q.put_nowait(None)

    def stop(self, job_id: int) -> bool:
        job = self.running()
        if not job or job.id != job_id:
            return False
        assert job.runner
        job.runner.stop()  # in-flight leads finish (never cut a submission in half); queued ones don't start
        job.runner.r.log("warn", "Stopping — finishing the sites already in progress…")
        if job.kind in ("prepare", "check_replies"):
            asyncio.get_running_loop().call_later(20, lambda: job.task and not job.task.done() and job.task.cancel())
        return True

    def broadcast(self, job: Job, event: dict) -> None:
        for q in list(job.subscribers):
            q.put_nowait(event)

    def subscribe(self, job_id: int) -> asyncio.Queue | None:
        job = self.running()
        if not job or job.id != job_id:
            return None
        q: asyncio.Queue = asyncio.Queue()
        job.subscribers.add(q)
        return q

    def unsubscribe(self, job_id: int, q: asyncio.Queue) -> None:
        if self.current and self.current.id == job_id:
            self.current.subscribers.discard(q)

    def snapshot(self) -> dict | None:
        job = self.running()
        if not job:
            return None
        return {**(self.db.job(job.id) or {}), "progress": job.progress}
