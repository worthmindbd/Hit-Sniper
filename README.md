# Hit-Sniper

Contact-form outreach automation. For each website in your leads CSV it:

1. Opens the site and looks for a contact form: on the homepage, through "Contact" links (including other languages), and at common paths like `/contact-us`.
2. Collects every email address it finds: `mailto:` links, plain-text emails, and Cloudflare-obfuscated emails.
3. Writes a personalized message with **Gemini**, based on your persona and the lead's website, or fills in your template.
4. Fills the form: your name, email, company, subject, message, required dropdowns and consent boxes. It never fills hidden honeypot fields or ticks newsletter boxes.
5. Solves reCAPTCHA v2/v3, hCaptcha and Turnstile through **2captcha** (optional).
6. Submits the form, checks for a confirmation and takes screenshots.

Leads with **no form and no email are skipped** and listed in `skipped.csv` with the reason.
Leads with an email but no form are recorded in `emails.csv`, with a ready-written message.

## Setup

```bash
uv sync
uv run playwright install chromium
cp config.example.yaml config.yaml
cp .env.example .env                    # add GEMINI_API_KEY (and TWOCAPTCHA_API_KEY / PROXY_PASSWORD if used)
cp suppression.example.txt suppression.txt
# put your leads in leads.csv (needs a website column; company / first name / country are optional)
uv run hitsniper check                  # tests CSV, Gemini key, 2captcha balance, proxy IP
```

## Workflow

```bash
uv run hitsniper prepare --limit 20     # visit sites, find forms/emails, write messages. Submits nothing.
#   → open output/<campaign>/review.csv, edit messages, set approve=no on any you don't want
uv run hitsniper send --dry-run         # fills forms + screenshots, doesn't submit. Check the screenshots.
uv run hitsniper send                   # submits approved forms
uv run hitsniper report                 # summary + regenerate CSVs at any time
```

`hitsniper run` runs prepare and send in one go, without the review step.
Progress is saved in `hitsniper.db`, so you can stop at any time and rerun. No site is ever submitted twice.

Retry options: `prepare --retry` (sites that errored), `send --retry-failed` (failed submissions).

## Output (`output/<campaign>/`)

| File | Contents |
|---|---|
| `results.csv` | Every lead: status, reason, contact page, emails, message, captcha cost, screenshot path |
| `emails.csv` | One row per collected email, with where it was found and, for no-form leads, a written message |
| `skipped.csv` | Skipped leads and why: no form/email, unreachable, blocked, no-solicitation, duplicate, suppressed… |
| `review.csv` | Messages waiting for approval before `send` |
| `screenshots/` | `*_filled.png` (before submit) and `*_after.png` (after submit) |

Statuses: `sent` (confirmation seen), `sent_unconfirmed` (no error, but no clear confirmation; check the screenshot),
`ready`, `email_only`, `failed`, `skipped`, `error`.

## Options worth knowing

- **Template mode** (`message.mode: template`) needs no Gemini calls for writing. `{column}` uses any CSV column, and `[[Hi|Hello]]` picks one option at random.
- **Proxy:** `{session}` and `{country}` in the proxy username are replaced for each lead. Each lead gets one sticky residential IP, in the lead's country when the CSV has a 2-letter country code.
- **Captcha budget:** `captcha.max_spend_usd` stops solving once the campaign has spent that much.
- **Safety rails:** the suppression list, `domain_cooldown_days` across campaigns, skipping sites that say "no solicitations", `max_submissions_per_run`, and random delays between submissions.
- `browser.headless: false` shows the browser while it works.

## Testing locally

`tests/serve.py` serves five fake lead sites on `127.0.0.1`–`127.0.0.5`: a contact form with a honeypot, an email-only site, an empty site, a builder form without a `<form>` tag, and a "no solicitations" site.
Run `uv run python tests/serve.py 8765`, then point a leads CSV at `http://127.0.0.N:8765`.
