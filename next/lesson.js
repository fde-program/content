/* Lesson, direction D, pass 3: B's chapters, read one step at a time (default) or as one long page,
   with C's workbench (Visualizer, Flow, Progress; ids window, board, notes) following the reading.
   The lesson text is already in the HTML (tools/build-lesson.cjs writes it), so this script only adds behaviour:
   step mode, the scroll-synced workbench, the figure, checks that grade on click, drag-and-drop matching,
   notes, progress, the bottom sheet, and the board with its play-by-play paired to the text.

   How the workbench follows the reading
   - Every step carries data-zone: window (chapters, predict, start), board, notes (finish).
   - Step mode: showing a step follows it at once. One-page mode: an IntersectionObserver watches the steps
     against a reading line a third of the way down the viewport; a new step must hold that line for 150 ms.
   - Following sets the figure (data-fig) and, unless the reader pinned a tab, switches to the step's tab.
     Automatic switches cross-fade, announce politely, never move focus.
   - Go deeper blocks open in place under their chapter (details.deep-dive, written by the builder); opening one
     moves the figure to its point, closing it moves the figure back to the chapter's.
   - Clicking a tab (or pressing 1 to 3) pins it; "Follow reading" (or f) turns following back on.

   How the board pairs with the text (the board step)
   - From 1024px the board fills the Board tab; below that it moves into the board step, sticky above the text.
   - The board step lists the selected session's steps as text blocks (log, note, and the block's does/runs/fails).
   - Board Next/Previous (or the arrow keys) light the matching block; clicking a block, or scrolling one onto the
     reading line, moves the board to that step. Scroll-following acts only on the reader's own scrolling. */
(function () {
  "use strict";
  var F = window.FDE;
  var L = window.LESSON;
  var Q = window.QUIZ;
  var esc = F.esc;

  /* ---------- going back to a missed chapter (Charles, Dec 6) ----------
     Pure helpers over the lesson state the page already keeps (st.reached, st.check); nothing new is stored.
     A chapter (a stepper item) is finished once it was reached and none of its checks is left open. */
  var NAV = {
    state: function (order, reached, openIn) {
      return order.map(function (n) { var r = reached.indexOf(n) > -1, o = openIn(n); return { n: n, reached: r, open: o, finished: r && !o }; });
    },
    // Chapters before uptoN that are not finished: skipped, or opened with a check left open.
    missedBefore: function (st, uptoN) {
      var k = st.map(function (r) { return r.n; }).indexOf(uptoN);
      return st.slice(0, Math.max(0, k)).filter(function (r) { return !r.finished; });
    },
    // Where a skip should go when Next would land on a chapter that is already finished:
    // the first unfinished chapter after this one, or the last step. null when Next already goes there.
    skipTo: function (st, curN, nextN) {
      if (nextN == null || nextN === curN) return null;
      var ns = st.map(function (r) { return r.n; }), ni = ns.indexOf(nextN);
      if (ni < 0 || !st[ni].finished) return null;
      for (var i = ns.indexOf(curN) + 1; i < st.length; i++) if (!st[i].finished) return st[i].n === nextN ? null : st[i].n;
      var last = ns[ns.length - 1];
      return last === nextN ? null : last;
    },
    // A finished chapter keeps its check mark, also while you are on it again; a first arrival shows its number.
    dotShowsCheck: function (wasReached, done, n, coreN) { return !!done && (n !== coreN || !!wasReached); }
  };
  window.FDE_CHAPTER_NAV = NAV;
  if (!L) return;

  var DAY = L.id;                                   // "w01d1"
  // Day-specific wording and wiring come from window.LESSON, so one script runs every lesson in the new design.
  var T = L.text || {};
  var MCQ = T.mcq || { yes: "Yes, it belongs", no: "Does not belong", also: "Also belongs", all: "The right ones are", say: "the right ones" };
  var MATCHW = T.match || { item: "answer", items: "answers", target: "situation" };
  var LINKS = L.links || {};
  var ATLAS = L.atlas || {};
  // A week on the board layout (tools/board-layout.cjs): lesson-board.js draws its row, board, flow list and last page.
  var DECK = L.layout === "board" ? window.FDE_LESSON_BOARD : null;
  var VIZ = L.viz || "window";                     // "window": the context-window figure; "diagram": viz/stepdiagram.js
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var sheetMq = window.matchMedia("(max-width: 1023px)");
  var live = document.getElementById("live");
  function say(msg) { live.textContent = ""; setTimeout(function () { live.textContent = msg; }, 30); }

  /* ---------- per-viewer lesson state ---------- */
  function ls() { var s = F.readStore(); return (s.lesson && s.lesson[DAY]) || {}; }
  function setLs(fn) { F.patchStore(function (s) { s.lesson = s.lesson || {}; s.lesson[DAY] = s.lesson[DAY] || {}; fn(s.lesson[DAY]); }); }
  if (F.dayState(DAY) === "not-started") F.setDayState(DAY, "in-progress");

  /* ---------- the steps, as written in the HTML ---------- */
  var lesson = document.getElementById("lesson");
  var stepsEl = document.getElementById("steps");
  var allSteps = Array.prototype.slice.call(stepsEl.querySelectorAll(".step"));
  // On the board layout the project sits inside the last page: it keeps its number and its address, and opens that page.
  var inner = DECK ? allSteps.filter(function (s) { return s.parentNode.closest(".step"); }) : [];
  var steps = allSteps.filter(function (s) { return inner.indexOf(s) === -1; });
  function stepOf(el) { var s = el && el.closest ? el.closest(".step") : null; return s && inner.indexOf(s) > -1 ? s.parentNode.closest(".step") : s; }
  var pathSteps = steps.filter(function (s) { return s.hasAttribute("data-path"); });
  var cores = allSteps.filter(function (s) { return s.classList.contains("core"); });
  var byId = {};
  allSteps.forEach(function (s) { byId[s.id] = s; s.querySelector(".step-h").setAttribute("tabindex", "-1"); });
  function titleOf(s) { return s.querySelector(".step-h").textContent; }
  function nextOf(s) { return pathSteps[pathSteps.indexOf(s) + 1] || null; }
  function prevOf(s) { return pathSteps[pathSteps.indexOf(s) - 1] || null; }
  // A practice step sits right after its chapter (next/tools/lesson-lib.cjs practiceStep): on the path, never in the stepper.
  function isTry(s) { return s.classList.contains("try"); }
  var PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>';

  // Previous / Next, written into each step. Go deeper blocks are already in the chapter, above this row.
  steps.forEach(function (s) {
    var prev = prevOf(s), next = nextOf(s), h = "";
    h += '<div class="nav-row">';
    // Short labels (Charles, Dec 9): the step's title is the button's accessible name and tooltip, not its text.
    if (prev) h += '<a class="btn btn-quiet" href="#' + prev.id + '" data-go="prev" aria-label="Previous: ' + esc(titleOf(prev)) + '" title="' + esc(titleOf(prev)) + '">' +
      F.icons.chev.replace("<svg", '<svg style="transform:scaleX(-1)"') + "<span>Previous</span></a>";
    if (next) {
      // the step after a chapter can be its practice: the button reads "Practice" and is drawn as an outline, not the filled Next
      var tryNext = isTry(next), word = tryNext ? "Practice" : "Next";
      h += '<a class="btn ' + (tryNext ? "btn-try" : "btn-primary") + '" href="#' + next.id + '" data-go="next" aria-keyshortcuts="ArrowRight" aria-label="' +
        word + ": " + esc(titleOf(next)) + '" title="' + esc(titleOf(next)) + '"><span>' + word + (DECK ? ": " + esc(titleOf(next)) : "") + "</span>" + (tryNext ? PLAY : F.icons.chev) + "</a>";
    }
    h += "</div>";
    var nav = document.createElement("nav");
    nav.className = "step-nav";
    nav.setAttribute("aria-label", "Step");
    nav.innerHTML = h;
    s.appendChild(nav);
  });

  // "?day=" arrives from hub links to days this draft does not have yet.
  var askedDay = F.parseDayId(new URLSearchParams(location.search).get("day"));
  if (askedDay && !(askedDay.w === L.week && askedDay.d === L.day)) {
    var wk = (window.WEEKS || [])[askedDay.w - 1];
    var dayT = wk ? wk.days[askedDay.d - 1].t : "";
    document.getElementById("draft-note").innerHTML = '<p class="draft-note">You opened Week ' + askedDay.w + ", " +
      F.WEEKDAYS_LONG[askedDay.d - 1] + (dayT ? ": " + esc(dayT) : "") + ". That day is not in the new design yet, so " + esc(L.where || "this lesson") + " follows.</p>";
  }

  /* ---------- required chapters show in full; Go deeper blocks open in place ---------- */
  // Opening a deep dive moves the figure to its point; closing it moves the figure back to the chapter's.
  stepsEl.addEventListener("toggle", function (e) {
    var dd = e.target;
    if (!dd.classList || !dd.classList.contains("deep-dive")) return;
    var sec = stepOf(dd);
    if (!sec || sec !== currentStep) return;
    var open = dd.open ? dd : sec.querySelector("details.deep-dive[open]");
    var src = open && open.hasAttribute("data-fig") ? open : sec;
    if (src.hasAttribute("data-fig")) setFigure(figOf(src), sec);
  }, true);

  /* ---------- the context-window figure (from direction C) ---------- */
  var SLICES = [
    { id: "sys", label: "System prompt", at: 1, y: 0, h: 34 },
    { id: "shots", label: "Few-shot examples", at: 2, y: 38, h: 34 },
    { id: "ctx", label: "Retrieved context", at: 3, y: 76, h: 78 },
    { id: "hist", label: "Conversation history", at: 4, y: 158, h: 44 },
    { id: "hist2", label: "History, newer turns", at: 4, y: 206, h: 44 },
    { id: "q", label: "User question", at: 5, y: 254, h: 26 },
    { id: "ans", label: "Room to answer", at: 6, y: 284, h: 68, cls: "answer" }
  ];
  var OVERFLOW = -38;                                // once history overflows, the stack shifts up one slice
  var NOTES = [
    { id: "evict", top: 14, show: function (s) { return s >= 4; }, cls: "warn", html: "<b>Evicted</b>Oldest tokens drop off the front." },
    { id: "ghost", top: 96, show: function (s) { return s >= 8; }, cls: "ghost", html: "<b>Needed fact</b>Never placed in the window." },
    { id: "hist", top: 196, show: function (s) { return s >= 4; }, html: "<b>History</b>Re-sent on every turn." },
    { id: "ans", top: 318, show: function (s) { return s === 6 || s >= 8; }, html: "<b>Room to answer</b>Whatever the input left." },
    { id: "samp", top: 318, show: function (s) { return s === 7; }, html: "<b>Sampling</b>Written one token at a time." }
  ];
  // Captions from the current lesson's window figure (weeks/w01/d1.html), tap hints removed.
  var CAPTIONS = [
    "One real request, assembled into <b>one finite window</b>. Everything the model can reason over for this turn has to fit here.",
    "The <b>system prompt</b> takes the first slice: the rules, paid on every single call.",
    "<b>Few-shot examples</b> teach format by example. Powerful, but every example is tokens, forever.",
    "<b>Retrieved context</b> (RAG, docs) usually dwarfs everything else. More text is budget spent, not intelligence.",
    "<b>History</b> grows every turn until it overflows, and the oldest tokens (your <b>system prompt</b>) are evicted first. That&rsquo;s why it &ldquo;forgot the rules.&rdquo;",
    "Only now does the user&rsquo;s actual <b>question</b> enter, often the smallest slice in the room.",
    "What&rsquo;s left is the <b>room to answer</b>. Overfill the input and there&rsquo;s no room to think. This is the <b>token budget</b>.",
    "Generation samples token by token; <b>temperature and top-p</b> set deterministic versus creative.",
    "Fact never in the window? The model <b>fills the gap</b> with plausible text. That&rsquo;s a hallucination."
  ];
  var PEEK = ["One finite window", "System prompt added", "Few-shot examples added", "Retrieved context added",
    "History overflows the window", "User question added", "Room left to answer", "Sampling the answer", "Needed fact is missing"];
  var winPanel = document.getElementById("panel-window");
  var sd = null;                                     // the step diagram, for days drawn with viz/stepdiagram.js
  var figSpec = L.fig && window.FDEViz && window.FDEViz.figure && window.FDEViz.figs && window.FDEViz.figs[L.fig];
  if (VIZ === "diagram") {
    winPanel.innerHTML = '<h2 class="sr-only">Diagram</h2><p class="cw-follow" id="cw-follow"></p><div class="sd-host"></div>' +
      '<p class="panel-sub cw-sub">Follows the chapter you are reading.' +
      (!figSpec && (L.diagrams || []).some(function (d) { return (d.nodes || []).some(function (n) { return n.detail; }); }) ? " Pick an underlined box for its detail." : "") + "</p>";
    // a day with its own figure (viz/figkit.js + viz/figs/<day>.js) draws that; the rest use the generic step diagram
    if (figSpec) sd = window.FDEViz.figure(winPanel.querySelector(".sd-host"), L.diagrams || [], figSpec, DECK ? { follow: true } : undefined);
    else if (window.FDEViz && window.FDEViz.stepDiagram) sd = window.FDEViz.stepDiagram(winPanel.querySelector(".sd-host"), L.diagrams || [], DECK ? { still: true } : undefined);
  } else winPanel.innerHTML =
    '<h2 class="sr-only">Context window</h2>' +
    '<figure class="cw">' +
      '<figcaption class="cw-top"><p class="cw-follow" id="cw-follow"></p><p class="cw-cap" id="cw-cap"></p></figcaption>' +
      '<div class="cw-stage" role="img" id="cw-stage" aria-label="">' +
        '<div class="cw-frame-col"><div class="cw-frame" aria-hidden="true"></div>' +
          '<div class="cw-slices">' + SLICES.map(function (s) {
            return '<div class="slice' + (s.cls ? " " + s.cls : "") + '" data-slice="' + s.id + '" style="--h:' + s.h + '">' + s.label + "</div>";
          }).join("") + "</div>" +
          '<span class="cw-frame-lbl">One finite window</span></div>' +
        '<div class="cw-notes">' + NOTES.map(function (n) {
          return '<p class="cw-note' + (n.cls ? " " + n.cls : "") + '" data-note="' + n.id + '" style="--at:' + n.top + '">' + n.html + "</p>";
        }).join("") + "</div>" +
      "</div>" +
      '<p class="panel-sub cw-sub">Follows the chapter you are reading. Slice sizes are illustrative.</p>' +
    "</figure>";

  var figState = -1, figSec = null;
  function figOf(s) { var f = s.getAttribute("data-fig"); return VIZ === "diagram" ? f : +f; }
  function setFigure(s, sec) {
    if (VIZ === "diagram") {
      if (s !== figState && s != null) { figState = s; var ps = String(s).split("."); if (sd) sd.set(+ps[0], +(ps[1] || 0)); }
      // two chapters can share a drawing: undo a part picked by hand, and bring the lit one back into view
      else if (sec && sec !== figSec && sd && sd.place) { var at = String(figState).split("."); sd.set(+at[0], +(at[1] || 0)); }
      if (sec) {
        figSec = sec;
        var t = sec.querySelector("h2");
        document.getElementById("cw-follow").innerHTML = 'Following <a href="#' + sec.id + '">' + esc(t ? t.textContent : "") + "</a>";
      }
      updatePeek();
      return;
    }
    var stage = document.getElementById("cw-stage");
    if (s !== figState) {
      figState = s;
      var off = s >= 4 ? OVERFLOW : 0;
      var inWindow = [];
      SLICES.forEach(function (sl) {
        var el = stage.querySelector('[data-slice="' + sl.id + '"]');
        var on = s >= sl.at;
        el.style.setProperty("--y", String(sl.y + off));
        el.toggleAttribute("data-on", on);
        el.toggleAttribute("data-new", on && (sl.at === s || (s === 7 && sl.id === "ans")));
        el.toggleAttribute("data-evicted", on && sl.id === "sys" && s >= 4);
        if (on) inWindow.push(sl.id === "sys" && s >= 4 ? "system prompt (evicted, pushed out of the window)" : sl.label.toLowerCase());
      });
      NOTES.forEach(function (n) { stage.querySelector('[data-note="' + n.id + '"]').toggleAttribute("data-on", n.show(s)); });
      stage.setAttribute("aria-label", "Context window. " + (inWindow.length ? "Holds: " + inWindow.join(", ") + "." : "Empty, waiting for the first slice.") +
        (s >= 8 ? " The fact the model needed is outside the window." : ""));
      document.getElementById("cw-cap").innerHTML = CAPTIONS[s] || "";
      if (w3) w3.set(s);
    }
    if (sec) {
      if (DECK && sec !== figSec) winPanel.scrollTop = 0;
      figSec = sec;
      var title = sec.querySelector("h2");
      document.getElementById("cw-follow").innerHTML = 'Following <a href="#' + sec.id + '">' + esc(title ? title.textContent : "") + "</a>";
    }
    updatePeek();
  }

  /* ---------- checks: spread through the chapters, graded the moment you pick, never scored ---------- */
  var qs = (Q && Q.questions) || [];
  function qBox(i) { return document.getElementById("q" + i); }
  function optionsOf(q) { return q.type === "tf" ? ["True", "False"] : q.options; }
  function record(i, rec) {
    setLs(function (st) { st.check = st.check || {}; if (rec) st.check[i] = rec; else delete st.check[i]; });
    renderNotes(); renderFinish(); updatePeek();
    notePart();
  }
  function setFb(box, cls, html) { var fb = box.querySelector(".fb"); fb.className = "fb" + (cls ? " " + cls : ""); fb.innerHTML = html; }
  function markOpt(o, mark, why) {
    if (mark) o.setAttribute("data-mark", mark); else o.removeAttribute("data-mark");
    o.querySelector(".why").textContent = why || "";
  }

  function gradeChoice(i, quiet) {
    var q = qs[i], box = qBox(i);
    var picked = Array.prototype.filter.call(box.querySelectorAll("input"), function (x) { return x.checked; }).map(function (x) { return +x.value; });
    var opts = optionsOf(q);
    box.querySelectorAll(".opt").forEach(function (o) { markOpt(o, null); });
    if (!picked.length) { setFb(box, "", ""); if (!quiet) record(i, null); return; }
    var rec;
    if (q.type !== "mcq") {
      var correct = q.type === "tf" ? (q.answer ? 0 : 1) : q.answer, sel = picked[0], right = sel === correct;
      box.querySelectorAll(".opt").forEach(function (o) {
        var j = +o.getAttribute("data-j");
        if (j === correct) markOpt(o, "right", right ? "Correct" : "Correct answer");
        else if (j === sel) markOpt(o, "wrong", "Your pick");
      });
      setFb(box, right ? "ok" : "no", right ? "<b>Correct.</b>" + esc(q.explain)
        : "<b>Not quite. The correct answer is &ldquo;" + esc(opts[correct]) + "&rdquo;, because:</b>" + esc(q.explain));
      rec = { sel: sel, right: right, done: true };
      if (!quiet) say(right ? "Correct." : "Not quite. The correct answer is " + opts[correct] + ".");
    } else {
      var wrong = picked.filter(function (j) { return q.answer.indexOf(j) === -1; });
      var found = picked.filter(function (j) { return q.answer.indexOf(j) > -1; });
      box.querySelectorAll(".opt").forEach(function (o) {
        var j = +o.getAttribute("data-j"), should = q.answer.indexOf(j) > -1, did = picked.indexOf(j) > -1;
        if (did) markOpt(o, should ? "right" : "wrong", should ? MCQ.yes : MCQ.no);
        else if (should && wrong.length) markOpt(o, "right", MCQ.also);
      });
      if (wrong.length) {
        setFb(box, "no", "<b>Not quite. " + esc(MCQ.all) + ": " + q.answer.map(function (j) { return "&ldquo;" + esc(opts[j]) + "&rdquo;"; }).join(", ") + ". Because:</b>" + esc(q.explain));
        rec = { sel: picked, right: false, done: true };
        if (!quiet) say("Not quite. The marked options are " + MCQ.say + ".");
      } else if (found.length === q.answer.length) {
        setFb(box, "ok", "<b>Correct, all " + q.answer.length + ".</b>" + esc(q.explain));
        rec = { sel: picked, right: true, done: true };
        if (!quiet) say("Correct, all of them.");
      } else {
        setFb(box, "", "<b>Right so far: " + found.length + " of " + q.answer.length + ".</b>There is more than one. Keep picking.");
        rec = { sel: picked, right: null, done: false };
        if (!quiet) say("Right so far, " + found.length + " of " + q.answer.length + ".");
      }
    }
    if (!quiet) record(i, rec);
  }
  stepsEl.addEventListener("change", function (e) {
    var x = e.target;
    if (!x.matches || !x.matches('.q input[type="radio"], .q input[type="checkbox"]')) return;
    gradeChoice(+x.closest(".q").getAttribute("data-q"), false);
  });

  // The open question: the model answer is a native disclosure; opening it counts as answered.
  qs.forEach(function (q, i) {
    if (q.type !== "open" || !qBox(i)) return;
    var box = qBox(i), ta = box.querySelector("textarea"), det = box.querySelector(".model-a");
    ta.addEventListener("input", function () { var v = ta.value; setLs(function (st) { st.check = st.check || {}; var r = st.check[i] || { right: null, done: false }; r.sel = v; st.check[i] = r; }); });
    det.addEventListener("toggle", function () {
      if (!det.open) return;
      var v = ta.value;
      record(i, { sel: v, right: null, done: true });
    });
  });

  /* ---------- matching: drag and drop, or pick then place (keyboard, screen reader, tap) ---------- */
  var MATCH = {};                                    // question index -> { assign: [slot -> mechanism index], picked }
  function matchOf(i) { return MATCH[i] || (MATCH[i] = { assign: qs[i].pairs.map(function () { return null; }), picked: null }); }
  function renderMatch(i, quiet) {
    var q = qs[i], box = qBox(i), m = matchOf(i), rights = q.pairs.map(function (p) { return p.r; });
    var placed = m.assign.filter(function (r) { return r != null; }).length, hits = 0;
    box.querySelectorAll(".dd-slot").forEach(function (slot) {
      var j = +slot.getAttribute("data-j"), r = m.assign[j], drop = slot.querySelector(".dd-drop"), why = slot.querySelector(".dd-why");
      drop.toggleAttribute("data-filled", r != null);
      drop.innerHTML = r != null ? '<span class="dd-val">' + esc(rights[r]) + "</span>" : '<span class="dd-empty">Drop ' + (/^[aeiou]/.test(MATCHW.item) ? "an " : "a ") + MATCHW.item + ' here</span>';
      drop.setAttribute("aria-label", q.pairs[j].l + ". " + (r != null ? "Holds: " + rights[r] + "." : "Empty.") +
        (m.picked ? " Press to place " + rights[m.picked.r] + " here." : r != null ? " Press to pick it up." : ""));
      slot.toggleAttribute("data-ready", !!m.picked);
      if (r == null) { slot.removeAttribute("data-mark"); why.textContent = ""; return; }
      var ok = r === j; if (ok) hits++;
      slot.setAttribute("data-mark", ok ? "right" : "wrong");
      why.textContent = ok ? "Correct" : "Correct answer: " + rights[j];
    });
    box.querySelectorAll(".dd-chip").forEach(function (c) {
      var r = +c.getAttribute("data-r");
      c.parentNode.hidden = m.assign.indexOf(r) > -1;
      c.setAttribute("aria-pressed", String(!!m.picked && m.picked.r === r && m.picked.from === -1));
    });
    var pool = box.querySelector("[data-pool]");
    pool.toggleAttribute("data-empty", placed === rights.length);
    if (placed === rights.length) {
      var all = hits === rights.length;
      setFb(box, all ? "ok" : "no", "<b>" + (all ? "All " + hits + " matched." : hits + " of " + rights.length + " matched. Each wrong one shows its correct " + MATCHW.item + ".") + "</b>" + esc(q.explain));
    } else setFb(box, "", placed ? "<b>" + placed + " of " + rights.length + " placed.</b>Each match is checked as you drop it." : "");
    if (!quiet) record(i, { sel: m.assign.slice(), right: placed === rights.length ? hits === rights.length : null, done: placed === rights.length });
  }
  function place(i, r, j) {
    var m = matchOf(i), from = m.assign.indexOf(r), had = m.assign[j];
    if (from === j) { m.picked = null; renderMatch(i, true); return; }
    if (from > -1) m.assign[from] = null;
    m.assign[j] = r;
    if (had != null && had !== r && from > -1) m.assign[from] = had;  // moved from another slot: swap
    m.picked = null;
    renderMatch(i, false);
    var q = qs[i], ok = r === j;
    say("Placed " + q.pairs[r].r + " on " + q.pairs[j].l + ". " + (ok ? "Correct." : "Not quite. It is " + q.pairs[j].r + "."));
  }
  function unplace(i, r) {
    var m = matchOf(i), from = m.assign.indexOf(r);
    if (from > -1) m.assign[from] = null;
    m.picked = null;
    renderMatch(i, false);
    say(qs[i].pairs[r].r + " is back with the " + MATCHW.items + ".");
  }
  function pick(i, r, from) {
    var m = matchOf(i);
    if (m.picked && m.picked.r === r && m.picked.from === from) { m.picked = null; renderMatch(i, true); say("Put down."); return; }
    m.picked = { r: r, from: from };
    renderMatch(i, true);
    say("Picked " + qs[i].pairs[r].r + ". Now press the " + MATCHW.target + " it goes with" + (from > -1 ? ", or Escape to leave it where it was." : "."));
  }
  var dragNow = null, suppressDdClick = false;
  qs.forEach(function (q, i) {
    if (q.type !== "match" || !qBox(i)) return;
    var box = qBox(i);
    box.addEventListener("click", function (e) {
      if (suppressDdClick) { suppressDdClick = false; return; }
      var chip = e.target.closest(".dd-chip"), drop = e.target.closest(".dd-drop"), m = matchOf(i);
      if (chip) pick(i, +chip.getAttribute("data-r"), -1);
      else if (drop) {
        var j = +drop.getAttribute("data-j");
        if (m.picked) place(i, m.picked.r, j);
        else if (m.assign[j] != null) pick(i, m.assign[j], j);
        else say("Pick " + (/^[aeiou]/.test(MATCHW.item) ? "an " : "a ") + MATCHW.item + " first, then press this " + MATCHW.target + ".");
      } else if (e.target.closest("[data-pool]") && m.picked && m.picked.from > -1) unplace(i, m.picked.r);
    });
    box.addEventListener("keydown", function (e) {
      var m = matchOf(i);
      if (e.key === "Escape" && m.picked) { e.preventDefault(); e.stopPropagation(); m.picked = null; renderMatch(i, true); say("Put down."); return; }
      var inPool = e.target.closest(".dd-chip"), inSlots = e.target.closest(".dd-drop");
      var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d || (!inPool && !inSlots)) return;
      e.preventDefault(); e.stopPropagation();
      var list = Array.prototype.filter.call(box.querySelectorAll(inPool ? ".dd-chip" : ".dd-drop"), function (b) { return !b.parentNode.hidden; });
      var k = list.indexOf(e.target);
      if (list.length) list[(k + d + list.length) % list.length].focus();
    });
    // Pointer drag, for mouse, pen and touch. A press that does not move stays a click.
    box.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      var src = e.target.closest(".dd-chip, .dd-drop[data-filled]");
      if (!src) return;
      var m = matchOf(i), r = src.classList.contains("dd-chip") ? +src.getAttribute("data-r") : m.assign[+src.getAttribute("data-j")];
      dragNow = { i: i, r: r, from: src.classList.contains("dd-drop") ? +src.getAttribute("data-j") : -1, src: src, x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null, over: null };
    });
  });
  function ddTarget(x, y, i) {
    var el = document.elementFromPoint(x, y);
    if (!el || !qBox(i).contains(el)) return null;
    return el.closest(".dd-slot") || el.closest("[data-pool]");
  }
  document.addEventListener("pointermove", function (e) {
    var d = dragNow;
    if (!d || e.pointerId !== d.id) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      d.ghost = document.createElement("div");
      d.ghost.className = "dd-ghost";
      d.ghost.setAttribute("aria-hidden", "true");
      d.ghost.textContent = qs[d.i].pairs[d.r].r;
      document.body.appendChild(d.ghost);
      d.src.setAttribute("data-dragging", "");
      matchOf(d.i).picked = null;
      try { d.src.setPointerCapture(d.id); } catch (err) { /* fine */ }
    }
    e.preventDefault();
    d.ghost.style.transform = "translate(" + Math.round(e.clientX - d.ghost.offsetWidth / 2) + "px," + Math.round(e.clientY - d.ghost.offsetHeight / 2) + "px)";
    var t = ddTarget(e.clientX, e.clientY, d.i);
    if (t !== d.over) { if (d.over) d.over.removeAttribute("data-over"); d.over = t; if (t) t.setAttribute("data-over", ""); }
  }, { passive: false });
  function endDd(e, cancel) {
    var d = dragNow;
    if (!d || e.pointerId !== d.id) return;
    dragNow = null;
    if (!d.ghost) return;                            // no movement: the click handler picks it
    suppressDdClick = true;
    setTimeout(function () { suppressDdClick = false; }, 0);
    d.ghost.remove(); d.src.removeAttribute("data-dragging");
    if (d.over) d.over.removeAttribute("data-over");
    if (cancel || !d.over) { renderMatch(d.i, true); return; }
    if (d.over.classList.contains("dd-slot")) place(d.i, d.r, +d.over.getAttribute("data-j"));
    else if (d.from > -1) unplace(d.i, d.r);
    else renderMatch(d.i, true);
  }
  document.addEventListener("pointerup", function (e) { endDd(e, false); });
  document.addEventListener("pointercancel", function (e) { endDd(e, true); });

  function restoreChecks() {
    var saved = ls().check || {};
    qs.forEach(function (q, i) {
      var box = qBox(i), rec = saved[i];
      if (!box) return;
      if (q.type === "match") {
        if (rec && Array.isArray(rec.sel)) matchOf(i).assign = rec.sel.map(function (r) { return r == null ? null : +r; });
        renderMatch(i, true);
        return;
      }
      if (!rec) return;
      if (q.type === "open") { box.querySelector("textarea").value = rec.sel || ""; if (rec.done) box.querySelector(".model-a").open = true; return; }
      box.querySelectorAll("input").forEach(function (x) {
        x.checked = q.type === "mcq" ? (rec.sel || []).indexOf(+x.value) > -1 : +x.value === rec.sel;
      });
      gradeChoice(i, true);
    });
  }
  // A check for one cloud (q.cloud) counts only on that cloud's path; the cloud switch (viz/cloudpath.js) sets the path.
  function cloudPath() { try { var v = new URLSearchParams(location.search).get("cloud") || localStorage.getItem("fde_cloud_path"); return v === "gcp" || v === "both" ? v : "aws"; } catch (e) { return "aws"; } }
  function qActive(q) { var p = cloudPath(); return !q.cloud || p === "both" || q.cloud === p; }
  /* ---------- how far into the day (owner, Dec 9) ----------
     next/day-part-core.js counts Core chapters reached and check slots answered; the percent is kept in this
     day's lesson state (st.pct, read by the hub and Your progress) and, when signed in, sent to the backend:
     POST /me/day-part { day, chapters: { total, reached }, checks: { total, done } } (fde-backend PR 65).
     Positions only: no answers, notes or typed text are sent. Practice logins aren't kept by the backend. */
  var DP = window.FDE_DAY_PART || null;
  var partTimer = 0, partSent = "";
  function dayPart() {
    var st = ls();
    return {
      day: DAY,
      chapters: { total: cores.length, reached: (st.reached || []).filter(function (k) { return k >= 0 && k < cores.length; }).sort(function (a, b) { return a - b; }) },
      checks: { total: DP.slots(qs).n, done: DP.doneSlots(qs, st.check) }
    };
  }
  function notePart() {
    if (!DP || !cores.length) return;
    var p = dayPart(), pc = DP.pct(p.chapters.total, p.chapters.reached, p.checks.total, p.checks.done);
    if (ls().pct !== pc) setLs(function (st) { st.pct = pc; });
    finishAt80(pc);
    clearTimeout(partTimer);
    partTimer = setTimeout(function () { sendPart(false); }, 1500);
  }
  function runUrl() { return String(window.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function sendPart(leaving) {
    clearTimeout(partTimer); partTimer = 0;
    if (!DP || !cores.length || !runUrl() || typeof fetch !== "function" || qcLogin() || window.FDE_LEAVING) return;   // FDE_LEAVING: open-weeks.js is moving to this batch's own page
    if (window.FDE_BATCH_WAIT) { if (!leaving) window.FDE_BATCH_WAIT.then(function () { sendPart(false); }); return; }   // open-weeks.js is still asking which batch this is
    var body = JSON.stringify(dayPart());
    if (body === partSent) return;
    var tok = "";
    try { tok = localStorage.getItem("fde_session") || ""; } catch (e) { tok = ""; }
    if (!tok) return;                                  // signed out: the percent stays on this device only
    partSent = body;
    fetch(runUrl() + "/me/day-part", { method: "POST", keepalive: !!leaving, headers: { "content-type": "application/json", authorization: "Bearer " + tok }, body: body })
      .then(function (r) { if (!r.ok && r.status !== 400) partSent = ""; }, function () { partSent = ""; });
  }
  window.addEventListener("pagehide", function () { if (partTimer) sendPart(true); });
  /* One-time copy of earlier days to the server (owner, Dec 9: keep the browser copy; a learner on a new browser
     shouldn't lose what they read). Days read in this browser before the server kept day parts are sent once, the
     same body as above, built by day-part-core.js copyBodies from next/day-parts.js (loaded only when a day is left
     to copy). A day is marked copied in this browser only when the server answers that it kept it ("kept": true),
     so a practice login, a failure or a sign-out leaves it to try on the next lesson open. The server adds
     positions to what it keeps and never lowers a day, so a repeat send changes nothing. */
  var copyBusy = false;
  // A QC auditor's login is view-only and never counted as a learner, so its reading isn't sent.
  function qcLogin() { try { var i = JSON.parse(localStorage.getItem("fde_identity") || "null"); return !!(i && i.role === "qc"); } catch (e) { return false; } }
  function copyEarlierDays() {
    if (copyBusy || !DP || !DP.partsFor || !runUrl() || typeof fetch !== "function" || qcLogin() || window.FDE_LEAVING) return;
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", copyEarlierDays); return; }   // open-weeks.js, further down the page, says which version each week is
    var tok = "";
    try { tok = localStorage.getItem("fde_session") || ""; } catch (e) { tok = ""; }
    if (!tok || !DP.copyPending(F.readStore(), DAY)) return;
    copyBusy = true;
    function go() {
      if (window.FDE_BATCH_WAIT) { window.FDE_BATCH_WAIT.then(go); return; }
      if (window.FDE_LEAVING) { copyBusy = false; return; }
      var list = DP.copyBodies(F.readStore(), DP.partsFor(window.FDE_DAY_PARTS, window.FDE_DAY_PARTS_BY_VERSION, window.FDE_versionOf), DAY);
      (function next(i) {
        if (i >= list.length) { copyBusy = false; return; }
        var b = list[i];
        fetch(runUrl() + "/me/day-part", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + tok }, body: JSON.stringify(b) })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            if (d && d.ok && d.kept === true && d.day === b.day) F.patchStore(function (s) { s.dayPartCopied = s.dayPartCopied || {}; s.dayPartCopied[b.day] = 1; });
            next(i + 1);
          }, function () { copyBusy = false; });   // offline or refused: stop, try again on the next lesson open
      })(0);
    }
    if (window.FDE_DAY_PARTS) { go(); return; }
    // A batch with its own version of some weeks (open-weeks.js) counts those days by that version's chapters and checks.
    var own = Object.keys(window.FDE_PAGE_VERSIONS || {}).some(function (v) { return Object.keys(window.FDE_PAGE_VERSIONS[v]).some(function (w) { return window.FDE_versionOf && window.FDE_versionOf(+w) === v; }); });
    var stop = function () { copyBusy = false; };
    function load(src, then) {
      var sc = document.createElement("script");
      sc.src = src;
      sc.onload = then;
      sc.onerror = stop;
      document.head.appendChild(sc);
    }
    load("day-parts.js", own ? function () { load("day-parts-v2.js", go); } : go);
  }

  function checkStats() {
    var c = ls().check || {}, done = 0, total = 0;
    qs.forEach(function (q, i) { if (!qActive(q)) return; total++; if (c[i] && c[i].done) done++; });
    return { done: done, total: total };
  }
  document.addEventListener("fde-cloud-path-change", function () { renderNotes(); renderFinish(); updatePeek(); });
  document.addEventListener("fde-learner-progress", function () { renderFinish(); });

  /* ---------- workbench: Progress panel (draft 3, Charles Dec 9) ----------
     The Notes panel became Progress: the chapter and check rings, the checks board, the deliverable as one click that
     opens in place, and one line on how far into the day you are. The goals list, the deliverable ticks, the Finish
     button, the end-of-day summary and Dictate went. A day counts as finished at 80% (day-part-core.js COUNTS):
     notePart marks it done the moment the percent gets there, through the same path the summary used. */
  var notesPanel = document.getElementById("panel-notes");
  notesPanel.innerHTML = '<div id="notes-top"></div><div id="notes-bottom"></div>' +
    '<section class="notes-finish" aria-label="How far into this day"><p class="still-open" id="still-open" hidden></p><div id="finish-row"></div></section>';
  var notesTop = document.getElementById("notes-top"), notesBottom = document.getElementById("notes-bottom");
  function checkWord(q, rec) {
    return { state: !rec || !rec.done ? (rec ? "in-progress" : "not-started") : rec.right === false ? "in-progress" : "done",
      word: !rec ? "Not tried" : !rec.done ? "Started" : rec.right === false ? "Answered, see the correct answer" : q.type === "open" ? "Compared with the model answer" : "Right" };
  }
  function atlasNote() { return ATLAS.notes ? '<p class="atlas-link"><a href="' + esc(ATLAS.notes.href) + '"><span class="atlas-k">In the Mindset Atlas</span>' + esc(ATLAS.notes.text) + "</a></p>" : ""; }
  function renderNotes() {
    var st = ls(), c = st.check || {};
    var cs = checkStats();
    var keep = notesPanel.scrollTop;
    if (DECK) {
      var chapters = cores.filter(function (s) { return inner.indexOf(s) === -1; });
      notesTop.innerHTML = "<h2>" + DECK.NAMES.notes + "</h2>";
      notesBottom.innerHTML = DECK.left({ read: chapters.filter(function (s) { return (st.reached || []).indexOf(coreIndexFor(s)) > -1; }).length, chapters: chapters.length, deliverable: L.deliverable.length, checks: qs.map(function (q, i) {
        var box = qBox(i), step = box ? box.closest(".step") : null, w = checkWord(q, c[i]);
        return { i: i, stem: q.stem, chapter: step ? titleOf(step) : "", state: w.state, word: w.word, done: !!(c[i] && c[i].done), on: qActive(q) };
      }).filter(function (x) { return x.on; }) }) + atlasNote();
      notesPanel.scrollTop = keep;
      return;
    }
    // the same count as the Finish list: Core 30 chapters, not the flow or the finish step
    var chN = cores.length, reachedN = (st.reached || []).filter(function (k) { return k < cores.length; }).length;
    notesTop.innerHTML = "<h2>Progress</h2>" +
      '<p class="panel-sub">How far you are into this day.</p>' +
      '<div class="rings rings-2">' + ring(reachedN, chN, "Chapters", "reached") + ring(cs.done, cs.total, "Checks", "answered") + "</div>";
    notesBottom.innerHTML =
      '<h3 class="panel-h3" id="checks-h">Checks <span class="hint num">' + cs.done + " of " + cs.total + " answered. Not graded.</span></h3>" +
      '<ol class="qboard" aria-labelledby="checks-h">' + qs.map(function (q, i) {
        var box = qBox(i), step = box ? box.closest(".step") : null, rec = c[i];
        var w = checkWord(q, rec), stt = w.state, word = w.word;
        return '<li data-state="' + stt + '"><a href="#q' + i + '"><span class="qb-top">' + F.stateIcon(stt) + '<span class="qb-n num">Check ' + (i + 1) + "</span></span><span class=\"qb-stem\">" + esc(q.stem) + "</span>" +
          "<small>" + (step ? esc(titleOf(step)) + ". " : "") + word + "</small></a></li>";
      }).join("") + "</ol>" +
      (L.deliverable.length ? '<details class="deliv-once"' + (delivOpen ? " open" : "") + '><summary>Today’s deliverable <span class="hint num">' + L.deliverable.length +
        (L.deliverable.length === 1 ? " line" : " lines") + ", commit to your project repo</span></summary>" +
        '<ul class="ticks-plain">' + L.deliverable.map(function (d) { return "<li>" + d + "</li>"; }).join("") + "</ul></details>" : "") +
      atlasNote();
    notesPanel.scrollTop = keep;
  }
  // The deliverable stays open across re-renders once opened (a check answered elsewhere re-draws the panel).
  var delivOpen = false;
  notesPanel.addEventListener("toggle", function (e) { if (e.target.classList && e.target.classList.contains("deliv-once")) delivOpen = e.target.open; }, true);
  // A progress ring: how far through one part of the day, with the count as words for screen readers.
  function ring(n, total, label, verb) {
    var r = 22, c = 2 * Math.PI * r, f = total ? Math.min(1, n / total) : 0;
    return '<div class="ring' + (total && n >= total ? " ring-full" : "") + '"><svg viewBox="0 0 56 56" aria-hidden="true" focusable="false">' +
      '<circle class="ring-bg" cx="28" cy="28" r="' + r + '"/><circle class="ring-fg" cx="28" cy="28" r="' + r + '" stroke-dasharray="' + (c * f).toFixed(1) + " " + c.toFixed(1) + '" transform="rotate(-90 28 28)"/></svg>' +
      '<span class="ring-n num" aria-hidden="true">' + n + "<small>/" + total + "</small></span>" +
      '<span class="ring-l">' + label + '<span class="sr-only">: ' + n + " of " + total + " " + verb + "</span></span></div>";
  }

  /* ---------- how far into the day, and the next lesson ---------- */
  function countsAt() { return (DP && DP.COUNTS) || 80; }
  function nowPct() { var p = ls().pct; return typeof p === "number" && isFinite(p) ? Math.max(0, Math.min(100, Math.round(p))) : 0; }
  function renderFinish() {
    renderStillOpen();
    renderSkip();
    var pc = nowPct(), done = F.dayState(DAY) === "done";
    var line = done
      ? "This day counts as finished. You are <b class=\"num\">" + pc + "%</b> through."
      : "You are <b class=\"num\">" + pc + "%</b> through. This day counts as finished at " + countsAt() + "%.";
    var next = !DECK && L.next && L.next.href       // the last page of the board layout has its own Next link
      ? '<div class="fin-next"><a href="' + esc(L.next.href) + '"><span>Next lesson</span><b>' + esc(L.next.label || "Next day") + "</b></a></div>" : "";
    document.getElementById("finish-row").innerHTML = '<p class="fin-line">' + line + "</p>" + next;
  }
  // The moment the percent reaches 80, the day is finished: the shell's day state (hub, Your progress) and the
  // server's progress ("completed", assets/js/progress.js, which never lowers a day), the same two writes the
  // end-of-day summary made (learner.js finishLocal). Only this day, never a day skipped past.
  function finishAt80(pc) {
    if (pc < countsAt()) return;
    var raw = (F.readStore().days || {})[DAY];
    if (raw !== "done") {
      F.setDayState(DAY, "done");
      say("This day counts as finished." + (L.next && L.next.label ? " " + L.next.label.replace(/:.*/, "") + " is up next." : ""));
    }
    if (window.FDE_PROGRESS && window.FDE_PROGRESS.status(DAY) !== "completed") window.FDE_PROGRESS.markCompleted(DAY);
  }

  /* ---------- predict: a native disclosure; this only remembers it ---------- */
  var predictIn = document.getElementById("predict-in");
  var predictA = document.getElementById("predict-a");
  if (predictIn) {
    predictIn.value = (ls().predict || {}).text || "";
    predictIn.addEventListener("input", function () { var v = predictIn.value; setLs(function (st) { st.predict = st.predict || {}; st.predict.text = v; }); });
  }
  if (predictA) {
    if ((ls().predict || {}).revealed) predictA.open = true;
    predictA.addEventListener("toggle", function () {
      if (!predictA.open) return;
      setLs(function (st) { st.predict = st.predict || {}; st.predict.revealed = true; });
      renderFinish();
    });
  }

  /* ---------- tabs: following and pinning ---------- */
  var TABS = ["window", "board", "notes"];
  var TAB_NAMES = { window: "Visualizer", board: "Flow", notes: "Progress" };   // tab ids stay window/board; the names are what readers see
  if (DECK) TAB_NAMES = DECK.NAMES;
  var activeTab = "window";
  var pinned = false;
  var tabsEl = document.getElementById("wb-tabs");
  var followBtn = document.getElementById("follow-btn");
  var followText = document.getElementById("follow-text");

  function showTab(name, opts) {
    opts = opts || {};
    if (TABS.indexOf(name) === -1) return;
    var changed = name !== activeTab;
    TABS.forEach(function (t) {
      var on = t === name;
      var tab = document.getElementById("tab-" + t), p = document.getElementById("panel-" + t);
      if (tab) { tab.setAttribute("aria-selected", String(on)); tab.tabIndex = on ? 0 : -1; }
      p.hidden = !on;
    });
    activeTab = name;
    // From 1024px the workbench sizes to its tab: the Window and Notes fit their content, the Board gets a fixed stage.
    document.getElementById("wb").setAttribute("data-tab", name);
    document.getElementById("lesson").setAttribute("data-tab", name);
    if (changed) {
      var incoming = document.getElementById("panel-" + name);
      incoming.removeAttribute("data-swap");
      void incoming.offsetWidth;                     // restart the cross-fade if it is mid-way
      incoming.setAttribute("data-swap", "");
      if (opts.auto && !DECK) say("Workbench shows " + TAB_NAMES[name] + ".");
    }
    if (name === "board" && !sheetMq.matches) ensureBoard();
    if (opts.focus) document.getElementById("tab-" + name).focus();
    syncFollow();
    updatePeek();
  }
  function pin(name, focus) {
    pinned = true;
    showTab(name, { focus: focus });
  }
  function follow() {
    pinned = false;
    if (currentStep) showTab(currentStep.getAttribute("data-zone"), {});
    syncFollow();
    say("The workbench follows your reading again.");
  }
  function syncFollow() {
    if (!followBtn) return;                          // the board layout has nothing to pin
    followBtn.hidden = !pinned;
    followText.textContent = pinned ? "Pinned to " + TAB_NAMES[activeTab] : "Following your reading";
  }
  document.addEventListener("animationend", function (e) { if (e.target.hasAttribute && e.target.hasAttribute("data-swap")) e.target.removeAttribute("data-swap"); });
  if (tabsEl) tabsEl.addEventListener("click", function (e) {
    var t = e.target.closest('[role="tab"]');
    if (t) pin(t.getAttribute("data-tab"), false);
  });
  if (tabsEl) tabsEl.addEventListener("keydown", function (e) {
    var i = TABS.indexOf(activeTab), n = null;
    if (e.key === "ArrowRight") n = TABS[(i + 1) % TABS.length];
    else if (e.key === "ArrowLeft") n = TABS[(i - 1 + TABS.length) % TABS.length];
    else if (e.key === "Home") n = TABS[0];
    else if (e.key === "End") n = TABS[TABS.length - 1];
    if (n) { e.preventDefault(); pin(n, true); }
  });
  if (followBtn) followBtn.addEventListener("click", follow);

  /* ---------- peek bar text, and the page topic for the shared Ask launcher ---------- */
  var boardNow = { k: -1, total: 0, item: null };
  function updatePeek() {
    document.getElementById("peek-tab").textContent = (DECK && activeTab === "window" && DECK.view() === "lanes" ? "Lanes" : TAB_NAMES[activeTab]) + (pinned ? ", pinned" : "");
    var cap = "";
    if (DECK) cap = DECK.placeName() || nowPct() + "%, " + checkStats().done + " of " + checkStats().total + " checks";
    else if (activeTab === "window") cap = VIZ === "diagram" ? (sd && sd.showing) || (sd && sd.part > -1 ? (L.diagrams[sd.part].title || "Diagram") + ", step " + (sd.step + 1) : "Diagram") : PEEK[figState] || PEEK[0];
    else if (activeTab === "board") cap = boardNow.item ? "Step " + (boardNow.k + 1) + " of " + boardNow.total + ", " + (boardNow.item.name || boardNow.item.title) : "Pick a session and step through it";
    else cap = nowPct() + "% through, " + checkStats().done + " of " + checkStats().total + " checks";
    document.getElementById("peek-cap").textContent = cap;
  }

  document.addEventListener("fde-viz-change", updatePeek);   // the hop view (viz/w5/w5-hops.js) and the day map trade places

  /* ---------- following the reading ---------- */
  var stepper = document.getElementById("stepper");
  var currentStep = null;
  var partNow = null;                                // the part being read: the step, or in one-page mode the project inside it
  // One diagram: on the last page it stands in the project, where that work is done; everywhere else it is on the board.
  var turnBoard = document.getElementById("turn-board"), sdHost = winPanel.querySelector(".sd-host");
  function placeDiagram() {
    if (!turnBoard) return;
    if (mode === "step" && currentStep.contains(turnBoard)) turnBoard.appendChild(sdHost);
    else if (sdHost.parentNode === turnBoard) winPanel.insertBefore(sdHost, winPanel.querySelector(".cw-sub"));
  }
  function coreIndexFor(s) {
    if (s.hasAttribute("data-core")) return +s.getAttribute("data-core");
    var i = steps.indexOf(s);
    for (; i >= 0; i--) if (steps[i].hasAttribute("data-core")) return +steps[i].getAttribute("data-core");
    return -1;
  }
  // Reading a part marks it reached and makes it the place to come back to. Says whether an earlier visit had reached it.
  function reach(coreN, id) {
    var wasReached = (ls().reached || []).indexOf(coreN) > -1;
    if (coreN > -1) setLs(function (st) { st.reached = st.reached || []; if (st.reached.indexOf(coreN) === -1) st.reached.push(coreN); });
    setLs(function (st) { st.step = id; });
    if (coreN > -1 && !wasReached) notePart();
    return wasReached;
  }
  // at: the project, when one-page reading has come to it inside the last page; otherwise the step itself.
  function followStep(s, at) {
    at = at || s;
    if (!s || (s === currentStep && at === partNow)) return;
    currentStep = s;
    partNow = at;
    placeDiagram();
    var zone = at.getAttribute("data-zone");
    var drawn = turnBoard && sdHost.parentNode === turnBoard ? turnBoard.closest(".step") : at;
    lesson.toggleAttribute("data-at-start", s.id === "start");
    lesson.setAttribute("data-zone", zone);
    document.body.setAttribute("data-ask-topic", s.id === "start" ? L.title : titleOf(at));
    if (drawn.hasAttribute("data-fig")) setFigure(figOf(drawn), at);
    else setFigure(figState, at);
    if (!pinned) showTab(DECK ? DECK.tab(at, sheetMq.matches) : zone, { auto: true });
    if (zone === "board") ensureBoard();

    var coreN = coreIndexFor(s);
    var wasReached = reach(coreIndexFor(at), at.id);             // finished on an earlier visit
    var reached = ls().reached || [];
    stepper.querySelectorAll(".step-a").forEach(function (a) {
      var n = +a.getAttribute("data-step"), done = reached.indexOf(n) > -1;
      a.toggleAttribute("data-reached", done);
      a.querySelector(".step-dot").innerHTML = NAV.dotShowsCheck(wasReached, done, n, coreN) ? F.icons.check : String(n + 1);
      a.querySelector(".sr-only").textContent = done ? ", reached" : "";
      if (n === coreN) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current");
    });
    var row = stepper.querySelector("ol"), cur = stepper.querySelector('.step-a[aria-current="step"]');
    if (row && cur && row.scrollWidth > row.clientWidth) {        // side-scroll the row only, never the page
      var li = cur.parentNode, left = li.offsetLeft - row.offsetLeft;
      if (left < row.scrollLeft || left + li.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = Math.max(0, left - 8);
    }
    syncCount();
    renderFinish();
    if (DECK) { renderNotes(); DECK.follow(at); updatePeek(); }
  }
  // A part inside a page counts once its top is past a line on the screen, however fast the reader got below it.
  var PASSED = "100000px 0px ";
  if (inner.length && "IntersectionObserver" in window) {
    var innerIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (mode === "step" && en.isIntersecting && currentStep && currentStep.contains(en.target)) reach(coreIndexFor(en.target), en.target.id); });
    }, { rootMargin: PASSED + "-40% 0px" });
    inner.forEach(function (s) { innerIo.observe(s); });
  }

  /* ---------- the way back to a missed chapter, and past finished ones ---------- */
  function chapterOrder() {
    return Array.prototype.map.call(document.querySelectorAll("#stepper .step-a"), function (a) { return +a.getAttribute("data-step"); });
  }
  function openChecks(n) {
    var c = ls().check || {}, out = [];
    qs.forEach(function (q, i) {
      var b = qBox(i), sec = b && b.closest(".step");
      if (sec && qActive(q) && coreIndexFor(sec) === n && !(c[i] && c[i].done)) out.push(i);
    });
    return out;
  }
  function navState() { return NAV.state(chapterOrder(), ls().reached || [], function (n) { return openChecks(n).length; }); }
  function stepForCore(n) { return steps.filter(function (x) { return x.hasAttribute("data-core") && +x.getAttribute("data-core") === n; })[0] || null; }
  // The place to go for an unfinished chapter: its first open check once reached, else the chapter itself.
  function hrefFor(r) { var o = r.reached ? openChecks(r.n) : []; var sec = stepForCore(r.n); return "#" + (o.length ? "q" + o[0] : sec ? sec.id : ""); }
  function missedNow() {
    var st = navState(), far = -1;
    st.forEach(function (r, k) { if (r.reached) far = k; });
    return far > 0 ? NAV.missedBefore(st, st[far].n) : [];
  }
  // Progress, above the percent line: what is still open from earlier in the day, with a link straight to it.
  function renderStillOpen() {
    var p = document.getElementById("still-open");
    if (!p) return;
    var miss = missedNow();
    p.hidden = !miss.length;
    if (!miss.length) { p.innerHTML = ""; return; }
    var r = miss[0], sec = stepForCore(r.n), t = sec ? titleOf(sec) : "";
    var what = r.reached ? (r.open === 1 ? "a check in " : r.open + " checks in ") + "&ldquo;" + esc(t) + "&rdquo;" : "&ldquo;" + esc(t) + "&rdquo;, not opened yet";
    p.innerHTML = "Still open from earlier: <a href=\"" + hrefFor(r) + "\">" + what + "</a>" + (miss.length > 1 ? ", and " + (miss.length - 1) + " more" : "") + ".";
  }
  // The step's own nav row: skip past chapters already finished, or, on the last step, go back to what is still open.
  function renderSkip() {
    steps.forEach(function (x) { var old = x.querySelector(".nav-skip"); if (old) old.parentNode.removeChild(old); });
    if (!currentStep) return;
    var navRow = currentStep.querySelector(".nav-row");
    if (!navRow) return;
    var st = navState(), cn = coreIndexFor(currentStep), nx = nextOf(currentStep), href = "", label = "", full = "", go = "skip";
    if (nx) {
      var t = NAV.skipTo(st, cn, coreIndexFor(nx)), ts = t == null ? null : stepForCore(t);
      if (ts) { href = "#" + ts.id; label = "Skip to step " + (t + 1); full = titleOf(ts); }
    } else {
      var miss = NAV.missedBefore(st, cn), ms = miss.length ? stepForCore(miss[0].n) : null;
      if (ms) { href = hrefFor(miss[0]); label = "Back to step " + (miss[0].n + 1); full = titleOf(ms); go = "back"; }
    }
    if (!href) return;
    var tmp = document.createElement("div");
    tmp.innerHTML = '<a class="btn btn-quiet nav-skip" ' + (go === "back" ? 'data-go="back"' : 'data-go="skip"') + ' href="' + esc(href) + '" aria-label="' + esc(label + ": " + full) + '" title="' + esc(full) + '"><span>' + esc(label) + "</span></a>";
    var nextBtn = navRow.querySelector('[data-go="next"]');
    navRow.insertBefore(tmp.firstChild, nextBtn || null);
  }
  function syncCount() {
    var el = document.getElementById("step-count");
    if (mode === "scroll") { el.textContent = "Reading as one page"; return; }
    if (!currentStep) return;
    // Numbered like the stepper's dots: the opening section has no dot, so it is not counted.
    var n = coreIndexFor(currentStep), total = steps.filter(function (s) { return s.hasAttribute("data-core"); }).length;
    el.textContent = n < 0 ? "Introduction, before step 1 of " + total : "Step " + (n + 1) + " of " + total;
    if (n >= 0 && isTry(currentStep)) el.textContent += ", practice";   // a chapter's practice counts with its chapter
  }

  // One-page mode: a reading line a third down the viewport, and a short hold before switching.
  var inZone = new Set(), holdTimer = 0, candidate = null;
  if ("IntersectionObserver" in window) {
    var onLine = function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) inZone.add(en.target); else inZone.delete(en.target); });
      if (mode !== "scroll") return;
      var last = null;
      allSteps.forEach(function (s) { if (inZone.has(s)) last = s; });
      if (!last || last === candidate) return;
      candidate = last;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () { if (candidate === last) followStep(stepOf(last), last); }, 150);
    };
    var io = new IntersectionObserver(onLine, { rootMargin: "-33% 0px -66% 0px" });
    steps.forEach(function (s) { io.observe(s); });
    var pastIo = new IntersectionObserver(onLine, { rootMargin: PASSED + "-66% 0px" });
    inner.forEach(function (s) { pastIo.observe(s); });
  }

  /* ---------- step mode ---------- */
  var mode = "step";
  var modeSwitch = document.getElementById("mode-switch");
  function topOfSteps() {
    var sticky = getComputedStyle(stepper).position === "sticky" ? stepper.offsetHeight : 0;
    var top = DECK ? stepper.parentNode : stepsEl;     // the board layout keeps its chapter row in view
    var y = top.getBoundingClientRect().top + window.scrollY - (document.querySelector(".topbar").offsetHeight + sticky + 16);
    return Math.max(0, y);
  }
  function showStep(s, dir, opts) {
    opts = opts || {};
    if (!s) return;
    if (mode === "step") {
      steps.forEach(function (x) { x.toggleAttribute("data-active", x === s); x.removeAttribute("data-entering"); });
      if (dir && !opts.instant) s.setAttribute("data-entering", dir < 0 ? "back" : "");
      if (!opts.keepScroll && window.scrollY > topOfSteps()) window.scrollTo(0, topOfSteps());
    }
    followStep(s);
    if (opts.focus) s.querySelector(".step-h").focus({ preventScroll: true });
  }
  stepsEl.addEventListener("animationend", function (e) { if (e.target.classList.contains("step")) e.target.removeAttribute("data-entering"); });

  function go(dir) {
    if (!currentStep) return;
    var target = dir > 0 ? nextOf(currentStep) : prevOf(currentStep);
    if (!target) return;
    if (mode === "step") {
      navDir = dir;
      if (location.hash === "#" + target.id) showStep(target, dir, { focus: true });
      else location.hash = target.id;                // hashchange shows it and keeps a deep link
    } else {
      if (sheetOpen) closeSheet(false);
      target.scrollIntoView({ block: "start", behavior: reduceMotion.matches ? "auto" : "smooth" });
      target.querySelector(".step-h").focus({ preventScroll: true });
    }
  }
  var navDir = 0;
  stepsEl.addEventListener("click", function (e) {
    var a = e.target.closest("[data-go]");
    if (a) navDir = /^(prev|back)$/.test(a.getAttribute("data-go")) ? -1 : 1;
  });

  var ALIAS = { check: "q0" };                       // the old end check: its questions now sit in the chapters
  function onHash(initial) {
    var id = decodeURIComponent(location.hash.slice(1));
    id = ALIAS[id] || id;
    var target = id && document.getElementById(id);
    var s = stepOf(target);
    if (!s || !stepsEl.contains(s)) return false;
    var dd = target.closest && target.closest("details.deep-dive");
    if (dd) dd.open = true;                          // a link into a Go deeper block opens it in its chapter
    if (mode === "step") {
      var dir = navDir || (currentStep && steps.indexOf(s) < steps.indexOf(currentStep) ? -1 : 1);
      navDir = 0;
      showStep(s, initial ? 0 : dir, { focus: !initial && target === s, keepScroll: target !== s });
      if (target !== s) requestAnimationFrame(function () { target.scrollIntoView({ block: inner.indexOf(target) > -1 ? "start" : "center" }); });
    } else if (target !== s || !initial) {
      requestAnimationFrame(function () { target.scrollIntoView({ block: target === s || inner.indexOf(target) > -1 ? "start" : "center" }); });
    }
    return true;
  }
  window.addEventListener("hashchange", function () { onHash(false); });
  // A link to the hash already in the address bar fires no hashchange: handle it here.
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute("href") !== location.hash) return;
    e.preventDefault();
    if (sheetOpen) closeSheet(false);
    currentStep = null;
    onHash(false);
  });
  // Links in the workbench (a check in the Notes list, the chapter link) close the sheet first.
  document.getElementById("wb-body").addEventListener("click", function (e) {
    if (e.target.closest('a[href^="#"]') && sheetOpen) closeSheet(false);
  });

  function setMode(next, user) {
    mode = next;
    lesson.setAttribute("data-mode", next);
    modeSwitch.setAttribute("aria-checked", String(next === "scroll"));
    if (user) F.set("lessonMode", next);
    var s = currentStep || byId.start, part = partNow;
    if (next === "step") {
      currentStep = null;
      showStep(s, 0, { instant: true });
      if (inner.indexOf(part) > -1) {
        reach(coreIndexFor(part), part.id);
        requestAnimationFrame(function () { part.scrollIntoView({ block: "start" }); });
      }
    } else {
      placeDiagram();
      steps.forEach(function (x) { x.removeAttribute("data-active"); x.removeAttribute("data-entering"); });
      candidate = s;
      requestAnimationFrame(function () { s.scrollIntoView({ block: "start" }); });
    }
    syncCount();
    if (user) say(next === "scroll" ? "Showing the whole lesson as one page." : "Showing one step at a time.");
  }
  modeSwitch.addEventListener("click", function () { setMode(mode === "step" ? "scroll" : "step", true); });

  // Swipe between steps on touch. Horizontal only; the board, fields, checks and video keep their own gestures.
  var swipe = null;
  stepsEl.addEventListener("pointerdown", function (e) {
    if (mode !== "step" || e.pointerType === "mouse") return;
    if (e.target.closest(".board-slot, input, textarea, select, video, .prose pre, .match-q")) return;
    swipe = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
  });
  stepsEl.addEventListener("pointerup", function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, dt = e.timeStamp - swipe.t;
    swipe = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy) && dt < 700) go(dx < 0 ? 1 : -1);
  });
  stepsEl.addEventListener("pointercancel", function () { swipe = null; });

  /* ---------- bottom sheet ---------- */
  var wb = document.getElementById("wb");
  var peek = document.getElementById("wb-peek");
  var body = document.getElementById("wb-body");
  var scrim = document.getElementById("wb-scrim");
  var reading = document.getElementById("reading");
  var bar = document.querySelector(".topbar");
  var sheetOpen = false;

  function applySheetMode() {
    if (sheetMq.matches) {
      body.inert = !sheetOpen;
      reading.inert = sheetOpen;
      bar.inert = sheetOpen;
    } else {
      sheetOpen = false;
      wb.removeAttribute("data-open");
      scrim.removeAttribute("data-on");
      body.inert = false; reading.inert = false; bar.inert = false;
      peek.setAttribute("aria-expanded", "false");
    }
    document.body.toggleAttribute("data-sheet-open", sheetOpen);
  }
  function openSheet(focusTab) {
    if (!sheetMq.matches) return;
    sheetOpen = true;
    wb.setAttribute("data-open", "");
    scrim.setAttribute("data-on", "");
    peek.setAttribute("aria-expanded", "true");
    document.getElementById("peek-word").textContent = "Close";
    applySheetMode();
    var first = focusTab && (document.getElementById("tab-" + activeTab) || document.querySelector(activeTab === "window" ? "#board-seg button" : "#panel-" + activeTab));
    if (first) first.focus({ preventScroll: true });
  }
  function closeSheet(focusPeek) {
    if (!sheetMq.matches) return;
    sheetOpen = false;
    wb.removeAttribute("data-open");
    scrim.removeAttribute("data-on");
    peek.setAttribute("aria-expanded", "false");
    document.getElementById("peek-word").textContent = "Open";
    applySheetMode();
    if (focusPeek) peek.focus({ preventScroll: true });
  }
  sheetMq.addEventListener("change", function () { applySheetMode(); placeBoard(); watchPlays(); if (DECK && partNow) showTab(DECK.tab(partNow, sheetMq.matches), {}); });
  scrim.addEventListener("click", function () { closeSheet(true); });

  // Drag: the sheet tracks the finger 1:1, then settles by distance or velocity.
  var drag = null, suppressClick = false;
  peek.addEventListener("pointerdown", function (e) {
    if (!sheetMq.matches || (e.pointerType === "mouse" && e.button !== 0)) return;
    var caught = settle ? liveY : null;               // grabbing a sheet that is still settling: carry on from where it is
    if (settle) { settle.stop(); settle = null; }
    var h = wb.offsetHeight, closedY = h - peek.offsetHeight - (parseFloat(getComputedStyle(body).paddingBottom) || 0);
    drag = { start: e.clientY, base: caught != null ? caught : sheetOpen ? 0 : closedY, closedY: closedY, h: h, moved: false, hist: [{ y: e.clientY, t: e.timeStamp }], id: e.pointerId };
    try { peek.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
  });
  peek.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dy = e.clientY - drag.start;
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) { drag.moved = true; wb.setAttribute("data-dragging", ""); scrim.style.transition = "none"; scrim.style.pointerEvents = "none"; }
    var y = drag.base + dy;
    if (y < 0) y = -F.rubberband(-y, drag.h);
    else if (y > drag.closedY) y = drag.closedY + F.rubberband(y - drag.closedY, drag.h);
    wb.style.transform = "translateY(" + y + "px)";
    scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - y / drag.closedY)));
    drag.y = y;
    drag.hist.push({ y: e.clientY, t: e.timeStamp });
    if (drag.hist.length > 5) drag.hist.shift();
  });
  // Release: B's momentum projection decides open or closed, then a spring settles from the live
  // position with the finger's velocity. Reduced motion skips the spring; the state just swaps.
  var settle = null, liveY = 0;
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var d = drag; drag = null;
    if (!d.moved) return;                            // a tap: the click handler toggles
    suppressClick = true;
    var a = d.hist[0], b = d.hist[d.hist.length - 1];
    var v = (b.y - a.y) / Math.max(1, b.t - a.t) * 1000;   // px per second, down is positive
    var open = d.y + F.project(v) < d.closedY / 2;
    function done() {
      settle = null;
      wb.removeAttribute("data-dragging");
      wb.style.transform = "";
      scrim.style.transition = ""; scrim.style.opacity = ""; scrim.style.pointerEvents = "";
      if (open) openSheet(false); else closeSheet(false);
    }
    if (reduceMotion.matches) { done(); return; }
    if (settle) settle.stop();
    settle = F.spring({ from: d.y, to: open ? 0 : d.closedY, velocity: v, damping: open ? 0.86 : 1, response: 0.36,
      onUpdate: function (y) {
        liveY = y;
        wb.style.transform = "translateY(" + y + "px)";
        scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - y / d.closedY)));
      },
      onDone: done });
  }
  peek.addEventListener("pointerup", endDrag);
  peek.addEventListener("pointercancel", endDrag);
  peek.addEventListener("click", function () {
    if (suppressClick) { suppressClick = false; return; }
    if (sheetOpen) closeSheet(false); else openSheet(false);
  });

  /* ---------- the board: in the Board tab from 1024px, inside its step below that ---------- */
  var panelBoard = document.getElementById("panel-board");
  var boardSlot = document.getElementById("board-slot");
  var playsWrap = document.getElementById("plays-wrap");
  var boardHost = document.createElement("div");
  boardHost.className = "board-host";
  boardHost.id = "board-host";
  panelBoard.innerHTML = '<p class="panel-note">On this screen the flow plays inside the lesson, at its own step. <a href="#board">Go to the flow</a></p>';
  function placeBoard() {
    var target = sheetMq.matches ? boardSlot : panelBoard;
    if (boardHost.parentNode !== target) target.appendChild(boardHost);
  }
  placeBoard();

  var board = null, boardLoading = false, SPEC = null, NODE = {};
  // Board blocks that tie to the Mindset Atlas: writing the plan, and the decisions about where a fix goes.
  var ATLAS_BLOCK = ATLAS.board || null;
  // A day can carry more than one flow (Week 1 Day 2 has two). The reader switches between them above the steps.
  var BOARDS = L.boards || [{ spec: "./board/specs/w01d1-agent-session.js" }];
  var boardIdx = Math.max(0, Math.min(BOARDS.length - 1, +(ls().boardIdx || 0)));
  // Where the last run is saved: st.board, or the flow's own name (save), so a day given a new flow keeps the old flow's run.
  function runKey() { return BOARDS[boardIdx].save || "board"; }
  // A week's shared flow can name the runs a day shows (runs); the rest are on their own days' pages.
  function specOf(m, b) {
    var all = m.default;
    return b.runs ? Object.assign({}, all, { scenarios: all.scenarios.filter(function (x) { return b.runs.indexOf(x.id) > -1; }) }) : all;
  }
  var keepSaved = false;        // the saved run is one another day shows now: opening the flow leaves it, picking a run here replaces it
  var boardPick = document.getElementById("board-pick");
  function markBoardPick() {
    if (!boardPick) return;
    boardPick.querySelectorAll("[data-board]").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.getAttribute("data-board") === boardIdx)); });
  }
  if (boardPick) {
    markBoardPick();
    boardPick.addEventListener("click", function (e) {
      var b = e.target.closest("[data-board]");
      if (!b) return;
      var i = +b.getAttribute("data-board");
      if (i === boardIdx) return;
      boardIdx = i;
      setLs(function (st) { st.boardIdx = i; delete st.board; });
      markBoardPick();
      if (!board) { ensureBoard(); return; }
      import(BOARDS[i].spec).then(function (m) {
        SPEC = specOf(m, BOARDS[i]); NODE = {};
        SPEC.nodes.forEach(function (n) { NODE[n.id] = n; });
        board.load(SPEC);
        say("The flow shows " + (BOARDS[i].name || SPEC.title) + ".");
      });
    });
  }
  function ensureBoard() {
    if (board || boardLoading) return;
    boardLoading = true;
    placeBoard();
    boardHost.setAttribute("aria-busy", "true");
    boardHost.innerHTML = '<p class="board-wait">Loading the flow&hellip;</p>';
    var wait = document.getElementById("board-wait");
    if (wait) wait.textContent = "Loading the flow…";
    Promise.all([import("./board/flow3d-core.js"), import(BOARDS[boardIdx].spec)])
      .then(function (m) {
        SPEC = specOf(m[1], BOARDS[boardIdx]);
        var saved = ls()[runKey()];                      // read before mount: mounting reports its first run, which is saved
        var has = function (spec) { return spec.scenarios.some(function (x) { return x.id === saved.s; }); };
        keepSaved = !!(saved && saved.p) && !has(SPEC) && has(m[1].default);
        // only a run saved by this version counts (p: 1); earlier pages saved the mount's first run as if it were picked
        if (saved && (!saved.p || !has(SPEC))) saved = null;
        SPEC.nodes.forEach(function (n) { NODE[n.id] = n; });
        boardHost.innerHTML = "";
        boardHost.classList.add("board-calm");          // fewer labels on the board; the steps beside it carry the words
        board = m[0].mount(boardHost, SPEC, { autoplay: false, drawer: "closed", callout: false, focus: true, tidyLabels: !!DECK, wholeBoard: !!DECK, pace: { normal: 4800, slow: 7200 }, anim: { normal: 0.55, slow: 0.38 }, onStep: onBoardStep, onVariant: onBoardVariant });
        boardHost.removeAttribute("aria-busy");
        if (saved && saved.s) board.useVariant(saved.s, saved.v);
        else if (BOARDS[boardIdx].start) board.useVariant(BOARDS[boardIdx].start); // a week-long flow opens on the day's own run
        keepSaved = false;
      })
      .catch(function () {
        boardLoading = false;
        boardHost.removeAttribute("aria-busy");
        boardHost.innerHTML = '<p class="board-wait">The flow could not load. Check your connection, then come back to this step.</p>';
        if (playsWrap) playsWrap.innerHTML = '<p class="board-wait">The steps come from the flow, which could not load.</p>';
      });
  }

  // The play-by-play: one text block per board step, for the selected session.
  var variantNow = null;
  function titleFor(it) {
    if (it.t === "end") return "How it ends";
    if (it.t === "gate") return "Decision at " + it.name;
    if (it.t === "retry") return it.label || "Try again at " + it.name;
    return it.name;
  }
  function moreFor(it) {
    var h = "";
    if (it.say) h += '<p class="play-say"><b>' + esc(it.say.title || "") + "</b> " + esc(it.say.detail || "") + "</p>";
    if (it.t === "gate") h += '<p class="play-q">' + esc(it.q) + '</p><ul class="play-opts">' + it.options.map(function (o, j) {
      return "<li" + (j === it.pick ? ' data-chosen=""' : "") + ">" + esc(o) + (j === it.pick ? ' <span class="sr-only">(chosen)</span>' : "") + "</li>";
    }).join("") + "</ul>";
    if (it.t === "retry" && it.sub) h += '<p class="play-sub">' + esc(it.sub.replace(/\s*·\s*/g, ". ")) + "</p>";
    var n = it.node && NODE[it.node];
    if (n && it.t !== "end") {
      h += '<details class="play-about"><summary>About this block</summary><dl class="play-dl"><dt>Does</dt><dd>' + esc(n.does) + "</dd>" + (n.runs ? "<dt>Runs on</dt><dd>" + esc(n.runs) + "</dd>" : "") +
        (n.fails ? "<dt>If it fails</dt><dd>" + esc(n.fails) + "</dd>" : "") + "</dl></details>";
    }
    if (ATLAS_BLOCK && (it.node === "plan" || it.t === "gate")) h += '<p class="atlas-link"><a href="' + ATLAS_BLOCK.href + '"><span class="atlas-k">In the Mindset Atlas</span>' + esc(ATLAS_BLOCK.text) + "</a></p>";
    return h;
  }
  function onBoardVariant(info) {
    variantNow = info;
    if (!keepSaved) setLs(function (st) { st[runKey()] = { s: info.scenario, v: info.variant, p: 1 }; });
    var split = info.split;
    playsWrap.innerHTML =
      '<div class="plays-head">' +
        '<p class="plays-name"><b>' + esc(info.scenarioName) + "</b>" + (info.variantName && info.variantName !== info.scenarioName ? ", " + esc(info.variantName) : "") + "</p>" +
        '<p class="plays-blurb">' + esc(info.blurb) + "</p>" +
        (split ? '<p class="plays-split">The other version, &ldquo;' + esc(split.other) + "&rdquo;, " +
          (split.at > 0 ? "matches this one through step " + split.at + " and splits at step " + (split.at + 1) : "differs from the first step") +
          '. <button type="button" class="linkish" data-other="' + esc(split.otherId) + '">Play it from where they split</button></p>' : "") +
        '<p class="plays-how hint">' + info.list.length + " steps. Next on the flow, the right arrow, or tap a step.</p>" +
      "</div>" +
      '<ol class="plays" id="plays">' + info.list.map(function (it, k) {
        var tone = it.t === "end" ? it.tone : it.tone === "run" ? "" : it.tone || "";
        return '<li class="play" id="play-' + k + '" data-k="' + k + '" data-tone="' + tone + '"' + (split && k === split.at ? " data-split" : "") + ">" +
          '<button type="button" class="play-head" data-play="' + k + '">' +
            '<span class="play-n num" aria-hidden="true">' + (k + 1) + "</span>" +
            '<span class="play-main"><span class="play-t"><span class="sr-only">Step ' + (k + 1) + ". </span>" + esc(titleFor(it)) +
              (it.note && it.t !== "end" ? " <em>" + esc(it.note) + "</em>" : "") + "</span>" +
              '<span class="play-log">' + esc(it.t === "end" ? it.title + ". " + it.text : it.log) + "</span>" +
              (split && k === split.at ? '<span class="play-splittag">The two versions split here</span>' : "") +
            "</span></button>" +
          '<div class="play-more" hidden>' + moreFor(it) + "</div></li>";
      }).join("") + "</ol>";
    boardNow = { k: -1, total: info.list.length, item: null };
    if (DECK) { DECK.runs(SPEC.scenarios, info.scenario); DECK.number(info.list); markPlay(-1); }
    watchPlays();
    updatePeek();
  }
  var ignorePlaysUntil = 0;
  function markPlay(k) {
    document.querySelectorAll("#plays .play").forEach(function (li) {
      var n = +li.getAttribute("data-k"), on = n === (DECK ? Math.max(k, 0) : k);   // the board layout opens on the first step's words
      li.toggleAttribute("data-on", on);
      li.toggleAttribute("data-past", n < k);
      var btn = li.querySelector(".play-head");
      if (n === k) btn.setAttribute("aria-current", "step"); else btn.removeAttribute("aria-current");
      li.querySelector(".play-more").hidden = !on;
    });
  }
  // The board layout on a small screen: the picture, the step in words and the player read in one line, so a press moves
  // nothing. Only a step picked from the list below them brings the picture back.
  function flowInPage() { return !!DECK && sheetMq.matches; }
  function onBoardStep(info) {
    boardNow = info;
    if (DECK && variantNow) DECK.number(variantNow.list);
    var list = document.getElementById("plays");
    if (list) {
      markPlay(info.k);
      var li = info.k > -1 ? document.getElementById("play-" + info.k) : null;
      if (li && currentStep === byId.board && li.offsetParent && !flowInPage()) {
        var r = li.getBoundingClientRect(), slotH = sheetMq.matches ? boardSlot.offsetHeight : 0;
        var top = (bar ? bar.offsetHeight : 0) + slotH + 8, bottom = window.innerHeight - (sheetMq.matches ? peek.offsetHeight : 0) - 16;
        if (r.top < top || r.bottom > bottom) {
          ignorePlaysUntil = Date.now() + 900;
          li.scrollIntoView({ block: r.height > bottom - top ? "start" : "nearest", behavior: reduceMotion.matches ? "auto" : "smooth" });
        }
      }
    }
    if (currentStep === byId.board && info.item) document.body.setAttribute("data-ask-topic", titleOf(byId.board) + ", step " + (info.k + 1) + ": " + titleFor(info.item));
    updatePeek();
  }
  // Stepping the flow from its play-by-play brings the Flow tab back when another tab was picked, so the step you
  // pressed is the one you see light up. Below 1024px the flow already sits inside its step, so nothing changes there.
  function showFlow() {
    if (sheetMq.matches || activeTab === "board") return;
    pinned = false;
    showTab("board", {});
    say("Workbench shows Flow.");
  }
  playsWrap.addEventListener("click", function (e) {
    var b = e.target.closest("[data-play]");
    if (b && board) { showFlow(); board.goTo(+b.getAttribute("data-play"));
      if (flowInPage()) boardHost.querySelector(".f3-stage").scrollIntoView({ block: "nearest", behavior: reduceMotion.matches ? "auto" : "smooth" });
      return;
    }
    var o = e.target.closest("[data-other]");
    if (o && board && variantNow) {
      showFlow();
      var at = variantNow.split ? variantNow.split.at : 0;
      board.useVariant(variantNow.scenario, o.getAttribute("data-other"));
      board.goTo(at - 1);
      say(at > 0 ? "Playing the other version, at step " + at + ", the last step the two share. Press Next to see where it goes." : "Playing the other version from the start.");
      var nb = document.querySelector('[data-play="' + Math.max(0, at - 1) + '"]');
      if (nb) nb.focus({ preventScroll: false });
    }
  });

  // Scrolling the play-by-play moves the board, but only when the reader scrolled (never on load or our own scrolls).
  var lastUserScroll = 0, playsIo = null, playsHold = 0;
  ["wheel", "touchmove"].forEach(function (t) { window.addEventListener(t, function () { lastUserScroll = Date.now(); }, { passive: true }); });
  window.addEventListener("keydown", function (e) { if (/^(PageUp|PageDown|ArrowUp|ArrowDown|Home|End| )$/.test(e.key) && !F.isTyping(e)) lastUserScroll = Date.now(); });
  function watchPlays() {
    if (playsIo) playsIo.disconnect();
    if (DECK || !("IntersectionObserver" in window)) return;   // the board layout shows one step in full, so scrolling past a step doesn't pick it
    var list = document.getElementById("plays");
    if (!list) return;
    var seen = new Set();
    playsIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) seen.add(en.target); else seen.delete(en.target); });
      if (!board || Date.now() < ignorePlaysUntil || Date.now() - lastUserScroll > 1000 || board.current().playing) return;
      var last = null;
      list.querySelectorAll(".play").forEach(function (li) { if (seen.has(li)) last = li; });
      if (!last) return;
      clearTimeout(playsHold);
      playsHold = setTimeout(function () {
        var k = +last.getAttribute("data-k");
        if (board && k !== board.current().k && Date.now() >= ignorePlaysUntil) board.goTo(k);
      }, 220);
    }, { rootMargin: sheetMq.matches ? "-64% 0px -28% 0px" : "-38% 0px -58% 0px" });
    list.querySelectorAll(".play").forEach(function (li) { playsIo.observe(li); });
  }

  // In one-page mode the board mounts when its step comes near.
  if ("IntersectionObserver" in window) {
    var bio = new IntersectionObserver(function (entries) {
      if (entries.some(function (x) { return x.isIntersecting; })) { bio.disconnect(); ensureBoard(); }
    }, { rootMargin: "300px 0px" });
    bio.observe(byId.board);
  }

  /* ---------- keyboard: arrows (the board's steps on the board step), j / k, 1 to 3, f, ? ---------- */
  var keysDlg = document.getElementById("keys");
  function openKeys() { if (keysDlg.showModal && !keysDlg.open) keysDlg.showModal(); }
  document.getElementById("keys-open").addEventListener("click", openKeys);

  document.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape" && sheetOpen && !document.querySelector("dialog[open]")) { closeSheet(true); return; }
    if (F.isTyping(e) || document.querySelector("dialog[open]")) return;
    var inControl = e.target.closest && e.target.closest("input, select, textarea, [role='tab'], video, .dd-pool, .dd-targets, .f3-cards");
    var onBoard = currentStep === byId.board && board;
    if (e.key === "ArrowRight" && !inControl) { e.preventDefault(); if (onBoard && board.step(1)) showFlow(); else go(1); }
    else if (e.key === "ArrowLeft" && !inControl) { e.preventDefault(); if (onBoard && board.step(-1)) showFlow(); else go(-1); }
    else if (e.key === "j") { e.preventDefault(); go(1); }
    else if (e.key === "k") { e.preventDefault(); go(-1); }
    else if (e.key === "?") { e.preventDefault(); openKeys(); }
    else if (e.key === "f" && pinned) { e.preventDefault(); follow(); }
    else if (/^[1-3]$/.test(e.key)) {
      e.preventDefault();
      if (DECK) { DECK.key(+e.key); return; }
      pin(TABS[+e.key - 1], !sheetMq.matches);
      if (sheetMq.matches) openSheet(true);
    }
  });

  /* ---------- boot ---------- */
  if (DECK) DECK.mount({ esc: esc, icon: F.icons.chev, stateIcon: F.stateIcon, say: say, titleOf: titleOf, openSheet: openSheet,
    isSheet: function () { return sheetMq.matches; }, zone: function () { return lesson.getAttribute("data-zone"); }, atStart: function () { return lesson.hasAttribute("data-at-start"); },
    useVariant: function (s) { if (board) board.useVariant(s); }, viewChanged: updatePeek });
  restoreChecks();
  renderNotes();
  notePart();                                      // back-fills the percent for days read before it existed
  copyEarlierDays();                               // once per browser: earlier days read here go to the server too
  setFigure(VIZ === "diagram" ? byId.start.getAttribute("data-fig") || "0.0" : 0, byId.start);
  // The 3D window (window3d.js) takes the flat figure's place when WebGL and the CDN are there. The flat figure stays
  // in the page as the fallback, and its label stays the description screen readers get.
  var w3 = null;
  if (VIZ === "window") import("./window3d.js").then(function (m) { w3 = m.mount(winPanel.querySelector(".cw"), { state: figState, reduce: reduceMotion, dark: !!DECK }); }).catch(function () {});
  applySheetMode();
  mode = F.get("lessonMode", "step") === "scroll" ? "scroll" : "step";
  lesson.setAttribute("data-mode", mode);
  modeSwitch.setAttribute("aria-checked", String(mode === "scroll"));
  if (!onHash(true)) {
    var at = byId[ls().step], was = at || (ls().step && document.getElementById(ls().step));     // a saved Go deeper step (earlier pages) resumes its chapter
    var resume = mode === "step" ? stepOf(was) || byId.start : byId.start;
    showStep(resume, 0, { instant: true, keepScroll: true });
    if (at && at !== resume && inner.indexOf(at) > -1) requestAnimationFrame(function () { at.scrollIntoView({ block: "start" }); });
  }
  syncCount();
  updatePeek();

  /* ---------- first-visit walkthrough (viz/walkthrough.js), once per browser for every lesson ---------- */
  var WT = window.FDEViz && window.FDEViz.walkthrough;
  if (WT) {
    var TOUR = [
      { target: "#lede", title: "Today\u2019s lesson", text: "The day, its title and this week\u2019s client ask. The video in the first step gives you the day in five minutes." },
      { target: "#stepper", title: "The Core 30 path", text: "The required chapters, in order, with minutes for each. Ticks show what you have reached. Optional <b>Go deeper</b> reading opens in place, under its chapter." },
      { target: "#mode-switch", title: "Step by step or one page", text: "Read one step at a time, or switch to one long page. Your place is kept either way." },
      { target: function () { return sheetMq.matches ? document.getElementById("wb-peek") : document.getElementById("wb-tabs"); },
        title: "The workbench", text: "<b>Visualizer</b> follows your reading and builds the day\u2019s diagram. <b>Flow</b> plays the day as a working system, step by step. <b>Progress</b> shows how far into the day you are, your checks and the deliverable." },
      { target: "#keys-open", title: "Shortcuts", text: "Arrow keys move between steps, 1 to 3 switch the workbench, and ? lists the rest." },
      { target: ".ask-fab", title: "Ask", text: "Questions about this page go here. Ask knows which chapter you are on." }
    ];
    var tourBtn = document.createElement("button");
    tourBtn.type = "button";
    tourBtn.className = "linkish tour-btn";
    tourBtn.textContent = "Show the tour";
    tourBtn.addEventListener("click", function () { WT.start("lesson", TOUR); });
    if (DECK) TOUR = DECK.TOUR;
    document.getElementById("keys-open").parentNode.insertBefore(tourBtn, document.getElementById("keys-open"));
    // Once per learner: not again after any earlier day was opened (progress follows the learner across browsers).
    var firstTour = function () {
      var P = window.FDE_PROGRESS, other = P && P.ORDER ? P.ORDER.some(function (d) { return d !== DAY && P.status(d) !== "none"; }) : false;
      if (other) return;
      WT.firstVisit("lesson", TOUR);
    };
    setTimeout(firstTour, 600);   // firstVisit waits for the notice and the day's video
  }
})();
