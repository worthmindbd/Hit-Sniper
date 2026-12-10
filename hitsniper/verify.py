"""Checks that collected email addresses have a domain that can receive mail (MX, or A record fallback)."""
from __future__ import annotations

import asyncio

import dns.asyncresolver
import dns.exception
import dns.resolver

_cache: dict[str, bool | None] = {}


async def domain_accepts_mail(domain: str) -> bool | None:
    """True = has MX (or A) record, False = domain doesn't exist / no mail records, None = couldn't check."""
    if domain in _cache:
        return _cache[domain]
    resolver = dns.asyncresolver.Resolver()
    resolver.lifetime = 6
    result: bool | None
    try:
        answer = await resolver.resolve(domain, "MX")
        result = any(str(r.exchange).strip(".") for r in answer)  # a "null MX" (.) means no mail accepted
    except (dns.resolver.NXDOMAIN, dns.resolver.NoNameservers):
        result = False
    except dns.resolver.NoAnswer:
        try:
            await resolver.resolve(domain, "A")
            result = True
        except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer, dns.resolver.NoNameservers):
            result = False
        except dns.exception.DNSException:
            result = None
    except dns.exception.DNSException:
        result = None
    if result is not None:  # a timeout or resolver hiccup is worth asking again next time
        _cache[domain] = result
    return result


async def verify_emails(emails: list[dict]) -> list[dict]:
    """Adds 'valid' (True/False/None) to each {"email": ...} dict."""
    domains = sorted({e["email"].split("@")[1] for e in emails})
    results = dict(zip(domains, await asyncio.gather(*(domain_accepts_mail(d) for d in domains)), strict=True))
    return [{**e, "valid": results[e["email"].split("@")[1]]} for e in emails]
