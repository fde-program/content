/* progress.js: draws the Your progress page (next/progress.html) from FDE_PROGRESS_DATA.load() (progress-data.js).
   Top to bottom, in the direction D shell: the title and a one-line summary; a note when any section shows example
   work; four total tiles; a bar chart of days finished per week with a dot for that week's PR to main; and a
   week-by-week table with the same numbers plus Codex reviews, tickets and AI requests. Every section that is still
   example work carries an "Example" label. A first-visit tour (viz/walkthrough.js) runs once per learner and again
   from "Show the tour". Everything is built with text nodes; nothing is sent anywhere. */
(function (root) {
  "use strict";
  var D = root.document, SVGNS = "http://www.w3.org/2000/svg";
  var PR_WORD = { merged: "Merged", open: "Open", closed: "Closed, not merged", missing: "Not opened", upcoming: "Upcoming" };

  function el(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function sv(tag, attrs, text) {
    var n = D.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function exTag() { var t = el("span", "pg-ex", "Example"); return t; }
  function sum(a, f) { return a.reduce(function (s, x) { return s + (f ? f(x) : x); }, 0); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  // ---------- totals ----------
  function tiles(data) {
    var s = data.sections, w = data.week;
    var due = s.pr.weeks.filter(function (x) { return x !== "upcoming"; }).length;
    var merged = s.pr.weeks.filter(function (x) { return x === "merged"; }).length;
    var runs = sum(s.codex.weeks, function (x) { return x.runs; }), passed = sum(s.codex.weeks, function (x) { return x.passed; });
    var sent = sum(s.tickets.weeks, function (x) { return x.sent; }), signed = sum(s.tickets.weeks, function (x) { return x.signed; });
    return [
      { key: "days", label: "Days finished", value: sum(s.days.weeks) + " of 50", sub: "This week: " + (s.days.weeks[w - 1] || 0) + " of 5" },
      { key: "pr", label: "PRs merged to main", value: merged + " of " + due, sub: due ? "Weeks with a PR due so far" : "Your first one is due Friday" },
      { key: "codex", label: "Codex reviews passed", value: passed + " of " + runs, sub: s.codex.notConnected ? "Codex reviews aren't connected yet" : runs ? "Runs on your weekly PRs" : "No runs yet" },
      { key: "tickets", label: "Tickets done", value: signed + " of " + sent, sub: sent ? "Tickets on your lead page" : "None written yet" }
    ].map(function (t) { t.example = s[t.key].source === "example"; return t; });
  }
  function drawTiles(box, data) {
    box.textContent = "";
    tiles(data).forEach(function (t) {
      var c = el("div", "pg-tile" + (t.example ? " is-ex" : ""));
      c.setAttribute("data-key", t.key);
      var top = el("p", "pg-tile-l", t.label);
      if (t.example) top.appendChild(exTag());
      c.appendChild(top);
      c.appendChild(el("p", "pg-tile-v num", t.value));
      c.appendChild(el("p", "pg-tile-s", t.sub));
      box.appendChild(c);
    });
  }

  // ---------- chart ----------
  var G = { w: 640, h: 220, l: 30, r: 8, t: 26, b: 28 };
  function drawChart(svg, legend, data) {
    var s = data.sections, n = s.days.weeks.length;
    svg.textContent = "";
    var ph = G.h - G.t - G.b, slot = (G.w - G.l - G.r) / n, bw = Math.min(30, slot * 0.5), unit = ph / 5;
    for (var y = 0; y <= 5; y++) {
      var yy = G.t + ph - y * unit;
      svg.appendChild(sv("line", { x1: G.l, x2: G.w - G.r, y1: yy, y2: yy, class: "pg-grid" }));
      svg.appendChild(sv("text", { x: G.l - 8, y: yy + 4, class: "pg-axis", "text-anchor": "end" }, String(y)));
    }
    for (var i = 0; i < n; i++) {
      var d = s.days.weeks[i] || 0, pr = s.pr.weeks[i], cx = G.l + slot * i + slot / 2;
      var g = sv("g", { class: "pg-col" + (i + 1 === data.week ? " is-now" : "") });
      g.appendChild(sv("title", null, "Week " + (i + 1) + ": " + d + " of 5 days" + (pr && pr !== "upcoming" ? ", PR " + PR_WORD[pr].toLowerCase() : "")));
      var bh = d * unit, top = G.t + ph - bh;
      if (d) g.appendChild(sv("rect", { x: cx - bw / 2, y: top, width: bw, height: bh, rx: 4, class: "pg-bar" + (s.days.source === "example" ? " is-ex" : "") }));
      else g.appendChild(sv("rect", { x: cx - bw / 2, y: G.t + ph - 2, width: bw, height: 2, rx: 1, class: "pg-bar-empty" }));
      if (pr && pr !== "upcoming") g.appendChild(sv("circle", { cx: cx, cy: Math.max(G.t - 12, top - 12), r: 5, class: "pg-dot pg-dot-" + pr + (s.pr.source === "example" ? " is-ex" : "") }));
      g.appendChild(sv("text", { x: cx, y: G.h - 8, class: "pg-axis" + (i + 1 === data.week ? " is-now" : ""), "text-anchor": "middle" }, "W" + (i + 1)));
      svg.appendChild(g);
    }
    legend.textContent = "";
    [["pg-key-bar", "Days finished", s.days.source], ["pg-key-merged", "PR merged", s.pr.source], ["pg-key-open", "PR open", s.pr.source], ["pg-key-missing", "PR not opened", s.pr.source]]
      .forEach(function (k) {
        var li = el("li", null);
        var key = el("span", "pg-key " + k[0]); key.setAttribute("aria-hidden", "true");
        li.appendChild(key);
        li.appendChild(D.createTextNode(k[1]));
        if (k[2] === "example" && (k[0] === "pg-key-bar" || k[0] === "pg-key-merged")) li.appendChild(exTag());
        legend.appendChild(li);
      });
  }

  // ---------- table ----------
  var COLS = [
    { key: null, label: "Week" },
    { key: "days", label: "Days", cell: function (v) { return v + " of 5"; } },
    { key: "pr", label: "PR to main", cell: function (v) { return PR_WORD[v] || "Upcoming"; } },
    { key: "codex", label: "Codex review", cell: function (v) { return v.runs ? v.passed + " of " + plural(v.runs, "run", "runs") + " passed" : "No runs"; } },
    { key: "tickets", label: "Tickets done", cell: function (v) { return v.sent ? v.signed + " of " + v.sent : "None yet"; } },
    { key: "ai", label: "AI requests", cell: function (v) { return String(v); } }
  ];
  function drawTable(head, body, data) {
    var s = data.sections;
    head.textContent = ""; body.textContent = "";
    COLS.forEach(function (c) {
      var th = el("th", null, c.label); th.scope = "col";
      if (c.key && s[c.key].source === "example") th.appendChild(exTag());
      head.appendChild(th);
    });
    for (var i = 0; i < s.days.weeks.length; i++) {
      var tr = el("tr", i + 1 === data.week ? "is-now" : null);
      var th = el("th", null, "Week " + (i + 1)); th.scope = "row";
      if (i + 1 === data.week) { th.appendChild(el("span", "pg-nowtag", "This week")); tr.setAttribute("aria-current", "true"); }
      tr.appendChild(th);
      COLS.slice(1).forEach(function (c) {
        var td = el("td", "num", c.cell(s[c.key].weeks[i]));
        if (c.key === "pr") td.setAttribute("data-pr", s.pr.weeks[i]);
        tr.appendChild(td);
      });
      body.appendChild(tr);
    }
  }

  // ---------- note and summary ----------
  function noteText(data) {
    var s = data.sections, ex = Object.keys(s).filter(function (k) { return s[k].source === "example"; });
    if (!data.signedIn) return "You're not signed in, so everything here is example work. Sign in to see your own.";
    if (!ex.length) return "";
    var t = "Sections marked Example show sample work, so you can see what goes there. Each one switches to your own work as soon as there's a record of it.";
    if (!data.live) t += " Your records couldn't be loaded just now, so this shows what's saved in this browser.";
    return t;
  }
  function summary(data) {
    var s = "Week " + data.week + " of 10.";
    if (data.sections.days.source === "real") s += " " + sum(data.sections.days.weeks) + " of 50 days finished.";
    return s;
  }

  // ---------- tour ----------
  var TOUR = [
    { target: "#pg-head", title: "Your progress", text: "This page shows your work in the program, week by week." },
    { target: "#pg-note", title: "Example work", text: "Until there's a record of your own work, a section shows example numbers marked Example. Yours replace them as they come in." },
    { target: "#pg-tiles", title: "Your totals", text: "Days finished, weekly PRs merged to your fork's main, Codex reviews passed, and your tickets done." },
    { target: "#pg-chart", title: "Each week at a glance", text: "A bar for the days you finished each week, and a dot for that week's PR to main, which is due Friday at 11:59 PM." },
    { target: "#pg-weeks", title: "Week by week", text: "The same numbers in a table, with your Codex reviews, tickets and AI requests for each week." },
    { target: function () { return D.querySelector(".id-badge .av-btn"); }, title: "Come back any time", text: "Open Your progress from your avatar menu." }
  ];
  function tourId() {
    var me = null;
    try { me = JSON.parse(root.localStorage.getItem("fde_identity") || "null"); } catch (e) { /* none */ }
    var A = root.FDE_AV;
    if (!me) return "";
    return "progress-" + (A && A.seedOf && A.loginId ? A.seedOf(A.loginId(me)) : "learner");
  }
  function tour(force) {
    var W = root.FDEViz && root.FDEViz.walkthrough, id = tourId() || "progress-guest";
    if (!W) return null;
    if (force) return W.start(id, TOUR);
    if (!tourId()) return null;                            // first visit is per learner, so only once signed in
    return W.firstVisit(id, TOUR);
  }

  function draw(data) {
    D.getElementById("pg-sum").textContent = summary(data);
    var note = D.getElementById("pg-note"), t = noteText(data);
    note.textContent = t; note.hidden = !t;
    drawTiles(D.getElementById("pg-tiles"), data);
    drawChart(D.getElementById("pg-svg"), D.getElementById("pg-legend"), data);
    drawTable(D.getElementById("pg-thead"), D.getElementById("pg-tbody"), data);
  }
  async function boot() {
    var data = await root.FDE_PROGRESS_DATA.load();
    draw(data);
    var btn = D.getElementById("pg-tour");
    if (btn && root.FDEViz && root.FDEViz.walkthrough) {
      btn.hidden = false;
      btn.addEventListener("click", function () { tour(true); });
    }
    setTimeout(function () { tour(false); }, 300);         // let the top bar and avatar settle first
    root.addEventListener("fde-progress-sync", function () { root.FDE_PROGRESS_DATA.load().then(draw); });
  }

  root.FDE_PROGRESS_PAGE = { boot: boot, _test: { tiles: tiles, noteText: noteText, summary: summary, TOUR: TOUR, tourId: tourId, tour: tour } };
  if (D && D.getElementById && D.getElementById("pg-tiles")) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof window !== "undefined" ? window : this);
