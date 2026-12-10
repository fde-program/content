/* feedback.js: the Feedback button in the top bar, a shared template. shell.js loads it on every next/ page.
   A learner picks Bug, Annoying or Enhancement and writes a few lines. The page fills in where they are: the page,
   the section in view, the week and day, phone or desktop, light or dark. The service (fde-backend: POST /feedback)
   files it on the program's public issue board without their name, and answers with the issue number.
   Signed out, the sheet says to sign in. The service address comes only from window.FDE_RUN_URL (roster.js, loaded
   here when a page doesn't load it). Everything the service returns is set with textContent, never as HTML. */
(function () {
  "use strict";
  if (window.FDE_FEEDBACK_READY) return;
  var BASE = (function () {
    var s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/[^/]*$/, "") : "";
  })();
  var KINDS = [["bug", "Bug"], ["annoying", "Annoying"], ["enhancement", "Enhancement"]];
  var MAX = 2000;
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5.5A1.5 1.5 0 0 1 6.5 4h11A1.5 1.5 0 0 1 19 5.5v8a1.5 1.5 0 0 1-1.5 1.5H11l-4 4v-4h-.5A1.5 1.5 0 0 1 5 13.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 7.5v3.5M12 13h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function identity() { try { var i = JSON.parse(localStorage.getItem("fde_identity")); return i && i.code ? i : null; } catch (e) { return null; } }
  function run() { return String(window.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function clean(s, max) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, max || 120); }

  /* ---------- where the learner is ---------- */
  function pageTitle() {
    var h = document.querySelector("main h1, h1");
    var t = clean(h && h.textContent, 80);
    return t || clean(String(document.title).split(/\s[|,]\s|\s-\s/)[0], 80) || "Page";
  }
  function sectionTitleOf(n) {
    if (n.getAttribute("data-title")) return clean(n.getAttribute("data-title"), 80);
    if (/^H[1-4]$/.test(n.tagName)) return clean(n.textContent, 80);
    var h = n.querySelector("h2, h3");
    return h ? clean(h.textContent, 80) : "";
  }
  // The nearest section or heading with an id that starts above the middle of the screen.
  function currentSection() {
    var main = document.querySelector("main") || document.body;
    var list = main.querySelectorAll("section[id], article[id], h2[id], h3[id]");
    var best = null, line = window.innerHeight * 0.45;
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(n.id) || n.closest("[hidden], .fb-sheet")) continue;
      var r = n.getBoundingClientRect();
      if (r.height === 0 && r.width === 0) continue;
      if (r.top <= line) best = n;
    }
    if (!best) return null;
    var title = sectionTitleOf(best);
    return title ? { id: best.id, title: title } : { id: best.id, title: "" };
  }
  function weekDayOf(v) {
    var x = /^w(\d{2})d([1-5])$/.exec(String(v || ""));
    return x ? { week: Number(x[1]), day: Number(x[2]) } : { week: null, day: null };
  }
  function weekDay() {
    var m = document.querySelector('meta[name="fde-day"]');
    return weekDayOf(m ? m.getAttribute("content") : "");
  }
  function screenFor(w) { return w < 640 ? "phone" : w < 1024 ? "tablet" : "desktop"; }
  function screen() { return screenFor(window.innerWidth); }
  function theme() {
    if (window.FDE && typeof window.FDE.effectiveTheme === "function") { try { return window.FDE.effectiveTheme() === "dark" ? "dark" : "light"; } catch (e) {} }
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }
  function context() {
    var sec = currentSection(), wd = weekDay();
    return {
      page: { path: location.pathname, title: pageTitle(), section: sec ? sec.id : "", sectionTitle: sec ? sec.title : "" },
      meta: { week: wd.week, day: wd.day, screen: screen(), theme: theme() }
    };
  }

  /* ---------- service ---------- */
  function loadRoster() {
    return new Promise(function (resolve) {
      if (run()) return resolve();
      var s = document.createElement("script");
      s.src = BASE + "../assets/js/roster.js";
      s.onload = s.onerror = function () { resolve(); };
      document.body.appendChild(s);
    });
  }
  function token() {
    if (typeof window.FDE_ensureSession === "function") return Promise.resolve(window.FDE_ensureSession(false)).catch(function () { return ""; });
    var t = ""; try { t = localStorage.getItem("fde_session") || ""; } catch (e) {}
    if (!t) { var i = identity(); if (i && i.via === "email") t = i.code; }
    return Promise.resolve(t);
  }
  function send(body) {
    return loadRoster().then(token).then(function (t) {
      if (!run()) return { status: 0, data: {} };
      if (!t) return { status: 401, data: {} };
      return fetch(run() + "/feedback", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: "Bearer " + t },
        body: JSON.stringify(body)
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, data: d || {} }; });
      });
    }).catch(function () { return { status: 0, data: {} }; });
  }

  /* ---------- building ---------- */
  var btn, sheet, form, kindBox, area, countEl, chips, status, sendBtn, done, doneText, doneLink, signedOut, kind = "", busy = false;

  function build() {
    btn = el("button", "fb-open");
    btn.type = "button";
    btn.setAttribute("data-fb-open", "");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "fb");
    btn.setAttribute("aria-label", "Feedback");
    btn.innerHTML = ICON;
    btn.appendChild(el("span", "lbl", "Feedback"));
    btn.addEventListener("click", function () { setOpen(sheet.hidden); });

    sheet = el("div", "fb-sheet");
    sheet.id = "fb"; sheet.hidden = true;
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-labelledby", "fb-h");
    var h = el("h2", null, "Send feedback"); h.id = "fb-h";
    sheet.appendChild(h);

    signedOut = el("div", "fb-out");
    signedOut.appendChild(el("p", null, "Sign in to send feedback. Open any lesson page and sign in there, then come back."));
    var so = el("div", "fb-acts");
    var close1 = el("button", "btn btn-quiet", "Close"); close1.type = "button"; close1.addEventListener("click", function () { setOpen(false); });
    so.appendChild(close1); signedOut.appendChild(so);
    sheet.appendChild(signedOut);

    form = el("form", "fb-form");
    form.noValidate = true;
    kindBox = el("div", "fb-kinds");
    kindBox.setAttribute("role", "group");
    kindBox.setAttribute("aria-label", "What kind of feedback");
    KINDS.forEach(function (k) {
      var c = el("button", "chip", k[1]);
      c.type = "button"; c.setAttribute("data-kind", k[0]); c.setAttribute("aria-pressed", "false");
      c.addEventListener("click", function () { pick(k[0]); });
      kindBox.appendChild(c);
    });
    form.appendChild(kindBox);

    var lab = el("label", "fb-fld");
    lab.appendChild(el("span", null, "What happened?"));
    area = el("textarea");
    area.name = "text"; area.rows = 4; area.maxLength = MAX;
    area.setAttribute("aria-describedby", "fb-note fb-status");
    area.addEventListener("input", function () { area.removeAttribute("aria-invalid"); countLeft(); });
    lab.appendChild(area);
    form.appendChild(lab);
    countEl = el("p", "fb-count"); countEl.setAttribute("aria-hidden", "true");
    form.appendChild(countEl);

    chips = el("div", "ctx-chips fb-ctx");
    chips.setAttribute("aria-label", "Sent with your report");
    form.appendChild(chips);

    var note = el("p", "fb-note", "This goes on the program's public issue board without your name. Leave out names, client details, keys and passwords.");
    note.id = "fb-note";
    form.appendChild(note);

    status = el("p", "fb-status"); status.id = "fb-status";
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    form.appendChild(status);

    var acts = el("div", "fb-acts");
    var cancel = el("button", "btn btn-quiet", "Cancel"); cancel.type = "button";
    cancel.addEventListener("click", function () { setOpen(false); });
    sendBtn = el("button", "btn btn-primary", "Send"); sendBtn.type = "submit";
    acts.appendChild(cancel); acts.appendChild(sendBtn);
    form.appendChild(acts);
    form.addEventListener("submit", submit);
    sheet.appendChild(form);

    done = el("div", "fb-done"); done.hidden = true;
    done.setAttribute("role", "status");
    doneText = el("p", "fb-done-t");
    done.appendChild(doneText);
    doneLink = el("a", "linkish", "See it on the board");
    doneLink.target = "_blank"; doneLink.rel = "noopener noreferrer"; doneLink.hidden = true;
    done.appendChild(doneLink);
    var da = el("div", "fb-acts");
    var close2 = el("button", "btn btn-quiet", "Close"); close2.type = "button"; close2.addEventListener("click", function () { setOpen(false); });
    da.appendChild(close2); done.appendChild(da);
    sheet.appendChild(done);
  }

  function pick(k) {
    kind = k;
    kindBox.querySelectorAll("[data-kind]").forEach(function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-kind") === k)); });
    if (status.getAttribute("data-err") === "kind") say("");
  }
  function countLeft() {
    var left = MAX - area.value.length;
    countEl.textContent = left < 200 ? left + " characters left" : "";
  }
  function say(text, err) {
    status.textContent = text || "";
    if (err) status.setAttribute("data-err", err); else status.removeAttribute("data-err");
  }
  function fillChips(ctx) {
    chips.replaceChildren();
    var parts = [ctx.page.title];
    if (ctx.page.sectionTitle) parts.push("Section: " + ctx.page.sectionTitle);
    if (ctx.meta.week) parts.push("Week " + ctx.meta.week + (ctx.meta.day ? ", day " + ctx.meta.day : ""));
    parts.push(ctx.meta.screen.charAt(0).toUpperCase() + ctx.meta.screen.slice(1));
    parts.forEach(function (p) { chips.appendChild(el("span", "ctx-chip", p)); });
  }

  var ctxNow = null;
  function setOpen(on) {
    if (on === !sheet.hidden) return;
    if (on) {
      ctxNow = context();
      var inside = !!identity();
      signedOut.hidden = inside;
      form.hidden = !inside;
      done.hidden = true;
      if (inside) { fillChips(ctxNow); countLeft(); }
      sheet.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      var f = inside ? (kind ? area : kindBox.querySelector("button")) : signedOut.querySelector("button");
      if (f) f.focus();
    } else {
      sheet.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      // On phones the bar button is hidden and the menu's Send feedback opened this, so focus goes back to the menu button.
      // Signed in, the button lives in the avatar menu instead (draft 3, learner.js), so focus goes back to the avatar.
      var vis = function (n) { return n && n.offsetParent !== null ? n : null; };
      var back = vis(btn) || vis(document.querySelector("header.topbar .menu-btn")) || vis(document.querySelector("header.topbar .av-btn"));
      if (back) back.focus();
    }
  }

  function submit(e) {
    e.preventDefault();
    if (busy) return;
    var text = area.value.trim();
    if (!kind) { say("Pick Bug, Annoying or Enhancement.", "kind"); kindBox.querySelector("button").focus(); return; }
    if (text.length < 3) { area.setAttribute("aria-invalid", "true"); say("Write a few words about what happened.", "text"); area.focus(); return; }
    busy = true;
    sendBtn.disabled = true; sendBtn.textContent = "Sending…";
    say("");
    var ctx = ctxNow || context();
    send({ kind: kind, text: text, page: ctx.page, meta: ctx.meta }).then(function (r) {
      busy = false;
      sendBtn.disabled = false; sendBtn.textContent = "Send";
      var o = outcome(r);
      if (!o.ok) { say(o.text, o.err); return; }
      doneText.textContent = o.text;
      doneLink.hidden = !o.url;
      if (o.url) doneLink.href = o.url;
      area.value = ""; pick("");
      form.hidden = true; done.hidden = false;
      var c = done.querySelector(".btn"); if (c) c.focus();
    });
  }

  // What the learner reads for each answer from the service. Only these words, never the service's own text.
  function outcome(r) {
    var d = (r && r.data) || {}, st = r ? r.status : 0;
    if (st === 200 && d.ok) {
      var n = Number(d.issue);
      var num = Number.isInteger(n) && n > 0 ? n : 0;
      var url = typeof d.url === "string" && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/.test(d.url) ? d.url : "";
      return {
        ok: true, url: url,
        text: d.duplicate
          ? "You already sent this one" + (num ? ", issue #" + num : "") + "."
          : "Thanks. It's on the board" + (num ? " as issue #" + num : "") + ", and you'll see it get picked up there."
      };
    }
    if (st === 429 && d.error === "daily_limit") return { ok: false, err: "limit", text: "You've sent " + (Number(d.limit) || 5) + " today. Thanks, try again tomorrow." };
    if (st === 429) return { ok: false, err: "busy", text: "Lots of reports right now. Try again in a few minutes. Your text is kept." };
    if (st === 401) return { ok: false, err: "auth", text: "Your sign-in has run out. Sign in again on any lesson page, then send. Your text is kept." };
    if (st === 503) return { ok: false, err: "off", text: "Feedback isn't switched on yet. Your text is kept." };
    if (st === 400 && d.error === "too_long") return { ok: false, err: "text", text: "That's over " + MAX + " characters. Shorten it a little." };
    return { ok: false, err: "net", text: "Couldn't send it just now. Your text is kept, so try again." };
  }

  function trap(e) {
    if (sheet.hidden) return;
    if (e.key === "Escape") { e.stopPropagation(); setOpen(false); return; }
    if (e.key !== "Tab") return;
    var f = Array.prototype.filter.call(sheet.querySelectorAll("button, textarea, a[href]"), function (n) { return !n.disabled && !n.hidden && n.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function mount() {
    var bar = document.querySelector("header.topbar .topbar-in");
    if (!bar || document.body.hasAttribute("data-no-feedback") || bar.querySelector("[data-fb-open]")) return;
    build();
    var search = bar.querySelector(".search-btn");
    bar.insertBefore(btn, search || null);
    document.body.appendChild(sheet);
    sheet.addEventListener("keydown", trap);
    document.addEventListener("click", function (e) {
      if (sheet.hidden || sheet.contains(e.target) || btn.contains(e.target)) return;
      if (e.target.closest && e.target.closest("[data-fb-trigger]")) return;
      setOpen(false);
    });
    window.FDE_feedback = { open: function () { setOpen(true); }, close: function () { setOpen(false); }, context: context };
    window.FDE_FEEDBACK_READY = true;
    try { document.dispatchEvent(new CustomEvent("fde-feedback-ready")); } catch (e) {}
  }

  window.FDE_FEEDBACK_TEST = { outcome: outcome, weekDayOf: weekDayOf, screenFor: screenFor, send: send };
  if (window.FDE_FEEDBACK_NO_AUTO) return;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
