---
name: Hit-Sniper
description: The prospect card file. Leads are index cards, the pipeline is a drawer of colour-coded pressboard dividers, and state is stamped onto the card.
colors:
  desk: "oklch(0.928 0.007 250)"
  desk-sidebar: "oklch(0.9 0.009 250)"
  card-stock: "oklch(0.995 0.002 100)"
  ink: "oklch(0.255 0.035 262)"
  ink-muted: "oklch(0.46 0.022 262)"
  ink-faint: "oklch(0.54 0.018 262)"
  head-rule: "oklch(0.6 0.19 25)"
  ruled-line: "oklch(0.86 0.045 235)"
  ribbon: "oklch(0.62 0.18 42)"
  stage-leads: "oklch(0.5 0.03 255)"
  stage-visited: "oklch(0.47 0.16 265)"
  stage-found: "oklch(0.52 0.1 190)"
  stage-submitted: "oklch(0.62 0.17 42)"
  stage-replied: "oklch(0.8 0.14 85)"
  stage-emails: "oklch(0.5 0.14 300)"
  stamp-done: "oklch(0.52 0.13 150)"
  stamp-warn: "oklch(0.6 0.14 65)"
  stamp-info: "oklch(0.47 0.16 265)"
  stamp-failed: "oklch(0.56 0.2 25)"
typography:
  page-title:
    fontFamily: "Archivo Variable"
    fontSize: "30px"
    fontWeight: 750
    fontStretch: "88%"
    letterSpacing: "-0.02em"
  card-title:
    fontFamily: "Archivo Variable"
    fontSize: "14.5px"
    fontWeight: 600
  body:
    fontFamily: "Archivo Variable"
    fontSize: "13.5px"
    lineHeight: "20px"
  tab-label:
    fontFamily: "Archivo Variable"
    fontSize: "11.5px"
    fontWeight: 700
    fontStretch: "80%"
    letterSpacing: "0.07em"
    textTransform: uppercase
  typed:
    fontFamily: "Courier Prime"
    note: "every count, domain, URL, time and id"
  typed-count:
    fontFamily: "Courier Prime"
    fontSize: "34px"
    fontWeight: 700
rounded:
  card: "4px"
  field: "3px"
  tab: "5px 5px 0 0"
---

# Hit-Sniper design system: the prospect card file

## Overview

Hit-Sniper is run by an owner or a small team working through outreach campaigns: on a desktop to set up and watch runs, on a phone to check progress and approve messages. The interface is a card file on a desk. Each lead is an index card, each campaign is a drawer, the pipeline stages are coloured pressboard dividers, and every state change is a rubber stamp. It replaces the graphite "ops console" (rejected 2026-12-10 as flat and grey) and refuses the dark SaaS dashboard of grey boxes, a neon accent and stat tiles.

Light is the primary world (`defaultTheme="light"`, storage key `hs-theme`). Dark is the same file under a desk lamp: the same structure, with the stock darkened and the inks lightened.

## Colors

- **Desk** (`--background`): cool grey. The sidebar is a slightly deeper grey. Nothing sits directly on the desk except cards and page titles.
- **Card stock** (`--card`): near-white, with a warm hint. Every container is card stock.
- **Ink** (`--foreground`): navy-black, never pure black. Primary buttons are filled with ink.
- **Head rule** (`--head`): the index card's red line. Used **only** under a card's heading line (Panel header, CardHeader) and under the typed count in a drawer divider. Never on page titles or table headers.
- **Ruled line** (`--rule`): pale blue. Lines between table rows and list entries, and the table header underline.
- **Ribbon** (`--brand`): typewriter-ribbon orange. It means "being typed right now" (the caret, the ribbon band across a live card, the active folder tab's top edge, the sidebar's active marker) and "next" on the drawer stamp.
- **Stage hues**: slate, ultramarine, teal, oxide, gold and violet, in pipeline order. They appear only on the drawer's dividers (tab, edge strip, extent fill). Gold takes dark ink (`--on-stage-light`); the others take white.
- **Stamp inks**: success green, warning amber, info blue, violet and red. Each is used as an outline and text colour only, never as a fill.

## Typography

- **Archivo** (variable, with a width axis) is the office voice. Page titles are heavy and slightly condensed (750 weight, 88% width). Tab labels, sidebar group labels and table column heads are condensed caps, like printed form fields.
- **Courier Prime** is the typewriter. Every typed entry uses it: counts, domains, URLs, times and ids. The drawer counts are 34px bold Courier.
- Body text is 13.5px/20px.

## Layout

- The sidebar is the drawer cabinet. The active nav item is a tab that runs out to the right edge and into the desk, with a 3px ribbon marker.
- The main area is the desk itself, with no framed sheet around it. It is up to 112rem wide, so a 1920px screen is used.
- On campaign pages, the tabs are folder tabs: the active one is a white card tab with a ribbon top edge, joined to the line below.

## Elevation & Depth

Paper on a desk. `--edge` is a crisp 1px contact ring plus a soft short lift, used on every card. `--edge-strong` is for hover. `--lift` is for floating things: menus, dialogs, the command palette. No glows, no glass.

## Shapes

Cards have 4px corners, fields 3px. Divider tabs have 5px top corners only. Nothing is pill-shaped except progress dots.

## Components

- **Panel / Card** (`components/panel.tsx`, `ui/card.tsx`): an index card. A heading line with a red head rule, then content on blue ruled lines. `live` adds the ribbon band (a striped 3px orange strip) along the top.
- **The drawer** (`components/metric-strip.tsx`, used by `Pipeline`): six dividers. Each has a coloured tab with the stage name and the conversion rate, then a card with the typed count, a segmented extent bar in the stage hue, and a note. On desktop the tabs stagger across the drawer. The stage where work is waiting has its tab pulled up and is stamped **NEXT**.
- **Stamp** (`ToneBadge`, `.stamp`): outlined uppercase ink, condensed, rotated -1.5°, multiplied onto the stock. Glyphs inside it keep the state readable in greyscale. `stamp-land` presses it on.
- **Caret** (`.caret`): a blinking ribbon-orange block. It is the only "running" indicator: sidebar, ticker, job dock, live tiles.
- **Tables**: condensed caps headers over a blue rule; rows divided by blue ruled lines.
- **Charts**: drawn on graph-ruled card (`.graph-paper`, uses `--grid-line`). This is the only place a grid is drawn.
- **Buttons**: primary is an ink-filled key with a 2px bottom bevel. Outline is card stock with a bevelled bottom edge.

## Do's and Don'ts

- Do give every number, domain and time to Courier Prime.
- Do keep the red head rule to card heading lines; one per card.
- Do use stage hues only for pipeline stages, in pipeline order.
- Don't fill status chips; stamp them.
- Don't use the ribbon orange for decoration. It means typing now, or next.
- Don't add grid or line-field backgrounds outside charts.
- Don't use pulsing dots, glows or gradients for live state. Use the caret.
