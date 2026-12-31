## Intent

The News page stopped at Nov 29. It now carries five more brief weeks, through Jan 3, and a tool writes
that file so the next catch-up is a command rather than hand-editing.
Size: feature
Criteria: AC-STORY-PLAY, AC-NEWS-TOOLS, AC-NEWS-TOOLS-PUBLIC, AC-NEWS-TOOLS-SOURCED, AC-NEWS-TOOLS-HELD, AC-NEWS-TOOLS-ALERTS

## Proof

- 82 stories went in: 65 from the week-50-to-53 set, 17 from the daily feed.
  58 to 140 in `next/news-data.js`, in `docs/pilot/proof/pr-news-catch-up/news-add-w50-w53.json`
  (`"added"`: 65) and `news-add-feed.json` (`"added"`: 17, `"leftOut"`: 1).
- Two stories were left out, each named with its reason in `next/news-held.json`: `2027-w01-dev-04`
  (npm now serves 1.2.30, so its headline's point is no longer supported) and `2027-w01-compliance-01`
  (all three sources answer 403, so no claim could be checked).
- Every added story was opened at its own sources, and `next/news-held.json` names the two refused. Two claims were cut rather than published:
  `2027-w01-dev-02` lost a "critics call it spyware" sentence no reachable source supports, and
  `2027-w01-compliance-02`'s do-now line was rewritten to say only what its sources say.
- `next/tools/news-add.cjs` is the file's writer. It refuses a story with no source, a bad date, a
  lesson link that names no lesson, or words the page cannot draw, and it leaves an untouched week's
  bytes alone. Run twice on the same input it adds nothing: `0 added, 65 left out`, all
  "already in next/news-data.js".
- Both suites and the linters pass: `docs/pilot/proof/pr-news-catch-up/suites.txt`
  (node 659 + 763 + 746 pass, 0 fail; `Ran 198 tests ... OK (skipped=1)`; all four linters at baseline).
- Proved in a real browser at 1280 and 390, light and dark, clock pinned to Dec 31:
  `docs/pilot/proof/pr-news-catch-up/run.json` says `"problems": []`, with eight screenshots beside it.
  Newest brief first, six Coming-up dates, "Show all" grows the list, search finds a story, and a story
  page shows its four sources.
- Four tests changed, and each proves more than before, not less:
  - `AC-NEWS-CURRENT` compared every date flag against a hard-coded `"2026-12-27"`. It now reads each
    week's own recheck day from `window.NEWS_CHECKED` and also fails a week that records none, so a new
    brief needs no test edit.
  - `AC-STORY-LINES` demanded a *playing* picture from every story. `news-pics.js` documents `swap` and
    `date` as standing still and `news-story.js` has a branch for them, so it now holds a story to the
    full playing bar only when the story declares steps or a road.
  - `AC-STORY-PLAY` is scoped to those same stories, and a new companion test covers the other branch:
    no step buttons, exactly one still picture, no half-drawn step, the exact date sentence, one replay.
  - `problems()` gained the bar check it used to run only for a playing picture, and lost a dead
    assertion: `play.dated !== "road" in raw` parses as `(play.dated !== "road") in raw`, so it could
    never fire. It now reads `play.dated !== (raw.road != null)`, which is what the tool next door
    always did. Both fixes make the file catch more, and the suite is still green.
  - The W49 sha256 pin was not touched and still passes.

## Adherence

- Skills used: /pstack:poteto-mode, /pstack:reframe, /pstack:sharpen
- Skipped or bypassed: nothing. No test was skipped, loosened or baselined.
- Not proven: that each story is true. Sources were opened and read, but a second person should read
  the 82 stories before this merges.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
