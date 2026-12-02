"""Finding contact pages, extracting email addresses, and reading site text for personalization."""
from __future__ import annotations

import re
from urllib.parse import urljoin, urlparse

from playwright.async_api import Page

from .leads import domain_of

CONTACT_PATHS = ["/contact", "/contact-us", "/contactus", "/contact.html", "/get-in-touch", "/kontakt", "/contacto"]

# (regex on link text/href, score)
CONTACT_HINTS = [
    (re.compile(r"\bcontact\b|contact[-_ ]?us", re.I), 10),
    (re.compile(r"get[-_ ]in[-_ ]touch|reach[-_ ]us|talk[-_ ]to[-_ ]us|write[-_ ]to[-_ ]us|say[-_ ]hello", re.I), 9),
    (re.compile(r"kontakt|contacto|contato|contatti|contactez|nous[-_ ]contacter", re.I), 9),
    (re.compile(r"enquir|inquir", re.I), 7),
    (re.compile(r"support|help[-_ ]?desk", re.I), 3),
    (re.compile(r"quote|consultation|book[-_ ]a[-_ ]call", re.I), 2),
]
ABOUT_HINT = re.compile(r"\babout\b|about[-_ ]us|who[-_ ]we[-_ ]are|our[-_ ]story|company", re.I)

BLOCK_TITLES = re.compile(r"just a moment|attention required|access denied|forbidden|are you a robot|security check", re.I)

NO_SOLICITATION = [
    "no solicitation", "no solicitations", "no soliciting", "do not solicit", "no sales inquiries",
    "no sales calls", "no sales pitches", "no vendors", "no vendor solicitations", "no unsolicited",
    "we do not accept unsolicited", "not accepting solicitations", "no marketing emails",
    "no agencies", "agencies need not apply", "not for sales inquiries", "not for solicitations",
]

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}")
JUNK_EMAIL_SUFFIX = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".css", ".js", ".ico")
JUNK_EMAIL_DOMAINS = {
    "example.com", "example.org", "domain.com", "yourdomain.com", "email.com", "yoursite.com",
    "sentry.io", "wixpress.com", "sentry.wixpress.com", "sentry-next.wixpress.com", "mysite.com",
    "company.com", "test.com", "website.com",
}
JUNK_EMAIL_LOCAL = re.compile(r"^(name|your\.?name|john\.?doe|jane\.?doe|user|someone|email|you)$", re.I)

EXTRACT_JS = r"""
() => {
  const out = [];
  document.querySelectorAll('a[href^="mailto:" i]').forEach(a => {
    const addr = decodeURIComponent(a.getAttribute('href').slice(7).split('?')[0]);
    addr.split(/[,;]/).forEach(e => out.push({email: e.trim(), type: 'mailto'}));
  });
  // Cloudflare email obfuscation
  document.querySelectorAll('[data-cfemail]').forEach(el => {
    const hex = el.getAttribute('data-cfemail'); const key = parseInt(hex.substr(0, 2), 16); let s = '';
    for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.substr(i, 2), 16) ^ key);
    out.push({email: s, type: 'cloudflare'});
  });
  const links = [...document.querySelectorAll('a[href]')].map(a => ({
    href: a.href, text: (a.innerText || a.getAttribute('aria-label') || a.title || '').trim().slice(0, 80)
  }));
  const meta = document.querySelector('meta[name="description"]')?.content || '';
  const heads = [...document.querySelectorAll('h1,h2')].map(h => h.innerText.trim()).filter(Boolean).slice(0, 8);
  const text = document.body ? document.body.innerText : '';
  return {emails: out, links, title: document.title || '', meta, heads, text};
}
"""


def clean_email(raw: str) -> str | None:
    e = raw.strip().strip(".,;:<>()[]\"'").lower()
    if not EMAIL_RE.fullmatch(e) or e.endswith(JUNK_EMAIL_SUFFIX):
        return None
    local, _, dom = e.partition("@")
    if dom in JUNK_EMAIL_DOMAINS or JUNK_EMAIL_LOCAL.match(local) or re.fullmatch(r"[0-9a-f]{20,}", local):
        return None
    return e


async def load(page: Page, url: str) -> tuple[bool, str]:
    """Navigate; returns (ok, problem). Waits briefly for JS-rendered content."""
    try:
        resp = await page.goto(url, wait_until="domcontentloaded")
    except Exception as e:  # noqa: BLE001 - network errors come in many shapes
        return False, f"unreachable: {str(e).splitlines()[0][:150]}"
    try:
        await page.wait_for_load_state("networkidle", timeout=8000)
    except Exception:  # noqa: BLE001 - busy sites never go idle; that's fine
        pass
    if resp is not None and resp.status >= 400 and resp.status not in (403, 503):
        return False, f"http_{resp.status}"
    title = await page.title()
    if BLOCK_TITLES.search(title) or (resp is not None and resp.status in (403, 503)):
        return False, f"blocked: {title[:80] or (resp.status if resp else '')}"
    return True, ""


async def open_site(page: Page, url: str) -> tuple[bool, str]:
    ok, problem = await load(page, url)
    if ok or not problem.startswith("unreachable") or not url.startswith("https://"):
        return ok, problem
    alts = []
    if "://www." not in url:
        alts.append(url.replace("https://", "https://www.", 1))
    alts.append(url.replace("https://", "http://", 1))
    if "://www." not in url:
        alts.append(url.replace("https://", "http://www.", 1))
    for alt in alts:
        ok2, _ = await load(page, alt)
        if ok2:
            return True, ""
    return ok, problem


async def scan_page(page: Page) -> dict:
    data = await page.evaluate(EXTRACT_JS)
    found = {}
    for item in data["emails"]:
        e = clean_email(item["email"])
        if e:
            found.setdefault(e, item["type"])
    for m in EMAIL_RE.findall(data["text"]):
        e = clean_email(m)
        if e:
            found.setdefault(e, "text")
    data["emails"] = found
    return data


def rank_links(links: list[dict], site_domain: str) -> tuple[list[str], str | None]:
    """Returns (contact page candidates best-first, about page url)."""
    scored: dict[str, int] = {}
    about = None
    for link in links:
        href = link["href"].split("#")[0]
        parsed = urlparse(href)
        if parsed.scheme not in ("http", "https") or domain_of(href) != site_domain:
            continue
        if re.search(r"\.(pdf|jpe?g|png|zip|docx?)$", parsed.path, re.I):
            continue
        hay = f"{link['text']} {parsed.path}"
        score = max((s for rx, s in CONTACT_HINTS if rx.search(hay)), default=0)
        if score:
            scored[href] = max(scored.get(href, 0), score)
        elif about is None and ABOUT_HINT.search(hay):
            about = href
    return sorted(scored, key=lambda h: -scored[h]), about


def guess_paths(base_url: str) -> list[str]:
    return [urljoin(base_url + "/", p.lstrip("/")) for p in CONTACT_PATHS]


def mentions_no_solicitation(text: str) -> str | None:
    low = text.lower()
    return next((p for p in NO_SOLICITATION if p in low), None)


def summarize(data: dict, limit: int = 2500) -> str:
    parts = [f"Title: {data['title']}"]
    if data["meta"]:
        parts.append(f"Description: {data['meta']}")
    if data["heads"]:
        parts.append("Headings: " + " | ".join(data["heads"]))
    body = re.sub(r"\s+", " ", data["text"]).strip()
    parts.append("Text: " + body[:limit])
    return "\n".join(parts)
