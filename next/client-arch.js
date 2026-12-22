/* client-arch.js (copied from the direction D mockup, d/client-arch.js; one change, marked below): the Juniper Vale Mutual architecture board on the client page.
   Mounts board/specs/jv-architecture.js into section#client-arch with the d/board engine (session cards,
   Previous / Play / Next, run-details drawer), plus one paired text panel that follows the current step.
   - The section reads fine before anything loads: a list of the blocks and the walk-throughs is built from the
     spec as soon as the script runs (and NOTES-arch.md has the same list as static markup for no-JS pages).
   - The board itself (engine + three.js) loads only when the section comes near the viewport.
   - Without WebGL, or if the engine can't load, the list opens and the recorder (or the list alone) carries it.
   Host page needs: board/flow3d.css, client-arch.css, the three.js import map, and this script (defer).
   Pass 4: the board fills the Architecture tab; a side column holds a mockup toggle, "Show this week's approved
   changes", which reloads the board with the spec's withProposals() (two ghost blocks, labelled with who approved
   them) and checks the learner's decisions on record (window.FDESim) for each.
   Per-viewer convenience only: the last walk-through picked is kept in localStorage, wrapped in try/catch. */
(function () {
  "use strict";
  var here = document.currentScript && document.currentScript.src ? document.currentScript.src : location.href;
  var CORE = new URL("board/flow3d-core.js", here).href;
  var SPEC = new URL("board/specs/jv-architecture.js", here).href;
  var KEY = "fde-d-client-arch";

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
  function listHtml(spec) {
    var byId = {};
    spec.nodes.forEach(function (n) { byId[n.id] = n; });
    var laneOrder = ["app", "data", "files", "green"];
    var blocks = spec.nodes.slice().sort(function (a, b) {
      return laneOrder.indexOf(a.lane) - laneOrder.indexOf(b.lane) || a.col - b.col;
    });
    var h = '<p class="ca-list-k">The blocks</p><ol class="ca-blocks">' + blocks.map(function (n) {
      return "<li><b>" + esc(n.name) + "</b>" + (n.lane === "green" ? " (greenfield, not built yet)" : "") + ". " + esc(n.does) + "</li>";
    }).join("") + "</ol>";
    spec.scenarios.forEach(function (sc) {
      var steps = [];
      (sc.steps || []).forEach(function walk(s) {
        if (s.together) { s.together.forEach(function (t) { (Array.isArray(t) ? t : [t]).forEach(walk); }); return; }
        if (s.end) steps.push("<li><b>" + esc(stop(s.title)) + "</b> " + esc(s.text) + "</li>");
        else if (s.log) steps.push("<li>" + esc(stop(s.log)) + (s.say ? ' <span class="ca-q">' + esc(s.say.title) + ": " + esc(s.say.detail) + "</span>" : "") + "</li>");
      });
      h += '<p class="ca-list-k">' + esc(sc.name) + "</p><ol class=\"ca-steps\">" + steps.join("") + "</ol>";
    });
    return h;
  }

  window.ClientArch = { listHtml: listHtml };   // also used to write the static list in NOTES-arch.md
  var root = document.getElementById("client-arch");
  if (!root) return;

  /* ---------- markup: the board fills the panel; a side column holds the toggle, the legend and the step text ---------- */
  var fallback = root.querySelector(".ca-list");
  var note = document.querySelector(".cl-arch-text");
  var shell = document.createElement("div");
  shell.className = "ca ca-app";
  shell.innerHTML =
    '<div class="ca-board" id="ca-board"><p class="ca-wait">The board loads when this view opens. The list beside it has the same steps.</p></div>' +
    '<div class="ca-side" id="ca-side">' +
      '<div class="ca-head"><h3 id="client-arch-h">How the Loss Desk system fits together</h3>' +
      "<p>The system the last contractor left, as the Week 1 handover describes it. Pick a walk-through, then step through it with Next.</p></div>" +
      '<div class="ca-prop"><button type="button" class="ca-toggle" id="ca-prop" aria-pressed="false" aria-describedby="ca-mock">' +
        '<span class="ca-sw" aria-hidden="true"><i></i></span><span>Show this week’s approved changes</span></button>' +
        '<p class="ca-mock" id="ca-mock">Mockup of a planned feature</p><div class="ca-legend" id="ca-legend" hidden></div></div>' +
      '<div class="ca-step" id="ca-step" aria-live="polite"><p class="ca-step-k">Walk-throughs</p><p>Three walk-throughs through the handover’s clues. Each step’s text shows here.</p></div>' +
    "</div>";
  root.setAttribute("aria-labelledby", "client-arch-h");
  root.insertBefore(shell, root.firstChild);
  /* client-lead.html: the lead service does not hand the page a decision ledger yet, so the mockup toggle
     ("Mockup of a planned feature") stays hidden; see fde-program/lead-workspace-d/element-map.md. */
  shell.querySelector(".ca-prop").hidden = true;
  var sideCol = shell.querySelector("#ca-side");
  if (note) sideCol.appendChild(note);
  if (!fallback) {
    fallback = document.createElement("details");
    fallback.className = "ca-list";
    fallback.innerHTML = '<summary>The system and its walk-throughs, as a list</summary><div class="ca-list-body"><p>Loading the list…</p></div>';
  }
  sideCol.appendChild(fallback);
  var host = shell.querySelector("#ca-board");
  var cap = shell.querySelector("#ca-step");
  var toggle = shell.querySelector("#ca-prop"), legend = shell.querySelector("#ca-legend");
  function openList() { if (fallback.tagName === "DETAILS") fallback.open = true; }

  /* ---------- the paired text: follows the board's current step ---------- */
  var variantNow = null;
  function onVariant(info) {
    variantNow = info;
    ls({ s: info.scenario, v: info.variant });
    cap.innerHTML = '<p class="ca-step-k">' + esc(info.scenarioName) + "</p>" +
      "<p>" + esc(info.blurb) + "</p>" +
      '<p class="ca-hint">' + info.list.length + " steps. Press Next under the board to take the first one.</p>";
  }
  function onStep(info) {
    var it = info.item;
    if (!it) { if (variantNow) onVariant(variantNow); return; }
    var title = it.t === "end" ? it.title : it.name;
    var body = it.t === "end" ? it.text : it.log;
    cap.innerHTML = '<p class="ca-step-k">Step ' + (info.k + 1) + " of " + info.total + "</p>" +
      '<p class="ca-step-t"><b>' + esc(title) + "</b>" + (it.note && it.t !== "end" ? " <span>" + esc(it.note) + "</span>" : "") + "</p>" +
      "<p>" + esc(body) + "</p>" +
      (it.say ? '<p class="ca-say"><b>' + esc(it.say.title) + "</b> " + esc(it.say.detail) + "</p>" : "");
  }

  /* ---------- load: the spec now (it builds the list), the engine and three.js when the view opens ---------- */
  var mod = null, board = null, showing = false;
  var specP = import(SPEC).then(function (m) {
    mod = m;
    if (window.FDE_clientWords) (function each(o) {   // a batch with its own Week 1 has its own words on model access (client-v2.js)
      Object.keys(o).forEach(function (k) {
        if (typeof o[k] === "string") { var t = window.FDE_clientWords(o[k]); if (t !== o[k]) o[k] = t; }
        else if (o[k] && typeof o[k] === "object") each(o[k]);
      });
    })(m.default);
    var body = fallback.querySelector(".ca-list-body");
    if (body) body.innerHTML = listHtml(m.default);
    return m.default;
  });
  specP.catch(function () {
    var body = fallback.querySelector(".ca-list-body");
    if (body) body.innerHTML = "<p>The list could not load. Reload the page to try again.</p>";
    toggle.disabled = true;
  });

  /* ---------- the approved-changes overlay (mockup): ghost blocks, labelled with who approved them ---------- */
  function onRecord(text) {
    var S = window.FDESim;
    return !!(S && S.decisions && S.decisions("juniper-vale").some(function (d) { return d.kind === "agreed" && d.text === text; }));
  }
  function drawLegend() {
    if (!mod || !mod.proposals) { legend.hidden = true; return; }
    legend.hidden = !showing;
    legend.innerHTML = '<ul class="ca-leg">' + mod.proposals.items.map(function (p) {
      var on = onRecord(p.decision);
      return '<li><span class="ca-ghost" aria-hidden="true"></span><span><b>' + esc(p.decision) + "</b>" +
        "<span>Proposed by you, approved by the " + esc(/^\S+\s+[A-Z][a-z]/.test(p.approver) ? p.approver : p.approver.charAt(0).toLowerCase() + p.approver.slice(1)) + ".</span>" +
        '<span class="ca-rec" data-on="' + on + '">' + (on ? "On your record" : "Not on your record yet: it appears once the lead agrees in the Week 1 chat") + "</span></span></li>";
    }).join("") + "</ul>";
  }
  function setProposals(on) {
    showing = on;
    toggle.setAttribute("aria-pressed", on);
    drawLegend();
    if (board && mod && mod.withProposals) {
      var cur = variantNow;
      board.load(on ? mod.withProposals(mod.default) : mod.default);
      if (cur) board.useVariant(cur.scenario, cur.variant);
    }
  }
  toggle.addEventListener("click", function () { if (mod) setProposals(!showing); });
  document.addEventListener("fde:sim-changed", drawLegend);

  var started = false;
  function start() {
    if (started) return;
    started = true;
    host.setAttribute("aria-busy", "true");
    host.innerHTML = '<p class="ca-wait">Loading the board…</p>';
    Promise.all([import(CORE), specP]).then(function (r) {
      host.innerHTML = "";
      board = r[0].mount(host, showing && mod.withProposals ? mod.withProposals(r[1]) : r[1], { autoplay: false, drawer: "closed", callout: false, focus: true, onStep: onStep, onVariant: onVariant });
      host.removeAttribute("aria-busy");
      var saved = ls();
      if (saved && saved.s) board.useVariant(saved.s, saved.v);
      // the engine marks its stage when WebGL or three.js is missing; then the list carries the picture
      var stage = host.querySelector(".f3-stage");
      if (stage && "MutationObserver" in window) {
        var mo = new MutationObserver(function () {
          if (stage.classList.contains("f3-failed")) { root.setAttribute("data-no3d", ""); openList(); mo.disconnect(); }
        });
        mo.observe(stage, { attributes: true, attributeFilter: ["class"] });
      }
    }).catch(function () {
      host.removeAttribute("aria-busy");
      root.setAttribute("data-no3d", "");
      host.innerHTML = '<p class="ca-wait">The board could not load. The list beside it has every block and step.</p>';
      cap.innerHTML = '<p class="ca-step-k">Walk-throughs</p><p>Open the list to read them step by step.</p>';
      openList();
    });
  }

  /* the board mounts the first time it is on screen (the Architecture tab opens it) */
  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); start(); }
    }, { rootMargin: "240px 0px" });
    io.observe(host);
  } else start();
  document.addEventListener("fde:client-view", function (e) { if (e.detail === "architecture") setTimeout(start, 0); });
})();
