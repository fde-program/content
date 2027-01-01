/* Every storage call is wrapped: with storage blocked, the page renders with defaults. */
(function () {
  "use strict";
  var SHELL_BASE = (document.currentScript && document.currentScript.src || "").replace(/shell\.js(\?.*)?$/, "");

  var KEY = "fde-d:v1";
  var THEME_KEY = "fde-d:theme";
  var WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  var WEEKDAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

  // Keeps the page working for this visit when storage is blocked.
  var mem = null;
  function readStore() {
    if (mem === null) {
      try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { mem = {}; }
    }
    return JSON.parse(JSON.stringify(mem));
  }
  function writeStore(obj) {
    mem = JSON.parse(JSON.stringify(obj));
    try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) { /* private mode: keep going */ }
  }
  function patchStore(fn) { var s = readStore(); fn(s); writeStore(s); return s; }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function topics(s) { return String(s || "").split(/\s*·\s*/).join(", "); }
  function dayId(w, d) { return "w" + String(w).padStart(2, "0") + "d" + d; }
  function programDay(w, d) { return (w - 1) * 5 + d; }
  function parseDayId(id) {
    var m = /^w(\d{2})d([1-5])$/.exec(id || "");
    return m ? { w: +m[1], d: +m[2] } : null;
  }

  // Week 1 Day 1 starts "in progress", so the hub shows a real position. A day at 80% counts as done
  // (day-part-core.js COUNTS).
  function dayState(id) {
    var days = readStore().days || {};
    if (days[id] !== "done" && (dayPct(id) || 0) >= countsAt()) return "done";
    if (days[id]) return days[id];
    return id === "w01d1" ? "in-progress" : "not-started";
  }
  function countsAt() { var c = window.FDE_DAY_PART && window.FDE_DAY_PART.COUNTS; return typeof c === "number" && c > 0 ? c : 80; }
  // null when the day was never measured
  function dayPct(id) {
    var l = readStore().lesson || {}, p = l[id] && l[id].pct;
    return typeof p === "number" && isFinite(p) && p >= 0 ? Math.min(100, Math.round(p)) : null;
  }
  function setDayState(id, state) {
    patchStore(function (s) { s.days = s.days || {}; s.days[id] = state; });
  }
  function currentDay() {
    var weeks = window.WEEKS || [];
    for (var i = 0; i < weeks.length; i++) {
      for (var d = 1; d <= weeks[i].days.length; d++) {
        var id = dayId(weeks[i].w, d);
        if (dayState(id) !== "done") return { w: weeks[i].w, d: d, id: id, state: dayState(id) };
      }
    }
    return null;
  }
  function stateWord(state) {
    return state === "done" ? "Done" : state === "in-progress" ? "In progress" : "Not started";
  }
  function doneCount() {
    var n = 0;
    (window.WEEKS || []).forEach(function (wk) {
      wk.days.forEach(function (_, i) { if (dayState(dayId(wk.w, i + 1)) === "done") n++; });
    });
    return n;
  }

  function rituals(w, d) {
    var r = [];
    if (!(w === 1 && d === 1)) r.push({ key: "iv", label: "AI interview" });
    if (d === 1) r.push({ key: "cr", label: "Client request" });
    if (w <= 8 && d === 2) r.push({ key: "sd", label: "System design starts" });
    if (w <= 8 && d === 3) r.push({ key: "ar", label: "Alternatives" });
    if (w >= 2 && d === 4) r.push({ key: "fs", label: "FDE Situation" });
    if (w <= 8 && d === 5) {
      r.push({ key: "sd", label: "System design due", due: true });
      r.push({ key: "ar", label: "Alternatives due", due: true });
    }
    return r;
  }

  var P = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var ICONS = {
    chat: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 7l8 6 8-6"/></svg>',
    task: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM9 12h6M9 16h4"/></svg>',
    system: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="4" width="7" height="6" rx="1"/><rect x="9" y="15" width="7" height="6" rx="1"/><path d="M6.5 10v2.5h11V10M12.5 12.5V15"/></svg>',
    progress: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>',
    fork: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M6 7.5v9M18 16.5V10a4 4 0 0 0-4-4h-3M13 3l-3 3 3 3"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6-1.2A4.6 4.6 0 0 1 17 18z"/></svg>',
    key: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    ai: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M19 16v5M16.5 18.5h5"/></svg>',
    feedback: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4zM12 8v3M12 13.2v.1"/></svg>',
    search: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    sun: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
    flag: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    up: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" ' + P + ' aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    mark: '<svg class="brand-mark" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" fill="var(--text)"/><rect x="6.5" y="6.5" width="4.5" height="11" rx="1" fill="var(--bg)"/><rect x="13" y="6.5" width="4.5" height="6" rx="1" fill="var(--accent)"/></svg>'
  };
  function stateIcon(state, cls) {
    var c = cls ? ' class="' + cls + '"' : "";
    if (state === "done") {
      return '<svg' + c + ' viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" fill="var(--healthy)"/><path d="M6 10.3l2.7 2.7L14 7.6" fill="none" stroke="var(--surface-1)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    if (state === "in-progress") {
      return '<svg' + c + ' viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="var(--accent)" stroke-width="2"/><path d="M10 4a6 6 0 0 1 0 12z" fill="var(--accent)"/></svg>';
    }
    return '<svg' + c + ' viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="var(--control-line)" stroke-width="1.75"/></svg>';
  }

  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function effectiveTheme() {
    var t = document.documentElement.getAttribute("data-theme");
    if (t === "light" || t === "dark") return t;
    return mq && mq.matches ? "dark" : "light";
  }
  function syncThemeChrome() {
    var dark = effectiveTheme() === "dark";
    var bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || (dark ? "#14171c" : "#f3f5f8");
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach(function (m) { m.setAttribute("content", bg); m.removeAttribute("media"); });
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      b.innerHTML = dark ? ICONS.sun : ICONS.moon;
      b.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
      b.setAttribute("title", dark ? "Light theme" : "Dark theme");
    });
    document.dispatchEvent(new CustomEvent("fde:theme"));
  }
  function toggleTheme() {
    var next = effectiveTheme() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* fine */ }
    syncThemeChrome();
  }
  if (mq && mq.addEventListener) mq.addEventListener("change", syncThemeChrome);

  function isTyping(e) {
    var t = e.target;
    if (!t || !t.tagName) return false;
    if (t.isContentEditable) return true;
    var tag = t.tagName.toLowerCase();
    if (tag === "textarea" || tag === "select") return true;
    if (tag === "input") {
      var type = (t.getAttribute("type") || "text").toLowerCase();
      return ["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].indexOf(type) === -1;
    }
    return false;
  }

  var pal, input, list, status, items = [], results = [], active = -1, opener = null;

  function buildIndex() {
    items = [];
    (window.WEEKS || []).forEach(function (wk) {
      var phase = (window.PHASES || {})[wk.phase] || {};
      wk.days.forEach(function (day, i) {
        var d = i + 1;
        items.push({
          id: dayId(wk.w, d), w: wk.w, d: d,
          title: day.t, sub: topics(day.s), star: day.star,
          where: "Week " + wk.w + ", " + WEEKDAYS[i],
          hay: [day.t, topics(day.s), wk.title, phase.label || "", "week " + wk.w, "day " + programDay(wk.w, d), WEEKDAYS_LONG[i]].join(" ").toLowerCase(),
          titleLc: day.t.toLowerCase()
        });
      });
    });
    (window.PAGES || []).forEach(function (pg) {
      items.push({
        page: pg.file, title: pg.title, sub: pg.purpose, where: pg.group === "Curriculum" ? "Page" : pg.group,
        hay: [pg.title, pg.purpose, pg.group, pg.when || "", "page"].join(" ").toLowerCase(),
        titleLc: pg.title.toLowerCase(), w: 99, d: 0
      });
    });
  }

  function search(q) {
    var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return items.slice();
    var out = [];
    items.forEach(function (it) {
      for (var i = 0; i < terms.length; i++) if (it.hay.indexOf(terms[i]) === -1) return;
      var score = 0;
      terms.forEach(function (t) {
        if (it.titleLc.indexOf(t) === 0) score += 4;
        else if (it.titleLc.indexOf(t) > -1) score += 3;
        else if (it.sub.toLowerCase().indexOf(t) > -1) score += 2;
        else score += 1;
      });
      out.push({ it: it, score: score });
    });
    out.sort(function (a, b) { return b.score - a.score || (a.it.w - b.it.w) || (a.it.d - b.it.d); });
    return out.map(function (x) { return x.it; });
  }

  function highlight(text, q) {
    var safe = esc(text);
    var terms = q.toLowerCase().split(/\s+/).filter(function (t) { return t.length > 1; });
    if (!terms.length) return safe;
    var re = new RegExp("(" + terms.map(function (t) { return esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")", "gi");
    return safe.replace(re, "<mark>$1</mark>");
  }

  function renderResults() {
    var q = input.value.trim();
    results = search(q);
    active = results.length ? 0 : -1;
    if (!results.length) {
      list.innerHTML = "";
      list.hidden = true;
      pal.querySelector(".pal-empty").hidden = false;
      pal.querySelector(".pal-empty").textContent = "Nothing matches “" + q + "”. Try a topic such as RAG or Kafka, or a page such as interview.";
    } else {
      list.hidden = false;
      pal.querySelector(".pal-empty").hidden = true;
      list.innerHTML = results.map(function (it, i) {
        var st = it.page ? "not-started" : dayState(it.id);
        return '<li role="option" class="pal-opt" id="pal-opt-' + i + '" aria-selected="' + (i === active) + '" data-i="' + i + '">' +
          '<span class="pal-where">' + esc(it.where) + "</span>" +
          '<span class="pal-t">' + highlight(it.title, q) + "</span>" +
          '<span class="pal-st">' + (it.page ? "" : it.star ? "Milestone" : st === "not-started" ? "" : stateWord(st)) + "</span>" +
          '<span class="pal-s">' + highlight(it.sub, q) + "</span></li>";
      }).join("");
    }
    status.textContent = q ? results.length + (results.length === 1 ? " result" : " results") : "All 50 days and every page";
    syncActive(false);
  }

  function syncActive(scroll) {
    var opts = list.querySelectorAll('[role="option"]');
    opts.forEach(function (o, i) { o.setAttribute("aria-selected", String(i === active)); });
    if (active >= 0 && opts[active]) {
      input.setAttribute("aria-activedescendant", opts[active].id);
      if (scroll) opts[active].scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function choose(i) {
    var it = results[i];
    if (!it) return;
    closePalette(false);
    if (it.page) { location.href = it.page; return; }
    if (typeof FDE.onJump === "function") FDE.onJump(it);
    else {
      var has = (window.PAGES || []).some(function (p) { return p.file === it.id + ".html"; });
      var pd = parseDayId(it.id);
      location.href = has ? it.id + ".html" : "index.html" + (pd ? "#week-" + pd.w : "");
    }
  }

  function openPalette(from) {
    if (!pal) return;
    opener = from || document.activeElement;
    input.value = "";
    renderResults();
    if (typeof pal.showModal === "function") pal.showModal(); else pal.setAttribute("open", "");
    input.setAttribute("aria-expanded", "true");
    input.focus();
  }
  function closePalette(restore) {
    if (!pal || !pal.open) return;
    input.setAttribute("aria-expanded", "false");
    if (typeof pal.close === "function") pal.close(); else pal.removeAttribute("open");
    if (restore !== false && opener && opener.focus) opener.focus();
  }

  function mountPalette() {
    buildIndex();
    pal = document.createElement("dialog");
    pal.className = "pal";
    pal.setAttribute("aria-labelledby", "pal-title");
    pal.innerHTML =
      '<h2 id="pal-title" class="sr-only">Go to a day or page</h2>' +
      '<div class="pal-head">' + ICONS.search +
      '<input class="pal-input" id="pal-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pal-list" ' +
      'aria-labelledby="pal-title" placeholder="Search days and pages…" autocomplete="off" spellcheck="false" name="site-search">' +
      '<button type="button" class="btn btn-quiet pal-close" data-pal-close>Close</button></div>' +
      '<ul class="pal-list" id="pal-list" role="listbox" aria-label="Days and pages"></ul>' +
      '<p class="pal-empty" hidden></p>' +
      '<p class="sr-only" role="status" aria-live="polite" id="pal-status"></p>' +
      '<div class="pal-foot" aria-hidden="true"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>';
    document.body.appendChild(pal);
    input = pal.querySelector(".pal-input");
    list = pal.querySelector(".pal-list");
    status = pal.querySelector("#pal-status");

    input.addEventListener("input", renderResults);
    input.addEventListener("keydown", function (e) {
      var n = results.length;
      if (e.key === "ArrowDown") { e.preventDefault(); if (n) { active = (active + 1) % n; syncActive(true); } }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (n) { active = (active - 1 + n) % n; syncActive(true); } }
      else if (e.key === "Home" && e.ctrlKey) { e.preventDefault(); active = 0; syncActive(true); }
      else if (e.key === "End" && e.ctrlKey) { e.preventDefault(); active = n - 1; syncActive(true); }
      else if (e.key === "Enter") { e.preventDefault(); choose(active); }
    });
    list.addEventListener("click", function (e) {
      var o = e.target.closest('[role="option"]');
      if (o) choose(+o.getAttribute("data-i"));
    });
    list.addEventListener("mousemove", function (e) {
      var o = e.target.closest('[role="option"]');
      if (o && +o.getAttribute("data-i") !== active) { active = +o.getAttribute("data-i"); syncActive(false); }
    });
    pal.querySelector("[data-pal-close]").addEventListener("click", function () { closePalette(); });
    pal.addEventListener("cancel", function (e) { e.preventDefault(); closePalette(); });
    pal.addEventListener("click", function (e) { if (e.target === pal) closePalette(); });

    document.querySelectorAll("[data-palette-open]").forEach(function (b) {
      b.addEventListener("click", function () { openPalette(b); });
    });
    document.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (pal.open) closePalette(); else openPalette();
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e) && !pal.open && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        openPalette();
      }
    });
  }

  /* Apple's damping ratio and response. Interruptible: starts from the live value and keeps its velocity. */
  function spring(o) {
    var x = o.from, v = o.velocity || 0, raf = 0, last = performance.now(), stopped = false;
    var damping = o.damping == null ? 1 : o.damping, response = o.response || 0.35;
    var w = (2 * Math.PI) / response, k = w * w, c = 2 * damping * w;
    function frame(now) {
      if (stopped) return;
      var dt = Math.min(0.064, (now - last) / 1000); last = now;
      var steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps;
      for (var i = 0; i < steps; i++) { var a = -k * (x - o.to) - c * v; v += a * h; x += v * h; }
      if (Math.abs(x - o.to) < 0.4 && Math.abs(v) < 6) { x = o.to; v = 0; o.onUpdate(x); if (o.onDone) o.onDone(); return; }
      o.onUpdate(x);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { stop: function () { stopped = true; cancelAnimationFrame(raf); }, get velocity() { return v; } };
  }
  /* where a flick would come to rest, and rubber-banding past an edge */
  function project(velocity, rate) { rate = rate || 0.998; return ((velocity / 1000) * rate) / (1 - rate); }
  function rubberband(over, dim, c) { c = c || 0.55; return (over * dim * c) / (dim + c * Math.abs(over)); }

  function initTopbar() {
    var bar = document.querySelector(".topbar");
    if (!bar) return;
    var ticking = false;
    function update() { bar.classList.toggle("is-scrolled", window.scrollY > 4); ticking = false; }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }
  /* iOS Safari only fires :active once a touch listener exists. */
  document.addEventListener("touchstart", function () {}, { passive: true });

  function boot() {
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) { b.addEventListener("click", toggleTheme); });
    document.querySelectorAll("[data-icon]").forEach(function (el) { el.innerHTML = ICONS[el.getAttribute("data-icon")] || ""; });
    syncThemeChrome();
    mountPalette();
    initTopbar();
    loadTopnav();
    loadClassLink();
    loadAsk();
    footPrivacy();
    loadFeedback();
    prefetchLinks();
  }
  // The page behind a link is fetched when a pointer rests on it. Fetched only: none of it runs until it is opened.
  function prefetchLinks() {
    if (!window.HTMLScriptElement || !HTMLScriptElement.supports || !HTMLScriptElement.supports("speculationrules")) return;
    var s = document.createElement("script");
    s.type = "speculationrules";
    s.textContent = JSON.stringify({ prefetch: [{ where: { href_matches: "/*.html*" }, eagerness: "moderate" }] });
    document.head.appendChild(s);
  }
  function loadFeedback() {
    if (document.body.hasAttribute("data-no-feedback") || !document.querySelector("header.topbar .topbar-in")) return;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = SHELL_BASE + "feedback.css"; document.head.appendChild(l);
    var s = document.createElement("script"); s.src = SHELL_BASE + "feedback.js"; document.body.appendChild(s);
  }
  function footPrivacy() {
    var box = document.querySelector(".site-foot > div");
    if (!box || box.querySelector("[data-foot-privacy]")) return;
    var p = document.createElement("p");
    var a = document.createElement("a");
    a.className = "linkish"; a.href = SHELL_BASE + "privacy.html"; a.textContent = "Privacy";
    a.setAttribute("data-foot-privacy", "");
    if (document.body.getAttribute("data-page") === "privacy") a.setAttribute("aria-current", "page");
    p.appendChild(a); box.appendChild(p);
  }
  window.FDE_TOPNAV = true;   // read by learner.js: the Client menu replaces its single lead link
  function loadTopnav() {
    if (document.body.hasAttribute("data-no-topnav") || !document.querySelector("header.topbar .topnav")) return;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = SHELL_BASE + "topnav.css"; document.head.appendChild(l);
    function add() { var s = document.createElement("script"); s.src = SHELL_BASE + "topnav.js"; document.body.appendChild(s); }
    // Pages that don't load open-weeks.js get it here first, so every page shows the same Client menu.
    if (window.FDE_OPEN_WEEKS) { add(); return; }
    var w = document.createElement("script"); w.src = SHELL_BASE + "open-weeks.js";
    w.onload = w.onerror = add;
    document.body.appendChild(w);
  }
  function loadClassLink() {
    if (document.body.getAttribute("data-page") === "trainer" || !document.querySelector("header.topbar .brand")) return;
    ["cohort-days.js", "class-link.js"].forEach(function (file, i) {
      if (!i && window.FDE_COHORT_DAYS) return;
      var s = document.createElement("script"); s.src = SHELL_BASE + file; s.async = false; document.body.appendChild(s);
    });
  }
  function loadAsk() {
    if (document.querySelector(".ask-fab") || document.body.hasAttribute("data-no-ask")) return;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = SHELL_BASE + "ask.css"; document.head.appendChild(l);
    var c = document.createElement("script"); c.src = SHELL_BASE + "ask-context.js";
    c.onload = c.onerror = function () { var a = document.createElement("script"); a.src = SHELL_BASE + "ask.js"; document.body.appendChild(a); };
    document.body.appendChild(c);
  }

  var FDE = window.FDE = {
    readStore: readStore, writeStore: writeStore, patchStore: patchStore,
    esc: esc, topics: topics, dayId: dayId, parseDayId: parseDayId, programDay: programDay,
    dayState: dayState, dayPct: dayPct, setDayState: setDayState, currentDay: currentDay, stateWord: stateWord, doneCount: doneCount,
    rituals: rituals, icons: ICONS, stateIcon: stateIcon, isTyping: isTyping,
    WEEKDAYS: WEEKDAYS, WEEKDAYS_LONG: WEEKDAYS_LONG,
    openPalette: openPalette, effectiveTheme: effectiveTheme, onJump: null,
    spring: spring, project: project, rubberband: rubberband,
    reducedMotion: function () { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); },
    get: function (k, fb) { var s = readStore(); return k in s ? s[k] : fb; },
    set: function (k, v) { patchStore(function (s) { s[k] = v; }); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
