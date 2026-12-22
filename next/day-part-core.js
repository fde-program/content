/* day-part-core.js: how far into a lesson day a learner got, as a percent (owner, Dec 9: "a % completion for each
   day that's tracable on the progress bar"; design draft site-redesign-d/d/day-pct-draft.html, approved "Build it").
   Shared by the lesson page (next/lesson.js sends it), the hub, Your progress, the trainer desk and
   tools/build-day-parts.cjs, so every place counts the same way.
   - Chapters are the lesson's Core chapters (section.step.core), by position, the same index st.reached keeps.
   - Checks are counted in slots: a pair of cloud-path checks (one AWS, one GCP, side by side) is one slot, so a
     learner on either cloud can reach 100% and position N means the same check for everyone on the desk.
   - Percent = (chapters reached + check slots answered) / (chapters + check slots), the same sum as fde-backend
     src/learner-profile.js dayPct (PR 65).
   Positions only: no answers, notes or typed text go anywhere from here. */
(function (root) {
  "use strict";
  // slotOf[i] for each question i, and n, the number of slots.
  function slots(questions) {
    var qs = Array.isArray(questions) ? questions : [], of = [], n = 0, open = null;
    qs.forEach(function (q, i) {
      var c = q && q.cloud;
      if (c && open && open.cloud !== c && !open.paired) { of[i] = open.slot; open.paired = true; return; }
      of[i] = n;
      open = c ? { slot: n, cloud: c, paired: false } : null;
      n++;
    });
    return { of: of, n: n };
  }
  // The check slots a learner has answered, from the lesson state's check records ({ i: { done } }).
  function doneSlots(questions, checkState) {
    var s = slots(questions), c = checkState || {}, out = [];
    (questions || []).forEach(function (q, i) { var r = c[i]; if (r && r.done && out.indexOf(s.of[i]) < 0) out.push(s.of[i]); });
    return out.sort(function (a, b) { return a - b; });
  }
  function pct(chTotal, reached, ckTotal, done) {
    var total = (chTotal || 0) + (ckTotal || 0);
    if (!total) return 0;
    var n = (reached || []).filter(function (i) { return i >= 0 && i < chTotal; }).length +
      (done || []).filter(function (i) { return i >= 0 && i < ckTotal; }).length;
    return Math.min(100, Math.round(n / total * 100));
  }
  // The pace rule (owner, Dec 9: "80% counts"): a day at this percent or more counts as finished for pace.
  var COUNTS = 80;
  /* One-time copy of earlier days (owner, Dec 9: keep the browser copy, but don't lose progress on a new browser).
     Days read before the server kept day parts (fde-backend PR 65) live only in this browser's lesson state. For each
     such day not yet copied, this builds the same POST /me/day-part body the lesson page sends, from the browser's
     st.reached and st.check and the day's totals and slot map in next/day-parts.js. The server only adds positions
     to what it keeps (learner-profile.js saveDayPart), so a copy can never lower a day, and sending one twice is safe.
     store = the shell store ({ lesson: { [day]: st }, dayPartCopied: { [day]: 1 } }), parts = window.FDE_DAY_PARTS,
     skip = the day open on this page (its own send covers it). Positions only: never answers, notes or typed text. */
  var DAY_RE = /^w(0[1-9]|10)d[1-5]$/;
  function isPos(n, max) { return typeof n === "number" && n === Math.floor(n) && n >= 0 && n < max; }
  function uniq(a) { return a.filter(function (n, i) { return a.indexOf(n) === i; }).sort(function (x, y) { return x - y; }); }
  function copyBodies(store, parts, skip) {
    var lesson = (store && store.lesson) || {}, copied = (store && store.dayPartCopied) || {}, out = [];
    Object.keys(lesson).sort().forEach(function (day) {
      if (day === skip || !DAY_RE.test(day) || copied[day]) return;
      var st = lesson[day] || {}, p = parts && parts[day];
      if (!p || !Array.isArray(p.ch) || !p.ch.length) return;
      var chTotal = p.ch.length, ckTotal = Array.isArray(p.ck) ? p.ck.length : 0, of = Array.isArray(p.of) ? p.of : [];
      var reached = uniq((Array.isArray(st.reached) ? st.reached : []).filter(function (n) { return isPos(n, chTotal); }));
      var done = [], c = st.check && typeof st.check === "object" ? st.check : {};
      Object.keys(c).forEach(function (k) { var r = c[k], s = of[+k]; if (r && r.done && isPos(s, ckTotal)) done.push(s); });
      done = uniq(done);
      if (!reached.length && !done.length) return;
      out.push({ day: day, chapters: { total: chTotal, reached: reached }, checks: { total: ckTotal, done: done } });
    });
    return out;
  }
  // The day parts to count by: today's pages (day-parts.js), with the days this login's batch reads in another version
  // (day-parts-v2.js, versionOf from open-weeks.js) in their place, so a day is never counted by the other page's chapters.
  function partsFor(parts, byVersion, versionOf) {
    var out = {}, all = parts || {};
    Object.keys(all).forEach(function (day) {
      var v = versionOf ? versionOf(+day.slice(1, 3)) : "";
      if (!v) out[day] = all[day];
      else if (byVersion && byVersion[v] && byVersion[v][day]) out[day] = byVersion[v][day];
    });
    return out;
  }
  // Whether this store has a day copyBodies may still send (needs no totals), so the page loads day-parts.js only then.
  function copyPending(store, skip) {
    var lesson = (store && store.lesson) || {}, copied = (store && store.dayPartCopied) || {};
    return Object.keys(lesson).some(function (day) {
      var st = lesson[day] || {}, c = st.check && typeof st.check === "object" ? st.check : {};
      if (day === skip || !DAY_RE.test(day) || copied[day]) return false;
      return (Array.isArray(st.reached) && st.reached.length > 0) || Object.keys(c).some(function (k) { return c[k] && c[k].done; });
    });
  }
  root.FDE_DAY_PART = { slots: slots, doneSlots: doneSlots, pct: pct, COUNTS: COUNTS, copyBodies: copyBodies, copyPending: copyPending, partsFor: partsFor };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FDE_DAY_PART;
})(typeof window !== "undefined" ? window : globalThis);
