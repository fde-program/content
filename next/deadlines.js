/* The curriculum page's "Weekly deadlines" rows, worked out from what the site can read and nothing else.
     FDE_DEADLINES.rows(work, on, dates, now) -> [{ key, title, when, state, status, action, href, ai }], in list order
   work   FDE_AI_RING.work(): { week, tickets: { total, done } | null, pr: "merged" | "open" | "closed" | "none" | null },
          or null. A null inside it is "can't tell"; "none" is "we looked and there is no pull request".
   on     FDE_COHORT_DAYS.days(): the weekday names. dates { tix, pr, last } are those days at midnight; last is null in
          a holiday week, which has no class calendar here.
   state  "late" only for work known not to be done. With nothing known, a past date is only said to be past.
   The site can't read past interview or design attempts, so those two rows never carry a status. */
(function (root) {
  "use strict";
  var ASK = "client-lead.html#requirements";
  var ORDER = { late: 0, open: 1, done: 2 };

  function md(d) { return (d.getMonth() + 1) + "/" + d.getDate(); }
  function at(day, hour) { var d = new Date(day); d.setHours(hour, 0, 0, 0); return d.getTime(); }

  function tickets(t) {
    if (!t) return { state: "unknown", status: "" };
    if (!(t.total > 0)) return { state: "todo", status: "" };
    if (t.done >= t.total) return { state: "done", status: "Tickets done" };
    return { state: "todo", status: t.done + " of " + t.total + " done" };
  }
  var PR = {
    merged: { state: "done", status: "Pull request merged" },
    open: { state: "todo", status: "Open, not merged yet", title: "Merge your pull request" },
    closed: { state: "todo", status: "Closed without merging" },
    none: { state: "todo", status: "" }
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
    return [
      row("tickets", "Write your tickets", tickets(w.tickets), at(dates.tix, 24), on.ticketsDay.slice(0, 3) + " " + md(dates.tix), "Open tickets", ASK),
      row("pr", "Open your pull request", PR[w.pr] || UNKNOWN, at(dates.pr, 12), on.prDay.slice(0, 3) + " " + md(dates.pr) + ", noon", "Open it", ASK),
      row("interview", "AI interview", UNKNOWN, lastBy, lastDay, "Start", "ai-interview.html", true),
      row("design", "System design", UNKNOWN, lastBy, lastDay, "Start", "system-design.html", true)
    ].sort(function (a, b) {
      return ORDER[a.state] - ORDER[b.state] || (a.by == null) - (b.by == null) || (a.by || 0) - (b.by || 0);
    }).map(function (r) { delete r.by; return r; });
  }

  root.FDE_DEADLINES = { rows: rows };
})(typeof window !== "undefined" ? window : globalThis);
