/* learner.js: the signed-in learner on the new site.
   The new pages reuse the current site's sign-in (../assets/js/auth.js), roster and progress sync
   (../assets/js/progress.js), so the trainer desk sees the same record whichever site a learner uses.
   This file adds what those scripts leave to the page:
   - the name, role and log out in the new top bar (auth.js skips its own badge on pages marked fde-shell=next),
   - a Trainer desk link for trainers,
   - the server's day progress mirrored into the shell's day states, so the hub and search show it,
   - on a lesson, "Summarize your day" in the finish block: the end-of-day summary the current lessons use.
     Sending it grades the summary against the day's concepts (/concept-check) and completes the day,
     exactly as on the current site. Without sign-in the finish block keeps its local "Mark done" button. */
(function () {
  "use strict";
  var F = window.FDE || {};
  var RUN = String(window.FDE_RUN_URL || "").replace(/\/$/, "");
  var MIN_CHARS = 250;

  function meta(n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute("content") || "" : ""; }
  function ident() { try { return window.FDE_getIdentity ? window.FDE_getIdentity() : JSON.parse(localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; } }
  function el(tag, cls, txt) { var d = document.createElement(tag); if (cls) d.className = cls; if (txt != null) d.textContent = txt; return d; }
  function pretty(id) { return String(id).replace(/-/g, " "); }

  var DAY = meta("fde-day");
  var CONCEPTS = meta("fde-concepts").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
  var ROOT = (document.querySelector('meta[name="fde-root"]') || {}).content || "../";

  /* ---------- top bar: who is signed in ---------- */
  function badge(idt) {
    var bar = document.querySelector(".topbar-in");
    if (!bar || bar.querySelector(".id-badge")) return;
    var b = el("span", "id-badge");
    b.appendChild(el("span", "id-dot"));
    b.appendChild(el("span", "id-name", String(idt.name || "Learner")));
    if (idt.role === "trainer") b.appendChild(el("span", "id-role", "Trainer"));
    var out = el("button", "linkish id-out", "Log out");
    out.type = "button";
    out.addEventListener("click", function () {
      try { localStorage.removeItem("fde_identity"); localStorage.removeItem("fde_session"); } catch (e) {}
      location.reload();
    });
    b.appendChild(out);
    var search = bar.querySelector(".search-btn");
    bar.insertBefore(b, search || null);
    var nav = bar.querySelector(".topnav");
    // The client lead's chat and email page (current site, client-lead.html); open-weeks.js switches it on.
    // With the top bar menus (topnav.js), the lead lives under Client instead.
    if (window.FDE_LEAD_PAGE && !window.FDE_TOPNAV && nav && !nav.querySelector(".lead-nav")) {
      var lead = el("a", "lead-nav", "Client lead");
      lead.href = ROOT + "client-lead.html";
      nav.appendChild(lead);
    }
    if (idt.role === "trainer") {
      if (nav && !nav.querySelector(".trainer-nav")) {
        var a = el("a", "trainer-nav", "Trainer desk");
        a.href = ROOT + "trainer.html";
        nav.appendChild(a);
      }
    }
  }

  /* ---------- server progress -> the shell's day states ---------- */
  var TO_SHELL = { completed: "done", started: "in-progress" };
  function mirror() {
    if (!window.FDE_PROGRESS || !F.setDayState || !ident()) return;
    var p = window.FDE_PROGRESS.read();
    (window.FDE_PROGRESS.ORDER || []).forEach(function (d) {
      var want = TO_SHELL[p[d]] || "not-started";
      if (F.dayState(d) !== want) F.setDayState(d, want);
    });
    try { document.dispatchEvent(new CustomEvent("fde-learner-progress")); } catch (e) {}
  }
  window.addEventListener("fde-progress-sync", mirror);

  /* ---------- the finish block's end-of-day summary ---------- */
  var box = null, node = null, status = null, sendBtn = null, revisit = null, gateLine = null, busy = false, info = {};
  var meter = null, meterFill = null, meterText = null;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  function done() { return !!(window.FDE_PROGRESS && window.FDE_PROGRESS.status(DAY) === "completed"); }
  function draftKey() { var i = ident(); return "fde_summary_draft_" + ((i && i.code) ? "me" : "anon") + "_" + DAY; }
  var stopDictation = function () {};               // set by build() when the browser can dictate

  function build() {
    node = el("section", "lsum");
    node.setAttribute("aria-labelledby", "lsum-h");
    var h = el("h3", "panel-h3", "Summarize your day"); h.id = "lsum-h";
    node.appendChild(h);
    node.appendChild(el("p", "lsum-sub", "In your own words, 90 seconds or so: the key ideas, how they connect, and where you would use them at a client. Sending it completes the day and shows anything worth a second look."));
    gateLine = el("p", "lsum-gate hint");
    node.appendChild(gateLine);
    box = document.createElement("textarea");
    box.className = "field lsum-box"; box.rows = 6; box.id = "lsum-text";
    box.setAttribute("aria-label", "Your summary of the day");
    try { box.value = sessionStorage.getItem(draftKey()) || ""; } catch (e) {}
    box.addEventListener("input", function () { try { sessionStorage.setItem(draftKey(), box.value); } catch (e) {} update(); });
    node.appendChild(box);
    buildMeter();
    var row = el("div", "lsum-row");
    if (SR) {
      // Interim results show the words while they are being spoken; each final result replaces them.
      // base: the settled text (typed, or dictated and final). live: the words not yet final.
      var rec = new SR(), on = false, base = box.value, live = "", own = false, dropping = false;
      rec.continuous = true; rec.interimResults = true; rec.lang = "en-US";
      var mic = el("button", "btn btn-quiet", "Dictate"); mic.type = "button";
      mic.setAttribute("aria-pressed", "false");
      var join = function (a, b) { return b ? a + (a && !/\s$/.test(a) ? " " : "") + b : a; };
      var show = function () { own = true; box.value = join(base, live); box.dispatchEvent(new Event("input")); own = false; };
      // The learner typing takes over: what is in the box becomes the settled text.
      // Typing while words are still live (say, fixing a misheard one) also drops the rest of that utterance,
      // so its final words do not land a second time; dictation restarts on its own once it has ended.
      box.addEventListener("input", function () {
        if (own) return;
        if (live) { dropping = true; try { rec.abort(); } catch (x) {} }
        base = box.value; live = "";
      });
      rec.onresult = function (e) {
        if (dropping) return;
        live = "";
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var t = String(e.results[i][0].transcript || "").trim();
          if (!t) continue;
          if (e.results[i].isFinal) base = join(base, t); else live = join(live, t);
        }
        show();
      };
      // A session can end with words still live (a pause, or Stop); keep them rather than let them vanish.
      rec.onend = function () {
        dropping = false;
        if (live) { base = join(base, live); live = ""; show(); }
        if (on) { try { rec.start(); } catch (x) {} }
      };
      var setOn = function (v) {
        on = v; mic.setAttribute("aria-pressed", String(on)); mic.textContent = on ? "Stop dictating" : "Dictate";
        try { on ? rec.start() : rec.stop(); } catch (x) {}
      };
      mic.addEventListener("click", function () { setOn(!on); });
      stopDictation = function () { if (on) setOn(false); };
      row.appendChild(mic);
    }
    sendBtn = el("button", "btn btn-primary", "Send and complete the day"); sendBtn.type = "button";
    sendBtn.addEventListener("click", send);
    row.appendChild(sendBtn);
    status = el("span", "hint lsum-status"); status.setAttribute("role", "status");
    row.appendChild(status);
    node.appendChild(row);
    revisit = el("div", "lsum-revisit"); revisit.hidden = true;
    node.appendChild(revisit);
  }

  // How far the summary is toward MIN_CHARS, the minimum send() and update() enforce. Typed and dictated text both move it.
  function buildMeter() {
    var wrap = el("div", "lsum-meter");
    meter = el("div", "lsum-bar");
    meter.setAttribute("role", "progressbar");
    meter.setAttribute("aria-label", "Summary length toward the minimum");
    meter.setAttribute("aria-valuemin", "0");
    meter.setAttribute("aria-valuemax", String(MIN_CHARS));
    meterFill = el("i");
    meter.appendChild(meterFill);
    meterText = el("span", "hint num lsum-count");
    wrap.appendChild(meter);
    wrap.appendChild(meterText);
    node.appendChild(wrap);
  }
  function showLength(len) {
    var n = Math.min(len, MIN_CHARS);
    meter.setAttribute("aria-valuenow", String(n));
    meter.setAttribute("aria-valuetext", n + " of " + MIN_CHARS + " characters");
    if (n >= MIN_CHARS) meter.setAttribute("data-full", ""); else meter.removeAttribute("data-full");
    meterFill.style.transform = "scaleX(" + (n / MIN_CHARS).toFixed(3) + ")";
    meterText.textContent = n >= MIN_CHARS ? "Minimum reached, " + len + " characters" : len + " of " + MIN_CHARS + " characters";
  }

  function update() {
    if (!node) return;
    var len = box.value.trim().length;
    showLength(len);
    var checksOk = info.checksTotal ? info.checksDone >= info.checksTotal : true;
    if (done()) {
      gateLine.textContent = "Day complete. Your summary is saved with your trainer.";
      box.disabled = true; sendBtn.disabled = true; sendBtn.hidden = true;
      return;
    }
    var need = [];
    if (!checksOk) need.push("see the last " + (info.checksTotal - info.checksDone) + " of the day’s checks");
    if (len < MIN_CHARS) need.push("write " + (MIN_CHARS - len) + " more characters");
    gateLine.textContent = need.length ? "To send it: " + need.join(", and ") + "." : "Ready to send.";
    sendBtn.disabled = busy || need.length > 0;
  }

  function showRevisit(list, note) {
    revisit.textContent = "";
    if (list.length) {
      revisit.appendChild(el("p", "lsum-k", "Worth a second look before you move on:"));
      var ul = el("ul");
      list.forEach(function (c) { ul.appendChild(el("li", null, pretty(c))); });
      revisit.appendChild(ul);
      if (note) revisit.appendChild(el("p", "hint", note));
    } else revisit.appendChild(el("p", "lsum-k", "Your summary covered the day’s ideas."));
    if (info.next && info.next.href) {
      var a = el("a", "btn btn-quiet", info.next.label || "Next day"); a.href = info.next.href;
      revisit.appendChild(a);
    }
    revisit.hidden = false;
  }

  function finishLocal(d) {
    if (window.FDE_PROGRESS) window.FDE_PROGRESS.markCompleted(DAY);
    if (F.setDayState) F.setDayState(DAY, "done");
    // The current lessons read these keys; keep them in step so both sites agree.
    var i = ident(), code = (i && i.code) || "anon";
    try { localStorage.setItem("fde_summary_" + code + "_" + DAY, JSON.stringify({ day: DAY, part: DAY, text: box.value.trim(), at: new Date().toISOString() })); } catch (e) {}
    try { sessionStorage.removeItem(draftKey()); } catch (e) {}
    busy = false; update();
    showRevisit((d && (d.revisit || d.weak)) || [], d && d.note);
    try { document.dispatchEvent(new CustomEvent("fde-learner-progress")); } catch (e) {}
  }

  function send() {
    var i = ident();
    if (!i || !i.code || busy) return;
    stopDictation();
    var text = box.value.trim();
    if (text.length < MIN_CHARS) return;
    busy = true; update(); status.textContent = "Checking your summary…";
    if (!RUN) { status.textContent = "Day complete. Grading is not available right now."; finishLocal(null); return; }
    fetch(RUN + "/concept-check", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: i.code, day: DAY, concepts: CONCEPTS, text: text })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      status.textContent = "Day complete.";
      finishLocal(d);
    }).catch(function () {
      status.textContent = "Day complete. Grading is not available right now.";
      finishLocal(null);
    });
  }

  // lesson.js calls this from its finish block when a learner is signed in; it returns false to keep the local button.
  function renderFinish(row, state) {
    if (!DAY || !ident()) return false;
    info = state || {};
    if (!node) build();
    if (node.parentNode !== row) { row.textContent = ""; row.appendChild(node); }
    update();
    return true;
  }

  window.FDE_LEARNER = { renderFinish: renderFinish, signedIn: function () { return !!ident(); }, mirror: mirror };

  function boot() {
    // auth.js's sign-in card still carries the current site's brand; name the program the same way here.
    var brand = document.querySelector(".login-card .lc-brand");
    if (brand) brand.textContent = "FDE program";
    var idt = ident();
    if (!idt) return;
    document.documentElement.classList.add("is-signed-in");
    if (idt.role === "trainer") document.documentElement.classList.add("is-trainer");
    badge(idt);
    mirror();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
