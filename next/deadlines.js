/* The curriculum page's "Weekly deadlines" rows: FDE_DEADLINES.rows(work, on, dates, now).
   work   FDE_AI_RING.work(), or null. A null field means "can't tell"; pr "none" means there is no pull request.
   on     FDE_COHORT_DAYS.days(). dates { tix, pr, last } are those days at midnight; last is null in a holiday week.
   "late" is only for work known not to be done; otherwise a past date is only said to be past.
   The site can't read past interview or design attempts, so those two rows never carry a status. */
(function (root) {
  "use strict";
  var ASK = "client-lead.html#requirements";
  var ORDER = { late: 0, open: 1, done: 2 };

  function md(d) { return (d.getMonth() + 1) + "/" + d.getDate(); }
  function at(day, hour) { var d = new Date(day); d.setHours(hour, 0, 0, 0); return d.getTime(); }

  function tickets(t) {
    if (!t) return { state: "unknown", status: "" };
    // Written tickets can still be waiting for a verdict, so none reviewed is never late.
    if (!(t.total > 0)) return { state: "unknown", status: "None reviewed yet" };
    if (t.done >= t.total) return { state: "done", status: "Tickets signed off" };
    var back = t.total - t.done;
    return { state: "todo", status: t.done + " of " + t.total + " signed off", title: "Fix " + back + (back === 1 ? " ticket" : " tickets") + " sent back" };
  }
  var PR = {
    merged: { state: "done", status: "Pull request merged" },
    open: { state: "todo", status: "Open, not merged yet", title: "Merge your pull request" },
    closed: { state: "todo", status: "Closed without merging" },
    none: { state: "todo", status: "Not opened yet" }
  };
  var UNKNOWN = { state: "unknown", status: "" };

  function rows(work, on, dates, now) {
    var t = now || Date.now(), w = work || {};
    function row(key, title, got, by, day, action, href, ai) {
      var past = by != null && t >= by;
      return {
        key: key, title: got.title || title,
        when: day ? (past ? "Was due " : "Due ") + day : "Due the week's last class day",
        state: got.state === "done" ? "done" : past && got.state === "todo" ? "late" : "open",
        status: got.status, action: action, href: href, ai: !!ai, by: by
      };
    }
    var last = dates.last || null, lastBy = last ? at(last, 24) : null, lastDay = last ? on.lastDay.slice(0, 3) + " " + md(last) : "";
    // An earlier week's pull request that is still to come (cohort-days.js first). The record read is this week's, so no status.
    var early = dates.first ? [row("early", "Open your Week " + dates.first.week + " pull request", UNKNOWN, at(dates.tix, 0) - 1, dates.first.day + ", end of day", "Open it", ASK)] : [];
    return early.concat([
      row("tickets", "Write your tickets", tickets(w.tickets), at(dates.tix, 24), on.ticketsDay.slice(0, 3) + " " + md(dates.tix), "Open tickets", ASK),
      row("pr", "Open your pull request", PR[w.pr] || UNKNOWN, at(dates.pr, on.prHour || 12), on.prDay.slice(0, 3) + " " + md(dates.pr) + (on.prWhen ? ", end of day" : ", noon"), "Open it", ASK),
      row("interview", "AI interview", UNKNOWN, lastBy, lastDay, "Start", "ai-interview.html", true),
      row("design", "System design", UNKNOWN, lastBy, lastDay, "Start", "ai-interview.html?design", true)
    ]).sort(function (a, b) {
      return ORDER[a.state] - ORDER[b.state] || (a.by == null) - (b.by == null) || (a.by || 0) - (b.by || 0);
    }).map(function (r) { delete r.by; return r; });
  }

  root.FDE_DEADLINES = { rows: rows };
})(typeof window !== "undefined" ? window : globalThis);
