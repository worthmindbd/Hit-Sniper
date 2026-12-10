---
version: 1
slug: "web-src"
primary_target: "web/src"
related_targets: []
---

# Hit-Sniper web UI (all routes)

Scope: whole operator app (web/src). Mode: Operate. Audience: owner and small team running contact-form campaigns; desktop for setup and watching runs, phone for checking progress and approving messages.

## Direction contract

THESIS: An ops console for a fleet of browsers. It refuses the stock card dashboard (icon + number + label tiles, pill badges in five fills) and shows the pipeline as one connected instrument, with the live run always visible.

OWN-WORLD: Graphite neutral ground, hairline 1px rules, 8px panels, Geist Sans at 13px and Geist Mono for every number, domain, URL and timestamp. One signal orange, used only for live and current. Status is shown by glyph shape (dashed ring, ring and dot, filled check, half disc, struck ring, triangle) plus a muted hue, never by filled pills. Raised by the emission-line rail challenger: state is carried by the form of the mark, not by hue alone. Raised by the orienteering map: the accent is reserved for the active leg, meaning the running job and the current item.

STORY: The operator sees at a glance what is running, where each campaign stands in the pipeline, what needs their attention next, and acts without hunting.

FIRST VIEWPORT: The top bar carries breadcrumbs and a live run ticker (signal dot, job, campaign, done/total in mono) linking to Live. Overview: compact title row, setup strip if incomplete, then a six-cell pipeline strip (Leads › Visited › Found › Submitted › Replied, plus Emails), with each conversion shown. Below it, the activity chart and recent runs, then the campaign table with a status bar per row.

FORM: Linear/Vercel-class ops console, pinned by the user over the roll (seed 6aa97574, assigned index 3 overridden by the user's pick).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
