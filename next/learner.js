/* learner.js: the signed-in learner on the new site.
   The new pages reuse the current site's sign-in (../assets/js/auth.js), roster and progress sync
   (../assets/js/progress.js), so the trainer desk sees the same record whichever site a learner uses.
   This file adds what those scripts leave to the page:
   - the avatar menu in the new top bar: who is signed in, today's AI use for learners (ai-ring.js: a ring around the
     avatar and the exact share in the menu), Your progress, Your fork, Log out (auth.js skips its own badge on
     pages marked fde-shell=next),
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
  // Charles, Dec 7: "instead of full name and logout can we just have an icon maybe even through dicebears with a
  // drop down for logout and ability for them to view their own progress and reports?"
  // An avatar button opens a small menu: who is signed in, Your progress (the curriculum page's week strip; no
  // learner reports page exists yet), Your fork (fork-link.js) and Log out. The picture is a DiceBear "shapes" avatar drawn on the page by
  // vendor/dicebear-shapes.js; its seed is a hash of the login id made here, so no name, email or code leaves the
  // page. Until the picture is drawn (or if it can't be), the button shows the name's initials.
  var SELF = (document.currentScript && document.currentScript.src) || "";
  var ROLE_WORD = { trainer: "Trainer", admin: "Admin", owner: "Admin" };
  function initials(name) {
    var p = String(name || "").trim().split(/\s+/).filter(Boolean);
    return ((p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase();
  }
  // The login id: the session token's subject (code and email sign-ins both carry one), else the sign-in itself.
  function loginId(idt) {
    var toks = [];
    try { toks.push(localStorage.getItem("fde_session") || ""); } catch (e) {}
    toks.push(String((idt && idt.code) || ""));
    for (var i = 0; i < toks.length; i++) {
      try {
        var b = toks[i].split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
        var sub = JSON.parse(atob(b)).sub;
        if (sub) return "sub:" + sub;
      } catch (e) { /* not a token */ }
    }
    return "code:" + String((idt && idt.code) || (idt && idt.name) || "");
  }
  // FNV-1a, 64 bits as two 32-bit halves: a stable, one-way-enough seed. The id itself is never shown or sent.
  function seedOf(s) {
    var h1 = 0x811c9dc5, h2 = 0x050c5d1f;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ c, 0x01000193 ^ 0x5bd1e995) >>> 0;
    }
    return "fde-" + h1.toString(16) + h2.toString(16);
  }
  function avatarSrc(seed) {
    try { return window.FDE_AVATAR ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(window.FDE_AVATAR.svg(seed)) : null; }
    catch (e) { return null; }
  }
  // Fill every .av-pic with the picture once the bundle is here; load it once, from next to this script.
  function paintAvatars(seed) {
    var src = avatarSrc(seed);
    if (!src) return false;
    document.querySelectorAll(".av-pic").forEach(function (n) {
      if (n.querySelector("img")) return;
      var img = new Image(); img.alt = ""; img.width = 32; img.height = 32; img.decoding = "async"; img.src = src;
      n.textContent = ""; n.appendChild(img);
    });
    return true;
  }
  function loadAvatar(seed) {
    if (paintAvatars(seed) || !SELF || document.querySelector("script[data-av-lib]")) return;
    var s = document.createElement("script");
    s.src = new URL("vendor/dicebear-shapes.js", SELF).href;
    s.async = true; s.setAttribute("data-av-lib", "");
    s.onload = function () { paintAvatars(seed); };
    document.head.appendChild(s);
  }
  // "Your fork" (fork-link.js) and "Your cloud" (cloud-pick.js) load on first use; the client lead page loads fork-link.js itself.
  function lazyOpen(file, attr, ready, api) {
    if (window[api]) { window[api].open(); return; }
    if (!SELF) return;
    var s = document.querySelector("script[" + attr + "]");
    if (!s) {
      s = document.createElement("script");
      s.src = new URL(file, SELF).href;
      s.async = true; s.setAttribute(attr, "");
      document.head.appendChild(s);
    }
    document.addEventListener(ready, function go() {
      document.removeEventListener(ready, go);
      if (window[api]) window[api].open();
    });
  }
  function openFork() { lazyOpen("fork-link.js", "data-fork-link", "fde-fork-ready", "FDE_FORK"); }
  function openCloud() { lazyOpen("cloud-pick.js", "data-cloud-pick", "fde-cloud-ready", "FDE_CLOUD"); }
  // The AI ring (ai-ring.js) loads once, from next to this script, for learners only.
  function loadAiRing(btn, row) {
    if (window.FDE_AI_RING) { window.FDE_AI_RING.mount(btn, row); return; }
    if (!SELF || document.querySelector("script[data-ai-ring]")) return;
    document.addEventListener("fde-ai-ring-ready", function go() {
      document.removeEventListener("fde-ai-ring-ready", go);
      if (window.FDE_AI_RING) window.FDE_AI_RING.mount(btn, row);
    });
    var s = document.createElement("script");
    s.src = new URL("ai-ring.js", SELF).href;
    s.async = true; s.setAttribute("data-ai-ring", "");
    document.head.appendChild(s);
  }
  function logOut() {
    try { localStorage.removeItem("fde_identity"); localStorage.removeItem("fde_session"); } catch (e) {}
    location.reload();
  }

  function badge(idt) {
    var header = document.querySelector("header.topbar");
    var bar = document.querySelector(".topbar-in");
    if (!header || !bar || bar.querySelector(".id-badge")) return;
    var name = String(idt.name || "Learner");
    var role = ROLE_WORD[idt.role] || "Learner";
    var seed = seedOf(loginId(idt));

    var wrap = el("div", "id-badge av");
    var btn = el("button", "av-btn");
    btn.type = "button";
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "av-menu");
    btn.setAttribute("aria-label", "Your account: " + name);
    btn.appendChild(el("span", "av-pic", initials(name)));
    wrap.appendChild(btn);

    var menu = el("div", "av-menu");
    menu.id = "av-menu"; menu.hidden = true;
    var who = el("div", "nm-who");
    var pic = el("span", "av-pic av-pic-lg", initials(name)); pic.setAttribute("aria-hidden", "true");
    who.appendChild(pic);
    var wt = el("div");
    wt.appendChild(el("b", "av-name", name));
    wt.appendChild(el("span", "av-role", role));
    who.appendChild(wt);
    menu.appendChild(who);
    // Learners: today's AI use as a ring around the avatar and the exact share here (ai-ring.js, GET /me/progress).
    var aiRow = null;
    if (!ROLE_WORD[idt.role]) {
      aiRow = el("div", "av-ai"); aiRow.setAttribute("role", "status"); aiRow.hidden = true;
      menu.appendChild(aiRow);
    }
    var prog = el("a", "nm-item av-prog");
    prog.setAttribute("href", "progress.html");
    prog.appendChild(el("b", null, "Your progress"));
    prog.appendChild(el("span", "d", "Your work, week by week"));
    menu.appendChild(prog);
    var fork = el("button", "nm-item av-fork");
    fork.type = "button";
    fork.appendChild(el("b", null, "Your fork"));
    fork.appendChild(el("span", "d", "Paste your fork's link"));
    fork.addEventListener("click", function () { setOpen(false); openFork(); });
    menu.appendChild(fork);
    var rows = [prog, fork];
    if (!ROLE_WORD[idt.role]) {                                  // learners pick a cloud; trainers and admins don't
      var cloud = el("button", "nm-item av-cloud");
      cloud.type = "button";
      cloud.appendChild(el("b", null, "Your cloud"));
      cloud.appendChild(el("span", "d", "AWS or Google Cloud"));
      cloud.addEventListener("click", function () { setOpen(false); openCloud(); });
      menu.appendChild(cloud);
      rows.push(cloud);
    }
    var out = el("button", "nm-item av-out");
    out.type = "button";
    out.appendChild(el("b", null, "Log out"));
    out.addEventListener("click", logOut);
    menu.appendChild(out);
    wrap.appendChild(menu);

    function setOpen(on) {
      if (on === !menu.hidden) return;
      menu.hidden = !on;
      btn.setAttribute("aria-expanded", on ? "true" : "false");
      if (on && window.FDE_topnav && window.FDE_topnav.close) window.FDE_topnav.close();
    }
    btn.addEventListener("click", function () {
      var on = menu.hidden;
      setOpen(on);
      if (on) prog.focus();
      if (on && aiRow && window.FDE_AI_RING) window.FDE_AI_RING.refresh(false);
    });
    document.addEventListener("click", function (e) { if (!menu.hidden && !wrap.contains(e.target)) setOpen(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !menu.hidden) { setOpen(false); btn.focus(); }
    });
    wrap.addEventListener("focusout", function (e) {
      if (!menu.hidden && e.relatedTarget && !wrap.contains(e.relatedTarget)) setOpen(false);
    });
    menu.addEventListener("keydown", function (e) {             // up and down move between the menu's rows
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      var items = rows.concat([out]), i = items.indexOf(document.activeElement);
      items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
      e.preventDefault();
    });

    bar.appendChild(wrap);                                   // the far right of the bar, after Search and the theme switch
    loadAvatar(seed);
    if (aiRow) loadAiRing(btn, aiRow);

    var nav = bar.querySelector(".topnav");
    // The client lead's chat and email page (current site, client-lead.html); open-weeks.js switches it on.
    // With the top bar menus (topnav.js), the lead lives under Client instead.
    if (window.FDE_LEAD_PAGE && !window.FDE_TOPNAV && nav && !nav.querySelector(".lead-nav")) {
      var lead = el("a", "lead-nav", "Client lead");
      lead.href = ROOT + "next/client-lead.html";
      nav.appendChild(lead);
    }
    if (idt.role === "trainer") {
      if (nav && !nav.querySelector(".trainer-nav")) {
        var a = el("a", "trainer-nav", "Trainer desk");
        a.href = ROOT + "next/trainer.html";   // the desk in the new design; the old trainer.html only forwards here
        nav.appendChild(a);
      }
    }
  }
  window.FDE_AV = { seedOf: seedOf, loginId: loginId, initials: initials };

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
