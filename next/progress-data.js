/* progress-data.js: the one place the Your progress page gets its numbers (next/progress.html).
   Charles, Dec 7: "draft and design a 'Your progress page' that shows a breakdown and graph of their work, you can
   have an example there while they still haven't completed any tasks which will get replaced one they finish some
   work on the system."

   FDE_PROGRESS_DATA.load() -> Promise of
     { signedIn, week, sections: { days, pr, codex, tickets, ai } }
   Each section is { source: "real" | "example", weeks: [ten entries, Week 1 first] }:
     days:    number of the week's five days finished (0 to 5)
     pr:      "merged" | "open" | "missing" | "upcoming"   (the week's PR to fork main, due Friday 11:59 PM)
     codex:   { runs, passed }                               (Codex review runs on that PR)
     tickets: { sent, signed }                               (tickets sent to stakeholders, and signed off)
     ai:      number of AI requests that week
   A section is "real" as soon as there is a record of the learner's own work in it, and "example" until then.

   What is real today: days finished, from the progress record every lesson already keeps (assets/js/progress.js,
   synced to the backend's uprog:<code>). The other four have no learner-facing source yet: the backend's reports
   are trainer-only, and a learner-scoped route is an open architecture question for Charles. When that route
   exists, it plugs in at remote() below and nothing else changes. No request is made from this file today. */
(function (root) {
  "use strict";
  var WEEKS = 10;

  // Clearly fake sample work, shown under an "Example" label: a learner four weeks in.
  var EXAMPLE = {
    days: [5, 5, 4, 2, 0, 0, 0, 0, 0, 0],
    pr: ["merged", "merged", "open", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming"],
    codex: [{ runs: 2, passed: 2 }, { runs: 2, passed: 1 }, { runs: 1, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 },
            { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }, { runs: 0, passed: 0 }],
    tickets: [{ sent: 4, signed: 4 }, { sent: 5, signed: 4 }, { sent: 3, signed: 1 }, { sent: 0, signed: 0 }, { sent: 0, signed: 0 },
              { sent: 0, signed: 0 }, { sent: 0, signed: 0 }, { sent: 0, signed: 0 }, { sent: 0, signed: 0 }, { sent: 0, signed: 0 }],
    ai: [38, 52, 61, 17, 0, 0, 0, 0, 0, 0]
  };

  function ident() { try { return JSON.parse(root.localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; } }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function currentWeek() {
    var open = (root.FDE_OPEN_WEEKS || [1]).filter(function (n) { return n >= 1 && n <= WEEKS; });
    return open.length ? Math.max.apply(null, open) : 1;
  }
  // Days finished per week, from the lesson progress record (local cache, which progress.js keeps in step with the server).
  function realDays() {
    var P = root.FDE_PROGRESS;
    if (!P || typeof P.status !== "function") return null;
    var out = [], any = false;
    for (var w = 1; w <= WEEKS; w++) {
      var n = 0;
      for (var d = 1; d <= 5; d++) if (P.status("w" + pad(w) + "d" + d) === "completed") n++;
      if (n) any = true;
      out.push(n);
    }
    return any ? out : null;
  }
  // The learner's own PR, Codex, ticket and AI records. None is reachable from the site yet (see the note above).
  async function remote() { return null; }

  function section(real, key) {
    return real ? { source: "real", weeks: real } : { source: "example", weeks: EXAMPLE[key].slice() };
  }
  async function load() {
    var me = ident(), signedIn = !!(me && me.code);
    var mine = signedIn ? await remote() : null;
    return {
      signedIn: signedIn,
      week: currentWeek(),
      sections: {
        days: section(signedIn ? realDays() : null, "days"),
        pr: section(mine && mine.pr, "pr"),
        codex: section(mine && mine.codex, "codex"),
        tickets: section(mine && mine.tickets, "tickets"),
        ai: section(mine && mine.ai, "ai")
      }
    };
  }

  root.FDE_PROGRESS_DATA = { load: load, EXAMPLE: EXAMPLE, WEEKS: WEEKS };
})(typeof window !== "undefined" ? window : this);
