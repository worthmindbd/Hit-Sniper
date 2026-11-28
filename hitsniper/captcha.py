"""Captcha detection, solving via 2captcha, and token injection."""
from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass

import httpx
from playwright.async_api import Frame

DETECT_JS = r"""
() => {
  const q = s => document.querySelector(s);
  const param = (src, k) => { try { return new URL(src).searchParams.get(k); } catch (e) { return null; } };
  let el;
  if ((el = q('.cf-turnstile[data-sitekey], [data-sitekey^="0x4"]')))
    return {type: 'turnstile', sitekey: el.dataset.sitekey, action: el.dataset.action || null,
            cdata: el.dataset.cdata || null, callback: el.dataset.callback || null};
  if ((el = q('.h-captcha[data-sitekey]')))
    return {type: 'hcaptcha', sitekey: el.dataset.sitekey, callback: el.dataset.callback || null};
  const iframes = [...document.querySelectorAll('iframe[src]')].map(f => f.src);
  let src;
  if ((src = iframes.find(s => s.includes('challenges.cloudflare.com')))) {
    const m = src.match(/(0x4[A-Za-z0-9_-]{10,})/);
    if (m) return {type: 'turnstile', sitekey: m[1]};
  }
  if ((src = iframes.find(s => s.includes('hcaptcha.com') && param(s, 'sitekey'))))
    return {type: 'hcaptcha', sitekey: param(src, 'sitekey')};
  const scripts = [...document.querySelectorAll('script[src]')].map(s => s.src);
  const enterprise = scripts.some(s => s.includes('recaptcha/enterprise.js'));
  const v3script = scripts.find(s => /recaptcha\/(api|enterprise)\.js/.test(s) && param(s, 'render') && param(s, 'render') !== 'explicit');
  if (v3script) return {type: 'recaptcha_v3', sitekey: param(v3script, 'render'), enterprise};
  if ((el = q('.g-recaptcha[data-sitekey], [data-sitekey]:not([data-sitekey^="0x4"])')))
    return {type: 'recaptcha_v2', sitekey: el.dataset.sitekey, invisible: el.dataset.size === 'invisible',
            callback: el.dataset.callback || null, enterprise};
  if ((src = iframes.find(s => /recaptcha\/(api2|enterprise)\/anchor/.test(s))))
    return {type: 'recaptcha_v2', sitekey: param(src, 'k'), invisible: param(src, 'size') === 'invisible', enterprise};
  return null;
}
"""

INJECT_JS = r"""
({type, token, callback, invisible}) => {
  const setAll = sel => document.querySelectorAll(sel).forEach(t => { t.value = token; if (t.tagName === 'TEXTAREA') t.innerHTML = token; });
  const call = name => { try { const fn = name && name.split('.').reduce((o, k) => o && o[k], window); if (typeof fn === 'function') fn(token); } catch (e) {} };
  if (type.startsWith('recaptcha')) {
    setAll('textarea[name="g-recaptcha-response"], #g-recaptcha-response, input[name="g-recaptcha-response"], input[name*="recaptcha" i][type="hidden"]');
    if (window.grecaptcha) {
      const p = () => Promise.resolve(token);
      try { grecaptcha.execute = p; grecaptcha.getResponse = () => token; } catch (e) {}
      try { if (grecaptcha.enterprise) { grecaptcha.enterprise.execute = p; grecaptcha.enterprise.getResponse = () => token; } } catch (e) {}
    }
    if (callback) call(callback);
    else if (type === 'recaptcha_v2' && window.___grecaptcha_cfg) {
      // find widget callbacks registered via grecaptcha.render({callback})
      const seen = new Set();
      const walk = (o, depth) => {
        if (!o || typeof o !== 'object' || depth > 4 || seen.has(o)) return; seen.add(o);
        for (const k in o) { const v = o[k]; if (k === 'callback') { if (typeof v === 'function') v(token); else if (typeof v === 'string') call(v); } else walk(v, depth + 1); }
      };
      try { Object.values(___grecaptcha_cfg.clients || {}).forEach(c => walk(c, 0)); } catch (e) {}
    }
  } else if (type === 'hcaptcha') {
    setAll('textarea[name="h-captcha-response"], textarea[name="g-recaptcha-response"]');
    if (callback) call(callback);
  } else if (type === 'turnstile') {
    setAll('input[name="cf-turnstile-response"], input[name="cf_turnstile_response"]');
    try { if (window.turnstile) window.turnstile.getResponse = () => token; } catch (e) {}
    if (callback) call(callback);
  }
  return true;
}
"""


@dataclass
class CaptchaInfo:
    type: str
    sitekey: str
    data: dict


class CaptchaError(Exception):
    pass


async def detect(frames: list[Frame]) -> CaptchaInfo | None:
    for frame in frames:
        try:
            found = await frame.evaluate(DETECT_JS)
        except Exception:  # noqa: BLE001 - detached/cross-origin frames
            continue
        if found and found.get("sitekey"):
            return CaptchaInfo(type=found["type"], sitekey=found["sitekey"], data=found)
    return None


async def inject(frame: Frame, info: CaptchaInfo, token: str) -> None:
    await frame.evaluate(INJECT_JS, {
        "type": info.type, "token": token,
        "callback": info.data.get("callback"), "invisible": bool(info.data.get("invisible")),
    })


class TwoCaptcha:
    BASE = "https://api.2captcha.com"

    def __init__(self, api_key: str, timeout: int = 180):
        self.api_key = api_key
        self.timeout = timeout
        self.http = httpx.AsyncClient(timeout=30)

    async def close(self) -> None:
        await self.http.aclose()

    async def _post(self, endpoint: str, payload: dict) -> dict:
        r = await self.http.post(f"{self.BASE}/{endpoint}", json={"clientKey": self.api_key, **payload})
        r.raise_for_status()
        data = r.json()
        if data.get("errorId"):
            raise CaptchaError(f"{data.get('errorCode')}: {data.get('errorDescription', '')}")
        return data

    async def balance(self) -> float:
        return float((await self._post("getBalance", {}))["balance"])

    def _task(self, info: CaptchaInfo, url: str, user_agent: str) -> dict:
        d = info.data
        if info.type == "recaptcha_v2":
            task = {"type": "RecaptchaV2TaskProxyless", "websiteURL": url, "websiteKey": info.sitekey,
                    "isInvisible": bool(d.get("invisible")), "userAgent": user_agent}
            if d.get("enterprise"):
                task["type"] = "RecaptchaV2EnterpriseTaskProxyless"
            return task
        if info.type == "recaptcha_v3":
            return {"type": "RecaptchaV3TaskProxyless", "websiteURL": url, "websiteKey": info.sitekey,
                    "minScore": 0.7, "pageAction": d.get("action") or "submit", "isEnterprise": bool(d.get("enterprise"))}
        if info.type == "hcaptcha":
            return {"type": "HCaptchaTaskProxyless", "websiteURL": url, "websiteKey": info.sitekey, "userAgent": user_agent}
        if info.type == "turnstile":
            task = {"type": "TurnstileTaskProxyless", "websiteURL": url, "websiteKey": info.sitekey}
            if d.get("action"):
                task["action"] = d["action"]
            if d.get("cdata"):
                task["data"] = d["cdata"]
            return task
        raise CaptchaError(f"unsupported captcha type {info.type}")

    async def solve(self, info: CaptchaInfo, url: str, user_agent: str) -> tuple[str, float]:
        """Returns (token, cost_usd)."""
        created = await self._post("createTask", {"task": self._task(info, url, user_agent)})
        task_id = created["taskId"]
        deadline = time.monotonic() + self.timeout
        await asyncio.sleep(10)
        while time.monotonic() < deadline:
            res = await self._post("getTaskResult", {"taskId": task_id})
            if res.get("status") == "ready":
                sol = res.get("solution", {})
                token = sol.get("gRecaptchaResponse") or sol.get("token") or sol.get("text")
                if not token:
                    raise CaptchaError(f"no token in solution: {list(sol)}")
                return token, float(res.get("cost") or 0)
            await asyncio.sleep(5)
        raise CaptchaError("timed out waiting for 2captcha")


TOKEN_JS = r"""
() => {
  const sel = 'textarea[name="g-recaptcha-response"], textarea[name="h-captcha-response"], input[name="cf-turnstile-response"]';
  const t = [...document.querySelectorAll(sel)].map(e => e.value).find(v => v && v.length > 20);
  return t || null;
}
"""


def needs_human(info: CaptchaInfo) -> bool:
    """Visible challenges a person (or 2captcha) has to solve. Invisible ones run by themselves in a real browser."""
    return info.type == "hcaptcha" or (info.type == "recaptcha_v2" and not info.data.get("invisible"))


async def wait_for_manual(frames: list[Frame], seconds: int) -> str | None:
    """Poll until someone solves the captcha in the visible browser window."""
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        for frame in frames:
            try:
                token = await frame.evaluate(TOKEN_JS)
            except Exception:  # noqa: BLE001
                continue
            if token:
                return token
        await asyncio.sleep(1)
    return None
