# Hit-Sniper

Contact-form outreach, managed from a local web app. Upload a CSV of lead websites and Hit-Sniper will:

1. **Visit each site** and find the contact form: on the homepage, through "Contact" links in several languages, or at common paths like `/contact-us`. It recognises page-builder forms that don't use a standard form tag, and forms inside iframes.
2. **Collect every email address** it finds: `mailto:` links, plain text, and Cloudflare-hidden addresses. Each address gets a DNS check that its domain can receive mail.
3. **Write a personalized message** with Gemini, based on your persona, your offer and what the lead's website says. Template mode needs no AI.
4. **Let you review** every message, with keyboard shortcuts for approving, rejecting and moving through the list.
5. **Fill and submit the form** like a person would. It types your details, picks sensible dropdown options, ticks consent boxes, and never fills hidden honeypot fields or newsletter boxes. It checks for a confirmation and takes screenshots before and after.
6. **Track replies** through your inbox (IMAP). Opt-outs are added to the suppression list automatically.

Leads with no form and no email are skipped. Every skipped lead is listed with its reason.

## Setup

Requires [uv](https://docs.astral.sh/uv/) and Node.js 20 or later.

```bash
./scripts/setup.sh          # Python deps, Chromium, builds the web UI
uv run hitsniper ui         # → http://localhost:8000
```

Then open **Settings** and fill in your sender details. Add a Gemini API key if you want AI-written messages ([aistudio.google.com](https://aistudio.google.com)).

## Workflow (all in the UI)

1. **New campaign** → upload your CSV → map the columns. Only a website column is required; company, first name and country are optional.
2. **Message & settings** tab: describe who you are and what you offer, or write a template. Click **Generate preview**. In templates, `{first_name|there}` uses a fallback when the value is empty. A lead whose template has an unknown or empty variable gets an error instead of a broken message. AI messages that contain a link or email address you didn't provide are rejected.
3. **Find contacts**: start with "Test on the first 10 leads". Progress streams live.
4. **Review** tab: edit and approve messages (`A` approve · `R` reject · `J`/`K` move).
5. **Dry run** (in the ▾ menu next to Find contacts): fills forms without submitting. Check the screenshots in a lead's panel.
6. **Send**: submits approved forms, with random pauses in between and within your daily cap.
7. **Emails** tab: copy or export the addresses found on sites without a form. Each one comes with a ready-written message.

Every action is also available from the lead panel: click any row or any domain in a log.

## Live view

**Live view** in the sidebar shows every browser at once, while it works.

- **Each tile shows:** that browser's current page, its address, the step it's on ("Checking /contact", "Filling in the form", "Solving the captcha"…), how long it has been on the site, and the result once it finishes.
- **Enlarge:** click a tile to watch one browser full-size.
- **How it's streamed:** frames come from Chromium's own screencast. All browsers share one connection, so watching 10 costs about the same as watching one. This works in headless mode too.
- **Elsewhere:** a strip of small live screens appears in the campaign's run panel. The floating job card has a **Watch** button.

**Browsers at the same time:** Hit-Sniper reads your CPU and free memory and recommends a number. Each browser needs about 350 MB and part of a core while pages load. On a 4-core / 16 GB laptop that's 4, with up to 8 possible while you're not using it. The same card shows live CPU and memory use, and how much the automation's browsers use. Change the number there or in Settings → Browser; it applies to the next run.

## Local vs. cloud (VPS)

Pick one in **Settings → Environment**. The dashboard checklist adapts to your choice.

| | Local computer | Cloud / VPS |
|---|---|---|
| IP address | Your home connection, already residential | Datacenter IPs get blocked, so a **residential proxy** is required |
| Captcha | **Don't solve**: invisible captchas (reCAPTCHA v3, Turnstile) usually pass on their own. **I'll solve them**: the browser window pops up and waits for you. | **2captcha** is required |
| Browser | Headless or visible | Headless |
| Access | `hitsniper ui` (only reachable from this machine) | Set `HITSNIPER_PASSWORD`, then `hitsniper ui --host 0.0.0.0` |

Without a password, the UI only answers to `localhost` / `127.0.0.1`, so a website you visit can't reach it. To open it under another name, list that name in `HITSNIPER_ALLOWED_HOSTS`. Either way, requests that change something are refused if they come from another site. After 5 wrong passwords, logins from that address are paused for 15 minutes.

**Behind a reverse proxy** (nginx, Caddy, a load balancer), every request reaches Hit-Sniper from the proxy's address. A proxy on the same machine is trusted automatically, so the visitor's own address is used. For a proxy anywhere else, for example in another Docker container, list its address in `HITSNIPER_TRUSTED_PROXIES` (comma-separated IPs or ranges such as `172.16.0.0/12`). Otherwise all visitors share one login limit, and someone else's wrong guesses can lock you out. Hit-Sniper logs a warning when it sees an untrusted proxy. Only list addresses you control: a trusted address can claim to be any visitor.

Proxy username templates support `{session}` (one sticky IP per lead) and `{country}` (taken from the lead's country column).

## Reply tracking

- **Plus-addressing** puts `you+hs123@domain.com` in each form, so every reply maps to its lead.
- **UTM tags** are added to your website link in messages, so visits show up per lead in your analytics.
- **Inbox (IMAP)**: under Settings → Reply tracking. **Activity → Check inbox** marks replied leads and detects opt-outs like "unsubscribe", "not interested" or "remove me". An opt-out suppresses both the lead's domain and the address it came from. Automatic mail doesn't count as a reply: form confirmations, out-of-office, bounces and newsletters are ignored. Gmail needs an App Password.

## Safety rails

Hit-Sniper has these built in:

- A daily cap (resets at midnight on this computer's clock) and a per-run cap.
- Random pauses between submissions.
- A domain cooldown that applies across campaigns. Every submission is recorded permanently, so resetting a lead or deleting a campaign doesn't reset the cooldown, the daily cap or the captcha budget.
- Each lead is checked again just before it's submitted. If you reject or unapprove it, or suppress its domain, while a run is going, it isn't sent. A lead that has been submitted is never prepared or sent again unless you reset it.
- Skipping sites that say "no solicitations".
- A global suppression list.
- Approval before sending (on by default).

Use your real name and company, and include an opt-out line in your message. Know the rules where your leads are: CAN-SPAM in the US, GDPR in the EU, CASL in Canada.

## Command line

The web UI covers everything. These commands are useful for scripting:

```bash
uv run hitsniper campaigns                       # list
uv run hitsniper import leads.csv -C "My campaign"
uv run hitsniper prepare -C "My campaign" --limit 20
uv run hitsniper send -C "My campaign" --dry-run
uv run hitsniper replies
uv run hitsniper export -C "My campaign" --out ./exports
```

## Development

```bash
./dev.sh                              # both servers below in one terminal; rerun to restart, Ctrl-C to stop
uv run hitsniper ui --reload          # API on :8000, auto-reloads Python
cd web && npm run dev                 # UI on :5173 with hot reload (proxies /api to :8000)
uv run pytest                         # backend tests (uses fake sites in tests/site)
cd web && npx tsc -b && npx eslint src
```

- **Backend:** FastAPI + Playwright + SQLite (`hitsniper/`). Data lives in `data/`.
- **Frontend:** React, Vite, Tailwind and shadcn/ui (`web/`), built into `hitsniper/web/dist`.
