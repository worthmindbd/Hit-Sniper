# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner and their small team: operators who run their own contact-form outreach campaigns. They are technical enough to set up proxies, API keys and an IMAP inbox. They use the UI on a desktop or laptop to set up and watch runs, and on a phone to check progress and approve messages.

## Product Purpose

Hit-Sniper turns a CSV of lead websites into submitted contact forms. It visits each site, finds the contact form and any email addresses, writes a personalized message (Gemini or a template), lets the operator review it, fills and submits the form like a person, and tracks replies through the inbox. Success means many correctly submitted forms and replies, without getting blocked or contacting anyone who opted out.

## Positioning

It works through the website's own contact form rather than cold email, and it drives a real browser that the operator can watch live while it works.

## Operating Context

- Runs locally (`uv run hitsniper ui`, port 8000) or on a VPS behind a password.
- Workflow: new campaign → upload CSV and map columns → write message → find contacts (test on 10 first) → review (A/R/J/K shortcuts) → dry run → send → track replies.
- Long-running jobs stream progress live; several headless Chromium browsers run at once and are visible in Live view.
- Campaigns can hold tens of thousands of leads.

## Capabilities and Constraints

- Pages: Overview, Campaigns, Campaign (overview, leads, message & settings, review, emails, activity tabs), Live view, Activity, Suppression list, Settings.
- Safety rails are product truth and must stay visible: daily cap, per-run cap, domain cooldown, suppression list, approval before sending.
- Environments: Local (own connection) or Cloud/VPS (residential proxy + 2captcha required).
- Stack: React 19 + Vite + Tailwind v4 + shadcn (radix) in `web/`, built into `hitsniper/web/dist` and served by FastAPI.

## Brand Commitments

Name: Hit-Sniper. Existing logo mark in `web/src/components/logo.tsx`.

## Evidence on Hand

No testimonials, customers or metrics. Do not invent any.

## Product Principles

1. Never surprise the operator: show what will be sent, to whom, and why a lead was skipped.
2. Safety before speed: caps, cooldowns and suppression are always visible and never bypassed silently.
3. Make running work observable: live progress and live browsers, not a spinner.
4. Dense and fast for repeat use; keyboard first where volume is high (review).
