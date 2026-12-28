/* Your progress: what to work on next, this week's client work, AI help, the certification and every week so far.
   "Ask my trainer for a one-on-one" isn't drawn: it has no working action. The pace is a plain fact: no "Behind" or
   "On pace" label. Everything is built with text nodes, and this file sends nothing. codex-review.js draws the final
   review and the daily one inside "This week". */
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
  var STEPS = 5;                                            // action items shown before "Show more"
  var DAYS_WAIT = 8000;                                     // the finished-days record says nothing when it fails

  function el(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function show(id, on) { var n = D.getElementById(id); if (n) n.hidden = !on; }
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

  // Null for a part whose record couldn't be read.
  function tiles(data) {
    var s = data.sections, pr = s.pr.weeks, tk = s.tickets.weeks, before = data.week - (data.over ? 0 : 1);
    if (pr && pr.slice(0, before).indexOf("unknown") !== -1) pr = null;
    if (tk && tk.indexOf(null) !== -1) tk = null;
    var due = pr && pr.filter(function (x) { return x !== "upcoming" && x !== "unknown"; }).length;
    var merged = pr && pr.filter(function (x) { return x === "merged"; }).length, written = tk && sum(tk, function (x) { return x.sent; });
    return [
      s.days.weeks && { key: "days", label: "Days finished", value: String(sum(s.days.weeks)), of: "of " + DAYS, example: s.days.source === "example" },
      pr && { key: "pr", label: "Pull requests merged to main", value: due ? String(merged) : "None due yet", of: due ? "of " + due + " due" : "", example: s.pr.source === "example" },
      // "done" is the learner's own tick, not a client sign-off
      tk && { key: "tickets", label: "Tickets done", value: written ? String(sum(tk, function (x) { return x.signed; })) : "None written yet", of: written ? "of " + written + " written" : "", example: s.tickets.source === "example" }
    ].filter(Boolean);
  }
  function drawTiles(box, data) {
    box.textContent = "";
    tiles(data).filter(function (t) { return t.key === "pr" || t.key === "tickets"; }).forEach(function (t) {
      var c = el("div", "pg-tile"), dt = el("dt", null, t.label), dd = el("dd", "num", t.value + (t.of ? " " + t.of : ""));
      c.appendChild(dt); c.appendChild(dd);
      box.appendChild(c);
    });
    box.hidden = !box.childNodes.length;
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
      var n = el("span", "num", s.done + " of " + s.total);
      n.setAttribute("aria-label", s.done + " of " + s.total + " days finished" + (s.part > 0 ? ", " + s.pct + "% read" : ""));
      row.appendChild(name); row.appendChild(bar); row.appendChild(n);
      box.appendChild(row);
    });
    markEx("pg-sections-h", data.sections.days.source === "example");
  }

  /* The count is this browser's copy, brought up to date by assets/js/progress.js ("fde-progress-sync"). With nothing
     saved here, 0 days is only a fact once that record has arrived. */
  var synced = false, waited = false;
  function daysKnown(data) {
    var P = root.FDE_PROGRESS, w = data.sections.days.weeks, me = null;
    if (!data.signedIn || (w && sum(w)) || synced) return "yes";
    try { me = JSON.parse(root.localStorage.getItem("fde_identity") || "null"); } catch (e) { /* none */ }
    if (!P || typeof P.sync !== "function" || (me && me.role === "qc")) return w ? "yes" : "no";   // these never ask the service
    return waited ? "no" : "wait";
  }
  function drawDays(data) {
    var known = daysKnown(data), t = known === "yes" && tiles(data)[0];
    show("pg-days-wait", known === "wait");
    show("pg-sections", known === "yes");
    if (!t) return;
    setText("pg-days-n", t.value + " " + t.of);
    markEx("pg-days", t.example);
    D.getElementById("pg-days-bar").setAttribute("style", "width:" + Math.round(Number(t.value) / DAYS * 100) + "%");
    setText("pg-kicker", kicker(data));
    drawSections(D.getElementById("pg-sp"), data);
  }

  // Hidden with no report. The report's summary and progress paragraphs are never sent here.
  function reportDate(iso) {
    var t = Date.parse(iso || "");
    if (isNaN(t)) return "";
    try { return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }).format(new Date(t)); }
    catch (e) { return ""; }
  }
  function steps(list, items) {
    list.textContent = "";
    items.forEach(function (t) { list.appendChild(el("li", null, t)); });   // report text is text, never markup
  }
  function drawReport(data) {
    var r = data.report;
    show("pg-report", !!r);
    show("pg-day", !r);
    markEx("pg-next-h", !!r && r.source === "example");
    if (!r) { drawDay(data); return; }
    var focus = D.getElementById("pg-focus"), date = reportDate(r.generatedAt), rest = r.actionItems.slice(STEPS), more = D.getElementById("pg-more");
    steps(focus, r.focus);
    focus.hidden = D.getElementById("pg-focus-h").hidden = !r.focus.length;
    focus.toggleAttribute("data-long", r.focus.length > 3 || r.focus.join("").length > 90);
    steps(D.getElementById("pg-actions"), r.actionItems.slice(0, STEPS));
    D.getElementById("pg-actions").hidden = D.getElementById("pg-actions-h").hidden = !r.actionItems.length;
    more.hidden = !rest.length;
    setText("pg-more-t", "Show " + rest.length + " more");
    steps(D.getElementById("pg-actions-more"), rest);
    D.getElementById("pg-actions-more").setAttribute("start", String(STEPS + 1));
    setText("pg-report-date", date ? ", " + date : "");
  }
  function drawDay(data) {
    var known = daysKnown(data), p = data.position, wk = (root.WEEKS || [])[p.week - 1], day = wk && wk.days[p.day - 1];
    var over = known === "yes" && data.sections.days.weeks && sum(data.sections.days.weeks) >= DAYS;
    var open = !root.FDE_weekOpen || root.FDE_weekOpen(p.week) || !!(root.FDE_canPreview && root.FDE_canPreview());
    var go = D.getElementById("pg-day-go"), box = D.getElementById("pg-day");
    box.toggleAttribute("data-wait", known === "wait");
    if (known === "yes" && !over && day) {
      setText("pg-day-t", day.t);
      setText("pg-day-s", kicker(data) + (open ? "" : ", opens soon"));
    } else {
      setText("pg-day-t", over ? "You finished every day" : "Your next lesson");
      setText("pg-day-s", over ? "Every day stays open for review" : known === "wait" ? "" : "Your finished days couldn't be loaded just now");
    }
    var lesson = known === "yes" && !over && day && open;
    go.setAttribute("href", lesson ? "w" + ("0" + p.week).slice(-2) + "d" + p.day + ".html" : "index.html");
    go.textContent = lesson ? "Open the lesson" : "Open the curriculum";
    setText("pg-day-foot", data.reportRead ? "Your weekly report's next steps show here once you have one." : "Your weekly report couldn't be loaded just now.");
  }

  /* ---------- this week ---------- */
  var LEAD = "";
  function drawLead(data) {
    D.getElementById("pg-week-h").firstChild.data = (data && data.over ? "Week " + data.week : "This week") + " with ";
    setText("pg-lead", LEAD ? LEAD.split(/\s+/)[0] : (data && data.client) || "your client");
  }
  // Null when the browser still caches a cohort-days.js without week().
  function dates() { var C = root.FDE_COHORT_DAYS; return C && C.week ? C.week(root.FDE_COHORT || "") : null; }
  // "" until the cohort is known, as the day depends on it.
  function prDue() {
    var w = root.FDE_COHORT && dates();
    return w ? (w.prPast ? "Was due " : "Due ") + w.on.prDay.slice(0, 3) + " " + root.FDE_COHORT_DAYS.md(w.pr) + ", noon" : "";
  }
  var PULL = { merged: "Merged into main", open: "Open, not merged yet", closed: "Closed without merging" };
  var OFF = "Couldn't be loaded just now";
  function drawWeek(data) {
    var s = data.sections, i = data.week - 1, tk = s.tickets.weeks && s.tickets.weeks[i], pr = s.pr.weeks && s.pr.weeks[i];
    drawLead(data);
    setText("pg-due", data.over || pr === "merged" ? "" : prDue());
    markEx("pg-week-h", s.pr.source === "example");
    setText("pg-tix-s", !tk ? OFF : tk.sent ? tk.signed + " of " + tk.sent + " done" : "None written yet");
    D.getElementById("pg-tix").toggleAttribute("data-done", !!(tk && tk.sent && tk.signed >= tk.sent));
    setText("pg-pr-s", !pr ? OFF : (data.pull && data.pull.number && PULL[pr] ? "#" + data.pull.number + ". " : "") + (PULL[pr] || (data.forkFailed ? "Your fork couldn't be read just now" : "One a week, dev into main")));
    D.getElementById("pg-pr-s").toggleAttribute("data-plain", !!pr && !PULL[pr] && !data.forkFailed);   // the final review's own line says as much
    var row = D.getElementById("pg-pr");
    row.setAttribute("data-pr", pr || "");
    row.setAttribute("data-n", String((data.pull && data.pull.number) || ""));   // codex-review.js names it once merged
    row.toggleAttribute("data-done", pr === "merged");
    row.setAttribute("data-pull", data.forkPull || "");        // codex-review.js links to that fork
  }

  var PR_WORD = { merged: "Merged", open: "Open", closed: "Closed, not merged", missing: "Not opened", unknown: "Not known" };
  var PR_S = { merged: "merged", open: "open", closed: "missing", missing: "missing", upcoming: "upcoming" };
  function prWord(v, isNow) {
    var due = isNow ? prDue() : "";
    return v === "open" && due ? "Open. " + due : PR_WORD[v] || due || (isNow ? "Due this week" : "Not due yet");
  }
  var NS = "http://www.w3.org/2000/svg";
  function prIcon(v) {
    var svg = D.createElementNS(NS, "svg"), c = D.createElementNS(NS, "circle");
    [["viewBox", "0 0 24 24"], ["aria-hidden", "true"], ["focusable", "false"]].forEach(function (a) { svg.setAttribute(a[0], a[1]); });
    [["cx", "12"], ["cy", "12"], ["r", "9"]].forEach(function (a) { c.setAttribute(a[0], a[1]); });
    svg.appendChild(c);
    if (v === "merged") { var ok = D.createElementNS(NS, "path"); ok.setAttribute("d", "M8 12.5l2.7 2.7L16 9.5"); svg.appendChild(ok); }
    else c.setAttribute("stroke-dasharray", "3.2 3");
    return svg;
  }
  // One square a ticket, up to ten; past that the words say it.
  function squares(v) {
    var box = el("span", "pg-sq");
    box.setAttribute("aria-hidden", "true");
    for (var i = 0; i < v.sent && v.sent <= 10; i++) { var q = el("i"); if (i < v.signed) q.setAttribute("data-on", ""); box.appendChild(q); }
    return box;
  }
  var COLS = [
    { key: null, label: "Week" },
    { key: "pr", label: "Pull request" },
    { key: "tickets", label: "Tickets done", cell: function (v) { return !v ? "Not known" : v.sent ? v.signed + " of " + v.sent : "None yet"; } },
    { key: "ai", label: "AI requests", cell: function (v) { return v === null ? "Not known" : String(v); } }
  ];
  // Up to this week, or further while example work fills a later one.
  function lastWeek(data) {
    var s = data.sections, n = data.week;
    for (var i = 0; i < 10; i++) {
      if ((s.days.weeks && s.days.weeks[i]) || (s.pr.weeks[i] !== "upcoming" && s.pr.weeks[i] !== "unknown") || (s.tickets.weeks[i] && s.tickets.weeks[i].sent) || s.ai.weeks[i]) n = Math.max(n, i + 1);
    }
    return n;
  }
  function drawTable(head, body, data) {
    var s = data.sections, on = !!(s.pr.weeks && s.tickets.weeks && s.ai.weeks);
    show("pg-weeks-t", on); show("pg-weeks-note", on); show("pg-weeks-off", !on);
    head.textContent = ""; body.textContent = "";
    if (!on) return;
    markEx("pg-weeks-h", s.pr.source === "example");
    var most = Math.max.apply(null, [1].concat(s.ai.weeks));
    COLS.forEach(function (c) {
      var th = el("th", null, c.label); th.scope = "col";
      head.appendChild(th);
    });
    for (var w = lastWeek(data); w >= 1; w--) {
      var i = w - 1, isNow = w === data.week && !data.over;
      var tr = el("tr", isNow ? "is-now" : null);
      var th = el("th", null, "Week " + w); th.scope = "row";
      if (isNow) tr.setAttribute("aria-current", "true");
      tr.appendChild(th);
      var pv = s.pr.weeks[i], pd = el("td"), chip = el("span", "wst", prWord(pv, isNow));
      chip.setAttribute("data-s", PR_S[pv] || "upcoming");
      chip.insertBefore(prIcon(pv), chip.firstChild);
      pd.setAttribute("data-pr", pv); pd.appendChild(chip); tr.appendChild(pd);
      COLS.slice(2).forEach(function (c) {
        var v = s[c.key].weeks[i], td = el("td", "num"), cell = el("span", c.key === "ai" ? "pg-ain" : null, c.cell(v));
        td.appendChild(cell);
        td.setAttribute("data-label", c.label);
        if (c.key === "tickets" && v && v.sent) td.insertBefore(squares(v), td.firstChild);
        if (c.key === "ai" && v) {
          var bar = el("i", "pg-bar"); bar.setAttribute("aria-hidden", "true"); bar.setAttribute("style", "--w:" + Math.round(v / most * 100) + "%");
          cell.appendChild(bar);
        }
        tr.appendChild(td);
      });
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
        : share >= 1 ? "It starts over at midnight ET. You've run out for today, so ask your trainer if you need more."
        : "It starts over at midnight ET. If you run out, ask your trainer."
    };
  }
  function drawAi(data) {
    var box = D.getElementById("pg-ai"), a = data.aiToday, st = aiState(a);
    if (!box) return;
    markEx("pg-ai-h", !!a && a.source === "example");
    var chip = setText("pg-ai-state", st ? st.word : data.aiRead ? "Not available" : ""); chip.setAttribute("data-on", st ? st.tone : "none");
    show("pg-ai-meter", !!st);
    box.setAttribute("data-tone", st ? st.tone : "none");
    setText("pg-ai-n", st ? a.n + (a.n === 1 ? " request. " : " requests. ") : "");
    setText("pg-ai-note", st ? st.note : data.aiRead ? "Your AI use isn't measured on this sign-in." : "Today's AI use couldn't be loaded just now.");
    if (!st) return;
    setText("pg-ai-usd", money(a.usd));
    setText("pg-ai-of", "of " + money(a.limit));
    D.getElementById("pg-ai-bar").setAttribute("style", "width:" + st.fill + "%");
  }

  // No practice-question count: the site doesn't keep one.
  function drawCert(data) {
    var c = data.cloud || { source: "real", value: "" }, v = c.value, lost = c.source === "browser" && !v;
    markEx("pg-cert-h", c.source === "example");
    setText("pg-certname", v ? CERT[v] : lost ? "Your cloud couldn't be loaded just now" : "Pick a cloud first");
    show("pg-cert-lead", !!v);
    setText("pg-cloud", v ? CLOUD[v] : lost ? "" : "Not picked yet");
    var note = D.getElementById("pg-cert-note");
    if (note) { note.textContent = c.source === "browser" && v ? "Saved in this browser. Your profile couldn't be read just now." : ""; note.hidden = !note.textContent; }
    var btn = D.getElementById("pg-cloud-btn");
    if (btn) btn.textContent = v || lost ? "Change cloud" : "Pick your cloud";
  }

  function noteText(data) {
    if (!data.signedIn) return "You're not signed in, so everything here is example work. Sign in to see your own.";
    if (!data.live) return "Your record couldn't be loaded just now. Parts of this page are missing or may be out of date.";
    if (!data.reportRead) return "Your weekly report couldn't be loaded just now." + (data.report ? " The one here is from earlier." : "");
    var tk = data.sections.tickets.weeks;
    return data.aiRead && tk && tk[data.week - 1] ? "" : "Part of your record couldn't be loaded just now.";
  }
  function drawNote(data) {
    var t = noteText(data);
    setText("pg-note-t", t);
    show("pg-note", !!t);
    show("pg-retry", data.signedIn && !!t);
  }

  var TOUR = [
    { target: "#pg-head", title: "Your progress", text: "This page shows your own work in the program." },
    { target: "#pg-note", title: "A note on this page", text: "This says when something here isn't your own work, or couldn't be loaded." },
    { target: "#pg-sections", title: "Days finished", text: "Open it to see the day you're on, and the days finished in each of the program's six sections." },
    { target: "#pg-next", title: "Work on this next", text: "The next steps from your latest weekly report. Until you have one, it's your next lesson." },
    { target: "#pg-week", title: "This week", text: "Your tickets and your pull request. Codex can review one pull request into dev a day, and give one final review a week." },
    { target: "#pg-ai", title: "AI help today", text: "Today's AI use against your daily limit. It starts over at midnight Eastern." },
    { target: "#pg-cert", title: "Your certification", text: "The cloud you picked and the certification that goes with it. Change it here." },
    { target: "#pg-weeks", title: "Week by week", text: "Each week's pull request, your tickets done and your AI requests." },
    { target: "#pg-tiles", title: "Your totals", text: "Weekly pull requests merged to your fork's main, and your tickets done." },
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

  var shown = null, turn = 0, newest = null;
  // Part by part: a later read that fails keeps what the page shows. The days and the cloud also live in this browser.
  function merge(data) {
    if (!shown || !shown.signedIn || !data.signedIn) return data;
    var out = data.live || !shown.live ? data : Object.assign({}, shown, { position: data.position, cloud: data.cloud, sections: Object.assign({}, shown.sections, { days: data.sections.days }) });
    return Object.assign({}, out, { report: data.reportRead ? data.report : shown.report, reportRead: data.reportRead });
  }
  function draw(data) {
    shown = data;
    drawNote(data);
    drawDays(data);
    drawReport(data);
    drawWeek(data);
    drawTiles(D.getElementById("pg-tiles"), data);
    drawTable(D.getElementById("pg-thead"), D.getElementById("pg-tbody"), data);
    drawAi(data);
    drawCert(data);
    show("pg-load", false);
    show("pg-body", true);
  }
  // Resolves once the newest read is on the page, which may be one that began after this call.
  async function reload() {
    var mine = ++turn;
    newest = root.FDE_PROGRESS_DATA.load().then(function (data) { if (mine === turn) draw(merge(data)); });
    for (var p = null; p !== newest;) { p = newest; await p; }
  }
  async function retry() {
    var btn = D.getElementById("pg-retry"), live = D.getElementById("live");
    if (btn.getAttribute("aria-disabled") === "true") return;
    btn.setAttribute("aria-disabled", "true");
    btn.textContent = "Trying…";
    await reload();
    btn.removeAttribute("aria-disabled");
    btn.textContent = "Try again";
    if (live) live.textContent = noteText(shown) || "Your progress is loaded.";
    if (!noteText(shown)) D.getElementById("main").focus();
  }
  async function boot() {
    // Before the first load: the record can arrive while it runs.
    root.addEventListener("fde-progress-sync", function () { synced = true; if (shown) reload(); });
    D.addEventListener("fde-lead-info", function (e) { LEAD = String((e.detail && e.detail.name) || "").slice(0, 80); drawLead(shown); });
    D.addEventListener("fde-cohort", function () { if (shown) draw(shown); });
    D.addEventListener("fde-cloud-saved", reload);
    await reload();
    if (daysKnown(shown) === "wait") setTimeout(function () { waited = true; draw(shown); }, DAYS_WAIT);
    D.getElementById("pg-retry").addEventListener("click", retry);
    var btn = D.getElementById("pg-tour");
    if (btn && root.FDEViz && root.FDEViz.walkthrough) {
      btn.hidden = false;
      btn.addEventListener("click", function () { tour(true); });
    }
    var cb = D.getElementById("pg-cloud-btn");
    if (cb) cb.addEventListener("click", function () { if (root.FDE_CLOUD) root.FDE_CLOUD.open(); });
    var fold = D.getElementById("pg-sections");
    D.addEventListener("click", function (e) { if (fold.open && !fold.contains(e.target)) fold.open = false; });
    fold.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !fold.open) return;
      fold.open = false;
      fold.querySelector("summary").focus();
    });
    setTimeout(function () { tour(false); }, 300);         // let the top bar and avatar settle first
  }

  root.FDE_PROGRESS_PAGE = { boot: boot, _test: { tiles: tiles, sections: sections, kicker: kicker, aiState: aiState, noteText: noteText, lastWeek: lastWeek, reportDate: reportDate, TOUR: TOUR, tourId: tourId, tour: tour, SECTIONS: SECTIONS, CERT: CERT } };
  if (D && D.getElementById && D.getElementById("pg-tiles")) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof window !== "undefined" ? window : this);
