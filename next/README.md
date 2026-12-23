# next/: the redesigned site, staged

This folder holds the redesigned FDE program site while it is built one pull request at a time. Nothing on the current site links here yet, so learners keep using the pages they know until the switch.

## What is here now

- `shell.css`, `shell.js`: tokens for light and dark, the top bar, controls, search (`/` or Ctrl+K) and the theme switch.
- `ask.css`, `ask.js`, `ask-context.js`: the Ask side chat. In this staged copy it gives drafted replies and makes no network calls.
- `data.js`: the 50-day program outline that search and Ask read.
- `pages.js`: the pages search can open. A page is listed here in the same pull request that adds it.
- `index.html`: the curriculum page. All ten weeks; open weeks link each day, locked weeks show what they cover.
- `client-delivery.html`: retired. It forwards to `client-lead.html#requirements` and keeps `?w=`. `client-delivery-data.js` stays the source of each week's client text (`window.CLIENT`): `tools/build-client-lead.cjs`, the lesson builders, `client-lead.html` and `qc-export.js` read it. `client-delivery.js` and `client-delivery.css` are no longer loaded by any page.
- `shell.html`: a specimen page that shows the tokens, type, controls, search and Ask.
- `learner.js` / `learner.css`: sign-in, the signed-in badge, server progress mirrored into day states, and the end-of-day summary that completes a day (`/concept-check`). Reuses the current site's `auth.js`, `roster.js` and `progress.js`, so the trainer desk sees one record.
- `open-weeks.js`: which weeks learners can open (`FDE_OPEN_WEEKS`), and `FDE_LEAD_PAGE`, which adds the Client lead link once `client-lead.html` is live.
- `w01d1.html`, `w01d1-data.js`: Week 1 Day 1 in the new design. Both are generated from the current lesson, `weeks/w01/d1.html`, so the text, the predict question and the check never drift from it. After changing that lesson, run `node next/tools/build-w01d1.cjs`.
- `w01d2.html` to `w01d5.html` and their `-data.js`: Week 1, Days 2 to 5, generated the same way by `node next/tools/build-lessons.cjs` from `weeks/w01/d2.html` to `d5.html`. `tools/lesson-lib.cjs` reads each lesson and keeps only clean, known markup. Every day shares `tools/lesson.tpl.html`.
- `w02d1.html` to `w02d5.html` and their `-data.js`: Week 2, built by the same `build-lessons.cjs` from `weeks/w02/w02d1.html` to `w02d5.html`. Each day adds the retrieval demos (`viz/rag.js`) and opens the week's one flow, `board/specs/w02-rag-pipeline.js`, on its own run.
- `w03d1.html` to `w03d5.html` and their `-data.js`: Week 3, built the same way from `weeks/w03/w03d1.html` to `w03d5.html`. Each day opens its own flow on the practice client, `board/specs/w03dN-flow.js`, and keeps its last run under `st.dayFlow`, so a run saved on the week's earlier flow (`st.board`) stays as it was. Each day ends with the learner's own project as its last step, carries its cloud cert step in the finish, and has a holiday note that only cohort 2480 sees (`cohort-note.js`).
- `w04d1.html` to `w04d5.html` and their `-data.js`: Week 4, built by the same `build-lessons.cjs` from `weeks/w04/w04d1.html` to `w04d5.html`. Each day opens the week's one flow, `board/specs/w04-multi-agent-triage.js`, on its own run. The lessons' interactive practice stays on the current pages for now; its static path comes over.
- `w05d1.html` to `w05d5.html` and their `-data.js`: Week 5, built by the same `build-lessons.cjs` from `weeks/w05/w05d1.html` to `w05d5.html`, with each day's diagram, check and decision lab read from `assets/js/curriculum-week5.js`. Each day opens the week's one flow, `board/specs/w05-graphrag-service.js`, on its own run. The interactive practices and the drawn Day 3 and Day 4 figures stay on the current lessons; the pages show the practices' static path and point there. No video yet, so each day shows the placeholder.
- `viz/`: the shared visual templates (step diagram, cloud switch, first-visit tour) and `viz/registry.json`, the list of every visual building block with its template-or-one-off decision. Read `viz/README.md` before adding a visual.
- `lesson.css`, `lesson.js`, `board/`, `window3d.js`: the lesson layout, the window figure and the 3D flow. three.js is vendored under `assets/vendor/three/0.170.0/`, so the page loads nothing from outside the site.
- `demos.css`, `demos.js`: the lessons' practice pieces (predict, spot the problem, temperature, cost, retry, provider choice), drawn in the new design. The live model call stays on the current lesson until sign-in reaches the new site.
- `code-colors.js`: colors the lessons' code like VS Code, with bracket pairs and line numbers, when the page opens. The built pages keep plain code, so a rebuild can't lose the colors. The trainer desk's file viewer uses the same scanner.
- `context/w01d1.md`: what Ask knows about the day.
- `dayvideo.js`, `tools/video.part.html`, `tools/transcripts/`, `media/`: the day's video player, transcript and poster. Videos are hosted outside git; a day's player is only built in when `tools/media.json` names its file, and until then the page shows a placeholder.

## Content check

`node next/tools/content-check.cjs` reports, for every lesson page, whether its words fit the new design: required chapters short enough to read in full on one cloud, paragraphs of 90 words at most, deep dives short and under the chapter they extend, no placeholder notes, no words that assume one layout ("on the right", "the sidebar"). Run it after building the pages. A day with a rewrite note, `next/tools/rewritten/<day>.md`, fails `tests/next-content.test.cjs` on any error; the note is added in the pull request that rewrites the day and says what each chapter became and what moved where.

## Rollout order

1. Shell and tokens (this folder as it stands).
2. Curriculum page and the Week 1 Day 1 lesson, with the day's video hosted outside git.
3. Client page.
4. AI news brief.
5. The remaining lessons, week by week.
6. The study-assistant backend for Ask, once its keys exist.
7. Switching the home page to the new site.

## Viewing it

Serve the repository root with any static server and open `/next/index.html` for the curriculum, `/next/client-lead.html` for the client section, or `/next/w01d1.html` for a lesson. A day picked in search opens its new page when it exists, else its week on the curriculum page.

## Checks

`node next/tools/draft-pieces.cjs <approved draft folder> wNN` writes down what an approved weekly draft holds, day by day (chapters, flows and their levels, tables, practice, deep dives, checks), into `next/tools/approved/wNN.json`. `tests/approved-drafts.test.cjs` then fails when a page lacks a piece, unless the list's `leftOut` holds the owner's answer. It runs on every pull request that touches the lessons. A week needs its list before it opens. `--compare` prints what is missing now.

`node --test tests/next-shell.test.cjs` checks that every colour token has dark values for both the system setting and the theme switch, that focus, reduced motion and print are handled, that nothing calls an outside host, that no private names appear, that every page has a language, a title, a skip link to its main area and one heading, and that the Day 1 page matches the current lesson (`node next/tools/build-w01d1.cjs --check`), that the other Week 1 days, the Weeks 2 to 5 match theirs (`node next/tools/build-lessons.cjs --check`) and carry only cleaned markup, that every flow spec builds without errors, and that every visual is in `viz/registry.json` with a decision.
