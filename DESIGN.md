---
name: Hit-Sniper
description: An ops console for a fleet of outreach browsers, graphite and hairlines, with one signal colour for what is running now.
colors:
  signal: "oklch(0.75 0.17 52)"
  signal-ink: "oklch(0.17 0.01 50)"
  ground: "oklch(0.128 0.004 264)"
  well: "oklch(0.145 0.004 264)"
  sheet: "oklch(0.163 0.004 264)"
  panel: "oklch(0.188 0.004 264)"
  raised: "oklch(0.205 0.005 264)"
  muted: "oklch(0.232 0.005 264)"
  hairline: "oklch(1 0 0 / 7.5%)"
  hairline-strong: "oklch(1 0 0 / 12%)"
  ink: "oklch(0.962 0.002 264)"
  ink-muted: "oklch(0.69 0.006 264)"
  ink-faint: "oklch(0.62 0.006 264)"
  state-done: "oklch(0.76 0.14 152)"
  state-warn: "oklch(0.84 0.13 85)"
  state-info: "oklch(0.74 0.11 245)"
  state-email: "oklch(0.75 0.12 300)"
  state-failed: "oklch(0.69 0.18 20)"
typography:
  headline:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: "32px"
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: "20px"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "20px"
    fontFeature: "\"ss01\", \"cv11\""
  label:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
  data:
    fontFamily: "Geist Mono Variable, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
    letterSpacing: "-0.015em"
    fontFeature: "\"tnum\""
  metric:
    fontFamily: "Geist Mono Variable, ui-monospace, monospace"
    fontSize: "26px"
    fontWeight: 500
    lineHeight: "32px"
    letterSpacing: "-0.04em"
    fontFeature: "\"tnum\""
rounded:
  key: "4px"
  chip: "5px"
  control: "6.4px"
  panel: "10px"
  sheet: "11.2px"
  pill: "999px"
spacing:
  hair: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  gutter: "32px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-primary-disabled:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.ink-faint}"
  button-outline:
    backgroundColor: "oklch(1 0 0 / 3.5%)"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-outline-hover:
    backgroundColor: "oklch(1 0 0 / 6.5%)"
  input:
    backgroundColor: "{colors.well}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 10px"
  status-tag:
    backgroundColor: "oklch(0.962 0.002 264 / 3%)"
    textColor: "{colors.ink}"
    rounded: "{rounded.chip}"
    height: "20px"
    padding: "0 6px"
    typography: "{typography.label}"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
  panel-header:
    height: "44px"
    padding: "8px 16px"
    typography: "{typography.title}"
  metric-cell:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    padding: "14px 16px 16px"
    typography: "{typography.metric}"
  nav-item:
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.control}"
    height: "30px"
  nav-item-active:
    backgroundColor: "oklch(1 0 0 / 6%)"
    textColor: "{colors.ink}"
  segmented:
    backgroundColor: "{colors.well}"
    rounded: "{rounded.control}"
    padding: "3px"
  segmented-item-on:
    backgroundColor: "oklch(1 0 0 / 8%)"
    textColor: "{colors.ink}"
    height: "28px"
  keycap:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.key}"
    height: "18px"
    padding: "0 4px"
---

# Design System: Hit-Sniper

## Overview

**Creative North Star: "The Active Leg"**

Hit-Sniper is an ops console for a fleet of headless browsers working through a lead list. On an orienteering map one leg is drawn in colour, the one you are running now, and the rest of the course stays quiet. The interface works the same way. It is graphite in three layers (ground, sheet, panel), separated by 1px hairlines. Every number, domain, URL and timestamp is set in mono. A single signal orange marks what is running now: the live job, a working browser, the run ticker in the top bar.

On a phone the same system reflows rather than shrinks: tables collapse to stacked rows (name, domain, then status and time on one line), and Review keeps Reject and Approve & next in a sticky bar at the bottom of the screen. The density is set for repeat daily use: 13px body text, 44px panel header strips, tables you can scan, and keyboard routes everywhere (⌘K to jump, A/R/J/K in Review). The pipeline reads as one connected instrument, Leads › Visited › Found › Submitted › Replied, rather than a grid of stat cards. Status is carried first by the shape of a glyph and second by its hue, so it still reads in greyscale.

The system rejects the stock SaaS card dashboard: icon + number + label tiles, filled coloured status pills, eyebrow labels above headings, and decorative shadows on in-page surfaces.

**Key Characteristics:**
- Graphite in three tonal layers, with a darker ground behind an inset content sheet
- 1px hairlines and a lit top edge instead of drop shadows
- Geist Sans at 13px for the UI, Geist Mono for all data
- Signal orange reserved for live and current work
- State shown by glyph shape first and hue second
- Keyboard first: ⌘K command palette, keycap hints, Review shortcuts

## Colors

The palette is restrained: cool graphite neutrals with a faint blue cast (hue 264), one warm signal, and five muted state hues used only on glyphs.

### Primary
- **Signal Orange** (`signal`): the active leg. While something runs, it appears on the pulsing live dot, the travelling light along a running panel's top edge, the run ticker's border and progress hairline, and working browser tiles. At rest, a hollow Signal ring marks the current item: the pipeline stage where work is waiting and the selected lead in Review. It also colours focus rings and the text caret. Text sitting on Signal uses `signal-ink`.

### Tertiary (state hues, glyph-only)
- **Done Green** (`state-done`): sent, completed, setup items that pass.
- **Caution Amber** (`state-warn`): required setup, interrupted or stopped runs, the daily cap when it is reached.
- **Queue Blue** (`state-info`): ready to send, unread review items.
- **Email Violet** (`state-email`): leads with only an email (no form).
- **Failed Red** (`state-failed`): failed submissions, errors, destructive actions.

### Neutral
- **Ground** (`ground`): the sidebar and the frame behind the content sheet. The darkest layer.
- **Well** (`well`): recessed fields: inputs, textareas, log consoles, segmented-control tracks.
- **Sheet** (`sheet`): the inset content surface every page sits on.
- **Panel** (`panel`): panels, metric cells, cards.
- **Raised** (`raised`): popovers, menus, dialogs, the command palette, the job dock.
- **Muted** (`muted`): meter tracks, keycaps, disabled primary buttons.
- **Hairline** (`hairline`) and **Strong Hairline** (`hairline-strong`): dividers and panel borders, plus control and floating-surface borders.
- **Ink** (`ink`), **Muted Ink** (`ink-muted`), **Faint Ink** (`ink-faint`): primary text, secondary text, then table headers, placeholders, axis ticks and group labels.

### Named Rules
**The Active Leg Rule.** Signal orange appears only on what is running or current. A filled, pulsing dot means running; a hollow ring means current (the next pipeline stage, the message under review). The shapes differ so they read apart in a still frame and under reduced motion. Nothing else is orange: not the primary button, not tabs, not row fills.

**The Shape-First Rule.** State is carried by the glyph's form: dashed ring (pending), ring and dot (ready), half disc (partial), filled check (done), filled cross (failed), struck ring (skipped), ring and square (stopped). Hue is the second channel and never fills a chip.

## Typography

**Body Font:** Geist Variable (with ui-sans-serif, system-ui)
**Data Font:** Geist Mono Variable (with ui-monospace)

**Character:** One workhorse sans carries the whole UI, and its mono sibling carries every value you might compare, copy or scan in a column. The pairing makes the split between sentences and data visible at a glance.

### Hierarchy
- **Headline** (600, 22px, 32px, -0.025em): page titles only, one per page.
- **Title** (600, 13px, 20px, -0.01em): panel header strips and dialog titles.
- **Body** (400, 13px, 20px): all UI text, table cells and descriptions. Prose stays under about 70ch.
- **Label** (500, 12px, 16px): metric labels, field labels and chips (11px). Sidebar group labels are 11.5px in Faint Ink, sentence case.
- **Data** (400, 11.5–12px, tabular): domains, URLs, counts, ids, clock times and percentages.
- **Metric** (500, 26px, 32px, -0.04em, mono): the value in a pipeline metric cell.

### Named Rules
**The Data Is Mono Rule.** Counts, domains, URLs, ids and clock times are set in mono, and sentences are not. A log line sets its time and domain in mono and its message in sans.

**The No Eyebrow Rule.** Headings carry their own weight. No uppercase tracked labels above headings, and no kicker text.

## Layout

The app is a sidebar plus an inset sheet. The sidebar (Ground) holds navigation, the campaign list and the daily-cap meter. On md and up, the content sheet floats 8px inside the frame with an 11.2px radius, a hairline border and a lit top edge. On mobile the sheet runs edge to edge and the sidebar becomes a drawer. A 48px sticky top bar sits inside the sheet with breadcrumbs, the run ticker, the "Jump to…" button (⌘K), the theme menu and logout.

Page content is capped at 1440px (90rem), with a 32px gutter on desktop and 16px on mobile. Sections stack with a 24px gap. Panels pad 16px. Header strips are at least 44px tall. Tables run edge to edge inside a flush panel, with 16px end padding on the first and last columns.

Breakpoints are sm 640px, lg 1024px and xl 1280px. The pipeline strip is two columns on mobile, three at sm, and one row at lg. The Overview chart and Recent runs sit side by side from xl.

## Elevation & Depth

Depth comes from tonal layering, not shadows. Each layer is a step lighter than the one below (Ground → Sheet → Panel → Raised). In-page surfaces carry exactly one hairline and a 1px inner top highlight, the lit edge. Real drop shadows are reserved for surfaces that float above the page.

### Shadow Vocabulary
- **Lit edge** (`box-shadow: inset 0 1px 0 0 oklch(1 0 0 / 4.5%)`): panels, metric strips, the sheet, outline buttons, chips.
- **Strong lit edge** (`box-shadow: inset 0 1px 0 0 oklch(1 0 0 / 7%)`): active nav items and the selected segmented item.
- **Float** (`box-shadow: inset 0 1px 0 0 oklch(1 0 0 / 5%), 0 16px 40px -12px oklch(0 0 0 / 0.5), 0 0 0 1px oklch(0 0 0 / 0.25)`): menus, selects, tooltips, dialogs, the command palette, the job dock and the floating bulk-action bar.
- **Well** (`box-shadow: inset 0 1px 1px oklch(0 0 0 / 0.12)`): recessed fields and segmented tracks.

### Named Rules
**The Float-Only-When-Floating Rule.** A drop shadow means the surface sits above the page. In-page panels never get one.

## Shapes

Corners are gently rounded and step up with the surface: keycaps 4px, chips 5px, controls 6.4px, panels 10px, the sheet and dialogs 11.2px. Only the live dot, meter fills and stepper chevrons are fully round. Borders are always 1px. Standby browser slots in Live view are the one dashed outline: a slot that hasn't opened yet. Meters are 3px hairline bars with rounded ends. The daily cap is a ten-tick segmented meter.

## Components

### Buttons
Tactile and quiet, with the action named in the label.
- **Shape:** gently rounded (6.4px). Heights are 32px default, 28px small, 24px extra-small.
- **Primary:** inverted, with Ink fill and Sheet text. A white top highlight and a dark bottom inner line make it read like a key. One per view, for the main action (New campaign, Find contacts, Approve & next).
- **Primary disabled:** Muted fill with Faint Ink text and no highlight, so it never becomes a grey slab.
- **Outline:** a 3.5% white tint, a 9% white border and the lit edge. On hover the tint rises to 6.5% and the border to 14%.
- **Ghost:** no fill at rest and a 6% tint on hover. Used for tertiary links in panel headers ("All runs →").
- **Focus:** 3px ring of Signal at 30%, with the border shifting to Signal.
- **Press:** moves down 1px.

### Chips
- **Status tag:** a 20px chip with a hairline border, a 3% ink tint, 11px/500 text and a 12px state glyph in its state hue. It is never filled with colour.
- **Running tag:** the same chip with a pulsing Signal dot in place of the glyph.

### Cards / Containers
- **Panel:** the one container. 10px corners, Panel fill, one hairline, the lit edge. A 44px header strip with a 1.2% ink tint holds the title, an optional inline description and right-aligned actions. `flush` panels drop the body padding for tables, logs and lists.
- **Live panel:** a Panel with a Signal-tinted border and a 1px Signal rule along its top edge, with a quarter-width light travelling across it (2.4s, ease-in-out, off under reduced motion).
- **Nesting:** never put a bordered box inside a panel. Split a panel into regions with hairline dividers instead: the run log, for example, runs flush to the panel edges below a hairline, on a Well tint.

### Inputs / Fields
- **Style:** a recessed Well fill, a 10% white border, the inner well shadow, 6.4px corners and 32px height. Textareas use 10px × 12px padding and relaxed leading.
- **Hover:** the border steps to the strong hairline.
- **Focus:** the border goes to Signal at 70% with a 3px Signal ring at 20%. The caret is Signal.
- **Placeholder:** Faint Ink.
- **Segmented control:** a Well track with 3px padding. The selected segment gets a lifted 8% tint, the strong lit edge and full Ink. Counts inside segments are 11px Faint mono.

### Navigation
- **Sidebar:** 13px items, 30px tall, with icons in Ink at 55%. Hover brightens the icon. The active item gets a 6% white tint, the strong lit edge, weight 500 and full-Ink icon and label. Group labels are 11.5px Faint, sentence case.
- **Campaign list:** each row has a square bullet, turned into the pulsing Signal dot while its campaign is running, and a mono lead count on the right.
- **Tabs:** line tabs on a hairline. The active tab has full Ink text and a 2px Ink underline. Counts sit beside labels in 11px mono, and the Review count is an inverted 4px badge.
- **Command palette:** ⌘K / Ctrl+K. A Raised surface with the float shadow at 14vh from the top, a 48px search row and groups for Running now, Go to, Campaigns, Settings and Appearance. Items are 36px tall, with the selected row tinted and showing a ↵ hint. A keycap footer shows ↑ ↓ move, ↵ open and ⌘K toggle.

### Pipeline Metric Strip
The signature instrument. A single rounded strip divided by 1px gaps into cells: Leads › Visited › Form or email › Submitted › Replied, plus Emails collected. Each cell shows a 12px label, a conversion badge (a mono percentage on Muted), a 26px mono value, a 3px meter of share-of-total and a muted sub-line. Round 19px chevron joints sit on the dividers between stages from lg up.

### Run Ticker
A 28px link in the top bar that appears only while a job runs. It has a Signal-tinted fill and border, a pulsing dot, the job kind, the campaign name, done/total in mono, and a 1px Signal progress line along its bottom edge. It links to Live view.

### Browser Tile
A live screen per browser. A 36px chrome bar shows the slot id (B1…) and the URL in mono. The 16:10 screen dims to 45% brightness when idle. A footer shows the domain and a mono timer. Working tiles carry the live-panel rule. With nothing running, the same tiles render as dashed standby slots, one per configured browser.

### Keycap
An 18px mono key with a 2px bottom border, used for shortcut hints (⌘ K, A, R, J, K, esc).

## Do's and Don'ts

### Do:
- **Do** use Panel for every new section and MetricStrip for any set of related numbers.
- **Do** set every count, domain, URL, id and clock time in Geist Mono with tabular figures.
- **Do** put state in the glyph (dashed ring, ring and dot, half disc, check, cross, struck ring) and keep chips neutral.
- **Do** reserve Signal orange for what is running now (pulsing dot, top-edge rule, run ticker, working browser tiles) and, as a hollow ring, for the current item.
- **Do** show an empty state in the shape of what will fill it, such as 14 day slots or standby browser tiles, with one sentence saying what to do next.
- **Do** offer a keyboard route for high-volume actions and show it with keycaps.

### Don't:
- **Don't** build icon + number + label card grids.
- **Don't** fill status pills or count chips with colour; pair a state glyph with neutral text instead.
- **Don't** use eyebrows or uppercase tracked labels.
- **Don't** put drop shadows on in-page panels; only floating surfaces get the Float shadow.
- **Don't** nest a bordered box inside a panel.
- **Don't** use Signal orange on resting UI: primary buttons, tabs, row fills or decoration.
