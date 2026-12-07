---
name: FDE program Content Site
description: Direction D ("Chapters x Workbench") design system for the redesigned site under next/, plus the older Dispatch Board system the root pages still use until they retire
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

The site has two layers while the redesign lands.

- **Direction D, under `next/`.** Every new or redesigned page uses it. Tokens and shared classes live in `next/shell.css`; the header comment there is the contract. The D mockup files are the visual reference for every redesign, and each redesign carries an element map from the mockup to the page.
- **Dispatch Board, at the repo root.** The older pages (`index.html`, `weeks/`, root resource pages) still use `assets/css/style.css`. Its rules are kept below, unchanged, until those pages retire. Don't start new work in it.

Nothing under `next/` links to a root page.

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

## Dispatch Board (root pages, until they retire)

Tokens for these pages are in `assets/css/style.css` `:root` and its dark block; after editing it, run `./bump-css.sh`. The rules that follow describe that system as it was and apply only to root pages. Its frontmatter values (paper #faf9f6, radii 8/12/16) live there too, not in the frontmatter above.


**Creative North Star: "The Dispatch Board"**

The site reads like a well-set engineering dispatch board: a warm paper ground carrying hairline-bordered panels, one orange signal color spent carefully, and a calendar of day cards whose states (Start, Resume, Completed, open, in-build) read at a glance. It is an Operate/Read surface for mid-to-senior engineers and their trainers; scanability, state feedback, and task completion outrank expression, and brand lives in precise details: tabular numerals, a disciplined uppercase label voice, drawn 2px-stroke glyphs, and phase-colored top rules that organize the ten weeks like lines on a service map.

The system is deliberately zero-dependency. Type is the platform's own stack, icons are hand-drawn inline SVG in one stroke weight, and every color is a CSS custom property themed twice (light paper, dark console) plus print. Confirmed rejections: no marketing hero, no gradients-as-decoration, no glassmorphism, no emoji standing in for icons in the shared chrome.

**Key Characteristics:**
- Borders structure the page; shadows are reserved for floating layers and interaction feedback.
- One accent hue split into three roles (line, fill, ink) so every use passes WCAG AA.
- One uppercase label voice (11px / 0.08em) for every micro-label on the site.
- State is always worded or iconed, never carried by hue alone.
- Light, dark, print, and reduced-motion are first-class modes of the same token set.

### Colors

A paper-and-ink neutral field with one orange signal split by role, plus a small semantic set for state.

#### Primary
- **Signal Orange** (#e8590c): lines, marks, focus rings, the active-step rail, phase color for Foundation weeks. Never used as small text on light ground and never under white text.
- **Orange Fill** (#c74a0a): the only background for filled controls carrying white text (4.8:1). Hover deepens to Orange Ink.
- **Orange Ink** (#c2410c): accent-colored text at any size on light grounds (5.2:1 on white), link-weight CTAs, the worded "Current week" label.
- **Orange Wash** (#fdf0e7): tinted panels and quiet chips that belong to the accent family (mindset callouts, Start chips, day summaries).

#### Neutral
- **Paper Ground** (#faf9f6): the page itself.
- **Surface** (#ffffff): cards, panels, the diagram stage. **Surface Raised** (#f4f3ee): inset panels such as the trainer launchpad and run output.
- **Ink** (#1c2126) body text; **Ink Soft** (#4d555f) secondary text; **Dim Label** (#666d76) the floor for de-emphasized labels (still ≥4.5:1 on both light grounds); **Hairline** (#e4e1d9) every structural border.

#### Semantic
- **Good** (#2f9e44 line / #2f7d32 ink / soft+line tints): completed states. **Bad** (#e03131 / #c92a2a): errors, destructive actions. **Info** (#1971c2): informational chips and the FDE Situation fixture. **Warn ink** (#b45309) on warn tints: pending/caution. Each ships as a soft / line / ink triple so tinted panels keep AA text.
- **Phase colors** (defined per-week in the hub's `window.PHASES`) paint 3px top rules and week labels; as label text they are mixed 70% toward Ink via `color-mix` to hold contrast.

#### Named Rules
**The Split Accent Rule.** One hue, three tokens: `--accent` may only draw lines and large marks; `--accent-fill` is the only accent allowed under white text; `--accent-ink` is the only accent allowed as text. A new accent use picks the role first, the token follows.

**The Worded State Rule.** No state may ride on color alone: every state pairs its tint with a word or a drawn glyph (Start/Resume/Completed chips, "Current week", ready/pending status chips).

### Typography

**Display Font:** system stack (-apple-system … Arial)
**Body Font:** same system stack
**Label/Mono Font:** SF Mono / ui-monospace family, reserved for code, data, and measurement

**Character:** a deliberate zero-dependency platform voice; hierarchy comes from weight, size, and the label grammar rather than from a display face. Numerals in chrome are tabular.

#### Hierarchy
- **Display** (650, clamp(30px–42px), 1.05, −0.02em): the hub h1 only; `text-wrap: balance`.
- **Headline** (700, 44px, 1.08, −0.02em): reading-page ledes.
- **Title** (650, 14.5–18px): card and panel titles.
- **Body** (400, 20px, 1.65): reading prose, measured by `--maxprose: 780px` (~72ch).
- **Label** (700, 11px, +0.08em, uppercase): every micro-label, from week numbers to stage titles to form labels, via `--label-size`/`--label-track`.

#### Named Rules
**The One Label Voice Rule.** Every uppercase micro-label uses the shared label tokens. A new label never invents its own size or tracking.

**The Mono Is Measurement Rule.** Monospace is for code, data, and measured values, never a costume for "technical".

### Layout

The hub is a sticky 52px topbar (three zones: brand+home, page nav, viewer context) over a two-column board: the calendar main column and a 236px sticky rail. The calendar is a CSS grid of `188px + 5×minmax(0,1fr)`; `minmax(0,…)` is load-bearing so nowrap chips can never blow the grid out of its column. Reading pages prioritize learner orientation, objective-grounded teaching, and practice with visible feedback. Diagrams support the concept where spatial or system relationships improve comprehension; they are contextual evidence, not the page's mandatory lead or organizing spine. Existing routes may use the three-column TOC/prose/stage grid, while section order, interaction form, and responsive stacking may vary by objective as long as source truth, Core 30, progress/deep links, static fallback, and accessibility remain intact. Rhythm is tight-groups/generous-separation; the first week's phase rule crests a 1280×860 viewport. At ≤1080px the rail rides above the schedule as a strip, at ≤620px resources collapse to a two-up grid, and at ≤700px the topbar wraps with the page nav on its own row. All content must survive 320px with no horizontal overflow.

### Elevation & Depth

Flat by default: hairline borders declare structure, and resting cards carry no shadow. Shadows exist in exactly three tinted tokens and are reserved for floating layers (modals, popovers, tooltips, FABs) and for interaction feedback (a hovered card lifts −2px and gains `--shadow-2`).

#### Shadow Vocabulary
- **shadow-1** (`0 1px 2px rgba(36,30,16,.05)`): barely-there lift for small floating affordances.
- **shadow-2** (`0 3px 12px -2px rgba(36,30,16,.09)`): hover feedback on interactive cards.
- **shadow-3** (`0 16px 44px -10px rgba(36,30,16,.22)`): modals, overlays, FABs.

#### Named Rules
**The Borders Structure, Shadows Float Rule.** A resting panel is a border, never a border plus a shadow. If an element casts a shadow at rest, it must genuinely float above the page.

### Shapes

Three radius stops only: controls 8px (`--r-ctl`), panels and chips 12px (`--r-panel`), cards and modals 16px (`--r-card`). Pills (999px) are reserved for small status chips and ritual tags. Phase identity is a 3px top rule on week and day cards; the current-week marker is a 1px inset accent ring plus its worded label. Icons are inline SVG on a 24-box, 2px stroke, round caps, drawn in the site's own grammar.

### Components

#### Buttons
- **Shape:** control radius (8px).
- **Primary:** Orange Fill background, white text, 650 weight, 11px 20px padding; hover deepens to Orange Ink; `:active` presses 1px down; disabled flattens to Dim.
- **Quiet (`.btn-soft`, resources, outline actions):** Surface background, hairline border; hover borrows the accent border and ink.
- **Focus:** the global `:focus-visible` ring — 3px Signal Orange, 3px offset — on every interactive element.

#### Chips
- **State chips (Start / Resume / Completed):** worded, iconed, control-radius; Start = orange wash + Orange Ink, Resume = Orange Fill + white, Completed = good tints.
- **Ritual tags:** 999px pills, 10.5px, drawn 10px glyph + word; muted tints per ritual, with the two fixtures (AI Interview, FDE Situation) as filled accent/info pills.
- **Status chips (ready / pending):** 999px, semantic tints, live-region text.

#### Cards / Containers
- **Corner Style:** card radius (16px) for standalone cards, panel radius (12px) for board cells.
- **Background:** Surface on Paper Ground; Surface Raised for inset tool panels.
- **Border:** 1px Hairline, plus the 3px phase top rule on calendar cells.
- **Shadow Strategy:** none at rest; shadow-2 on hover (see Elevation).
- **Internal Padding:** 12–18px by density.

#### Inputs / Fields
- **Style:** 1–1.5px Hairline stroke, control radius, Surface background, ≥44px touch height in the shared chrome.
- **Focus:** accent border plus the global focus ring.
- **Error:** Bad Ink text beside the field; page-level failures use the bordered alert panel (`.curriculum-model-empty`, warn tints, `role="alert"`).

#### Navigation
- **Topbar links:** 13.5px/600 Ink Soft, 2px transparent underline that turns accent on hover; the center nav is a labeled `<nav>`; trainer-only links are injected only for trainer sessions.
- **Loading/empty:** the lesson loading panel pulses opacity (collapses under reduced motion); batch-context failures render a worded alert, never a blank region.

#### The Board (signature)
The ten-week calendar: week anchor cells with phase rule + label + "Ask about this week", day cells with title, slug, pinned foot (progress chip + ritual row), the "open →" cue, in-build tags, and the current-week ring driven by the same progress state as the chips. It re-renders on `fde-progress-sync`.

### Do's and Don'ts

#### Do:
- **Do** take every color, radius, shadow, duration, and label metric from the tokens in `assets/css/style.css` `:root` — and redefine any new token in the dark block too.
- **Do** animate transform and opacity only, with `--ease-out` and the two duration tokens; the global reduced-motion block must keep winning.
- **Do** keep the no-JS/static fallback and the print stylesheet working for any new surface.
- **Do** draw new icons as inline SVG, 24-box, 2px stroke, round caps.
- **Do** check new accent usage against the Split Accent Rule before shipping.

#### Don't:
- **Don't** put white text on Signal Orange (#e8590c) or use it for small text on light grounds; those are Orange Fill's and Orange Ink's jobs.
- **Don't** add a shadow to a resting bordered panel, a kicker/eyebrow above a heading, or an emoji in shared chrome.
- **Don't** introduce a fourth radius, a new uppercase label voice, or a second control height inside one surface.
- **Don't** restructure week-page HTML for token-only restyling. **Do** improve lesson structure when the objective benefits from a clearer orientation, teaching, or practice flow, while preserving source truth, Core 30, progress/deep-link compatibility, static fallback, and accessibility.
