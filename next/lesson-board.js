/* The board layout of a lesson (tools/board-layout.cjs, lesson-board.css). lesson.js still owns the steps, the checks, the
   saved work and the requests; it calls in here for what this layout draws in its own way. Nothing here stores or sends
   anything: the Diagram / Lanes choice goes through the visualizer's own radios, which keep it as before. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var api = null;                 // what lesson.js hands over in mount()
  var chapter = null;             // the last chapter read, for the way back from the full flow
  var from = null;                // the chapter the full flow was opened from

  /* ---------- the chapter row ---------- */
  var more = $("#row-more");
  function closeMore(focus) { if (more.open) { more.open = false; if (focus) $("summary", more).focus(); } }
  function wireMore() {
    document.addEventListener("click", function (e) { if (!more.contains(e.target) || e.target.closest("a, .row-pop button")) closeMore(false); });
    more.addEventListener("keydown", function (e) { if (e.key === "Escape" && more.open) { e.stopPropagation(); closeMore(true); } });
  }
  // The chapter after the one you are on shows its name too; on the first page the first one does.
  function name(atStart) {
    var items = all("#stepper .step-a"), at = -1;
    items.forEach(function (a, i) { if (a.getAttribute("aria-current") === "step") at = i; });
    items.forEach(function (a, i) { a.parentNode.toggleAttribute("data-named", i === (atStart ? 0 : at + 1)); });
  }
  // The part being read, as the row names it, for the board and the small screen's bar: the row scrolls away with the page.
  var place = "";
  function nameOf(step) {
    if (step.id === "start") return "";
    var tile = $('#stepper .step-a[href="#' + step.id + '"]') || (!step.classList.contains("core") && $('#stepper .step-a[aria-current="step"]'));   // a practice has none of its own
    return tile ? +tile.getAttribute("data-step") + 1 + ". " + $(".step-t", tile).lastChild.textContent : api.titleOf(step);
  }
  // The small screen's bar gives a chapter's name two lines; one that needs a third gets a taller bar.
  // The open sheet's bar is wider, so only the closed one says; closing it resizes the name and measures again.
  function fitBar() {
    var wb = $("#wb"), cap = $("#peek-cap");
    if (!wb.hasAttribute("data-open")) wb.toggleAttribute("data-tall", Math.round(cap.offsetHeight / parseFloat(getComputedStyle(cap).lineHeight)) > 2);
  }
  function wireBar() { if (window.ResizeObserver) new ResizeObserver(fitBar).observe($("#peek-cap")); }
  function follow(step) {
    var atStart = step.id === "start", zone = step.getAttribute("data-zone");
    name(atStart);
    place = nameOf(step);
    $("#panel-window").setAttribute("aria-label", place ? "This step, drawn: " + place : "This step, drawn");
    if (zone === "window" && !atStart) chapter = step;
    if (zone !== "board") from = null;
    var back = $("#flow-back");
    if (from && !back) {
      back = document.createElement("a");
      back.id = "flow-back";
      back.className = "btn btn-quiet flow-back";
      back.setAttribute("data-go", "back");
      $("#board .step-h").before(back);
    }
    if (back) back.hidden = !from;
    if (from) { back.href = "#" + from.id; back.innerHTML = api.icon + "<span>Back to: " + api.esc(api.titleOf(from)) + "</span>"; }
    sync();
  }

  /* ---------- the board ---------- */
  var LANES = !!$('#board-seg [data-view="lanes"]');      // does this day's diagram have the second view?
  function radio(v) { return $('.sd-host .vo-view input[value="' + v + '"]'); }
  function view() { var r = radio("lanes"); return r && r.checked ? "lanes" : "trace"; }
  function sync() { all("#board-seg [data-view]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-view") === view())); }); }
  function setView(v) { var r = radio(v); if (r && !r.checked) r.click(); sync(); }
  function toFlow() { from = api.zone() === "window" ? chapter : from; }
  function key(n) {
    if (n === 3) { toFlow(); if (location.hash !== "#board") location.hash = "board"; return; }
    if (n === 2 && !LANES) return;
    var v = n === 2 ? "lanes" : "trace";
    setView(v);
    if ($("#turn-board .sd-host")) { $("#turn-board").scrollIntoView({ block: "nearest" }); radio(v).focus({ preventScroll: true }); }
    else if (api.zone() === "window" && !api.atStart()) { if (api.isSheet()) api.openSheet(true); else $('#board-seg [data-view="' + v + '"]').focus({ preventScroll: true }); }
    else if (chapter) location.hash = chapter.id;
    else api.say("The board opens with the first chapter.");
  }
  function wireBoard() {
    $("#board-seg").addEventListener("click", function (e) {
      var b = e.target.closest("[data-view]");
      if (b) setView(b.getAttribute("data-view")); else if (e.target.closest("#to-flow")) toFlow();
    });
    document.addEventListener("vo:view", function () { sync(); api.viewChanged(); });
    sync();
  }

  // Near a chapter's end the page pushes the board up under the top bar. Day 1's words stand first on it, so they would go
  // before the picture they are about: they stop at the bar instead, over the picture, for as long as it is there.
  function wireWords() {
    var fig = $("#panel-window .cw"), said = fig && $("figcaption", fig), board = $("#wb"), down = 0;
    if (!said) return;
    var hold = function () {
      var at = getComputedStyle(board), box = said.getBoundingClientRect(), top = box.top - down;
      var stays = at.position === "sticky" && !$("#panel-window").scrollTop;
      down = stays ? Math.max(0, Math.min(parseFloat(at.top) - 8 - top, fig.getBoundingClientRect().bottom - top - box.height)) : 0;
      said.style.transform = down ? "translateY(" + down + "px)" : "";
    };
    window.addEventListener("scroll", hold, { passive: true });
    window.addEventListener("resize", hold);
  }

  /* ---------- the full flow ---------- */
  function wireFlow() {
    var wrap = $("#plays-wrap"), pick = document.createElement("div"), fold = document.createElement("button");
    pick.className = "flow-pick"; pick.id = "flow-pick";
    pick.setAttribute("role", "group"); pick.setAttribute("aria-label", "Pick a run");
    pick.addEventListener("click", function (e) { var b = e.target.closest("[data-run]"); if (b) api.useVariant(b.getAttribute("data-run")); });
    wrap.before(pick);
    fold.type = "button"; fold.className = "flow-all"; fold.textContent = "All steps";
    fold.setAttribute("aria-expanded", "false"); fold.setAttribute("aria-controls", "plays-wrap");
    fold.addEventListener("click", function () {
      var on = wrap.toggleAttribute("data-all");
      fold.setAttribute("aria-expanded", String(on));
      fold.textContent = on ? "Hide steps" : "All steps";
    });
    wrap.after(fold);
  }
  // "Advanced, optional: a retry" is a button named Advanced, with "Optional. A retry" under it. Runs without a level are
  // folded under the cards; the list opens by itself only for the run that is on, and stays as the reader left it after that.
  // The run that is on has its line above its steps (.plays-blurb), so not in the list too.
  function runs(scenarios, now) {
    var pick = $("#flow-pick"), had = pick.contains(document.activeElement), old = $(".flow-more", pick);
    var up = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
    var button = function (s, name, line) {
      return '<button type="button" data-run="' + api.esc(s.id) + '" aria-pressed="' + (s.id === now) + '"><b>' + api.esc(name) + "</b>" + (line ? "<small>" + api.esc(line) + "</small>" : "") + "</button>";
    };
    var level = function (s) { return /^([^:,]+)(?:, ([^:]+))?: (.+)$/.exec(s.name); };
    var rest = scenarios.filter(function (s) { return !level(s); });
    if (rest.length === scenarios.length) rest = [];
    var open = rest.some(function (s) { return s.id === now; }) || !!(old && old.open && rest[0] && $('[data-run="' + rest[0].id + '"]', old));
    pick.innerHTML = scenarios.filter(function (s) { return rest.indexOf(s) < 0; }).map(function (s) {
      var m = level(s) || [s.name, s.name];
      return button(s, m[1], m[3] && (m[2] ? up(m[2]) + ". " : "") + up(m[3]));
    }).join("") + (rest.length ? '<details class="flow-more"' + (open ? " open" : "") + "><summary>More runs</summary>" +
      rest.map(function (s) { return button(s, s.name, s.id === now ? "" : s.blurb); }).join("") + "</details>" : "");
    if (had) $('[aria-pressed="true"]', pick).focus({ preventScroll: true });
  }
  // A block on the picture carries the number of its first step in the list.
  // The 3D scene draws its labels after the list is ready, so they are numbered as they arrive.
  var numbered = null, chips = null;
  function number(list) {
    numbered = list;
    requestAnimationFrame(tag);
    if (chips || !("MutationObserver" in window)) return;
    chips = new MutationObserver(function (changes) {
      if (changes.some(function (m) { return [].some.call(m.addedNodes, function (n) { return n.classList && n.classList.contains("f3-chip"); }); })) tag();
    });
    chips.observe(document.getElementById("board-host"), { childList: true, subtree: true });
  }
  function tag() {
    all("#board-host .f3-chip").forEach(function (c) {
      var id = c.getAttribute("data-id"), k = -1;
      numbered.some(function (it, i) { if (it.t !== "end" && it.node === id) k = i; return k > -1; });
      if (k > -1) c.setAttribute("data-num", String(k + 1)); else c.removeAttribute("data-num");
    });
  }

  /* ---------- the last page: what's left today ---------- */
  function left(o) {
    var esc = api.esc, row = function (r) {
      return '<li><a href="' + r.href + '">' + r.icon + "<span><b>" + r.name + "</b>" + r.text + (r.word ? "<small>" + r.word + "</small>" : "") + "</span></a></li>";
    };
    var item = function (c) { return row({ href: "#q" + c.i, icon: api.stateIcon(c.state), name: "Check " + (c.i + 1), text: esc(c.stem), word: (c.chapter ? esc(c.chapter) + ". " : "") + c.word }); };
    var open = o.checks.filter(function (c) { return !c.done; }), done = o.checks.filter(function (c) { return c.done; });
    var kept = $("#panel-notes .left-done"), wasOpen = kept && kept.open;
    return '<ul class="left-list">' + open.map(item).join("") +
      (o.deliverable ? row({ href: $("#project") ? "#project" : "#deliverable", icon: api.icon, name: "Today’s deliverable", text: "Commit it to your project repo. This page can’t tell when you have." }) : "") + "</ul>" +
      (done.length ? '<details class="left-done"' + (wasOpen ? " open" : "") + "><summary>Checks you answered, " + done.length + '</summary><ul class="left-list">' + done.map(item).join("") + "</ul></details>" : "") +
      '<p class="left-sum">Done: <span class="num">' + o.read + " of " + o.chapters + "</span> chapters reached, <span class=\"num\">" + done.length + " of " + o.checks.length + "</span> checks answered. Checks aren’t graded.</p>";
  }

  /* ---------- paper has nothing to press: what is folded opens for it, and folds again after ---------- */
  function wirePrint() {
    var opened = [];
    window.addEventListener("beforeprint", function () {
      opened = all("#row-more, .flow-how, .finish-notes").filter(function (d) { return !d.open; });
      opened.forEach(function (d) { d.open = true; });
    });
    window.addEventListener("afterprint", function () { opened.forEach(function (d) { d.open = false; }); opened = []; });
  }

  /* ---------- code: a wrapped line starts under its own first letter ---------- */
  function hang() { all(".ed-ln:not([data-in])").forEach(function (l) { l.setAttribute("data-in", ""); l.style.setProperty("--in", l.textContent.match(/^ */)[0].length + 2 + "ch"); }); }
  function wireCode() { hang(); if (window.MutationObserver) new MutationObserver(hang).observe($("#steps"), { childList: true, subtree: true }); }

  var TOUR = [
    { target: "#stepper", title: "Today’s chapters", text: "The Core 30 path, in order. A tick means you have reached it. Optional <b>Go deeper</b> reading opens in place, under its chapter." },
    { target: function () { return api.isSheet() ? $("#wb-peek") : $("#board-seg"); }, title: "The board beside the text", text: "It shows the step you are reading. " + (LANES ? "<b>Diagram</b> and <b>Lanes</b> draw the same step two ways" : "<b>Diagram</b> draws it") + ", and <b>Full flow</b> plays the whole day." },
    { target: "#row-more", title: "More for this lesson", text: "Read as one page, see what’s left today, this week’s client ask, the keyboard shortcuts, and this tour again." },
    { target: ".ask-fab", title: "Ask", text: "Questions about this page go here. Ask knows which chapter you are on." }
  ];

  window.FDE_LESSON_BOARD = {
    NAMES: { window: "Diagram", board: "Full flow", notes: "What’s left today" },
    TOUR: TOUR,
    mount: function (a) { api = a; wireMore(); wireBar(); wireBoard(); wireWords(); wireFlow(); wirePrint(); wireCode(); },
    // A small screen has the flow, and the first page's video, in the page itself; its bar then opens what's left today.
    tab: function (step, sheet) { var z = step.getAttribute("data-zone"); return sheet && (step.id === "start" || z === "board") ? "notes" : z; },
    follow: follow, placeName: function () { return place; }, key: key, view: view, runs: runs, number: number, left: left
  };
})();
