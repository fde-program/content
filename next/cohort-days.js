/* Which weekdays a cohort's client work is due: the one source for the curriculum page (hub.js) and the Client page
   (client-lead.js). Tickets are due Tuesday and the pull request Friday at noon, except in cohort 2480's holiday weeks
   (Charles, Dec 16 and 17): tickets Monday, pull request Thursday at noon. The backend keeps the same dates for its
   notices. Keys are the week's Monday.
   MORE_TIME is one cohort's own dates for a week (Charles, Dec 30, for 2480 only): the Week 4 pull request can come as late
   as Monday, January 4, the demo is Tuesday, January 5, and Week 5's tickets are due Wednesday, January 6. */
(function (root) {
  "use strict";
  var HOLIDAY_WEEKS = { "2480": ["2026-12-21", "2026-12-28"] };
  var MORE_TIME = { "2480": {
    "2026-12-28": { tickets: 0, pr: 7, prHour: 24, demo: 8, ticketsDay: "Monday", prDay: "Monday", prWhen: "by the end of the day", last: null, lastDay: "", extra: "on Wednesday, January 6" },
    "2027-01-04": { tickets: 2, pr: 4, ticketsDay: "Wednesday", prDay: "Friday", last: 4, lastDay: "Friday", first: { week: 4, until: 1, day: "Mon 1/4", text: "Week 4 pull request due Monday 1/4 by the end of the day." } }
  } };
  // The name holds the cohort as a whole word: "2480" and "Cohort 2480" match, "24801" doesn't.
  function inCohort(name, want) {
    return new RegExp("(^|[^0-9A-Za-z])" + want + "([^0-9A-Za-z]|$)").test(String(name || ""));
  }
  function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  // Days after Monday. A holiday week's last class day isn't kept here, so last is null.
  // prHour, prWhen, demo and extra (Week 4's later piece) are there only when they aren't the usual ones. first is an
  // earlier week's deadline that still comes first, shown until that many days after Monday.
  function days(cohort, monday) {
    for (var m in MORE_TIME) {
      if (inCohort(cohort, m) && MORE_TIME[m][ymd(monday)]) return MORE_TIME[m][ymd(monday)];
    }
    for (var c in HOLIDAY_WEEKS) {
      if (inCohort(cohort, c) && HOLIDAY_WEEKS[c].indexOf(ymd(monday)) !== -1) return { tickets: 0, pr: 3, ticketsDay: "Monday", prDay: "Thursday", last: null, lastDay: "" };
    }
    return { tickets: 1, pr: 4, ticketsDay: "Tuesday", prDay: "Friday", last: 4, lastDay: "Friday" };
  }
  function week(cohort, now) {
    var t = now || Date.now(), mon = new Date(t);
    mon.setHours(0, 0, 0, 0);
    mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7);
    function at(n, hour) { var d = new Date(mon); d.setDate(mon.getDate() + n); d.setHours(hour || 0); return d; }
    var on = days(cohort, mon);
    return { on: on, tix: at(on.tickets), pr: at(on.pr), last: on.last == null ? null : at(on.last), ticketsPast: t >= at(on.tickets + 1).getTime(), prPast: t >= at(on.pr, on.prHour || 12).getTime(),
      first: on.first && t < at(on.first.until).getTime() ? on.first : null };
  }
  // The next deadline as "Thu 12/24", or "" once the pull request's has passed.
  function due(cohort, now) {
    var w = week(cohort, now);
    if (w.first) return w.first.day;
    if (!w.ticketsPast) return w.on.ticketsDay.slice(0, 3) + " " + md(w.tix);
    return w.prPast ? "" : w.on.prDay.slice(0, 3) + " " + md(w.pr);
  }
  function md(d) { return (d.getMonth() + 1) + "/" + d.getDate(); }
  root.FDE_COHORT_DAYS = { days: days, week: week, due: due, md: md };
})(typeof window !== "undefined" ? window : globalThis);
