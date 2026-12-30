/* The log is as tall as the chapter's tallest step (--oa-h), so nothing below it jumps. Waits use VizDetail.holds,
   the same clock as Sequence lanes. */
(function () {
  "use strict";
  if (!window.VizOpt || !window.VizMotion) return;
  var VM = window.VizMotion, Y = 0.66;

  function renderer(o) {
    var still = !!(o && o.still);
    function longest(s) { return Math.max.apply(null, String(s).split(/[\s-]+/).map(function (w) { return w.length; })); }
    var R = {}, V, NODES = {}, EDGES = [], world, layer, dot, log, list, plan, entries, items = [], ctxRef, lastCur = -2;
    var holds = [], hitems = [], used = [], keys = [], measure = true, lastW = -1, ro = null;
    var KEY = '<li>This step</li><li class="key-ok">Passed</li><li class="key-bad">Risk or refused</li><li class="key-wait" hidden>Waiting for a person</li>';
    var codeTx = function (s, esc) { return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>"); };
    function node(id) { for (var i = 0; i < V.nodes.length; i++) if (V.nodes[i].id === id) return V.nodes[i]; return { x: 50, y: 50, label: id }; }

    R.mount = function (body, ctx) {
      V = ctx.map; ctxRef = ctx;
      var esc = ctx.esc;
      body.classList.add("oa");
      body.innerHTML = '<div class="oa-stage"><div class="oa-world">' +
        '<svg class="oa-edges" viewBox="0 0 100 66" preserveAspectRatio="none" aria-hidden="true">' +
        V.edges.map(function (e) {
          var a = node(e[0]), b = node(e[1]);
          return '<g data-e="' + esc(e[0] + " " + e[1]) + '"><line class="oa-e" x1="' + a.x + '" y1="' + a.y * Y + '" x2="' + b.x + '" y2="' + b.y * Y + '"/>' +
            '<line class="oa-e-hot" x1="' + a.x + '" y1="' + a.y * Y + '" x2="' + a.x + '" y2="' + a.y * Y + '"/></g>';
        }).join("") + "</svg>" +
        V.nodes.map(function (n) {
          return '<div class="oa-n" data-n="' + esc(n.id) + '" style="left:' + n.x + "%;top:" + n.y + '%"><div class="oa-box"' + (still ? ' style="--w:' + longest(n.tag || n.label) + '"' : "") + '><span class="oa-l"' + (n.tag ? ' title="' + esc(n.label) + '">' + esc(n.tag) : ">" + esc(n.label)) +
            '</span><span class="oa-st" aria-hidden="true"></span><span class="oa-rip" aria-hidden="true"></span><span class="oa-hr" aria-hidden="true"></span></div></div>';
        }).join("") +
        '<div class="oa-layer" aria-hidden="true"><span class="oa-dot"></span></div></div></div>' +
        (still ? '<ul class="oa-key">' + KEY + "</ul>" : "") + '<div class="oa-log"><ol class="oa-list"></ol></div>';
      // The map is one image to a screen reader, so the key is said again after it.
      if (still) body.parentNode.insertAdjacentHTML("afterend", '<ul class="sr-only" aria-label="Key">' + KEY + "</ul>");
      keys = still ? ctx.host.querySelectorAll(".key-wait") : [];
      world = body.querySelector(".oa-world"); layer = body.querySelector(".oa-layer"); dot = body.querySelector(".oa-dot");
      log = body.querySelector(".oa-log"); list = body.querySelector(".oa-list");
      Array.prototype.forEach.call(body.querySelectorAll("[data-n]"), function (el) {
        NODES[el.getAttribute("data-n")] = { el: el, box: el.firstChild, st: el.querySelector(".oa-st"), rip: el.querySelector(".oa-rip"), hr: el.querySelector(".oa-hr"), now: null, tone: null, k: null, hold: false };
      });
      // A step wraps onto more lines when narrow.
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { var w = log.offsetWidth || 0; if (w && w !== lastW) { measure = true; ctxRef.redraw(); } });
        ro.observe(log);
      }
      EDGES = Array.prototype.map.call(body.querySelectorAll("[data-e]"), function (g) {
        var p = g.getAttribute("data-e").split(" ");
        return { g: g, hot: g.querySelector(".oa-e-hot"), A: node(p[0]), B: node(p[1]) };
      });
    };

    R.load = function (p, es, ctx) {
      plan = p; entries = es; lastCur = -2; measure = true;
      holds = p.mode === "trace" ? [] : ctx.DT.holds(p, es);
      used = VM.usedBy(p);
      Array.prototype.forEach.call(keys, function (li) { li.hidden = !holds.length && !es.some(function (e) { return e.tone === "wait"; }); });
      var esc = ctx.esc, seen = {}, prevNode = null;
      var gloss = function (list0) {
        var gl = list0.filter(function (g) { if (seen[g[0]]) return false; seen[g[0]] = 1; return true; });
        return gl.length ? '<p class="oa-gl">' + gl.map(function (g) { return "<b>" + esc(g[0]) + "</b>, " + esc(g[1]); }).join(". ") + ".</p>" : "";
      };
      list.innerHTML = es.map(function (e, i) {
        var head = e.focus != null ? (e.focus === 0 || e.node !== prevNode ? node(e.node).label : "") : e.k;
        prevNode = e.node;
        var li = '<li class="oa-i" data-i="' + i + '"' + (e.tone ? ' data-tone="' + e.tone + '"' : "") + (e.focus != null ? " data-focus" : "") + ">" +
          (head ? '<p class="oa-k">' + esc(head) + "</p>" : "") +
          (e.code ? '<p class="oa-code"><code>' + esc(e.code) + "</code></p>" : "") +
          (e.text ? '<p class="oa-note">' + codeTx(e.text, esc) + "</p>" : e.note ? '<p class="oa-note">' + esc(e.note) + "</p>" : "") +
          gloss(e.gloss) + "</li>";
        holds.forEach(function (h) {
          if (h.e !== e) return;
          li += '<li class="oa-i oa-hold" data-h="' + h.i + '" data-tone="wait"><p class="oa-k">Waiting on ' + esc(h.who) + "</p>" +
            (h.why ? '<p class="oa-note">' + esc(h.why) + "</p>" : "") + gloss(h.gloss) + "</li>";
        });
        return li;
      }).join("");
      items = []; hitems = [];
      Array.prototype.forEach.call(list.children, function (li) {
        if (li.getAttribute("data-h") != null) hitems[+li.getAttribute("data-h")] = li; else items[+li.getAttribute("data-i")] = li;
      });
      log.scrollTop = 0;
    };
    function fit() {
      var w = log.offsetWidth || 0;
      if (!w) return;                                    // not laid out (this view is hidden): measure when shown
      measure = false; lastW = w;
      log.setAttribute("data-measure", "");
      var hgt = items.map(function (li) { return li.offsetHeight || 0; }), hh = hitems.map(function (li) { return li.offsetHeight || 0; });
      log.removeAttribute("data-measure");
      var gap = 14, best = 0, by = {};
      entries.forEach(function (e, i) { (by[e.stage] = by[e.stage] || []).push(hgt[i]); });
      var cs = -1;
      plan.stages.forEach(function (s, k) {
        if (by[k]) cs = k;
        var hs = (by[cs] || []).slice(), open = ctxRef.DT.holdAt(holds, s.capAt, plan.duration);
        if (open) hs.push(hh[open.i] || 0);
        var sum = hs.reduce(function (a, b) { return a + b; }, 0) + gap * Math.max(0, hs.length - 1);
        if (sum > best) best = sum;
      });
      log.style.setProperty("--oa-h", best ? Math.ceil(best) + "px" : "");
    }

    R.draw = function (v, t, shown, ctx) {
      var rd = ctx.reduce();
      if (measure) fit();
      var hold = ctx.DT.holdAt(holds, v.t, plan.duration), held = hold ? hold.node : null;
      var breath = hold ? (rd ? 0.55 : 0.3 + 0.4 * (0.5 - 0.5 * Math.cos(2 * Math.PI * (v.t - hold.from) / 1.8))) : 0;
      var f = v.frame, k = still ? 1 : f.k;
      var txp = Math.max(100 - 100 * k, Math.min(0, 50 - k * f.cx)), typ = Math.max(100 - 100 * k, Math.min(0, 50 - k * f.cy));
      world.style.transform = k === 1 ? "" : "translate(" + txp.toFixed(3) + "%," + typ.toFixed(3) + "%) scale(" + k.toFixed(4) + ")";
      var tone = {}, kind = {}, cur = null;
      shown.forEach(function (s) { if (s.e.focus != null) return; if (s.e.tone) tone[s.e.node] = s.e.tone; else if (tone[s.e.node] && s.e.node) delete tone[s.e.node]; if (s.cur) cur = s.e; });
      if (cur && cur.row == null) kind[cur.node] = cur.k;      // a run's row names its part already
      Object.keys(NODES).forEach(function (nid) {
        var it = NODES[nid], s = v.nodes[nid] || { vis: 0, lit: 0, active: false, since: null };
        var vis = still ? 1 : s.vis;
        it.el.toggleAttribute("data-out", still && used.indexOf(nid) < 0);      // its place on the day's map stays, as an outline
        var bump = s.since != null && s.since < 0.42 ? 0.05 * Math.sin(Math.PI * s.since / 0.42) : 0;
        it.el.style.opacity = vis.toFixed(3);
        it.el.style.visibility = vis < 0.01 ? "hidden" : "";
        it.box.style.transform = vis >= 1 && !bump ? "" : "translateY(" + ((1 - vis) * 8).toFixed(2) + "px) scale(" + (0.96 + 0.04 * vis + bump).toFixed(4) + ")";
        it.box.style.setProperty("--lit", s.lit.toFixed(3));
        it.el.toggleAttribute("data-lit", s.lit > 0.5);
        if (it.now !== s.active) { it.now = s.active; it.el.toggleAttribute("data-now", s.active); }
        var tn = tone[nid] || null;
        if (it.tone !== tn) { it.tone = tn; if (tn) it.el.setAttribute("data-tone", tn); else it.el.removeAttribute("data-tone"); }
        var hd = nid === held;
        if (it.hold !== hd) { it.hold = hd; it.el.toggleAttribute("data-hold", hd); }
        it.hr.style.opacity = hd ? breath.toFixed(3) : "0";
        var kw = hd ? (still ? "Waiting" : "Waiting on " + hold.who) : s.active && kind[nid] ? kind[nid] : "";
        if (still && (longest(kw) > 11 || kw === it.el.querySelector(".oa-l").textContent)) kw = "";   // too long for the block, or its own name again: the card says it
        if (it.k !== kw) { it.k = kw; it.st.textContent = kw; it.el.toggleAttribute("data-k", !!kw); }
        var rip = v.ping && v.ping.id === nid ? v.ping.p : null;
        it.rip.style.opacity = rip == null ? "0" : ((1 - rip) * 0.6).toFixed(3);
        it.rip.style.transform = rip == null ? "" : "scale(" + (1 + 0.16 * VM.ease(rip)).toFixed(4) + ")";
      });
      v.edges.forEach(function (e, i) {
        var E = EDGES[i];
        E.g.style.opacity = (still ? Math.max(0.4, e.vis) : e.vis).toFixed(3);
        E.g.toggleAttribute("data-walked", e.walked);
        if (e.hot) {
          var o = e.fwd ? E.A : E.B, d = e.fwd ? E.B : E.A;
          E.hot.setAttribute("x1", o.x); E.hot.setAttribute("y1", o.y * Y);
          E.hot.setAttribute("x2", VM.lerp(o.x, d.x, e.p).toFixed(3)); E.hot.setAttribute("y2", (VM.lerp(o.y, d.y, e.p) * Y).toFixed(3));
          E.hot.style.opacity = "1";
        } else E.hot.style.opacity = "0";
      });
      if (v.packet) {
        var pk = v.packet, transit = rd ? 0 : VM.ease(Math.min(pk.f, 1 - pk.f) / 0.12);
        layer.style.transform = "translate(" + pk.x.toFixed(3) + "%," + pk.y.toFixed(3) + "%)";
        dot.style.opacity = (pk.op * transit).toFixed(3);
        dot.toggleAttribute("data-hold", !!held && (pk.f <= 0 || pk.f >= 1 || pk.a === pk.b) && (pk.f >= 1 ? pk.b : pk.a) === held);
      } else { dot.style.opacity = "0"; dot.removeAttribute("data-hold"); }
      var vis = {}, curI = -1;
      shown.forEach(function (s) { var i = entries.indexOf(s.e); vis[i] = s; if (s.cur) curI = Math.max(curI, i); });
      items.forEach(function (li, i) {
        var s = vis[i];
        if (!s) { li.style.opacity = "0"; li.style.visibility = "hidden"; li.removeAttribute("data-cur"); return; }
        li.style.visibility = "";
        li.style.opacity = s.op.toFixed(3);
        li.style.transform = s.op >= 1 ? "" : "translateY(" + ((1 - s.op) * 10).toFixed(2) + "px)";
        li.toggleAttribute("data-cur", !!s.cur);
      });
      hitems.forEach(function (li, i) {
        var h = holds[i], x = v.t - h.from;
        if (x < -1e-9) { li.style.opacity = "0"; li.style.visibility = "hidden"; li.removeAttribute("data-holding"); return; }
        var op = rd ? 1 : VM.ease(x / 0.25);
        li.style.visibility = "";
        li.style.opacity = op.toFixed(3);
        li.style.transform = op >= 1 ? "" : "translateY(" + ((1 - op) * 10).toFixed(2) + "px)";
        li.toggleAttribute("data-holding", hold === h);
      });
      if (curI !== lastCur) {
        lastCur = curI;
        var li = items[curI];
        if (li && log.scrollHeight > log.clientHeight) {
          var top = li.offsetTop - log.clientHeight + li.offsetHeight + 12;
          log.scrollTop = Math.max(0, Math.min(li.offsetTop - 8, Math.max(log.scrollTop, top)));
        } else if (curI < 0) log.scrollTop = 0;
      }
    };
    R.words = function () {
      var on = list.querySelectorAll("[data-cur], [data-holding]"), last = on[on.length - 1];
      return last ? { key: lastCur + " " + on.length, box: list, last: last } : null;
    };
    R.reset = function () { lastCur = -2; measure = true; };
    R.destroy = function () { if (ro) ro.disconnect(); };
    return R;
  }

  window.VizOptA = { renderer: renderer };
})();
