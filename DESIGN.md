---
name: FDE program Content Site
description: Direction D ("Chapters x Workbench"), the design system for every page under next/
source_of_truth: next/shell.css (tokens and shared classes); the pages under next/ are the visual reference
colors:
  bg: "#f5f6f8"
  surface-1: "#ffffff"
  surface-2: "#eef0f3"
  surface-3: "#e3e6eb"
  seg-on: "#ffffff"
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
  ctl: "8px"
  panel: "12px"
  card: "12px"
  media: "12px"
  pill: "999px"
breakpoints:
  phone-small: "479px"
  phone: "559px"
  tablet: "759px"
---

# Design System: FDE program Content Site

Direction D is the only design system, and all new work goes under `next/`. Tokens and shared classes live in `next/shell.css`, and the header comment there is the contract. The pages under `next/` are the visual reference: open the page, not a mockup or an old draft. The entries below describe each approved screen.

Pages under `next/` link only to other pages under `next/`. They share scripts with the older pages through `assets/js/`.

The older pages use a retired system, archived in [`docs/archive/dispatch-board-design.md`](docs/archive/dispatch-board-design.md). Open it only to fix a page that still loads `assets/css/style.css`.

## Direction D

### Character
Near-white and graphite with a slight cool bias, one orange signal, and type from the platform's own faces. Pages read as chapters: a large page title, short plain prose at a readable measure, and work surfaces (boards, tables, tools) that sit flat on the page. Hierarchy comes from size and weight, not from labels stacked over headings.

### Colors
- **Neutrals:** `--bg` is the page; `--surface-1` cards and panels; `--surface-2` quiet fills; `--surface-3` pressed or deeper fills; `--seg-on` the chosen part of a switch. `--hairline` draws dividers; `--control-line` is the 3:1 boundary for inputs and outline buttons. Text is `--text`, secondary text `--text-muted`.
- **Orange, split by role:** `--accent` draws lines, marks and the focus ring only; `--accent-fill` is the only orange under text, with `--on-fill`; `--accent-ink` is orange used as text; `--accent-wash` is a pale note background. Spend orange on one thing per screen.
- **State:** `--healthy`, `--degraded`, `--fault`, `--advisor`. State is always worded or iconed, never carried by hue alone (`.state[data-state]`).
- Every token is defined for light and twice for dark (system preference and the explicit toggle). A new token gets all three.

### Type
- One family (`--font-body`), mono (`--font-mono`) only for code, data and measured values.
- Sizes come from the `--t-*` tokens: `--t-headline` for a chapter opener, `--t-page` for a page's own title, `--t-title` for section heads, `--t-prose` for reading text, `--t-small` and `--t-label` for secondary text.
- No negative letter-spacing, on headlines or anywhere else. Sentence case throughout.
- Prose keeps to `--measure` (40rem).

### Layout
- One page column, `--maxw`: 1240px unless the page sets its own. The curriculum page, News and lessons use 120rem, reading pages 96rem, set on `body` or `:root` so the shared top bar follows. Gutters are `--gutter-l`/`--gutter-r` (3vw, from 16px to 64px, or the safe area).
- **Trainer desk:** one bar like the client workspace's: tabs, then the cohort, Configure cohort and Announce, on every tab. No heading shows; the h1 is `.vh`. Text runs to 120rem.
- **Trainer desk, Roster:** the week row (arrows, interviews done, Filter), then the two-week board and the "need you" list, then the table. From 1200px the list sits beside the board at the board's height; below that it comes first. Under 900px each day is a row, so the board never scrolls sideways. A learner's reason is always in words in the list; the circle only marks it. The list says no one needs you only when every read behind it has answered; until then it names what is still being checked, or couldn't be. A hidden learner is listed only for an open client lead flag. The page has no solid button.
- **Trainer desk, learner panel:** one size on four underlined tabs. Overview is "Needs a look" beside last week and this week (stacked below 1200px): each reason in words with the one button that answers it, client lead flags and scope changes answered there, everything older in one fold. "Weekly report" opens under the name, above the tabs. A failed read is named in its own place, never shown as zero or "none".
- **Trainer desk, cohort setup** (`trainer-cohort.js`, `trainer-cohort.css`): Configure cohort and New cohort are one pop-up. Three entries on top each say "Filled in", "Needs an entry" or "Optional"; Days off sits below on `--accent-wash`, one month at a time, with two kinds only, Class day and No class. The line by Save names what is missing, or the last class day and what moves. Save is the one solid button, in `--text`.
- **Trainer desk, Make up the day** (rule in `makeup-days.js`, which has no page code): under No class, a two-way switch, one sentence, the dates both ways and when the choice closes. It shows only for a cohort whose record has a `shiftedDays` list, since only then can a save keep the choice. The calendar, day labels and the line by Save read the plan as it is picked; the table sets it beside the other choice. A day off that ends up made up another way than picked is named, with the reason, by Save. A choice that has closed is said in words, with no switch, and a change not saved by its noon stops Save once.
- **Trainer desk, pop-ups:** one open at a time. A pop-up that opens another closes first with its fields as they are, and comes back after. An answer that lands behind another pop-up goes on the tab's status line; an access code is shown once that pop-up closes.
- **Trainer desk, Logins** (`trainer-logins.js`, `trainer-logins.css`): search and role, then the table with one 340px card beside it for cohorts, clouds picked, invites waiting, and hidden and revoked; below 1100px the card comes under the table, and on a phone each row is two or three lines. No solid button on the tab.
- **Trainer desk, Add a login and Bulk invite:** the pop-up says who gets what before anything sends: a match by name is named in the form, and Bulk invite has its own check step with one line per person. A send with no answer is never called a failure. The page looks in the lists, then sending again is a separate quiet button. An email that did go out, or one still waiting, holds the same name or address the same way, and the check step is drawn again when the lists change.
- **Trainer desk, reports** (`trainer-report.js`, `trainer-report.css`): the cohort report and one learner's report stand in for the Roster at the same address. The page's Back and the browser's go learner, cohort report, Roster, each to the same place. AI spend is on both, one total bar a week on the cohort's. Only numbers the service sends or that add up from them: what it didn't send is Not known, a failed read says Couldn't load, and both stay out of totals and averages, which then say who they cover. Learners are days short of what's due, with no color. Words on a chart color use `--on-chart`. Downloads are made in the browser and repeat every warning on screen; nothing is stored, the trainer's note included.
- **Trainer desk, Usage** (`trainer-ai-use.js`, `trainer-usage.css`, chart rules in `trainer-desk.css`): one line on top (the Eastern day, lessons, their apps, paused, near their limit), the 7-day chart, then the table with paused first. The chart draws the three highest by the measure on show and sums the rest as Everyone else; names sit at the line ends, or as numbers with a list when they don't fit. A learner keeps one color in both measures.
- **Trainer desk, a question in a row:** Set limit, Unpause and End key ask under the row, and the learner panel asks with the same code. Rows keep their order while one is open. A write with no answer is read again and never called a failure, and a repeat that could count twice names that risk before it sends.
- **Trainer desk, Admin** (`trainer-admin.css`): four cards, and no solid button on the tab. A tick saves at once; a refused one goes back, and one with no answer stays, marked Not confirmed, until a read shows it or a later save is answered. Rolling back or deleting a whole cohort is a pop-up with nothing picked: Continue gets the phrase, then a ten-second hold sends once. The hold button keeps one width, because a button that shrinks under a finger ends the hold.
- **Trainer desk, Announce** (`trainer-leads.js`): the preview is `FDENotifications.banner`, the piece learners get, so change it there and both follow, links included. What's typed is kept for each cohort until it posts or the page closes.
- **Trainer desk, For the course team** (`trainer-team.js`): a closed line at the foot of the Roster with the lessons the news changed. It's typed by hand, so it shows the news week and the day it was typed. No learner page loads it.
- **Trainer desk, Client work** (`trainer-final-pr.js`, `.fp8` in `trainer-desk.css`): one line on top (week, pull request, five scores). Under it a full-height panel with three tabs, Tickets, Files and Questions, beside one file's change, and the review in one row under the change; phones stack them in that order. A row is one line: the full ticket title is in the row's tip and over the change. A ticket leaves "Needs your comment" once no suggestion waits on it. Final Codex is one line, red only while a major finding isn't fixed, and opens to its findings. Files lists every changed file by folder; the ones Sonnet didn't pick are gray and open the same way. Comment, Request changes and Approve each arm on one press and send on a second after a pause; clicking away, Escape or an edit disarms. The line that says what a press will do sits over the box on a desktop and under the buttons when stacked, so the second press lands on the same button. Code uses the one `--code-*` list at 84% over the text color, so it reads on added and removed lines too.
- **Trainer desk, Access** (`trainer-desk.js`, `.ac-*` in `trainer.css`): three equal cards in a row, then the saved points in two columns, each with its day, how many days were done and its own Roll back.
- **Trainer desk, Decisions** (`trainer-facts.*`): what waits on a trainer is a card, a settled figure or ticket decision is a line.
  - A card asks one question. Its title is the question, and one line under it says who asked and why it needs a trainer. Both answers sit side by side on every width, with a hairline between them, and only the words that differ are marked, in bold on a 20% tint of `--accent`. Two answers with almost nothing in common get no marks.
  - Two buttons name the choice ("Keep 1,200", "Use 4,000"), never "OK" or "Confirm". Both are quiet: the page doesn't lean toward either answer.
  - A click anywhere on the card, or its title by keyboard, opens the rest in place: what was asked and answered with times, what each choice does, reasons, links, and for a figure its sources, history, Edit and Remove. Something that wasn't saved says so.
  - A choice that emails a learner opens the email first, drawn like an open email in the learner's inbox (`client-lead.js`): the subject is the heading, then initials, the sender's name, "To" and the learner, "Not sent yet" where the time goes, and the message as plain text. No table and no box. Several corrections are several emails with a hairline between them; one given in chat is headed "Chat message". Only the button in the foot sends. Beside it, one short line says what the press does, and it never promises an email or a change that won't happen.
  - A choice that can't be undone never saves from the card. Its dialog says what it does, ends with "This can't be undone", shows both answers again, or the email with that line in the foot, and its button repeats the choice ("Use the new one", "Approve and send"). Cancel has the focus.
  - A settled ticket decision shows the question, the choice in its button's own words, whose ticket it was, and who decided and when, with the date. It has no Edit or Remove. "Show details" opens what was chosen and what it did, both answers, the emails and the links.
  - On a settled line, "Show conversation" or "Show details" opens a side panel over the page, without blocking it. Escape or Close puts the focus back on the button, and the line it belongs to stays outlined.
- **Curriculum page:** the top bar for today and the client lead, the week strip, then two equal columns from 1000px: the chosen week's five days, and "Weekly deadlines" (`deadlines.js`). Below 1000px the deadlines come first. The deadlines are always this calendar week's and don't change with the week on show. A week with all five days done shows one check at any tab width; a week still going keeps its five bars. Ticket counts are the client's verdicts, each ticket once, in the week it was first reviewed. The page's one solid button is the first deadline; without the panel (QC, trainers, admins) it is the day's Start button.
- **News:** one dark lead story beside "Coming up" (the next six dates), then the filters and picture cards: two wide, four small, "Show all" for the rest. A week's bar shows how many stories touch it. Each story opens its own page (`news-story.html#<id>`): the picture on the left, what happened on the right, "Read the full detail" in three columns and one "Next" link below. The Ask box sits under "Do now"; `data-no-ask` on the page's body is the one switch that hides it. Below 1100px (front page) and 1000px (story) it is one column.
- **A story's picture** plays by itself once, a sentence per step, then rests complete on its last step (or on the next date ahead). The round button stops it and plays it again. Two to four buttons under it show one step each; arrow keys move between them without motion. The next date's button says how many days are left. The white label is the thing that moves; orange is what it has done. A new story needs words only (`story.lines`, top of `news-rules.js`): pick the kind by what happens in the story, and use a plain number when nothing does.
- **Client workspace** (`client-lead.*`): one bar holds the week picker, the due date and the three tabs. Below it are three columns: weeks or inbox, the conversation or the open email, and the notes. Phones show one at a time and open on the chat. The notes column is flat (lines, not cards) and its parts still fold and move. "Put your tickets", the dates and Codex are said once, here. While it loads the same columns show with `.bone` blocks, and no week is named until the learner's own is known.
- **A file a client shares** (`client-files.*`): one card in the message, in chat (600px at most) and in an email (full width, above the sign-off): the preview, the title, one line of detail and an outline Open. It opens over the whole page under one bar: Close, who shared it, and Save as text when there is text to save. A diagram fills the width with its steps in two columns under it; on a phone the steps come first as cards, shaded or with a cut corner like the drawing, and the drawing follows. A photo, PDF or text file shows just the file. A message with no file is drawn as before.
- **Client requirements** (`client-lead.*`, built by `next/tools/build-client-lead.cjs`): the sponsor's full ask across the full width with its question in bold, then one white panel with Deliver, Questions and Dates over Stipulations, and what the client handed over under a line. "What they told you" opens a side panel that leaves the page usable. Dates come from the cohort's own days and are listed once.
- **Lesson, board layout** (`lesson-board.*`, `next/tools/board-layout.cjs`): on for a week with `layout: "board"` in `build-lessons.cjs` and for `build-w01d1.cjs`, Weeks 1 to 5 so far. Week 1 draws Day 1's context window (`window3d.js`) and the figure kit's scorecard, budget and ladders, in one or two parts; each step puts its own part back, whatever was opened by hand. A flow with more than the Simple and Advanced runs folds the rest under them as "More runs", closed unless the run that is on is in it. `quietPlay` keeps Next the only solid button on the first page; Weeks 2 to 5 don't have it yet. A Week 2 day has one drawing, the figure kit's ladder (`viz/figs/`), so its switch is Diagram and Full flow, and the board's panel scrolls itself to keep the lit rung and its caption in sight; its Full flow is the week's one flow cut to two runs, Simple (the same all week) and the day's own Advanced. A Week 3, 4 or 5 day's map (`viz/w3/`, `viz/w4/`, `viz/w5/`) puts its blocks on four columns (x 13, 38, 63, 88) and three rows (y 16, 50, 84; Week 4 Day 5 and Week 5 Day 3 have two, y 30 and 70), so no two touch on a phone. One row of chapters names the current and the next one; the rest of the top sits under its "more" button. Beside the text is one deck with Diagram, Lanes and Full flow. The chapter's name stands at the top of the deck, and on a small screen in the bottom bar. A step uses the parts its request stops at, the parts it lights, and any part side by side with a stop (`VizMotion.usedBy`): the Diagram keeps the day's whole map still and outlines the rest, Lanes leaves the rest out. On a Week 5 chapter that opens one hop at a time (`viz/w5/w5-hops.js`) the branching view is that chapter's Diagram, so both buttons act on the picture in view: Diagram opens the hops, Lanes draws the same step on the day's map.
- **Lesson minutes:** the top line says "About N minutes of required work", the same number Home shows. In Weeks 2 to 5 each chapter's minutes count its words, code, checks and the practice inside it (`next/tools/core30-minutes.cjs`). A separate "Practice for this chapter" page has its own minutes, outside the total, and what is left of the day is the flow and the last page. A day with cloud parts shows the one-cloud number, and its "more" list adds the number for both clouds.
- A chapter whose Go deeper runs past its own drawing step sets `deeperFig` in `build-lessons.cjs`: Week 2 Day 1 lights the question, its vector, the search and the chunks there and on the practice after it.
- On that layout the project is part of the last page but keeps its own `data-core` number and `#project` address, because saved progress and links use both. The one diagram stands inside it there.
- **Client architecture** (`client-arch.js`): the lessons' 3D board fills the tab under two short walk-through tabs. One panel beside it (under it below 900px) says one thing at a time: the walk-through or its step, the clicked block, or the system. The board's own cards, run log, block drawer and key stay hidden, so only the panel announces. "Read it as a list" swaps the board for the full list, which also shows by itself when the 3D view can't start.
- **Mindset atlas** (`atlas.js`, `board/atlas-map.js`): every part and note is written in the page and has its own address. The clay map is drawn from that outline and adds no words, so change the page and the map follows. Its colors are the `--map-*` tokens. Orange is the open place, its joined notes and the small messages. The open name also has a plate, so color is never the only sign.  The list is the same outline. It shows with no scripts, no 3D, less motion, text at 125% or more, and in print. Anything the map can open must also be a link in the list or the note.
- **Week 1 setup** (`.cl-setup`): four steps, one open at a time beside the list, in front of the requirements only while a Week 1 learner has no fork linked. For everyone else the same steps are folded under the panel. The first three are the learner's own word and say so.
- **Codex picker** (`codex-review.js`): two rows, Codex and Final Codex. The first opens a list of open pull requests, and only "Ask Codex about #N" sends. The final review sends on a second press; blur, Escape or six seconds puts it back. A new action that spends a weekly allowance works the same way.
- **The deck** (`--deck*`) is a panel that stays dark in both themes: the lead picture on a News page, "Work on this next" on Your progress, and the interviewer's half and score in the AI interview. On it, orange (`--deck-mark`) marks one thing: the new way, how far a thing has got, or the answer being graded. News pictures come from `news-pics.js`, which is the only file that draws them.
- **A notice in place** (`.pg-notice`, the final review on Your progress) opens under the row whose button opened it. That first press never sends. The notice says what is needed and what it costs, and holds the one solid button. That button does nothing for the first second after it is drawn, so a double-click never sends, and the choice inside never moves by itself. Pressing the row's button again or Escape closes it, and focus goes back to that button.
- **Delivery** (`delivery.*`): five steps beside a calculator that stores and sends nothing, then the forms. Every other part is a `.bf` panel with its own address (`#premortem`), so a link opens it, Back closes it and it reads as plain page text without scripts. Links inside a panel only lead to panels further down the file, so they never stack in a circle.
- Delivery's two forms save every field at once, so taking a `data-f` field off the page erases what learners typed in it. `tests/next-delivery.test.cjs` holds the full list.
- **Alternatives** (`alternatives.*`): seven needs in the client's words beside a ranking that re-orders as they are picked. A mark always has its word, in the row's label and in its list of reasons, and "not checked yet" is a mark of its own. "Fits best" and the green outline are only for a tool that fully meets every picked need; any other top tool "comes closest", and its row says what it misses. When the picks can call for two set-ups, a line by the verdict says to check that one does them all. The weekly tasks and the example talk are Delivery's panels; `data-parts` on a panel makes `delivery.js` show one section at a time. The ranking stays in view until a tool is opened. On a short screen only its verdict does.
- The picks live only in the address (`?tech=…&needs=…`). The products are static HTML that `next/tools/build-alternatives.cjs` writes from `docs/research/alternatives/`, so change a fact there, with its source and date. A letter on a color square (`--sq-*`) stands in for a product; no logos.
- **Cloud and certifications** (`cloud.*`): the address picks the tab, the exam part and the practice step, so nothing about a practice is saved. A practice shows one question at a time beside its picture, and the picture marks the answer only after the learner checks. Green on the exam bars means a saved lesson start; with none saved, the bars stay plain and the page claims nothing.
- **This week** opens on "Week N on AWS" (or Google Cloud, or both clouds): one row per day of the week that has a cloud part, each saying Done, Started or Not started, then the one solid button on the first day not done ("Start Day N" or "Continue Day N"), which opens that lesson at `#cloud`, its cloud part. Under it a quiet panel names the week's practice and the way into it; once every lesson is done that way in is the solid button and the lesson button goes. The day list and the week cards' counts come from the Lessons tab's own list, so the two can never disagree, and a week with none of its own keeps the plain minutes line. Progress is read, never written. Signed out, or before the service has named the week, the card falls back to the plain one and lists no day, because an unknown day is never "Not started".
- Its facts are static HTML that `next/tools/build-cloud.cjs` writes from `docs/research/certifications/cloud-practices.json`, each with its source and the date it was read. Only the exam map says a lesson teaches an objective, and its Week 3 to 5 rows are the ones those lessons' "Your cloud cert" parts name; a practice only "goes with" a lesson. The Resources menu names the same week's practice and opens This week, and it names no week until the service has said which one it is.
- **Your progress shows only the learner's own work once they sign in.** A part that can't be read says so, with one Try again at the top. Labelled examples are for signed-out visitors.
- **Sign-in on the new pages** (`auth.js`, `email-signin.js`, styled in `learner.css`): one 22.5rem column on `--bg`, email first when it is on, one solid button and the other way in under it. From 1000px the right half shows Home as a background, `media/signin-home-light.webp` and `-dark.webp`; when Home changes, take both again with made-up data. The older pages keep their own card.
- **Your model key** (`model-key.js`, `model-key.css`): a working key shows its card, Your keys beside it and the `.env` lines under both, also once the trainer has a note. Every other state is one card, at most 47.5rem wide, with one thing to do. A press that may have worked says so, never reads as a failure, and going back from it reads the keys again. The avatar menu's window and the trainer desk draw the same cards with no box inside a box.
- **AI interview** (`practice.js`, `interview.css`): from the first question the window belongs to the interview, in two halves: the interviewer on the deck, the learner on `--surface-1` (one column under 900px, buttons held at the bottom). Until the results nothing says how an answer did: the strip knows only answered, here and to come.
- **Coding prep** (`coding-prep.html`, `practice.js`): one function says what is next, the first essential not done, and opening, the one solid button (`--text` on `--bg`) and Next all follow it. A tick means "I solved it" and only the learner sets it: Open marks nothing, so the solid button stays on that problem until it is ticked, and the tick of the last problem opened is outlined. When every essential is done the page says so and has no solid button. One module shows at a time, at its own address once the learner moves. The bar, the method and the tiers open from the line at the top right. Under 900px the module list folds into one menu. The thinking partner keeps a draft, a wait and an ending per problem, sends once per press however long a key is held, and closes on Back.
- **Simulated practice** (`ai-interview.html`, `practice.js`, `interview.css`): the start page has a card per practice, then Past weeks. One solid button marks what is next: an attempt left open, else the first practice not passed this week, else none. Scores are read through `progress-data.js` and count in the week they were taken; a score that didn't load says so and is never shown as zero. Inside a practice the page title is the practice's name and the steps sit on its row (`.iv-flow`): `--healthy` behind, `--accent` now, `--surface-3` ahead, with only the current step named under 768px.
- **AI interview, waits and results:** each stage is read from the call it waits on, never a timer. A new stage is spoken, a new count is only shown, and a stage where nothing was graded gets no tick. The voice bars move only while a question is read or words arrive. Results open on the answer still being graded or that couldn't be scored, or else the lowest, the one orange bar. While any answer's grade is still coming, no overall number, band, bar or average for its week shows on the page or in the PDF: the score says Pending, and only the learner's press checks for it again.
- Deadlines say only what the site can read: a date, the learner's own ticket ticks, the pull request's state. Red "Was due" needs work known not to be done. Interview and design rows carry a date and no status.
- The shared top bar (`topnav.js`, `topnav.css`) is on every page: Curriculum, Client menu, Resources menu. Pages don't build their own nav. Join class (`class-link.js`) sits right after the logo on every page except the trainer desk, and only when the learner's class has a Zoom link. At 379px and under it takes the chat button's place, and chat stays in the menu under Client.
- Client and account menus: one line per row, an icon then the name, with no help text under it. What is new is written in words at the right of the row ("2 new"), and so are the next due date (only once the learner's cohort is known) and the saved cloud. Log out has no icon.
- Breakpoints: 479px (small phones), 559px (phones), 759px (tablets). Design phone first; everything holds at 320px with no sideways scroll of the page. `html` and `body` clip `overflow-x`, so a wide element is cut off silently, not scrolled: give tables and wide boards their own scroll frame (`.rd-table-wrap`).
- Touch targets are at least 44px.

### Shapes
- Two corner sizes. `--r-panel`, `--r-card` and `--r-media` (12px) for panels, cards, video, dialogs and sheets. `--r-ctl` (8px) for anything inside them: inputs, tabs, rows, chips, tags and counts. Nothing is rounder than 12px.
- Only buttons are pill-shaped (`--r-pill`): a control that does something when pressed (`.btn`, the search button, the floating Ask and video buttons). A control that shows a choice (`aria-pressed`, `aria-selected`, `aria-current`), a tag, a status or a count uses `--r-ctl`. On/off tracks keep the pill because the shape shows that they slide. `tests/next-design-tokens.test.cjs` lists every use with its reason.
- Circles (50%) are for dots, avatars, step numbers and round icon buttons.
- No colored bar down one side of a box. Use `.callout`.

### Elevation
Flat at rest. Shadows (`--shadow-thumb`, `--shadow-float`, `--shadow-sheet`) are for things that float: menus, sheets, the Ask panel, dialogs.

### Components (shared, in `next/shell.css`)
- **Buttons:** `.btn` with `.btn-primary` (the one orange action), `.btn-quiet`, `.btn-outline`; `.icon-btn`; respond on pointer-down (`scale(0.97)`).
- **Chips:** `.chip[aria-pressed]`, for filters.
- **Switch:** `.switcher > button`, for 2 to 4 short choices. `.is-tall` gives each choice a title and a line.
- **Tabs:** `.tabrow > button`, for more choices or longer names. On phones it becomes a list; on the trainer desk it wraps instead.
- **Callout:** `.callout`, or `.callout.is-plain` for a quieter note.
- **Tag:** `.tag`, or `.tag.is-on` for the current one.
- **State:** `.state[data-state=not-started|in-progress|done]`, worded, glyph second.
- **Page opener:** `.page-head > h1 + .page-sub` on reading pages and lessons. Work pages (progress, client delivery, model key) use `.page-head.is-work > div > (h1 + .page-sub)`, a smaller title with the page's control beside it.
- Don't write a new switch, tab row, callout or tag. Pages that still have their own move to these as each page is redesigned.
- **Templates:** reading guides (`reading.css`/`reading.js`), practice pages (`practice.css`/`practice.js`). Before adding a visual, check `viz/registry.json`: reuse a template or record a one-off.

### Rules
- **An approved drawing is the starting point.** Take its HTML and CSS, swap raw values for the tokens in `next/shell.css`, then connect the real data. Keep its spacing, wording and one-line captions. Anything the real page needs that the drawing lacks goes on a list for the program owner, never straight onto the page.
- One h1 per page.
- Motion on transform and opacity only, with `--ease-out` and the `--dur-*` tokens; every animation has a reduced-motion fallback.
- Focus: the global `:focus-visible` ring, 3px `--accent`, 3px offset.
- **No eyebrows.** No small label above a heading that restates or decorates it ("How big", "Step 3"). If the label carries information, put it in the heading.
- **No card soup.** Don't wrap every paragraph in a card. Use a panel only when the content is a separate object the learner acts on.
- **Don't cut must-read content.** Rewrite it simpler instead.
- Emoji never stand in for icons. Icons are inline SVG, 24-box, round caps.

### Checks
- `tests/next-design-tokens.test.cjs` counts what bypasses the tokens in each file: colors, font sizes, font families, radii, motion timings, uppercase labels and inline styles. A new file starts at zero. A count in `tools/design-tokens-baseline.json` can only go down.
- The same file fails on any negative letter-spacing, any corner above 12px, and any pill that isn't on its list. These three have no baseline.
- Existing code breaks some rules above, and the baseline records how often. Don't copy it. `node tools/design-tokens.cjs` prints every place.
- `tools/lint/retired.json` lists every removed file and style of the old designs. `node tools/lint/run.cjs` fails if one comes back. When a page or style is replaced, remove the old one in the same pull request and add it there.
- When a value has no token, use the nearest one. If none fits, add a token to `next/shell.css` for light and both dark blocks, and say why in the pull request.

### Design skills
This file wins when a skill disagrees with it. Hallmark and Impeccable read it before they start.
- **Emil Kowalski (`emil-design-eng`)** for interaction and motion: press states, easing, timing, and whether something should animate at all.
- **Hallmark** as the benchmark. Its Floor rules on tokens, motion, focus, eyebrows and nested cards apply here. Don't deal a theme or add its stamp, because this is an existing system.
- **Impeccable** to critique, audit and polish. The site's modes are Operate and Read.
