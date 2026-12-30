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
    "2026-12-28": { tickets: 0, pr: 7, prHour: 24, demo: 8, ticketsDay: "Monday", prDay: "Monday", prWhen: "by the end of the day", extra: "on Wednesday, January 6" },
    "2027-01-04": { tickets: 2, pr: 4, ticketsDay: "Wednesday", prDay: "Friday", first: { until: 1, text: "Week 4 pull request due Monday 1/4 by the end of the day." } }
  } };
  // The name holds the cohort as a whole word: "2480" and "Cohort 2480" match, "24801" doesn't.
  function inCohort(name, want) {
    return new RegExp("(^|[^0-9A-Za-z])" + want + "([^0-9A-Za-z]|$)").test(String(name || ""));
  }
  function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  // Days after Monday for each deadline, and the weekday's name.
  // prHour, prWhen, demo and extra (Week 4's later piece) are there only when they aren't the usual ones. first is an earlier week's
  // deadline that still comes first, shown until that many days after Monday.
  function days(cohort, monday) {
    for (var m in MORE_TIME) {
      if (inCohort(cohort, m) && MORE_TIME[m][ymd(monday)]) return MORE_TIME[m][ymd(monday)];
    }
    for (var c in HOLIDAY_WEEKS) {
      if (inCohort(cohort, c) && HOLIDAY_WEEKS[c].indexOf(ymd(monday)) !== -1) return { tickets: 0, pr: 3, ticketsDay: "Monday", prDay: "Thursday" };
    }
    return { tickets: 1, pr: 4, ticketsDay: "Tuesday", prDay: "Friday" };
  }
  root.FDE_COHORT_DAYS = { days: days };
})(typeof window !== "undefined" ? window : globalThis);
