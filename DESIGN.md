---
name: FDE program Content Site
description: Direction D ("Chapters x Workbench"), the design system for every page under next/
source_of_truth: next/shell.css (tokens and shared classes); the D mockup files are the visual reference
colors:
  bg: "#f5f6f8"
  surface-1: "#ffffff"
  surface-2: "#eef0f3"
  surface-3: "#e3e6eb"
  hairline: "#dadee4"
  control-line: "#858c97"
  text: "#1c1e22"
  text-muted: "#555b64"
  accent: "#e8590c"
  accent-fill: "#c2470a"
  on-fill: "#ffffff"
  accent-ink: "#ad3e05"
  accent-wash: "#fdeee4"
  healthy: "#246b32"
  degraded: "#a35200"
  fault: "#c22a2a"
  advisor: "#5f3dc4"
typography:
  family: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace"
  display: "clamp(2.5rem, 1.55rem + 3.9vw, 4.75rem)"
  headline: "clamp(2rem, 1.35rem + 2.7vw, 3.5rem)"
  page: "clamp(1.75rem, 1.4rem + 1vw, 2.125rem)"
  title: "clamp(1.375rem, 1.15rem + 0.9vw, 1.75rem)"
  body: "1.0625rem"
  prose: "clamp(1.0625rem, 1rem + 0.3vw, 1.1875rem)"
  small: "0.9375rem"
  label: "0.8125rem"
rounded:
  ctl: "12px"
  panel: "18px"
  card: "22px"
  media: "28px"
  pill: "999px"
breakpoints:
  phone-small: "479px"
  phone: "559px"
  tablet: "759px"
---

# Design System: FDE program Content Site

Direction D is the only design system for new and redesigned work, and all of that work goes under `next/`. Tokens and shared classes live in `next/shell.css`, and the header comment there is the contract. The D mockup files are the visual reference for every redesign, and each redesign carries an element map from the mockup to the page.

Pages under `next/` link only to other pages under `next/`. They share scripts with the older pages through `assets/js/`.

The older pages use a retired system, archived in [`docs/archive/dispatch-board-design.md`](docs/archive/dispatch-board-design.md). Open it only to fix a page that still loads `assets/css/style.css`.

## Direction D

### Character
Near-white and graphite with a slight cool bias, one orange signal, and type from the platform's own faces. Pages read as chapters: a large page title, short plain prose at a readable measure, and work surfaces (boards, tables, tools) that sit flat on the page. Hierarchy comes from size and weight, not from labels stacked over headings.

### Colors
- **Neutrals:** `--bg` is the page; `--surface-1` cards and panels; `--surface-2` quiet fills; `--surface-3` pressed or deeper fills. `--hairline` draws dividers; `--control-line` is the 3:1 boundary for inputs and outline buttons. Text is `--text`, secondary text `--text-muted`.
- **Orange, split by role:** `--accent` draws lines, marks and the focus ring only; `--accent-fill` is the only orange under text, with `--on-fill`; `--accent-ink` is orange used as text; `--accent-wash` is a pale note background. Spend orange on one thing per screen.
- **State:** `--healthy`, `--degraded`, `--fault`, `--advisor`. State is always worded or iconed, never carried by hue alone (`.state[data-state]`).
- Every token is defined for light and twice for dark (system preference and the explicit toggle). A new token gets all three.

### Type
- One family (`--font-body`), mono (`--font-mono`) only for code, data and measured values.
- Sizes come from the `--t-*` tokens: `--t-headline` for a chapter opener, `--t-page` for a page's own title, `--t-title` for section heads, `--t-prose` for reading text, `--t-small` and `--t-label` for secondary text.
- Large type tracks tight (about -0.03em on headlines), body sits near zero. Sentence case throughout. The one uppercase label is the column head inside the top bar menus (`topnav.css`); nothing else adds one.
- Prose keeps to `--measure` (40rem).

### Layout
- One page column, `--maxw` 1240px, with `--gutter-l`/`--gutter-r` (16px or the safe area).
- The shared top bar (`topnav.js`, `topnav.css`) is on every page: Curriculum, Client menu, Resources menu. Pages don't build their own nav.
- Breakpoints: 479px (small phones), 559px (phones), 759px (tablets). Design phone first; everything holds at 320px with no sideways scroll of the page. `html` and `body` clip `overflow-x`, so a wide element is cut off silently, not scrolled: give tables and wide boards their own scroll frame (`.rd-table-wrap`).
- Touch targets are at least 44px.

### Shapes
- `--r-ctl` (12px) inputs, tabs and rows; `--r-panel` (18px) panels and dialogs; `--r-card` (22px) cards; `--r-media` (28px) video.
- Pills (999px) are for single-line buttons (`.btn`), chips (`.chip`) and the search button. A control whose text can wrap to two lines uses `--r-ctl` instead.

### Elevation
Flat at rest. Shadows (`--shadow-thumb`, `--shadow-float`, `--shadow-sheet`) are for things that float: menus, sheets, the Ask panel, dialogs.

### Components (shared, in `next/shell.css`)
- **Buttons:** `.btn` with `.btn-primary` (the one orange action), `.btn-quiet`, `.btn-outline`; `.icon-btn`; respond on pointer-down (`scale(0.97)`).
- **Chips:** `.chip[aria-pressed]`.
- **State:** `.state[data-state=not-started|in-progress|done]`, worded, glyph second.
- **Page opener:** `.page-head > h1 + .page-sub`.
- **Templates:** reading guides (`reading.css`/`reading.js`), practice pages (`practice.css`/`practice.js`). Before adding a visual, check `viz/registry.json`: reuse a template or record a one-off.

### Rules
- One h1 per page.
- Motion on transform and opacity only, with `--ease-out` and the `--dur-*` tokens; every animation has a reduced-motion fallback.
- Focus: the global `:focus-visible` ring, 3px `--accent`, 3px offset.
- **No eyebrows.** No small label above a heading that restates or decorates it ("How big", "Step 3"). If the label carries information, put it in the heading.
- **No card soup.** Don't wrap every paragraph in a card. Use a panel only when the content is a separate object the learner acts on.
- **Don't cut must-read content.** Rewrite it simpler instead.
- Emoji never stand in for icons. Icons are inline SVG, 24-box, round caps.

### Checks
- `tests/next-design-tokens.test.cjs` counts what bypasses the tokens in each file: colors, font sizes, font families, radii, motion timings, uppercase labels and inline styles. A new file starts at zero. A count in `tools/design-tokens-baseline.json` can only go down.
- Existing code breaks some rules above, and the baseline records how often. Don't copy it. `node tools/design-tokens.cjs` prints every place.
- When a value has no token, use the nearest one. If none fits, add a token to `next/shell.css` for light and both dark blocks, and say why in the pull request.

### Design skills
This file wins when a skill disagrees with it. Hallmark and Impeccable read it before they start.
- **Emil Kowalski (`emil-design-eng`)** for interaction and motion: press states, easing, timing, and whether something should animate at all.
- **Hallmark** as the benchmark. Its Floor rules on tokens, motion, focus, eyebrows and nested cards apply here. Don't deal a theme or add its stamp, because this is an existing system.
- **Impeccable** to critique, audit and polish. The site's modes are Operate and Read.
