/* Practice pages template: interview, coding and survey pages.
   Data comes inline in each page as window.PR (copied from the current site's pages for the approved drafts);
   Coding prep writes its modules into the page itself, so its outside links are plain new-tab anchors.
   No network calls. Storage is per-viewer convenience only, under "fde-d:pr-", and every access is wrapped. */
(function () {
  "use strict";

  var F = window.FDE || {};
  var PR = window.PR || {};

  /* A QC auditor's login (role "qc") reads lessons and client briefs only (owner, Dec 18: "Lessons and briefs
     only"), so the practice interview shows a short note in place of the app; the server refuses it too. */
  (function qcGate() {
    var qc = false;
    try { var i = JSON.parse(localStorage.getItem("fde_identity") || "null"); qc = !!(i && i.role === "qc"); } catch (e) { qc = false; }
    var iv = document.getElementById("iv");
    if (!qc || !iv) return;
    iv.hidden = true;
    var flow = document.getElementById("iv-flow"); if (flow) flow.hidden = true;
    var note = document.createElement("p");
    note.className = "pr-note";
    note.id = "qc-note";
    note.textContent = "The practice interview is for learners. Your QC login can read the lessons and the client briefs.";
    iv.parentNode.insertBefore(note, iv);
    window.FDE_QC_BLOCKED = true;
  })();
  if (window.FDE_QC_BLOCKED) return;
  var esc0 = F.esc || function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  /* typographic apostrophes on display text, then escape */
  function esc(s) { return esc0(String(s).replace(/([A-Za-z])'([A-Za-z])/g, "$1\u2019$2")); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function ls(k, fb) { try { var v = localStorage.getItem("fde-d:pr-" + k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } }
  function save(k, v) { try { localStorage.setItem("fde-d:pr-" + k, JSON.stringify(v)); } catch (e) { /* storage blocked: keep going */ } }
  function reduced() { return F.reducedMotion ? F.reducedMotion() : false; }
  function typing(e) { return F.isTyping ? F.isTyping(e) : /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || ""); }
  function enter(el, dir) {
    el.removeAttribute("data-enter");
    void el.offsetWidth; // restart the keyframe
    el.setAttribute("data-enter", dir || "fwd");
    el.addEventListener("animationend", function done() { el.removeAttribute("data-enter"); el.removeEventListener("animationend", done); });
  }
  function announcer(id) {
    var node = document.getElementById(id);
    if (!node) { node = document.createElement("p"); node.className = "sr-only"; node.id = id; node.setAttribute("aria-live", "polite"); document.body.appendChild(node); }
    return function (t) { node.textContent = ""; setTimeout(function () { node.textContent = t; }, 40); };
  }
  function clockText(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function scrollToTop(el) {
    var top = el.getBoundingClientRect().top;
    if (top < 60 || top > window.innerHeight * 0.6) el.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
  }

  /* ---------- stepper: one pre-rendered section at a time, with pips, Previous/Next and arrow keys ---------- */
  function Stepper(root, key, onChange) {
    var secs = $$(".pr-step", root), pips = $$(".pr-pip", root);
    var bar = $(".pr-stepbar", root), prev = $("[data-prev]", bar), next = $("[data-next]", bar), count = $(".pr-count", bar);
    bar.hidden = false;
    var cur = Math.max(0, Math.min(secs.length - 1, ls(key, 0) | 0));
    secs.forEach(function (s, i) { if ("#" + s.id === location.hash) cur = i; });
    function go(i, user) {
      i = Math.max(0, Math.min(secs.length - 1, i));
      var dir = i < cur ? "back" : "fwd";
      secs.forEach(function (s, j) { s.toggleAttribute("data-current", j === i); });
      pips.forEach(function (p, j) { if (j === i) p.setAttribute("aria-current", "step"); else p.removeAttribute("aria-current"); });
      prev.hidden = i === 0;
      next.hidden = i === secs.length - 1;
      next.textContent = i + 1 < secs.length ? "Next: " + (pips[i + 1].querySelector(".pr-pip-t").textContent) : "Next";
      count.textContent = "Step " + (i + 1) + " of " + secs.length;
      if (user && i !== cur) {
        enter(secs[i], dir);
        scrollToTop(root);
        $(".pr-step-h", secs[i]).focus({ preventScroll: true });
        try { history.replaceState(null, "", "#" + secs[i].id); } catch (e) { /* file: or sandboxed */ }
      }
      if (user) pips[i].scrollIntoView({ block: "nearest", inline: "nearest" });
      cur = i;
      save(key, i);
      if (onChange) onChange(i, user);
    }
    prev.addEventListener("click", function () { go(cur - 1, true); });
    next.addEventListener("click", function () { go(cur + 1, true); });
    pips.forEach(function (p, i) { p.addEventListener("click", function () { go(i, true); }); });
    document.addEventListener("keydown", function (e) {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      if (e.target.closest && e.target.closest("input, select, textarea, details, [role=tablist], [contenteditable]")) return;
      if (e.key === "ArrowRight") { go(cur + 1, true); e.preventDefault(); }
      if (e.key === "ArrowLeft") { go(cur - 1, true); e.preventDefault(); }
    });
    go(cur, false);
    return { go: go, cur: function () { return cur; }, mark: function (i, on) { if (pips[i]) pips[i].toggleAttribute("data-done", !!on); } };
  }

  /* tablist keyboard: arrows, Home, End */
  function tabKeys(list, sel, activate) {
    list.addEventListener("keydown", function (e) {
      var tabs = $$(sel, list), i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      var n = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (n === undefined) return;
      e.preventDefault();
      n = (n + tabs.length) % tabs.length;
      tabs[n].focus();
      activate(tabs[n]);
    });
  }

  /* =================================================================== interview */
  function interview() {
    var root = $("#iv");
    if (!root) return;
    var C = PR.copy || {}, say = announcer("iv-live"), W = window.WEEKS || [];
    var flowEl = $("#iv-flow");
    var FLOWS = {
      interview: { steps: ["Customize", "Questions", "Scoring", "Results"], at: { lobby: 0, question: 1, scoring: 2, results: 3 } },
      design: { steps: ["Track", "Scope and design", "Explain", "Adapt", "Results"], at: { track: 0, scen: 0, design: 1, explain: 2, reviewing: 3, adapt: 3, dscoring: 3, dresults: 4 } },
      collab: { steps: ["Pick material", "Chat", "Feedback"], at: { collab: 0, cchat: 1, cresults: 2 } }
    };
    var iv = { weeks: [], cum: false, count: 15, left: null, practice: false, qi: 0, qs: [], recs: [], id: null, queue: null, graded: null, done: null, t0: 0, runWeeks: [], runCum: false, fold: false, rep: null };
    var sd = { track: null, pick: null, clar: [] };
    var cb = { week: 1, days: [], id: null, who: "", left: 0, canFinish: false, closed: false, busy: false, log: [], res: null };
    var timers = [];
    function clearTimers() { timers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); timers = []; }
    function screen(name) { return $('[data-screen="' + name + '"]', root); }
    var curRec = null;
    function show(name) {
      if (sdFlush) { try { sdFlush(); } catch (e) { /* best effort */ } }
      sdFlush = null; clearInterval(sdTick); sdTick = 0; sdGuard(false); sessRun(false);
      clearTimers();
      unmountEx();
      if (curRec) { try { curRec.stop(); } catch (e) { /* already stopped */ } curRec = null; }
      hush();
      var el = screen(name);
      if (RENDER[name]) RENDER[name](el);
      document.body.setAttribute("data-iv", name); // interview.css gives the running interview the whole window
      if (sd && sd.id && !sd.res && (name === "design" || name === "explain" || name === "adapt")) sessRun(true);
      // a drawn screen is drawn again each time it opens, so empty the one being left: no second #iv-ans behind it
      $$(".iv-screen", root).forEach(function (s) { if (s !== el && !s.hidden && RENDER[s.getAttribute("data-screen")]) s.innerHTML = ""; s.hidden = s !== el; });
      if (!reduced()) enter(el, "fwd");
      var flow = null;
      Object.keys(FLOWS).forEach(function (k) { if (name in FLOWS[k].at) flow = FLOWS[k]; });
      flowEl.hidden = !flow;
      if (flow) {
        var at = flow.at[name];
        flowEl.innerHTML = flow.steps.map(function (s, i) { return "<li" + (i === at ? ' aria-current="step"' : i < at ? " data-done" : "") + ">" + s + (i < at ? '<span class="vh">, done</span>' : "") + "</li>"; }).join("");
      }
      scrollToTop(flow ? flowEl : root);
      var h = $("h2", el); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
      if (name === "arena" || name === "scen") sdPeek();
    }
    root.addEventListener("click", function (e) {
      var c = e.target.closest("[data-sd-continue]"); if (c) { sdContinue(c); return; }
      var b = e.target.closest("[data-mode],[data-track],[data-show]"); if (!b) return;
      if (b.hasAttribute("data-mode")) { var m = b.getAttribute("data-mode"); show(m === "interview" ? "lobby" : m === "design" ? "track" : "collab"); }
      else if (b.hasAttribute("data-track")) { sd = { track: b.getAttribute("data-track"), pick: null, clar: [] }; show("scen"); }
      else show(b.getAttribute("data-show"));
    });
    /* the drawing canvas: React, ReactDOM and Excalidraw are served from this site (assets/vendor/, each with a SOURCE.md)
       and load only when a design session opens */
    var exLoad = null;
    function loadEx() {
      if (window.ExcalidrawLib && window.React && window.ReactDOM) return Promise.resolve();
      if (exLoad) return exLoad;
      var base = new URL("../assets/vendor/", document.baseURI).href;
      window.EXCALIDRAW_ASSET_PATH = base + "excalidraw/0.17.6/";
      function one(src) {
        return new Promise(function (res, rej) {
          var s = document.createElement("script"); s.src = base + src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
        });
      }
      exLoad = one("react/18.2.0/react.production.min.js").then(function () { return one("react-dom/18.2.0/react-dom.production.min.js"); })
        .then(function () { return one("excalidraw/0.17.6/excalidraw.production.min.js"); })
        .then(function () { if (!(window.ExcalidrawLib && window.ExcalidrawLib.Excalidraw)) throw new Error("canvas"); }, function (e) { exLoad = null; throw e; });
      return exLoad;
    }
    function dark() { var t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); }
    function mountEx(host) {
      try {
        host.innerHTML = "";
        var R = window.React, Lib = window.ExcalidrawLib, root = window.ReactDOM.createRoot(host);
        root.render(R.createElement(Lib.Excalidraw, {
          theme: dark() ? "dark" : "light",
          initialData: sd.sceneData || null,
          excalidrawAPI: function (api) { sd.api = api; },
          UIOptions: { canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false }, tools: { image: false } }
        }));
        sd.ex = root;
      } catch (e) { host.innerHTML = '<p class="pr-hint">The drawing canvas didn\'t load. You can still scope with the client and describe your design out loud in the next step.</p>'; }
    }
    function unmountEx() {
      if (sd.api) { try { sd.sceneData = { elements: sd.api.getSceneElements() }; } catch (e) { /* keep the last copy */ } }
      if (sd.ex) { try { sd.ex.unmount(); } catch (e) { /* already gone */ } }
      sd.ex = null; sd.api = null;
    }
    function sceneJson() {
      if (!sd.api) return sd.scene || null;
      try { return JSON.stringify({ type: "excalidraw", version: 2, elements: sd.api.getSceneElements() || [], appState: { viewBackgroundColor: "#ffffff" }, files: {} }); } catch (e) { return null; }
    }
    function pngOf() {
      var Lib = window.ExcalidrawLib;
      if (!sd.api || !Lib || !Lib.exportToBlob) return Promise.resolve(null);
      try {
        var els = sd.api.getSceneElements() || []; if (!els.length) return Promise.resolve(null);
        return Lib.exportToBlob({
          elements: els, files: sd.api.getFiles ? sd.api.getFiles() : {}, mimeType: "image/png", quality: 0.8,
          appState: { exportBackground: true, viewBackgroundColor: "#ffffff", exportWithDarkMode: false },
          getDimensions: function (w, h) { var k = Math.min(1, 1400 / Math.max(w, h)); return { width: Math.round(w * k), height: Math.round(h * k), scale: k }; }
        }).then(function (blob) {
          return new Promise(function (res) { var r = new FileReader(); r.onloadend = function () { res(r.result); }; r.onerror = function () { res(null); }; r.readAsDataURL(blob); });
        }, function () { return null; });
      } catch (e) { return Promise.resolve(null); }
    }
    /* Save and resume. The page keeps its place on this device at once (drafts as they're typed) and in the
       program every 15 seconds and at each step, so backing out, closing the tab or a crash pauses the attempt
       instead of losing it. The design clock counts only while the page is open. A resumed attempt is the
       same attempt: nothing here starts or counts one. */
    var SDKEY = "sd-open", sdFlush = null, sdTick = 0, sdOpen = null, PHASE_T = { design: "scope and design", explain: "explain your design", adapt: "the follow-ups" };
    /* The whole attempt aims at 45 minutes, an hour at most (Charles, Dec 18). The clock runs while the
       page is open on a step and stops on the waits and while away; only design time over 20 costs points. */
    var SESS_T = 45 * 60000, SESS_MAX = 60 * 60000, sdSess = { acc: 0, on: 0 };
    function sessMs() { return sdSess.acc + (sdSess.on ? Date.now() - sdSess.on : 0); }
    function sessRun(on) { if (on && !sdSess.on) sdSess.on = Date.now(); else if (!on && sdSess.on) { sdSess.acc += Date.now() - sdSess.on; sdSess.on = 0; } }
    function sessText() {
      var ms = sessMs();
      return ms < SESS_T ? "Whole attempt: " + clockText(ms) + " of 45:00"
        : ms < SESS_MAX ? "Whole attempt: " + clockText(ms) + ". Past the 45-minute target, so start wrapping up. It doesn\u2019t cost points."
        : "Whole attempt: " + clockText(ms) + ". Past an hour. Finish this step and submit.";
    }
    function sessTick(el) {
      var n = $("#sd-sess", el); if (!n) return;
      function paint() { var ms = sessMs(); n.textContent = sessText(); n.setAttribute("data-over", ms >= SESS_MAX ? "2" : ms >= SESS_T ? "1" : "0"); }
      paint(); timers.push(setInterval(paint, 1000));
    }
    function sdActive() { return sd.start ? Math.max(0, (sd.end || Date.now()) - sd.start) : 0; }
    function sdKeep(extra) {
      if (!sd.id) return;
      var rec = ls(SDKEY, null);
      if (!rec || rec.id !== sd.id) rec = { id: sd.id };
      Object.keys(extra || {}).forEach(function (k) { if (extra[k] !== undefined) rec[k] = extra[k]; });
      rec.savedAt = Date.now();
      save(SDKEY, rec);
    }
    function sdSave(extra) {
      var L = live(); if (!sd.id || sd.res) return;
      var x = extra || {};
      sdKeep({ explainDraft: x.explainDraft, followupDrafts: x.followupDrafts, fi: x.fi });
      if (L) L.post("/design/snapshot", Object.assign({ sessionId: sd.id, activeMs: sdActive(), sessionMs: sessMs() }, x)).then(null, function () { /* the next save tries again */ });
    }
    function sdDrafts() { return (sd.fu || []).map(function (f) { return f.transcript || f.draft || ""; }); }
    function sceneOf(j) { try { var o = typeof j === "string" ? JSON.parse(j) : j; return o && Array.isArray(o.elements) ? { elements: o.elements } : null; } catch (e) { return null; } }
    function ago(t) {
      var m = Math.round((Date.now() - (+t || Date.now())) / 60000);
      return m < 1 ? "just now" : m < 60 ? m + " minute" + (m > 1 ? "s" : "") + " ago" : m < 1440 ? Math.round(m / 60) + " hour" + (m >= 90 ? "s" : "") + " ago"
        : "on " + new Date(+t).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
    }
    /* the card on the practice page and the scenario list: a paused attempt, or results that never got shown */
    function paintOpen() {
      $$("[data-sd-resume]", root).forEach(function (slot) {
        var a = sdOpen;
        if (!a) { slot.hidden = true; slot.innerHTML = ""; return; }
        var t = a.finished ? a.scenarioTitle : a.attempt.scenarioTitle, used = a.finished ? 0 : Math.round((a.attempt.activeMs || 0) / 60000);
        slot.innerHTML = '<div class="sd-paused">' + (a.finished
          ? "<div><h3>Your system design results are ready</h3><p>" + esc(t || "Your last attempt") + " was scored after you left. Open it to see the critics\u2019 feedback.</p></div>" +
            '<button type="button" class="btn btn-primary" data-sd-continue>See your results</button>'
          : a.attempt.grading
          ? "<div><h3>Your system design review is still running</h3><p>" + esc(t || "Your attempt") + ": " + (a.attempt.grading === "followup" ? "your follow-up answers are being scored" : "the two critics are reviewing your design") + ". Nothing is lost; open it to watch it finish.</p></div>" +
            '<button type="button" class="btn btn-primary" data-sd-continue>See where it is</button>'
          : "<div><h3>Your system design attempt is paused</h3><p>" + esc(t || "Your attempt") + ", at " + PHASE_T[a.attempt.phase] + ". Saved " + ago(a.attempt.savedAt) +
            (a.attempt.phase === "design" ? ", with " + used + " of 20 design minutes used" : "") + (a.attempt.sessionMs ? ", " + Math.round(a.attempt.sessionMs / 60000) + " of 45 minutes in all" : "") + ". The clock stopped when you left.</p></div>" +
            '<button type="button" class="btn btn-primary" data-sd-continue>Continue where you left off</button>') + "</div>";
        slot.hidden = false;
      });
    }
    function sdPeek() {
      var L = live(), code = L ? L.code() : "";
      if (!code) return;
      L.post("/design/resume", { passcode: code }).then(function (r) {
        var x = r.data || {};
        sdOpen = r.ok && x.ok && (x.open || x.finished) ? x : null;
        paintOpen();
        // The page reloaded while it was waiting on a review: go straight back to that wait.
        var loc = ls(SDKEY, null), b = $("[data-sd-resume] [data-sd-continue]", root);
        if (b && sdOpen && !sdOpen.finished && sdOpen.attempt.grading && loc && loc.waiting && loc.id === sdOpen.attempt.sessionId) sdContinue(b);
      }, function () { /* no card: the page works as before */ });
    }
    function sdContinue(btn) {
      var L = live(), a = sdOpen; if (!L || !a || btn.disabled) return;
      if (a.finished) {
        var fr = a.result || {};
        sd = { track: fr.track, id: a.sessionId, sc: { title: a.scenarioTitle }, clar: a.clarify || [], png: a.scenePng || null,
          fu: (a.followups || []).map(function (f) { return { question: String(f.question || ""), transcript: String(f.transcript || "") }; }), res: fr };
        sdOpen = null; paintOpen(); show("dresults"); return;
      }
      btn.disabled = true; btn.textContent = "Opening\u2026";
      L.post("/design/resume", { passcode: L.code(), sessionId: a.attempt.sessionId, continue: true }).then(function (r) {
        var x = r.data || {}, st = x.state;
        if (!(r.ok && x.ok && x.open && st)) throw new Error("resume");
        var loc = ls(SDKEY, null); if (!loc || loc.id !== x.attempt.sessionId) loc = {};
        var now = Date.now(), act = x.attempt.activeMs || 0, ph = x.attempt.phase, fi = typeof loc.fi === "number" ? loc.fi : st.fi || 0;
        var dr = Array.isArray(loc.followupDrafts) ? loc.followupDrafts : st.followupDrafts || [];
        sd = { track: x.attempt.track, pick: null, id: x.attempt.sessionId, sc: st.scenario || {}, start: now - act, end: ph === "design" ? 0 : now,
          deadline: now - act + (st.targetMs || 1200000), clar: st.clarify || [], scene: st.lastScene || null, sceneData: sceneOf(st.lastScene),
          png: st.scenePng || null, explain: "", draft: typeof loc.explainDraft === "string" && loc.explainDraft ? loc.explainDraft : st.explainDraft || "",
          delivery: null, sub: null, fi: fi, res: null, resumed: true,
          fu: (st.followups || []).map(function (f, i) { var d = String(dr[i] || ""); return { question: String((f && f.question) || f || ""), transcript: i < fi ? d : "", draft: d, delivery: null }; }) };
        sdSess = { acc: Math.max(x.attempt.sessionMs || 0, act), on: 0 };
        sdOpen = null; paintOpen();
        say("Picked up where you left off.");
        var gr = x.attempt.grading;
        if (gr === "design") { sd.explain = sd.draft; sd.end = now; show("reviewing"); return; }
        if (gr === "followup") { sd.fu.forEach(function (f) { f.transcript = f.draft; }); show("dscoring"); return; }
        show(ph === "adapt" && sd.fu.length ? "adapt" : ph === "explain" ? "explain" : "design");
      }).catch(function () { btn.disabled = false; btn.textContent = "Try again"; say("Your attempt didn\u2019t open. Try again in a moment."); });
    }
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden" && sdFlush) { try { sdFlush(); } catch (e) { /* best effort */ } } });
    window.addEventListener("pagehide", function () { if (sdFlush) { try { sdFlush(); } catch (e) { /* best effort */ } } });
    /* While a review runs, the browser asks before the page is closed or reloaded. Nothing would be lost
       (the review keeps running and the page comes back to the same step), but it saves a needless wait. */
    function sdLeave(e) { e.preventDefault(); e.returnValue = ""; return ""; }
    function sdGuard(on) { if (on) window.addEventListener("beforeunload", sdLeave); else window.removeEventListener("beforeunload", sdLeave); }
    /* The wait between steps: what is running now, what comes next, how long it has run, and that nothing
       is lost if the page reloads. post() is asked again every few seconds while the program says a
       review for this attempt is still running (a reload, a second tab). */
    function sdWait(el, o) {
      el.innerHTML = '<div class="iv-panel ivp-wait sd-wait"><h2 id="' + o.hid + '">' + esc(o.title) + '</h2><p class="iv-lede">' + esc(o.lede) + "</p>" +
        '<ol class="ivp-steps">' + o.steps.map(function (t, i) { return '<li data-st="' + (i < o.done ? "done" : i < o.done + o.running ? "now" : "next") + '"><span class="ivp-dot" aria-hidden="true"></span><span>' + esc(t) + "</span></li>"; }).join("") + "</ol>" +
        '<p class="sd-wait-run"><span>Running for <b class="num" id="sd-wait-t">0:00</b></span></p>' +
        '<p class="pr-hint" id="sd-wait-msg" role="status">' + esc(o.msg) + "</p>" +
        '<p class="sd-wait-safe">' + icon("worked") + "<span>No need to refresh. If the page reloads or closes, your work is kept and you’ll come back to this same step.</span></p>" +
        '<p class="iv-row" id="sd-wait-retry" hidden><button type="button" class="btn btn-primary">Try again</button></p></div>';
      var steps = $(".ivp-steps", el).children, msg = $("#sd-wait-msg", el), retry = $("#sd-wait-retry", el), tEl = $("#sd-wait-t", el);
      var t0 = Date.now(), tries = 0, gone = false, box = el.firstChild;
      function clock() {
        var sec = Math.round((Date.now() - t0) / 1000); tEl.textContent = clockText(sec * 1000);
        if (sec === 45) msg.textContent = o.slow;
        if (sec === 150) msg.textContent = "This is taking longer than usual. It’s still running, and your place is kept if you step away.";
      }
      clock(); timers.push(setInterval(clock, 1000));
      sdKeep({ waiting: true }); sdGuard(true);
      function fail(t) { sdGuard(false); msg.textContent = t; retry.hidden = false; $("button", retry).focus(); }
      function go() {
        retry.hidden = true; msg.textContent = o.msg; sdGuard(true); tries++;
        o.post().then(function (r) {
          if (gone || !box.isConnected) return; // the learner moved on
          var x = r.data || {};
          if (r.ok && x.ok) {
            gone = true; sdGuard(false); sdKeep({ waiting: false });
            for (var i = 0; i < steps.length; i++) steps[i].setAttribute("data-st", "done");
            msg.textContent = o.doneMsg;
            timers.push(setTimeout(function () { o.done_(x); }, reduced() ? 0 : 700));
            return;
          }
          if (x.pending) {
            if (x.since && x.since < t0) { t0 = x.since; clock(); } // a reload: count from when the review began
            if (Date.now() - t0 < 240000) { timers.push(setTimeout(go, 4000)); return; }
          }
          fail(o.failMsg);
        }, function () { if (!gone && box.isConnected) fail("Couldn’t reach the program. Your work is kept; try again."); });
      }
      $("button", retry).onclick = go; go();
      return { tries: function () { return tries; } };
    }
    function thumb() { return sd.png && /^data:image\/png;base64,/.test(sd.png) ? '<div class="iv-panel"><h3>Your design</h3><img class="sd-thumb" src="' + sd.png + '" alt="Your diagram, as you left it"></div>' : ""; }
    function srcLine(s) {
      var u = null; try { u = s.sourceUrl ? new URL(s.sourceUrl) : null; } catch (e) { u = null; }
      var ok = u && u.protocol === "https:" && !u.username && !u.password;
      if (!s.liveSystem && !ok) return "";
      return '<p class="pr-hint">Grounded in: ' + (ok ? '<a href="' + esc0(u.href) + '" target="_blank" rel="noopener">' + esc(s.liveSystem || u.hostname) + "</a>" : esc(s.liveSystem || "")) + "</p>";
    }
    function trackTitle() { return (PR.tracks.filter(function (t) { return t.id === sd.track; })[0] || {}).t || ""; }

    /* an answer box: Record (speech to text in this browser, with a real countdown) or Type instead, then
       review the transcript and submit. onSubmit gets the text and the delivery numbers the judge reads. */
    var STT = window.STT || null, MAXC = 2200;
    function words(s) { s = String(s || "").trim(); return s ? s.split(/\s+/).length : 0; }
    function fillers(s) {
      s = " " + String(s || "").toLowerCase() + " ";
      var n = 0;
      ["um", "uh", "uhh", "er", "erm", "ah", "like", "you know", "kind of", "sort of", "i mean"].forEach(function (w) {
        var re = new RegExp("(^|[^a-z])" + w.replace(/ /g, "\\s+") + "(?=[^a-z]|$)", "g");
        while (re.exec(s)) n++;
      });
      return n;
    }
    function delivery(text, t0, t1, spoken) {
      var w = words(text), ms = spoken && t0 && t1 > t0 ? t1 - t0 : null, f = fillers(text);
      return { durationMs: ms, words: w, wpm: ms ? Math.round(w / (ms / 60000)) : null, fillerCount: f, fillerRate: Math.round(f / Math.max(w, 1) * 1000) / 1000, mode: spoken ? "speech" : "typed" };
    }
    /* ivp: the scored interview's answer half; the design screens keep their own box */
    /* keep (optional): { text, onInput } — text written before a pause opens straight in the box, and onInput
       hears every change so the page can save it */
    function answerBox(host, capMs, submitLabel, onSubmit, ivp, keep) {
      var rec = null, t0 = 0, t1 = 0, spoken = false, tried = false, last = null, canSpeak = !!(STT && STT.supported());
      var lim = (keep && keep.max) || { w: 300, c: MAXC }; // a 10-minute walkthrough needs more room than a 2-minute answer
      /* One frame for every step of an answer, so the words and the buttons stay in one place. */
      function half(st, label, body, count, hint, acts) {
        host.setAttribute("data-st", st);
        host.innerHTML = '<div class="ivq-top"><h3>' + label + "</h3>" + (canSpeak && st !== "edit" ? '<span class="num" id="iv-clock" role="timer" aria-live="off"><span class="vh">Time left </span><b>' + clockText(capMs) + "</b></span>" : "") + "</div>" +
          (canSpeak ? bars(17) : "") + body + '<p class="ivq-note"><span class="num" id="iv-wc" aria-live="off">' + count + '</span><span id="iv-ans-h">' + esc(hint) + '</span></p><div class="ivq-acts">' + acts + "</div>";
      }
      function ready() {
        if (keep && keep.text) { var k = keep.text; keep.text = ""; review(k, "Picked up where you left off. Check it, then submit."); return; }
        if (ivp) {
          half("ready", "Your turn", '<p class="ivq-words" data-empty>' + (canSpeak ? "Your words show up here" : "") + "</p>", "",
            canSpeak ? "You have up to " + Math.round(capMs / 60000) + " minutes. You can fix the words before you submit." : "Speaking your answer needs Chrome or Edge. Type it here instead.",
            (canSpeak ? '<button type="button" class="btn btn-primary" data-rec>' + icon("mic") + "Record answer</button>" : "") + '<button type="button" class="btn btn-' + (canSpeak ? "quiet" : "primary") + '" data-type>' + (canSpeak ? "Type instead" : "Type your answer") + "</button>");
          return;
        }
        host.innerHTML = '<div class="iv-rec">' + (canSpeak ? '<button type="button" class="btn btn-primary" data-rec>Record</button>' : "") + '<button type="button" class="btn btn-' + (canSpeak ? "quiet" : "primary") + '" data-type>Type instead</button></div>' +
          '<p class="pr-hint">' + (canSpeak ? "Record turns your speech into text in this browser, for up to " + Math.round(capMs / 60000) + " minutes. You review the text before you submit." : "Speaking your answer needs Chrome or Edge. Type it here instead.") + "</p>";
      }
      function recording() {
        var box = $("#iv-ans", host), mine;
        last = box && box.value.trim() ? { text: box.value, t0: t0, t1: t1, spoken: spoken } : null;
        spoken = tried = true; t0 = Date.now(); t1 = 0;
        STT.tts.cancel(); // or the microphone hears the question
        if (ivp) half("rec", "Listening", '<p class="ivq-words"></p>', "0 words", "Say it the way you\u2019d tell a client\u2019s engineer.", '<button type="button" class="btn ivq-stop" data-stop>Stop and check</button>');
        else host.innerHTML = '<div class="iv-rec"><span class="iv-recdot" aria-hidden="true"></span><span>Recording…</span><span class="iv-clock num" id="iv-clock">' + clockText(capMs) + '</span><button type="button" class="btn btn-primary" data-stop>Stop and review</button></div><p class="pr-hint num" id="iv-wc" aria-live="off">0 words</p>';
        var heard = 0;
        // the browser can still send words or an error after Stop; only the recording that is running counts
        mine = rec = STT.createRecorder({
          onUpdate: function (t) { if (curRec !== mine) return; if (ivp) { heard = Date.now(); var live = $(".ivq-words", host); if (live) { live.textContent = t; live.scrollTop = live.scrollHeight; $(".ivq-bars", host).setAttribute("data-on", ""); } } var n = $("#iv-wc", host); if (n) n.textContent = words(t) + " words" + (words(t) > lim.w * 0.9 ? ", nearly at the limit" : ""); if (words(t) >= lim.w) stop(); },
          onError: function (e) { if (curRec === mine && e && e.error !== "no-speech" && e.error !== "aborted") stop(true); }
        });
        curRec = rec; rec.start();
        say("Recording. " + Math.round(capMs / 60000) + " minutes.");
        var t = setInterval(function () {
          var left = capMs - (Date.now() - t0), c = $(ivp ? "#iv-clock b" : "#iv-clock", host);
          if (ivp && Date.now() - heard > 700) $(".ivq-bars", host).removeAttribute("data-on");
          if (c) c.textContent = clockText(left);
          if (left <= 0) { stop(); say("Time is up."); }
        }, 250);
        timers.push(t);
        $("[data-stop]", host).focus();
      }
      function stop(failed) {
        if (!rec) return;
        var r = rec, broken = "Speech capture isn't working in this browser right now, so "; rec = null; curRec = null; t1 = Date.now();
        try { r.stop(); } catch (e) { /* already stopped */ }
        var got = r.getTranscript();
        if (failed) say("Speech capture stopped. " + (got || last ? "Check your answer." : "Type your answer instead."));
        if (got) { review(got, failed ? "Speech capture stopped early. Check the words it heard, type the rest, then submit." : ""); return; }
        if (last) {
          t0 = last.t0; t1 = last.t1; spoken = last.spoken;
          review(last.text, (failed ? broken : "Nothing new was heard, so ") + "your last answer is back.");
          return;
        }
        spoken = false;
        review("", failed ? broken + "type your answer." : "Nothing was picked up. Type your answer, or record again.");
      }
      function review(text, note) {
        clearTimers();
        if (ivp) half("edit", spoken ? "Check your words" : "Type your answer", '<label for="iv-ans" class="vh">Your answer</label><textarea id="iv-ans" class="ivq-words" maxlength="' + lim.c + '" aria-describedby="iv-ans-h"></textarea>', "",
          note || (spoken ? "Fix anything it heard wrong, then submit." : "Submit it when it reads right."),
          '<button type="button" class="btn btn-primary" data-submit>' + submitLabel + "</button>" + (canSpeak ? '<button type="button" class="btn btn-quiet" data-rec>' + (tried ? "Record again" : "Record instead") + "</button>" : ""));
        else host.innerHTML = '<div class="pr-field"><label for="iv-ans">Your answer <span class="pr-hint">' + esc(note || (spoken ? C.editHint || "" : "Type what you would say")) + '</span></label><textarea id="iv-ans" rows="7" maxlength="' + lim.c + '"></textarea><p class="pr-hint num" id="iv-wc" aria-live="off"></p></div>' +
          '<p class="iv-row"><button type="button" class="btn btn-primary" data-submit>' + submitLabel + "</button>" + (canSpeak ? '<button type="button" class="btn btn-quiet" data-rec>Record again</button>' : "") + "</p>";
        var ta = $("#iv-ans", host);
        ta.value = String(text || "").slice(0, lim.c);
        function count() { var n = words(ta.value); $("#iv-wc", host).textContent = n + " words" + (lim.w === 300 && n > 245 ? ". " + (C.long || "") : n > lim.w * 0.9 ? ", nearly at the limit" : ""); }
        ta.oninput = function () { count(); if (keep && keep.onInput) keep.onInput(ta.value); }; count(); ta.focus();
        if (keep && keep.onInput && ta.value) keep.onInput(ta.value);
      }
      // Enter held on a button presses it once: the focus moves on, and the repeats would press or type there
      var held = false;
      if (ivp) host.addEventListener("keydown", function (e) {
        if (e.key !== "Enter") return;
        if (!e.repeat) held = !!e.target.closest("button"); else if (held) e.preventDefault();
      });
      host.onclick = function (e) {
        var b = e.target.closest("button"); if (!b || b.disabled) return;
        if (b.hasAttribute("data-rec")) recording();
        else if (b.hasAttribute("data-stop")) stop();
        else if (b.hasAttribute("data-type")) { spoken = false; review("", ""); }
        else if (b.hasAttribute("data-submit")) {
          var text = (($("#iv-ans", host) || {}).value || "").trim();
          if (!text) { say("Write or record an answer first."); if (ivp) $("#iv-ans-h", host).textContent = "Write or record an answer first."; $("#iv-ans", host).focus(); return; }
          b.disabled = true;
          onSubmit(text, delivery(text, t0, t1, spoken));
        }
      };
      ready();
    }

    /* the scored interview: questions, judging and the final scores all come from the program, through live.js.
       The access code goes only in the body of /session and /interview/start; the rest carry the interview's id. */
    function live() { return window.FDE_LIVE && window.FDE_LIVE.ready() ? window.FDE_LIVE : null; }
    function slug(w, d) { return "w" + String(w).padStart(2, "0") + "d" + (d + 1); }
    function judge(r) {
      var L = live(), body = { interviewId: iv.id, questionId: r.q.id, transcript: r.text, delivery: r.delivery };
      function once() { return L.post("/judge", body).then(function (x) {
        if (x.data && x.data.pending === true) r.late = true; // saved, to be graded later
        if (!x.ok || !x.data || !x.data.ok) throw new Error("judge");
        return x.data;
      }); }
      return once().catch(function () { return once(); }).then(function (d) { r.fb = d; }, function () { r.fb = null; });
    }
    function answersWord(n) { return n + " answer" + (n > 1 ? "s" : ""); }
    /* What the wait after the last answer says. failed counts every answer with no grade, late the ones among them
       that are saved to be graded later. end is "failed" when the call for the overall score didn't come back. */
    function waitView(left, failed, late, total, end) {
      var graded = total - left - failed, first = graded ? "done" : late ? "next" : "bad", gone = failed - late;
      var lost = [gone ? answersWord(gone) + " couldn\u2019t be graded." : "", late ? answersWord(late) + " will be graded later" + (left || end ? "." : ", so your score will show as pending.") : ""].filter(Boolean).join(" ");
      if (left) {
        var count = graded ? graded + " of " + total + (graded > 1 ? " are" : " is") + " graded." : "";
        return { head: left > 1 ? "Grading your last " + left + " answers" : "Grading your final answer", line: (count + " " + lost).trim(), steps: ["now", "next", "next"] };
      }
      if (end === "failed") {
        var so = lost ? "Your answers are in. " + lost + " The overall score is missing too." : "Your answers are in and graded, but the overall score is missing.";
        return { head: "Your score didn\u2019t come back", line: so + " Trying again asks for the score only.", steps: [first, "bad", "next"] };
      }
      return { head: "Working out your overall score", line: !lost ? "Grading is finished." : graded ? lost + " The rest are in." : lost, steps: [first, "now", "next"] };
    }
    /* chat text: ``` fences become code blocks with a Copy button, `ticks` become inline code, the rest is escaped prose */
    function rich(t) {
      var s = String(t == null ? "" : t), out = "", last = 0, m, re = /```([\w+-]*)[ \t]*\r?\n?([\s\S]*?)```/g;
      function prose(p) {
        p = p.replace(/^\n+|\n+$/g, ""); if (!p) return "";
        return "<p>" + p.split(/(`[^`\n]+`)/).map(function (x) { return /^`[^`\n]+`$/.test(x) ? "<code>" + esc0(x.slice(1, -1)) + "</code>" : esc(x); }).join("").replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br>") + "</p>";
      }
      while ((m = re.exec(s))) {
        out += prose(s.slice(last, m.index)) + '<div class="cb-code"><div class="cb-code-h"><span>' + esc0((m[1] || "code").toLowerCase()) + '</span><button type="button" class="cb-copy" data-copy>Copy</button></div><pre><code>' + esc0((m[2] || "").replace(/\s+$/, "")) + "</code></pre></div>";
        last = re.lastIndex;
      }
      return out + prose(s.slice(last));
    }
    var tts = ls("iv-tts", true), talk = 0;
    function speak(t) { if (STT && STT.tts) STT.tts.speak(t, tts); }
    function hush() { clearInterval(talk); if (STT && STT.tts) STT.tts.cancel(); }

    /* ---------- the scored interview: lobby helpers, report data and the PDF ---------- */
    var OPEN = (window.FDE_OPEN_WEEKS || [1]).filter(function (n) { return n >= 1 && n <= W.length; });
    // Starts on the newest open week this learner has begun, so "this week's interview" asks about this week.
    if (!iv.weeks.length && OPEN.length) {
      var begun = !F.dayState ? [] : OPEN.filter(function (n) { return ((W[n - 1] || {}).days || []).some(function (_, i) { return F.dayState(slug(n, i)) !== "not-started"; }); });
      iv.weeks = [begun.length ? Math.max.apply(null, begun) : OPEN[0]];
    }
    var FINE = !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
    var BANDS = ["", "Significant gaps", "Developing", "Benchmark", "Strong", "Client-ready"];
    function bandOfStep(i) { return i <= 2 ? 1 : i <= 5 ? 2 : i === 6 ? 3 : i <= 8 ? 4 : 5; }
    function band(sc) { return sc == null ? 0 : bandOfStep(Math.floor(Math.max(0, Math.min(100, sc | 0)) / 10)); }
    var ICON = {
      worked: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
      improve: '<path d="M7 17L17 7M9 7h8v8"/>',
      delivery: '<path d="M4 12h2M8 8v8M12 5v14M16 9v6M20 11v2"/>',
      answer: '<path d="M5 5h14v10H9l-4 4z"/>',
      strong: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
      mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'
    };
    function bars(n) { return '<div class="ivq-bars" aria-hidden="true">' + new Array(n + 1).join("<i></i>") + "</div>"; }
    function icon(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICON[k] + "</svg>"; }
    function weekChip(w) {
      var n = w.w, open = OPEN.indexOf(n) >= 0;
      return '<button type="button" class="chip ivp-wk" data-week="' + n + '" aria-label="Week ' + n + (open ? "" : ", not open yet") + '"' +
        (open ? ' aria-pressed="' + (iv.weeks.indexOf(n) >= 0) + '"><span class="ivp-box"><svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'
          : ' aria-disabled="true"><svg class="ivp-lock" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="3" y="7" width="10" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>') +
        "Week " + n + "</button>";
    }
    function joinWeeks(a) { a = a.map(String); return !a.length ? "" : a.length < 2 ? "Week " + a[0] : "Weeks " + a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
    function weekLabel(w) { return typeof w !== "number" ? "" : w ? "Week " + w : "General"; }
    function runTitle() { return "AI interview" + (iv.runWeeks.length ? ", " + joinWeeks(iv.runWeeks) : "") + (iv.runCum ? " with earlier weeks" : ""); }
    function weekUnlessInTitle(w) { var l = weekLabel(w); return !l || (l === joinWeeks(iv.runWeeks) && !iv.runCum) ? "" : ", " + (w ? l : "general"); }
    function leftText(n) { return n == null ? "" : n ? n + " interview" + (n > 1 ? "s" : "") + " left today." : "No interviews left today. Back tomorrow."; }
    function paintLeft() {
      var a = $("#ivp-arena-left");
      if (a) a.textContent = iv.practice ? "No daily limit" : iv.left == null ? "Up to 4 a day" : iv.left ? iv.left + " left today" : "None left today";
    }

    /* Week tooltip: the week's title and its five lessons, locked weeks included. On a fine pointer the first
       one waits 400 ms, then it moves chip to chip with no wait; keyboard focus shows it at once. */
    var tip = null;
    function tipFill(c) {
      var n = +c.getAttribute("data-week"), wk = W[n - 1] || { days: [] }, el = tip.el, locked = !!c.getAttribute("aria-disabled");
      el.textContent = "";
      var t = document.createElement("b"); t.textContent = "Week " + n + (wk.title ? ": " + wk.title : ""); el.appendChild(t);
      var ol = document.createElement("ol");
      wk.days.forEach(function (d) { var li = document.createElement("li"); li.textContent = d.t; ol.appendChild(li); });
      el.appendChild(ol);
      if (locked) { var p = document.createElement("p"); p.textContent = "Opens when your cohort reaches it."; el.appendChild(p); }
    }
    function tipPlace(c) {
      var el = tip.el, r = c.getBoundingClientRect(), tw = el.offsetWidth, th = el.offsetHeight, vw = document.documentElement.clientWidth;
      var x = Math.max(12, Math.min(vw - tw - 12, r.left + r.width / 2 - tw / 2)), below = r.top - th - 8 < 8;
      el.style.left = x + "px";
      el.style.top = (below ? r.bottom + 8 : r.top - th - 8) + "px";
      el.style.setProperty("--tip-x", Math.round(r.left + r.width / 2 - x) + "px");
      if (below) el.setAttribute("data-below", ""); else el.removeAttribute("data-below");
    }
    function tipShow(c, now) {
      if (!tip) return;
      clearTimeout(tip.hide); clearTimeout(tip.cool); clearTimeout(tip.wait);
      var go = function () {
        var el = tip.el, moving = tip.warm && tip.cur && tip.cur !== c;
        if (tip.cur && tip.cur !== c) tip.cur.removeAttribute("aria-describedby");
        tip.cur = c; c.setAttribute("aria-describedby", "ivp-tip"); tipFill(c); el.hidden = false; tipPlace(c);
        if (moving) el.setAttribute("data-instant", ""); else el.removeAttribute("data-instant");
        void el.offsetWidth; el.setAttribute("data-on", ""); tip.warm = true;
      };
      if (now || tip.warm) go(); else tip.wait = setTimeout(go, 400);
    }
    function tipHide(fast) {
      if (!tip) return;
      var t = tip;
      clearTimeout(t.wait); clearTimeout(t.hide); clearTimeout(t.auto);
      t.hide = setTimeout(function () {
        t.el.removeAttribute("data-on"); t.el.removeAttribute("data-instant"); if (t.cur) t.cur.removeAttribute("aria-describedby"); t.cur = null;
        setTimeout(function () { if (!t.el.hasAttribute("data-on")) t.el.hidden = true; }, 160);
        t.cool = setTimeout(function () { t.warm = false; }, 300);
      }, fast ? 0 : 100);
    }

    /* "Your answer" and "A strong answer" panels under a note card: a press opens one, a second press,
       a press elsewhere or Escape closes it. One open at a time. */
    var peeked = null;
    function popOf(b) { return document.getElementById(b.getAttribute("aria-controls")); }
    function closePeek(back) {
      var b = peeked; if (!b) return;
      var pop = popOf(b); b.setAttribute("aria-expanded", "false");
      var card = b.closest(".rep-card"); if (card) card.removeAttribute("data-open");
      if (pop) { pop.removeAttribute("data-on"); pop.hidden = true; }
      peeked = null;
      if (back && document.contains(b)) b.focus();
    }
    function openPeek(b) {
      closePeek();
      var pop = popOf(b); if (!pop) return;
      peeked = b;
      b.setAttribute("aria-expanded", "true"); b.closest(".rep-card").setAttribute("data-open", "");
      pop.hidden = false; void pop.offsetWidth; pop.setAttribute("data-on", "");
    }
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (tip && tip.cur) tipHide(true);
      closePeek(true);
    });
    window.addEventListener("scroll", function () { if (tip && tip.cur) tipHide(true); }, { passive: true });

    /* Start (from the lobby, or Run again on the report): every day of each picked week, plus the cumulative
       switch and the count. fail(text) gets a line to show when it doesn't start. */
    function startRun(fail) {
      var L = live();
      if (!L || !L.code()) { fail("Sign in to take a scored interview."); return; }
      var days = [];
      iv.weeks.forEach(function (w) { ((W[w - 1] || {}).days || []).forEach(function (_, i) { days.push(slug(w, i)); }); });
      L.post("/interview/start", { passcode: L.code(), days: days, cumulative: iv.cum, count: iv.count }).then(function (r) {
        var dd = r.data || {};
        if (r.ok && dd.ok && dd.questions && dd.questions.length) {
          iv.id = dd.interviewId; iv.qs = dd.questions; iv.qi = 0; iv.recs = []; iv.queue = Promise.resolve(); iv.graded = null; iv.done = null; iv.doneAt = 0; iv.gone = false;
          iv.runWeeks = iv.weeks.slice(); iv.runCum = iv.cum; iv.t0 = Date.now();
          if (!iv.practice && iv.left != null) iv.left = Math.max(0, iv.left - 1);
          paintLeft();
          return show("question");
        }
        if (dd.error === "cap_reached") { iv.left = 0; paintLeft(); }
        fail(dd.error === "cap_reached" ? "You\u2019ve used today\u2019s interviews. Back tomorrow." : dd.error === "bad_passcode" ? "Your sign-in wasn\u2019t recognized. Log out and sign in again." : "The interview didn\u2019t start. Try again in a moment.");
      }, function () { fail("The interview didn\u2019t start. Check your connection and try again."); });
    }

    /* The report, from the finish call plus what this page kept: each answer's text, the strong answer the
       scorer sent back, and the question's week. Used by the screen and the PDF alike. */
    function initials() {
      var idt = null;
      try { idt = window.FDE_getIdentity ? window.FDE_getIdentity() : JSON.parse(localStorage.getItem("fde_identity") || "null"); } catch (e) { idt = null; }
      var parts = String((idt && idt.name) || "").normalize("NFD").replace(/[^A-Za-z\s]/g, "").trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return "";
      return (parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")).toUpperCase();
    }
    function fileName(weeks) {
      var ini = initials();
      return "mock-interview-" + (weeks.length ? weeks.map(function (w) { return "W" + w; }).join("-") : "practice") + (ini ? "-" + ini : "") + ".pdf";
    }
    function askFinish() { return live().post("/interview/finish", { interviewId: iv.id }); }
    /* A finish reply, the first one or a later check. The interview's length is counted to the first. */
    function took(d) {
      iv.done = d; iv.doneAt = iv.doneAt || Date.now();
      (d.perQuestion || []).forEach(function (p) {
        if (p.pending === true) iv.recs.forEach(function (r) { if (r.q.id === p.questionId) r.late = true; });
      });
    }
    /* Proposed wording for the owner: what the score says once every late try has failed. */
    var SETTLED = {
      badge: "Not scored",
      worked: "The scorer didn\u2019t answer for this one.",
      improve: "It isn\u2019t counted. Your answer is still below.",
      note: function (n, of) { return answersWord(n) + " couldn\u2019t be graded, so " + (n > 1 ? "they aren\u2019t" : "it isn\u2019t") + " counted. This score is from " + (of - n) + " of " + of + " questions."; },
      head: "No score this time",
      said: "Grading has finished. No score this time.",
      why: function (n) { return (n > 1 ? "None of your answers could be graded" : "Your answer couldn\u2019t be graded") + ", so there\u2019s nothing to average. This doesn\u2019t count as 0."; }
    };
    function stillGrading(n) { return answersWord(n) + (n > 1 ? " are" : " is") + " still being graded."; }
    /* pending: its grade is still coming. uncounted: every late try failed. unscored: a service without late
       scoring, which counts it as 0. There a 0 has no notes; a real 0 has notes or was seen waiting.
       "Not answered." on an answer /judge saved means the reply lost track of it, so it still waits. */
    function statusOf(p, r, notes) {
      if (p.pending === true || (r.late && !r.fb && !p.score && String(p.improvements) === "Not answered.")) return "pending";
      if (!r.text) return "skip";
      if (typeof p.score !== "number") return "uncounted";
      return r.fb || r.late || p.score || notes ? "ok" : "unscored";
    }
    var SAYS = {
      skip: { badge: "Not answered", worked: "Nothing to score.", improve: "Answer it next time. It counted as 0.", deliv: "No answer to rate." },
      unscored: { badge: "Not scored", worked: "The scorer didn\u2019t answer for this one.", improve: "It counted as 0. Your answer is still below." },
      uncounted: SETTLED,
      pending: { badge: "Pending", worked: "This answer is still being graded.", improve: "Not graded yet. It isn\u2019t counted as 0, and your answer is still here.", deliv: "Not rated yet." }
    };
    function report() {
      var d = iv.done || {}, ov = d.overall || {}, byId = {}, wk = {};
      iv.recs.forEach(function (r) { if (r.q) byId[r.q.id] = r; });
      iv.qs.forEach(function (q) { wk[q.id] = q.week; });
      function arr(a) { return Array.isArray(a) ? a.map(String).filter(Boolean) : []; }
      var per = (d.perQuestion || []).map(function (p) {
        var r = byId[p.questionId] || {}, w = wk[p.questionId], s = arr(p.strengths).join(" "), m = arr(p.improvements).filter(function (x) { return x !== "Not answered."; }).join(" ");
        var st = statusOf(p, r, s + m + (p.delivery || "")), says = SAYS[st] || {}, score = st === "pending" || st === "uncounted" ? null : Math.max(0, Math.min(100, p.score | 0));
        return {
          n: (p.idx | 0) + 1, prompt: String(p.prompt || ""), week: typeof w === "number" ? w : null, wl: weekLabel(w), score: score, status: st,
          badge: says.badge || BANDS[band(score)], worked: st === "pending" && iv.gone ? "It was still being graded at the last check." : says.worked || s || "Nothing stood out this time.", improve: says.improve || m || "Nothing major.",
          deliv: says.deliv || String(p.delivery || "Not rated."), answer: r.text || "", model: (r.fb && r.fb.modelAnswer) || ""
        };
      }).sort(function (a, z) { return a.n - z.n; });
      function count(st) { return per.filter(function (p) { return p.status === st; }).length; }
      var skip = count("skip"), uns = count("unscored"), out = count("uncounted"), flagged = count("pending"), pend = Math.max(flagged, d.pendingCount | 0);
      /* While a grade is coming there is no overall number, whatever the reply says. */
      var state = pend ? "pending" : typeof d.interviewScore === "number" ? "scored" : "none";
      var by = {};
      per.forEach(function (p) { if (p.week != null) (by[p.week] = by[p.week] || []).push(p); });
      var byWeek = Object.keys(by).sort(function (a, z) { return (+a || 99) - (+z || 99); }).map(function (k) {
        var a = by[k], got = a.filter(function (p) { return p.score != null; }).map(function (p) { return p.score; });
        var wait = pend > flagged || a.some(function (p) { return p.status === "pending"; }), avg = wait || !got.length ? null : Math.round(got.reduce(function (x, y) { return x + y; }, 0) / got.length);
        return { label: weekLabel(+k) + ", " + (avg != null && got.length < a.length ? got.length + " of " : "") + a.length + " question" + (a.length > 1 ? "s" : ""), avg: avg, word: wait ? "Pending" : avg == null ? SETTLED.badge : "" };
      });
      var notes = [];
      if (skip) notes.push(skip === 1 ? "1 question wasn\u2019t answered." : skip + " questions weren\u2019t answered.");
      if (uns) notes.push(uns === 1 ? "1 answer couldn\u2019t be scored." : uns + " answers couldn\u2019t be scored.");
      if (notes.length) notes.push(skip + uns > 1 ? "They count as 0 in the score." : "It counts as 0 in the score.");
      if (out && state === "scored") notes.push(SETTLED.note(out, per.length));
      var why = state === "pending" ? (iv.gone ? "Your score can\u2019t be fetched here any more. At the last check, " + answersWord(pend) + (pend > 1 ? " were" : " was") + " still being graded." : stillGrading(pend)) +
          (pend > 1 ? " They aren\u2019t counted as 0" : " It isn\u2019t counted as 0") + (iv.gone ? "." : ", and your score waits for " + (pend > 1 ? "their grades." : "its grade."))
        : state === "none" ? (out === per.length ? SETTLED.why(out) : "Your overall score is missing. The score for each question is still here.") : "";
      var end = iv.doneAt || Date.now(), mins = Math.max(1, Math.round((end - (iv.t0 || end)) / 60000));
      var asked = per.length + " question" + (per.length === 1 ? "" : "s");
      var day = new Date(end).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      return {
        state: state, pending: pend, head: state === "pending" ? "Score pending" : state === "none" ? SETTLED.head : "", why: why,
        total: state === "scored" ? Math.max(0, Math.min(100, d.interviewScore | 0)) : null, best: state === "scored" && !!d.personalBestToday,
        summary: String(ov.summary || ""), strengths: arr(ov.topStrengths), focus: arr(ov.focusAreas), soft: String(ov.softSkills || ""),
        per: per, byWeek: byWeek, gapNote: notes.join(" "),
        meta: [joinWeeks(iv.runWeeks) + (iv.runCum ? " with earlier weeks" : ""), day, asked, mins + " minute" + (mins > 1 ? "s" : "")].filter(Boolean).join(" \u00b7 "),
        title: runTitle(), when: day + ". " + asked + ", " + mins + " minute" + (mins > 1 ? "s" : "") + ".",
        file: fileName(iv.runWeeks)
      };
    }

    /* Save as PDF: jsPDF (assets/vendor/jspdf/4.2.1, served from this site, with a SOURCE.md) loads on the
       first press, draws the report and downloads it under a set name. Nothing leaves the browser. */
    var pdfLoad = null, PDF_SRI = "sha256-5lUfzcMvCdaFOyxRJtGNAdlEfg2mGKQaEevu4PbCDVQ=";
    function loadPdf() {
      if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
      if (pdfLoad) return pdfLoad;
      pdfLoad = new Promise(function (res, rej) {
        var s = document.createElement("script");
        s.src = new URL("../assets/vendor/jspdf/4.2.1/jspdf.umd.min.js", document.baseURI).href;
        s.integrity = PDF_SRI; s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
      }).then(function () { if (!(window.jspdf && window.jspdf.jsPDF)) throw new Error("pdf"); return window.jspdf.jsPDF; }, function (e) { pdfLoad = null; throw e; });
      return pdfLoad;
    }
        /* The built-in PDF font covers Latin-1 only: swap curly quotes, dashes and the like, drop the rest. */
    function pdfText(s) {
      return String(s == null ? "" : s).replace(/[\u2018\u2019\u201a\u2032]/g, "'").replace(/[\u201c\u201d\u201e\u2033]/g, '"').replace(/[\u2013\u2014\u2212]/g, "-")
        .replace(/\u2026/g, "...").replace(/\u2022/g, "-").replace(/\u2192/g, "->").replace(/[\u00a0\u2009\u202f]/g, " ").replace(/[^\n\x20-\x7e\xa0-\xff]/g, "");
    }
    function pdfReport(J, R) {
      var doc = new J({ unit: "pt", format: "letter" }), PW = 612, PH = 792, M = 48, CW = PW - 2 * M, BOT = PH - M - 12, y = M;
      var INK = [28, 30, 34], MUTED = [85, 91, 100], LINE = [227, 230, 235];
      var FILL = [MUTED, [201, 59, 59], [238, 138, 26], [242, 194, 48], [35, 130, 75], [21, 94, 117]];
      var ON = [[255, 255, 255], [255, 255, 255], INK, INK, [255, 255, 255], [255, 255, 255]];
      var BINK = [MUTED, [194, 42, 42], [163, 82, 0], [122, 92, 0], [36, 107, 50], [21, 94, 117]];
      function tint(c) { return c.map(function (v) { return Math.round(v * 0.14 + 255 * 0.86); }); }
      function font(sz, st, col) { doc.setFont("helvetica", st || "normal"); doc.setFontSize(sz); doc.setTextColor(col[0], col[1], col[2]); }
      function wrap(s, w, sz, st) { font(sz, st, INK); return doc.splitTextToSize(pdfText(s), w); }
      function lh(sz) { return Math.round(sz * 1.4); }
      function txt(s, x, yy, opt) { doc.text(s, x, yy, Object.assign({ baseline: "top" }, opt || {})); }
      function fill(c) { doc.setFillColor(c[0], c[1], c[2]); }
      function numW(p) { font(8.5, "bold", INK); return p.score == null ? 0 : doc.getTextWidth(String(p.score)) + 4; }
      function badgeW(p) { return numW(p) + doc.getTextWidth(pdfText(p.badge)) + 14; }
      function badge(p, xr, yy) {
        var b = band(p.score), w = badgeW(p), x = xr - w;
        fill(FILL[b]); doc.roundedRect(x, yy, w, 15, 7.5, 7.5, "F");
        var nw = numW(p);
        if (nw) { font(8.5, "bold", ON[b]); txt(String(p.score), x + 7, yy + 3.5); }
        font(8.5, "normal", ON[b]); txt(pdfText(p.badge), x + 7 + nw, yy + 3.5);
        return w;
      }
      function newPage() { doc.addPage(); y = M; }
      function room(h) { if (y + h > BOT) newPage(); }
      function heading(s, sz) { room(lh(sz) + 24); font(sz, "bold", INK); txt(pdfText(s), M, y); y += lh(sz) + 4; }
      function bulletsH(a, w) { var h = 0; a.forEach(function (x) { h += wrap(x, w - 12, 10).length * lh(10) + 3; }); return h; }
      function bullets(a, x, yy, w) {
        a.forEach(function (s) {
          var ls = wrap(s, w - 12, 10); fill(INK); doc.circle(x + 3, yy + 6, 1.6, "F");
          font(10, "normal", INK); ls.forEach(function (l, i) { txt(l, x + 12, yy + i * lh(10)); });
          yy += ls.length * lh(10) + 3;
        });
        return yy;
      }
      doc.setProperties({ title: "AI interview practice", subject: R.meta, creator: "FDE program" });

      /* page 1: title, score with band and bar, summary */
      font(20, "bold", INK); txt("AI interview practice", M, y); y += 28;
      font(10, "normal", MUTED); txt(pdfText(R.meta), M, y); y += 26;
      if (R.state !== "scored") {
        font(20, "bold", INK); txt(pdfText(R.head), M, y); y += 28;
        wrap(R.why + (R.state === "pending" ? " This PDF was saved before grading finished." : ""), CW, 10.5).forEach(function (l) { font(10.5, "normal", INK); txt(l, M, y); y += lh(10.5); });
        y += 22;
      } else {
        var tb = band(R.total), top = y, LW = 200, x0 = M;
        font(40, "bold", BINK[tb]); txt(String(R.total), x0, y);
        var sw = doc.getTextWidth(String(R.total));
        font(12, "normal", MUTED); txt("/ 100", x0 + sw + 6, y + 24);
        y += 50;
        font(14, "bold", BINK[tb]); txt(BANDS[tb], x0, y); y += 20;
        if (R.best) { font(9.5, "normal", MUTED); txt("Personal best today", x0, y); y += 16; }
        var filled = Math.max(1, Math.floor(R.total / 10)), segW = (LW - 9 * 3) / 10;
        for (var i = 1; i <= 10; i++) { fill(i <= filled ? FILL[bandOfStep(i)] : LINE); doc.roundedRect(x0 + (i - 1) * (segW + 3), y, segW, 7, 2, 2, "F"); }
        y += 14;
        font(8, "normal", MUTED);
        doc.splitTextToSize("0-29 Significant gaps, 30-59 Developing, 60-69 Benchmark, 70-89 Strong, 90+ Client-ready", LW).forEach(function (l) { txt(l, x0, y); y += 11; });
        var leftEnd = y, rx = M + LW + 28, RW = CW - LW - 28;
        y = top;
        font(12, "bold", INK); txt("Summary", rx, y); y += 18;
        wrap(R.summary || "No summary came back for this run.", RW, 10.5).forEach(function (l) { font(10.5, "normal", INK); txt(l, rx, y); y += lh(10.5); });
        y = Math.max(y, leftEnd) + 22;
      }

      /* the 2x2: strengths, focus areas, delivery, by week */
      var GW = (CW - 28) / 2, gx = [M, M + GW + 28];
      function cellH(c) { return 18 + (c.list ? bulletsH(c.list, GW) : c.rows ? c.rows.length * 16 : wrap(c.text, GW, 10).length * lh(10)); }
      function cell(c, x, yy) {
        font(12, "bold", INK); txt(c.h, x, yy); yy += 18;
        if (c.list) return bullets(c.list.length ? c.list : ["None this time."], x, yy, GW);
        if (c.rows) {
          if (!c.rows.length) { font(10, "normal", MUTED); txt("Not available for this run.", x, yy); return yy + 14; }
          c.rows.forEach(function (w) {
            var b = band(w.avg); font(10, "normal", INK); txt(pdfText(w.label), x, yy);
            font(10, "bold", BINK[b]); txt(w.word || w.avg + " " + BANDS[b], x + GW, yy, { align: "right" }); yy += 16;
          });
          return yy;
        }
        wrap(c.text, GW, 10).forEach(function (l) { font(10, "normal", INK); txt(l, x, yy); yy += lh(10); });
        return yy;
      }
      var weeks = { h: "By week", rows: R.byWeek };
      (R.state !== "scored" ? [[weeks]] : [[{ h: "Strengths", list: R.strengths }, { h: "Focus areas", list: R.focus }],
        [{ h: "Delivery and soft skills", text: R.soft || "Not rated this time." }, weeks]]).forEach(function (row) {
        room(Math.max.apply(null, row.map(cellH)));
        y = Math.max.apply(null, row.map(function (c, i) { return cell(c, gx[i], y); })) + 18;
      });

      /* question scores: a tinted row per question with its band badge */
      heading("Question scores", 12);
      R.per.forEach(function (p) {
        room(24);
        var b = band(p.score), bw = badgeW(p), label = p.n + "." + (p.wl ? " " + p.wl : "") + "  \u00b7  ";
        fill(tint(FILL[b])); doc.roundedRect(M, y, CW, 22, 5, 5, "F");
        font(9.5, "bold", INK); txt(pdfText(label), M + 8, y + 6.5);
        var lw = doc.getTextWidth(pdfText(label)), room2 = CW - 16 - lw - bw - 12, pr = pdfText(p.prompt);
        font(9.5, "normal", INK);
        if (doc.getTextWidth(pr) > room2) { while (pr.length > 1 && doc.getTextWidth(pr + "...") > room2) pr = pr.slice(0, -1); pr = pr.replace(/\s+$/, "") + "..."; }
        txt(pr, M + 8 + lw, y + 6.5);
        badge(p, M + CW - 6, y + 3.5);
        y += 26;
      });
      if (R.gapNote) { font(9, "normal", MUTED); txt(pdfText(R.gapNote), M, y + 2); y += 16; }

      /* notes by question, from a new page: one card per question. A card is laid out as rows first so it can
         break across pages; its tinted background is drawn once per page it lands on. */
      newPage();
      font(16, "bold", INK); txt("Notes by question", M, y); y += 30;
      var P = 12, IW = CW - 2 * P, COLW = (IW - 2 * 16) / 3;
      R.per.forEach(function (p) {
        var b = band(p.score), rows = [];
        rows.push({ h: 20, d: function (yy) { font(9, "bold", MUTED); txt("Question " + p.n + (p.wl ? " \u00b7 " + p.wl : ""), M + P, yy + 3); badge(p, M + CW - P, yy); } });
        var pl = wrap(p.prompt, IW, 11, "bold");
        rows.push({ h: pl.length * lh(11) + 8, d: function (yy) { font(11, "bold", INK); pl.forEach(function (l, i) { txt(l, M + P, yy + i * lh(11)); }); } });
        var cols = [["What worked", p.worked], ["To improve", p.improve], ["Delivery", p.deliv]].map(function (c) { return { h: c[0], l: wrap(c[1], COLW, 9.5) }; });
        rows.push({ h: 14 + Math.max.apply(null, cols.map(function (c) { return c.l.length; })) * lh(9.5) + 10, d: function (yy) {
          cols.forEach(function (c, k) {
            var cx = M + P + k * (COLW + 16);
            font(9, "bold", BINK[b]); txt(c.h, cx, yy);
            font(9.5, "normal", INK); c.l.forEach(function (l, i) { txt(l, cx, yy + 14 + i * lh(9.5)); });
          });
        } });
        [["Your answer", p.answer || "Not answered."], ["A strong answer", p.model || "There isn't one for this question."]].forEach(function (s) {
          rows.push({ h: 15, keep: true, d: function (yy) { font(9, "bold", INK); txt(s[0], M + P, yy); } });
          wrap(s[1], IW, 9.5).forEach(function (l) { rows.push({ h: lh(9.5), d: function (yy) { font(9.5, "normal", INK); txt(l, M + P, yy); } }); });
          rows[rows.length - 1].h += 8;
        });
        /* the head, the question and the three points stay together; the answers may run onto the next page */
        if (y + P + rows[0].h + rows[1].h + rows[2].h > BOT) newPage();
        var segs = [], seg = { top: y, rows: [] }, cy = y + P;
        rows.forEach(function (r, i) {
          var need = r.h + (r.keep && rows[i + 1] ? rows[i + 1].h : 0);
          if (cy + need > BOT && seg.rows.length) { seg.h = cy - seg.top + P - 8; segs.push(seg); newPage(); seg = { top: y, rows: [], more: true }; cy = y + P + 20; }
          seg.rows.push({ r: r, y: cy }); cy += r.h;
        });
        seg.h = cy - seg.top + P - 8; segs.push(seg);
        segs.forEach(function (s, k) {
          doc.setPage(doc.getNumberOfPages() - (segs.length - 1 - k));
          fill(tint(FILL[b])); doc.roundedRect(M, s.top, CW, s.h, 6, 6, "F");
          if (s.more) { font(9, "bold", MUTED); txt("Question " + p.n + ", continued", M + P, s.top + P + 3); }
          s.rows.forEach(function (o) { o.r.d(o.y); });
        });
        doc.setPage(doc.getNumberOfPages());
        y = segs[segs.length - 1].top + segs[segs.length - 1].h + 14;
      });

      /* footer on every page */
      var N = doc.getNumberOfPages();
      for (var pg = 1; pg <= N; pg++) {
        doc.setPage(pg); font(8, "normal", MUTED);
        txt("AI interview practice", M, PH - 30); txt("Page " + pg + " of " + N, PW - M, PH - 30, { align: "right" });
      }
      return doc;
    }

    /* ---------- system design results: report data and the PDF ---------- */
    var SD_DIMS = [["scoping", "Scoping"], ["completeness", "Completeness"], ["design_quality", "Design quality, the deep dives"], ["deliverability", "Deliverability, the why"], ["adaptability", "Adaptability"]];
    var SD_W = { scoping: 0.18, completeness: 0.15, design_quality: 0.30, deliverability: 0.22, adaptability: 0.15 };
    function sdFile(title) {
      var ini = initials(), slugT = String(title || "practice").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(function (w) { return ["a", "an", "the", "for", "of", "and"].indexOf(w) < 0; }).slice(0, 4).join("-");
      return "system-design-" + (slugT || "practice") + (ini ? "-" + ini : "") + ".pdf";
    }
    function clamp100(v) { return Math.max(0, Math.min(100, v | 0)); }
    function sdReport() {
      var x = sd.res || {}, dm = x.dims || {}, w = x.weights || SD_W, cr = x.critics || {};
      function arr(a) { return Array.isArray(a) ? a.map(String).filter(Boolean) : []; }
      function crit(c) { return c && (c.verdict || (c.held || []).length || (c.push || []).length) ? { verdict: String(c.verdict || ""), held: arr(c.held), push: arr(c.push) } : null; }
      var total = clamp100(x.finalScore), mins = typeof x.elapsedMin === "number" ? x.elapsedMin : null, tp = typeof x.timePenalty === "number" ? x.timePenalty : 0;
      var rated = {}; (Array.isArray(x.askedReview) ? x.askedReview : []).forEach(function (r) { if (r && r.n) rated[r.n] = r; });
      var asks = [], clar = sd.clar || [];
      clar.forEach(function (t, i) {
        if (t.role !== "learner") return;
        var r = rated[asks.length + 1];
        asks.push({ q: String(t.text || ""), a: clar[i + 1] && clar[i + 1].role === "client" ? String(clar[i + 1].text || "") : "", score: r ? clamp100(r.score) : null, note: r ? String(r.note || "") : "" });
      });
      var better = (Array.isArray(x.betterQuestions) ? x.betterQuestions : []).filter(function (q) { return q && q.question; }).map(function (q) { return { q: String(q.question), why: String(q.why || "") }; });
      if (!better.length) better = arr(x.questionsYouShouldHaveAsked).map(function (q) { return { q: q, why: "" }; });
      var dr = x.diagramReview && typeof x.diagramReview === "object" ? x.diagramReview : null;
      var per = Array.isArray(x.perFollowup) ? x.perFollowup : [];
      var day = x.date && /^\d{4}-\d\d-\d\d$/.test(x.date) ? new Date(x.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      var away = Math.round((x.awayMs || 0) / 60000), res = x.resumes | 0;
      var title = (sd.sc && sd.sc.title) || x.scenarioTitle || "System design";
      return {
        title: title, total: total, best: !!x.personalBestToday, mastered: !!x.mastered,
        meta: ["System design practice", day, mins != null ? mins + " minute" + (mins === 1 ? "" : "s") + " of design, target " + (x.timeTarget || 20) : "",
          typeof x.sessionMin === "number" ? x.sessionMin + " minute" + (x.sessionMin === 1 ? "" : "s") + " in all, target " + (x.sessionTarget || 45) : "", asks.length + " question" + (asks.length === 1 ? "" : "s") + " to the client"].filter(Boolean).join(" \u00b7 "),
        barLine: x.mastered ? "Clears the " + (x.masteryBar || 75) + " mastery bar. Your best this week is what counts." : "The mastery bar is " + (x.masteryBar || 75) + ". Your best this week is what counts.",
        summary: String(x.summary || ""), strengths: arr(x.topStrengths), focus: arr(x.focusAreas), next: arr(x.actionableItems),
        critics: { systems: crit(cr.systems), fde: crit(cr.fde) },
        diagram: dr && (arr(dr.worked).length || arr(dr.missing).length || arr(dr.addToVisual).length) ? { score: clamp100(dr.score), worked: arr(dr.worked), missing: arr(dr.missing), add: arr(dr.addToVisual) } : null,
        dims: SD_DIMS.map(function (d) { var v = dm[d[0]]; return { label: d[1], score: typeof v === "number" ? clamp100(v) : 0, weight: Math.round((w[d[0]] || 0) * 100) + "% of the score" }; }),
        timeNote: (mins == null ? "" : tp > 0 ? "You ran " + (mins - (x.timeTarget || 20)) + " minutes over the 20-minute design target, so " + tp + " point" + (tp > 1 ? "s were" : " was") + " taken off the total." : "Your design time was on target, so nothing was taken off.") +
          (typeof x.sessionMin !== "number" ? "" : (mins == null ? "" : " ") + "The whole attempt took " + x.sessionMin + " minute" + (x.sessionMin === 1 ? "" : "s") +
            (x.sessionMin <= (x.sessionTarget || 45) ? ", within the 45-minute target." : ", past the 45-minute target. That doesn\u2019t cost points; aim for 45 next time.")),
        adaptNote: String(x.adaptabilityNote || ""),
        fu: (sd.fu || []).map(function (f, i) {
          var r = per[i] && typeof per[i] === "object" ? per[i] : null, ans = String(f.transcript || "");
          return { n: i + 1, question: String(f.question || ""), answer: ans, score: r ? clamp100(r.score) : null,
            worked: r ? String(r.worked || "") : "", improve: r ? String(r.improve || "") : "", model: r ? String(r.strongAnswer || "") : "" };
        }),
        convo: asks, better: better,
        png: sd.png && /^data:image\/png;base64,/.test(sd.png) ? sd.png : null,
        figLine: "As you submitted it" + (mins != null ? ", after " + mins + " minute" + (mins === 1 ? "" : "s") + " of design time" : "") + "." + (res ? " You paused and picked it up again " + (res === 1 ? "once" : res + " times") + ", " + away + " minute" + (away === 1 ? "" : "s") + " away in all, which didn\u2019t count toward the clock." : ""),
        file: sdFile(title)
      };
    }
    function imgSize(src) {
      if (!src) return Promise.resolve(null);
      return new Promise(function (res) { var im = new Image(); im.onload = function () { res({ w: im.naturalWidth, h: im.naturalHeight }); }; im.onerror = function () { res(null); }; im.src = src; });
    }
    function sdPdf(J, R) {
      var doc = new J({ unit: "pt", format: "letter" }), PW = 612, PH = 792, M = 48, CW = PW - 2 * M, BOT = PH - M - 12, y = M;
      var INK = [28, 30, 34], MUTED = [85, 91, 100], LINE = [227, 230, 235], QUIET = [246, 247, 249];
      var FILL = [null, [201, 59, 59], [238, 138, 26], [242, 194, 48], [35, 130, 75], [21, 94, 117]];
      var ON = [null, [255, 255, 255], INK, INK, [255, 255, 255], [255, 255, 255]];
      var BINK = [null, [194, 42, 42], [163, 82, 0], [122, 92, 0], [36, 107, 50], [21, 94, 117]];
      function tint(c) { return c.map(function (v) { return Math.round(v * 0.14 + 255 * 0.86); }); }
      function font(sz, st, col) { doc.setFont("helvetica", st || "normal"); doc.setFontSize(sz); doc.setTextColor(col[0], col[1], col[2]); }
      function wrap(t, w, sz, st) { font(sz, st, INK); return doc.splitTextToSize(pdfText(t), w); }
      function lh(sz) { return Math.round(sz * 1.4); }
      function txt(t, x, yy, opt) { doc.text(t, x, yy, Object.assign({ baseline: "top" }, opt || {})); }
      function fill(c) { doc.setFillColor(c[0], c[1], c[2]); }
      function newPage() { doc.addPage(); y = M; }
      function room(h) { if (y + h > BOT) newPage(); }
      function heading(t, sz) { room(lh(sz) + 30); font(sz, "bold", INK); txt(pdfText(t), M, y); y += lh(sz) + 6; }
      function para(t, w, x, sz, col, st) { wrap(t, w, sz || 10, st).forEach(function (l) { room(lh(sz || 10)); font(sz || 10, st || "normal", col || INK); txt(l, x == null ? M : x, y); y += lh(sz || 10); }); }
      function bulletsH(a, w) { var h = 0; (a.length ? a : ["None this time."]).forEach(function (t) { h += wrap(t, w - 12, 10).length * lh(10) + 3; }); return h; }
      function bullets(a, x, yy, w) {
        (a.length ? a : ["None this time."]).forEach(function (t) {
          var ls2 = wrap(t, w - 12, 10); fill(INK); doc.circle(x + 3, yy + 6, 1.6, "F");
          font(10, "normal", INK); ls2.forEach(function (l, i) { txt(l, x + 12, yy + i * lh(10)); });
          yy += ls2.length * lh(10) + 3;
        });
        return yy;
      }
      function badgeW(sc) { font(8.5, "bold", INK); return doc.getTextWidth(String(sc)) + 4 + doc.getTextWidth(pdfText(BANDS[band(sc)])) + 14; }
      function badge(sc, xr, yy) {
        var b = band(sc), lab = pdfText(BANDS[b]), w = badgeW(sc), x = xr - w;
        fill(FILL[b]); doc.roundedRect(x, yy, w, 15, 7.5, 7.5, "F");
        font(8.5, "bold", ON[b]); txt(String(sc), x + 7, yy + 3.5);
        font(8.5, "normal", ON[b]); txt(lab, x + 7 + doc.getTextWidth(String(sc)) + 4, yy + 3.5);
        return w;
      }
      /* a tinted card that may break across pages: rows first, then the fill drawn behind each page's part */
      function card(rows, tone) {
        var P = 12, segs = [], seg = { top: y, rows: [] }, cy = y + P;
        rows.forEach(function (r) {
          if (cy + r.h > BOT && seg.rows.length) { seg.h = cy - seg.top + P - 6; segs.push(seg); newPage(); seg = { top: y, rows: [] }; cy = y + P; }
          seg.rows.push({ r: r, y: cy }); cy += r.h;
        });
        seg.h = cy - seg.top + P - 6; segs.push(seg);
        segs.forEach(function (sg, k) {
          doc.setPage(doc.getNumberOfPages() - (segs.length - 1 - k));
          fill(tone); doc.roundedRect(M, sg.top, CW, sg.h, 6, 6, "F");
          sg.rows.forEach(function (o) { o.r.d(o.y); });
        });
        doc.setPage(doc.getNumberOfPages());
        y = segs[segs.length - 1].top + segs[segs.length - 1].h + 12;
      }
      function textRows(rows, t, x, w, sz, st, col) { wrap(t, w, sz, st).forEach(function (l) { rows.push({ h: lh(sz), d: function (yy) { font(sz, st || "normal", col || INK); txt(l, x, yy); } }); }); }
      doc.setProperties({ title: "System design practice", subject: R.meta, creator: "FDE program" });

      /* page 1: the scenario, score with band and bar, summary, then a 2x2 and scores by area */
      wrap(R.title, CW, 20, "bold").forEach(function (l) { font(20, "bold", INK); txt(l, M, y); y += 26; }); y += 2;
      wrap(R.meta, CW, 10).forEach(function (l) { font(10, "normal", MUTED); txt(l, M, y); y += 14; }); y += 12;
      var tb = band(R.total), top = y, LW = 200;
      font(40, "bold", BINK[tb]); txt(String(R.total), M, y);
      var sw = doc.getTextWidth(String(R.total)); font(12, "normal", MUTED); txt("/ 100", M + sw + 6, y + 24); y += 50;
      font(14, "bold", BINK[tb]); txt(BANDS[tb], M, y); y += 20;
      if (R.best) { font(9.5, "normal", MUTED); txt("Personal best today", M, y); y += 16; }
      var filled = Math.max(1, Math.floor(R.total / 10)), segW = (LW - 9 * 3) / 10;
      for (var i = 1; i <= 10; i++) { fill(i <= filled ? FILL[bandOfStep(i)] : LINE); doc.roundedRect(M + (i - 1) * (segW + 3), y, segW, 7, 2, 2, "F"); }
      y += 14; font(8, "normal", MUTED);
      doc.splitTextToSize("0-29 Significant gaps, 30-59 Developing, 60-69 Benchmark, 70-89 Strong, 90+ Client-ready", LW).forEach(function (l) { txt(l, M, y); y += 11; });
      wrap(R.barLine, LW, 8).forEach(function (l) { font(8, "normal", MUTED); txt(l, M, y); y += 11; });
      var leftEnd = y, rx = M + LW + 28, RW = CW - LW - 28; y = top;
      font(12, "bold", INK); txt("Summary", rx, y); y += 18;
      wrap(R.summary || "No summary came back for this attempt.", RW, 10.5).forEach(function (l) { font(10.5, "normal", INK); txt(l, rx, y); y += lh(10.5); });
      y = Math.max(y, leftEnd) + 22;
      var TW3 = (CW - 2 * 22) / 3, cols3 = [["Strengths", R.strengths], ["Focus areas", R.focus], ["Next time", R.next]];
      room(18 + Math.max.apply(null, cols3.map(function (c) { return bulletsH(c[1], TW3); })));
      var ends3 = cols3.map(function (c, k) { var x = M + k * (TW3 + 22); font(12, "bold", INK); txt(c[0], x, y); return bullets(c[1], x, y + 18, TW3); });
      y = Math.max.apply(null, ends3) + 18;
      room(18 + R.dims.length * 26 + 20);
      font(12, "bold", INK); txt("Scores by area", M, y); y += 18;
      R.dims.forEach(function (d) {
        var b = band(d.score); fill(tint(FILL[b])); doc.roundedRect(M, y, CW, 22, 5, 5, "F");
        font(9, "bold", INK); txt(pdfText(d.label), M + 8, y + 7);
        var lw = doc.getTextWidth(pdfText(d.label)); font(9, "normal", MUTED); txt(pdfText(" \u00b7 " + d.weight), M + 8 + lw, y + 7);
        badge(d.score, M + CW - 6, y + 3.5); y += 26;
      });
      y += 6;
      if (R.timeNote) para(R.timeNote, CW, M, 9, MUTED);

      /* page 2: the diagram with its review, then the two critics */
      newPage();
      font(16, "bold", INK); txt("Your design", M, y);
      if (R.diagram) badge(R.diagram.score, M + CW, y + 2);
      y += 26;
      if (R.png && R.imgDims && R.imgDims.w && R.imgDims.h) {
        var iw = CW - 16, ih = iw * R.imgDims.h / R.imgDims.w, MAXH = 330;
        if (ih > MAXH) { ih = MAXH; iw = ih * R.imgDims.w / R.imgDims.h; }
        doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.roundedRect(M, y, CW, ih + 16, 6, 6, "S");
        doc.addImage(R.png, "PNG", M + (CW - iw) / 2, y + 8, iw, ih); y += ih + 24;
        para(R.figLine, CW, M, 9, MUTED);
      } else para("No diagram was drawn for this attempt.", CW, M, 10, MUTED);
      y += 10;
      if (R.diagram) {
        var cols = [["What works", R.diagram.worked], ["What's missing", R.diagram.missing], ["To make it clearer, add", R.diagram.add]], TW = (CW - 2 * 18) / 3;
        var dh = 18 + Math.max.apply(null, cols.map(function (c) { return bulletsH(c[1], TW); }));
        room(dh);
        var ends = cols.map(function (c, k) { var x = M + k * (TW + 18); font(10.5, "bold", INK); txt(pdfText(c[0]), x, y); return bullets(c[1], x, y + 17, TW); });
        y = Math.max.apply(null, ends) + 16;
      }
      var cw2 = (CW - 24) / 2;
      function critH(c) { return 20 + (c ? wrap(c.verdict, cw2 - 24, 10.5).length * lh(10.5) + 8 + 16 + bulletsH(c.held, cw2 - 24) + 8 + 16 + bulletsH(c.push, cw2 - 24) : 30) + 12; }
      var ch = Math.max(critH(R.critics.systems), critH(R.critics.fde));
      room(ch + lh(14) + 6); /* keep the heading with the two critic boxes */
      heading("What the two critics said", 14);
      [["Systems design expert", R.critics.systems], ["Senior FDE", R.critics.fde]].forEach(function (c, k) {
        var x = M + k * (cw2 + 24), yy = y + 12, w2 = cw2 - 24;
        fill(QUIET); doc.roundedRect(x, y, cw2, ch, 8, 8, "F");
        font(11.5, "bold", INK); txt(c[0], x + 12, yy); yy += 20;
        if (!c[1]) { font(10, "normal", MUTED); txt("No separate notes for this attempt.", x + 12, yy); return; }
        wrap(c[1].verdict, w2, 10.5).forEach(function (l) { font(10.5, "normal", INK); txt(l, x + 12, yy); yy += lh(10.5); }); yy += 8;
        font(9, "bold", INK); txt("What held up", x + 12, yy); yy += 16; yy = bullets(c[1].held, x + 12, yy, w2) + 8;
        font(9, "bold", INK); txt("What they'd push on", x + 12, yy); yy += 16; bullets(c[1].push, x + 12, yy, w2);
      });
      y += ch + 22;

      /* the follow-ups: a card each, rated like the AI interview's questions */
      room(160);
      font(16, "bold", INK); txt("The follow-ups", M, y); y += 26;
      if (R.adaptNote) { para(R.adaptNote, CW, M, 10.5); y += 8; }
      var IW = CW - 24, HW = (IW - 16) / 2;
      R.fu.forEach(function (f) {
        var b = f.score == null ? 0 : band(f.score), rows = [];
        rows.push({ h: 20, d: function (yy) { font(9, "bold", MUTED); txt("Follow-up " + f.n + " of " + R.fu.length, M + 12, yy + 3); if (f.score != null) badge(f.score, M + CW - 12, yy); } });
        textRows(rows, f.question, M + 12, IW, 10.5, "bold"); rows[rows.length - 1].h += 6;
        if (f.worked || f.improve) {
          var lw = wrap(f.worked || "-", HW, 9.5), rw = wrap(f.improve || "-", HW, 9.5);
          rows.push({ h: 14 + Math.max(lw.length, rw.length) * lh(9.5) + 8, d: function (yy) {
            font(9, "bold", b ? BINK[b] : INK); txt("What worked", M + 12, yy); txt("To improve", M + 12 + HW + 16, yy);
            font(9.5, "normal", INK); lw.forEach(function (l, i) { txt(l, M + 12, yy + 14 + i * lh(9.5)); }); rw.forEach(function (l, i) { txt(l, M + 12 + HW + 16, yy + 14 + i * lh(9.5)); });
          } });
        }
        rows.push({ h: 15, d: function (yy) { font(9, "bold", INK); txt("Your answer", M + 12, yy); } });
        textRows(rows, f.answer || "Not answered.", M + 12, IW, 9.5); rows[rows.length - 1].h += 6;
        if (f.model) {
          rows.push({ h: 15, d: function (yy) { font(9, "bold", INK); txt("A strong answer", M + 12, yy); } });
          textRows(rows, f.model, M + 12, IW, 9.5);
        }
        room(60); card(rows, b ? tint(FILL[b]) : QUIET);
      });
      if (!R.fu.length) para("No follow-ups this time.", CW, M, 10, MUTED);

      /* scoping: each question rated, then the ones that would have added more */
      y += 10; heading("Scoping with the client", 14);
      if (!R.convo.length) para("You didn't ask the client anything before designing. Scoping is a fifth of the score.", CW, M, 10, MUTED);
      R.convo.forEach(function (t, k) {
        var rows = [], b = t.score == null ? 0 : band(t.score);
        rows.push({ h: 18, d: function (yy) { font(9, "bold", MUTED); txt("Question " + (k + 1), M + 12, yy + 3); if (t.score != null) badge(t.score, M + CW - 12, yy); } });
        textRows(rows, t.q, M + 12, IW, 10, "bold");
        if (t.a) textRows(rows, "Client: " + t.a, M + 12, IW, 9.5, "normal", MUTED);
        if (t.note) textRows(rows, t.note, M + 12, IW, 9.5);
        room(50); card(rows, b ? tint(FILL[b]) : QUIET);
      });
      if (R.better.length) {
        var bh = lh(12) + 12 + R.better.reduce(function (h, q) { return h + wrap(q.q, CW, 10, "bold").length * lh(10) + (q.why ? wrap(q.why, CW - 14, 9.5).length * lh(9.5) : 0) + 6; }, 0);
        if (bh < BOT - M) room(bh); /* keep the list together when it fits on one page */
        y += 6; heading("Questions that would have added more value", 12);
        R.better.forEach(function (q, k) { room(30); para((k + 1) + ". " + q.q, CW, M, 10, INK, "bold"); if (q.why) para(q.why, CW - 14, M + 14, 9.5, MUTED); y += 6; });
      }

      var N = doc.getNumberOfPages();
      for (var pg = 1; pg <= N; pg++) {
        doc.setPage(pg); font(8, "normal", MUTED);
        txt("System design practice", M, PH - 30); txt("Page " + pg + " of " + N, PW - M, PH - 30, { align: "right" });
      }
      return doc;
    }

    var RENDER = {
      lobby: function (el) {
        var L = live(), code = L ? L.code() : "", block = "";
        el.innerHTML = '<h2 id="iv-lobby-h">Customize your interview</h2><p class="pr-hint" id="ivp-sess" role="status"></p>' +
          '<div class="ivp-split"><div class="iv-panel ivp-col"><fieldset class="iv-fs"><legend><h3>Weeks</h3></legend>' +
          '<p class="pr-hint" id="ivp-weeks-h">Pick one, or several to mix their questions in one interview.</p>' +
          '<div class="ivp-weeks" id="ivp-weeks" aria-describedby="ivp-weeks-h">' + W.map(weekChip).join("") + "</div>" +
          '<div class="ivp-tip" id="ivp-tip" role="tooltip" hidden></div><p class="pr-hint">Later weeks open as your cohort reaches them.</p></fieldset>' +
          '<h4 id="ivp-topics-h">What the questions cover</h4><ul class="ivp-topics" id="ivp-topics" aria-labelledby="ivp-topics-h" aria-live="polite"></ul></div>' +
          '<div class="iv-panel ivp-col"><h3>Settings</h3>' +
          '<button type="button" class="mode-switch ivp-sw" id="ivp-cum" role="switch" aria-checked="' + iv.cum + '" aria-describedby="ivp-cum-h"><span class="mode-track" aria-hidden="true"><span class="mode-thumb"></span></span>Cumulative</button>' +
          '<p class="pr-hint ivp-sw-h" id="ivp-cum-h">Also draw from earlier weeks\u2019 material.</p>' +
          '<button type="button" class="mode-switch ivp-sw" id="ivp-tts" role="switch" aria-checked="' + !!tts + '"><span class="mode-track" aria-hidden="true"><span class="mode-thumb"></span></span>Read each question aloud</button>' +
          '<div class="pr-field ivp-count"><label for="ivp-count">Questions <b class="num" id="ivp-count-v"></b></label><input type="range" class="iv-slider" id="ivp-count" min="10" max="20" step="1" aria-describedby="ivp-count-h"><p class="pr-hint ivp-ends" id="ivp-count-h" aria-hidden="true"><span>10</span><span>20</span></p></div>' +
          '<p class="iv-est"><span class="pr-hint">Est. time</span><b class="num" id="ivp-est"></b><span class="pr-hint">About 2 minutes a question.</span></p></div></div>' +
          '<p class="iv-row"><button type="button" class="btn btn-quiet" data-show="arena">Back</button><button type="button" class="btn btn-primary" id="iv-start">Start interview</button></p>' +
          '<p class="pr-hint" id="ivp-why" role="status"></p>' +
          '<div class="iv-panel"><h3>How it works</h3><ol class="iv-how">' + PR.how.map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ol></div>";
        var sess = $("#ivp-sess", el), startBtn = $("#iv-start", el), why = $("#ivp-why", el), weeksEl = $("#ivp-weeks", el);
        function sync() {
          var any = iv.weeks.length > 0, out = !iv.practice && iv.left === 0;
          iv.count = Math.max(10, Math.min(20, iv.count));
          $("#ivp-count", el).value = iv.count;
          $("#ivp-count-v", el).textContent = iv.count;
          $("#ivp-est", el).textContent = iv.count * 2 + " min";
          var tl = $("#ivp-topics", el); tl.textContent = "";
          iv.weeks.forEach(function (n) {
            var wk = W[n - 1] || { days: [] }, li = document.createElement("li"), b = document.createElement("b");
            b.textContent = "Week " + n + ": "; li.appendChild(b);
            li.appendChild(document.createTextNode(wk.days.map(function (d) { return d.t; }).join(", ") + "."));
            tl.appendChild(li);
          });
          var g = document.createElement("li");
          g.textContent = any ? "Every run also has a few general questions about how you work with clients and teams." : "Pick a week to see what it covers.";
          tl.appendChild(g);
          startBtn.disabled = !!block || !any || out;
          why.textContent = block ? "" : !any ? "Pick at least one week to start." : out ? "You\u2019ve used today\u2019s interviews. Back tomorrow." : "";
        }
        function stop(t) { block = t; sess.textContent = t; sync(); }
        if (!L) stop("Interviews aren\u2019t available right now. Try again later.");
        else if (!code) stop("Sign in to take a scored interview.");
        else L.post("/session", { passcode: code }).then(function (r) {
          var d = r.data || {};
          if (!r.ok || !d.ok) { if (d.error === "bad_passcode") stop("Your sign-in wasn\u2019t recognized. Log out and sign in again."); return; }
          iv.practice = !!d.practice;
          iv.left = d.practice ? null : d.attemptsRemaining | 0;
          sess.textContent = d.practice ? "Practice account: no daily limit." : leftText(iv.left);
          paintLeft(); sync();
        }, function () { /* the lobby still works; start reports any problem */ });
        el.oninput = function (e) { if (e.target.id === "ivp-count") { iv.count = +e.target.value; sync(); } };
        el.onclick = function (e) {
          var c = e.target.closest("[data-week]"), s = e.target.closest(".ivp-sw");
          if (c) {
            if (c.getAttribute("aria-disabled")) { tipShow(c, true); clearTimeout(tip.auto); tip.auto = setTimeout(tipHide, 2500); return; }
            var n = +c.getAttribute("data-week"), k = iv.weeks.indexOf(n);
            if (k >= 0) iv.weeks.splice(k, 1); else iv.weeks.push(n);
            iv.weeks.sort(function (a, z) { return a - z; });
            c.setAttribute("aria-pressed", String(k < 0));
            sync(); return;
          }
          if (s) {
            var on = s.getAttribute("aria-checked") !== "true"; s.setAttribute("aria-checked", String(on));
            if (s.id === "ivp-cum") iv.cum = on;
            else { tts = on; save("iv-tts", tts); if (!tts) hush(); }
            return;
          }
          if (e.target.id === "iv-start" && !startBtn.disabled) {
            startBtn.disabled = true; why.textContent = "Starting\u2026";
            startRun(function (t) { why.textContent = t; sync(); why.textContent = t; });
          }
        };
        /* Week tooltip: the week's title and its five lessons, locked weeks included. On a fine pointer it waits
           400 ms the first time, then moves chip to chip with no wait; keyboard focus shows it at once; Escape
           closes it; a tap on a locked week shows it for 2.5 s. */
        var tipEl = $("#ivp-tip", el);
        tip = { el: tipEl, cur: null, wait: 0, hide: 0, auto: 0, warm: false, cool: 0 };
        if (FINE) {
          weeksEl.addEventListener("pointerover", function (e) { var c = e.target.closest("[data-week]"); if (c) tipShow(c); });
          weeksEl.addEventListener("pointerout", function (e) { var c = e.target.closest("[data-week]"); if (c && !c.contains(e.relatedTarget)) tipHide(); });
          tipEl.addEventListener("pointerenter", function () { clearTimeout(tip.hide); clearTimeout(tip.auto); });
          tipEl.addEventListener("pointerleave", function () { tipHide(); });
        }
        weeksEl.addEventListener("focusin", function (e) { var c = e.target.closest("[data-week]"), kb = true; try { kb = c && c.matches(":focus-visible"); } catch (x) { kb = true; } if (c && kb) tipShow(c, true); });
        weeksEl.addEventListener("focusout", function () { tipHide(true); });
        sync();
      },
      question: function (el) {
        var n = iv.qs.length, i = iv.qi, q = iv.qs[i] || {}, canSay = !!(STT && STT.tts && STT.tts.supported()), where = "Question " + (i + 1) + " of " + n + weekUnlessInTitle(q.week);
        el.innerHTML = '<div class="ivq"><div class="ivd"><div class="ivq-top"><p class="ivd-t">' + esc(runTitle()) + '</p><ol class="ivq-strip" aria-label="' + n + " question" + (n === 1 ? "" : "s") + '">' +
          Array.from({ length: n }, function (_, j) { return "<li" + (j < i ? " data-done" : j === i ? ' aria-current="step"' : "") + '><span class="vh">Question </span>' + (j + 1) + '<span class="vh">' + (j < i ? ", answered" : j === i ? ", you\u2019re here" : ", to come") + "</span></li>"; }).join("") + "</ol></div>" +
          bars(13) + '<div class="ivq-ask"><p aria-hidden="true">' + where + '</p><h2 id="iv-q-h"><span class="vh">' + where + ". </span>" + esc(q.prompt || "") + "</h2></div>" +
          (canSay ? '<button type="button" class="btn" id="iv-say"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>Read it aloud</button>' : "") +
          '</div><div class="ivq-you" id="iv-ans-box"></div></div>';
        var again = $("#iv-say", el); if (again) again.onclick = function () { STT.tts.speak(q.prompt, true); };
        speak(q.prompt);
        if (canSay) talk = setInterval(function () { $(".ivd .ivq-bars", el).toggleAttribute("data-on", window.speechSynthesis.speaking); }, 250);
        answerBox($("#iv-ans-box", el), 120000, i + 1 < n ? "Submit answer" : "Submit and finish", function (text, dl) {
          hush();
          var r = { q: q, text: text, delivery: dl, fb: undefined };
          iv.recs.push(r);
          iv.queue = iv.queue.then(function () { return judge(r); }).then(function () { if (iv.graded) iv.graded(); });
          iv.qi++;
          if (iv.qi < n) { show("question"); say("Answer saved. Question " + (iv.qi + 1) + "."); } else show("scoring");
        }, true);
      },
      /* The waits after the last answer. Each stage is read from the calls themselves: the answers still being
         graded, then the one call for the overall score. Nothing here runs on a timer. */
      scoring: function (el) {
        var n = iv.recs.length, end = "", told = "", names = ["Grade your answers", "Work out your overall score", "Show your results"];
        el.innerHTML = '<div class="ivq ivw"><div class="ivd"><h2 id="iv-s-h"></h2><p id="iv-s-msg"></p>' +
          '<div class="ivw-cells" aria-hidden="true">' + new Array(n + 1).join("<i></i>") + "</div>" +
          '<p id="iv-s-retry" hidden><button type="button" class="btn ivd-on">Try again</button></p></div>' +
          '<div class="ivq-you"><ol class="ivw-steps">' + names.map(function (t, i) {
            return '<li><span class="ivw-n" aria-hidden="true"><b>' + (i + 1) + "</b>" + icon("worked") + "<b>!</b></span><span>" + t + (i ? "" : ' <b class="num" id="ivp-s-prog"></b>') + '</span><span class="vh"></span></li>';
          }).join("") + "</ol></div></div>";
        var steps = $(".ivw-steps", el).children, cells = $(".ivw-cells", el).children, head = $("#iv-s-h", el), msg = $("#iv-s-msg", el), retry = $("#iv-s-retry", el);
        function paint() {
          var left = iv.recs.filter(function (r) { return r.fb === undefined; }).length, failed = iv.recs.filter(function (r) { return r.fb === null; }).length;
          var v = waitView(left, failed, iv.recs.filter(function (r) { return r.fb === null && r.late; }).length, n, end), now = iv.recs.findIndex(function (r) { return r.fb === undefined; });
          iv.recs.forEach(function (r, i) { cells[i].toggleAttribute("data-done", !!r.fb); cells[i].toggleAttribute("data-now", i === now); });
          v.steps.forEach(function (st, i) {
            steps[i].setAttribute("data-st", st); steps[i].lastChild.textContent = { done: ", done", next: "", bad: ", failed", now: ", in progress" }[st];
          });
          $("#ivp-s-prog", el).textContent = n - left - failed + " of " + n;
          head.textContent = v.head; msg.textContent = v.line;
          var stage = v.steps.join();
          if (stage !== told) say(told ? v.head + ". " + v.line : v.line); // a new stage is spoken, a new count isn't
          told = stage;
        }
        iv.graded = paint;
        function finish() {
          retry.hidden = true;
          iv.queue.then(function () {
            end = ""; paint();
            return askFinish();
          }).then(function (r) {
            if (!r.ok || !r.data || !r.data.ok) throw new Error("finish");
            took(r.data); show("results"); say("Your results are ready." + (iv.rep.state === "pending" ? " Your score is pending." : ""));
          }).catch(function () { end = "failed"; paint(); retry.hidden = false; $("button", retry).focus(); });
        }
        $("button", retry).onclick = function () { finish(); head.focus(); };
        paint(); finish();
      },
      /* Results: the score, one row per answer, and the feedback for the row that is pressed. Save as PDF draws
         the whole report into a file on this device (pdfReport below). Nothing here is stored. keep is set when a
         check for a late grade draws it again: the row that was open and what had the focus. */
      results: function (el, keep) {
        var R = iv.rep = report(), per = R.per, tb = band(R.total), FROM = [0, 0, 30, 60, 70, 90], checking = R.state === "pending" && !iv.gone;
        var got = per.filter(function (p) { return p.status === "ok"; }).map(function (p) { return p.score; }), low = Math.min.apply(null, got), some = got.length > 1 && Math.max.apply(null, got) > low;
        function find(f) { return per.findIndex(f); }
        var first = find(function (p) { return p.status === "pending"; });
        if (first < 0) first = find(function (p) { return p.status !== "ok"; });
        if (first < 0) first = Math.max(0, find(function (p) { return p.score === low; }));
        if (keep) first = keep.open;
        function list(a) { return a.length ? "<ul>" + a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : "<p>None this time.</p>"; }
        function mark(p) { return p.status === "ok" ? p.score + ", " + p.badge : p.badge.toLowerCase(); }
        function name(p) { return "Question " + p.n + weekUnlessInTitle(p.week) + ", " + mark(p); }
        el.innerHTML = '<div class="ivr"><header class="ivr-head"><h2 id="iv-r-h">' + esc(R.title) + "</h2><p>" + esc(R.when) + '</p><p id="ivp-dl-h" role="status">Downloads ' + esc(R.file) + '</p><button type="button" class="btn" id="iv-dl">Save as PDF</button></header>' +
          (R.gapNote ? '<p class="ivr-gap">' + esc(R.gapNote) + "</p>" : "") +
          '<div class="ivr-cols"><section class="ivd" aria-labelledby="ivr-band"><h3 id="ivr-band" tabindex="-1">' + (R.head || BANDS[tb]) + "</h3>" +
          (R.state !== "scored" ? '<p class="ivr-sum">' + esc(R.why) + "</p>" :
            '<p class="ivr-score"><b class="num">' + R.total + "</b> of 100</p>" +
            "<p>" + (R.best ? "Your best today. " : "") + BANDS[tb] + (tb < 5 ? " is " + FROM[tb] + " to " + (FROM[tb + 1] - 1) + ". " + BANDS[tb + 1] + " starts at " + FROM[tb + 1] + "." : " starts at 90, the top band.") + "</p>" +
            '<p class="ivr-sum">' + esc(R.summary || "No summary came back for this run.") + "</p>" +
            "<h4>Strengths</h4>" + list(R.strengths) + "<h4>Focus areas</h4>" + list(R.focus) + "<h4>Delivery and soft skills</h4><p>" + esc(R.soft || "Not rated this time.") + "</p>") +
          (checking ? '<div class="ivq-acts"><button type="button" class="btn ivd-on" id="ivr-check">Check for my score</button></div><p class="ivr-sum" id="ivr-check-msg"></p>' +
            "<p>Grading is tried again about 5 minutes, 35 minutes, 3.5 hours and 15.5 hours after you answered. Check after one of those, and at least every 6 hours: after that the score can\u2019t be fetched here.</p>" : "") +
          '<p class="ivr-keep">' + (checking ? "Keep this page open. Leaving it or starting another run loses this report, and you can\u2019t check the score anywhere else. A PDF saved now says the score is pending." : "This isn\u2019t saved. Save the PDF before you leave.") + (iv.practice ? "" : " " + leftText(iv.left)) + "</p>" +
          '<div class="ivq-acts"><button type="button" class="btn' + (checking ? "" : " ivd-on") + '" id="ivp-again"' + (!iv.practice && iv.left === 0 ? " disabled" : "") + ">Run again with " + (iv.runWeeks.length > 1 ? "these weeks" : "this week") + "</button>" +
          '<button type="button" class="btn" data-show="lobby">Change weeks</button></div><p id="ivp-dock-msg" role="status"></p></section>' +
          '<section class="ivr-card" aria-labelledby="ivr-ans"><h3 id="ivr-ans">Your ' + per.length + " answer" + (per.length === 1 ? "" : "s") + '</h3><ol class="ivr-rows">' + per.map(function (p, i) {
            return '<li><button type="button" data-q="' + i + '" aria-pressed="false"' + (some && p.status === "ok" && p.score === low ? " data-low" : "") + '><span class="ivr-q"><span class="vh">Question </span>' + p.n + ". " + esc(p.prompt) + "</span>" +
              (p.status === "ok" ? '<i aria-hidden="true" style="--w: ' + p.score / 100 + '"></i><b class="num">' + p.score + '<span class="vh">, ' + p.badge + "</span></b>" : "<b>" + p.badge + "</b>") + "</button></li>";
          }).join("") + '</ol><p class="pr-hint">' + (some ? "Orange is your lowest" + (checking ? " so far. " : ". ") : "") + "Press one to read its feedback.</p>" +
          "<h3>By week</h3>" + (R.byWeek.length ? "<ul>" + R.byWeek.map(function (w) { return "<li>" + esc(w.label) + ": <b>" + (w.word || w.avg + ", " + BANDS[band(w.avg)]) + "</b></li>"; }).join("") + "</ul>" : '<p class="pr-hint">Not available for this run.</p>') + "</section>" +
          '<section class="ivr-card" id="ivr-one" aria-labelledby="ivr-one-h"></section></div></div>';
        var at = first, one = $("#ivr-one", el), dmsg = $("#ivp-dock-msg", el), pmsg = $("#ivp-dl-h", el), rows = $$("[data-q]", el);
        function open(i) {
          var p = per[i]; if (!p) { one.hidden = true; return; }
          at = i;
          rows.forEach(function (b, k) { b.setAttribute("aria-pressed", String(k === i)); });
          one.innerHTML = '<h3 id="ivr-one-h">' + esc(name(p)) + "</h3><p><b>" + esc(p.prompt) + '</b></p><div class="ivr-do"><h4>To improve</h4><p>' + esc(p.improve) + "</p></div>" +
            '<div class="ivr-two"><div><h4>What worked</h4><p>' + esc(p.worked) + "</p></div><div><h4>Delivery</h4><p>" + esc(p.deliv) + "</p></div></div>" +
            '<div class="ivr-said"><h4>Your answer</h4><p>' + esc(p.answer || "Not answered.") + "</p></div>" +
            (p.model ? "<details><summary>Show a strong answer</summary><p>" + esc(p.model) + "</p></details>" : '<p class="pr-hint">There isn\u2019t a strong answer for this question.</p>');
        }
        open(first);
        if (keep) { var had = keep.focus && $(keep.focus, el); (had || $("#ivr-check", el) || $("#ivr-band", el)).focus({ preventScroll: !!had }); }
        // a button that was off while it worked has lost the focus; give it back unless the learner moved on
        function refocus(b) { if (document.activeElement === document.body) b.focus(); }
        $("#iv-dl", el).onclick = function () {
          var b = this; if (b.disabled) return;
          b.disabled = true; pmsg.textContent = "Making your PDF\u2026";
          loadPdf().then(function (J) { pdfReport(J, R).save(R.file); pmsg.textContent = "Saved " + R.file + " to your downloads."; },
            function () { pmsg.textContent = "The PDF didn\u2019t build. Check your connection and try again."; })
            .then(function () { b.disabled = false; refocus(b); });
        };
        $("#ivp-again", el).onclick = function () {
          var b = this; if (b.disabled) return;
          b.disabled = true; dmsg.textContent = "Starting\u2026"; iv.weeks = iv.runWeeks.slice();
          startRun(function (t) { dmsg.textContent = t; b.disabled = !iv.practice && iv.left === 0; refocus(b); });
        };
        /* The late grades are only looked for when the learner asks: the same finish call, then the report again. */
        var check = $("#ivr-check", el), cmsg = $("#ivr-check-msg", el);
        function redraw() {
          var f = document.activeElement, q = f && f.getAttribute("data-q");
          RENDER.results(el, { open: at, focus: q ? '[data-q="' + q + '"]' : f && f.id && f !== check ? "#" + f.id : "" });
        }
        function told(text) {
          var b = $("#ivr-check", el);
          b.disabled = false; $("#ivr-check-msg", el).textContent = text; say(text); refocus(b);
        }
        if (check) check.onclick = function () {
          if (check.disabled) return;
          check.disabled = true; cmsg.textContent = "Checking\u2026";
          askFinish().then(function (r) {
            if (r.status !== 404 && (!r.ok || !r.data || !r.data.ok)) throw new Error("finish");
            if (!check.isConnected) return; // the learner went on to something else
            if (r.status === 404) { iv.gone = true; redraw(); return say(iv.rep.why); }
            took(r.data);
            var N = report();
            if (N.state !== "pending" || N.pending !== R.pending) redraw();
            if (N.state === "pending") told("Not yet. " + stillGrading(N.pending));
            else say(N.state === "scored" ? "Your score is in. " + N.total + " of 100, " + BANDS[band(N.total)] + "." : SETTLED.said);
          }).catch(function () {
            if (check.isConnected) told("That check didn\u2019t go through, so nothing has changed. Try again in a moment.");
          });
        };
        el.onclick = function (e) {
          var b = e.target.closest("[data-q]"); if (!b) return;
          var i = +b.getAttribute("data-q"); open(i);
          if (!window.matchMedia("(max-width: 1099px)").matches) { say(name(per[i]) + ". Its feedback is open."); return; }
          var h = $("#ivr-one-h", one); h.tabIndex = -1; h.focus({ preventScroll: true });
          one.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
        };
      },
      /* System design simulator: scenarios, the client, both critics and the final score come from the program,
         through live.js. The access code goes only in the body of /design/scenarios and /design/start; the rest
         carry the session id. The drawing canvas is Excalidraw, served from this site (assets/vendor/). */
      scen: function (el) {
        var L = live(), code = L ? L.code() : "";
        el.innerHTML = '<h2 id="iv-sc-h">' + esc(trackTitle()) + " scenarios</h2>" + '<p class="iv-lede">' + esc(C.sdScope || "") + "</p>" +
          '<div data-sd-resume hidden></div><p class="pr-hint" id="sd-msg" role="status">Loading scenarios…</p><ul class="iv-cards iv-cards-2 sd-cards" id="sd-list"></ul>' +
          '<p class="iv-row"><button type="button" class="btn btn-quiet" data-show="track">Back</button><button type="button" class="btn btn-quiet" data-show="playbook">Playbook</button></p>';
        var msg = $("#sd-msg", el), list = $("#sd-list", el);
        if (!L) { msg.textContent = "The simulator isn't available right now. Try again later."; return; }
        if (!code) { msg.textContent = "Sign in to run a scored design session."; return; }
        L.post("/design/scenarios", { passcode: code, track: sd.track }).then(function (r) {
          var x = r.data || {};
          if (!r.ok || !x.ok) { msg.textContent = x.error === "bad_passcode" ? "Your sign-in wasn't recognized. Log out and sign in again." : "Couldn't load the scenarios. Go back and pick the track again."; return; }
          var done = {}; (x.completed || []).forEach(function (id) { done[id] = true; });
          var scs = (x.scenarios || []).slice();
          scs.sort(function (a, b) { return (b.id === sd.pick) - (a.id === sd.pick); });
          msg.textContent = scs.length ? "" : "No scenarios for this track yet.";
          list.innerHTML = scs.map(function (s) {
            return '<li class="iv-panel sd-card"><h3>' + esc(s.title || "") + (s.id === sd.pick ? ' <span class="chip">This week’s brief</span>' : "") + (done[s.id] ? ' <span class="chip">Done before</span>' : "") + "</h3>" +
              '<p class="sd-brief-t">' + esc(s.clientBrief || "") + "</p>" + srcLine(s) +
              '<p class="iv-row"><button type="button" class="btn btn-primary" data-sc="' + esc(s.id || "") + '">' + (done[s.id] ? "Practice again" : "Start, about 20 min") + "</button></p></li>";
          }).join("");
        }, function () { msg.textContent = "Couldn't reach the program. Check your connection and go back to try again."; });
        el.onclick = function (e) {
          var b = e.target.closest("[data-sc]"); if (!b || b.disabled) return;
          b.disabled = true; msg.textContent = "Opening the session…";
          L.post("/design/start", { passcode: L.code(), scenarioId: b.getAttribute("data-sc") }).then(function (r) {
            var x = r.data || {};
            if (r.ok && x.ok && x.sessionId) {
              sdSess = { acc: 0, on: 0 };
              sd = { track: sd.track, pick: sd.pick, id: x.sessionId, sc: x.scenario || {}, start: Date.now(), deadline: +x.deadlineAt || Date.now() + 1200000, end: 0, clar: [], scene: null, png: null, explain: "", draft: "", delivery: null, sub: null, fu: [], fi: 0, res: null };
              save(SDKEY, { id: x.sessionId, savedAt: Date.now() }); sdOpen = null;
              show("design"); return;
            }
            b.disabled = false;
            msg.textContent = x.error === "cap_reached" ? "You've used today's System design attempt. Come back tomorrow; your best this week counts."
              : x.error === "bad_passcode" ? "Your sign-in wasn't recognized. Log out and sign in again." : "Couldn't open the session. Try again in a moment.";
          }, function () { b.disabled = false; msg.textContent = "Couldn't reach the program. Try again."; });
        };
      },
      design: function (el) {
        var L = live(), ph = PR.phases.slice(0, 3), s = sd.sc || {};
        el.innerHTML = '<h2 id="iv-d-h">' + esc(s.title || "System Design Simulator") + '</h2><p class="iv-lede">' + esc(C.sdSub || "") + "</p>" +
          '<div class="iv-panel"><div class="iv-phases" aria-hidden="true">' + ph.map(function (p, i) { return '<span class="iv-phase" data-ph="' + i + '"><i></i>' + esc(p[0].replace(/^\d\.\s*/, "")) + ", " + esc(p[2]) + "</span>"; }).join("") + "</div>" +
          '<p class="pr-hint num" id="iv-elapsed" role="timer" aria-live="off"></p><p class="pr-hint num sd-sess" id="sd-sess" aria-live="off"></p></div>' +
          '<div class="iv-design"><div class="sd-canvas" id="sd-canvas" aria-label="Diagram canvas"><p class="pr-hint">Loading the drawing canvas…</p></div>' +
          '<div class="iv-panel iv-panel-flush"><h3>Client brief</h3><p class="sd-brief-t">' + esc(s.clientBrief || "") + "</p>" + srcLine(s) +
          '<p class="pr-hint">' + esc(C.brief1 || "") + '</p><p class="pr-hint">' + esc(C.brief2 || "") + "</p>" +
          '<h3>Clarify with the client</h3><p class="pr-hint">' + esc(C.clarify || "") + '</p><ul class="iv-chatlog" id="iv-clog" aria-label="Your questions and the client’s answers"></ul><p class="pc-typing" id="sd-ctyping"></p>' +
          '<form class="pc-row" id="iv-clar"><label class="sr-only" for="iv-clar-in">Question for the client</label><textarea class="pr-input" id="iv-clar-in" rows="2" maxlength="1000" placeholder="' + esc(C.clarifyPh || "") + '"></textarea>' +
          (STT && STT.supported && STT.supported() ? '<button type="button" class="btn btn-quiet" id="sd-mic" aria-pressed="false">Speak</button>' : "") +
          '<button type="submit" class="btn btn-outline" id="sd-ask">Ask</button></form></div></div>' +
          '<p class="iv-row"><button type="button" class="btn btn-primary" id="sd-done">Done, explain and submit</button><button type="button" class="btn btn-quiet" id="sd-leave">Save and leave for now</button></p>' +
          '<p class="pr-hint">Your place saves as you go. If you leave or your computer stops, come back to the practice page and continue: the clock pauses while you’re away.</p>';
        var log = $("#iv-clog", el), typing = $("#sd-ctyping", el), inp = $("#iv-clar-in", el), ask = $("#sd-ask", el), micBtn = $("#sd-mic", el), mode = "typed", asking = false;
        function drawLog() {
          log.innerHTML = sd.clar.map(function (t) { return t.role === "learner" ? "<li data-me>" + esc(t.text) + "</li>" : "<li>" + esc(t.text) + "</li>"; }).join("");
          log.scrollTop = log.scrollHeight;
        }
        function stopMic() { if (curRec) { try { curRec.stop(); } catch (e) { /* already stopped */ } curRec = null; } if (micBtn) { micBtn.setAttribute("aria-pressed", "false"); micBtn.textContent = "Speak"; } }
        el.onsubmit = function (e) {
          e.preventDefault();
          var q = inp.value.trim(); if (!q || asking) return;
          stopMic(); asking = true; ask.disabled = true;
          sd.clar.push({ role: "learner", text: q }); inp.value = ""; drawLog(); typing.textContent = "The client is typing…";
          L.post("/design/clarify", { sessionId: sd.id, question: q, mode: mode }).then(function (r) {
            var x = r.data || {}; asking = false; ask.disabled = false; mode = "typed"; typing.textContent = "";
            if (r.ok && x.ok) { sd.clar.push({ role: "client", text: String(x.answer || "") }); drawLog(); say("The client answered: " + String(x.answer || "").slice(0, 300)); }
            else { sd.clar.pop(); inp.value = q; drawLog(); typing.textContent = "The client didn't answer. Ask again."; }
          }, function () { asking = false; ask.disabled = false; sd.clar.pop(); inp.value = q; drawLog(); typing.textContent = "Couldn't reach the program. Ask again."; });
        };
        inp.onkeydown = function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); el.onsubmit(e); } };
        if (micBtn) micBtn.onclick = function () {
          if (curRec) { stopMic(); inp.focus(); return; }
          curRec = STT.createRecorder({
            onUpdate: function (t) { inp.value = t.slice(0, 1000); mode = "speech"; },
            onError: function (k) { stopMic(); if (k !== "no-speech" && k !== "aborted") typing.textContent = "Speech capture isn't working in this browser right now, so type your question."; },
            onEnd: function () { curRec = null; if (micBtn) { micBtn.setAttribute("aria-pressed", "false"); micBtn.textContent = "Speak"; } }
          });
          micBtn.setAttribute("aria-pressed", "true"); micBtn.textContent = "Stop";
          try { curRec.start(); } catch (e) { stopMic(); }
        };
        drawLog();
        function flush() { var j = sceneJson(), b = {}; if (j && j.length !== sd.snapLen) { sd.snapLen = j.length; b.sceneJson = j; sd.scene = j; } sdSave(b); }
        sdFlush = flush;
        $("#sd-leave", el).onclick = function () { flush(); sdFlush = null; show("arena"); say("Saved. Continue from the card at the top when you’re back."); };
        $("#sd-done", el).onclick = function () {
          var b = this; b.disabled = true; b.textContent = "Saving your diagram…";
          sd.end = sd.end || Date.now(); sd.scene = sceneJson(); sdFlush = null;
          pngOf().then(function (p) { sd.png = p; sdSave({ phase: "explain", sceneJson: sd.scene, scenePng: p || undefined }); show("explain"); });
        };
        var host = $("#sd-canvas", el);
        loadEx().then(function () { if (el.hidden || sd.ex) return; mountEx(host); }, function () {
          host.innerHTML = '<p class="pr-hint">The drawing canvas didn\'t load. You can still scope with the client and describe your design out loud in the next step.</p>';
        });
        sdTick = setInterval(function () { if (sdFlush) sdFlush(); }, 15000);
        function frame() {
          var ms = Date.now() - sd.start, m = ms / 60000, bounds = [[0, 5], [5, 15], [15, 20]], left = sd.deadline - Date.now();
          $("#iv-elapsed", el).textContent = left >= 0 ? "Design budget: " + clockText(ms) + " of 20:00" : "Over the 20-minute target by " + clockText(-left) + ". Each extra minute costs a point.";
          $$(".iv-phase", el).forEach(function (p, i) {
            var b = bounds[i], f = Math.max(0, Math.min(1, (m - b[0]) / (b[1] - b[0])));
            p.style.setProperty("--p", f.toFixed(3));
            p.toggleAttribute("data-cur", m >= b[0] && (m < b[1] || i === 2));
          });
        }
        frame(); timers.push(setInterval(frame, 1000)); sessTick(el);
      },
      explain: function (el) {
        el.innerHTML = '<h2 id="iv-x-h">Explain your design</h2><p class="iv-lede">' + esc(C.explain || "") + "</p>" + thumb() +
          '<div class="iv-panel"><p class="pr-hint">' + esc(C.explainHint || "") + '</p><p class="pr-hint num sd-sess" id="sd-sess" aria-live="off"></p><div id="iv-x-box"></div></div>';
        sessTick(el);
        var dirty = false;
        sdFlush = function () { if (dirty) { dirty = false; sdSave({ explainDraft: sd.draft || "" }); } };
        sdTick = setInterval(function () { if (sdFlush) sdFlush(); }, 15000);
        answerBox($("#iv-x-box", el), 600000, "Submit design for review", function (t, d) { sd.explain = t.trim(); sd.draft = sd.explain; sd.delivery = d; dirty = true; show("reviewing"); }, false,
          { text: sd.draft || "", max: { w: 1500, c: 10000 }, onInput: function (t) { sd.draft = t; dirty = true; sdKeep({ explainDraft: t }); } });
      },
      /* Between Explain and the follow-ups: the two critics and the drawing review run at the same time on the
         program, so all three show as running together; the follow-up questions come back with them. */
      reviewing: function (el) {
        var L = live();
        sdWait(el, {
          hid: "iv-v-h", title: "Two experts are reviewing your design",
          lede: "They review at the same time, so this takes about as long as the slowest of them. Your design and explanation are saved.",
          steps: ["Design and explanation saved", "Systems design expert is reviewing the architecture", "Senior FDE is reviewing how you’d deliver it to the client", "Your drawing is being reviewed on its own", "Then: your follow-up questions"],
          done: 1, running: 3,
          msg: "The critics are reading your design now.",
          slow: "Still working. A careful review can take a minute or two.",
          doneMsg: "Reviews are in. Opening your follow-up questions.",
          failMsg: "The review didn’t come back. Your design is kept; try again.",
          post: function () { return L.post("/design/submit", { sessionId: sd.id, sceneJson: sd.scene, scenePng: sd.png, explanation: sd.explain, delivery: sd.delivery, designElapsedMs: (sd.end || Date.now()) - sd.start }); },
          done_: function (x) { sd.sub = x; sd.fu = (x.followups || []).map(function (f) { return { question: String((f && f.question) || f || ""), transcript: "", draft: "", delivery: null }; }); sd.fi = 0; show("adapt"); }
        });
      },
      /* After the last follow-up: the answers are scored, then the report is put together from both critics'
         notes, the drawing review and the ratings. */
      dscoring: function (el) {
        var L = live();
        sdWait(el, {
          hid: "iv-d-h", title: "Scoring your follow-ups and building your report",
          lede: "Your answers are saved. This is the last step before your results.",
          steps: ["Follow-up answers saved", "Scoring each follow-up answer", "Adding up your scores by area", "Putting your report together: both critics, your drawing and your questions"],
          done: 1, running: 1,
          msg: "Your follow-up answers are being scored now.",
          slow: "Still working. Scoring each answer can take a minute.",
          doneMsg: "Your report is ready.",
          failMsg: "Your feedback didn’t come back. Your answers are kept; try again.",
          post: function () { return L.post("/design/followup", { sessionId: sd.id, answers: sd.fu, sessionMs: sessMs() }); },
          done_: function (x) { sd.res = x; show("dresults"); }
        });
      },
      adapt: function (el) {
        var n = sd.fu.length, f = sd.fu[sd.fi] || null;
        el.innerHTML = '<h2 id="iv-a-h">Design submitted, one more round</h2><p class="iv-lede">' + esc(C.adaptLede || "") + "</p>" + thumb() +
          '<div class="iv-panel"><h3>Re-think your design (adaptability round)</h3><p class="pr-hint">' + esc(C.adaptHow || "") + " No clock on each answer; about 5 minutes apiece keeps you near 45 in all.</p>" +
          '<p class="pr-hint num sd-sess" id="sd-sess" aria-live="off"></p>' +
          (f ? '<p class="iv-q"><span class="chip">Follow-up ' + (sd.fi + 1) + " of " + n + '</span></p><p class="iv-q-t">' + esc(f.question) + '</p><div id="iv-a-box"></div>' : '<p class="pr-hint">No follow-ups this time.</p><div id="iv-a-box"></div>') +
          '</div>';
        sessTick(el);
        function finish() { show("dscoring"); }
        if (!f) { $("#iv-a-box", el).innerHTML = '<p class="iv-row"><button type="button" class="btn btn-primary">See my feedback</button></p>'; $("#iv-a-box button", el).onclick = finish; return; }
        var dirty = false;
        sdFlush = function () { if (dirty) { dirty = false; sdSave({ followupDrafts: sdDrafts(), fi: sd.fi }); } };
        sdTick = setInterval(function () { if (sdFlush) sdFlush(); }, 15000);
        answerBox($("#iv-a-box", el), 300000, sd.fi < n - 1 ? "Next follow-up" : "Submit and reveal my feedback", function (t, d) {
          f.transcript = t.trim(); f.draft = f.transcript; f.delivery = d; dirty = false;
          if (sd.fi < n - 1) { sd.fi++; sdSave({ followupDrafts: sdDrafts(), fi: sd.fi }); show("adapt"); } else { sdSave({ followupDrafts: sdDrafts(), fi: sd.fi }); sdFlush = null; finish(); }
        }, false, { text: f.draft && !f.transcript ? f.draft : "", max: { w: 750, c: 5000 }, onInput: function (t) { f.draft = t; dirty = true; sdKeep({ followupDrafts: sdDrafts(), fi: sd.fi }); } });
      },
      /* System design results, laid out like the AI interview report: score with band and bar, summary, the
         drawn design beside its review, each critic's own view, a 2x2 of strengths, focus areas, next steps and
         scores by area, a rated card per follow-up, and the scoping chat beside the questions that would have
         added more. The program keeps the report for the trainer; Save as PDF draws the same report (sdPdf). */
      dresults: function (el) {
        var R = sdReport(), tb = band(R.total), filled = Math.max(1, Math.floor(R.total / 10));
        var L = live(); if (L && sd.id) L.post("/design/snapshot", { sessionId: sd.id, seen: true }).then(null, function () {});
        try { localStorage.removeItem("fde-d:pr-" + SDKEY); } catch (e) { /* storage blocked */ }
        function badge(sc, label) { return '<span class="rep-badge" data-band="' + band(sc) + '"><b class="num">' + sc + "</b>" + esc(label || BANDS[band(sc)]) + "</span>"; }
        function list(a, none) { return a.length ? a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") : '<li class="pr-hint">' + esc(none || "None this time.") + "</li>"; }
        function pts(rows) { return '<dl class="sdr-pts">' + rows.map(function (r) { return "<div><dt>" + icon(r[0]) + r[1] + "</dt><dd><ul>" + list(r[2]) + "</ul></dd></div>"; }).join("") + "</dl>"; }
        function critic(c) {
          if (!c.v) return '<article class="sdr-critic"><h4>' + c.who + '</h4><p class="pr-hint">No separate notes from this critic for this attempt.</p></article>';
          return '<article class="sdr-critic"><h4>' + c.who + '</h4><p class="sdr-verdict">' + esc(c.v.verdict || "") + "</p>" +
            pts([["worked", "What held up", c.v.held || []], ["improve", "What they\u2019d push on", c.v.push || []]]) + "</article>";
        }
        function peek(id, k, label, text, n) {
          return { b: '<button type="button" class="rep-peek-b" aria-expanded="false" aria-controls="' + id + "-" + k + '">' + icon(k) + label + "</button>",
            p: '<div class="rep-pop" id="' + id + "-" + k + '" role="region" aria-label="' + label + ", follow-up " + n + '" hidden><h5>' + label + "</h5><p>" + esc(text) + "</p></div>" };
        }
        function fcard(f) {
          var id = "sdr-f-" + f.n, a = peek(id, "answer", "Your answer", f.answer || "Not answered.", f.n), m = f.model ? peek(id, "strong", "A strong answer", f.model, f.n) : null;
          return '<article class="rep-card" id="' + id + '"' + (f.score != null ? ' data-band="' + band(f.score) + '"' : "") + '><div class="rep-card-h"><h4>Follow-up ' + f.n + " of " + R.fu.length + "</h4>" + (f.score != null ? badge(f.score) : "") + "</div>" +
            '<p class="rep-q">' + esc(f.question) + "</p>" +
            (f.worked || f.improve ? '<dl class="rep-pts sdr-two"><div><dt>' + icon("worked") + "What worked</dt><dd>" + esc(f.worked || "Nothing noted.") + "</dd></div><div><dt>" + icon("improve") + "To improve</dt><dd>" + esc(f.improve || "Nothing major.") + "</dd></div></dl>" : "") +
            '<div class="rep-peek">' + a.b + (m ? m.b : "") + "</div>" + a.p + (m ? m.p : "") + "</article>";
        }
        el.innerHTML = '<div class="rep-layout" id="sdr-layout"' + (iv.fold ? " data-fold" : "") + '><article class="rep" aria-labelledby="iv-dr-h">' +
          '<header class="rep-head"><h2 id="iv-dr-h">' + esc(R.title) + '</h2><p class="rep-meta">' + esc(R.meta) + "</p></header>" +
          '<div class="rep-top"><div class="rep-score" data-band="' + tb + '" data-in><p class="rep-big"><b class="num">' + R.total + '</b><span class="rep-of">/ 100</span><span class="rep-band">' + BANDS[tb] + "</span>" +
          (R.best ? '<span class="chip">Personal best today</span>' : "") + "</p>" +
          '<div class="rep-bar" role="img" aria-label="' + R.total + " out of 100, in the " + BANDS[tb] + ' band">' + Array.from({ length: 10 }, function (_, i) { return i < filled ? '<i data-band="' + bandOfStep(i + 1) + '"></i>' : "<i></i>"; }).join("") + "</div>" +
          '<div class="rep-scale" aria-hidden="true">' + BANDS.slice(1).map(function (b, i) { return "<span" + (i + 1 === tb ? ' data-on data-band="' + tb + '"' : "") + ">" + b + "</span>"; }).join("") + "</div>" +
          '<p class="sdr-bar">' + esc(R.barLine) + "</p></div>" +
          '<section class="rep-sec rep-sumsec"><h3>Summary</h3><p class="rep-lead">' + esc(R.summary || "No summary came back for this attempt.") + "</p></section></div>" +
          '<section class="rep-sec"><div class="sdr-head"><h3>Your design</h3>' + (R.diagram ? badge(R.diagram.score) : "") + '</div><div class="sdr-design">' +
          (R.png ? '<figure class="sdr-fig"><button type="button" class="sdr-zoom" id="sdr-zoom" aria-haspopup="dialog" aria-label="Open your diagram full size"><img src="' + R.png + '" alt="Your diagram, as you submitted it"></button>' +
            "<figcaption>" + esc(R.figLine) + "</figcaption></figure>" : '<p class="pr-hint">No diagram was drawn for this attempt.</p>') +
          '<div class="sdr-dreview">' + (R.diagram
            ? pts([["worked", "What works", R.diagram.worked], ["improve", "What\u2019s missing", R.diagram.missing], ["strong", "To make it clearer, add", R.diagram.add]])
            : '<p class="pr-hint">The drawing wasn\u2019t reviewed on its own this time.</p>') + "</div></div></section>" +
          '<section class="rep-sec"><h3>What the two critics said</h3><div class="sdr-critics">' + critic({ who: "Systems design expert", v: R.critics.systems }) + critic({ who: "Senior FDE", v: R.critics.fde }) + "</div></section>" +
          '<div class="sdr-three"><section class="rep-sec"><h3>Strengths</h3><ul class="rep-list">' + list(R.strengths) + "</ul></section>" +
          '<section class="rep-sec"><h3>Focus areas</h3><ul class="rep-list">' + list(R.focus) + "</ul></section>" +
          '<section class="rep-sec"><h3>Next time</h3><ul class="rep-list">' + list(R.next) + "</ul></section></div>" +
          '<section class="rep-sec"><h3>Scores by area</h3><ol class="rep-rows sdr-rows">' + R.dims.map(function (d) {
            return '<li><span data-band="' + band(d.score) + '"><span class="rep-row-t"><b>' + esc(d.label) + '</b><span class="sdr-w"> \u00b7 ' + esc(d.weight) + "</span></span>" + badge(d.score) + "</span></li>";
          }).join("") + "</ol>" + (R.timeNote ? '<p class="rep-note">' + esc(R.timeNote) + "</p>" : "") + "</section>" +
          '<section class="rep-sec rep-notes"><div class="rep-notes-h"><h3>The follow-ups</h3></div>' + (R.adaptNote ? '<p class="rep-lead sdr-adapt">' + esc(R.adaptNote) + "</p>" : "") +
          (R.fu.length ? '<div class="rep-cards">' + R.fu.map(fcard).join("") + "</div>" : '<p class="pr-hint">No follow-ups this time.</p>') + "</section>" +
          '<section class="rep-sec"><h3>Scoping with the client</h3><div class="sdr-scope"><div><h4>Your questions</h4>' + (R.convo.length ? '<ol class="sdr-convo">' + R.convo.map(function (t) {
              return "<li" + (t.score != null ? ' data-band="' + band(t.score) + '"' : "") + '><div class="sdr-qh"><p class="sdr-q">' + esc(t.q) + "</p>" + (t.score != null ? badge(t.score) : "") + "</div>" +
                (t.a ? '<p class="sdr-a">Client: ' + esc(t.a) + "</p>" : "") + (t.note ? '<p class="sdr-note">' + esc(t.note) + "</p>" : "") + "</li>";
            }).join("") + "</ol>" : '<p class="pr-hint">You didn\u2019t ask the client anything before designing. Scoping is a fifth of the score.</p>') +
          "</div><div><h4>Questions that would have added more value</h4>" + (R.better.length ? '<ol class="sdr-better">' + R.better.map(function (q) { return "<li><p>" + esc(q.q) + "</p>" + (q.why ? '<p class="sdr-a">' + esc(q.why) + "</p>" : "") + "</li>"; }).join("") + "</ol>"
            : '<p class="pr-hint">None this time.</p>') + "</div></div></section></article>" +
          '<aside class="rep-dock" aria-labelledby="sdr-dock-h"><div class="rep-dock-in"><div class="rep-dock-top"><h3 id="sdr-dock-h">Your report</h3>' +
          '<button type="button" class="ivp-fold" id="sdr-fold" aria-expanded="' + !iv.fold + '" aria-controls="sdr-dock-body" aria-label="' + (iv.fold ? "Expand" : "Collapse") + '"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg></button></div>' +
          '<div class="rep-dock-body" id="sdr-dock-body"><p class="pr-hint">Your trainer can see this report. Save it as a PDF to keep your own copy.</p>' +
          '<button type="button" class="btn btn-primary" id="sdr-dl">Save as PDF</button><p class="pr-hint rep-dock-h">Downloads ' + esc(R.file) + "</p>" +
          '<button type="button" class="btn btn-outline" data-show="track">Another scenario</button>' +
          '<button type="button" class="btn btn-quiet" data-show="arena">Back to practice</button><p class="pr-hint" id="ivp-dock-msg" role="status"></p></div></div></aside></div>' +
          (R.png ? '<dialog class="sdr-dialog" id="sdr-dialog" aria-label="Your diagram"><img src="' + R.png + '" alt="Your diagram, full size"><form method="dialog"><button class="btn btn-primary" value="close">Close</button></form></dialog>' : "");
        peeked = null;
        var lay = $("#sdr-layout", el), dmsg = $("#ivp-dock-msg", el), dlg = $("#sdr-dialog", el);
        $("#sdr-fold", el).onclick = function () {
          iv.fold = !iv.fold;
          if (iv.fold) lay.setAttribute("data-fold", ""); else lay.removeAttribute("data-fold");
          this.setAttribute("aria-expanded", String(!iv.fold)); this.setAttribute("aria-label", iv.fold ? "Expand" : "Collapse");
        };
        if (dlg) {
          $("#sdr-zoom", el).onclick = function () { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); };
          dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
        }
        $("#sdr-dl", el).onclick = function () {
          var b = this; if (b.disabled) return;
          b.disabled = true; dmsg.textContent = "Making your PDF\u2026";
          Promise.all([loadPdf(), imgSize(R.png)]).then(function (a) { R.imgDims = a[1]; sdPdf(a[0], R).save(R.file); dmsg.textContent = "Saved " + R.file + " to your downloads."; },
            function () { dmsg.textContent = "The PDF didn\u2019t build. Check your connection and try again."; })
            .then(function () { b.disabled = false; });
        };
        el.onclick = function (e) {
          var b = e.target.closest(".rep-peek-b");
          if (b) { if (peeked === b) closePeek(); else openPeek(b); return; }
          if (!e.target.closest(".rep-pop")) closePeek();
        };
      },
      /* Collaborator Chat: the teammate and the grade come from the program, through live.js. The access code goes
         only in the body of /collab/start; message and finish carry the chat's id. */
      collab: function (el) {
        var wk = W[cb.week - 1] || { days: [] }, L = live(), code = L ? L.code() : "";
        el.innerHTML = '<h2 id="iv-c-h">Collaborator Chat</h2><p class="pr-hint" id="cb-sess" role="status"></p>' +
          '<div class="iv-panel"><div class="iv-cols">' +
          '<div class="pr-field"><label for="cb-week">Week</label><select class="pr-input" id="cb-week">' + W.map(function (w) { return '<option value="' + w.w + '"' + (w.w === cb.week ? " selected" : "") + ">Week " + w.w + "</option>"; }).join("") + "</select></div>" +
          '<fieldset class="pr-field iv-fs"><legend class="pr-hint">Days (optional — leave empty for the whole week)</legend><div class="iv-days">' +
          wk.days.map(function (d, i) { return '<button type="button" class="chip" data-cday="' + i + '" aria-pressed="' + (cb.days.indexOf(i) >= 0) + '" title="' + esc(d.t) + '">' + (F.WEEKDAYS || ["Mon", "Tue", "Wed", "Thu", "Fri"])[i] + '<span class="vh">: ' + esc(d.t) + "</span></button>"; }).join("") +
          '</div><p class="pr-hint" id="cb-scope"></p></fieldset></div></div>' +
          '<div class="iv-panel"><h3>How it works</h3><ol class="iv-how">' + PR.collabHow.map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ol></div>" +
          '<p class="iv-row"><button type="button" class="btn btn-quiet" data-show="arena">Back</button><button type="button" class="btn btn-primary" id="cb-start">Start the chat</button></p><p class="pr-hint" id="cb-msg" role="status"></p>';
        var sess = $("#cb-sess", el), startBtn = $("#cb-start", el), msg = $("#cb-msg", el);
        if (!L) { sess.textContent = "The chat isn't available right now. Try again later."; startBtn.disabled = true; }
        else if (!code) { sess.textContent = "Sign in to start a scored chat."; startBtn.disabled = true; }
        function scope() {
          $("#cb-scope", el).textContent = cb.days.length
            ? cb.days.length + " day" + (cb.days.length > 1 ? "s" : "") + " selected. Your teammate's mix-up comes from this material."
            : "Whole week. Your teammate's mix-up can come from anywhere this week.";
        }
        scope();
        el.onchange = function (e) { if (e.target.id === "cb-week") { cb.week = +e.target.value; cb.days = []; RENDER.collab(el); $("#cb-week", el).focus(); } };
        el.oninput = null;
        el.onclick = function (e) {
          var d = e.target.closest("[data-cday]");
          if (d) { var i = +d.getAttribute("data-cday"), k = cb.days.indexOf(i); if (k >= 0) cb.days.splice(k, 1); else cb.days.push(i); d.setAttribute("aria-pressed", String(k < 0)); scope(); }
          if (e.target.id === "cb-start" && !startBtn.disabled) begin();
        };
        function begin() {
          var sel = cb.days.length ? cb.days.slice().sort() : wk.days.map(function (_, i) { return i; });
          startBtn.disabled = true; msg.textContent = "Your teammate is typing…";
          L.post("/collab/start", { passcode: L.code(), days: sel.map(function (i) { return slug(cb.week, i); }) }).then(function (r) {
            var x = r.data || {};
            if (r.ok && x.ok && x.sessionId) {
              cb.id = x.sessionId; cb.who = x.colleague || "Your teammate"; cb.left = typeof x.messagesLeft === "number" ? x.messagesLeft : (x.maxTurns || 20) - (x.turnsUsed || 1);
              cb.canFinish = false; cb.closed = false; cb.busy = false; cb.res = null;
              cb.log = [{ by: "them", t: String(x.opening || "") }];
              show("cchat"); return;
            }
            startBtn.disabled = false;
            msg.textContent = x.error === "cap_reached" ? "You've used today's Collaborator Chats. Come back tomorrow."
              : x.error === "bad_passcode" ? "Your sign-in wasn't recognized. Log out and sign in again."
              : "Couldn't start the chat. Try again in a moment.";
            if (x.error === "cap_reached" || x.error === "bad_passcode") startBtn.disabled = true;
          }, function () { startBtn.disabled = false; msg.textContent = "Couldn't reach the program. Check your connection and try again."; });
        }
      },
      cchat: function (el) {
        var L = live(), mic = !!(STT && STT.supported && STT.supported());
        el.innerHTML = '<h2 id="iv-cc-h">Chat with ' + esc(cb.who) + "</h2>" +
          '<div class="iv-panel"><div class="pc-panel-head"><p class="pr-hint">Help them see where they went wrong. Ask questions, explain, share a resource or a small code fix. Code in ``` fences shows as code.</p>' +
          '<p class="cb-left" id="cb-left" role="status"></p></div>' +
          '<ol class="pc-log" id="cb-log" aria-label="Chat with ' + esc(cb.who) + '"></ol>' +
          '<p class="pc-typing" id="cb-typing"></p>' +
          '<form class="pc-compose" id="cb-form"><label class="vh" for="cb-in">Your reply</label><div class="pc-row cb-row">' +
          '<textarea class="pr-input" id="cb-in" rows="3" maxlength="4000" placeholder="Type your reply. Ctrl+Enter or Cmd+Enter sends."></textarea>' +
          (mic ? '<button type="button" class="btn btn-quiet" id="cb-mic" aria-pressed="false">Speak</button>' : "") +
          '<button type="submit" class="btn btn-primary" id="cb-send">Send</button></div></form>' +
          '<p class="iv-row"><button type="button" class="btn btn-primary" id="cb-finish" disabled>Finish and get feedback</button><button type="button" class="btn btn-quiet" data-show="arena">Leave the chat</button></p>' +
          '<p class="pr-hint" id="cb-fmsg" role="status">Finish unlocks after a couple of replies.</p></div>';
        var log = $("#cb-log", el), input = $("#cb-in", el), send = $("#cb-send", el), fin = $("#cb-finish", el), typing = $("#cb-typing", el), fmsg = $("#cb-fmsg", el), micBtn = $("#cb-mic", el);
        function draw() {
          log.innerHTML = cb.log.map(function (m) {
            if (m.by === "sys") return '<li class="pc-found">' + esc(m.t) + "</li>";
            var me = m.by === "me";
            return '<li class="pc-msg cb-msg" data-from="' + (me ? "learner" : "lead") + '"><span class="pc-msg-meta">' + (me ? "You" : esc(cb.who)) + '</span><div class="cb-body">' + rich(m.t) + "</div></li>";
          }).join("");
          log.scrollTop = log.scrollHeight;
          var n = Math.max(0, cb.left | 0);
          $("#cb-left", el).textContent = n + " message" + (n === 1 ? "" : "s") + " left";
          $("#cb-left", el).toggleAttribute("data-low", n <= 3);
          input.disabled = send.disabled = cb.closed || cb.busy;
          if (micBtn) micBtn.disabled = cb.closed || cb.busy;
          fin.disabled = !cb.canFinish || cb.busy;
          if (cb.canFinish && !cb.busy) fmsg.textContent = cb.closed ? "That's the message limit. Finish to get your feedback." : "Finish whenever it feels resolved.";
        }
        function stopMic() { if (curRec) { try { curRec.stop(); } catch (e) { /* already stopped */ } curRec = null; } if (micBtn) { micBtn.setAttribute("aria-pressed", "false"); micBtn.textContent = "Speak"; } }
        function go() {
          var t = input.value.trim();
          if (!t || cb.busy || cb.closed) { if (!t) input.focus(); return; }
          stopMic();
          cb.busy = true; cb.log.push({ by: "me", t: t }); input.value = ""; typing.textContent = cb.who + " is typing…"; draw();
          L.post("/collab/message", { sessionId: cb.id, text: t }).then(function (r) {
            var x = r.data || {}; cb.busy = false; typing.textContent = "";
            if (r.ok && x.ok) {
              cb.log.push({ by: "them", t: String(x.reply || "") });
              say(cb.who + " replied: " + String(x.reply || "").slice(0, 300));
              if (typeof x.messagesLeft === "number") cb.left = x.messagesLeft;
              if (x.canFinish) cb.canFinish = true;
              if (x.capped) { cb.closed = true; cb.canFinish = true; cb.log.push({ by: "sys", t: "That's the message limit. Wrap up and finish for feedback." }); }
            } else if (x.error === "cap_reached") {
              cb.closed = true; cb.canFinish = true; cb.left = 0; cb.log.pop(); input.value = t;
              cb.log.push({ by: "sys", t: "That's the message limit. Finish for feedback." });
            } else { cb.log.pop(); input.value = t; typing.textContent = cb.who + " didn't answer. Send it again."; }
            draw(); (cb.closed ? fin : input).focus();
          }, function () { cb.busy = false; cb.log.pop(); input.value = t; typing.textContent = "Couldn't reach the program. Send it again."; draw(); });
        }
        $("#cb-form", el).onsubmit = function (e) { e.preventDefault(); go(); };
        log.onclick = function (e) {
          var b = e.target.closest("[data-copy]"); if (!b) return;
          var c = b.closest(".cb-code"), txt = c ? $("code", c).textContent : "";
          try { navigator.clipboard.writeText(txt).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1400); }, function () {}); } catch (err) { /* clipboard blocked */ }
        };
        input.onkeydown = function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } };
        if (micBtn) micBtn.onclick = function () {
          if (curRec) { stopMic(); input.focus(); return; }
          var base = input.value ? input.value.replace(/\s+$/, "") + " " : "";
          curRec = STT.createRecorder({
            onUpdate: function (t) { input.value = (base + t).slice(0, 4000); },
            onError: function (k) { stopMic(); if (k !== "no-speech" && k !== "aborted") typing.textContent = "Speech capture isn't working in this browser right now, so type your reply."; },
            onEnd: function () { curRec = null; if (micBtn) { micBtn.setAttribute("aria-pressed", "false"); micBtn.textContent = "Speak"; } }
          });
          micBtn.setAttribute("aria-pressed", "true"); micBtn.textContent = "Stop";
          try { curRec.start(); } catch (e) { stopMic(); }
        };
        fin.onclick = function () {
          if (!cb.canFinish || cb.busy) return;
          stopMic(); cb.busy = true; fmsg.textContent = "Scoring the chat. This takes a few seconds."; draw();
          L.post("/collab/finish", { sessionId: cb.id }).then(function (r) {
            var x = r.data || {}; cb.busy = false;
            if (r.ok && x.ok) { cb.res = x; show("cresults"); return; }
            fmsg.textContent = x.error === "too_short" ? "Chat a bit more before finishing, at least a couple of replies." : "Couldn't score the chat. Try Finish again.";
            if (x.error === "too_short" && !cb.closed) cb.canFinish = false;
            draw();
          }, function () { cb.busy = false; fmsg.textContent = "Couldn't reach the program. Try Finish again."; draw(); });
        };
        draw();
      },
      cresults: function (el) {
        var x = cb.res || {}, dm = x.dims || {};
        function li(a) { return (a || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join(""); }
        el.innerHTML = '<h2 id="iv-cr-h">Collaborator Chat feedback</h2>' +
          '<div class="iv-panel"><p class="iv-score"><b class="num">' + (typeof x.score === "number" ? x.score : "—") + '</b><span class="pr-hint">/100</span>' + (x.practice ? '<span class="chip">Practice account, not recorded</span>' : "") + "</p>" +
          '<p class="iv-sum">' + (x.colleagueResolved ? esc(cb.who) + " came away understanding it." : esc(cb.who) + " is still working through it. How you collaborated is what counts.") + "</p>" +
          '<div class="iv-dims">' + [["Collaboration", dm.collaboration], ["Curiosity", dm.curiosity], ["Resourcefulness", dm.resourcefulness], ["Sincerity", dm.sincerity]].map(function (d) { return '<p class="iv-dim"><span>' + d[0] + '</span><b class="num">' + (typeof d[1] === "number" ? d[1] : "—") + "</b></p>"; }).join("") + "</div></div>" +
          '<div class="iv-panel iv-two"><div><h3>What you did well</h3><ul>' + (li(x.strengths) || "<li>None noted.</li>") + "</ul></div><div><h3>To grow</h3><ul>" + (li(x.improvements) || "<li>None noted.</li>") + "</ul></div></div>" +
          '<p class="iv-row"><button type="button" class="btn btn-primary" data-show="collab">New chat</button><button type="button" class="btn btn-quiet" data-show="arena">Back to the arena</button></p>';
      },
      playbook: function (el) {
        el.innerHTML = '<h2 id="iv-p-h">System design playbook</h2><p class="iv-lede">' + esc(C.playbook || "") + "</p>" +
          '<div class="iv-panel"><h3>How to spend your time</h3><div class="sv-wrap"><table class="iv-table"><thead><tr><th scope="col">Phase</th><th scope="col">Where</th><th scope="col">Target time</th></tr></thead><tbody>' +
          PR.phases.map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + '</td><td class="num">' + esc(r[2]) + "</td></tr>"; }).join("") + "</tbody></table></div></div>" +
          '<div class="iv-panel"><h3>The five moves</h3><ol class="iv-moves">' + PR.moves.map(function (m) { return '<li><span class="n num" aria-hidden="true">' + m.n + "</span><b>" + esc(m.t) + "</b><p>" + esc(m.b) + "</p></li>"; }).join("") + "</ol></div>" +
          '<div class="iv-panel iv-two"><div><h3>Earns points</h3><ul>' + PR.earns.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div><div><h3>Loses points</h3><ul>" + PR.loses.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div></div>" +
          '<p class="iv-row"><button type="button" class="btn btn-quiet" data-show="arena">Back</button></p>';
      }
    };
    /* ai-interview.html?sd=<scenario id> (from the System design brief) opens that scenario's track with it first */
    var want = null, again = false; try { var qs = new URLSearchParams(location.search); want = qs.get("sd"); again = qs.get("resume") === "1"; } catch (e) { want = null; }
    if (again) {
      var L0 = live();
      if (L0 && L0.code()) L0.post("/design/resume", { passcode: L0.code() }).then(function (r) {
        var x = r.data || {}; sdOpen = r.ok && x.ok && (x.open || x.finished) ? x : null; paintOpen();
        var b = $("[data-sd-resume] [data-sd-continue]", root); if (b) sdContinue(b);
      }, function () {});
    } else if (want && /^[a-z0-9-]{1,80}$/.test(want)) { sd = { track: /^ag-/.test(want) ? "agentic" : "fullstack", pick: want, clar: [] }; show("scen"); }
    if (!again && !want) sdPeek();
  }

  /* =================================================================== coding */
  /* Coding prep: every tier, module and problem is written into the page, so it reads without this script. This part
     shows one module at a time at its own address, keeps the ticks in this browser, and opens the thinking partner. */
  function coding() {
    var root = $("#cd"), tiersEl = $("#cd-tiers");
    if (!root || !tiersEl) return;
    var say = announcer("cd-live"), tabs = $$("[role=tab]", tiersEl), panels = $$(".cd-panel", root);
    function isMap(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
    /* a saved map, without the entries that don't have the shape this page writes. Nothing is written back here. */
    function kept(key, ok) {
      var all = ls(key, null), good = {};
      if (isMap(all)) Object.keys(all).forEach(function (k) { if (ok(all[k])) good[k] = all[k]; });
      return good;
    }
    var done = kept("coding", function () { return true; }), pos = ls("coding-pos", null);
    if (!isMap(pos) || !Number.isInteger(pos.tier) || !panels[pos.tier]) pos = { tier: 0, mod: {} };
    if (!isMap(pos.mod)) pos.mod = {};
    var at = null, home = null, seen = {}, moved = false;
    function mods(ti) { return $$(".cd-mod", panels[ti]); }
    function undone(list) { return list.filter(function (r) { return !done[r.getAttribute("data-slug")]; }); }
    function essentials(m) { return $$(".cd-ess .cd-prob", m); }
    function counted(m) { var ess = essentials(m); return ess.length ? ess : $$(".cd-prob", m); }
    function tally(list) { return list.length - undone(list).length + " of " + list.length; }
    /* What is next: the first essential not done, from module `mi` to the end of its tier, round from the tier's start,
       then through the tiers after it. `but` is a module to pass over. Opening, the solid button and Next all ask this. */
    function nextUp(ti, mi, but) {
      for (var t = 0; t < panels.length; t++) {
        var tier = (ti + t) % panels.length, list = mods(tier), from = t ? 0 : mi;
        for (var k = 0; k < list.length; k++) {
          var i = (from + k) % list.length, row = undone(essentials(list[i]))[0];
          if (row && list[i] !== but) return { ti: tier, mi: i, row: row };
        }
      }
      return null;
    }
    function modState(m) {
      if (!nextUp(0, 0)) return ALL_DONE;
      var ess = essentials(m), left = undone(ess).length;
      if (left) return left + " essential" + (left > 1 ? "s" : "") + " left.";
      var reps = undone($$(".cd-add .cd-prob", m)).length;
      return reps ? (ess.length ? "Essentials done, " : "Extra reps only, ") + reps + " rep" + (reps > 1 ? "s" : "") + " open." : "Module complete.";
    }
    function openMod(ti) { var up = nextUp(ti, 0); return up && up.ti === ti ? up.mi : mods(ti).length - 1; }
    function opening() { return nextUp(pos.tier, 0) || { ti: pos.tier, mi: openMod(pos.tier) }; }
    var ALL_DONE = "Every essential in all three tiers is done. The extra problems in each module are there for more practice.";
    var allDone = document.createElement("p"); allDone.className = "callout is-plain cd-all"; allDone.textContent = ALL_DONE;
    function placeOf(id) {
      var el = id && document.getElementById(id), found = null;
      if (!el) return null;
      tabs.forEach(function (t, ti) { if (t === el || panels[ti] === el) found = { ti: ti, mi: openMod(ti) }; });
      panels.forEach(function (p, ti) { mods(ti).forEach(function (m, mi) { if (m === el || m.contains(el)) found = { ti: ti, mi: mi, el: m === el ? null : el }; }); });
      return found;
    }
    function hashId() { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ""; } }
    function sync() {
      $$(".cd-prob", root).forEach(function (row) { var d = !undone([row]).length; row.toggleAttribute("data-done", d); $("input", row).checked = d; });
      panels.forEach(function (p, ti) {
        var links = $$(".cd-mods a", p);
        mods(ti).forEach(function (m, mi) { $("[data-c]", links[mi]).textContent = tally(counted(m)); });
        $('[data-tier-n="' + ti + '"]').textContent = tally(essentials(p));
      });
      var m = mods(at.ti)[at.mi], up = nextUp(at.ti, at.mi), on = nextUp(at.ti, at.mi, m), link = $(".cd-next", m);
      $(".cd-pick-c", panels[at.ti]).textContent = tally(counted(m));
      if (!link) { link = document.createElement("a"); link.className = "btn cd-next"; $(".cd-end", m).appendChild(link); } // the last module has none written in
      link.hidden = !on;
      if (on) { link.href = "#" + mods(on.ti)[on.mi].id; link.textContent = on.ti === at.ti ? "Next: " + inLine($(".cd-mod-h", mods(on.ti)[on.mi]).textContent) : "Next tier: " + tabs[on.ti].textContent; }
      $$("[data-go]", root).forEach(function (b) { b.removeAttribute("data-go"); });
      if (up) (m.contains(up.row) ? $("[data-lc]", up.row) : link).setAttribute("data-go", "");
      if (up) allDone.remove(); else m.insertBefore(allDone, $(".cd-mod-h", m).nextElementSibling);
    }
    function inLine(title) { return title.replace(/^[A-Z](?=[a-z]+( |$))/, function (c) { return c.toLowerCase(); }); }
    function show(ti, mi, dir) {
      at = { ti: ti, mi: mi }; seen[ti] = mi;
      tabs.forEach(function (b, i) { b.setAttribute("aria-selected", String(i === ti)); b.tabIndex = i === ti ? 0 : -1; });
      panels.forEach(function (p, i) { p.hidden = i !== ti; });
      mods(ti).forEach(function (m, i) { m.hidden = i !== mi; });
      $$(".cd-mods a", panels[ti]).forEach(function (a, i) { if (i === mi) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
      $(".cd-pick-n", panels[ti]).textContent = $(".cd-mod-h", mods(ti)[mi]).textContent;
      menu(false); sync();
      if (dir) enter(mods(ti)[mi], dir);
    }
    function keep() { pos.tier = at.ti; pos.mod[at.ti] = at.mi; save("coding-pos", pos); }
    function menu(on) {
      $$(".cd-mods", root).forEach(function (n) {
        var open = on && !panels[at.ti].hidden && panels[at.ti].contains(n);
        n.toggleAttribute("data-open", open); $(".cd-pick", n).setAttribute("aria-expanded", String(open));
      });
    }
    function goTier(ti, byKey) {
      show(ti, seen[ti] == null ? openMod(ti) : seen[ti], byKey ? null : "fade");
      pos.tier = ti; save("coding-pos", pos);
      var url = "#" + mods(ti)[at.mi].id;
      try { if (byKey) history.replaceState(null, "", url); else history.pushState(null, "", url); } catch (e) { /* file: or sandboxed */ }
    }
    /* A link to one part of a module: its reading or extra reps open so that the part can be seen. */
    function reveal(el) {
      var fold = el.closest("details"); if (fold) fold.open = true;
      (el.closest(".cd-prob") || el).scrollIntoView({ block: "center" });
    }
    window.addEventListener("hashchange", function () {
      var p = location.hash ? placeOf(hashId()) : home || opening(); if (!p) return;
      var dir = !moved || !at ? null : p.ti > at.ti || (p.ti === at.ti && p.mi > at.mi) ? "fwd" : "back";
      var same = at && p.ti === at.ti && p.mi === at.mi;
      moved = false;
      show(p.ti, p.mi, same ? null : dir); keep();
      if (p.el && p.el !== $(".cd-mod-h", mods(p.ti)[p.mi])) return reveal(p.el);
      window.scrollTo(0, 0); $(".cd-mod-h", mods(p.ti)[p.mi]).focus({ preventScroll: true });
    });
    tiersEl.addEventListener("click", function (e) { var b = e.target.closest("[data-tier]"); if (b && +b.getAttribute("data-tier") !== at.ti) goTier(+b.getAttribute("data-tier"), e.detail === 0); });
    tabKeys(tiersEl, "[role=tab]", function (b) { goTier(+b.getAttribute("data-tier"), true); });
    function setDone(s, v) {
      if (v) done[s] = 1; else delete done[s];
      save("coding", done); sync();
      say(modState(mods(at.ti)[at.mi]));
    }
    root.addEventListener("change", function (e) { var row = e.target.closest(".cd-prob"); if (row && e.target.type === "checkbox") setDone(row.getAttribute("data-slug"), e.target.checked); });
    root.addEventListener("click", function (e) {
      var b;
      if ((b = e.target.closest("[data-lc]"))) { // Open marks nothing; its row's tick stands out for the learner who comes back
        $$("[data-opened]", root).forEach(function (r) { r.removeAttribute("data-opened"); });
        b.closest(".cd-prob").setAttribute("data-opened", ""); return;
      }
      if ((b = e.target.closest("[data-cc]"))) { openPartner(b.closest(".cd-prob"), b, e.detail === 0); return; }
      if (e.target.closest(".cd-pick")) { menu(!$(".cd-mods", panels[at.ti]).hasAttribute("data-open")); return; }
      if ((b = e.target.closest('a[href^="#"]'))) { moved = e.detail > 0; if (b.getAttribute("href") === location.hash) menu(false); }
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".cd-mods")) menu(false);
      var bar = $("#cd-bar"); // over the page when wide, so a press elsewhere closes it; in the page when narrow
      if (bar && bar.open && window.innerWidth >= 1200 && !bar.contains(e.target)) bar.open = false;
    });
    $$(".cd-mods", root).forEach(function (n) { n.addEventListener("focusout", function (e) { if (e.relatedTarget && !n.contains(e.relatedTarget)) menu(false); }); });
    // the skip link would put #main in the address, and a reload would then lose the module
    $(".skip").addEventListener("click", function (e) { e.preventDefault(); $("#main").focus(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.repeat && !e.target.closest("textarea")) return e.preventDefault(); // a held Enter is one press
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      var nav = $(".cd-mods", panels[at.ti]), bar = $("#cd-bar");
      if (nav.hasAttribute("data-open")) { menu(false); $(".cd-pick", nav).focus(); }
      else if (bar && bar.open) { bar.open = false; $("summary", bar).focus(); }
    });

    /* The thinking partner talks to the program's /coach/* routes through next/live.js: the problem brief and starter
       come from the service by slug, and each turn sends the learner's words and their scratchpad. The access code goes
       only in the request body; sessions are kept by the service's own random id. The partner never writes code.
       What is typed, what is on its way and what has ended are kept per problem, so moving between problems loses none. */
    var sheet, pads = kept("coding-pad", isMap), sids = kept("coding-sid", function (s) { return isMap(s) && !!s.id && typeof s.at === "number"; });
    var chats = kept("coding-chat", function (c) { return Array.isArray(c) && c.every(function (x) { return isMap(x) && typeof x.t === "string"; }); });
    var briefs = kept("coding-brief", function (b) { return isMap(b) && [b.examples, b.constraints].every(function (l) { return !l || Array.isArray(l); }); });
    var opener = null, leaving = false, curSlug = null, lang = "python", SID_AGE = 6 * 60 * 60 * 1000;
    var drafts = {}, busy = {}, starting = {}, ended = {}, turns = {};
    var L = window.FDE_LIVE;
    function who() { return L && L.ready() ? L.code() : ""; }
    function icon(id) { return '<svg class="cd-ico" aria-hidden="true"><use href="#cd-i-' + id + '"/></svg>'; }
    function buildSheet() {
      sheet = document.createElement("dialog");
      sheet.className = "cd-sheet"; sheet.setAttribute("aria-labelledby", "cd-sh-h");
      sheet.innerHTML = '<div class="cd-sheet-in"><div class="cd-sheet-head"><h2 id="cd-sh-h" tabindex="-1"></h2><span class="cd-diff" id="cd-sh-d"></span><a class="btn" id="cd-sh-lc" target="_blank" rel="noopener">Open on LeetCode<span class="vh"> (opens in a new tab)</span>' + icon("out") + '</a><button type="button" class="btn" data-close>Close</button></div>' +
        '<div class="cd-sheet-body"><section class="cd-task" aria-labelledby="cd-task-h"><h3 id="cd-task-h">The task</h3><p class="cd-ask" id="cd-ask"></p><div id="cd-ex"></div><ul class="cd-cons" id="cd-cons"></ul><p class="cd-rule">' + esc(PR.coachRule || "") + "</p>" +
        '<details class="cd-ump-w" id="cd-ump-w"><summary>UMPIRE, step by step' + icon("more").replace("cd-ico", "cd-ico cd-turn") + '</summary><ol class="cd-ump" id="cd-ump">' + PR.umpire.map(function (u) { return "<li>" + esc(u) + "</li>"; }).join("") + '</ol></details></section>' +
        '<section class="cd-pad" aria-labelledby="cd-pad-h"><div class="cd-side-h"><h3 id="cd-pad-h">Scratchpad</h3><div class="switcher cd-langs" role="group" aria-label="Language"><button type="button" data-lang="python">Python</button><button type="button" data-lang="java">Java</button></div></div>' +
        '<label class="sr-only" for="cd-code">Scratchpad code</label><textarea id="cd-code" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea><p class="pr-hint">' + esc(PR.scratch || "") + "</p></section>" +
        '<section class="cd-chat" aria-labelledby="cd-chat-h"><div class="cd-side-h"><h3 id="cd-chat-h">Thinking partner</h3><span class="cd-turns num" id="cd-turns"></span></div><p class="pr-hint" id="cd-ctx"></p><ul class="cd-log" id="cd-log" aria-live="polite"></ul>' +
        '<form id="cd-form"><label class="sr-only" for="cd-in">Your thinking</label><textarea class="pr-input" id="cd-in" rows="3" placeholder="' + esc(PR.coachPh || "") + '"></textarea><div class="cd-send-row"><p class="pr-hint" id="cd-foot"></p><button type="submit" class="btn cd-send" id="cd-send">Send</button></div></form></section></div></div>';
      document.body.appendChild(sheet);
      $("#cd-ump-w", sheet).open = window.innerWidth >= 1000;
      sheet.addEventListener("click", function (e) {
        if (e.target === sheet || e.target.closest("[data-close]")) closePartner();
        var l = e.target.closest("[data-lang]"); if (l) { lang = l.getAttribute("data-lang"); syncPad(); }
      });
      sheet.addEventListener("cancel", function (e) { e.preventDefault(); closePartner(); });
      $("#cd-code", sheet).addEventListener("input", function (e) { pads[curSlug] = pads[curSlug] || {}; pads[curSlug][lang] = e.target.value; save("coding-pad", pads); });
      $("#cd-in", sheet).addEventListener("input", function (e) { drafts[curSlug] = e.target.value; });
      $("#cd-in", sheet).addEventListener("keydown", function (e) {
        if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
        e.preventDefault();
        if (!e.repeat) $("#cd-form", sheet).requestSubmit();
      });
      $("#cd-form", sheet).addEventListener("submit", function (e) {
        e.preventDefault();
        var slug = curSlug, text = $("#cd-in", sheet).value.trim();
        if (busy[slug] || ended[slug] || !text) return;
        if (sidFor(slug)) { setDraft(slug, ""); return talk(slug, text); }
        start(slug).then(function (ok) {
          if (!ok || slug !== curSlug) return;
          if ((drafts[slug] || "").trim() === text) setDraft(slug, "");
          talk(slug, text);
        });
      });
    }
    function setDraft(slug, text) { drafts[slug] = text; if (slug === curSlug) $("#cd-in", sheet).value = text; }
    function sidFor(slug) { var x = sids[slug]; return x && Date.now() - x.at < SID_AGE ? x.id : null; }
    function setSid(slug, id) { if (id) sids[slug] = { id: id, at: Date.now() }; else delete sids[slug]; save("coding-sid", sids); }
    function add(slug, by, text) {
      var c = chats[slug] = chats[slug] || [];
      c.push({ by: by, t: String(text || "") });
      // notices stay on screen only; the kept transcript is the last 40 turns of the conversation
      save("coding-chat", Object.keys(chats).reduce(function (o, k) {
        o[k] = chats[k].filter(function (x) { return x.by !== "sys"; }).slice(-40); return o;
      }, {}));
      if (slug === curSlug) drawLog();
    }
    function fmt(t) { return esc(t).replace(/`([^`\n]{1,60})`/g, "<code>$1</code>").replace(/\n/g, "<br>"); }
    function codeOf(slug, l) { var c = (pads[slug] || {})[l]; return typeof c === "string" ? c : ""; }
    function syncPad() {
      $$("[data-lang]", sheet).forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang)); });
      $("#cd-code", sheet).value = codeOf(curSlug, lang);
    }
    function drawLog() {
      var c = chats[curSlug] || [];
      $("#cd-log", sheet).innerHTML = c.map(function (x) {
        if (x.by === "me") return "<li data-me>" + esc(x.t) + "</li>";
        if (x.by === "sys") return "<li data-sys>" + esc(x.t) + "</li>";
        return "<li>" + fmt(x.t) + "</li>";
      }).join("") + (busy[curSlug] ? "<li data-wait>The partner is thinking…</li>" : "");
      var log = $("#cd-log", sheet), form = $("#cd-form", sheet), said = $$("li:not([data-sys]):not([data-wait])", log).pop(), on = document.activeElement;
      log.scrollTop = log.scrollHeight;
      if (said && said.hasAttribute("data-me")) said = null;
      if (said) log.scrollTop -= Math.max(0, log.getBoundingClientRect().top - said.getBoundingClientRect().top);
      // A new turn must not push the box they type in off a phone. In a window too short for both, the partner's words win.
      if (form.contains(on) || on === document.body || on === sheet) { form.scrollIntoView({ block: "nearest" }); if (said) said.scrollIntoView({ block: "nearest" }); }
    }
    function drawBrief(slug, note) {
      var b = briefs[slug], ask = $("#cd-ask", sheet);
      $("#cd-ex", sheet).innerHTML = ""; $("#cd-cons", sheet).innerHTML = "";
      if (!b) { ask.textContent = note || "Open it on LeetCode with the link above to read the problem."; return; }
      if (b.known === false) { ask.textContent = "This one isn't in the problem bank yet. Open it on LeetCode and tell the partner what it asks in your own words, which is the Understand step anyway."; return; }
      ask.textContent = b.ask || "";
      $("#cd-ex", sheet).innerHTML = (b.examples || []).map(function (x) { return '<pre class="cd-ex">' + esc(x) + "</pre>"; }).join("");
      $("#cd-cons", sheet).innerHTML = (b.constraints || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
    }
    function gotBrief(slug, b) {
      if (!b) return;
      briefs[slug] = b; save("coding-brief", briefs);
      // the official starter fills an empty pad, never one with work in it
      if (b.starter) ["python", "java"].forEach(function (l) {
        pads[slug] = pads[slug] || {};
        if (!codeOf(slug, l).trim() && b.starter[l]) pads[slug][l] = String(b.starter[l]);
      });
      save("coding-pad", pads);
      if (slug === curSlug) { drawBrief(slug); syncPad(); }
    }
    function drawState() {
      var t = $("#cd-turns", sheet), n = turns[curSlug];
      $("#cd-send", sheet).disabled = !!(busy[curSlug] || ended[curSlug]); $("#cd-in", sheet).disabled = !!ended[curSlug];
      $("#cd-foot", sheet).textContent = ended[curSlug] || "Enter sends, Shift+Enter starts a new line. The partner asks one question at a time and never writes code.";
      t.textContent = n ? n.text : ""; t.title = n ? n.title : "";
      drawLog();
    }
    function setBusy(slug, on) { busy[slug] = on; if (slug === curSlug) drawState(); }
    function lock(slug, msg) { ended[slug] = msg; if (slug === curSlug) drawState(); }
    function budget(slug, d) {
      var left = d.budgetLeft, total = d.budgetTotal;
      turns[slug] = left == null ? null : { text: left + " message" + (left === 1 ? "" : "s") + " left today", title: "Shared across every assistant on the site" + (total ? ", " + total + " a day" : "") + ". Reloading doesn't reset it." };
      var n = window.FDE_usageNotice && left != null ? window.FDE_usageNotice(left, total) : null;
      if (n && n.text) add(slug, "sys", n.text);
      if (slug === curSlug) drawState();
    }
    function start(slug) {
      starting[slug] = true; setBusy(slug, true);
      return L.post("/coach/start", { passcode: who(), slug: slug }).then(function (r) {
        var d = r.data || {};
        starting[slug] = false; setBusy(slug, false);
        if (!d.ok) {
          add(slug, "sys", d.error === "bad_passcode" ? "That access code isn't recognized. Log out from the top bar and sign in again." : "Couldn't reach the partner right now. Your scratchpad still works, so try again in a minute.");
          return false;
        }
        setSid(slug, d.sessionId); gotBrief(slug, d.problem);
        add(slug, "partner", d.opening); budget(slug, d);
        return true;
      }, function () { starting[slug] = false; setBusy(slug, false); add(slug, "sys", "Couldn't reach the partner. Your scratchpad still works, so try again in a minute."); return false; }).then(function (ok) {
        if (slug === curSlug && !briefs[slug]) drawBrief(slug);
        return ok;
      });
    }
    function talk(slug, text) {
      add(slug, "me", text); setBusy(slug, true);
      function giveBack() { if (!(drafts[slug] || "").trim()) setDraft(slug, text); }
      L.post("/coach/message", { sessionId: sidFor(slug), text: text, code: codeOf(slug, lang).slice(0, 4000), lang: lang }).then(function (r) {
        var d = r.data || {}; setBusy(slug, false);
        if (d.ok) { add(slug, "partner", d.reply); budget(slug, d); if (d.capped) lock(slug, "That's the end of this conversation for this problem."); return; }
        if (d.error === "cap_reached") { add(slug, "sys", "That's the end of this conversation's runway. Take a real swing at it on LeetCode; that's where the reps count."); lock(slug, "That's the end of this conversation for this problem."); }
        else if (d.error === "day_cap_reached") { add(slug, "sys", "You've used today's partner budget. Come back tomorrow; the module's reading and video are on the page meanwhile."); lock(slug, "Today's partner budget is used up."); }
        else if (d.error === "session_not_found") { setSid(slug, null); add(slug, "sys", "That conversation timed out. Say it again and I'll pick it back up."); giveBack(); }
        else { add(slug, "sys", "Something went wrong on the partner's side. Try that again."); giveBack(); }
      }, function () { setBusy(slug, false); add(slug, "sys", "Network hiccup. Try that again."); giveBack(); });
    }
    function openPartner(row, from, byKey) {
      if (!row) return;
      if (!sheet) buildSheet();
      var name = row.getAttribute("data-n"), slug = row.getAttribute("data-slug"), code = who();
      curSlug = slug; opener = from;
      $("#cd-sh-h", sheet).textContent = name;
      $("#cd-sh-d", sheet).textContent = (PR.DIFF[row.getAttribute("data-d")] || "") + ", " + row.getAttribute("data-p");
      $("#cd-sh-lc", sheet).href = $("[data-lc]", row).href;
      $("#cd-ctx", sheet).textContent = "It sees this problem and your scratchpad.";
      $("#cd-in", sheet).value = drafts[slug] || "";
      ended[slug] = "";
      if (!busy[slug]) turns[slug] = null;
      if (!code) {
        drawBrief(slug, L && L.ready() ? "Sign in to load this problem and talk it through." : "The partner isn't available right now. Open the problem on LeetCode meanwhile.");
        lock(slug, L && L.ready() ? "Sign in to use the thinking partner." : "The partner isn't available right now.");
      } else if (starting[slug]) {
        drawBrief(slug, "Loading the problem…"); // closed and opened again before the first answer: that request still counts
      } else if (sidFor(slug) && (chats[slug] || []).length) {
        // a live conversation: replay it, and fetch only the brief, which costs nothing
        drawBrief(slug, "Loading the problem…");
        if (!briefs[slug]) L.post("/coach/brief", { passcode: code, slug: slug }).then(function (r) {
          if (r.data && r.data.ok) gotBrief(slug, r.data.problem); else if (slug === curSlug) drawBrief(slug);
        }, function () { if (slug === curSlug) drawBrief(slug); });
      } else {
        // opening a problem starts a conversation; the service's opening is curated and free
        chats[slug] = []; setSid(slug, null);
        drawBrief(slug, "Loading the problem…");
        start(slug);
      }
      syncPad(); drawState();
      sheet.toggleAttribute("data-still", !!byKey);
      if (typeof sheet.showModal === "function") sheet.showModal(); else sheet.setAttribute("open", "");
      if (!leaving) addStep();
      // on a phone a new conversation opens at the task, not past it with the keyboard up
      var stacked = $(".cd-chat", sheet).offsetTop > $(".cd-pad", sheet).offsetTop;
      if (stacked && starting[slug]) $("#cd-sh-h", sheet).focus(); else $("#cd-in", sheet).focus();
      drawLog();
    }
    /* The open partner is a step of its own in the browser's history, so Back closes it and leaves the module alone. */
    function onStep() { try { return !!(history.state && history.state.partner); } catch (e) { return false; } }
    function addStep() { if (!onStep()) try { history.pushState({ partner: true }, ""); } catch (e) { /* file: or sandboxed */ } }
    function shut() {
      if (typeof sheet.close === "function") sheet.close(); else sheet.removeAttribute("open");
      if (opener && opener.isConnected) opener.focus();
    }
    function closePartner() {
      shut();
      if (onStep() && !leaving) { leaving = true; history.back(); }
    }
    window.addEventListener("popstate", function () {
      var isOpen = sheet && sheet.open;
      if (leaving) { leaving = false; if (isOpen) addStep(); } // pressed open again before the browser had stepped back
      else if (isOpen && !onStep()) shut();
    });

    /* Only what the learner does is saved, so opening the page never moves their place. */
    var first = placeOf(hashId()), place = first || (home = opening());
    $$(".cd-pick", root).forEach(function (b) { b.hidden = false; });
    show(place.ti, place.mi);
    root.setAttribute("data-ready", "");
    if (first && first.el) reveal(first.el);
  }

  /* =================================================================== survey */
  function survey() {
    var root = $("#sv-steps"); if (!root) return;
    var vals = ls("survey-w" + PR.week, {}), topics = PR.topics || [];
    $$("[data-sv]", root).forEach(function (el) {
      var k = el.getAttribute("data-sv"), v = vals[k];
      if (v == null) return;
      if (el.type === "radio") el.checked = String(v) === el.value; else el.value = v;
    });
    function answered(i) { return !!(vals["min" + i] || vals["diff" + i] || vals["conf" + i]); }
    var stepper = Stepper(root, "survey-step", function (i) { if (i === topics.length + 1) summary(); });
    function sync() {
      var n = 0;
      topics.forEach(function (t, i) { var a = answered(i); if (a) n++; stepper.mark(i, a); });
      stepper.mark(topics.length, PR.qs.some(function (q) { return vals[q.k]; }));
      stepper.mark(topics.length + 1, !!vals._submitted);
      $("#sv-prog").textContent = n + " of " + topics.length + " topics answered";
      $("#sv-bar").style.setProperty("--p", (n / topics.length).toFixed(3));
    }
    function summary() {
      var dash = '<span class="pr-hint">—</span>';
      $("#sv-summary").innerHTML = '<div class="sv-wrap"><table class="sv-sum"><thead><tr>' + PR.cols.map(function (c) { return '<th scope="col">' + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        topics.map(function (t, i) {
          return '<tr><th scope="row">' + esc(t.replace(" · ", ": ")) + '</th><td class="num">' + (vals["min" + i] ? esc(vals["min" + i]) : dash) + '</td><td class="num">' + (vals["diff" + i] || dash) + '</td><td class="num">' + (vals["conf" + i] || dash) + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        '<dl class="pc-req sv-dl">' + PR.qs.map(function (q) { return "<dt>" + q.label + "</dt><dd>" + (vals[q.k] ? esc(vals[q.k]) : dash) + "</dd>"; }).join("") + "</dl>";
    }
    root.addEventListener("input", onIn); root.addEventListener("change", onIn);
    function onIn(e) {
      var k = e.target.getAttribute && e.target.getAttribute("data-sv"); if (!k) return;
      vals[k] = e.target.value; delete vals._submitted;
      save("survey-w" + PR.week, vals); sync();
      $("#sv-msg").textContent = "";
    }
    // Submit sends the same record the current survey page sends, to the program's /track,
    // through next/live.js. Answers stay saved in this browser either way.
    var btn = $("#sv-submit"), msg = $("#sv-msg");
    btn.addEventListener("click", function () {
      var live = window.FDE_LIVE, trainee = live ? live.code() : "";
      save("survey-w" + PR.week, vals);
      if (!live || !live.ready()) { msg.textContent = "Saved in this browser. Sending isn't available right now, so try again later."; return; }
      if (!trainee) { msg.textContent = "Sign in first, then submit, so your answers reach the program. They're saved in this browser meanwhile."; return; }
      // The id carries no access code: the service files the record under the login it resolves from
      // trainee, which travels only in the body and is dropped before the record is stored.
      var rec = {
        id: "survey-w" + PR.week, type: "survey", trainee: trainee, week: PR.week,
        topics: topics.map(function (t, i) {
          return { topic: t, minutes: Number(vals["min" + i] || 0), difficulty: vals["diff" + i] || null, confidence: vals["conf" + i] || null };
        }),
        hours: vals.hours || "", pace: vals.pace || "", quota: vals.quota || "", stuck: vals.stuck || "", feedback: vals.feedback || "",
        ts: new Date().toISOString()
      };
      btn.disabled = true; msg.textContent = "Sending…";
      function notSent() { msg.textContent = "It didn't send. Your answers are saved here, so try again in a moment."; }
      live.post("/track", rec).then(function (r) {
        if (!r.ok || (r.data && r.data.ok === false)) return notSent();
        vals._submitted = rec.ts; save("survey-w" + PR.week, vals); sync();
        msg.textContent = "Sent to the program. Thank you.";
      }, notSent).then(function () { btn.disabled = false; });
    });
    sync();
  }

  var page = document.body.getAttribute("data-page");
  var run = { interview: interview, coding: coding, survey: survey }[page];
  if (run) run();
})();
