"""Playwright browser management: one browser, one fresh context (and proxy session) per lead."""
from __future__ import annotations

import asyncio
import random
import secrets
from contextlib import asynccontextmanager

from playwright.async_api import Browser, BrowserContext, Locator, Playwright, async_playwright

from .settings import Settings

VIEWPORTS = [(1366, 768), (1440, 900), (1536, 864), (1920, 1080), (1280, 800)]

INIT_SCRIPT = """
Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
"""


class BrowserPool:
    def __init__(self, cfg: Settings):
        self.cfg = cfg
        self._pw: Playwright | None = None
        self._browser: Browser | None = None
        self.user_agent = ""

    async def __aenter__(self) -> "BrowserPool":
        self._pw = await async_playwright().start()
        try:
            self._browser = await self._pw.chromium.launch(
                headless=self.cfg.browser.headless,
                args=["--disable-blink-features=AutomationControlled"],
            )
        except BaseException:
            # __aexit__ doesn't run when __aenter__ fails: stop the Playwright driver here or it's left running.
            await self._pw.stop()
            self._pw = None
            raise
        major = self._browser.version.split(".")[0]
        self.user_agent = (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            f"(KHTML, like Gecko) Chrome/{major}.0.0.0 Safari/537.36"
        )
        return self

    async def __aexit__(self, *exc) -> None:
        if self._browser:
            await self._browser.close()
        if self._pw:
            await self._pw.stop()

    def proxy_settings(self, country: str = "") -> dict | None:
        p = self.cfg.proxy
        if not p.enabled or not p.server:
            return None
        session = secrets.token_hex(6)
        country = (country or p.default_country or "").lower()

        def fill(s: str) -> str:
            return s.replace("{session}", session).replace("{country}", country)

        settings = {"server": fill(p.server)}
        if p.username:
            settings["username"] = fill(p.username)
        if p.password:
            settings["password"] = fill(p.password)
        return settings

    @asynccontextmanager
    async def context(self, country: str = "", use_proxy: bool = True):
        assert self._browser
        w, h = random.choice(VIEWPORTS)
        ctx: BrowserContext = await self._browser.new_context(
            user_agent=self.user_agent,
            viewport={"width": w, "height": h},
            locale="en-US",
            proxy=self.proxy_settings(country) if use_proxy else None,
            ignore_https_errors=True,
        )
        ctx.set_default_timeout(self.cfg.browser.page_timeout_seconds * 1000)
        await ctx.add_init_script(INIT_SCRIPT)
        try:
            yield ctx
        finally:
            await ctx.close()


async def pause(lo: float = 0.3, hi: float = 1.2) -> None:
    await asyncio.sleep(random.uniform(lo, hi))


async def human_type(locator: Locator, text: str) -> None:
    """Type short values key-by-key; paste long ones (messages) to keep runs fast."""
    await locator.click()
    await locator.fill("")
    if len(text) <= 60:
        await locator.press_sequentially(text, delay=random.randint(35, 110))
    else:
        await locator.fill(text)
        await locator.press("End")
