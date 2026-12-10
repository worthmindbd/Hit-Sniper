"""Contact form detection, field classification, filling, submission and confirmation checks."""
from __future__ import annotations

import asyncio
import re
import time
from dataclasses import dataclass, field

from playwright.async_api import Frame, Page

from .browser import human_type, pause
from .settings import Sender

SCAN_JS = r"""
() => {
  const scrollX = window.scrollX, scrollY = window.scrollY;
  const shown = el => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    if (r.right + scrollX < 0 || r.bottom + scrollY < 0) return false;  // pushed off-screen (honeypot)
    for (let p = el; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return false;
    }
    return true;
  };
  const clean = t => (t || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const labelOf = el => {
    if (el.labels && el.labels.length) return clean([...el.labels].map(l => l.innerText).join(' '));
    if (el.getAttribute('aria-label')) return clean(el.getAttribute('aria-label'));
    const by = el.getAttribute('aria-labelledby');
    if (by) { const t = by.split(' ').map(id => document.getElementById(id)?.innerText || '').join(' '); if (t.trim()) return clean(t); }
    const wrap = el.closest('.form-group, .field, .form-field, .gfield, .wpforms-field, .elementor-field-group, .hs-form-field, li, p, label, div');
    const l = wrap && wrap.querySelector('label, legend, .label, .gfield_label');
    return clean(l ? l.innerText : '');
  };

  const containers = [...document.forms];
  // Builders that skip <form>: climb from loose textareas to a block holding a button.
  document.querySelectorAll('textarea').forEach(t => {
    if (t.closest('form') || !shown(t)) return;
    let p = t.parentElement;
    while (p && p !== document.body) {
      if (p.querySelector('button, input[type=submit], [role=button]') && p.querySelectorAll('input, textarea, select').length >= 2) {
        if (!containers.includes(p)) containers.push(p);
        break;
      }
      p = p.parentElement;
    }
  });

  const out = [];
  containers.forEach((c, ci) => {
    c.setAttribute('data-hs-c', ci);
    const els = [...c.querySelectorAll('input, textarea, select')];
    const fields = [];
    let password = false;
    els.forEach((el, i) => {
      const type = (el.getAttribute('type') || el.tagName).toLowerCase();
      if (type === 'password') password = true;
      if (['hidden', 'submit', 'button', 'image', 'reset', 'file', 'search'].includes(type)) return;
      const isBox = type === 'checkbox' || type === 'radio';
      const label = labelOf(el);
      const visible = isBox ? (shown(el) || [...(el.labels || [])].some(shown) || shown(el.parentElement)) : shown(el);
      if (!visible || el.disabled || el.readOnly) return;
      const key = `${ci}-${i}`;
      el.setAttribute('data-hs-f', key);
      fields.push({
        key, tag: el.tagName.toLowerCase(), type, name: el.name || '', id: el.id || '',
        placeholder: el.getAttribute('placeholder') || '', label,
        autocomplete: el.getAttribute('autocomplete') || '',
        required: el.required || el.getAttribute('aria-required') === 'true' || /\*/.test(label),
        maxlength: el.maxLength > 0 ? el.maxLength : null,
        value: isBox ? el.value : '',
        options: el.tagName === 'SELECT' ? [...el.options].slice(0, 300).map(o => ({value: o.value, text: clean(o.text)})) : null,
      });
    });
    const btns = [...c.querySelectorAll('button, input[type=submit], input[type=button], [role=button], a.button, .btn')].filter(shown);
    const submit = btns.find(b => (b.getAttribute('type') || '').toLowerCase() === 'submit')
      || btns.find(b => /send|submit|contact|get in touch|request|enquir|inquir|\bgo\b/i.test(b.innerText || b.value || ''))
      || (btns.length === 1 ? btns[0] : null);
    document.querySelectorAll(`[data-hs-submit="${ci}"]`).forEach(b => b.removeAttribute('data-hs-submit'));
    if (submit) submit.setAttribute('data-hs-submit', ci);
    out.push({
      index: ci, fields, password, hasSubmit: !!submit,
      submitText: submit ? clean(submit.innerText || submit.value) : '',
      action: c.getAttribute('action') || '', role: c.getAttribute('role') || '',
      text: clean(c.innerText).slice(0, 300), visible: shown(c),
    });
  });
  return out;
}
"""

SUCCESS_RE = re.compile(
    r"thank(s| you)\b|message (has been|was) (sent|received|submitted)|successfully (sent|submitted)|"
    r"we('ll| will) (be in touch|get back|contact you|respond|reply)|received your (message|enquiry|inquiry|request)|"
    r"submission (was )?(successful|received)|form (has been |was )?(sent|submitted)|"
    r"message sent|sent successfully|gracias|merci|danke", re.I)
ERROR_RE = re.compile(
    r"(field|this) is required|required field|please (fill|complete|enter|correct)|is invalid|invalid (email|phone|input)|"
    r"error occurred|failed to send|could not be sent|there was (a|an) (error|problem)|try again|captcha|spam|"
    r"verify (that )?you are (human|not a robot)", re.I)
CONSENT_RE = re.compile(r"agree|consent|privacy|terms|gdpr|accept|permission|authori[sz]e|i understand", re.I)
NEWSLETTER_RE = re.compile(r"newsletter|subscribe|marketing|updates|offers|promotions|mailing list", re.I)
PREFERRED_OPTION_RE = re.compile(r"general|other|inquiry|enquiry|business|partnership|sales|new (client|project|business)|email", re.I)
PLACEHOLDER_OPTION_RE = re.compile(r"^(select|choose|please|--|—|pick|\s*$)", re.I)
ANALYTICS_POST_RE = re.compile(
    r"(google-analytics\.com|analytics\.google\.com|googletagmanager\.com|doubleclick\.net|"
    r"facebook\.com/tr|connect\.facebook\.net|clarity\.ms|hotjar\.com|sentry\.io|ingest\.sentry\.io|"
    r"segment\.(io|com)|mixpanel\.com|amplitude\.com|plausible\.io|matomo|/g/collect\b|/cdn-cgi/rum)",
    re.I,
)

# Order matters: the first rule that matches wins.
FIELD_RULES: list[tuple[str, re.Pattern]] = [
    ("email", re.compile(r"e-?mail", re.I)),
    ("phone", re.compile(r"phone|tel\b|telephone|mobile|cell|whatsapp", re.I)),
    ("full_name", re.compile(r"full.?name|your.?name\b|^name$", re.I)),
    ("first_name", re.compile(r"first.?name|\bfname\b|given.?name|vorname|prénom|nombre\b", re.I)),
    ("last_name", re.compile(r"last.?name|\blname\b|surname|family.?name|nachname", re.I)),
    ("company", re.compile(r"company|organi[sz]ation|business|firm|agency|brand|employer", re.I)),
    ("website", re.compile(r"website|\burl\b|web.?site|domain|site", re.I)),
    ("job_title", re.compile(r"job|title|position|role", re.I)),
    ("subject", re.compile(r"subject|topic|regarding|reason|betreff|asunto", re.I)),
    ("message", re.compile(r"message|comment|enquiry|inquiry|details|question|how can we help|describe|project|nachricht|mensaje|tell us", re.I)),
    ("full_name", re.compile(r"name|contact.?person|nom\b", re.I)),
    ("city", re.compile(r"city|town|location", re.I)),
    ("country", re.compile(r"country", re.I)),
]


@dataclass
class FormInfo:
    frame: Frame
    index: int
    fields: list[dict]
    score: int
    has_submit: bool
    submit_text: str = ""


@dataclass
class FillPlan:
    values: dict[str, str] = field(default_factory=dict)      # key -> text / option value
    checks: list[str] = field(default_factory=list)            # checkbox/radio keys to tick
    unknown_required: list[dict] = field(default_factory=list)  # fields we couldn't classify
    has_message_field: bool = False


def _score(form: dict) -> int:
    fields = form["fields"]
    if not form["visible"] or form["password"] or form["role"] == "search" or "search" in form["action"].lower():
        return -100
    text = form["text"].lower()
    has_ta = any(f["tag"] == "textarea" for f in fields)
    has_email = any(f["type"] == "email" or re.search(r"e-?mail", f["name"] + f["label"] + f["placeholder"], re.I) for f in fields)
    texty = [f for f in fields if f["tag"] in ("input", "textarea") and f["type"] not in ("checkbox", "radio")]
    s = (6 if has_ta else 0) + (3 if has_email else 0) + min(len(texty), 4)
    if re.search(r"contact|message|enquir|inquir|get in touch|send|how can we help", text):
        s += 2
    if not has_ta:
        if len(texty) <= 2:
            s -= 8  # newsletter / search / login style
        if re.search(r"newsletter|subscribe|log ?in|sign ?in|register|checkout|cart|coupon", text):
            s -= 6
    if not form["hasSubmit"]:
        s -= 3
    return s


async def find_form(page: Page) -> FormInfo | None:
    best: FormInfo | None = None
    for frame in page.frames:
        if frame.is_detached():
            continue
        try:
            forms = await frame.evaluate(SCAN_JS)
        except Exception:  # noqa: BLE001 - cross-origin/detached frames
            continue
        for f in forms:
            s = _score(f)
            if s >= 7 and (best is None or s > best.score):
                best = FormInfo(frame=frame, index=f["index"], fields=f["fields"], score=s,
                                has_submit=f["hasSubmit"], submit_text=f["submitText"])
    return best


def classify(f: dict) -> str:
    if f["type"] == "email":
        return "email"
    if f["type"] == "tel":
        return "phone"
    if f["type"] == "url":
        return "website"
    if f["tag"] == "textarea":
        return "message"
    hay = " ".join([f["label"], f["name"], f["id"], f["placeholder"], f["autocomplete"]])
    if f["autocomplete"] in ("given-name",):
        return "first_name"
    if f["autocomplete"] in ("family-name",):
        return "last_name"
    if f["autocomplete"] in ("organization",):
        return "company"
    for kind, rx in FIELD_RULES:
        if rx.search(hay):
            return kind
    return "unknown"


def _pick_option(options: list[dict], prefer: str = "") -> str | None:
    real = [o for o in options if o["value"] and not PLACEHOLDER_OPTION_RE.match(o["text"])]
    if not real:
        return None
    if prefer:
        hit = next((o for o in real if prefer.lower() in o["text"].lower() or o["value"].lower() == prefer.lower()), None)
        if hit:
            return hit["value"]
    hit = next((o for o in real if PREFERRED_OPTION_RE.search(o["text"])), None)
    return (hit or real[0])["value"]


def build_plan(form: FormInfo, sender: Sender, subject: str, message: str) -> FillPlan:
    plan = FillPlan()
    values = {
        "email": sender.email, "phone": sender.phone, "first_name": sender.first_name,
        "last_name": sender.last_name, "full_name": sender.full_name, "company": sender.company,
        "website": sender.website, "job_title": sender.job_title, "subject": subject,
        "message": message, "city": sender.city, "country": sender.country,
    }
    radio_groups: dict[str, list[dict]] = {}
    has_textarea = any(f["tag"] == "textarea" for f in form.fields)
    for f in form.fields:
        if f["type"] == "checkbox":
            hay = f"{f['label']} {f['name']}"
            if NEWSLETTER_RE.search(hay) and not f["required"]:
                continue
            if f["required"] or CONSENT_RE.search(hay):
                plan.checks.append(f["key"])
            continue
        if f["type"] == "radio":
            radio_groups.setdefault(f["name"] or f["key"], []).append(f)
            continue
        kind = classify(f)
        if kind == "message" and f["tag"] != "textarea" and has_textarea:
            kind = "unknown"  # e.g. a "Project type" input next to the real message box
        if f["tag"] == "select":
            if f["required"] or kind != "unknown":
                prefer = sender.country if kind == "country" else ""
                choice = _pick_option(f["options"] or [], prefer)
                if choice is not None:
                    plan.values[f["key"]] = choice
            continue
        value = values.get(kind, "")
        if kind == "message":
            plan.has_message_field = True
        if not value:
            if f["required"]:
                plan.unknown_required.append({**f, "guess": kind})
            continue
        if f["maxlength"]:
            value = value[: f["maxlength"]]
        plan.values[f["key"]] = value
    for group in radio_groups.values():
        if any(g["required"] for g in group):
            pick = next((g for g in group if PREFERRED_OPTION_RE.search(g["label"])), group[0])
            plan.checks.append(pick["key"])
    return plan


async def fill(form: FormInfo, plan: FillPlan) -> list[str]:
    """Fills the form. Returns a list of non-fatal problems."""
    problems = []
    by_key = {f["key"]: f for f in form.fields}
    for key, value in plan.values.items():
        loc = form.frame.locator(f'[data-hs-f="{key}"]').first
        try:
            await loc.scroll_into_view_if_needed(timeout=5000)
            if by_key[key]["tag"] == "select":
                await loc.select_option(value=value, timeout=5000)
            else:
                await human_type(loc, value)
            await pause(0.2, 0.8)
        except Exception as e:  # noqa: BLE001
            problems.append(f"fill {by_key[key]['name'] or key}: {str(e).splitlines()[0][:80]}")
    for key in plan.checks:
        loc = form.frame.locator(f'[data-hs-f="{key}"]').first
        try:
            await loc.check(force=True, timeout=5000)
        except Exception:  # noqa: BLE001 - custom-styled boxes: click the label instead
            try:
                await loc.evaluate("el => { (el.labels && el.labels[0] || el).click(); }")
            except Exception as e:  # noqa: BLE001
                problems.append(f"check {by_key[key]['name'] or key}: {str(e).splitlines()[0][:80]}")
    return problems


async def _visible_text(page: Page, frame: Frame) -> str:
    """The page's text plus, for a form inside an iframe, the iframe's (where its confirmation appears)."""
    text = await page.evaluate("() => document.body ? document.body.innerText : ''")
    if frame is not page.main_frame and not frame.is_detached():
        try:
            text += "\n" + await frame.evaluate("() => document.body ? document.body.innerText : ''")
        except Exception:  # noqa: BLE001 - the iframe navigated or went away
            pass
    return text


async def submit_and_verify(page: Page, form: FormInfo, wait_s: float = 15) -> tuple[str, str]:
    """Clicks submit and decides: ('sent'|'sent_unconfirmed'|'failed', detail)."""
    frame = form.frame
    before_text = await _visible_text(page, frame)
    before_url = page.url
    before_success = len(SUCCESS_RE.findall(before_text))
    before_errors = len(ERROR_RE.findall(before_text))
    posts: list[int] = []
    t0 = time.monotonic()

    def on_response(resp):
        try:
            if (
                resp.request.method in ("POST", "PUT")
                and resp.request.resource_type in ("xhr", "fetch", "document")
                and not ANALYTICS_POST_RE.search(resp.url)
            ):
                posts.append(resp.status)
        except Exception:  # noqa: BLE001
            pass

    page.on("response", on_response)
    try:
        btn = frame.locator(f'[data-hs-submit="{form.index}"]').first
        if form.has_submit and await btn.count():
            await btn.scroll_into_view_if_needed(timeout=5000)
            await pause(0.4, 1.0)
            await btn.click(timeout=10000)
        else:
            await frame.evaluate(
                "i => { const c = document.querySelector(`[data-hs-c=\"${i}\"]`); if (c && c.requestSubmit) c.requestSubmit(); else if (c && c.submit) c.submit(); }",
                form.index)

        while time.monotonic() - t0 < wait_s:
            await asyncio.sleep(0.7)
            try:
                text = await _visible_text(page, frame)
            except Exception:  # noqa: BLE001 - mid-navigation
                continue
            if len(SUCCESS_RE.findall(text)) > before_success:
                m = SUCCESS_RE.search(text[len(before_text) // 3:]) or SUCCESS_RE.search(text)
                return "sent", f"confirmation: '{m.group(0) if m else ''}'"
            if len(ERROR_RE.findall(text)) > before_errors:
                m = list(ERROR_RE.finditer(text))[-1]
                snippet = text[max(0, m.start() - 40): m.end() + 60].replace("\n", " ")
                return "failed", f"form error: {snippet.strip()}"
            if page.url != before_url and re.search(r"thank|success|sent|confirm", page.url, re.I):
                return "sent", f"redirected to {page.url}"

        still_there = False
        try:
            still_there = await frame.locator(f'[data-hs-c="{form.index}"]').first.is_visible()
        except Exception:  # noqa: BLE001
            pass
        ok_post = any(200 <= s < 400 for s in posts)
        if page.url != before_url:
            return "sent_unconfirmed", f"navigated to {page.url}"
        if ok_post and not still_there:
            return "sent", "form replaced after successful POST"
        if ok_post:
            return "sent_unconfirmed", f"POST {posts[-1]}, no confirmation text"
        if posts:
            return "failed", f"server returned {posts[-1]}"
        return "failed", "nothing happened after clicking submit"
    finally:
        page.remove_listener("response", on_response)
