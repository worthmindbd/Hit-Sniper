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
  hairline-strong: "oklch(0.87 0.014 258)"
  muted-wash: "oklch(0.962 0.008 255)"
  cobalt: "oklch(0.55 0.215 263)"
  cobalt-ring: "oklch(0.6 0.2 263)"
  on-cobalt: "oklch(0.99 0.003 255)"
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
  night-ink: "oklch(0.95 0.008 255)"
  night-cobalt: "oklch(0.6 0.2 262)"
typography:
  page-title:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: "36px"
    letterSpacing: "-0.025em"
  stat-value:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: "32px"
    letterSpacing: "-0.03em"
    fontFeature: "tnum"
  panel-title:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: "20px"
    letterSpacing: "-0.006em"
    fontFeature: "kern, liga, cv11, ss01"
  label:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
  data:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
rounded:
  pill: "6px"
  chip: "9.6px"
  control: "12px"
  panel: "16.8px"
  round: "999px"
spacing:
  row-gap: "24px"
  panel-pad: "20px"
  page-pad-mobile: "16px"
  page-pad-desktop: "32px"
  control-gap: "6px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.on-cobalt}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    height: "36px"
    padding: "0 14px"
  button-outline:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "36px"
    padding: "0 14px"
  button-outline-hover:
    backgroundColor: "{colors.muted-wash}"
  input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "36px"
    padding: "4px 10px"
  panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel-pad}"
  nav-item-active:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.on-cobalt}"
    rounded: "{rounded.control}"
    height: "40px"
  status-pill:
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "22px"
    padding: "0 8px"
  stat-tile:
    rounded: "{rounded.panel}"
    padding: "{spacing.panel-pad}"
---

# Design System: Hit-Sniper

## Overview

**Creative North Star: "The Control Room"**

Hit-Sniper is run by an owner or a small team: on a desktop to set up and watch runs, on a phone to check progress and approve messages. The interface is a familiar, well-made operator dashboard that refuses ornament and costume metaphors in favour of fast scanning. It was built to the user's reference mockup (2026-12-10) and replaced the "prospect card file" world: a white sidebar with a cobalt active item, a top bar with search, notifications and an avatar, a dashboard of pastel stat tiles, an activity line chart, a campaign status donut, a recent-leads table and live browser thumbnails.

Light (`defaultTheme="light"`, storage key `hs-theme`) is a cool grey workspace holding white panels. Dark is the same room at night: a deep navy workspace, slightly lifted navy panels and the same cobalt. Density is medium-high: 13.5px body text, 36px controls and tight panel headers, so a campaign of tens of thousands of leads stays scannable. Brand lives in precise details (the live dot, the stage hues, the cobalt glow under the active item), not in decoration.

**Key Characteristics:**
- White panels with a hairline ring and a soft, short lift on a cool grey workspace.
- One cobalt accent for action and selection; green only for work that is running now.
- Six pipeline stage hues, each owning a pastel-washed stat tile.
- Inter everywhere; JetBrains Mono only for literal data.
- Generous, soft corners: ~17px panels, 12px controls.

## Colors

A cool, near-neutral room with a single saturated cobalt and a family of stage hues that only appear as washes, icons and progress.

### Primary
- **Signal Cobalt** (`cobalt`): primary buttons, the active sidebar item, the active campaign tab, links, focus rings (`cobalt-ring` at 30–50%), chart series one and the avatar. At night it lifts to `night-cobalt`.

### Secondary
- **Live Green** (`live-green`): something is running right now: the breathing live dot, "System online". Never used for decoration or as a second accent.

### Tertiary
- **Stage hues** (`stage-leads`, `stage-visited`, `stage-found`, `stage-submitted`, `stage-replied`, `stage-emails`): one per pipeline stage. A stat tile washes its background with 7% of its hue (12% at night), outlines itself with 16% (22% at night), and draws its icon and progress bar in the full hue.
- **Status tones** (`success`, `warning`, `info`, `violet`, `danger`): text on a 12% wash of the same colour (16% at night) in the status pill. Warning also washes the dashboard's setup banner.

### Neutral
- **Cool Workspace** (`workspace`): the page background; panels sit on it.
- **Panel White** (`panel`): every container, popover and input surface.
- **Navy Ink** (`ink`): text. **Muted ink** (`ink-muted`) for secondary text and table headers; **faint ink** (`ink-faint`) for placeholders and footnotes.
- **Hairline** (`hairline`, `hairline-strong`): borders and dividers; the strong one for outline buttons, popover edges and hover.
- **Muted Wash** (`muted-wash`): table header bands, hover fills, outline-button hover.
- **Night set** (`night-workspace`, `night-panel`, `night-sidebar`, `night-ink`): the same roles in dark mode; borders become white at 7–14% opacity.

### Named Rules
**The One Accent Rule.** Cobalt means "act here" or "you are here". If something is neither, it is not cobalt.

**The Green Means Running Rule.** Live green appears only while work is running. A finished success is `success`, not live green.

**The Oklab Mixing Rule.** Mix colours with `color-mix(in oklab, …)`, never `in oklch`: mixing a hue with white in oklch drags it toward pink.

## Typography

**Display Font:** Inter Variable (with ui-sans-serif, system-ui)
**Body Font:** Inter Variable, with `cv11` and `ss01` enabled
**Label/Mono Font:** JetBrains Mono Variable (with ui-monospace), for literal data only

**Character:** One neutral, highly legible grotesque carries the whole room; hierarchy comes from weight and size, not from a second face.

### Hierarchy
- **Display / Page title** (700, 28px/36px, -0.025em; 26px/32px on phones): one per page, in the page header.
- **Stat value** (700, 28px/32px, -0.03em, tabular numerals): the headline count in each stat tile.
- **Title / Panel title** (600, 15px, -0.012em): panel headings, with an optional 18px icon.
- **Body** (400, 13.5px/20px, -0.006em): everything else; controls use 13px.
- **Label** (500, 12px/16px): table headers, status pills, meta lines; 11px for counts inside tabs and badges.
- **Data** (JetBrains Mono, 12px): email addresses, URLs, template variables, log lines.

### Named Rules
**The Literal Data Rule.** Monospace marks text the operator could copy and paste somewhere else. It is never decoration.

**The Tabular Rule.** Every count that can change while you watch uses tabular numerals (`.tabular`), so columns and tickers don't jitter.

## Layout

- **Shell:** a 15.5rem sidebar (3.75rem collapsed to icons; an 18rem sheet on phones below 768px) and a sticky 64px top bar with a translucent panel background and backdrop blur.
- **Sidebar:** wordmark, the main nav (Overview, Campaigns, Leads, Live view, Review queue, Emails, Activity), a Controls group (Suppression list, Settings), and a footer card with system status, the daily-cap meter, connection and version. Leads, Review queue and Emails open the campaign on screen, else the last visited, else the newest.
- **Top bar:** sidebar toggle, search (opens the command menu, `Ctrl K`), a run ticker while a job runs, theme toggle, notifications (setup gaps and recent runs), account menu.
- **Main column:** up to 100rem wide, 16px side padding on phones and 32px from `md`, 24px gaps between rows.
- **Dashboard rows:** page header; setup banner while setup is incomplete; four stat tiles; activity chart beside campaign status (22rem); recent leads beside live sessions; the campaigns table.
- **Campaign pages:** a back arrow beside the title, a meta line, then a segmented tab bar in a white panel whose active tab is filled cobalt. The tab bar scrolls sideways on phones.
- **Phones:** the review editor's action bar sticks to the bottom of the screen with a blurred panel background.

## Elevation & Depth

Depth is structural, not ambient: every panel sits slightly above the workspace on a hairline ring and a soft, short shadow. Menus and dialogs lift clearly higher. At night the ring becomes a white hairline and the shadows deepen to black.

### Shadow Vocabulary
- **Edge** (`--edge`: `0 0 0 1px oklch(0.25 0.04 262 / 7%), 0 1px 2px oklch(0.25 0.04 262 / 4%), 0 4px 14px -6px oklch(0.25 0.04 262 / 8%)`): every panel, card and stat tile at rest.
- **Edge strong** (`--edge-strong`): hover on interactive panels.
- **Lift** (`--lift`: `0 0 0 1px oklch(0.25 0.04 262 / 8%), 0 20px 48px -14px oklch(0.25 0.04 262 / 26%), 0 4px 12px -4px oklch(0.25 0.04 262 / 10%)`): menus, selects, dialogs, the command palette and the floating selection bar.
- **Cobalt glow** (`0 6px 16px -8px var(--primary)`): under the active sidebar item and the active campaign tab only.

### Named Rules
**The Hairline First Rule.** A panel is defined by its 1px ring; the shadow only says it sits on the workspace. Never use a heavy drop shadow at rest.

## Shapes

Soft, generous corners from one scale (`--radius: 0.75rem`): panels, cards, stat tiles and dialogs ~17px (1.05rem); buttons, inputs, selects, tabs and nav items 12px; extra-small buttons, badges and menu items ~10px; status pills 6px; avatars, dots, progress bars and the live ring fully round. Borders are 1px hairlines.

### Named Rules
**The Nesting Rule.** An element inside a panel has a smaller radius than the panel: controls 12px inside ~17px panels.

## Components

### Buttons
- **Shape:** gently rounded (12px); 36px tall by default, 32px small, 24px extra small.
- **Primary:** solid cobalt with near-white text, 13px medium, a 1px lift shadow and an inner top highlight. Hover darkens toward black by 8%.
- **Outline:** white with a strong hairline; hover fills with the muted wash. Used for secondary actions such as Import, Open settings and Cancel.
- **Ghost:** no fill; hover is ink at 6%. For icon buttons in the top bar and panel headers.
- **Destructive:** white with danger text and a danger hairline.
- **Link:** cobalt text, underlined on hover, for "View all".
- **States:** focus shows a 3px cobalt ring at 30%; press nudges down 1px; disabled fades to 40% and desaturates.

### Status pills
- **Style:** tone-coloured text on a 12% wash of itself (16% at night), 22px tall, 12px semibold-ish (550), 6px corners, sentence case. New pills land with a 200ms scale-in.

### Cards / Containers (Panel)
- **Corner Style:** ~17px.
- **Background:** white (`panel`); navy at night.
- **Shadow Strategy:** Edge at rest (see Elevation & Depth).
- **Header:** optional icon, a 15px semibold title, a quiet description and trailing actions in one row, with no divider. `flush` drops body padding for tables, logs and lists.
- **Internal Padding:** 20px.
- **Running:** a 3px cobalt track across the top with a sweeping bar (1.6s) while the panel's work runs.

### Stat tile
- Icon (24px, in the stage hue), label, a 28px bold value, then a green trend line with an up arrow when there is a real gain, or a muted note. An optional 6px progress bar in the stage hue shows how much of the list reached this stage. `current` adds a "Next" pill.

### Inputs / Fields
- **Style:** white fill, 1px input hairline, 12px corners, 36px tall, 13px text, a faint 1px shadow.
- **Focus:** the border turns cobalt at 70% with a 3px cobalt ring at 20%; the caret is cobalt.
- **Error / Disabled:** a danger border and ring; disabled is a muted fill at 50% opacity.

### Navigation
- **Sidebar items:** 40px tall, 13.5px medium, 18px icons in muted ink. Hover fills with the sidebar accent. The active item is solid cobalt with white semibold text and the cobalt glow. A count badge sits at the right (e.g. the Review queue).
- **Campaign tabs:** 36px segments in a white panel; the active one is filled cobalt with white semibold text and the cobalt glow. Counts sit beside the label in 11–12px; the review count is a warning pill.

### Tables
- A muted header band at 50%, 12px medium muted labels, hairline row dividers and a faint accent hover. Rows open the lead panel.

### Charts
- Recharts through `ChartContainer`. The activity chart is an area chart with a cobalt gradient fill and hollow dots; the campaign status donut has rounded segments and the total in the centre.

### Live dot
- An 8px live-green dot with a ring that breathes outward every 1.8s. It is the only running indicator.

### Keyboard hints
- **Inline hints** (`Kbd`): 20px keys on a muted fill, 12px medium muted text, ~7px corners, beside the actions they trigger (A, R, J/K in review).
- **Keycaps** (`.keycap`): 18px, white with a strong hairline, 11px semibold muted text, 5px corners. Used in the search field (`Ctrl K`) and the command palette's footer (↑ ↓ ↵ esc).

## Do's and Don'ts

### Do:
- **Do** show only real numbers. A trend appears only when the data supports it (campaigns created this week, submissions up on last week); otherwise show a plain note.
- **Do** keep cobalt for action and selection, and live green for running.
- **Do** keep safety rails visible: the daily-cap meter in the sidebar, setup gaps in the dashboard banner and the notifications menu.
- **Do** honour `prefers-reduced-motion`: the live ring, pill landing, rise-in and the panel sweep all stop.
- **Do** use the 0.16, 1, 0.3, 1 ease-out curve for entrances (rise-in 420ms, pill land 200ms) and 150ms colour transitions on controls.

### Don't:
- **Don't** use monospace for decoration; only for literal data.
- **Don't** add gradients outside the chart fill.
- **Don't** introduce a second accent colour; stage hues live only in washes, icons and progress.
- **Don't** mix colours in oklch; use oklab.
