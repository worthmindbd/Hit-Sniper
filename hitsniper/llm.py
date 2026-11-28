"""Gemini: writes personalized messages and fills form fields we can't classify."""
from __future__ import annotations

import asyncio
import json
import random
import re

from google import genai
from google.genai import errors, types
from pydantic import BaseModel

from .config import Config


class Email(BaseModel):
    subject: str
    message: str


class FieldValue(BaseModel):
    key: str
    value: str


class FieldValues(BaseModel):
    fields: list[FieldValue]


class LLMError(Exception):
    pass


class Gemini:
    def __init__(self, cfg: Config):
        if not cfg.gemini.api_key:
            raise LLMError("gemini.api_key is empty (set GEMINI_API_KEY in .env)")
        self.cfg = cfg
        self.client = genai.Client(api_key=cfg.gemini.api_key)
        self._sem = asyncio.Semaphore(4)

    async def _generate(self, prompt: str, schema: type[BaseModel], temperature: float):
        delay = 5.0
        for attempt in range(6):
            try:
                async with self._sem:
                    resp = await self.client.aio.models.generate_content(
                        model=self.cfg.gemini.model,
                        contents=prompt,
                        config=types.GenerateContentConfig(
                            temperature=temperature,
                            response_mime_type="application/json",
                            response_schema=schema,
                        ),
                    )
                if resp.parsed is not None:
                    return resp.parsed
                return schema.model_validate(json.loads(resp.text or "{}"))
            except errors.APIError as e:
                retriable = e.code == 429 or (e.code or 0) >= 500
                if not retriable or attempt == 5:
                    raise LLMError(f"Gemini {e.code}: {str(e)[:200]}") from e
                await asyncio.sleep(delay + random.uniform(0, 2))
                delay = min(delay * 2, 60)
            except (ValueError, json.JSONDecodeError) as e:
                if attempt == 5:
                    raise LLMError(f"Gemini returned unparseable output: {e}") from e
        raise LLMError("unreachable")

    async def write_message(self, lead_data: dict, site_summary: str) -> tuple[str, str]:
        m, s = self.cfg.message, self.cfg.sender
        sign = m.signature or "\n".join(x for x in [s.full_name, s.job_title, s.company, s.website] if x)
        lead_info = "\n".join(f"{k}: {v}" for k, v in lead_data.items() if v)
        prompt = f"""You write short, genuine first-touch outreach messages that are submitted through a company's website contact form.

ABOUT THE SENDER (persona):
{m.persona.strip()}

WHAT THE SENDER OFFERS:
{m.offer.strip()}

LEAD DATA FROM OUR LIST:
{lead_info}

WHAT THEIR WEBSITE SAYS:
{site_summary}

RULES:
- Open with one specific, accurate observation about their business taken from the website text. Never invent facts.
- Connect it to one clear benefit of the offer. One soft call to action (e.g. a question). No hard selling.
- Maximum {m.max_words} words in the message body. Plain text, short paragraphs, no markdown, no emojis, no links unless the persona says so.
- Address the recipient by first name only if a first name is in the lead data; otherwise use a neutral greeting.
- Write in the language the website is written in.
- No placeholders like [Name]. Do not put the subject line inside the message.
- End with exactly this sign-off:
{sign}
{('EXTRA INSTRUCTIONS:' + chr(10) + m.instructions.strip()) if m.instructions.strip() else ''}

Return JSON with "subject" (under 8 words, no clickbait) and "message"."""
        out: Email = await self._generate(prompt, Email, self.cfg.gemini.temperature)
        message = out.message.strip()
        if re.search(r"\[[A-Z][a-z ]+\]", message):
            raise LLMError("generated message contains a placeholder")
        return out.subject.strip(), message

    async def fill_fields(self, fields: list[dict], subject: str, message: str) -> dict[str, str]:
        s = self.cfg.sender
        sender = {k: v for k, v in vars(s).items() if v}
        compact = [{k: f[k] for k in ("key", "type", "name", "label", "placeholder", "maxlength") if f.get(k)} for f in fields]
        prompt = f"""You are filling a website contact form on behalf of this sender:
{json.dumps(sender, indent=1)}
The message subject is: {subject}
The message starts: {message[:200]}

These required form fields could not be matched automatically:
{json.dumps(compact, indent=1)}

Give a truthful, sensible value for each field using only the sender's details (for questions like "How did you hear about us?" answer "Online search"; for budget/timeline questions answer "To be discussed"). Respect maxlength. Return JSON {{"fields": [{{"key": ..., "value": ...}}]}}."""
        out: FieldValues = await self._generate(prompt, FieldValues, 0.2)
        return {fv.key: fv.value for fv in out.fields}
