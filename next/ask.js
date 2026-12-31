/* Ask: one study-assistant launcher, the same on every page of the FDE program site.
   It reads the page's context (body[data-ask-context], else the file name) from window.ASK_CONTEXT
   (ask-context.js). Each context says what the page delivers, what Ask can
   help with, and, on a lesson day, what is coming later in the week, so Ask can point ahead.
   Signed in on a lesson day, answers come from the study assistant the current lessons use (see "live answers").
   Elsewhere, replies are drafted from the page's context. Any [data-ask-open] opens it: data-ask-q asks its question
   at once, data-ask-draft only writes it in the box for the learner to send. */
(function () {
  "use strict";
  // ASK_EXTRA: contexts a page adds itself (the news page); FDE_ASK_HOOK: a page-level answerer tried first (briefs)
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
    if (ctx.questions) return ctx.questions.concat(["What's coming later this week?"]);
    if (ctx.kind === "day" || ctx.kind === "hub") {
      var q = ["Explain " + (ctx.delivers[0] || "today's topic") + " with an example"];
      if (ctx.later && ctx.later.length) q.push("What's coming later this week?");
      return q;
    }
    return ["What is this page for?", "How does this connect to this week's lesson?"];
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
    '<div class="ask-log" role="log" aria-live="polite" aria-label="Conversation"></div>' +
    '<ul class="sugg-list ask-sugg"></ul>' +
    '<form class="ask-form"><label class="sr-only" for="ask-input">Your question</label>' +
    '<textarea id="ask-input" rows="1" placeholder="Ask about this page"></textarea>' +
    '<button type="submit" class="btn btn-primary ask-send">Send</button></form>' +
    '<p class="ask-foot">Draft: no network calls. Live, the study assistant answers from this page&rsquo;s context, never sees the check, and shares your 100-a-day budget.</p>';

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  var log = panel.querySelector(".ask-log"), input = panel.querySelector("#ask-input");
  var sugg = panel.querySelector(".ask-sugg"), ctxBody = panel.querySelector(".ask-ctx-body");

  /* What Ask knows: the sample context file for Day 1, a summary for every other page. */
  function ctxSummary() {
    var h = '<p class="ask-ctx-k">Delivers</p><ul>' + ctx.delivers.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>";
    if (ctx.later && ctx.later.length) h += '<p class="ask-ctx-k">Later this week, titles only</p><ul>' + ctx.later.map(function (x) { return "<li>" + esc(x.day + ": " + x.t) + "</li>"; }).join("") + "</ul>";
    if (ctx.when) h += '<p class="ask-ctx-k">When</p><p>' + esc(ctx.when) + "</p>";
    return h;
  }
  ctxBody.innerHTML = ctxSummary();
  if (key === "w01d1" || (ctx.dayKey === "w01d1" && !own)) {   // the sample is today's Day 1, not another version's
    fetch(BASE + "context/w01d1.md").then(function (r) { return r.ok ? r.text() : Promise.reject(); }).then(function (t) {
      ctxBody.innerHTML = '<p class="ask-ctx-k">Sample context file: context/w01d1.md</p><pre class="ask-file">' + esc(t) + "</pre>";
    }).catch(function () { /* keep the summary */ });
  }

  sugg.innerHTML = suggestions().map(function (q) { return '<li><button type="button" class="sugg">' + esc(q) + "</button></li>"; }).join("");

  /* ---------- canned replies ---------- */
  function words(s) { return String(s).toLowerCase().match(/[a-z]{4,}/g) || []; }
  function laterMatch(q) {
    var qs = words(q);
    var best = null, score = 0;
    (ctx.later || []).forEach(function (x) {
      var n = words(x.t + " " + x.s).filter(function (w) { return qs.indexOf(w) !== -1; }).length;
      if (n > score) { score = n; best = x; }
    });
    return best;
  }
  // A later day links to its own page in next/ when that page exists; otherwise it is named, not linked.
  function dayLink(x) {
    var file = "w" + ("0" + ctx.w).slice(-2) + "d" + x.d + ".html";
    var has = ctx.w && (window.PAGES || []).some(function (p) { return p.file === file; });
    return has ? '<a href="' + file + '">Open Day ' + x.d + "</a>" : "Day " + x.d;
  }
  function reply(q) {
    if (typeof window.FDE_ASK_HOOK === "function") { var hk = window.FDE_ASK_HOOK(q, ctx); if (hk) return hk; }
    var lq = q.toLowerCase();
    var curD = ctx.d || 1;
    if (/later|coming|ahead|rest of the week/.test(lq) && ctx.later && ctx.later.length) {
      return "<p>Still to come this week:</p><ul>" + ctx.later.map(function (x) {
        return "<li><strong>" + esc(x.day) + ":</strong> " + esc(x.t) + "</li>";
      }).join("") + "</ul><p>Want to get ahead? " + dayLink(ctx.later[0]) + " is next. I can only see titles until each day opens.</p>";
    }
    var wq = /week (\d+) cover/.exec(lq), W = window.WEEKS || [];
    if (wq && W[+wq[1] - 1]) {
      var wkk = W[+wq[1] - 1];
      return "<p><strong>Week " + wkk.w + ":</strong> " + esc(wkk.title) + "</p><ul>" + wkk.days.map(function (x, i) {
        return "<li><strong>" + esc((F.WEEKDAYS || [])[i] || "Day " + (i + 1)) + ":</strong> " + esc(x.t) + "</li>";
      }).join("") + "</ul><p>Ask about any day and I&rsquo;ll say when it opens and what to read first.</p>";
    }
    var m = laterMatch(q);
    if (m) {
      var n = m.d - curD;
      return "<p>That&rsquo;s taught on " + esc(m.day) + " (" + esc(m.t) + "), " + n + (n === 1 ? " day" : " days") + " from now. " +
        "If you want to get ahead, you can start reading it now: " + dayLink(m) + ".</p><p>For today, the closest topic is " + esc(ctx.delivers[0] || "this page") + ".</p>";
    }
    if (/check|quiz|answer/.test(lq) && ctx.kind === "day") {
      return "<p>I can&rsquo;t answer the check for you, but I can walk through the idea behind any question. Which part feels shaky?</p>";
    }
    return "<p>Live, I&rsquo;d answer from this page&rsquo;s own text" + (ctx.delivers.length ? ", starting with <em>" + esc(ctx.delivers[0]) + "</em>" : "") +
      ", and pull an earlier reading back in if the question needs one.</p><p class=\"ask-mock\">Draft reply: no network calls.</p>";
  }
  function message(role) {
    var el = document.createElement("div");
    el.className = "ask-msg ask-" + role;
    return el;
  }
  function show(el) {
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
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
  /* ---------- live answers: the study assistant, for a signed-in learner on a lesson day ----------
     Same service and budget as the current lessons' reading coach (/reading/start, /reading/message).
     Signed out, off a lesson, or when the service does not answer, Ask keeps its drafted replies. */
  var RUN = String(window.FDE_RUN_URL || "").replace(/\/$/, "");
  var DAYMETA = document.querySelector('meta[name="fde-day"]');
  var LIVE_DAY = DAYMETA ? DAYMETA.getAttribute("content") : "";
  var busy = false, locked = "";
  function who() { try { return window.FDE_getIdentity ? window.FDE_getIdentity() : null; } catch (e) { return null; } }
  function live() { var i = who(); return RUN && LIVE_DAY && /^w\d{2}d[1-5]$/.test(LIVE_DAY) && i && i.code ? i : null; }
  // The service knows Week 1 Days 2-4 by their reading parts (a, b), not by the day. A "b" session also
  // lets the assistant load that day's "a" part, so a day page starts there and the whole day is covered.
  var READING_ID = { w01d2: "w01d2b", w01d3: "w01d3b", w01d4: "w01d4b" };
  // A page in another version (open-weeks.js) is its own reading, "w01d1v2", so answers come from the text on the page.
  // While the service doesn't know that reading, Ask keeps its drafted replies: never answers from the other version's text.
  var READING = /^w\d{2}d[1-5]v\d$/.test(key) ? key : READING_ID[LIVE_DAY] || LIVE_DAY;
  function sidKey() { return "fde-ask-sid-" + (/v\d$/.test(READING) ? READING : LIVE_DAY); }
  function post(path, body) {
    return fetch(RUN + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }); });
  }
  function textHtml(t) {
    return String(t || "").trim().split(/\n{2,}/).map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join("");
  }
  function sysLine(t) { add('<p class="ask-sys">' + esc(t) + "</p>"); }
  function budget(d) {
    if (window.FDE_usageNotice && d) { var n = window.FDE_usageNotice(d.budgetLeft, d.budgetTotal); if (n) sysLine(n.text); }
  }
  function session(i) {
    var sid = ""; try { sid = sessionStorage.getItem(sidKey()) || ""; } catch (e) {}
    if (sid) return Promise.resolve(sid);
    return post("/reading/start", { passcode: i.code, reading: READING }).then(function (d) {
      if (!d || !d.ok || !d.sessionId) throw new Error((d && d.error) || "start");
      try { sessionStorage.setItem(sidKey(), d.sessionId); } catch (e) {}
      budget(d);
      return d.sessionId;
    });
  }
  function askLive(i, q, retried) {
    busy = true;
    var wait = document.createElement("div"); wait.className = "ask-msg ask-bot ask-wait"; wait.innerHTML = "<p>Thinking\u2026</p>";
    log.appendChild(wait); log.scrollTop = log.scrollHeight;
    function end() { busy = false; if (wait.parentNode) wait.parentNode.removeChild(wait); }
    session(i).then(function (sid) { return post("/reading/message", { sessionId: sid, text: q }); }).then(function (d) {
      if (d && d.ok) { end(); add(textHtml(d.reply)); budget(d); if (d.capped) { locked = "This conversation has reached its length. Reload the page to start a fresh one."; sysLine(locked); } return; }
      var err = d && d.error;
      if (err === "session_not_found" && !retried) { try { sessionStorage.removeItem(sidKey()); } catch (e) {} end(); askLive(i, q, true); return; }
      end();
      if (err === "cap_reached") { locked = "This conversation has reached its length. Reload the page to start a fresh one."; sysLine(locked); return; }
      if (err === "day_cap_reached") { locked = "You have used today\u2019s assistant budget. The reading and the checks are all still here."; sysLine(locked); return; }
      add(reply(q)); sysLine("The study assistant did not answer, so this is a drafted reply.");
    }).catch(function () { end(); add(reply(q)); sysLine("The study assistant could not be reached, so this is a drafted reply."); });
  }
  function ask(q) {
    q = String(q || "").trim();
    if (!q || busy) return;
    addMine(q);
    sugg.hidden = true;
    if (locked) { sysLine(locked); return; }
    var i = live();
    if (i) { askLive(i, q); return; }
    setTimeout(function () { add(reply(q)); }, F.reducedMotion && F.reducedMotion() ? 0 : 280);
  }
  add("<p>I&rsquo;m set up for <strong>" + esc(ctx.page) + "</strong>." +
    (ctx.later && ctx.later.length ? " I also know what&rsquo;s coming later this week, so I can point you ahead." : "") + "</p>");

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
  panel.querySelector(".ask-form").addEventListener("submit", function (e) { e.preventDefault(); ask(input.value); input.value = ""; });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input.value); input.value = ""; }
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
