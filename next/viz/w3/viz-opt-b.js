/* Drawn only from the time, so scrubbing and stepping work. Waits come from VizDetail.holds, so both views start
   and end them together. */
(function () {
  "use strict";
  if (!window.VizOpt || !window.VizMotion) return;
  var VM = window.VizMotion;
  var ROW = 54, VIS = 6;                     // px per message row (as .ob-row in viz-opt-b.css), rows in view

  function renderer(o) {
    var still = !!(o && o.still);
    var R = {}, V, D, plan, entries, lanes = [], laneX = {}, rows = [], acts = [], body, head, view, inner, detail, dot, dotl;
    var lastKey = null, pkOpt = null, nRows = 0, scroller, stage, lastLane = null, holds = [], headW = 0;
    function node(id) { for (var i = 0; i < V.nodes.length; i++) if (V.nodes[i].id === id) return V.nodes[i]; return { label: id }; }

    R.mount = function (b, ctx) {
      V = ctx.map; D = ctx.DT.DAYS[ctx.day]; body = b;
      b.classList.add("ob");
      b.innerHTML = '<div class="ob-scroll"><div class="ob-stage"><div class="ob-head"></div><div class="ob-view"><div class="ob-inner"></div></div></div></div><div class="vo-detail ob-detail"></div>';
      head = b.querySelector(".ob-head"); view = b.querySelector(".ob-view"); inner = b.querySelector(".ob-inner"); detail = b.querySelector(".ob-detail");
      scroller = b.querySelector(".ob-scroll"); stage = b.querySelector(".ob-stage");
    };

    R.load = function (p, es, ctx) {
      plan = p; entries = es; lastKey = null; lastLane = null; headW = 0;
      var esc = ctx.esc, P = VM.PACE;
      pkOpt = { lead: P.lead, tail: 0.3, fade: true, minTravel: P.minTravel, maxTravel: P.maxTravel };
      var order = (D && D.lanes) || V.nodes.map(function (n) { return n.id; });
      var show = still ? VM.usedBy(p) : p.shown;
      lanes = order.filter(function (id) { return show.indexOf(id) >= 0; });
      show.forEach(function (id) { if (lanes.indexOf(id) < 0) lanes.push(id); });
      laneX = {};
      lanes.forEach(function (id, i) { laneX[id] = (i + 0.5) / lanes.length * 100; });
      stage.style.setProperty("--n", String(Math.max(1, lanes.length)));
      if (scroller.scrollLeft) scroller.scrollLeft = 0;
      head.innerHTML = lanes.map(function (id) {
        return '<span class="ob-lane" data-l="' + esc(id) + '" style="left:' + laneX[id].toFixed(3) + "%;width:" + (100 / lanes.length - 1).toFixed(3) + '%">' + esc(node(id).label) + "</span>";
      }).join("");
      var st = p.stops, atStop = st.map(function (s0) {
        for (var i = 0; i < es.length; i++) if (es[i].focus == null && Math.abs(es[i].at - s0.t) < 1e-9 && es[i].node === s0.id) return es[i];
        return null;
      });
      rows = []; acts = [];
      for (var k = 1; k < st.length; k++) {
        var a = st[k - 1].id, b2 = st[k].id, x0 = laneX[a], x1 = laneX[b2];
        var md = (x0 + x1) / 2;
        rows.push({ k: k, a: a, b: b2, x0: x0, x1: x1, back: x1 < x0, al: md < 30 ? "l" : md > 70 ? "r" : "c", e: atStop[k] });
      }
      nRows = Math.max(1, rows.length);
      // A wait is amber whether or not the request comes back.
      holds = p.mode === "trace" ? [] : ctx.DT.holds(p, es);
      for (var j = 0; j < st.length; j++) {
        var id = st[j].id, end = j + 1, hd = null;
        holds.forEach(function (h) { if (h.stop === j) hd = h; });
        if (hd && hd.back >= 0) end = hd.back;
        var last = Math.max(0, st.length - 2);
        acts.push({ id: id, r0: Math.min(last, Math.max(0, j - 1)), r1: Math.min(last, Math.max(j, end - 1)), j: j, wait: !!hd, hold: hd });
      }
      var H = rows.length ? rows.length * ROW + 18 : 0;
      inner.style.height = H + "px";
      view.style.height = Math.max(1, Math.min(VIS, rows.length || 1)) * ROW + 18 + "px";
      view.toggleAttribute("data-empty", !rows.length);
      inner.innerHTML =
        lanes.map(function (id) { return '<i class="ob-life" data-l="' + esc(id) + '" style="left:' + laneX[id].toFixed(3) + '%"></i>'; }).join("") +
        acts.map(function (a2, i) {
          return '<i class="ob-act"' + (a2.wait ? " data-wait" : "") + ' data-a="' + i + '" style="left:' + laneX[a2.id].toFixed(3) + "%;top:" + (a2.r0 * ROW + 24) + "px;height:" + ((a2.r1 - a2.r0) * ROW + 12) + 'px"></i>';
        }).join("") +
        rows.map(function (r, i) {
          var l = Math.min(r.x0, r.x1), w = Math.abs(r.x1 - r.x0), mid = (r.x0 + r.x1) / 2, e = r.e;
          var lab = e ? '<span class="ob-k">' + esc(e.k) + "</span>" + (e.code ? '<code class="ob-c">' + esc(e.code) + "</code>" : "") : "";
          return '<div class="ob-row" data-r="' + i + '" style="top:' + (i * ROW) + 'px">' +
            '<span class="ob-lab"' + (e && e.tone ? ' data-tone="' + e.tone + '"' : "") + ' style="left:' + (r.al === "l" ? l : r.al === "r" ? l + w : mid).toFixed(3) + '%">' + lab + "</span>" +
            '<span class="ob-msg' + (r.back ? " ob-back" : "") + '" style="left:' + l.toFixed(3) + "%;width:" + w.toFixed(3) + '%"><i class="ob-line"></i><i class="ob-tip"></i></span></div>';
        }).join("") +
        '<span class="ob-start"></span><span class="ob-dotl"><span class="ob-dot"></span></span>';
      dot = inner.querySelector(".ob-dot"); dotl = inner.querySelector(".ob-dotl");
      var s0 = inner.querySelector(".ob-start");
      if (st.length) { s0.style.left = laneX[st[0].id] + "%"; s0.style.top = "26px"; } else s0.style.display = "none";
    };

    function rowEls() { return inner.querySelectorAll(".ob-row"); }
    var BASE = { c: "-50%", l: "0%", r: "-100%" };

    R.draw = function (v, t, shown, ctx) {
      var rd = ctx.reduce(), tt = v.t, st = plan.stops;
      var onLane = null, wide = still ? stage.clientWidth || 0 : 0;
      if (wide !== headW) {      // names that don't fit side by side stand on end
        headW = wide;
        stage.removeAttribute("data-upright");
        stage.toggleAttribute("data-upright", Array.prototype.some.call(head.children, function (el) {
          var r = document.createRange();
          r.selectNodeContents(el);
          return r.getBoundingClientRect().width > el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) * 2;
        }));
      }
      Array.prototype.forEach.call(head.children, function (el) {
        var n = v.nodes[el.getAttribute("data-l")] || { vis: 0, active: false, lit: 0 };
        el.style.opacity = n.vis.toFixed(3);
        el.toggleAttribute("data-now", !!n.active);
        el.toggleAttribute("data-lit", n.lit > 0.5);      // in focus from the step that lights it, not from the start
        if (n.active) onLane = el.getAttribute("data-l");
      });
      // Narrow, the lanes scroll sideways: the lane the request is on comes into view once each time it changes.
      if (onLane !== lastLane) {
        lastLane = onLane;
        var sw = scroller.scrollWidth || 0, cw = scroller.clientWidth || 0;
        if (onLane && sw > cw + 1) {
          var x = laneX[onLane] / 100 * sw, left = scroller.scrollLeft || 0;
          if (x < left + 56 || x > left + cw - 56) {
            var to = Math.max(0, Math.min(sw - cw, x - cw / 2));
            if (typeof scroller.scrollTo === "function") scroller.scrollTo({ left: to, behavior: rd ? "auto" : "smooth" });
            else scroller.scrollLeft = to;
          }
        }
      }
      Array.prototype.forEach.call(inner.querySelectorAll(".ob-life"), function (el) {
        var n = v.nodes[el.getAttribute("data-l")] || { vis: 0 };
        el.style.opacity = n.vis.toFixed(3);
      });
      var pk = st.length ? VM.packetAt(st, tt, plan.duration, pkOpt) : null, reached = -1, travel = -1, f = 0;
      for (var i = 0; i < st.length; i++) if (tt >= st[i].t) reached = i;
      if (!rd && pk && pk.a !== pk.b && pk.f > 0 && pk.f < 1) { travel = pk.i + 1; f = pk.f; }
      var cursor = travel >= 0 ? travel - 2 + f : reached - 1;
      inner.querySelector(".ob-start").style.opacity = pk || reached >= 0 ? "1" : "0";   // no dot on a lane before the request sets off
      var els = rowEls(), labOn = {};
      shown.forEach(function (s) { labOn[s.e.stage] = s.op; });
      rows.forEach(function (r, ri) {
        var el = els[ri], msg = el.querySelector(".ob-msg"), line = el.querySelector(".ob-line"), tip = el.querySelector(".ob-tip"), lab = el.querySelector(".ob-lab");
        var p = r.k <= reached ? 1 : r.k === travel ? f : 0;
        msg.style.opacity = p > 0 ? "1" : "0";
        line.style.transform = "scaleX(" + p.toFixed(4) + ")";
        tip.style.opacity = p >= 1 ? "1" : "0";
        var op = r.e ? (labOn[r.e.stage] || 0) : 0;
        lab.style.opacity = op.toFixed(3);
        lab.style.transform = "translate(" + BASE[r.al] + ", " + ((1 - op) * 4).toFixed(2) + "px)";
        el.toggleAttribute("data-cur", r.k === reached && op > 0);
      });
      var open = ctx.DT.holdAt(holds, tt, plan.duration);
      Array.prototype.forEach.call(inner.querySelectorAll(".ob-act"), function (el, ai) {
        var a = acts[ai], on = reached >= a.j;
        var g = !on ? 0 : a.r1 === a.r0 ? 1 : Math.max(0, Math.min(1, (cursor - a.r0) / (a.r1 - a.r0)));
        el.style.opacity = on ? "1" : "0";
        el.style.transform = "scaleY(" + Math.max(on ? 0.0001 : 0, g).toFixed(4) + ")";
        el.toggleAttribute("data-holding", !!a.hold && a.hold === open);
      });
      var cur = travel >= 0 ? rows[travel - 1] : null;
      if (cur) { dot.style.opacity = "1"; dotl.style.transform = "translate(" + VM.lerp(cur.x0, cur.x1, f).toFixed(3) + "%, " + ((travel - 1) * ROW + 30) + "px)"; }
      else dot.style.opacity = "0";
      var off = Math.max(0, Math.min(nRows - VIS, cursor + 1 - (VIS - 1))) * ROW;
      inner.style.transform = off > 0 ? "translateY(" + (-off).toFixed(1) + "px)" : "";
      var curE = null, foc = [];
      shown.forEach(function (s) { if (!s.cur) return; if (s.e.focus != null) foc.push(s); else curE = s; });
      var key = curE ? "b" + curE.e.stage : foc.length ? "f" + foc[0].e.stage : "";
      if (key !== lastKey) {
        lastKey = key;
        var esc = ctx.esc;
        if (curE) {
          var e = curE.e;
          var line = e.text ? esc(e.text).replace(/`([^`]+)`/g, "<code>$1</code>") : esc(e.note);
          detail.innerHTML = '<p><span class="vo-dk"' + (e.tone ? ' data-tone="' + e.tone + '"' : "") + ">" + esc(e.k) + "</span>" + (line ? " " + line : "") + "</p>" +
            (e.code ? "<p><code>" + esc(e.code) + "</code></p>" : "") +
            (e.gloss.length ? '<p class="vo-dg">' + e.gloss.map(function (g) { return esc(g[0]) + ", " + esc(g[1]); }).join(". ") + ".</p>" : "");
        } else if (foc.length) {
          detail.innerHTML = "<ul>" + foc.map(function (s) { return '<li><span class="vo-dk">' + esc(node(s.e.node).label) + "</span> " + esc(s.e.note) + "</li>"; }).join("") + "</ul>";
        } else detail.innerHTML = "";
      }
      var dop = curE ? curE.op : foc.length ? foc[0].op : 0;
      detail.style.opacity = dop.toFixed(3);
    };
    R.words = function () { return lastKey ? { key: lastKey, box: detail, last: detail } : null; };
    R.reset = function () { lastKey = null; lastLane = null; };
    return R;
  }

  window.VizOptB = { renderer: renderer };
})();
