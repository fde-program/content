"use strict";
/* The board layout of a lesson page: one chapter row across the top, and one board beside the text. A week turns it on
   with layout: "board" in DAYS (build-lessons.cjs, and build-w01d1.cjs for its one day); every other week's page comes out
   of lesson.tpl.html unchanged. o.lanes says whether the day's diagram has a second view, Lanes; lesson-board.js reads that
   off the button. o.quietPlay leaves Next as the first page's one solid button (lesson-board.css).
   This file changes the page's frame only. The lesson's own words stay in build-lessons.cjs. */
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
const OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function swap(page, from, to) {
  const parts = page.split(from);
  if (parts.length !== 2) throw new Error("board layout: expected one of this in the page, found " + (parts.length - 1) + ": " + from.slice(0, 80));
  return parts.join(to);
}
/* from one marker up to and including another */
function cut(page, start, end) {
  const a = page.indexOf(start), b = page.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error("board layout: could not find " + start.slice(0, 80));
  return { text: page.slice(a, b + end.length), page: page.slice(0, a) + page.slice(b + end.length) };
}

function apply(page, o) {
  page = swap(page, "<body data-ask-context=", '<body class="lesson-board"' + (o.quietPlay ? " data-quiet-play" : "") + " data-ask-context=");
  const last = '<link rel="stylesheet" href="viz/' + (page.includes("viz/stepdiagram.css") ? "stepdiagram" : "walkthrough") + '.css">';   // a day that draws its own figure has no step diagram
  page = swap(page, last, last + '\n<link rel="stylesheet" href="lesson-board.css">');
  page = swap(page, '<script src="day-part-core.js"></script>', '<script src="lesson-board.js"></script>\n<script src="day-part-core.js"></script>');

  // the title, the week and the reading time on one line; what else stood there goes under the "more" button
  page = swap(page, '<p class="lede-where"><a href="' + o.hub + "#week-" + o.week + '">' + o.where + "</a></p>\n      ", "");
  const ask = cut(page, '\n      <p class="lede-ask">', "</p>");
  page = swap(ask.page, "</h1>\n    </header>", '</h1>\n      <p class="lede-line"><a href="' + o.hub + "#week-" + o.week + '">Week ' + o.week + ", " + o.weekday + "</a>. " + o.dayTime + "</p>\n    </header>");

  const bar = cut(page, '    <div class="mode-bar js-only" id="mode-bar">', "</div>\n");
  const button = (from, to) => cut(bar.text, from, to).text;
  const tools = '      <div class="row-tools">\n' +
    (o.video ? '        <button type="button" class="row-btn row-video js-only" data-dv-open>' + PLAY + "<span>Video, 5 min</span></button>\n" : "") +
    '        <details class="row-more" id="row-more"><summary class="row-btn" aria-label="More for this lesson">' + DOTS + "</summary>\n" +
    '          <div class="row-pop">\n' +
    "            " + button('<button type="button" class="mode-switch"', "</button>").replace('class="mode-switch"', 'class="mode-switch js-only"') + "\n" +
    '            <a class="row-item js-only" href="#finish">What’s left today</a>\n' +
    (page.includes('class="cohort-note"') ? '            <a class="row-item row-note js-only" href="#start">Note for your group</a>\n' : "") +
    "            " + button('<button type="button" class="icon-btn keys-btn"', "</button>").replace('class="icon-btn keys-btn"', 'class="row-item keys-btn js-only"').replace(/<svg[\s\S]*?<\/svg>/, "Keyboard shortcuts").replace(' aria-label="Keyboard shortcuts"', "").replace(/>\s+Keyboard shortcuts\s+</, ">Keyboard shortcuts<") + "\n" +
    '            <ul class="facts"><li><span>Day</span> <span class="num">' + o.dayN + " of 50</span></li>" + o.facts + "</ul>\n" +
    "            " + ask.text.trim() + "\n" +
    "          </div>\n        </details>\n      </div>\n";
  // a row of 8 or more needs closer tiles, and one of 10 or more a second line on a tablet (lesson-board.css); o.long asks for it at 7, where the names hold long words
  const long = (n) => n >= 10 ? ' data-long="most"' : n >= 8 || o.long ? ' data-long=""' : "";
  page = bar.page.replace(/<nav class="stepper"[\s\S]*?<\/nav>\n/, (nav) =>
    '<div class="lesson-row"' + long(nav.split("<li>").length - 1) + '>\n      ' + nav.replace("<ol><li><a class=\"step-a\"", "<ol><li><a class=\"step-a\" data-first").replace('<span class="step-t">', '<span class="step-t"><span class="step-go">Start: </span>') +
    tools + '      <p class="step-count num" id="step-count" aria-live="polite"></p>\n    </div>\n');

  // a note for one group reads under the row on the first page, and the menu leads back to it from a chapter
  if (page.indexOf('    <aside class="cohort-note"') > -1) {
    const note = cut(page, '    <aside class="cohort-note"', "</aside>\n");
    page = note.page.replace('aria-live="polite"></p>\n    </div>\n', (row) => row + note.text);
  }

  // one board: the step you're on, drawn in each way the day has, and a link to the full flow. No tabs, so the panels are plain regions.
  const tabs = cut(page, '<div class="tabs" role="tablist"', "</div>");
  page = swap(page, tabs.text, '<div class="board-seg" id="board-seg" role="group" aria-label="How to show this step">\n' +
    '            <button type="button" data-view="trace" aria-pressed="true">Diagram</button>\n' +
    (o.lanes ? '            <button type="button" data-view="lanes" aria-pressed="false">Lanes</button>\n' : "") +
    '            <a href="#board" id="to-flow">Full flow' + OUT + "</a>\n          </div>");
  page = cut(page, '        <p class="follow" id="follow">', "</p>\n").page;
  page = swap(page, '      <div class="wb-head">', '      <p class="board-at" id="board-at"></p>\n      <div class="wb-head">');
  page = swap(page, 'role="tabpanel" id="panel-window" aria-labelledby="tab-window"', 'id="panel-window" aria-label="This step, drawn"');
  page = swap(page, 'role="tabpanel" id="panel-board" aria-labelledby="tab-board"', 'id="panel-board" aria-label="The full flow"');
  page = swap(page, 'role="tabpanel" id="panel-notes" aria-labelledby="tab-notes"', 'id="panel-notes" aria-label="What’s left today"');
  page = swap(page, 'id="wb" aria-label="Workbench"', 'id="wb" aria-label="Board"');
  page = swap(page, '<span class="peek-tab" id="peek-tab">Visualizer</span>', '<span class="peek-tab" id="peek-tab">Diagram</span>');

  page = o.lanes ? swap(page, "<dd>Visualizer, Flow, Progress</dd>", "<dd>Diagram, Lanes, Full flow</dd>")
    : swap(page, "<kbd>1</kbd> to <kbd>3</kbd></dt><dd>Visualizer, Flow, Progress</dd>", "<kbd>1</kbd> <kbd>3</kbd></dt><dd>Diagram, Full flow</dd>");
  page = cut(page, "    <dt><kbd>f</kbd></dt>", "</dd>\n").page;
  return page;
}

module.exports = { apply };
