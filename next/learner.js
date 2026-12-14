/* learner.js: the signed-in learner on the new site.
   The new pages reuse the current site's sign-in (../assets/js/auth.js), roster and progress sync
   (../assets/js/progress.js), so the trainer desk sees the same record whichever site a learner uses.
   This file adds what those scripts leave to the page:
   - the avatar menu in the new top bar: who is signed in, today's AI use for learners (ai-ring.js: a ring around the
     avatar and the exact share in the menu), Your progress, Your fork, Your cloud, Model key, Send feedback, Log out
     (the notifications bell beside it comes from assets/js/notifications.js) (auth.js skips its own badge on pages marked fde-shell=next),
   - a Trainer desk link for trainers,
   - the server's day progress mirrored into the shell's day states, so the hub and search show it.
   A lesson day is finished at 80% (draft 3, Charles Dec 9; lesson.js finishAt80); the end-of-day summary went. */
(function () {
  "use strict";
  var F = window.FDE || {};

  function ident() { try { return window.FDE_getIdentity ? window.FDE_getIdentity() : JSON.parse(localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; } }
  function el(tag, cls, txt) { var d = document.createElement(tag); if (cls) d.className = cls; if (txt != null) d.textContent = txt; return d; }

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
  // "Your fork" (fork-link.js), "Your cloud" (cloud-pick.js) and "Model key" (model-key.js) load on first use; the client lead page loads fork-link.js itself.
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
  function openModelKey() { lazyOpen("model-key.js", "data-model-key-js", "fde-model-key-ready", "FDE_MODEL_KEY"); }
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
    // Draft 3 after Charles's Dec 9 review of PR 202: the avatar menu holds Your progress, Your fork, Your cloud,
    // Send feedback (feedback.js) and Log out. Notifications are a bell just left of the avatar, with the unread count
    // on the bell only (assets/js/notifications.js), and the class Zoom link sits beside "Ask about this week" on the
    // curriculum page (class-link.js), so the menu stays short.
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
    if (!ROLE_WORD[idt.role]) {                                  // learners pick a cloud; trainers and admins don't
      var cloud = el("button", "nm-item av-cloud");
      cloud.type = "button";
      cloud.appendChild(el("b", null, "Your cloud"));
      cloud.appendChild(el("span", "d", "AWS or Google Cloud"));
      cloud.addEventListener("click", function () { setOpen(false); openCloud(); });
      menu.appendChild(cloud);
      // "Model key" (model-key.js): the short-lived key a learner's own code uses for the gateway (Week 2 on), in a dialog
      // on any page; model-key.html shows the same cards as a page.
      var mkey = el("button", "nm-item av-key");
      mkey.type = "button";
      mkey.appendChild(el("b", null, "Model key"));
      mkey.appendChild(el("span", "d", "For your own apps' AI calls"));
      mkey.addEventListener("click", function () { setOpen(false); openModelKey(); });
      menu.appendChild(mkey);
    }
    var fb = el("button", "nm-item av-fb");
    fb.type = "button";
    fb.setAttribute("data-fb-trigger", "");
    fb.hidden = true;                                          // shown once feedback.js is ready
    fb.appendChild(el("b", null, "Send feedback"));
    fb.appendChild(el("span", "d", "Something broken or confusing"));
    fb.addEventListener("click", function () { setOpen(false); if (window.FDE_feedback) window.FDE_feedback.open(); });
    menu.appendChild(fb);
    function showFb() { fb.hidden = !window.FDE_feedback; }
    showFb();
    document.addEventListener("fde-feedback-ready", showFb);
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
      try { document.dispatchEvent(new CustomEvent(on ? "fde-av-open" : "fde-av-close")); } catch (e) {}   // notifications.js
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
      // Every visible row, in order: the notifications' own links and buttons, Zoom and feedback included.
      var items = Array.prototype.filter.call(menu.querySelectorAll("a, button"), function (n) { return !n.hidden && !n.closest("[hidden]"); });
      var i = items.indexOf(document.activeElement);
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
      // A day at 80% already reads done (shell dayState); the server's "started" doesn't pull it back.
      if (want !== "done" && F.dayState(d) === "done" && F.dayPct && (F.dayPct(d) || 0) >= ((window.FDE_DAY_PART && window.FDE_DAY_PART.COUNTS) || 80)) return;
      if (F.dayState(d) !== want) F.setDayState(d, want);
    });
    try { document.dispatchEvent(new CustomEvent("fde-learner-progress")); } catch (e) {}
  }
  window.addEventListener("fde-progress-sync", mirror);

  /* The end-of-day summary ("Summarize your day", Dictate, POST /concept-check) went in draft 3 (Charles, Dec 9):
     a day counts as finished at 80% (lesson.js finishAt80). */

  window.FDE_LEARNER = { signedIn: function () { return !!ident(); }, mirror: mirror };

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
