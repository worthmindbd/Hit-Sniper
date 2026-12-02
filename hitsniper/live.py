"""Live view: one slot per concurrent browser, streaming frames from Chromium's screencast (CDP)."""
from __future__ import annotations

import asyncio
import base64
import time
from dataclasses import dataclass, field

from playwright.async_api import Page

SCREENCAST = {"format": "jpeg", "quality": 50, "maxWidth": 1024, "maxHeight": 640, "everyNthFrame": 1}


@dataclass
class Slot:
    index: int
    state: str = "idle"          # idle | working
    lead_id: int | None = None
    domain: str = ""
    url: str = ""
    stage: str = "Waiting"
    started_at: float | None = None
    result: str = ""
    result_level: str = ""
    done: int = 0                # sites this browser has finished in the current job
    frame_b64: str | None = None   # JPEG, base64 (as Chromium sends it)
    frame_id: int = 0
    changed: asyncio.Event = field(default_factory=asyncio.Event)
    on_change: object = None       # hub callback
    _cdp: object | None = None

    @property
    def frame(self) -> bytes | None:
        return base64.b64decode(self.frame_b64) if self.frame_b64 else None

    def notify(self) -> None:
        """Wake every viewer waiting on this slot (broadcast: swap in a fresh event, set the old one)."""
        old, self.changed = self.changed, asyncio.Event()
        old.set()
        if callable(self.on_change):
            self.on_change()

    def public(self) -> dict:
        return {
            "index": self.index, "state": self.state, "lead_id": self.lead_id, "domain": self.domain, "url": self.url,
            "stage": self.stage, "started_at": self.started_at, "result": self.result, "result_level": self.result_level,
            "done": self.done, "frame_id": self.frame_id, "has_frame": self.frame_b64 is not None,
        }


class LiveHub:
    def __init__(self) -> None:
        self.slots: list[Slot] = []
        self.job_id: int | None = None
        self.headless = True
        self.any_change = asyncio.Event()

    def _poke(self) -> None:
        old, self.any_change = self.any_change, asyncio.Event()
        old.set()

    def reset(self, count: int, job_id: int | None, headless: bool) -> None:
        for s in self.slots:
            s.notify()  # wake streams so they notice the new job
        self.slots = [Slot(index=i, on_change=self._poke) for i in range(count)]
        self._poke()
        self.job_id = job_id
        self.headless = headless

    def slot(self, i: int | None) -> Slot | None:
        return self.slots[i] if i is not None and 0 <= i < len(self.slots) else None

    def start(self, i: int, lead: dict) -> None:
        if s := self.slot(i):
            s.state, s.lead_id, s.domain, s.url = "working", lead["id"], lead["domain"] or "", lead["url"] or ""
            s.stage, s.started_at, s.result, s.result_level = "Starting browser", time.time(), "", ""
            s.frame_b64 = None
            s.notify()

    def stage(self, i: int | None, text: str) -> None:
        if s := self.slot(i):
            s.stage = text

    def finish(self, i: int, result: str, level: str) -> None:
        if s := self.slot(i):
            s.state, s.stage, s.result, s.result_level = "idle", "Waiting for the next site", result, level
            s.done += 1
            s._cdp = None
            s.notify()

    async def attach(self, i: int | None, page: Page) -> None:
        """Start streaming this page's screen into the slot."""
        s = self.slot(i)
        if not s:
            return

        def on_frame(params: dict) -> None:
            s.frame_b64 = params["data"]
            s.frame_id += 1
            s.notify()
            if s._cdp is cdp:
                asyncio.ensure_future(_ack(cdp, params["sessionId"]))

        def on_nav(frame) -> None:
            if frame == page.main_frame:
                s.url = frame.url

        try:
            cdp = await page.context.new_cdp_session(page)
            s._cdp = cdp
            cdp.on("Page.screencastFrame", on_frame)
            page.on("framenavigated", on_nav)
            await cdp.send("Page.startScreencast", SCREENCAST)
        except Exception:  # noqa: BLE001 - preview is best effort; never break the actual work
            s._cdp = None

    def snapshot(self) -> dict:
        return {"job_id": self.job_id, "headless": self.headless, "slots": [s.public() for s in self.slots]}

    async def wait(self, timeout: float) -> bool:
        """Until any slot changes (new frame, stage end, new job) or the timeout passes. True if something changed."""
        try:
            await asyncio.wait_for(self.any_change.wait(), timeout)
            return True
        except asyncio.TimeoutError:
            return False


async def _ack(cdp, session_id: int) -> None:
    try:
        await cdp.send("Page.screencastFrameAck", {"sessionId": session_id})
    except Exception:  # noqa: BLE001 - page already closed
        pass


hub = LiveHub()
