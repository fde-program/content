/* No DOM and no dependencies, so Node can load it too. The lesson video template still has its own copy of these
   timing functions; switching it to this file is not done. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VizMotion = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function lerp(a, b, p) { return a + (b - a) * p; }

  function segAt(segs, t) { var s = segs[0]; for (var i = 0; i < segs.length; i++) if (t >= segs[i].start) s = segs[i]; return s; }

  // A frame is a flat object of numbers, so any set of keys can be eased.
  function frameAt(segs, t, o) {
    o = o || {};
    var dur = o.dur == null ? 1.6 : o.dur, f = {}, k;
    var from = o.from || (segs[0] && segs[0].frame) || {};
    for (k in from) f[k] = from[k];
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (o.skip && o.skip(s)) continue;
      if (t < s.start) break;
      var p = o.snap ? 1 : ease((t - s.start) / dur);
      for (k in s.frame) f[k] = f[k] == null ? s.frame[k] : lerp(f[k], s.frame[k], p);
    }
    return f;
  }

  // The packet waits on the part being talked about, then arrives at the next one as it is named.
  function travel(gap, o) {
    o = o || {};
    var lo = o.minTravel == null ? 0.35 : o.minTravel, hi = o.maxTravel == null ? 1.4 : o.maxTravel;
    return Math.max(lo, Math.min(hi, gap));
  }

  // stops: [{ id, t, st }] in time order. Returns null when no packet shows, else { a, b, f, i, op }: f of the way
  // from stop a to stop b, i the stop it last reached, op its fade in.
  function packetAt(stops, t, end, o) {
    o = o || {};
    if (!stops || !stops.length) return null;
    var lead = o.lead == null ? 0.4 : o.lead, tail = o.tail == null ? 0.3 : o.tail;
    if (t < stops[0].t - lead || t > end - tail) return null;
    var op = o.fade ? ease((t - (stops[0].t - lead)) / lead) * (1 - ease((t - (end - tail - 0.25)) / 0.25)) : 1;
    if (t <= stops[0].t) return { a: stops[0].id, b: stops[0].id, f: 0, i: t === stops[0].t ? 0 : -1, op: op };
    for (var i = 0; i < stops.length - 1; i++) {
      var a = stops[i], b = stops[i + 1];
      if (t >= a.t && t < b.t) {
        var d = travel(b.t - a.t, o);
        return { a: a.id, b: b.id, f: ease((t - (b.t - d)) / d), i: i, op: op };
      }
    }
    var z = stops[stops.length - 1];
    return { a: z.id, b: z.id, f: 0, i: stops.length - 1, op: op };
  }

  // p is linear unless { trace: "eased" }, which ends the lit trace under the packet.
  function traceAt(stops, t, o) {
    o = o || {};
    var out = [];
    for (var i = 0; i < (stops || []).length - 1; i++) {
      var a = stops[i], b = stops[i + 1];
      if (a.id === b.id) continue;
      var d = travel(b.t - a.t, o), x = (t - (b.t - d)) / d;
      out.push({ a: a.id, b: b.id, p: o.trace === "eased" ? ease(x) : clamp01(x), st: b.st, i: i + 1 });
    }
    return out;
  }

  function stopStateAt(stops, id, t) { var st = null; for (var i = 0; i < stops.length; i++) if (stops[i].id === id && t >= stops[i].t) st = stops[i].st; return st; }
  function markAt(marks, id, t) {
    var m = null;
    for (var i = 0; i < (marks || []).length; i++) if (marks[i].id === id && t >= marks[i].t) m = { st: marks[i].st, t: marks[i].t };
    return m;
  }
  function sinceArrival(stops, id, t) { var at = null; for (var i = 0; i < stops.length; i++) if (stops[i].id === id && t >= stops[i].t) at = stops[i].t; return at == null ? null : t - at; }

  // Throws on a missing or ambiguous anchor instead of guessing. segs: [{ id, captions: [{ text, start, end }] }].
  function cues(segs) {
    var BY = {};
    segs.forEach(function (s) { BY[s.id] = s; });
    function cap0(id, k) { var c = BY[id] && BY[id].captions[k]; if (!c) throw new Error("cue: " + id + " has no sentence " + k); return c; }
    function C(id, k) { return cap0(id, k).start; }
    function CE(id, k) { return cap0(id, k).end; }
    function W(id, k, kw) {
      var c = cap0(id, k), w = c.text.split(/\s+/), m = /^(.*?)(?:@(\d+))?$/.exec(kw), n = +(m[2] || 0);
      var hits = w.map(function (x, i) { return x.indexOf(m[1]) === 0 ? i : -1; }).filter(function (i) { return i >= 0; });
      if (!hits.length) throw new Error('cue: "' + m[1] + '" not in ' + id + " sentence " + k);
      if (!n && hits.length > 1) throw new Error('cue: "' + m[1] + '" occurs ' + hits.length + " times in " + id + " sentence " + k + "; use " + m[1] + "@N");
      if (n > hits.length) throw new Error("cue: " + kw + " has only " + hits.length + " matches in " + id + " sentence " + k);
      return c.start + (c.end - c.start) * (hits[(n || 1) - 1] / w.length);
    }
    function at(id, a) { return typeof a === "number" ? C(id, a) : (typeof a[1] === "number" ? C(id, a[0]) + (CE(id, a[0]) - C(id, a[0])) * a[1] : W(id, a[0], a[1])); }
    return { C: C, CE: CE, W: W, at: at };
  }

  function chunks(captions) {
    var out = [];
    captions.forEach(function (c) {
      var w = c.text.split(/\s+/), n = w.length;
      if (n <= 15) { out.push(c); return; }
      var parts = Math.ceil(n / 13), per = n / parts, i0 = 0;
      for (var k = 1; k <= parts; k++) {
        var i1 = k === parts ? n : Math.round(per * k);
        for (var j = i1; j > i0 + 5 && k < parts; j--) if (/[,:;]$/.test(w[j - 1])) { i1 = j; break; }
        out.push({ text: w.slice(i0, i1).join(" "), start: c.start + (c.end - c.start) * i0 / n, end: k === parts ? c.end : c.start + (c.end - c.start) * i1 / n - 0.25 });
        i0 = i1;
      }
    });
    return out;
  }

  // The page passes lead 0, so a caption is never ahead of the motion.
  function captionAt(list, t, o) {
    o = o || {};
    var lead = o.lead == null ? 0.05 : o.lead, hold = o.hold == null ? 0.25 : o.hold, c = null;
    for (var i = 0; i < list.length; i++) if (t >= list[i].start - lead && t < list[i].end + hold) c = list[i];
    if (!c) return null;
    return { c: c, op: ease((t - c.start + lead) / 0.2) * (1 - ease((t - c.end - lead) / 0.2)) };
  }

  // Seconds. min is the least time between two captions; hop is one move of the packet and its pause.
  var PACE = {
    min: 1.2,
    revealStep: 0.09,
    revealFade: 0.45,
    read: 1.3,
    focusFade: 0.4,
    lead: 0.45,
    hop: 1.45,
    last: 2.2,
    minTravel: 0.35, maxTravel: 0.8,
    rowMin: 1.6, rowMax: 3.2, rowPerWord: 0.09, rowBase: 0.9
  };
  function pace(o) { var p = {}, k; for (k in PACE) p[k] = PACE[k]; for (k in (o || {})) p[k] = o[k]; return p; }

  function nodeOf(map, id) { for (var i = 0; i < map.nodes.length; i++) if (map.nodes[i].id === id) return map.nodes[i]; return null; }
  function labelOf(map, id) { var n = nodeOf(map, id); return n ? n.label : id; }
  function hasEdge(map, a, b) { return map.edges.some(function (e) { return (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a); }); }
  function uniq(a) { var out = []; a.forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); return out; }
  function andList(xs) { return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]; }

  // Percent of the stage. Parts are about 19% wide and 12% tall; k stays between 1 and 1.2 so labels never grow
  // much.
  function fitFrame(map, ids) {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    ids.forEach(function (id) { var n = nodeOf(map, id); if (!n) return; x0 = Math.min(x0, n.x - 11); x1 = Math.max(x1, n.x + 11); y0 = Math.min(y0, n.y - 9); y1 = Math.max(y1, n.y + 9); });
    if (x0 > x1) return { k: 1, cx: 50, cy: 50 };
    var k = Math.max(1, Math.min(1.2, 96 / (x1 - x0), 96 / (y1 - y0)));
    return { k: +k.toFixed(3), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  function dedupePath(p) { var out = []; (p || []).forEach(function (id) { if (out[out.length - 1] !== id) out.push(id); }); return out; }

  function pathStages(map, path, t0, P, stages, stops, capOf) {
    var seen = [];
    path.forEach(function (id, k) {
      var t = k === 0 ? t0 + P.lead : stops[stops.length - 1].t + P.hop;
      stops.push({ id: id, t: t, st: "hot" });
      var cap = capOf ? capOf(k, id, seen) : (k === 0 ? "Starts at " + labelOf(map, id) : seen.indexOf(id) >= 0 ? "Back to " + labelOf(map, id) : labelOf(map, path[k - 1]) + " to " + labelOf(map, id));
      stages.push({ kind: k === 0 ? "start" : "hop", start: k === 0 ? t0 : t, capAt: t, motionAt: t, node: id, from: k ? path[k - 1] : null, cap: cap, names: [id] });
      seen.push(id);
    });
  }

  function finish(plan, P) {
    var st = plan.stages;
    for (var i = 0; i < st.length; i++) { st[i].i = i; st[i].end = i + 1 < st.length ? st[i + 1].start : null; }
    var last = st[st.length - 1];
    last.end = last.capAt + (last.hold != null ? Math.max(last.hold, P.min) : last.kind === "hop" || last.kind === "start" ? P.last : Math.max(P.read, P.min));
    plan.duration = last.end;
    return plan;
  }

  // map: { title, nodes: [{ id, label, x, y }], edges: [[a, b]], scenes: [{ s, l, p, c }] }. o.prevShown: ids
  // already on screen, which stay; o.frameFrom: the frame to ease from.
  function planScene(map, si, o) {
    o = o || {};
    var P = pace(o.pace), sc = map.scenes[si];
    var path = dedupePath(sc.p).filter(function (id) { return nodeOf(map, id); });
    var shown = uniq((sc.s || []).concat(path)).filter(function (id) { return nodeOf(map, id); });
    var lit = (sc.l || []).filter(function (id) { return shown.indexOf(id) >= 0; });
    if (!lit.length && !path.length) lit = shown.slice();
    // What this step is about: the parts it lights, or the part its request starts from. The map coming in was a step
    // of its own in which nothing was marked, so a chapter opened on a drawing that said nothing. Instead these parts
    // are there and marked from the first frame, and the rest of the map comes in around them.
    var head = lit.length ? lit : path.length ? [path[0]] : [];
    var order = uniq(head.concat(path, shown));
    var prev = o.prevShown || [];
    var plan = { mode: "scene", scene: si, title: map.title, sceneCaption: sc.c || "", shown: order, hide: prev.filter(function (id) { return order.indexOf(id) < 0; }),
      reveal: [], lit: [], stops: [], marks: [], stages: [], frameFrom: o.frameFrom || null, frame: fitFrame(map, order), map: map };
    var j = 0, rEnd = 0;
    order.forEach(function (id) {
      if (prev.indexOf(id) >= 0) { plan.reveal.push({ id: id, t: -1 }); return; }
      if (head.indexOf(id) >= 0) { plan.reveal.push({ id: id, t: -P.revealFade }); return; }   // in before the step opens
      var t = 0.15 + P.revealStep * j++;
      plan.reveal.push({ id: id, t: t });
      rEnd = Math.max(rEnd, t + P.revealFade);
    });
    rEnd = Math.max(rEnd, 0.3);
    var t = 0;
    if (lit.length) {
      lit.forEach(function (id) { plan.lit.push({ id: id, t: -P.focusFade }); });              // lit before the step opens
      plan.stages.push({ kind: "focus", start: 0, capAt: 0, motionAt: 0, node: null, cap: "In focus: " + andList(lit.map(function (id) { return labelOf(map, id); })), names: lit.slice() });
      t = P.read;
    }
    if (path.length) pathStages(map, path, lit.length ? t : -P.lead, P, plan.stages, plan.stops);
    plan.stages[0].start = 0;
    var done = finish(plan, P);
    var floor = rEnd + P.min;                        // the chapter runs at least until the whole map is in
    if (done.duration < floor) { done.stages[done.stages.length - 1].end = floor; done.duration = floor; }
    return done;
  }

  // The parts a step uses: the ones its request stops at, the ones it lights, and the ones side by side with a stop, on
  // another way between the same two parts (the request walks one of several reads that run at once). A step with none
  // of these uses all it shows.
  function usedBy(plan) {
    var at = plan.stops.map(function (x) { return x.id; });
    var leads = function (a, b) { return plan.map.edges.some(function (e) { return e[0] === a && e[1] === b; }); };
    var beside = plan.shown.filter(function (id) { return at.some(function (_, k) { return k > 1 && leads(at[k - 2], id) && leads(id, at[k]); }); });
    var ids = uniq(at.concat(plan.lit.map(function (x) { return x.id; }), beside));
    return ids.length ? ids : plan.shown;
  }

  // rows: [{ k, t, ok }]; ids: the part of the map for each row, or null to stay where it is; capHtml(i): the row's
  // caption.
  function planTrace(map, si, rows, ids, o) {
    o = o || {};
    var P = pace(o.pace), sc = map.scenes[si] || { s: [] };
    var shown = uniq((sc.s || []).concat(ids.filter(Boolean))).filter(function (id) { return nodeOf(map, id); });
    var prev = o.prevShown || [];
    var order = uniq(ids.filter(Boolean).concat(shown));
    var plan = { mode: "trace", scene: si, title: map.title, sceneCaption: "", shown: order, hide: prev.filter(function (id) { return order.indexOf(id) < 0; }),
      reveal: [], lit: [], stops: [], marks: [], stages: [], frameFrom: o.frameFrom || null, frame: fitFrame(map, order), map: map };
    var j = 0, rEnd = 0;
    order.forEach(function (id) {
      if (prev.indexOf(id) >= 0) { plan.reveal.push({ id: id, t: -1 }); return; }
      var t = 0.05 + 0.06 * j++;
      plan.reveal.push({ id: id, t: t });
      rEnd = Math.max(rEnd, t + P.revealFade * 0.8);
    });
    var t = Math.max(rEnd, P.lead), last = null, seen = [];
    rows.forEach(function (r, i) {
      var id = ids[i], words = String(r.t || "").split(/\s+/).length + String(r.k || "").split(/\s+/).length;
      var st = r.ok === true ? "ok" : r.ok === false ? "bad" : "mid";
      var cap = id ? (last == null ? "Starts at " + labelOf(map, id) : id === last ? labelOf(map, id) : seen.indexOf(id) >= 0 ? "Back to " + labelOf(map, id) : labelOf(map, last) + " to " + labelOf(map, id)) : (last ? labelOf(map, last) : "");
      if (id && id !== last) plan.stops.push({ id: id, t: t, st: "hot" });
      if (id) plan.marks.push({ id: id, st: st, t: t });
      var dur = Math.max(P.min, Math.min(P.rowMax, Math.max(P.rowMin, P.rowBase + P.rowPerWord * words)));
      plan.stages.push({ kind: "row", start: i === 0 ? 0 : t, capAt: t, motionAt: t, node: id || last, from: last, cap: cap, capHtml: o.capHtml ? o.capHtml(i) : cap, row: i, names: id ? [id] : [], hold: dur });
      if (id) { seen.push(id); last = id; }
      t += dur;
    });
    if (!plan.stages.length) plan.stages.push({ kind: "reveal", start: 0, capAt: Math.max(rEnd, 0.3), motionAt: Math.max(rEnd, 0.3), node: null, cap: "The map for this chapter", names: order.slice() });
    return finish(plan, P);
  }

  function captionStage(plan, t) { var k = -1; for (var i = 0; i < plan.stages.length; i++) if (t >= plan.stages[i].capAt) k = i; return k; }

  // o.reduce: each stage is shown settled, with no travel, zoom, rise or ripple.
  function sceneAt(plan, t, o) {
    o = o || {};
    var P = pace(o.pace), reduce = !!o.reduce, st = plan.stages;
    t = Math.max(0, Math.min(plan.duration, t));
    if (reduce) t = segAt(st, t).capAt;
    var k = captionStage(plan, t), stage = k >= 0 ? st[k] : null;
    var out = { t: t, stage: k, cap: stage ? stage.cap : "", capHtml: stage ? (stage.capHtml || stage.cap) : "", capOp: stage ? (reduce ? 1 : ease((t - stage.capAt) / 0.2)) : 0, nodes: {}, edges: [], packet: null, ping: null, frame: null };
    var active = null;
    for (var i = 0; i < plan.stops.length; i++) if (t >= plan.stops[i].t) active = plan.stops[i].id;
    if (stage && stage.kind === "row") active = stage.node;
    // What the step is about, so both views can mark it: the part the request is on, or, on a stage that only lights
    // parts, the parts it lights. Without this a chapter that walks nothing has no step to show.
    var now = {};
    if (active) now[active] = 1;
    if (stage && (stage.kind === "focus" || stage.kind === "reveal")) { now = {}; stage.names.forEach(function (id) { now[id] = 1; }); }
    plan.reveal.forEach(function (r) {
      var vis = r.t < 0 ? 1 : reduce ? (t >= r.t ? 1 : 0) : ease((t - r.t) / P.revealFade);
      var since = sinceArrival(plan.stops, r.id, t), lit = 0, mk = markAt(plan.marks, r.id, t);
      plan.lit.forEach(function (l) { if (l.id === r.id) lit = reduce ? (t >= l.t ? 1 : 0) : ease((t - l.t) / P.focusFade); });
      out.nodes[r.id] = { vis: vis, lit: lit, active: !!now[r.id], since: reduce ? null : since, state: mk ? mk.st : null };
    });
    plan.hide.forEach(function (id) { out.nodes[id] = { vis: reduce ? 0 : 1 - ease(t / 0.3), lit: 0, active: false, since: null, state: null }; });
    var tr = traceAt(plan.stops, t, { trace: "eased", minTravel: P.minTravel, maxTravel: P.maxTravel });
    var cur = null; tr.forEach(function (x) { if (x.p > 0) cur = x; });
    plan.map.edges.forEach(function (e) {
      var A = out.nodes[e[0]], B = out.nodes[e[1]], vis = A && B ? Math.min(A.vis, B.vis) : 0;
      var ed = { a: e[0], b: e[1], vis: vis, p: 0, fwd: true, hot: false, walked: false };
      tr.forEach(function (x) {
        var same = (x.a === e[0] && x.b === e[1]) || (x.a === e[1] && x.b === e[0]);
        if (!same || x.p <= 0) return;
        if (x === cur) { ed.hot = true; ed.p = reduce ? 1 : x.p; ed.fwd = x.a === e[0]; }
        else ed.walked = true;
      });
      out.edges.push(ed);
    });
    var pk = packetAt(plan.stops, t, plan.duration, { lead: P.lead, tail: 0.3, fade: true, minTravel: P.minTravel, maxTravel: P.maxTravel });
    if (pk) {
      if (reduce) pk = { a: active || pk.a, b: active || pk.a, f: 0, i: pk.i, op: active ? 1 : 0 };
      var A2 = nodeOf(plan.map, pk.a), B2 = nodeOf(plan.map, pk.b);
      out.packet = { a: pk.a, b: pk.b, f: pk.f, op: pk.op, x: lerp(A2.x, B2.x, pk.f), y: lerp(A2.y, B2.y, pk.f) };
      if (!reduce && active) { var sa = sinceArrival(plan.stops, active, t); if (sa != null && sa < 0.7) { var N = nodeOf(plan.map, active); out.ping = { id: active, p: sa / 0.7, x: N.x, y: N.y }; } }
    }
    out.frame = frameAt([{ start: 0, frame: plan.frame }], t, { from: plan.frameFrom || plan.frame, snap: reduce });
    return out;
  }

  // A hop with no edge is a warning: the packet cuts across the board.
  function checkStops(map, stops) {
    var errors = [], warnings = [];
    stops.forEach(function (s, i) {
      if (!nodeOf(map, s.id)) errors.push("stop " + i + " (" + s.id + ") is not on the map");
      if (i && s.t <= stops[i - 1].t) errors.push("stop " + i + " (" + s.id + ") at " + s.t.toFixed(2) + " s is not after stop " + (i - 1));
      if (i && s.id !== stops[i - 1].id && !hasEdge(map, s.id, stops[i - 1].id)) warnings.push("hop " + stops[i - 1].id + " -> " + s.id + " has no edge on the map");
    });
    return { errors: errors, warnings: warnings };
  }

  function checkPlan(plan, o) {
    o = o || {};
    var min = o.min == null ? PACE.min : o.min, eps = 1e-6, errors = [], st = plan.stages;
    st.forEach(function (s, i) {
      var name = "stage " + i + " (" + s.kind + ", \"" + s.cap + "\")";
      if (i && s.start < st[i - 1].start - eps) errors.push(name + " starts before the stage before it");
      if (i && s.capAt - st[i - 1].capAt < min - eps) errors.push(name + " comes " + (s.capAt - st[i - 1].capAt).toFixed(2) + " s after the one before (least " + min + " s)");
      if (s.end - s.capAt < (i + 1 < st.length ? 0 : min) - eps) errors.push(name + " holds only " + (s.end - s.capAt).toFixed(2) + " s");
      if (s.capAt < s.motionAt - eps) errors.push(name + ": caption at " + s.capAt.toFixed(2) + " s is ahead of its motion at " + s.motionAt.toFixed(2) + " s");
      if (!s.cap) errors.push(name + " has no caption");
      var v = sceneAt(plan, s.capAt, o);
      if (v.stage !== i) errors.push(name + ": at its caption time the caption shown is stage " + v.stage);
      var on = Object.keys(v.nodes).filter(function (id) { return v.nodes[id].vis > 0.99; });
      if (!on.length) errors.push(name + " is an empty stage");
      if (s.kind === "reveal") s.names.forEach(function (id) { if (!(v.nodes[id] && v.nodes[id].vis > 0.999)) errors.push(name + ": " + id + " is not in yet when the caption shows"); });
      if (s.kind === "focus") s.names.forEach(function (id) { if (!(v.nodes[id] && v.nodes[id].lit > 0.999)) errors.push(name + ": " + id + " is not highlighted yet when the caption shows"); });
      if ((s.kind === "start" || s.kind === "hop" || (s.kind === "row" && s.node)) && !(v.nodes[s.node] && v.nodes[s.node].active)) errors.push(name + ": the packet has not reached " + s.node + " when the caption shows");
    });
    var sc = checkStops(plan.map, plan.stops);
    return { errors: errors.concat(sc.errors), warnings: sc.warnings };
  }

  return {
    clamp01: clamp01, ease: ease, lerp: lerp, segAt: segAt, frameAt: frameAt, travel: travel, packetAt: packetAt, traceAt: traceAt,
    stopStateAt: stopStateAt, markAt: markAt, sinceArrival: sinceArrival, cues: cues, chunks: chunks, captionAt: captionAt,
    PACE: PACE, planScene: planScene, planTrace: planTrace, usedBy: usedBy, sceneAt: sceneAt, captionStage: captionStage, fitFrame: fitFrame,
    checkStops: checkStops, checkPlan: checkPlan
  };
});
