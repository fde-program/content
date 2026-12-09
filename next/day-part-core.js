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
  root.FDE_DAY_PART = { slots: slots, doneSlots: doneSlots, pct: pct, COUNTS: COUNTS };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FDE_DAY_PART;
})(typeof window !== "undefined" ? window : globalThis);
