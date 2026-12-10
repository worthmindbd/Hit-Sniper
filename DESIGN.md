---
name: Hit-Sniper
description: Control room. A clean operator dashboard of white panels on a cool workspace, one cobalt accent for action and selection, pastel-washed stat tiles, and a deep navy night mode.
colors:
  workspace: "oklch(0.975 0.006 255)"
  panel: "oklch(1 0 0)"
  ink: "oklch(0.225 0.035 265)"
  ink-muted: "oklch(0.5 0.028 260)"
  ink-faint: "oklch(0.58 0.022 260)"
  hairline: "oklch(0.922 0.01 258)"
  cobalt: "oklch(0.55 0.215 263)"
  live-green: "oklch(0.66 0.17 150)"
  stage-leads: "oklch(0.55 0.215 263)"
  stage-visited: "oklch(0.55 0.19 285)"
  stage-found: "oklch(0.6 0.12 200)"
  stage-submitted: "oklch(0.62 0.17 150)"
  stage-replied: "oklch(0.7 0.16 65)"
  stage-emails: "oklch(0.58 0.2 305)"
  success: "oklch(0.58 0.15 150)"
  warning: "oklch(0.64 0.16 60)"
  info: "oklch(0.55 0.2 263)"
  violet: "oklch(0.55 0.2 300)"
  danger: "oklch(0.58 0.215 25)"
  night-workspace: "oklch(0.165 0.03 265)"
  night-panel: "oklch(0.215 0.035 265)"
  night-sidebar: "oklch(0.19 0.032 265)"
  night-cobalt: "oklch(0.6 0.2 262)"
typography:
  page-title:
    fontFamily: "Inter Variable"
    fontSize: "28px"
    fontWeight: 700
    letterSpacing: "-0.025em"
  panel-title:
    fontFamily: "Inter Variable"
    fontSize: "15px"
    fontWeight: 600
  stat-value:
    fontFamily: "Inter Variable"
    fontSize: "28px"
    fontWeight: 700
    letterSpacing: "-0.03em"
    fontVariantNumeric: "tabular-nums"
  body:
    fontFamily: "Inter Variable"
    fontSize: "13.5px"
    lineHeight: "20px"
  code:
    fontFamily: "JetBrains Mono Variable"
    note: "emails, URLs, template variables and log lines only"
rounded:
  panel: "12px"
  control: "8px"
  pill: "6px"
---

# Hit-Sniper design system: control room

## Overview

Hit-Sniper is run by an owner or a small team: on a desktop to set up and watch runs, on a phone to check progress and approve messages. The interface is a familiar, well-made operator dashboard, built to the user's reference mockup (2026-12-10): a white sidebar with a cobalt active item, a top bar with search, notifications and an avatar, a dashboard of pastel stat tiles, an activity line chart, a campaign status donut, a recent-leads table and live browser thumbnails. It replaces the "prospect card file" world.

Light (`defaultTheme="light"`, storage key `hs-theme`) is a cool grey workspace holding white panels. Dark is the same room at night: deep navy workspace, slightly lifted navy panels, the same cobalt.

## Colors

- **Workspace** (`--background`): cool near-white grey. Panels sit on it.
- **Panel** (`--card`): white. Every container is a panel.
- **Ink** (`--foreground`): navy-black. Muted ink for secondary text, faint ink for placeholders.
- **Cobalt** (`--primary`, `--brand`, `--sidebar-primary`): the single accent. Primary buttons, the active sidebar item, the active campaign tab, links, focus rings, chart series one, the avatar.
- **Live green** (`--live`): something is running right now (the `.caret` live dot, "System online").
- **Stage hues** (`--stage-*`): one per pipeline stage. A stat tile washes its background with 7% of its hue (12% in dark), outlines itself with 16%, and draws its icon and progress bar in the full hue.
- **Status tones**: success, warning, info, violet and danger, used as text on a 12% wash of the same colour (the `.stamp` pill).
- Mix colours with `color-mix(in oklab, …)`, never `in oklch`: mixing a hue with white in oklch drags the hue toward pink.

## Typography

- **Inter** (variable) for everything, with `cv11` and `ss01`. Page titles 28px bold; panel titles 15px semibold; body 13.5px/20px.
- Counts use `.tabular` (tabular numerals, same face).
- **JetBrains Mono** only for literal data: email addresses, URLs, template variables, log lines.

## Layout

- Sidebar 15.5rem (3.75rem collapsed to icons): wordmark, the main nav (Overview, Campaigns, Leads, Live view, Review queue, Emails, Activity), a Controls group (Suppression list, Settings), and a footer card with system status, the daily-cap meter, connection and version. Leads, Review queue and Emails open the campaign on screen, else the last visited, else the newest.
- Top bar 64px: sidebar toggle, search (opens the command menu), run ticker while a job runs, theme toggle, notifications (setup gaps and recent runs), account menu.
- Main column up to 100rem, 24–28px gaps between rows.
- Dashboard rows: four stat tiles; activity chart beside campaign status (22rem); recent leads beside live sessions; the campaigns table.
- Campaign pages: a back arrow beside the title, then a segmented tab bar in a white panel whose active tab is filled cobalt.

## Elevation & Depth

`--edge` is a 1px hairline ring plus a soft short shadow, on every panel. `--edge-strong` is for hover. `--lift` is for menus, dialogs and the command palette.

## Shapes

Panels 12px, controls and inputs 8px, status pills 6px, avatars and dots round.

## Components

- **Panel** (`components/panel.tsx`): optional icon, title, description and actions in the header row, no divider; `flush` for tables. `live` draws a thin cobalt bar sweeping across the top.
- **Stat tile** (`Metric` in `components/metric-strip.tsx`): icon, label, value, a green trend line with an up arrow when there is a real gain, a muted note, and an optional progress bar. `current` adds a "Next" pill.
- **Status pill** (`ToneBadge`, `.stamp`): tone-coloured text on its own wash, sentence case.
- **Live dot** (`.caret`): a green dot with a breathing ring. It is the only running indicator.
- **Tables**: muted header band, 12px medium labels, hairline row dividers, accent hover.
- **Charts**: recharts through `ChartContainer`. Area chart with a cobalt gradient fill and hollow dots; donut with rounded segments and the total in the centre.
- **Buttons**: primary is solid cobalt; outline is white with a hairline; link buttons for "View all".

## Do's and Don'ts

- Do show only real numbers. A trend appears only when the data supports it (campaigns created this week, submissions up on last week); otherwise show a plain note.
- Do keep cobalt for action and selection, and green for running.
- Do keep safety rails visible: the daily-cap meter in the sidebar, setup gaps in the dashboard banner and the notifications menu.
- Don't use monospace for decoration; only for literal data.
- Don't add gradients outside the chart fill.
