/* { title, width, height, nodes: [{ id, step, x, y, w, h, label, kind?, detail? }],
     edges: [{ id, step, from, to, label?, bend?, dir?, lx?, ly? }], captions: [html, ...] }
   var d = FDEViz.stepDiagram(host, [specA, specB], { onDetail: fn }); d.set(part, step)
   Everything up to the step is drawn; later steps are hidden. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  var uid = 0;
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function plain(s) { return String(s || "").replace(/\s*\n\s*/g, " ").trim(); }
  function center(n) { return { x: n.x + n.w / 2, y: n.y + n.h / 2 }; }
  function anchor(n, tx, ty) {
    var c = center(n), dx = tx - c.x, dy = ty - c.y;
    if (!dx && !dy) return c;
    var s = Math.min(dx ? (n.w / 2) / Math.abs(dx) : Infinity, dy ? (n.h / 2) / Math.abs(dy) : Infinity);
    return { x: c.x + dx * s, y: c.y + dy * s };
  }

  function draw(spec, host, ids, onPick) {
    var svg = el("svg", { class: "sd-svg", viewBox: "0 0 " + spec.width + " " + spec.height, role: "img", "aria-labelledby": ids.label, preserveAspectRatio: "xMidYMid meet" });
    var defs = el("defs", {}, svg);
    var mk = el("marker", { id: ids.arrow, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
    el("path", { d: "M0,0 L10,5 L0,10 z", class: "sd-arrow" }, mk);
    var byId = {}, items = [];
    spec.nodes.forEach(function (n) { byId[n.id] = n; });
    var edgeL = el("g", {}, svg), nodeL = el("g", {}, svg), labelL = el("g", {}, svg);
    spec.edges.forEach(function (e) {
      var a = byId[e.from], b = byId[e.to];
      if (!a || !b) return;
      var ca = center(a), cb = center(b), pa = anchor(a, cb.x, cb.y), pb = anchor(b, ca.x, ca.y);
      var d = e.bend ? "M" + pa.x + "," + pa.y + " Q" + (pa.x + pb.x) / 2 + "," + ((pa.y + pb.y) / 2 + e.bend) + " " + pb.x + "," + pb.y
        : "M" + pa.x + "," + pa.y + " L" + pb.x + "," + pb.y;
      var g = el("g", { class: "sd-el sd-edge" }, edgeL);
      el("path", { d: d, "marker-end": e.dir === "-" ? null : "url(#" + ids.arrow + ")" }, g);
      items.push({ g: g, step: e.step });
      if (e.label) {
        var lg = el("g", { class: "sd-el sd-elabel" }, labelL);
        var x = (pa.x + pb.x) / 2 + (e.lx || 0), y = (pa.y + pb.y) / 2 + (e.bend ? e.bend / 2 : 0) - 6 + (e.ly || 0);
        el("text", { x: x, y: y, "text-anchor": "middle", class: "sd-halo" }, lg).textContent = e.label;
        el("text", { x: x, y: y, "text-anchor": "middle" }, lg).textContent = e.label;
        items.push({ g: lg, step: e.step });
      }
    });
    spec.nodes.forEach(function (n) {
      var ex = n.kind === "example";
      var g = el("g", { class: "sd-el sd-node" + (ex ? " sd-example" : "") + (n.detail ? " sd-pick" : "") }, nodeL);
      el("rect", { x: n.x, y: n.y, width: n.w, height: n.h, rx: ex ? 6 : 10 }, g);
      var lines = String(n.label).split("\n"), lh = ex ? 15 : 16;
      var y0 = ex ? n.y + 20 : n.y + n.h / 2 - (lines.length - 1) * lh / 2 + 4.5;
      lines.forEach(function (ln, i) {
        el("text", { x: ex ? n.x + 12 : n.x + n.w / 2, y: y0 + i * lh, "text-anchor": ex ? "start" : "middle" }, g).textContent = ln;
      });
      if (n.detail) {
        g.setAttribute("tabindex", "-1");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", plain(n.label) + ": show detail");
        g.addEventListener("click", function () { onPick(n); });
        g.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); onPick(n); } });
      }
      items.push({ g: g, step: n.step, node: n });
    });
    host.appendChild(svg);
    return { svg: svg, items: items };
  }

  function stepDiagram(host, specs, opts) {
    opts = opts || {};
    specs = (specs || []).filter(function (s) { return s && s.nodes && s.nodes.length; });
    var n = ++uid, base = "sd" + n;
    host.classList.add("sd");
    host.innerHTML =
      '<p class="sd-title" id="' + base + '-t"></p>' +
      '<div class="sd-stage"></div>' +
      '<p class="sd-cap" id="' + base + '-cap" aria-live="polite"></p>' +
      '<div class="sd-detail" id="' + base + '-detail" hidden></div>' +
      '<p class="sd-label sr-only" id="' + base + '-label"></p>';
    var stage = host.querySelector(".sd-stage"), cap = host.querySelector(".sd-cap"), title = host.querySelector(".sd-title");
    var detail = host.querySelector(".sd-detail"), label = host.querySelector(".sd-label");
    var drawn = [], part = -1, step = -1;
    function pick(node) {
      detail.hidden = false;
      detail.innerHTML = "<b></b> <span></span>";
      detail.querySelector("b").textContent = plain(node.label).replace(/[.!?]$/, "") + ".";
      detail.querySelector("span").innerHTML = node.detail;   // lesson's own trusted markup
      if (opts.onDetail) opts.onDetail(node);
    }
    function set(p, s) {
      if (!specs.length) return;
      p = Math.max(0, Math.min(specs.length - 1, p | 0));
      s = Math.max(0, s | 0);
      if (p !== part) {
        part = p; step = -1;
        if (!drawn[p]) drawn[p] = draw(specs[p], stage, { label: base + "-label", arrow: base + "-a" + p }, pick);
        drawn.forEach(function (d, i) { if (d) d.svg.style.display = i === p ? "" : "none"; });
        title.textContent = specs[p].title || "";
        detail.hidden = true;
      }
      // a diagram whose first boxes are step 1 (Week 5) starts there, not blank on an empty step 0
      var steps = drawn[p].items.map(function (it) { return it.step; }).filter(function (k) { return typeof k === "number"; });
      if (steps.length) s = Math.max(s, Math.min.apply(null, steps));
      if (s === step) return;
      var forward = s > step;
      step = s;
      var shown = [];
      drawn[p].items.forEach(function (it) {
        var on = it.step <= s;
        it.g.toggleAttribute("data-on", on);
        it.g.toggleAttribute("data-hot", it.step === s);
        it.g.toggleAttribute("data-enter", on && it.step === s && forward && !(reduce && reduce.matches));
        if (it.node) {
          if (it.node.detail) it.g.setAttribute("tabindex", on ? "0" : "-1");
          if (on) shown.push(plain(it.node.label));
        }
      });
      cap.innerHTML = (specs[p].captions && specs[p].captions[s]) || "";
      label.textContent = ((specs[p].title ? specs[p].title + ". " : "") + "Showing: " + shown.join("; ") + ".").replace(/([.!?])\.$/, "$1");
    }
    return { set: set, get count() { return specs.length; }, get part() { return part; }, get step() { return step; } };
  }

  window.FDEViz = window.FDEViz || {};
  window.FDEViz.stepDiagram = stepDiagram;
})();
