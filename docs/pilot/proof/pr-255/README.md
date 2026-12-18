# PR 255 proof: resizable, hideable columns and foldable, movable notes cards

Harness: `harness.mjs` (Playwright, headless Chromium from npm `@sparticuz/chromium`). It serves this checkout on
127.0.0.1, stubs the backend Worker in the browser with synthetic data (every other outside request aborted), seeds a
synthetic session, opens `next/client-lead.html`, and drives the layout the way a learner does: mouse drags on the
column edge and the card grip, Tab focus plus arrow keys, clicks on the fold, hide, show and reset buttons, a redraw
(Email and back to Chat), and a page reload.

`run.json` has every step with its result for desktop dark, desktop light (1440x900) and phone dark (390x844):
0 failed steps and 0 console errors in all three. Screenshots are named `real-<run>-<n>-<step>.png`.

The phone run covers fold and keyboard move; column resizing and hiding apply only at 1100px and wider. A finger drag
on a real phone was not driven (unverified).
