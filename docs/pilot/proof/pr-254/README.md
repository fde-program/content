# PR 254 proof: Codex review card fits the notes column

Harness: `harness.mjs` (Playwright, headless Chromium from npm `@sparticuz/chromium`). It serves a checkout on 127.0.0.1,
stubs the backend Worker in the browser with synthetic data (no learner data, every other outside request aborted),
seeds a synthetic session in localStorage, opens `next/client-lead.html`, opens the Week 3 chat and its notes, measures
the notes column, then scrolls it fully right the way a trackpad swipe would, and takes the screenshot.

- `before-*`: `main` at 112ec84. Notes column scrollWidth 760 vs clientWidth 299; both Ask Codex buttons end outside the card.
- `after-*`: this branch. scrollWidth equals clientWidth at 1440, 1180 and 390 px, light and dark; both buttons inside the card; the swipe moves 0 px.

Session sign-in is seeded, not driven through the card: this proof is about layout only.
