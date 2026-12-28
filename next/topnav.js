/* GET /leads/unread is read only for a signed-in learner while the lead page is on (FDE_LEAD_PAGE). The counts are
   read out to screen readers and passed to hub.js; any failure drops them. The lead page clears them and fires
   "fde-lead-seen". Everything the service returns is set with textContent, never as HTML. */
(function () {
  "use strict";
  if (window.FDE_TOPNAV_READY) return;
  var RUN = String(window.FDE_RUN_URL || "").replace(/\/$/, "");
  var PHONE = window.matchMedia ? window.matchMedia("(max-width: 639px)") : { matches: false, addEventListener: function () {} };
  var REFRESH_MS = 60000;

  var RES = [
    { h: "With your client", items: [
      ["Delivery", "delivery.html", "From first meeting to demo"],
      ["Alternatives", "alternatives.html", "Compare tools for your client"]
    ] },
    { h: "Interview prep", items: [
      ["Simulated practice", "ai-interview.html", "Interview and system design"],
      ["System design", "system-design.html", "The weekly design challenge"],
      ["Coding prep", "coding-prep.html", "Problems for the coding round"]
    ] },
    { h: "Think", items: [
      ["Mindset atlas", "atlas.html", "How an FDE thinks through a client problem"],
      ["Weekly feedback", "survey.html", "Tell us how the week went"]
    ] }
  ];
  // Each week's cloud practice, as titled in docs/research/certifications/cloud-practices.json.
  var CLOUD = "certifications.html", PRACTICES = ["Keep claimant details out of the log", "Find the right page the first time",
    "Find the step that froze intake", "Sort the storm photos", "Which policy version applied?"];
  // A QC login reads lessons and briefs only, so it gets no practice interview, lead chat or email.
  function isQC() { try { var i = JSON.parse(localStorage.getItem("fde_identity")); return !!(i && i.role === "qc"); } catch (e) { return false; } }
  window.FDE_isQC = isQC;
  if (isQC()) RES.forEach(function (c) { c.items = c.items.filter(function (it) { return it[1] !== "ai-interview.html"; }); });

  var CHEV = '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  var CHAT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 4v-4A2.5 2.5 0 0 1 4 13.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  var MENU_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function link(cls, href, title, sub) {
    var a = el("a", cls); a.href = href;
    a.appendChild(el("b", null, title));
    if (sub) a.appendChild(el("span", "d", sub));
    return a;
  }
  function row(href, icon, title, kind, note) {
    var a = el("a", "nm-item nm-row");
    a.href = href;
    var i = el("span", "nm-ic"); i.innerHTML = (window.FDE && window.FDE.icons && window.FDE.icons[icon]) || "";
    a.append(i, el("b", null, title));
    if (kind) { var n = el("span", "nm-new"); n.setAttribute("data-new", kind); n.hidden = true; a.appendChild(n); }
    if (note) { var d = el("span", "nm-note"); d.append(el("span", "sr-only", ", "), document.createTextNode(note)); a.appendChild(d); }
    return a;
  }
  function srCount(kind) { var s = el("span", "sr-only"); s.setAttribute("data-count-sr", kind); return s; }
  function initials(name) { return String(name || "").trim().split(/\s+/).slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join(""); }
  function signedIn() { try { var i = JSON.parse(localStorage.getItem("fde_identity")); return !!(i && i.code); } catch (e) { return false; } }
  function leadOn() { return !!window.FDE_LEAD_PAGE; }

  var header, nav, panels = {}, triggers = {}, sheet, menuBtn, clientIcon, sheetFrom, open = null, state = { chat: 0, email: 0, lead: null, client: null };

  function trigger(key, label) {
    var b = el("button", "nav-trigger");
    b.type = "button";
    b.setAttribute("data-menu", key);
    b.setAttribute("aria-expanded", "false");
    b.setAttribute("aria-controls", "tn-" + key);
    b.appendChild(document.createTextNode(label + " "));
    if (key === "client") b.appendChild(srCount("total"));
    b.insertAdjacentHTML("beforeend", CHEV);
    b.addEventListener("click", function () { toggle(key); });
    triggers[key] = b;
    return b;
  }

  // The learner's week comes from ai-ring.js and can arrive after the menu is built; until then the panel names no week.
  function practiceWeek() {
    var w = Number(window.FDE_WORK && window.FDE_WORK.week);
    return PRACTICES[w - 1] && window.FDE_weekOpen && window.FDE_weekOpen(w) ? w : 0;
  }
  function examWords() {
    var c = "";
    try { c = localStorage.getItem("fde_cloud_path"); } catch (e) {}
    return ({ aws: "Your AWS exam", gcp: "Your Google Cloud exam", both: "Your two exams" }[c] || "Your exam") + " and all five weeks";
  }
  function cloudPanel() {
    var w = practiceWeek(), d = el("div", "nm-cloud"), go = el("a", "btn nm-go", w ? "Start practice" : "See the five practices"), more = el("a", null, w ? examWords() : "See your exam map");
    go.href = w ? CLOUD + "#practice-w" + w : CLOUD;
    more.href = w ? CLOUD : CLOUD + "#step-certs";
    d.append(el("h3", null, "Cloud and certifications"), el("b", null, w ? PRACTICES[w - 1] : "A short cloud practice each week"),
      el("p", null, w ? "This week’s practice, about 15 minutes" : "Weeks 1 to 5, about 15 minutes each"), go, more);
    return d;
  }
  function drawCloud() {
    header.querySelectorAll(".nm-cloud").forEach(function (old) {
      var at = old.contains(document.activeElement) ? Array.prototype.indexOf.call(old.querySelectorAll("a"), document.activeElement) : -1;
      var now = cloudPanel();
      old.replaceWith(now);
      if (at >= 0) now.querySelectorAll("a")[at].focus();
    });
  }

  function resourcesPanel() {
    var p = el("div", "nav-menu mega");
    p.id = "tn-res"; p.hidden = true;
    p.setAttribute("data-panel", "res");
    p.appendChild(cloudPanel());
    RES.forEach(function (col) {
      var c = el("div", "nm-col");
      c.appendChild(el("h3", null, col.h));
      col.items.forEach(function (it) { c.appendChild(link("nm-item", it[1], it[0], it[2])); });
      p.appendChild(c);
    });
    var all = el("a", "nm-all", "All resources"); all.href = "index.html#resources";
    p.appendChild(all);
    return p;
  }

  function dueNote() {
    var days = window.FDE_COHORT_DAYS, on = window.FDE_COHORT && days && days.due ? days.due(window.FDE_COHORT) : "";
    return on ? "Due " + on : "";
  }
  function clientItems(short) {
    var out = [];
    if (leadOn() && !isQC()) {
      var first = state.lead ? String(state.lead.name).split(/\s+/)[0] : "";
      out.push(row("client-lead.html#chat", "chat", short && first ? "Chat with " + first : "Chat", "chat"),
        row("client-lead.html#email", "mail", "Email", "email"));
    }
    out.push(row("client-lead.html#requirements", "task", "This week's ask", "", dueNote()), row("client-lead.html#architecture", "system", "How their system works"));
    return out;
  }
  function fillClient(p) {
    p.replaceChildren();
    if (state.lead) {
      var who = el("div", "nm-who");
      var av = el("span", "nm-av", initials(state.lead.name)); av.setAttribute("aria-hidden", "true");
      var txt = el("div");
      txt.appendChild(el("b", null, state.lead.name));
      txt.appendChild(el("span", null, "Your client lead" + (state.client ? ", " + state.client : "")));
      who.append(av, txt);
      p.appendChild(who);
    }
    clientItems(false).forEach(function (n) { p.appendChild(n); });
    paint();
  }

  function buildSheet() {
    sheet = el("div", "nm-sheet");
    sheet.id = "tn-sheet"; sheet.hidden = true;
    sheet.setAttribute("data-sheet", "");
    fillSheet();
    return sheet;
  }
  function fillSheet() {
    if (!sheet) return;
    var keepOpen = {};
    sheet.querySelectorAll("details[open]").forEach(function (d) { keepOpen[d.getAttribute("data-sec")] = true; });
    sheet.replaceChildren();
    Array.prototype.forEach.call(nav.children, function (n) {
      var key = n.getAttribute && n.getAttribute("data-menu");
      if (key) sheet.appendChild(section(key, keepOpen[key]));
      else if (n.tagName === "A") { var a = el("a", null, n.textContent); a.href = n.getAttribute("href"); if (n.getAttribute("aria-current")) a.setAttribute("aria-current", n.getAttribute("aria-current")); sheet.appendChild(a); }
    });
    // The bar has no room for it on phones.
    if (window.FDE_feedback) {
      var fb = el("button", "nm-fb", "Send feedback");
      fb.type = "button";
      fb.setAttribute("data-fb-trigger", "");
      fb.addEventListener("click", function () { setOpen(null); window.FDE_feedback.open(); });
      sheet.appendChild(fb);
    }
    paint();
  }
  function section(key, isOpen) {
    var d = el("details"); d.setAttribute("data-sec", key); if (isOpen) d.open = true;
    var s = el("summary");
    var right = el("span", "tn-right");
    s.appendChild(el("span", null, key === "client" ? "Client" : "Resources"));
    right.insertAdjacentHTML("beforeend", CHEV);
    s.appendChild(right);
    d.appendChild(s);
    var g = el("div", "grp");
    if (key === "client") clientItems(true).forEach(function (n) { g.appendChild(n); });
    else {
      g.appendChild(cloudPanel());
      RES.forEach(function (col) {
        g.appendChild(el("h3", null, col.h));
        col.items.forEach(function (it) { g.appendChild(link("nm-item", it[1], it[0])); });
      });
    }
    d.appendChild(g);
    return d;
  }

  function paint() {
    var n = { chat: state.chat, email: state.email, total: state.chat + state.email };
    header.querySelectorAll("[data-count-sr]").forEach(function (s) {
      var v = n[s.getAttribute("data-count-sr")] || 0;
      s.textContent = v > 0 ? ", " + v + " new" : "";
    });
    header.querySelectorAll("[data-new]").forEach(function (s) {
      var v = n[s.getAttribute("data-new")] || 0;
      s.hidden = !v;
      s.replaceChildren(el("span", "sr-only", ", "), document.createTextNode(v ? v + " new" : ""));
    });
    if (clientIcon) clientIcon.setAttribute("aria-label", "Client" + (n.total > 0 ? ", " + n.total + " new" : ""));
  }

  var last = 0, inflight = false;
  async function refresh(force) {
    if (!leadOn() || !signedIn() || isQC() || !RUN || inflight) return;
    if (!force && Date.now() - last < REFRESH_MS) return;
    inflight = true; last = Date.now();
    try {
      var token = window.FDE_ensureSession ? await window.FDE_ensureSession() : localStorage.getItem("fde_session");
      if (!token) return;
      var r = await fetch(RUN + "/leads/unread", { headers: { Authorization: "Bearer " + token } });
      if (!r.ok) { state.chat = state.email = 0; paint(); return; }
      var b = await r.json();
      state.chat = Math.max(0, Number(b.chat) || 0);
      state.email = Math.max(0, Number(b.email) || 0);
      state.lead = b.lead && b.lead.name ? { name: String(b.lead.name).slice(0, 80) } : null;
      state.client = b.client && b.client.name ? String(b.client.name).slice(0, 80) : null;
      fillClient(panels.client);
      fillSheet();
      // hub.js names the lead and the count from this same answer.
      try { document.dispatchEvent(new CustomEvent("fde-lead-info", { detail: { name: state.lead ? state.lead.name : "", chat: state.chat, email: state.email } })); } catch (x) {}
    } catch (e) {
      state.chat = state.email = 0; paint();
    } finally { inflight = false; }
  }

  function setOpen(key) {
    if (open === key) return;
    if (open) {
      if (triggers[open]) triggers[open].setAttribute("aria-expanded", "false");
      if (panels[open]) panels[open].hidden = true;
      if (open === "sheet") { sheet.hidden = true; menuBtn.setAttribute("aria-expanded", "false"); }
    }
    open = key;
    if (!key) return;
    if (key === "sheet") { sheet.hidden = false; menuBtn.setAttribute("aria-expanded", "true"); return; }
    triggers[key].setAttribute("aria-expanded", "true");
    panels[key].hidden = false;
    if (panels[key].classList.contains("small")) placeUnder(panels[key], triggers[key]);
    fit();
  }
  // The bar's height changes with the window and the text size, so what is left under it is measured.
  function fit() {
    var p = panels[open];
    if (p) p.style.maxHeight = window.innerHeight - p.getBoundingClientRect().top - 8 + "px";
  }
  // The panels sit after the whole bar in the page, so Tab is sent into the open one and back out to its button.
  function tabThrough(e) {
    if (!panels[open]) return;
    var btn = triggers[open], items = panels[open].querySelectorAll("a, button"), at = document.activeElement;
    if (!e.shiftKey && at === btn) { e.preventDefault(); items[0].focus(); }
    else if (e.shiftKey && at === items[0]) { e.preventDefault(); btn.focus(); }
    else if (!e.shiftKey && at === items[items.length - 1]) { btn.focus(); setOpen(null); }
  }
  function placeUnder(p, btn) {
    var hb = header.getBoundingClientRect(), bb = btn.getBoundingClientRect();
    var w = p.offsetWidth, max = hb.width - 16 - w;
    var left = Math.max(16, Math.min(bb.left - hb.left, max));
    p.style.left = left + "px"; p.style.right = "auto";
  }
  function toggle(key) {
    if (open === key) { setOpen(null); return; }
    setOpen(key);
    if (key === "client") refresh(false);
    var first = panels[key] && panels[key].querySelector("a");
    if (first && document.activeElement && document.activeElement.getAttribute("data-menu") !== key) first.focus();
  }
  function openSheetAt(sec) {
    if (open === "sheet" && !sec) { setOpen(null); return; }
    setOpen("sheet");
    sheetFrom = sec ? clientIcon : menuBtn;
    sheet.querySelectorAll("details").forEach(function (d) { d.open = d.getAttribute("data-sec") === sec; });
    if (sec === "client") refresh(false);
    var f = sheet.querySelector(sec ? 'details[data-sec="' + sec + '"] summary' : "a, summary");
    if (f) f.focus();
  }

  function mount() {
    header = document.querySelector("header.topbar");
    nav = header && header.querySelector(".topnav");
    if (!nav) return;
    var bar = header.querySelector(".topbar-in");
    header.classList.add("nm");

    var res = nav.querySelector('a[data-nav="resources"]');
    var cli = nav.querySelector('a[href$="client-delivery.html"], a[href$="client-lead.html"]');
    if (res) res.replaceWith(trigger("res", "Resources"));
    if (cli) cli.replaceWith(trigger("client", "Client"));
    [[res, "res"], [cli, "client"]].forEach(function (p) {          // keep "you are here" on the menu that holds this page
      if (p[0] && p[0].getAttribute("aria-current") && triggers[p[1]]) triggers[p[1]].classList.add("is-current");
    });
    var dup = nav.querySelector(".lead-nav");                     // the old single "Client lead" link
    if (dup && triggers.client) dup.remove();

    if (triggers.res) { panels.res = resourcesPanel(); header.appendChild(panels.res); }
    if (triggers.client) {
      panels.client = el("div", "nav-menu small");
      panels.client.id = "tn-client"; panels.client.hidden = true;
      panels.client.setAttribute("data-panel", "client");
      fillClient(panels.client);
      header.appendChild(panels.client);
    }

    // No number on the icon: new client email shows in the notifications bell.
    var search = bar.querySelector(".search-btn");
    // Its word is hidden on phones, so the button keeps a name of its own.
    if (search && !search.getAttribute("aria-label")) search.setAttribute("aria-label", "Search");
    if (triggers.client) {
      clientIcon = el("button", "icon-btn client-icon");
      clientIcon.type = "button";
      clientIcon.innerHTML = CHAT_ICON;
      clientIcon.addEventListener("click", function () { openSheetAt("client"); });
      bar.insertBefore(clientIcon, search || null);
    }
    menuBtn = el("button", "icon-btn menu-btn");
    menuBtn.type = "button";
    menuBtn.innerHTML = MENU_ICON;
    menuBtn.setAttribute("aria-label", "Menu");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.setAttribute("aria-controls", "tn-sheet");
    menuBtn.addEventListener("click", function () { openSheetAt(null); });
    bar.appendChild(menuBtn);
    header.appendChild(buildSheet());
    paint();

    document.addEventListener("fde-cohort", function () {
      if (panels.client) fillClient(panels.client);
      fillSheet();
    });

    document.addEventListener("fde-work-known", drawCloud);
    document.addEventListener("fde-cloud-path-change", drawCloud);

    // Links other scripts add later (Trainer desk, the lead link) show in the sheet too.
    if (window.MutationObserver) new MutationObserver(function () {
      var d = nav.querySelector(".lead-nav"); if (d && triggers.client) d.remove();
      fillSheet();
    }).observe(nav, { childList: true });

    document.addEventListener("click", function (e) {
      if (open && !header.contains(e.target)) setOpen(null);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Tab") { tabThrough(e); return; }
      if (e.key !== "Escape" || !open) return;
      var back = open === "sheet" ? sheetFrom : triggers[open];
      setOpen(null);
      if (back) back.focus();
    });
    header.addEventListener("focusout", function (e) {
      if (open && e.relatedTarget && !header.contains(e.relatedTarget)) setOpen(null);
    });
    header.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest(".nav-menu a, .nm-sheet a");
      if (a) setOpen(null);
    });
    PHONE.addEventListener && PHONE.addEventListener("change", function () { setOpen(null); });
    window.addEventListener("resize", fit);

    document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(false); });
    document.addEventListener("fde-lead-seen", function () { refresh(true); });
    document.addEventListener("fde-feedback-ready", fillSheet);
    refresh(true);
    window.FDE_TOPNAV_READY = true;
    try { document.dispatchEvent(new CustomEvent("fde-topnav-ready")); } catch (e) {}
  }

  window.FDE_topnav = { refresh: function () { return refresh(true); }, open: function (k) { if (k === "sheet") openSheetAt(null); else if (triggers[k]) setOpen(k); }, close: function () { setOpen(null); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
