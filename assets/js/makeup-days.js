/* How a cohort makes up a day off while its end date holds. No page code and no clock: dates are "2027-02-15" strings.
   Crunch: the lesson week keeps its dates, and its first class days take two lessons each. Shift: later lessons move one
   class day, and the last week gives up a spare day. A day off with no choice is crunched.
   A "week" is five lessons in a row, so after a shift it can start on a Tuesday. */
(function (root) {
  "use strict";
  /* What a batch fixes. The end date is weekday number `weekdays` from the start, days off or not. Its last week holds
     the spare days and then the final delivery. Shift opens after the demo of week `shiftAfterWeek`. */
  var RULES = { ltm: { weekdays: 50, spareDays: 4, shiftAfterWeek: 5, delivers: "Project 1" } };
  var WEEK = 5;

  function add(s, n) { return new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); }
  function dayOf(s) { return new Date(s + "T00:00:00Z").getUTCDay(); }
  function thursdayBefore(s) { do s = add(s, -1); while (dayOf(s) !== 4); return s; }

  /* off: the days off. shifted: those made up by Shift. Returns
     first, last   the first class day, and the end date
     final         the final delivery day, or "" when that day is off
     opens         the day after which Shift is allowed
     days          every class day, in order
     on            class day -> its lesson numbers (1 to 45), or [] in the last week
     how           day off -> "crunch", "shift", "spare" (it holds no lesson, so it uses a spare day) or "final"
     weekOf        day -> its lesson week
     closes        day off -> the Thursday whose noon ends the choice (crunch and shift only)
     spare         the class days left before the final delivery
     weeks         week -> { days, two, tickets, pr, demo, left }; two: days with two lessons; left: lessons that don't fit */
  function plan(start, off, shifted, rule) {
    var slots = [], s = start, how = {}, on = {}, weekOf = {}, closes = {}, weeks = {}, used = 0;
    for (; slots.length < rule.weekdays; s = add(s, 1)) if (dayOf(s) % 6) slots.push(s);
    var last = slots[slots.length - 1], lastWeek = rule.weekdays / WEEK, taught = rule.weekdays - WEEK;
    var isOff = function (d) { return off.indexOf(d) > -1; };
    var days = slots.filter(function (d) { return !isOff(d); });
    var opens = days.find(function (d) { return d >= slots[rule.shiftAfterWeek * WEEK]; }) || last;

    /* In date order, so a later day off never takes a spare day from an earlier one. The days used so far say which
       lesson falls on a date: past the last lesson there is nothing to make up. */
    slots.filter(isOff).forEach(function (d) {
      how[d] = d === last ? "final" : slots.indexOf(d) - used >= taught ? "spare" :
        shifted.indexOf(d) > -1 && d > opens && used < rule.spareDays ? "shift" : "crunch";
      if (how[d] === "shift" || how[d] === "spare") used++;
    });
    var kept = slots.filter(function (d) { return !how[d] || how[d] === "crunch" || how[d] === "final"; });

    for (var w = 1; w <= lastWeek; w++) {
      var own = w < lastWeek ? kept.slice((w - 1) * WEEK, w * WEEK) : kept.slice(taught), open = own.filter(function (d) { return !isOff(d); });
      var end = open[open.length - 1], extra = w < lastWeek ? WEEK - open.length : 0, n = (w - 1) * WEEK, two = open.slice(0, extra);
      own.forEach(function (d) { weekOf[d] = w; });
      open.forEach(function (d, i) { on[d] = w === lastWeek ? [] : i < extra ? [++n, ++n] : [++n]; });
      weeks[w] = { days: open, two: two, left: w < lastWeek ? w * WEEK - n : 0,
        tickets: w === lastWeek || !open.length ? "" : two.length ? open[0] : open[1],
        pr: w === lastWeek && isOff(last) ? "" : end || "",
        demo: (end && days.find(function (d) { return d > end; })) || "" };
    }
    Object.keys(how).forEach(function (d) {
      if (!weekOf[d]) weekOf[d] = how[d] === "spare" ? lastWeek : Math.floor(kept.filter(function (k) { return k < d; }).length / WEEK) + 1;
      var from = kept[(weekOf[d] - 1) * WEEK];
      if (how[d] === "crunch" || how[d] === "shift") closes[d] = thursdayBefore(from < d ? from : d);
    });
    return { first: days[0], last: last, final: isOff(last) ? "" : last, opens: opens, days: days, on: on, how: how, weekOf: weekOf, closes: closes,
      spare: weeks[lastWeek].days.filter(function (d) { return d !== last; }).length, weeks: weeks };
  }

  root.FDEMakeUp = { plan: plan, RULES: RULES };
})(typeof window !== "undefined" ? window : globalThis);
