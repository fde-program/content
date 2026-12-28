/* w5-hops.js: the Week 5 lessons' branching view.
   Loaded after w3-viz.js. Scenes with hop data (window.W3VIZ.scenes[n].hops) open one hop at a time, in step with the list
   on the left; every other scene, and every "Change one thing" run, stays on the day's map (w3-viz.js).
   Nodes, links and check lists are exported from the real query results (the lesson's own queries, run December 22). Motion only moves and fades,
   reduced motion gets the end state, and everything works from the keyboard. */
(function () {
  "use strict";
  var V = window.W3VIZ, base = window.FDEViz && window.FDEViz.stepDiagram;
  if (!V || !base || !V.scenes.some(function (s) { return s.hops; })) return;
  var EASE = "cubic-bezier(0.23, 1, 0.32, 1)", NS = "http://www.w3.org/2000/svg";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  function lists(s) { return document.querySelectorAll('.w5-hops[data-scene="' + s + '"]'); }
  function markLists(s, h) {
    Array.prototype.forEach.call(lists(s), function (l) {
      Array.prototype.forEach.call(l.querySelectorAll("button[data-h]"), function (b) {
        if (+b.getAttribute("data-h") === h) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      });
    });
  }

  function stepDiagram(host, diagrams, o) {
    host.innerHTML = '<div class="hv-base"></div><div class="hv" hidden>' +
      '<p class="hv-title"></p><div class="hv-body"><div class="hv-main"><div class="hv-stage" role="group"><svg class="hv-edges" aria-hidden="true"><defs><marker id="hv-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.8 L7 4 L0 7.2 Z"/></marker></defs></svg><div class="hv-layer" aria-hidden="true"></div></div>' +
      '<div class="hv-bar"><button type="button" class="btn btn-outline" data-go="-1">Back</button><span class="hv-count"></span><button type="button" class="btn btn-outline" data-go="1">Next hop</button></div>' +
      '<p class="hv-cap" aria-live="polite"></p></div><div class="hv-list" hidden><p class="hv-list-h"></p><ol></ol></div></div></div>';
    var baseHost = host.querySelector(".hv-base"), hv = host.querySelector(".hv"), map = base(baseHost, diagrams, o);
    var stage = host.querySelector(".hv-stage"), svg = host.querySelector(".hv-edges"), cap = host.querySelector(".hv-cap"), title = host.querySelector(".hv-title");
    var list = host.querySelector(".hv-list"), listH = host.querySelector(".hv-list-h"), listOl = list.querySelector("ol"), count = host.querySelector(".hv-count");
    var body = host.querySelector(".hv-body"), main = host.querySelector(".hv-main"), layer = host.querySelector(".hv-layer");
    var prev = host.querySelector('[data-go="-1"]'), next = host.querySelector('[data-go="1"]');
    var scene = -1, hop = -1, pick = null, els = {}, lines = [];

    function quick() { return reduce.matches || !stage.animate || !stage.clientWidth; }
    function isHop(s) { return !!(V.scenes[s] && V.scenes[s].hops); }
    /* The branching view is this chapter's Diagram, so the board's own Diagram and Lanes buttons always act on what is
       drawn: Diagram opens the hops, Lanes draws the same step as lanes on the day's map. */
    function wanted() { return isHop(scene) && map.view !== "lanes"; }
    /* Asking for a hop asks for this chapter's Diagram, but it is not the learner's standing choice of view: switch
       without writing it down (setView keeps the choice only when the learner clicks the radio), and tell the page so
       the board's own buttons say what is drawn. */
    function toDiagram() {
      if (map.view === "trace") return;
      map.setView("trace");
      document.dispatchEvent(new CustomEvent("vo:view", { detail: { view: "trace", from: "w5-hops" } }));
    }
    function showing(which) { hv.hidden = !which; baseHost.hidden = which; document.dispatchEvent(new CustomEvent("fde-viz-change")); }
    // when every hop has a check list, the list is the point: it goes under the buttons, above the picture, so it is in view
    function arrange(sc) {
      var first = sc.hops.every(function (h) { return h.list; });
      if (first === hv.hasAttribute("data-list-first")) return;
      hv.toggleAttribute("data-list-first", first);
      if (first) { main.appendChild(list); main.appendChild(stage); } else { main.prepend(stage); body.appendChild(list); }
    }

    function build(s) {
      var sc = V.scenes[s];
      Object.keys(els).forEach(function (id) { els[id].remove(); });
      lines.forEach(function (l) { l.el.remove(); }); els = {}; lines = []; pick = null; arrange(sc);
      stage.setAttribute("aria-label", sc.name);
      stage.style.setProperty("--rows", sc.rows || 5);
      sc.edges.forEach(function (e) {
        var p = document.createElementNS(NS, "path"); p.setAttribute("class", "hv-e"); p.setAttribute("marker-end", "url(#hv-arrow)");
        p.setAttribute("data-type", e[2]); svg.appendChild(p);
        // the arrow keeps the link's real direction; branches are followed left to right, whichever way the link points
        var back = sc.nodes[e[1]].x < sc.nodes[e[0]].x; lines.push({ a: e[0], b: e[1], f: back ? e[1] : e[0], t: back ? e[0] : e[1], type: e[2], el: p, on: false });
      });
      Object.keys(sc.nodes).forEach(function (id) {
        var n = sc.nodes[id], b = document.createElement("button");
        b.type = "button"; b.className = "hv-n"; b.setAttribute("data-n", id); b.setAttribute("data-kind", n.kind); b.setAttribute("aria-pressed", "false");
        b.style.left = n.x + "%"; b.style.top = n.y + "%"; b.hidden = true;
        b.innerHTML = '<span class="hv-box"><b>' + esc(n.label) + '</b><span class="hv-sub"></span><span class="hv-end"></span></span>';
        b.addEventListener("click", function () { choose(pick === id ? null : id); });
        stage.appendChild(b); els[id] = b;
      });
    }
    // side to side between columns, top to bottom inside one, so a link never runs under a box it doesn't belong to
    function ends(a, b) {
      if (Math.abs(a.x - b.x) > Math.min(a.w, b.w) * 0.6) { var s = b.x > a.x ? 1 : -1, p = { x: a.x + s * (a.w / 2 + 1), y: a.y }, q = { x: b.x - s * (b.w / 2 + 3), y: b.y }, m = (p.x + q.x) / 2; return { p: p, q: q, c: " C" + n1(m) + " " + n1(p.y) + " " + n1(m) + " " + n1(q.y) + " " }; }
      var v = b.y > a.y ? 1 : -1; return { p: { x: a.x, y: a.y + v * (a.h / 2 + 1) }, q: { x: b.x, y: b.y - v * (b.h / 2 + 3) }, c: " L" };
    }
    function n1(x) { return x.toFixed(1); }
    function boxOf(id) { var n = V.scenes[scene].nodes[id], b = els[id]; return { x: stage.clientWidth * n.x / 100, y: stage.clientHeight * n.y / 100, w: b.offsetWidth, h: b.offsetHeight }; }
    function draw() {
      if (scene < 0 || !isHop(scene) || !stage.clientWidth) return;
      svg.setAttribute("viewBox", "0 0 " + stage.clientWidth + " " + stage.clientHeight);
      lines.forEach(function (l) {
        if (!l.on) return;
        var e = ends(boxOf(l.a), boxOf(l.b)), p = e.p, q = e.q;
        l.p = p; l.q = q; l.el.setAttribute("d", "M" + n1(p.x) + " " + n1(p.y) + e.c + n1(q.x) + " " + n1(q.y));
      });
    }
    function along(id, h) {                              // the clicked node, all it came from and all it leads to
      var on = lines.filter(function (l) { return h.n.indexOf(l.a) >= 0 && h.n.indexOf(l.b) >= 0 && linkOn(l, h); }), keep = {}; keep[id] = 1;
      function walk(at, from, to) { on.forEach(function (l) { if (l[from] === at && !keep["_" + from + l[to]]) { keep["_" + from + l[to]] = 1; keep[l[to]] = 1; walk(l[to], from, to); } }); }
      walk(id, "f", "t"); walk(id, "t", "f"); return keep;
    }
    function linkOn(l, h) { return !h.links || h.links.indexOf(l.type) >= 0; }
    function paint() {
      var sc = V.scenes[scene], h = sc.hops[hop], keep = pick ? along(pick, h) : null;
      Object.keys(els).forEach(function (id) {
        var b = els[id], fade = keep ? !keep[id] : (h.fade || []).indexOf(id) >= 0;
        b.toggleAttribute("data-fade", fade); b.setAttribute("aria-pressed", String(pick === id));
        b.toggleAttribute("data-lit", !keep && (h.lit || []).indexOf(id) >= 0);
      });
      lines.forEach(function (l) { l.el.toggleAttribute("data-fade", keep ? !(keep[l.a] && keep[l.b]) : (h.fade || []).indexOf(l.a) >= 0 || (h.fade || []).indexOf(l.b) >= 0); });
      if (pick) { var n = sc.nodes[pick], e = (h.ends || {})[pick]; cap.innerHTML = "<b>" + esc(n.label) + ".</b> " + esc((h.say || {})[pick] || n.say || "") + (e ? " This branch ends here: " + esc(e) + "." : "") + ' <span class="hv-hint">Pick it again, or press Esc, to see every branch.</span>'; }
      else cap.innerHTML = '<b>' + esc(h.t) + '.</b> <span class="hv-long">' + esc(h.c) + "</span>";
    }
    function choose(id) { pick = id; paint(); }
    function go(h) {
      var sc = V.scenes[scene]; h = Math.max(0, Math.min(sc.hops.length - 1, h));
      var forward = h > hop, cur = sc.hops[h], fresh = [], still = quick();
      hop = h; pick = null;
      Object.keys(els).forEach(function (id) {
        var b = els[id], on = cur.n.indexOf(id) >= 0, was = !b.hidden, box = b.firstChild;
        b.hidden = !on;
        b.querySelector(".hv-sub").textContent = (cur.sub || {})[id] || sc.nodes[id].sub || "";
        var end = (cur.ends || {})[id]; b.querySelector(".hv-end").textContent = end || ""; b.toggleAttribute("data-end", !!end);
        if (on && !was) { fresh.push(id); if (!still) box.animate([{ opacity: 0, transform: "scale(0.94)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: 160, easing: EASE, fill: "backwards" }); }
        else { box.style.opacity = ""; box.style.transform = ""; }
      });
      lines.forEach(function (l) { l.on = cur.n.indexOf(l.a) >= 0 && cur.n.indexOf(l.b) >= 0 && linkOn(l, cur); l.el.style.display = l.on ? "" : "none"; });
      draw(); paint();
      layer.textContent = "";      // a dot belongs to the hop that sent it; one left from the hop before is stale
      if (!still && forward) lines.forEach(function (l) {  // one small dot per new link, all at once: that is the branching
        if (!l.on || !l.p || fresh.indexOf(l.b) < 0 && fresh.indexOf(l.a) < 0) return;
        var d = document.createElement("span"); d.className = "hv-dot"; layer.appendChild(d);
        var u = l.f === l.a ? l.p : l.q, v = l.f === l.a ? l.q : l.p;
        d.animate([{ opacity: 0, transform: "translate(" + n1(u.x) + "px," + n1(u.y) + "px)" }, { opacity: 1, offset: 0.5 }, { opacity: 0, transform: "translate(" + n1(v.x) + "px," + n1(v.y) + "px)" }], { duration: 420, easing: EASE }).finished.then(function () { d.remove(); }, function () { d.remove(); });
      });
      count.textContent = "Hop " + (hop + 1) + " of " + sc.hops.length; prev.disabled = hop === 0; next.disabled = hop === sc.hops.length - 1;
      list.hidden = !cur.list; hv.toggleAttribute("data-list", !!cur.list);
      if (cur.list) { listH.textContent = cur.list.h; listOl.innerHTML = cur.list.rows.map(function (r) { return '<li data-s="' + (r.s || "open") + '"><b>' + esc(r.t) + "</b>" + (r.w ? "<span>" + esc(r.w) + "</span>" : "") + "</li>"; }).join(""); }
      markLists(scene, hop);
    }
    function set(p, s) {
      s = Math.max(0, Math.min(V.scenes.length - 1, s | 0));
      map.set(p, s);
      var fresh = s !== scene; scene = s;
      if (!isHop(s)) { hop = -1; showing(false); return; }
      showing(wanted());
      if (fresh) { hop = -1; title.textContent = V.scenes[s].name; build(s); go(0); }
    }
    host.addEventListener("click", function (e) { var b = e.target.closest("[data-go]"); if (b) go(hop + +b.getAttribute("data-go")); });
    host.addEventListener("keydown", function (e) {
      if (hv.hidden) return;
      if (e.key === "Escape" && pick) { choose(null); e.stopPropagation(); }
      else if (e.key === "ArrowRight" && !next.disabled) { go(hop + 1); e.preventDefault(); }
      else if (e.key === "ArrowLeft" && !prev.disabled) { go(hop - 1); e.preventDefault(); }
    });
    document.addEventListener("w3:trace", function () { showing(false); });
    document.addEventListener("vo:view", function () { var w = wanted(); showing(w); if (w) draw(); });
    document.addEventListener("w5:hop", function (e) {
      if (!isHop(e.detail.scene)) return;
      toDiagram();                                       // asking for a hop asks for the branching view
      if (scene !== e.detail.scene) set(0, e.detail.scene);
      showing(true); go(e.detail.hop); draw();
    });
    if (window.ResizeObserver) new ResizeObserver(draw).observe(stage);
    // everything else the player offers stays the player's: only the scene, the hop and the name of what is drawn differ
    var self = Object.create(map);
    Object.defineProperties(self, {
      set: { value: set },
      hop: { get: function () { return hop; } },
      showing: { get: function () { return hv.hidden ? "" : V.scenes[scene].name; } }
    });
    return self;
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".w5-hops button[data-h]"); if (!b) return;
    document.dispatchEvent(new CustomEvent("w5:hop", { detail: { scene: +b.closest(".w5-hops").getAttribute("data-scene"), hop: +b.getAttribute("data-h") } }));
  });
  window.FDEViz.stepDiagram = stepDiagram;
})();
