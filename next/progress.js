/* Two blocks aren't drawn yet: Code review, while codex.available is false, and "Ask my trainer for a one-on-one",
   which has no working action. The pace is a plain fact: no "Behind" or "On pace" label. Everything is built with
   text nodes, and this file sends nothing. */
(function (root) {
  "use strict";
  var D = root.document;
  var DAYS = 50;
  // Same names and colours as the trainer desk (assets/js/trainer-desk.js SECTIONS).
  var SECTIONS = [
    { a: 1, b: 2, name: "Foundation AI Engineering", c: "#e8590c" },
    { a: 3, b: 5, name: "Agentic Systems", c: "#1c7ed6" },
    { a: 6, b: 7, name: "Production AI Systems", c: "#0b7285" },
    { a: 8, b: 8, name: "AI Observability", c: "#0ca678" },
    { a: 9, b: 9, name: "Production and Security", c: "#e03131" },
    { a: 10, b: 10, name: "Delivery and Handover", c: "#f08c00" }];
  // Names as next/certifications.html gives them.
  var CLOUD = { aws: "AWS", gcp: "Google Cloud" };
  var CERT = { aws: "AWS Certified Generative AI Developer – Professional", gcp: "Google Cloud Professional Agentic Architect" };
  // Same words as PAUSE in ai-ring.js.
  var PAUSE = {
    daily_cap: "Paused: you've reached today's limit. It resets at midnight Eastern, and your trainer can lift it.",
    burst: "Paused for a couple of minutes: a burst of requests. It starts again on its own.",
    loop: "One tool is paused for a few minutes: the same message was sent a few times in a row."
  };
  var NEAR = 0.8;                                           // same as NEAR in ai-ring.js

  function el(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function exTag() { return el("span", "pg-ex", "Example"); }
  function sum(a, f) { return a.reduce(function (s, x) { return s + (f ? f(x) : x); }, 0); }
  function money(x) { return "$" + (Number(x) || 0).toFixed(2); }
  function setText(id, t) { var n = D.getElementById(id); if (n) n.textContent = t; return n; }
  function markEx(id, on) {
    var h = D.getElementById(id);
    if (!h) return;
    var old = h.querySelector(".pg-ex");
    if (old) old.remove();
    if (on) h.appendChild(exTag());
  }

  // Only the learner's own place is said: no route gives the cohort's day.
  function kicker(data) { return "Week " + data.position.week + ", Day " + data.position.day; }

  function tiles(data) {
    var s = data.sections, a = data.aiToday;
    var due = s.pr.weeks.filter(function (x) { return x !== "upcoming"; }).length;
    var merged = s.pr.weeks.filter(function (x) { return x === "merged"; }).length;
    var sent = sum(s.tickets.weeks, function (x) { return x.sent; }), signed = sum(s.tickets.weeks, function (x) { return x.signed; });
    return [
      { key: "days", label: "Days finished", value: String(sum(s.days.weeks)), of: "of " + DAYS, example: s.days.source === "example" },
      { key: "pr", label: "PRs merged to main", value: String(merged), of: due ? "of " + due + " due" : "none due yet", example: s.pr.source === "example" },
      // "done" is the learner's own tick, not a client sign-off
      { key: "tickets", label: "Tickets done", value: String(signed), of: "of " + sent + " written", example: s.tickets.source === "example" },
      a ? { key: "ai", label: "AI used today", value: money(a.usd), of: "of " + money(a.limit), example: a.source === "example" }
        : { key: "ai", label: "AI used today", value: "Not available", of: "", example: false }
    ];
  }
  function drawTiles(box, data) {
    box.textContent = "";
    tiles(data).forEach(function (t) {
      var c = el("div", "pg-tile" + (t.example ? " is-ex" : ""));
      c.setAttribute("data-key", t.key);
      var dt = el("dt", null, t.label);
      if (t.example) dt.appendChild(exTag());
      var dd = el("dd", "num", t.value);
      if (t.of) { dd.appendChild(D.createTextNode(" ")); dd.appendChild(el("small", null, t.of)); }
      c.appendChild(dt); c.appendChild(dd);
      box.appendChild(c);
    });
  }

  function sections(data) {
    var w = data.sections.days.weeks, pt = data.sections.days.part || [];
    return SECTIONS.map(function (s) {
      var done = 0, part = 0, total = (s.b - s.a + 1) * 5;
      for (var i = s.a; i <= s.b; i++) { done += w[i - 1] || 0; part += Number(pt[i - 1]) || 0; }
      // The bar also fills for part of a day read; the number counts finished days.
      return { name: s.name, weeks: s.a === s.b ? "Week " + s.a : "Weeks " + s.a + "–" + s.b, c: s.c, done: done, part: part, total: total, pct: Math.min(100, Math.round((done + part) / total * 100)) };
    });
  }
  function drawSections(box, data) {
    box.textContent = "";
    sections(data).forEach(function (s) {
      var row = el("div", "ld-sp");
      row.setAttribute("style", "--pc:" + s.c);                // always a colour from SECTIONS, never from the reply
      var name = el("span", null, s.name + " ");
      name.appendChild(el("span", "muted", s.weeks));
      var bar = el("span", "sp-bar"); bar.setAttribute("aria-hidden", "true");
      var fill = el("i"); fill.setAttribute("style", "width:" + s.pct + "%"); bar.appendChild(fill);
      var n = el("span", "num", s.done + "/" + s.total);
      n.setAttribute("aria-label", s.done + " of " + s.total + " days finished" + (s.part > 0 ? ", " + s.pct + "% read" : ""));
      row.appendChild(name); row.appendChild(bar); row.appendChild(n);
      box.appendChild(row);
    });
    markEx("pg-sections-h", data.sections.days.source === "example");
  }

  // Hidden with no report. The report's summary and progress paragraphs are never sent here.
  function reportDate(iso) {
    var t = Date.parse(iso || "");
    if (isNaN(t)) return "";
    try { return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }).format(new Date(t)); }
    catch (e) { return ""; }
  }
  function drawReport(data) {
    var box = D.getElementById("pg-report"), r = data.report;
    if (!box) return;
    box.hidden = !r;
    if (!r) return;
    markEx("pg-report-h", r.source === "example");
    setText("pg-report-date", reportDate(r.generatedAt));
    [["pg-focus", r.focus], ["pg-actions", r.actionItems]].forEach(function (p) {
      var list = D.getElementById(p[0]);
      list.textContent = "";
      p[1].forEach(function (t) { list.appendChild(el("li", null, t)); });   // report text is text, never markup
      list.hidden = D.getElementById(p[0] + "-h").hidden = !p[1].length;
    });
  }

  var PR_WORD = { merged: "Merged", open: "Open", closed: "Closed, not merged", missing: "Not opened", upcoming: "Due Fri" };
  var PR_S = { merged: "merged", open: "open", closed: "missing", missing: "missing", upcoming: "upcoming" };
  function prWord(v, isNow) { return v === "open" && isNow ? "Open, due Fri" : PR_WORD[v] || "Due Fri"; }
  var COLS = [
    { key: null, label: "Week" },
    { key: "pr", label: "PR to main" },
    { key: "tickets", label: "Tickets done", num: true, cell: function (v) { return v.sent ? v.signed + " of " + v.sent : "None yet"; } },
    { key: "ai", label: "AI requests", num: true, cell: function (v) { return String(v); } }
  ];
  // Up to this week, or further while example work fills a later one.
  function lastWeek(data) {
    var s = data.sections, n = data.week;
    for (var i = 0; i < s.days.weeks.length; i++) {
      if (s.days.weeks[i] || (s.pr.weeks[i] && s.pr.weeks[i] !== "upcoming") || (s.tickets.weeks[i] && s.tickets.weeks[i].sent) || s.ai.weeks[i]) n = Math.max(n, i + 1);
    }
    return n;
  }
  function drawTable(head, body, data) {
    var s = data.sections;
    head.textContent = ""; body.textContent = "";
    COLS.forEach(function (c) {
      var th = el("th", c.num ? "num-r" : null, c.label); th.scope = "col";
      if (c.key && s[c.key].source === "example") th.appendChild(exTag());
      head.appendChild(th);
    });
    for (var w = lastWeek(data); w >= 1; w--) {
      var i = w - 1, isNow = w === data.week;
      var tr = el("tr", isNow ? "is-now" : null);
      var th = el("th", null, "Week " + w); th.scope = "row";
      if (isNow) tr.setAttribute("aria-current", "true");
      tr.appendChild(th);
      var pv = s.pr.weeks[i], pd = el("td"), chip = el("span", "wst", prWord(pv, isNow));
      chip.setAttribute("data-s", PR_S[pv] || "upcoming");
      pd.setAttribute("data-pr", pv); pd.appendChild(chip); tr.appendChild(pd);
      COLS.slice(2).forEach(function (c) { tr.appendChild(el("td", "num-r", c.cell(s[c.key].weeks[i]))); });
      body.appendChild(tr);
    }
  }

  // The meter's day is the Eastern day.
  function aiState(a) {
    if (!a) return null;
    var share = a.usd / a.limit;
    var tone = a.paused || share >= 1 ? "off" : share >= NEAR ? "watch" : "on";
    return {
      tone: tone,
      word: a.paused ? "Paused" : share >= 1 ? "At your limit" : share >= NEAR ? "Near your limit" : "On",
      fill: Math.max(0, Math.min(100, Math.round(share * 100))),
      note: a.paused ? (PAUSE[a.paused.reason] || "Paused for now. Your trainer can see this.")
        : "When you reach the limit, AI help pauses until midnight Eastern. Your trainer can lift the pause."
    };
  }
  function drawAi(data) {
    var box = D.getElementById("pg-ai"), a = data.aiToday, st = aiState(a);
    if (!box) return;
    box.hidden = !st;
    if (!st) return;
    markEx("pg-ai-h", a.source === "example");
    var chip = setText("pg-ai-state", st.word); chip.setAttribute("data-on", st.tone);
    setText("pg-ai-usd", money(a.usd));
    setText("pg-ai-of", "of your " + money(a.limit) + " daily limit");
    D.getElementById("pg-ai-bar").setAttribute("style", "width:" + st.fill + "%");
    box.setAttribute("data-tone", st.tone);
    setText("pg-ai-n", String(a.n));
    setText("pg-ai-note", st.note);
  }

  // No practice-question count: the site doesn't keep one.
  function drawCert(data) {
    var c = data.cloud || { source: "real", value: "" }, v = c.value;
    markEx("pg-cert-h", c.source === "example");
    setText("pg-cloud", v ? CLOUD[v] : "Not picked yet");
    setText("pg-certname", v ? CERT[v] : "Pick a cloud first");
    var note = D.getElementById("pg-cert-note");
    if (note) { note.textContent = c.source === "browser" && v ? "Saved in this browser. Your profile couldn't be read just now." : ""; note.hidden = !note.textContent; }
    var btn = D.getElementById("pg-cloud-btn");
    if (btn) btn.textContent = v ? "Change cloud" : "Pick your cloud";
  }

  function noteText(data) {
    var s = data.sections, ex = Object.keys(s).filter(function (k) { return k !== "codex" && s[k].source === "example"; });
    if (!data.signedIn) return "You're not signed in, so everything here is example work. Sign in to see your own.";
    if (!ex.length) return "";
    var t = "Parts marked Example show sample work, so you can see what goes there. Each one switches to your own work as soon as there's a record of it.";
    if (!data.live) t += " Your records couldn't be loaded just now, so this shows what's saved in this browser.";
    return t;
  }

  var TOUR = [
    { target: "#pg-head", title: "Your progress", text: "This page shows your own work in the program, and the day you're on." },
    { target: "#pg-note", title: "Example work", text: "Until there's a record of your own work, a part shows example numbers marked Example. Yours replace them as they come in." },
    { target: "#pg-tiles", title: "Your totals", text: "Days finished, weekly PRs merged to your fork's main, your tickets done, and today's AI use." },
    { target: "#pg-sections", title: "Sections", text: "Days finished in each of the program's six sections." },
    { target: "#pg-report", title: "Your weekly report", text: "What to focus on next week and your action items, from your latest weekly report." },
    { target: "#pg-weeks", title: "Week by week", text: "Each week's PR to main, which is due Friday at noon, your tickets done and your AI requests." },
    { target: "#pg-ai", title: "AI use today", text: "Today's AI use against your daily limit. It resets at midnight Eastern." },
    { target: "#pg-cert", title: "Certification", text: "The cloud you picked and the certification that goes with it. Change it here." },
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
    setText("pg-kicker", kicker(data));
    var note = D.getElementById("pg-note"), t = noteText(data);
    note.textContent = t; note.hidden = !t;
    drawTiles(D.getElementById("pg-tiles"), data);
    drawSections(D.getElementById("pg-sp"), data);
    drawReport(data);
    drawTable(D.getElementById("pg-thead"), D.getElementById("pg-tbody"), data);
    drawAi(data);
    drawCert(data);
  }
  function reload() { return root.FDE_PROGRESS_DATA.load().then(draw); }
  async function boot() {
    var data = await root.FDE_PROGRESS_DATA.load();
    draw(data);
    var btn = D.getElementById("pg-tour");
    if (btn && root.FDEViz && root.FDEViz.walkthrough) {
      btn.hidden = false;
      btn.addEventListener("click", function () { tour(true); });
    }
    var cb = D.getElementById("pg-cloud-btn");
    if (cb) cb.addEventListener("click", function () { if (root.FDE_CLOUD) root.FDE_CLOUD.open(); });
    D.addEventListener("fde-cloud-saved", reload);
    setTimeout(function () { tour(false); }, 300);         // let the top bar and avatar settle first
    root.addEventListener("fde-progress-sync", reload);
  }

  root.FDE_PROGRESS_PAGE = { boot: boot, _test: { tiles: tiles, sections: sections, kicker: kicker, aiState: aiState, noteText: noteText, lastWeek: lastWeek, reportDate: reportDate, TOUR: TOUR, tourId: tourId, tour: tour, SECTIONS: SECTIONS, CERT: CERT } };
  if (D && D.getElementById && D.getElementById("pg-tiles")) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof window !== "undefined" ? window : this);
