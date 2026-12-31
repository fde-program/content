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
    var merged = pr && pr.filter(function (x) { return x === "merged"; }).length, reviewed = tk && sum(tk, function (x) { return x.reviewed; });
    return [
      s.days.weeks && { key: "days", label: "Days finished", value: String(sum(s.days.weeks)), of: "of " + DAYS, example: s.days.source === "example" },
      pr && { key: "pr", label: "Pull requests merged to main", value: due ? String(merged) : "None due yet", of: due ? "of " + due + " due" : "", example: s.pr.source === "example" },
      tk && { key: "tickets", label: "Tickets signed off", value: reviewed ? String(sum(tk, function (x) { return x.signed; })) : "None reviewed yet", of: reviewed ? "of " + reviewed + " reviewed" : "", example: s.tickets.source === "example" }
    ].filter(Boolean);
  }
  // The three facts Week by week used to hold, inside the days opener.
  function drawTiles(box, data) {
    var ai = data.sections.ai.weeks, note = D.getElementById("pg-weeks-note");
    var rows = tiles(data).filter(function (t) { return t.key === "pr" || t.key === "tickets"; });
    if (ai && ai.indexOf(null) === -1) rows.push({ key: "ai", label: "AI requests", value: String(sum(ai)), of: "", example: data.sections.ai.source === "example" });
    box.textContent = "";
    rows.forEach(function (t) {
      var c = el("div", "pg-tile"), dt = el("dt", null, t.label), dd = el("dd", "num", t.value + (t.of ? " " + t.of : ""));
      c.appendChild(dt); c.appendChild(dd);
      box.appendChild(c);
    });
    box.hidden = !box.childNodes.length;
    if (note) note.hidden = box.hidden;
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
  /* ---------- where a step's button goes ----------
     The weekly report writes its steps as plain sentences, with no link in them. The target is worked out from things
     that are really on this site: the lesson titles and topics in data.js, the learner's tickets, and the practice
     pages. A step only goes to a lesson when one day is clearly the closest of the fifty; short of that it goes to the
     place that kind of step belongs, their client page or this week's lessons. The button says where it goes. */
  var STOP = ("about add after also and any are around ask back because been before being both bring but can change "
    + "check come could day did does doing done each even every finish first fix for from get give going had has have "
    + "her his how into its just keep know leave like look made make many may more most move much must name need next "
    + "not now off one only open other our out over own pick practice practise put read rewrite run said same see send "
    + "she should show some start still such take tell than that the their them then there these they thing this those "
    + "through time too try turn two under until use used using very want was way well were what when where which "
    + "while who why will with within without work write would you your").split(" ");
  var KINDS = [
    { re: /\bticket|acceptance criteri|sign-?off|requirement/i, href: "client-lead.html#requirements", label: "Open the ticket" },
    { re: /\binterview/i, href: "ai-interview.html", label: "Open interview practice" },
    { re: /system design|design (?:challenge|round|interview)/i, href: "system-design.html", label: "Open system design" },
    { re: /coding (?:round|prep|problem|practice)|practice problem|\balgorithm/i, href: "coding-prep.html", label: "Open coding prep" }
  ];
  var CLIENT = /\bclient|pull request|\bPR\b|stakeholder|handover|hand-?off|demo\b|read-?out|scope\b|your lead\b/i;
  /* A day only wins on at least two words that mean something: a word that fifty days share says nothing, and one
     word on its own is a coincidence waiting to happen. The score weighs a word by how few days hold it. */
  var COMMON = 5;        // a word in this many days or more is worth nothing
  var PAIR = 2;          // words a day has to share with the step
  var SURE = 0.5;        // the score the closest day has to reach
  var CLEAR = 1.5;       // and how far ahead of the next day it has to be

  function tokens(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ")
      .map(function (w) { return w.length > 3 && w.slice(-1) === "s" && w.slice(-2) !== "ss" ? w.slice(0, -1) : w; })
      .filter(function (w) { return w.length >= 3 && STOP.indexOf(w) < 0; });
  }
  // One entry a day of the curriculum, with the words of its title and its topics. Built once.
  var corpus = null;
  function days() {
    if (corpus) return corpus;
    var list = [], df = {};
    (root.WEEKS || []).forEach(function (wk) {
      (wk.days || []).forEach(function (day, i) {
        var set = {};
        tokens(day.t + " " + (day.s || "")).forEach(function (w) { set[w] = true; });
        Object.keys(set).forEach(function (w) { df[w] = (df[w] || 0) + 1; });
        list.push({ week: wk.w, day: i + 1, set: set });
      });
    });
    corpus = { list: list, df: df };
    return corpus;
  }
  function closestDay(text) {
    var c = days(), best = null, second = 0, said = tokens(text);
    c.list.forEach(function (d) {
      var score = 0, hits = 0;
      said.forEach(function (w) { if (d.set[w] && c.df[w] < COMMON) { score += 1 / c.df[w]; hits++; } });
      if (hits < PAIR) return;
      if (!best || score > best.score) { second = best ? best.score : second; best = { week: d.week, day: d.day, score: score }; }
      else if (score > second) second = score;
    });
    return best && best.score >= SURE && best.score >= second * CLEAR ? best : null;
  }
  function weekOpen(w) { return !root.FDE_weekOpen || root.FDE_weekOpen(w) || !!(root.FDE_canPreview && root.FDE_canPreview()); }
  function thisWeek(data) { return "index.html#week-" + Math.min(10, Math.max(1, (data && data.position && data.position.week) || 1)); }
  function stepLink(text, data) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].re.test(text)) return { href: KINDS[i].href, label: KINDS[i].label };
    var hit = closestDay(text);
    if (hit && weekOpen(hit.week)) return { href: "w" + ("0" + hit.week).slice(-2) + "d" + hit.day + ".html", label: "Reread the lesson" };
    if (hit) return { href: "index.html#week-" + hit.week, label: "Open this week's lessons" };
    if (CLIENT.test(text)) return { href: "client-lead.html", label: "Open your client page" };
    return { href: thisWeek(data), label: "Open this week's lessons" };
  }

  function lines(list, items) {
    list.textContent = "";
    items.forEach(function (t) { list.appendChild(el("li", null, t)); });   // report text is text, never markup
  }
  function steps(list, items, data) {
    list.textContent = "";
    items.forEach(function (t) {
      var li = el("li"), to = stepLink(t, data), go = el("a", "btn", to.label);
      li.appendChild(el("span", null, t));
      go.setAttribute("href", to.href);
      li.appendChild(go);
      list.appendChild(li);
    });
  }
  function drawReport(data) {
    var r = data.report;
    show("pg-report", !!r);
    show("pg-day", !r);
    markEx("pg-next-h", !!r && r.source === "example");
    if (!r) { drawDay(data); return; }
    var focus = D.getElementById("pg-focus"), date = reportDate(r.generatedAt), rest = r.actionItems.slice(STEPS), more = D.getElementById("pg-more");
    lines(focus, r.focus);
    focus.hidden = D.getElementById("pg-focus-h").hidden = !r.focus.length;
    focus.toggleAttribute("data-long", r.focus.length > 3 || r.focus.join("").length > 90);
    steps(D.getElementById("pg-actions"), r.actionItems.slice(0, STEPS), data);
    D.getElementById("pg-actions").hidden = D.getElementById("pg-actions-h").hidden = !r.actionItems.length;
    more.hidden = !rest.length;
    setText("pg-more-t", "Show " + rest.length + " more");
    steps(D.getElementById("pg-actions-more"), rest, data);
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
    var early = w && w.first ? "Week " + w.first.week + "'s due " + w.first.day + ", end of day. This week's " : "";
    return w ? early + (w.prPast ? "Was due " : early ? "due " : "Due ") + w.on.prDay.slice(0, 3) + " " + root.FDE_COHORT_DAYS.md(w.pr) + (w.on.prWhen ? ", end of day" : ", noon") : "";
  }
  var PULL = { merged: "Merged into main", open: "Open, not merged yet", closed: "Closed without merging" };
  var OFF = "Couldn't be loaded just now";
  function drawWeek(data) {
    var s = data.sections, i = data.week - 1, tk = s.tickets.weeks && s.tickets.weeks[i], pr = s.pr.weeks && s.pr.weeks[i];
    drawLead(data);
    setText("pg-due", data.over || pr === "merged" ? "" : prDue());
    markEx("pg-week-h", s.pr.source === "example");
    setText("pg-tix-s", !tk ? OFF : tk.reviewed ? tk.signed + " of " + tk.reviewed + " signed off" + (tk.signed < tk.reviewed ? ", " + (tk.reviewed - tk.signed) + " sent back" : "") : "None reviewed yet");
    D.getElementById("pg-tix").toggleAttribute("data-done", !!(tk && tk.reviewed && tk.signed >= tk.reviewed));
    setText("pg-pr-s", !pr ? OFF : (data.pull && data.pull.number && PULL[pr] ? "#" + data.pull.number + ". " : "") + (PULL[pr] || (data.forkFailed ? "Your fork couldn't be read just now" : "One a week, dev into main")));
    D.getElementById("pg-pr-s").toggleAttribute("data-plain", !!pr && !PULL[pr] && !data.forkFailed);   // the final review's own line says as much
    var row = D.getElementById("pg-pr");
    row.setAttribute("data-pr", pr || "");
    row.setAttribute("data-n", String((data.pull && data.pull.number) || ""));   // codex-review.js names it once merged
    row.toggleAttribute("data-done", pr === "merged");
    row.setAttribute("data-pull", data.forkPull || "");        // codex-review.js links to that fork
  }

  /* ---------- Interview and design scores ----------
     Two lines, a dashed line at the pass mark, and each point labelled, so no one has to read a scale. The service
     sends one entry a week with a finished score; a week still being marked sends null and draws no point. */
  var NS = "http://www.w3.org/2000/svg";
  var PASS = 75;                        // the pass mark, as next/ai-interview.html and next/system-design.html say
  var SERIES = [{ k: "interview", s: "i", name: "AI interview" }, { k: "design", s: "d", name: "System design" }];
  // One unit is one pixel, so the words stay their own size and the plot takes the panel's whole width.
  var PLOT = { left: 52, top: 40, foot: 130, labels: 172, height: 184, width: 420 };

  function node(tag, attrs, text) {
    var n = D.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  // The band always holds the pass mark, with a little room above and below what was scored.
  function band(rows) {
    var lo = PASS, hi = PASS;
    rows.forEach(function (r) {
      SERIES.forEach(function (x) { if (r[x.k] !== null) { lo = Math.min(lo, r[x.k]); hi = Math.max(hi, r[x.k]); } });
    });
    lo = Math.max(0, lo - 5); hi = Math.min(100, hi + 5);
    return { lo: lo, hi: Math.max(hi, lo + 10) };
  }
  function chart(rows, width) {
    var right = width - 40;
    var b = band(rows), n = rows.length, span = PLOT.foot - PLOT.top;
    var x = function (i) { return n < 2 ? (PLOT.left + right) / 2 : PLOT.left + i * (right - PLOT.left) / (n - 1); };
    // "Week 10" under every point when it fits, then "W10", then the number alone on a phone.
    var step = n > 1 ? x(1) - x(0) : width, wk = step < 40 ? "" : step < 76 ? "W" : "Week ";
    var y = function (v) { return PLOT.foot - (v - b.lo) / (b.hi - b.lo) * span; };
    var v = node("svg", { "class": "pg-sv", viewBox: "0 0 " + width + " " + PLOT.height, "aria-hidden": "true", focusable: "false" });
    v.appendChild(node("line", { "class": "pg-pass", x1: PLOT.left - 20, x2: right + 20, y1: y(PASS), y2: y(PASS) }));
    v.appendChild(node("text", { "class": "pg-tick", x: PLOT.left - 26, y: y(PASS) + 5, "text-anchor": "end" }, String(PASS)));
    SERIES.forEach(function (x2) {
      var pts = [];
      rows.forEach(function (r, i) { if (r[x2.k] !== null) pts.push([x(i), y(r[x2.k]), r[x2.k], i]); });
      if (pts.length > 1) v.appendChild(node("polyline", { "class": "pg-line", "data-s": x2.s, points: pts.map(function (p) { return p[0] + "," + p[1]; }).join(" ") }));
      pts.forEach(function (p) {
        var other = rows[p[3]][x2.k === "interview" ? "design" : "interview"];
        // The lower of two sits under its point; one alone keeps its number clear of the pass line.
        var under = other === null ? p[2] < PASS : other > p[2];
        v.appendChild(node("circle", { "class": "pg-dot", "data-s": x2.s, cx: p[0], cy: p[1], r: 6 }));
        v.appendChild(node("text", { "class": "pg-val", x: p[0], y: p[1] + (under ? 26 : -16), "text-anchor": "middle" }, String(p[2])));
      });
    });
    rows.forEach(function (r, i) { v.appendChild(node("text", { "class": "pg-wk", x: x(i), y: PLOT.labels, "text-anchor": "middle" }, wk + r.week)); });
    return v;
  }
  var NO_SCORE = "You have no interview or design score yet. Your first practice puts one here.";
  var plotW = 0, plotWatch = null;
  function drawScores(data) {
    var s = data.sections.scores, rows = s.weeks || [], on = !!rows.length;
    var box = D.getElementById("pg-scores-chart"), body = D.getElementById("pg-scores-rows");
    if (!box) return;
    markEx("pg-scores-h", on && s.source === "example");
    show("pg-scores-key", on); show("pg-scores-chart", on); show("pg-scores-tbl", on); show("pg-scores-empty", !on);
    box.textContent = ""; body.textContent = "";
    if (!on) { setText("pg-scores-none", s.source === "missing" ? "Your scores couldn't be loaded just now." : NO_SCORE); return; }
    var fit = function () {
      var w = Math.max(280, Math.round(box.clientWidth) || PLOT.width);
      if (w === plotW && box.firstChild) return;
      plotW = w; box.textContent = ""; box.appendChild(chart(rows, w));
    };
    fit();
    if (plotWatch) plotWatch.disconnect();
    plotWatch = root.ResizeObserver ? new root.ResizeObserver(fit) : null;
    if (plotWatch) plotWatch.observe(box);
    rows.forEach(function (r) {
      var tr = el("tr"), th = el("th", null, "Week " + r.week);
      th.scope = "row";
      tr.appendChild(th);
      SERIES.forEach(function (x) { tr.appendChild(el("td", null, r[x.k] === null ? "Not tried yet" : String(r[x.k]))); });
      body.appendChild(tr);
    });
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
    if (data.kept && data.failed) return "Your record couldn't be loaded just now. This is how it looked when you last opened it.";
    if (data.kept) return "";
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
    { target: "#pg-sections", title: "Days finished", text: "Open it to see the day you're on, the days finished in each of the program's six sections, and your totals so far." },
    { target: "#pg-next", title: "Work on this next", text: "The next steps from your latest weekly report. Until you have one, it's your next lesson." },
    { target: "#pg-week", title: "This week", text: "Your tickets and your pull request. Codex can review one pull request into dev a day, and give one final review a week." },
    { target: "#pg-ai", title: "AI help today", text: "Today's AI use against your daily limit. It starts over at midnight Eastern." },
    { target: "#pg-cert", title: "Your certification", text: "The cloud you picked and the certification that goes with it. Change it here." },
    { target: "#pg-scores", title: "Interview and design scores", text: "Every week you practise, against the 75 you need." },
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
    var out = data.live || !shown.live ? data : Object.assign({}, shown, { failed: true, position: data.position, cloud: data.cloud, sections: Object.assign({}, shown.sections, { days: data.sections.days }) });
    return Object.assign({}, out, { report: data.reportRead ? data.report : shown.report, reportRead: data.reportRead });
  }
  function draw(data) {
    shown = data;
    drawNote(data);
    drawDays(data);
    drawReport(data);
    drawWeek(data);
    drawTiles(D.getElementById("pg-tiles"), data);
    drawScores(data);
    drawAi(data);
    drawCert(data);
    show("pg-load", false);
    show("pg-body", true);
  }
  // Resolves once the newest read is on the page, which may be one that began after this call.
  async function reload() {
    var mine = ++turn;
    if (!shown) { var had = await root.FDE_PROGRESS_DATA.load(true); if (had && !shown && mine === turn) draw(had); }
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

  root.FDE_PROGRESS_PAGE = { boot: boot, _test: { tiles: tiles, sections: sections, kicker: kicker, aiState: aiState, noteText: noteText, stepLink: stepLink, closestDay: closestDay, band: band, reportDate: reportDate, TOUR: TOUR, tourId: tourId, tour: tour, SECTIONS: SECTIONS, CERT: CERT } };
  if (D && D.getElementById && D.getElementById("pg-tiles")) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof window !== "undefined" ? window : this);
