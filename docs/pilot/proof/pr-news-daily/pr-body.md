Stacked on #399 (`claude/news-catch-up`). Read that one first; this adds no stories.

## Intent

Each morning the brief feed becomes a draft pull request a person reads, instead of a catch-up every
few weeks. The schedule itself is **off**: nothing here starts on its own.
Size: feature
Criteria: AC-NEWS-TOOLS-PUBLIC, AC-NEWS-TOOLS-SOURCED, AC-NEWS-TOOLS-HELD, AC-NEWS-TOOLS-ALERTS

## Proof

- `next/tools/news-daily.cjs` is the whole morning run: narrow the feed, check it, branch, write, run
  the News tests, commit, push one branch, open a **draft** pull request. It refuses `--base main` and
  pushes nothing but `claude/news-daily-<day>` (`next/tools/news-daily.cjs:57`, `:112`).
- Dry run on the real feed, 63 items: `docs/pilot/proof/pr-news-daily/real-feed-run.txt` ends
  `0 added, 20 left out` and `Nothing new in today's feed that the page can carry. No commit, no pull
  request.` — the catch-up already took them, so a second run does nothing. That is the idempotence.
- Dry run on five made-up bad stories: `docs/pilot/proof/pr-news-daily/bad-feed.json` and
  `bad-feed-run.txt`. Five different refusals, one each:
  - private fields → the fields are dropped on the way in and the story itself goes through clean
    (`grep -c PRIVATE <mapped output>` → `0`; fields kept are exactly the page's own)
  - no source → `not for the page 2027-w02-dev-02: it has no source`
  - wrong in every field → ten reasons, one per thing wrong, including an http url, a date that does not
    exist, a badge nobody draws and a lesson that is not a lesson
  - a rewrite of a story on the page → `already in next/news-data.js`
  - a story a person refused → `held back in next/news-held.json: <the reason the person gave>`
- `next/news-held.json` is new and is why the fifth one works: without it a refused story would be
  offered again every morning, since it is in the feed and not on the page. It holds an id, a day and
  one sentence; `AC-NEWS-TOOLS-HELD` fails if it ever holds anything else.
- `tests/next-news-tools.test.cjs`, 15 tests, all pass. The allow-list test names every field the brief
  archive carries that the page does not, plus unwritten ones, and pins `FIELDS.story` exactly. It also
  covers six nested shapes a flat name check misses: steps written as one object, a nest inside a step,
  inside the picture's `thing` or `gate`, among the tags, and a source written as a bare url. Each is
  refused by name, and the test fails if the note's own words are ever printed back.
- The allow-list descends (`next/tools/news-add.cjs:60`). Before the review it read only the names at
  the top, so an object under an allowed key such as `lines.steps` carried whatever it liked into the
  public file. A key the page reads as words may now not hold an object at all, and `dates`, `sources`,
  `links` and `steps` must be lists, not a single object wearing their name.
- Four `AC-NEWS-DAILY` tests in `tests/next-news-tools.test.cjs` cover the runner by running it: `--base main` and
  `--base master` before it reads anything; it pushes exactly one branch and refuses six branch names
  that are not dates (`main`, `dev`, `../../etc`, `2026-13-01`, `2026-02-30`, `HEAD`); it stops on a
  missing feed; and handed the page's own newest brief it adds nothing and opens nothing.
- Alerts already sort first: `order()` in `next/news-rules.js` ranks `act_now` first and `lead()` picks one, so the run does no
  ordering of its own. `AC-NEWS-TOOLS-ALERTS` holds that against the real data.
- `docs/workflows/news-daily.md` is the runbook, with the scheduled task's prompt and the four things
  turning it on needs from the program owner.
- Both suites and the linters pass: `docs/pilot/proof/pr-news-daily/suites.txt`.

## Adherence

- Skills used: /pstack:poteto-mode, hallmark, impeccable, emil-design-eng (for the proposal picture)
- Skipped or bypassed: nothing. No schedule, cron entry or workflow trigger was created, by request.
- Not proven: that a scheduled Claude task can finish the run end to end. The feed is a private
  artifact, so only a Claude session can read it, and that session needs permission to push and open a
  pull request. Without it the run stops with the commit on its branch, which is safe but unfinished.
- A louder look for alerts is **a proposal, not built**: `docs/pilot/proof/pr-news-daily/news-alert-1280.jpg`
  and `news-alert-390.jpg`. It uses only Direction D tokens. No page changes until that is accepted.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
