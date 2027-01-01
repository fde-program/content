/* Ask: one study-assistant launcher, the same on every page of the FDE program site.
   The page's context (body[data-ask-context], else the file name) in window.ASK_CONTEXT (ask-context.js) fills the
   panel's heading, summary and suggestions. Answers come only from the study assistant: the panel sends the page's
   name, a news story's id or the week on show, and the question; for a trainer, also the cohort they picked. It never
   sends the page's text, dates or progress. Signed out, or when the assistant doesn't answer,
   Ask says so. It never makes up a reply. Any [data-ask-open] opens it: data-ask-q asks its question at once,
   data-ask-draft only writes it in the box for the learner to send. */
(function () {
  "use strict";
  // ASK_EXTRA: contexts a page adds itself (the news pages). FDE_ASK_STORY: the news story a question is about.
  var CTX = Object.assign({}, window.ASK_CONTEXT || {}, window.ASK_EXTRA || {});
  var F = window.FDE || {};
  var esc = F.esc || function (s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var BASE = (document.currentScript && document.currentScript.src || "").replace(/ask\.js(\?.*)?$/, "");

  function pageKey() {
    var b = document.body.getAttribute("data-ask-context");
    if (b) return b;
    var f = (location.pathname.split("/").pop() || "hub.html").replace(/\.html$/, "");
    return f === "lesson" ? "w01d1" : f;
  }
  var key = pageKey();
  var ctx = CTX[key] || { kind: "page", page: document.title.replace(/\s*[|·].*$/, ""), delivers: [] };
  if (ctx.kind === "hub" && F.currentDay) {
    var cd = F.currentDay();
    var own = cd && window.FDE_versionOf && window.FDE_versionOf(cd.w) && versionCtx(cd);
    if (cd && (own || CTX[cd.id])) ctx = Object.assign({}, own || CTX[cd.id], { kind: "hub", page: "Curriculum, with " + (own || CTX[cd.id]).page.replace(/^Week \d+, /, "") + " up next", dayKey: cd.id });
  }

  // the next day of a week this batch reads in another version, from the titles open-weeks.js put on the curriculum
  function versionCtx(cd) {
    var NAMES = F.WEEKDAYS_LONG, days = window.WEEKS[cd.w - 1].days.map(function (d, i) { return { d: i + 1, day: NAMES[i], t: d.t, s: d.s }; });
    return { kind: "day", w: cd.w, d: cd.d, page: "Week " + cd.w + ", " + NAMES[cd.d - 1] + ": " + days[cd.d - 1].t,
      delivers: days[cd.d - 1].s.split("; "), later: days.slice(cd.d), earlier: days.slice(0, cd.d - 1), goals: [] };
  }

  function suggestions() {
    var last = picked() === null ? "Where do I go next?" : "What\u2019s going on this week?";
    if (ctx.questions) return ctx.questions.concat([last]);
    if ((ctx.kind === "day" || ctx.kind === "hub") && ctx.delivers[0]) return [aboutFirst(ctx.delivers[0]), last];
    return ["What is this page for?", last];
  }

  // A day lists its chapter titles ("Read the bill") or its topics ("caching"). A title only reads well in quotes.
  function aboutFirst(t) {
    return /^[A-Z][a-z\u2019'-]* /.test(t) ? "What is \u201c" + t + "\u201d about?" : "Explain " + t + " with an example";
  }

  /* ---------- markup ---------- */
  var fab = document.createElement("button");
  fab.type = "button";
  fab.className = "ask-fab";
  fab.setAttribute("aria-expanded", "false");
  fab.setAttribute("aria-controls", "ask-panel");
  fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><span>Ask</span>';

  var panel = document.createElement("aside");
  panel.id = "ask-panel";
  panel.className = "ask-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "ask-title");
  panel.hidden = true;
  panel.innerHTML =
    '<header class="ask-head"><div><h2 id="ask-title">Ask</h2>' +
    '<p class="ask-on"><span class="ask-dot" aria-hidden="true"></span>On this page: ' + esc(ctx.page) + '</p></div>' +
    '<button type="button" class="icon-btn ask-close" aria-label="Close Ask"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></header>' +
    '<details class="ask-ctx"><summary>What Ask knows here</summary><div class="ask-ctx-body"></div></details>' +
    '<div class="ask-body"><div class="ask-log" role="log" aria-live="polite" aria-label="Conversation"></div>' +
    '<ul class="sugg-list ask-sugg"></ul></div>' +
    '<form class="ask-form"><label class="sr-only" for="ask-input">Your question</label>' +
    '<textarea id="ask-input" rows="1" placeholder="Ask about this page"></textarea>' +
    '<button type="submit" class="btn btn-primary ask-send">Send</button></form>' +
    '<p class="ask-foot">Ask can be wrong, so check the part it links to. It never sees the check. Each question counts toward your daily limit.</p>';

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  var body = panel.querySelector(".ask-body"), log = panel.querySelector(".ask-log"), input = panel.querySelector("#ask-input");
  var sugg = panel.querySelector(".ask-sugg"), ctxBody = panel.querySelector(".ask-ctx-body");

  /* What Ask knows: the page, and on every page the open lessons and where things are. Nothing about the learner. */
  function ctxSummary() {
    var h = ctx.delivers.length ? '<p class="ask-ctx-k">This page</p><ul>' + ctx.delivers.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>" : "";
    return h + '<p class="ask-ctx-k">On every page</p><ul><li>Any day or week that&rsquo;s open: name it in your question</li><li>What&rsquo;s on this site and where</li></ul><p class="ask-ctx-k">Not your progress, grades or due dates. Ask links to those pages.</p>';
  }
  ctxBody.innerHTML = ctxSummary();

  sugg.innerHTML = suggestions().map(function (q) { return '<li><button type="button" class="sugg">' + esc(q) + "</button></li>"; }).join("");

  /* ---------- the conversation ---------- */
  function message(role) {
    var el = document.createElement("div");
    el.className = "ask-msg ask-" + role;
    return el;
  }
  function show(el) {
    log.appendChild(el);
    body.scrollTop = body.scrollHeight;
  }
  function add(html) {
    var el = message("bot");
    el.innerHTML = html;
    show(el);
  }
  /* The learner's own words go in as text, never as markup. */
  function addMine(q) {
    var el = message("me"), p = document.createElement("p");
    p.textContent = q;
    el.appendChild(p);
    show(el);
  }
  /* ---------- answers: the study assistant, for anyone signed in ---------- */
  var RUN = String(window.FDE_RUN_URL || "").replace(/\/$/, "");
  var DAYMETA = document.querySelector('meta[name="fde-day"]');
  var busy = false, locked = "";
  var DOWN = "Ask can\u2019t answer right now. Your question is back in the box, so you can send it again in a minute.";
  // Pages anyone can read (news, comparisons) don't load the sign-in script, so there the saved sign-in is read as it is.
  // The service checks it on every question either way.
  function who() {
    try { return window.FDE_getIdentity ? window.FDE_getIdentity() : JSON.parse(localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; }
  }
  // What the assistant is told about the screen: the page's name, a news story's id, and the curriculum page's week on show.
  function where() {
    var day = DAYMETA ? DAYMETA.getAttribute("content") : "";
    var file = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "");
    // A group's own lesson file ("w01d1v2") keeps the day's id, so the file name says which text is on screen.
    var page = /^w\d{2}d[1-5]v\d$/.test(file) ? file : /^w\d{2}d[1-5]$/.test(day) ? day : file;
    return { page: page, week: page === "index" ? +document.body.getAttribute("data-ask-week") || 0 : 0, story: page === "news-story" ? String(window.FDE_ASK_STORY || (location.hash || "").slice(1)) : "" };
  }
  // The cohort a trainer last picked on the curriculum page or their desk ("" for none yet), or null for anyone else.
  function picked() {
    var i = who();
    if (!i || i.role !== "trainer") return null;
    try { return sessionStorage.getItem("fde-desk:cohort") || ""; } catch (e) { return ""; }
  }
  // A conversation belongs to one sign-in, so the next person on this browser starts their own. The mark is a short
  // number made from the code, never the code.
  function sidKey(at, i) {
    var n = 0, c = String(i.code);
    for (var k = 0; k < c.length; k++) n = (n * 31 + c.charCodeAt(k)) >>> 0;
    return "fde-ask-sid-" + n.toString(36) + "-" + at.page + (at.story ? "-" + at.story : at.week ? "-" + at.week : "") + (picked() ? "-" + picked() : "");
  }
  function saved(key, value) {
    try {
      if (value === undefined) return sessionStorage.getItem(key) || "";
      if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key);
    } catch (e) { /* private window: each question starts fresh */ }
    return "";
  }
  function post(path, body) {
    return fetch(RUN + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }); });
  }
  /* The assistant's words, as markup: everything is escaped first, then paragraphs, lists, bold and code. */
  function inline(t) { return esc(t).replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>"); }
  function textHtml(t) {
    return String(t || "").trim().split(/```[\w-]*\n?/).map(function (part, i) {
      if (i % 2) return '<pre class="ask-file">' + esc(part.trim()) + "</pre>";
      return part.trim().split(/\n{2,}/).filter(Boolean).map(function (p) {
        var lines = p.split("\n"), out = "", list = [];
        function flush() { if (list.length) out += "<ul>" + list.map(function (x) { return "<li>" + inline(x) + "</li>"; }).join("") + "</ul>"; list = []; }
        var text = [];
        function para() { if (text.length) out += "<p>" + text.map(inline).join("<br>") + "</p>"; text = []; }
        lines.forEach(function (l) {
          var m = /^\s*(?:[-*]|\d+[.)])\s+(.*)$/.exec(l);
          if (m) { para(); list.push(m[1]); } else { flush(); text.push(l.replace(/^#+\s*/, "")); }
        });
        para(); flush();
        return out;
      }).join("");
    }).join("");
  }
  // A link the assistant sent, only when it opens a page of this site.
  function siteLink(s) {
    var m = /^https:\/\/[^/]+\/content\/((?:next|weeks)\/[\w./-]+(?:#[\w%.-]+)?)$/.exec(String(s && s.url || ""));
    var name = s && (s.section || s.lesson || s.title);
    return m && name ? '<a href="' + esc(BASE + "../" + m[1]) + '">' + esc(name) + "</a>" : "";
  }
  function answerHtml(d) {
    if (d.answer === undefined) return textHtml(d.reply);
    // Links from the site list are places to go, not where a claim came from.
    var places = (d.sources || []).length && d.sources.every(function (s) { return s && s.day === "site"; });
    var links = (d.sources || []).map(siteLink).filter(function (x, i, all) { return x && all.indexOf(x) === i; }).slice(0, 3).join(", ");
    var h = textHtml(d.answer);
    if (links && d.covered) h += '<p class="ask-sys">' + (places ? "Go to: " : "From: ") + links + "</p>";
    if (d.beyond) h += '<p class="ask-sys">General knowledge, not from the course:</p>' + textHtml(d.beyond);
    if (links && !d.covered) h += '<p class="ask-sys">Closest in the course: ' + links + "</p>";
    if (d.nudge) h += "<p>" + esc(d.nudge.text) + " " + siteLink(d.nudge) + "</p>";
    return h;
  }
  function sysLine(t) { add('<p class="ask-sys">' + esc(t) + "</p>"); }
  function budget(d) {
    if (window.FDE_usageNotice && d) { var n = window.FDE_usageNotice(d.budgetLeft, d.budgetTotal); if (n) sysLine(n.text); }
  }
  function lock(text) { locked = text; sysLine(text); }
  var FULL = "This conversation has reached its length. Reload the page to start a fresh one.";
  // Says why there is no answer, and puts the question back in the box.
  function giveBack(q, why) { sysLine(why); if (!input.value) input.value = q; }
  function askLive(i, q, retried) {
    var at = where(), key = sidKey(at, i), sid = saved(key);
    busy = true;
    var wait = document.createElement("div"); wait.className = "ask-msg ask-bot ask-wait"; wait.innerHTML = "<p>Thinking\u2026</p>";
    log.appendChild(wait); body.scrollTop = body.scrollHeight;
    function end() { busy = false; if (wait.parentNode) wait.parentNode.removeChild(wait); }
    // The first question starts the conversation itself, so it is one trip.
    post("/reading/message", sid ? { sessionId: sid, text: q } : Object.assign({ passcode: i.code, page: at.page, story: at.story, text: q }, at.week ? { week: at.week } : {}, picked() ? { cohort: picked() } : {})).then(function (d) {
      var err = d && d.error;
      if (sid && err === "session_not_found" && !retried) { saved(key, ""); askAgain(); return; }
      end();
      if (d && d.ok) {
        saved(key, d.sessionId || sid);
        add(answerHtml(d)); budget(d);
        if (d.capped) { saved(key, ""); lock(FULL); }
        return;
      }
      if (err === "cap_reached") { saved(key, ""); lock(FULL); return; }
      if (err === "day_cap_reached") { lock("You have used today\u2019s questions. The reading and the checks are all still here."); return; }
      if (err === "bad_passcode") { giveBack(q, "Your sign-in has ended. Sign in again to ask."); return; }
      giveBack(q, DOWN);
    }).catch(function () { end(); giveBack(q, DOWN); });
    function askAgain() { end(); askLive(i, q, true); }
  }
  function ask(q) {
    q = String(q || "").trim();
    if (!q || busy) return;
    addMine(q);
    sugg.hidden = true;
    if (locked) { sysLine(locked); return; }
    var i = who();
    if (!i || !i.code) { giveBack(q, "Sign in to ask. Ask answers from this page and the rest of the course."); return; }
    if (!RUN) { giveBack(q, DOWN); return; }
    askLive(i, q);
  }
  add("<p>Ask about <strong>" + (ctx.kind === "hub" ? "the week you\u2019re looking at" : esc(ctx.page)) + "</strong>, another day of the course, or where to find something.</p>");

  /* ---------- where it sits, and keeping what is under it reachable ---------- */
  // It stays an overlay (the page never reflows). From 1024px a page can name the element it should cover
  // ([data-ask-anchor], the lesson's workbench) so the panel lines up with that and leaves the reading column
  // clear. Below 1024px it is a bottom sheet: a spacer as tall as the sheet lets the page's last lines scroll
  // above it, and --ask-cover gives pages the height for their own scroll-padding.
  var wide = window.matchMedia ? window.matchMedia("(min-width: 1024px)") : { matches: true };
  var root = document.documentElement;
  var spacer = null;
  function place() {
    var anchor = document.querySelector("[data-ask-anchor]");
    var r = anchor && wide.matches ? anchor.getBoundingClientRect() : null;
    if (r && r.width > 0) {
      var vw = root.clientWidth;
      panel.style.setProperty("--ask-right", Math.max(12, Math.round(vw - r.right)) + "px");
      // Cover a side panel whole (no sliver of it left peeking out); over a wide one, keep a chat width.
      panel.style.setProperty("--ask-w", Math.round(Math.max(320, r.width <= 600 ? r.width : 480)) + "px");
    } else {
      panel.style.removeProperty("--ask-right");
      panel.style.removeProperty("--ask-w");
    }
    var cover = !wide.matches && !panel.hidden ? panel.offsetHeight : 0;
    if (cover) {
      root.style.setProperty("--ask-cover", cover + "px");
      root.style.scrollPaddingBottom = cover + 16 + "px";
      // Only on pages that scroll as a whole; an app-style page that scrolls inside its own panes is left alone.
      if (!spacer && root.scrollHeight > window.innerHeight + 1) {
        spacer = document.createElement("div");
        spacer.className = "ask-spacer";
        spacer.setAttribute("aria-hidden", "true");
        document.body.insertBefore(spacer, fab);
      }
    } else {
      root.style.removeProperty("--ask-cover");
      root.style.scrollPaddingBottom = "";
      if (spacer) { spacer.remove(); spacer = null; }
    }
  }
  function syncTriggers(on) {
    fab.setAttribute("aria-expanded", String(on));
    document.querySelectorAll('[data-ask-open][aria-controls="ask-panel"]').forEach(function (b) { b.setAttribute("aria-expanded", String(on)); });
  }

  // hub.js sets body[data-ask-week] to the week on show.
  function suggestWeek() {
    var wk = +document.body.getAttribute("data-ask-week"), own = sugg.querySelector("[data-week-q]");
    if (!wk) return;
    if (!own) { own = document.createElement("li"); own.setAttribute("data-week-q", ""); sugg.insertBefore(own, sugg.firstChild); }
    own.innerHTML = '<button type="button" class="sugg">What does Week ' + wk + " cover?</button>";
  }

  /* ---------- open and close ---------- */
  var lastFocus = null;
  function open(prefill) {
    if (!panel.hidden) { if (prefill) ask(prefill); input.focus(); return; }
    lastFocus = document.activeElement;
    suggestWeek();
    panel.hidden = false;
    place();
    syncTriggers(true);
    root.classList.add("ask-open");
    requestAnimationFrame(function () { panel.classList.add("is-in"); });
    if (prefill) ask(prefill);
    input.focus({ preventScroll: true });
  }
  // keepFocus: focus has already moved somewhere on the page (Tab, a click), so leave it there.
  function close(keepFocus) {
    if (panel.hidden) return;
    panel.classList.remove("is-in");
    syncTriggers(false);
    root.classList.remove("ask-open");
    var done = function () { if (!root.classList.contains("ask-open")) { panel.hidden = true; place(); } };
    if (F.reducedMotion && F.reducedMotion()) done(); else setTimeout(done, 220);
    if (keepFocus === true) return;
    var back = lastFocus && lastFocus.focus && document.contains(lastFocus) && lastFocus !== document.body ? lastFocus : null;
    if (!back && getComputedStyle(fab).display !== "none") back = fab;
    if (back) back.focus();
  }
  fab.addEventListener("click", function () { panel.hidden ? open() : close(); });
  panel.querySelector(".ask-close").addEventListener("click", function () { close(); });
  // Esc closes it from anywhere on the page, not only from inside it: Ask is the top layer, so it goes first.
  window.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || panel.hidden || e.defaultPrevented) return;
    if (document.querySelector("dialog[open]")) return;            // a modal dialog above the page owns Esc
    e.preventDefault(); e.stopPropagation();
    close(!panel.contains(document.activeElement));
  }, true);
  // Focus that lands on something the panel covers closes the panel, so the focused control is never hidden.
  document.addEventListener("focusin", function (e) {
    if (panel.hidden || !panel.classList.contains("is-in")) return;
    var t = e.target;
    if (!t || t === document.body || panel.contains(t) || t === fab || !t.getBoundingClientRect) return;
    var r = t.getBoundingClientRect(), p = panel.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx >= p.left && cx <= p.right && cy >= p.top && cy <= p.bottom) close(true);
  });
  window.addEventListener("resize", function () { if (!panel.hidden) place(); });
  syncTriggers(false);
  sugg.addEventListener("click", function (e) { var b = e.target.closest(".sugg"); if (b) ask(b.textContent); });
  // On a phone the panel covers most of the page, so a link to somewhere on this same page closes it.
  log.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a");
    if (a && !wide.matches && a.pathname === location.pathname) close(true);
  });
  // The box is cleared first, so a question that couldn't be answered can be put back in it.
  function send() { var q = input.value; input.value = ""; ask(q); }
  panel.querySelector(".ask-form").addEventListener("submit", function (e) { e.preventDefault(); send(); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-ask-open]");
    if (!t) return;
    e.preventDefault();
    var wk = +t.getAttribute("data-ask-week");
    open(t.getAttribute("data-ask-q") || (wk ? "What does Week " + wk + " cover?" : ""));
    if (t.hasAttribute("data-ask-draft")) input.value = t.getAttribute("data-ask-draft");
  });

  window.FDE_ASK = { open: open, close: close, context: ctx };
})();
