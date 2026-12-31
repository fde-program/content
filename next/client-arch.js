/* client-arch.js: the Architecture tab of the client page: the Loss Desk board with one panel beside it.
   The engine (board/flow3d-core.js) is shared with every lesson, so its own cards, run log, block drawer and key are
   hidden in client-lead.css, live region included. Only the panel announces a step or a block. */
(function () {
  "use strict";
  var here = document.currentScript && document.currentScript.src ? document.currentScript.src : location.href;
  var CORE = new URL("board/flow3d-core.js", here).href;
  var SPEC = new URL("board/specs/jv-architecture.js", here).href;
  var KEY = "fde-d-client-arch";
  var SHORT = { morning: "A normal morning", gen1: "A claim from before the move" };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function ls(v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(KEY) || "null");
      localStorage.setItem(KEY, JSON.stringify(v));
    } catch (e) { return null; }
    return null;
  }

  /* ---------- the list: blocks, then each walk-through's steps, all from the spec ---------- */
  function stop(t) { t = String(t || ""); return /[.?!”]$/.test(t) ? t : t + "."; }
  function stepsOf(sc) {
    var out = [];
    (sc.steps || []).forEach(function walk(s) {
      if (s.together) s.together.forEach(function (t) { (Array.isArray(t) ? t : [t]).forEach(walk); });
      else if (s.end || s.log) out.push(s);
    });
    return out;
  }
  function listHtml(spec) {
    var laneOrder = ["app", "data", "files", "green"];
    var blocks = spec.nodes.slice().sort(function (a, b) {
      return laneOrder.indexOf(a.lane) - laneOrder.indexOf(b.lane) || a.col - b.col;
    });
    return '<p class="ca-list-k">The blocks</p><ol class="ca-blocks">' + blocks.map(function (n) {
      return "<li><b>" + esc(n.name) + "</b>" + (n.lane === "green" ? " (greenfield, not built yet)" : "") + ". " + esc(n.does) + "</li>";
    }).join("") + "</ol>" + spec.scenarios.map(function (sc) {
      return '<p class="ca-list-k">' + esc(sc.name) + "</p><ol class=\"ca-steps\">" + stepsOf(sc).map(function (s) {
        if (s.end) return "<li><b>" + esc(stop(s.title)) + "</b> " + esc(s.text) + "</li>";
        return "<li>" + esc(stop(s.log)) + (s.say ? ' <span class="ca-q">' + esc(s.say.title) + ": " + esc(s.say.detail) + "</span>" : "") + "</li>";
      }).join("") + "</ol>";
    }).join("");
  }

  window.ClientArch = { listHtml: listHtml };   // the static list in client-lead.html is this function's output
  var root = document.getElementById("client-arch");
  if (!root) return;

  /* ---------- markup ---------- */
  var fallback = root.querySelector(".ca-list"), about = document.querySelector(".cl-arch-text");
  var shell = document.createElement("div");
  shell.className = "ca-app";
  shell.innerHTML =
    '<div class="ca-main">' +
      '<div class="ca-board"><div class="ca-tabs" role="group" aria-label="Walk-throughs"></div><div class="ca-view"><p class="ca-wait">Loading the board…</p></div></div>' +
      '<section class="ca-read" aria-labelledby="ca-read-h" hidden><header><h3 id="ca-read-h" tabindex="-1">' + esc(fallback.querySelector("summary").textContent) + "</h3>" +
        '<button type="button" class="btn btn-quiet" data-ca="board">Show the board</button><p class="ca-why" role="status" hidden></p></header></section>' +
    "</div>" +
    '<section class="ca-side" aria-label="The step or block in words">' +
      '<div class="ca-now" aria-live="polite" aria-atomic="true"></div>' +
      '<div class="ca-acts">' +
        '<div class="ca-plays" role="group" aria-label="Walk-throughs this block appears in"></div>' +
        '<button type="button" class="btn btn-quiet" data-ca="back">Back to the walk-through</button>' +
        '<button type="button" class="btn btn-quiet" data-ca="about">About this system</button>' +
        '<button type="button" class="btn btn-quiet" data-ca="list">Read it as a list</button>' +
      "</div>" +
    "</section>";
  root.insertBefore(shell, root.firstChild);
  function $(q) { return shell.querySelector(q); }
  var boardBox = $(".ca-board"), tabs = $(".ca-tabs"), host = $(".ca-view"), read = $(".ca-read"), why = $(".ca-why");
  var side = $(".ca-side"), now = $(".ca-now"), plays = $(".ca-plays");
  var button = { board: $('[data-ca="board"]'), back: $('[data-ca="back"]'), about: $('[data-ca="about"]'), list: $('[data-ca="list"]') };
  side.insertBefore(about, $(".ca-acts"));
  read.appendChild(fallback.querySelector(".ca-list-body"));
  fallback.remove();

  /* ---------- state: what the panel shows, and whether the list stands in for the board ---------- */
  var spec = null, core = null, board = null, restored = false, drawn = null;
  var saved = ls();
  var S = {
    view: "walk",   // "walk" | "block" | "about"
    walk: saved && saved.s, variant: saved && saved.v,
    step: null,
    block: null,
    list: false,
    fail: ""           // "no-3d": the steps still play | "no-board"
  };
  function scenario() { return spec && (spec.scenarios.filter(function (s) { return s.id === S.walk; })[0] || spec.scenarios[0]); }

  function walkHtml() {
    var sc = scenario(), it = S.step && S.step.item;
    if (!sc) return "";
    if (!it) return "<h3>" + esc(sc.name) + "</h3><p>" + esc(sc.blurb) + '</p><p class="ca-dim">' + stepsOf(sc).length + " steps. Press Play, or go one at a time.</p>";
    var end = it.t === "end";
    return "<h3>" + esc(end ? it.title : it.name) + '</h3><p class="ca-dim">Step ' + (S.step.k + 1) + " of " + S.step.total + (it.note && !end ? ", " + esc(it.note) : "") + "</p>" +
      "<p>" + esc(end ? it.text : it.log) + "</p>" +
      (it.say ? '<p class="ca-say"><b>' + esc(it.say.title) + "</b> " + esc(it.say.detail) + "</p>" : "");
  }
  function blockHtml(n) {
    var kind = core.KINDS[n.kind] || ["", ""], color = core.CATEGORIES[kind[0]] || "";
    return "<h3>" + esc(n.name) + "</h3><dl><dt>Kind</dt><dd>" + '<i class="f3-kdot" data-cat="' + esc(kind[0]) + '" aria-hidden="true"></i>' + esc(kind[1]) +
      (color && color !== kind[1].toLowerCase() ? ' <span class="ca-dim">(' + esc(color) + ")</span>" : "") + "</dd>" +
      "<dt>Does</dt><dd>" + esc(n.does) + "</dd><dt>Runs on</dt><dd>" + esc(n.runs) + "</dd></dl>";
  }
  function render() {
    boardBox.hidden = S.fail === "no-board" || (S.list && !S.fail);
    read.hidden = !S.list && !S.fail;
    button.board.hidden = !!S.fail;
    why.hidden = !S.fail;
    why.textContent = S.fail === "no-3d" ? "The 3D view isn’t available right now. Play and Next still take you through the steps."
      : S.fail ? "The board could not load. This list has every block and step." : "";
    root.setAttribute("data-fail", S.fail);

    var view = boardBox.hidden ? "about" : S.view;
    var html = view === "block" ? blockHtml(board.model.N[S.block]) : view === "walk" ? walkHtml() : "";
    now.hidden = view === "about";
    about.hidden = view !== "about";
    if (html && html !== drawn) { drawn = html; now.innerHTML = html; }
    plays.hidden = view !== "block";
    button.back.hidden = view === "walk" || boardBox.hidden;
    button.about.hidden = button.list.hidden = view !== "walk";
    if (S.fail) button.list.hidden = true;
    var sc = scenario();
    Array.prototype.forEach.call(tabs.children, function (t) { t.setAttribute("aria-pressed", String(!!sc && t.getAttribute("data-walk") === sc.id)); });
  }

  /* ---------- the engine tells us the walk-through, the step and the block ---------- */
  function onVariant(info) {
    if (!restored) return;   // the engine starts on its first walk-through, which must not replace the saved one
    S.walk = info.scenario; S.variant = info.variant;
    ls({ s: info.scenario, v: info.variant });
    render();
  }
  function onStep(info) { S.step = info.item ? info : null; render(); }
  function chip() { return host.querySelector('.f3-chip[data-id="' + S.block + '"]'); }
  function onSelect() {
    if (board.selected) {
      S.view = "block"; S.block = board.selected;
      plays.innerHTML = spec.scenarios.filter(function (s) { return (board.model.N[S.block].scenarios || []).indexOf(s.id) >= 0; }).map(function (s) {
        return '<button type="button" class="sugg" data-play="' + esc(s.id) + '">Play: ' + esc(s.name) + "</button>";
      }).join("");
      hold();
    } else if (S.view === "block") {
      var lost = side.contains(document.activeElement);
      S.view = "walk";
      render();
      if (lost && chip()) chip().focus({ preventScroll: true });
      return;
    }
    render();
  }
  function hold() { if (board && board.current().playing) board.pause(); }
  function toWalk() {
    if (board && board.selected) board.select(null);
    S.view = "walk";
    render();
  }

  /* ---------- the learner's own presses ---------- */
  tabs.addEventListener("click", function (e) {
    var t = e.target.closest("[data-walk]");
    if (!t) return;
    toWalk();
    if (restored) board.useVariant(t.getAttribute("data-walk"));
    else { S.walk = t.getAttribute("data-walk"); S.variant = null; render(); }
  });
  side.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var act = b.getAttribute("data-ca"), id = b.getAttribute("data-play");
    if (id) {
      toWalk();
      board.useVariant(id);
      board.goTo(-1);
      board.play();
      host.querySelector(".f3-play").focus();
    } else if (act === "about") { hold(); S.view = "about"; render(); about.querySelector("h3").focus(); }
    else if (act === "list") { hold(); S.list = true; render(); $("#ca-read-h").focus(); }
    else if (S.view === "about") { S.view = "walk"; render(); button.about.focus(); }
    else board.select(null);
  });
  button.board.addEventListener("click", function () { S.list = false; render(); button.list.focus(); });
  // Capture: the engine stops the slider's arrow keys from bubbling.
  host.addEventListener("click", function (e) { if (board && e.target.closest('[data-act="play"], [data-act="fwd"], [data-act="back"]')) toWalk(); }, true);
  host.addEventListener("input", function () { if (board) toWalk(); }, true);
  host.addEventListener("keydown", function (e) {
    if (board && e.target.matches("input") && /^(Arrow|Home|End)/.test(e.key)) toWalk();
  }, true);

  /* ---------- load: the spec now, the engine and three.js when the tab opens ---------- */
  var specP = import(SPEC).then(function (m) {
    spec = m.default;
    if (window.FDE_clientBoard) window.FDE_clientBoard(spec);
    if (window.FDE_clientWords) (function each(o) {   // a batch with its own Week 1 has its own words on model access (client-v2.js)
      Object.keys(o).forEach(function (k) {
        if (typeof o[k] === "string") { var t = window.FDE_clientWords(o[k]); if (t !== o[k]) o[k] = t; }
        else if (o[k] && typeof o[k] === "object") each(o[k]);
      });
    })(spec);
    tabs.innerHTML = spec.scenarios.map(function (s) {
      return '<button type="button" class="ca-tab" data-walk="' + esc(s.id) + '" aria-label="' + esc(SHORT[s.id] ? SHORT[s.id] + ": " + s.name : s.name) + '">' + esc(SHORT[s.id] || s.name) + "</button>";
    }).join("");
    render();
  });
  specP.catch(function () { /* start() shows the list */ });

  function watch(stage) {
    var sync = function () {
      var failed = stage.classList.contains("f3-failed");
      if (failed === !!S.fail) return;
      S.fail = failed ? "no-3d" : "";
      // A 3D view that arrives late: someone already stepping gets the board, someone reading keeps the list.
      if (!failed) S.list = !S.step && !board.current().playing;
      var active = document.activeElement;
      render();
      if (active && shell.contains(active) && active.closest("[hidden]")) $("#ca-read-h").focus();
    };
    new MutationObserver(sync).observe(stage, { attributes: true, attributeFilter: ["class"] });
    sync();
  }
  var started = false;
  function start() {
    if (started) return;
    started = true;
    Promise.all([import(CORE), specP]).then(function (r) {
      core = r[0];
      host.innerHTML = "";
      board = core.mount(host, spec, { autoplay: false, drawer: "closed", callout: false, focus: true, onStep: onStep, onVariant: onVariant });
      var select = board.select;
      board.select = function (id) { select(id); onSelect(); };
      // The engine's own Escape listener was added at mount, so the block is already cleared here.
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && S.view === "block" && !board.selected) onSelect(); });
      if (S.walk) board.useVariant(S.walk, S.variant);
      restored = true;
      onVariant(board.current());
      watch(host.querySelector(".f3-stage"));
    }).catch(function () { S.fail = "no-board"; render(); });
  }
  document.addEventListener("fde:client-view", function (e) { if (e.detail === "architecture") start(); else hold(); });
  render();
})();
