---
version: alpha
name: FarWarn
description: Dark-first operations console for hazard alerts. Calm, dense and quick to scan.
colors:
  primary: "#2563eb"
  primary-hover: "#1d4ed8"
  on-primary: "#ffffff"
  background: "#0a0d14"
  surface: "#121824"
  surface-card: "#161e2e"
  surface-elevated: "#1a2333"
  border: "#26334a"
  hairline: "#1f293d"
  text: "#f1f5f9"
  text-muted: "#94a3b8"
  brand: "#c8102e"
  critical: "#dc2626"
  standard: "#eab308"
typography:
  page-title:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: 700
  section-title:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 700
  row-title:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 600
  body:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: 400
  caption:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 400
rounded:
  sm: 4px
  md: 6px
  lg: 8px
  xl: 12px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
components:
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text}"
  card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text}"
    rounded: "{rounded.xl}"
    padding: 18px
  card-note:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.text-muted}"
    typography: "{typography.caption}"
  navigation:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-muted}"
    rounded: "{rounded.xl}"
  row-hover:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
---

# FarWarn design guide

The values above are a copy for reading. `shared/design-tokens.json` is the source: change a value there, run `npm run build:ui`, then update this file. Light-theme values live only in the token file.

## Overview

People open FarWarn to answer one question fast: is a place I care about in danger? Every screen favors scanning over decoration. Use familiar controls, plain words and quiet surfaces, so the only thing that stands out is an alert.

## Colors

- **Alert levels own the strong colors.** Critical is red, Urgent orange, Standard yellow and Notice slate. Never use them to decorate.
- **Blue is for action and selection:** the main button, the current tab, focus rings.
- **Crimson is the logo only.**
- Icons and headings stay neutral.
- In long lists, show a level as a small dot beside its name instead of filling the control.
- Check both themes. Body text needs at least 4.5:1 contrast.

## Typography

Inter for everything, and JetBrains Mono for codes, coordinates and typed values. Nothing goes below 12px. Each heading level has one style; don't use capitals or color to invent another.

## Layout

Group before you list. When a screen grows past about ten similar rows, split it in this order and stop as soon as it reads easily:

1. **Sub-pages** for separate jobs, listed under the open section. Only one shows at a time.
2. **Collapsed rows** for the main groups, each with an icon, name, count and its main control. In Settings these are the endpoints, such as Weather.gov or USGS, with no headings above them.
3. **Collapsed rows** for sub-categories inside a group, such as Winter Weather.
4. **Small headings** inside a sub-category, such as Snow & blizzard, above the single alerts.

Leave more space above a heading than below it. Indent children one step under their parent (20px in the Locations tree). At 860px and narrower, sub-pages become a row of buttons and row controls wrap under the name.

## Elevation & Depth

One panel per page. Inside it, separate things with space and hairlines. Shadows are for things that float: menus, dialogs, toasts and the Save bar.

## Shapes

Panels use 12px corners, and controls use 6px. Fully round shapes are for status labels and filter chips.

## Components

- **Expandable rows** are one button holding the arrow, icon and name, with `aria-expanded`. Other controls sit beside it, never inside it.
- **Icons** come from `web/src/core/hazard_icons.js`: 24px grid, 2px line, current text color, always beside text. A new hazard needs an icon and a group there; until then it falls back to a general one.
- **Help** goes in the "i" pop-up, along with technical details such as feed IDs and check intervals.
- **Redrawing** a list keeps keyboard focus, scroll position and open groups.
- **Motion** takes 150 to 250 ms, only to show a change, and is off when the device asks for reduced motion.

## Do's and Don'ts

- Do keep unsaved changes when someone moves between sub-pages.
- Do name buttons after what they do, such as "Save Alerts".
- Don't put a box inside a box.
- Don't repeat the same setting in two places.
- Don't show an icon without a label.
