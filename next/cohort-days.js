/* Which weekdays a cohort's client work is due: the one source for the curriculum page (hub.js) and the Client page
   (client-lead.js). Tickets are due Tuesday and the pull request Friday at noon, except in cohort 2480's holiday weeks
   (Charles, Dec 16 and 17): tickets Monday, pull request Thursday at noon. The backend keeps the same dates for its
   notices. Keys are the week's Monday. */
(function (root) {
  "use strict";
  var HOLIDAY_WEEKS = { "2480": ["2026-12-21", "2026-12-28"] };
  // The name holds the cohort as a whole word: "2480" and "Cohort 2480" match, "24801" doesn't.
  function inCohort(name, want) {
    return new RegExp("(^|[^0-9A-Za-z])" + want + "([^0-9A-Za-z]|$)").test(String(name || ""));
  }
  function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  // Days after Monday for each deadline, and the weekday's name.
  function days(cohort, monday) {
    for (var c in HOLIDAY_WEEKS) {
      if (inCohort(cohort, c) && HOLIDAY_WEEKS[c].indexOf(ymd(monday)) !== -1) return { tickets: 0, pr: 3, ticketsDay: "Monday", prDay: "Thursday" };
    }
    return { tickets: 1, pr: 4, ticketsDay: "Tuesday", prDay: "Friday" };
  }
  root.FDE_COHORT_DAYS = { days: days };
})(typeof window !== "undefined" ? window : globalThis);
