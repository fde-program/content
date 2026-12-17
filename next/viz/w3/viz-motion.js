/* viz-motion.js: one motion engine for the node-and-packet boards, shared by the lesson pages and (later) the lesson
   videos.

   Where it comes from: the lesson video template, video-rerender-dec6/orig-tpl-brand-index.template.html. The video
   draws its board as a pure function of time: segments with start times, segAt (:259), frameAt (:249), a packet that
   waits on the node being talked about and arrives at the next one on its cue (packetPos :332), traces that light up
   behind it (drawScene :384-390), node states from the path and marks (:364-367), strict cue anchors (:126-138) and
   caption chunks (:276-291, shown by drawPanel :322-323). Those functions are lifted here without the three.js and DOM
   parts, so both sides can call the same code. Section A is that shared core; section B plans a lesson page's day map
   (w03dN-viz.js, window.W3VIZ) as a timed sequence and says what the map looks like at any time; section C checks a
   plan the way check_pace.py and check_cues.py check a video (order, 1.2 s spacing, captions never ahead of the
   motion, no empty stage).

   Loading: a classic <script> sets window.VizMotion; Node require() gets the same object (v15-tools/viz-motion.test.cjs).
   No dependencies, no DOM, no network.

   For the video template to switch over (not done; the video files are untouched):
   - load this file with a classic <script> before its module script, then replace the inline clamp01/ease/lerp
     (:140-142), the cue helpers C/CE/W/at (:126-138) with VizMotion.cues(SEGS), segAt (:259) with
     VizMotion.segAt(SEGS, t), chunks (:276) with VizMotion.chunks(s.captions) and the caption pick (:322) with
     VizMotion.captionAt(chunks, t) (its default lead of 0.05 s is the video's current behaviour);
   - frameAt (:249): give each segment frame = { x, y, z, h } (numbers, not a THREE.Vector3), call
     VizMotion.frameAt(SEGS, t, { from: SEGS[1].frame, skip: s => s.visual === "intro" }) and copy x, y, z into the
     camera target;
   - packetPos (:332): VizMotion.packetAt(s.stops, t, s.end) returns { a, b, f } as node ids and a 0-1 fraction;
     the video turns that into a position with its NB table (lerp of NB[a].x and NB[b].x, same for z);
   - lit traces (:384-390): VizMotion.traceAt(s.stops, t) returns { a, b, p, st }; the video's trace grows
     linearly while its packet eases, which is the default here; the page passes { trace: "eased" } so the lit
     trace ends under the packet;
   - node states (:364-367): VizMotion.stopStateAt(s.stops, id, t) and VizMotion.markAt(s.marks2, id, t);
   - optional: run VizMotion.checkStops on each board segment before rendering, next to check_cues and check_pace.
   The render (three.js meshes, labels, camera) stays in the template; only the timing logic moves. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VizMotion = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ================= A. Shared core, lifted from the video template ================= */

  // video :140-142
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function lerp(a, b, p) { return a + (b - a) * p; }

  // video :259. The segment (or stage) playing at time t: the last one that has started.
  function segAt(segs, t) { var s = segs[0]; for (var i = 0; i < segs.length; i++) if (t >= segs[i].start) s = segs[i]; return s; }

  // video :249. The frame eases from the previous segment's frame to each segment's own over its first `dur` seconds.
  // A frame is a flat object of numbers ({ x, y, z, h } in the video, { k, cx, cy } on the page).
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

  // video :340 and :386. How long the packet travels into a stop: the whole gap, but at least minTravel and at most
  // maxTravel seconds, so it waits on the node being talked about and arrives at the next one as that one is named.
  function travel(gap, o) {
    o = o || {};
    var lo = o.minTravel == null ? 0.35 : o.minTravel, hi = o.maxTravel == null ? 1.4 : o.maxTravel;
    return Math.max(lo, Math.min(hi, gap));
  }

  // video :332 packetPos, as ids and a fraction instead of a THREE.Vector3. stops: [{ id, t, st }] in time order.
  // Returns null when no packet shows, else { a, b, f, i, op }: on the way from stop a to stop b, f of the way there
  // (eased), i = index of the stop it last reached, op = its fade in before the first stop (1 in the video).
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

  // video :384-390. The trace between each pair of consecutive stops lights up as the packet travels it.
  // p is linear in the video (default); { trace: "eased" } matches the packet's easing.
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

  // video :364-365 and :366-367. A node's state from the stops it has been reached by, and from marks.
  function stopStateAt(stops, id, t) { var st = null; for (var i = 0; i < stops.length; i++) if (stops[i].id === id && t >= stops[i].t) st = stops[i].st; return st; }
  function markAt(marks, id, t) {
    var m = null;
    for (var i = 0; i < (marks || []).length; i++) if (marks[i].id === id && t >= marks[i].t) m = { st: marks[i].st, t: marks[i].t };
    return m;
  }
  // video :374. Seconds since the packet last arrived on this node (null if it has not yet).
  function sinceArrival(stops, id, t) { var at = null; for (var i = 0; i < stops.length; i++) if (stops[i].id === id && t >= stops[i].t) at = stops[i].t; return at == null ? null : t - at; }

  // video :126-138. Strict cue anchors on timed captions: a missing sentence or word, or an ambiguous word with no
  // @N, throws instead of falling back (the Dec 4 order fix). segs: [{ id, captions: [{ text, start, end }] }].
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

  // video :276-291. Long narration sentences split into chunks of about 13 words, at a comma or colon if one is near.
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

  // video :322-323. The caption showing at t and its opacity. The video lets a caption fade in 0.05 s before its cue
  // (lead 0.05, the default); the page passes lead 0 so a caption is never ahead of the motion.
  function captionAt(list, t, o) {
    o = o || {};
    var lead = o.lead == null ? 0.05 : o.lead, hold = o.hold == null ? 0.25 : o.hold, c = null;
    for (var i = 0; i < list.length; i++) if (t >= list[i].start - lead && t < list[i].end + hold) c = list[i];
    if (!c) return null;
    return { c: c, op: ease((t - c.start + lead) / 0.2) * (1 - ease((t - c.end - lead) / 0.2)) };
  }

  /* ================= B. A lesson page's day map as a timed sequence ================= */

  // Page pacing. Every stage is on screen at least MIN seconds before the next one starts (the video's check_pace rule).
  var PACE = {
    min: 1.2,          // least time between two stages' captions
    revealStep: 0.09,  // stagger between nodes as they come in
    revealFade: 0.45,  // one node's fade and rise
    read: 1.3,         // how long the reveal and focus captions stay before the next stage
    focusFade: 0.4,    // the chapter's highlighted parts fade in
    lead: 0.45,        // the packet fades in this long before its first stop
    hop: 1.45,         // one hop of the request: travel, arrival, a moment on the node
    last: 2.2,         // the last stop holds longer before the packet fades
    minTravel: 0.35, maxTravel: 0.8,
    rowMin: 1.6, rowMax: 3.2, rowPerWord: 0.09, rowBase: 0.9   // a "Change one thing" row: longer rows stay longer
  };
  function pace(o) { var p = {}, k; for (k in PACE) p[k] = PACE[k]; for (k in (o || {})) p[k] = o[k]; return p; }

  function nodeOf(map, id) { for (var i = 0; i < map.nodes.length; i++) if (map.nodes[i].id === id) return map.nodes[i]; return null; }
  function labelOf(map, id) { var n = nodeOf(map, id); return n ? n.label : id; }
  function hasEdge(map, a, b) { return map.edges.some(function (e) { return (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a); }); }
  function uniq(a) { var out = []; a.forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); return out; }
  function andList(xs) { return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]; }

  // The frame (a gentle zoom on the nodes in use): scale k and the point (cx, cy), in percent of the stage, that sits
  // at the centre. Nodes are about 19% wide and 12% tall; k stays between 1 and 1.2 so labels never grow much.
  function fitFrame(map, ids) {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    ids.forEach(function (id) { var n = nodeOf(map, id); if (!n) return; x0 = Math.min(x0, n.x - 11); x1 = Math.max(x1, n.x + 11); y0 = Math.min(y0, n.y - 9); y1 = Math.max(y1, n.y + 9); });
    if (x0 > x1) return { k: 1, cx: 50, cy: 50 };
    var k = Math.max(1, Math.min(1.2, 96 / (x1 - x0), 96 / (y1 - y0)));
    return { k: +k.toFixed(3), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  function dedupePath(p) { var out = []; (p || []).forEach(function (id) { if (out[out.length - 1] !== id) out.push(id); }); return out; }

  // The stops of a path, from time t0, one hop apart; and one stage per stop.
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

  // One chapter (scene) of a day map, as a plan: what shows, when, and the caption of each stage.
  // map: window.W3VIZ ({ title, nodes:[{id,label,x,y}], edges:[[a,b]], scenes:[{ s, l, p, c }] }).
  // o.prevShown: ids already on screen (they stay; only new ones come in); o.frameFrom: the frame to ease from.
  function planScene(map, si, o) {
    o = o || {};
    var P = pace(o.pace), sc = map.scenes[si];
    var path = dedupePath(sc.p).filter(function (id) { return nodeOf(map, id); });
    var shown = uniq((sc.s || []).concat(path)).filter(function (id) { return nodeOf(map, id); });
    var order = uniq(path.concat(shown));
    var prev = o.prevShown || [];
    var plan = { mode: "scene", scene: si, title: map.title, sceneCaption: sc.c || "", shown: order, hide: prev.filter(function (id) { return order.indexOf(id) < 0; }),
      reveal: [], lit: [], stops: [], marks: [], stages: [], frameFrom: o.frameFrom || null, frame: fitFrame(map, order), map: map };
    // stage 1: the parts come in, in the order the request meets them; parts already on screen stay put
    var j = 0, rEnd = 0;
    order.forEach(function (id) {
      if (prev.indexOf(id) >= 0) { plan.reveal.push({ id: id, t: -1 }); return; }
      var t = 0.15 + P.revealStep * j++;
      plan.reveal.push({ id: id, t: t });
      rEnd = Math.max(rEnd, t + P.revealFade);
    });
    rEnd = Math.max(rEnd, 0.3);
    plan.stages.push({ kind: "reveal", start: 0, capAt: rEnd, motionAt: rEnd, node: null, cap: "The map for this chapter", names: order.slice() });
    var t = rEnd + P.read;
    // stage 2: the chapter's highlighted parts
    var lit = (sc.l || []).filter(function (id) { return order.indexOf(id) >= 0; });
    if (lit.length) {
      lit.forEach(function (id) { plan.lit.push({ id: id, t: t }); });
      plan.stages.push({ kind: "focus", start: t, capAt: t + P.focusFade, motionAt: t + P.focusFade, node: null, cap: "In focus: " + andList(lit.map(function (id) { return labelOf(map, id); })), names: lit.slice() });
      t = t + P.focusFade + P.read;
    }
    // then one stage per stop of the request
    if (path.length) pathStages(map, path, t, P, plan.stages, plan.stops);
    return finish(plan, P);
  }

  // A "Change one thing" run (w3-change.js) on the same map: one stage per row of the run, the packet moving to the
  // row's part of the map (rows that name no part keep it where it is), the part taking the row's outcome.
  // rows: [{ k, t, ok }]; ids: the part of the map for each row (or null); capHtml(i): the row's caption.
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

  // The stage whose caption shows at t (the last one whose caption time has come), or -1 before the first.
  function captionStage(plan, t) { var k = -1; for (var i = 0; i < plan.stages.length; i++) if (t >= plan.stages[i].capAt) k = i; return k; }

  // Everything the map shows at time t, as plain numbers; the page applies it to the DOM, the tests read it directly.
  // o.reduce: reduced motion. Each stage is shown in its settled state (the time its caption comes in), with no
  // travel, no zoom easing, no rise and no ripple: a cut from one stage to the next.
  function sceneAt(plan, t, o) {
    o = o || {};
    var P = pace(o.pace), reduce = !!o.reduce, st = plan.stages;
    t = Math.max(0, Math.min(plan.duration, t));
    if (reduce) t = segAt(st, t).capAt;                  // a cut: the whole stage shows its settled state
    var k = captionStage(plan, t), stage = k >= 0 ? st[k] : null;
    var out = { t: t, stage: k, cap: stage ? stage.cap : "", capHtml: stage ? (stage.capHtml || stage.cap) : "", capOp: stage ? (reduce ? 1 : ease((t - stage.capAt) / 0.2)) : 0, nodes: {}, edges: [], packet: null, ping: null, frame: null };
    // nodes: in (rise and fade), out (fade), highlighted, active, state
    var active = null;
    for (var i = 0; i < plan.stops.length; i++) if (t >= plan.stops[i].t) active = plan.stops[i].id;
    if (stage && stage.kind === "row") active = stage.node;
    plan.reveal.forEach(function (r) {
      var vis = r.t < 0 ? 1 : reduce ? (t >= r.t ? 1 : 0) : ease((t - r.t) / P.revealFade);
      var since = sinceArrival(plan.stops, r.id, t), lit = 0, mk = markAt(plan.marks, r.id, t);
      plan.lit.forEach(function (l) { if (l.id === r.id) lit = reduce ? (t >= l.t ? 1 : 0) : ease((t - l.t) / P.focusFade); });
      out.nodes[r.id] = { vis: vis, lit: lit, active: r.id === active, since: reduce ? null : since, state: mk ? mk.st : null };
    });
    plan.hide.forEach(function (id) { out.nodes[id] = { vis: reduce ? 0 : 1 - ease(t / 0.3), lit: 0, active: false, since: null, state: null }; });
    // edges: shown when both ends are; the hop being travelled is hot, earlier hops are walked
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
    // the packet
    var pk = packetAt(plan.stops, t, plan.duration, { lead: P.lead, tail: 0.3, fade: true, minTravel: P.minTravel, maxTravel: P.maxTravel });
    if (pk) {
      if (reduce) pk = { a: active || pk.a, b: active || pk.a, f: 0, i: pk.i, op: active ? 1 : 0 };
      var A2 = nodeOf(plan.map, pk.a), B2 = nodeOf(plan.map, pk.b);
      out.packet = { a: pk.a, b: pk.b, f: pk.f, op: pk.op, x: lerp(A2.x, B2.x, pk.f), y: lerp(A2.y, B2.y, pk.f) };
      if (!reduce && active) { var sa = sinceArrival(plan.stops, active, t); if (sa != null && sa < 0.7) { var N = nodeOf(plan.map, active); out.ping = { id: active, p: sa / 0.7, x: N.x, y: N.y }; } }
    }
    // the frame: eases from where the last chapter left it, like the video camera (frameAt)
    out.frame = frameAt([{ start: 0, frame: plan.frame }], t, { from: plan.frameFrom || plan.frame, snap: reduce });
    return out;
  }

  /* ================= C. Checks (the page's check_pace and check_cues) ================= */

  // stops in time order and on the map; hops with no edge are warnings (the packet cuts across the board)
  function checkStops(map, stops) {
    var errors = [], warnings = [];
    stops.forEach(function (s, i) {
      if (!nodeOf(map, s.id)) errors.push("stop " + i + " (" + s.id + ") is not on the map");
      if (i && s.t <= stops[i - 1].t) errors.push("stop " + i + " (" + s.id + ") at " + s.t.toFixed(2) + " s is not after stop " + (i - 1));
      if (i && s.id !== stops[i - 1].id && !hasEdge(map, s.id, stops[i - 1].id)) warnings.push("hop " + stops[i - 1].id + " -> " + s.id + " has no edge on the map");
    });
    return { errors: errors, warnings: warnings };
  }

  // Every rule the page promises, checked on a plan:
  //  - stages in order; each caption at least `min` seconds after the one before; the last stage holds `min` too
  //  - a caption never comes before its motion (capAt >= motionAt), and when it shows, what it names is on screen:
  //    revealed parts fully in, highlighted parts fully lit, the packet's stop reached
  //  - no empty stage: every stage has a caption and at least one part on screen when its caption shows
  //  - with reduce: every stage renders, in order, with no travel and no ripple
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
    // A. shared with the video template
    clamp01: clamp01, ease: ease, lerp: lerp, segAt: segAt, frameAt: frameAt, travel: travel, packetAt: packetAt, traceAt: traceAt,
    stopStateAt: stopStateAt, markAt: markAt, sinceArrival: sinceArrival, cues: cues, chunks: chunks, captionAt: captionAt,
    // B. the lesson page's day map
    PACE: PACE, planScene: planScene, planTrace: planTrace, sceneAt: sceneAt, captionStage: captionStage, fitFrame: fitFrame,
    // C. checks
    checkStops: checkStops, checkPlan: checkPlan
  };
});
