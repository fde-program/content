/* notifications.js — the bell in the topbar and the sticky trainer banners.

   Loaded on every page by auth.js once someone is signed in. Reads the
   notifications service (fde-backend PR 13):
     GET  /notifications?limit=&before=      { items, unread, next }
     GET  /notifications/unread-count        { unread }
     GET  /notifications/banners             { items }
     POST /notifications/read  {ids}|{all}   { changed, unread }
     POST /notifications/dismiss {id}        { changed }
   Titles and bodies are plain text from trainers and the platform: they are only
   ever set with textContent. Links are followed only when they are https URLs or
   site paths. Until the service exists (503 / 404) the bell stays hidden. */
(function (root) {
  "use strict";

  var FALLBACK_RUN = "https://fde-backend.jestercharles.workers.dev";
  var POLL_MS = 60000, PAGE = 20;
  /* Site paths the backend uses, mapped onto this static site's pages. */
  var ROUTES = { "/leads": "client-lead.html", "/trainer": "trainer.html", "/trainer/leads": "trainer.html", "/": "index.html" };
  var BELL = '<path d="M6 10a6 6 0 0 1 12 0c0 4.5 1.5 6 2 6.5H4c.5-.5 2-2 2-6.5z"/><path d="M10 19.5a2 2 0 0 0 4 0"/>';
  var KIND_WORD = { banner: "Announcement", scope_change: "Scope change", digest: "Daily digest", nudge: "Reminder", delivery_report: "Delivery report", info: "Update" };

  /* New pages: each bell item says what kind of thing it is, with an icon and a word (Charles, Dec 9 review of PR 202:
     tell a deadline from a client ask, a client message or a trainer announcement at a glance). Mapped from the
     backend's kinds (fde-backend src/notifications.js KINDS): nudge is the Friday "no pull request yet" reminder,
     banner is a trainer's announcement, scope_change is a client sign-off that changed the ask, and an info item that
     links to the lead page is a new client email (src/leads/index.js notifyLearner, link "/leads"). Anything else is
     a plain update. A nudge whose data says stage "late" is a missed deadline (planned backend, see the PR 202
     deadline plan): it shows as Late, in red, at the top of the list, and turns the bell red until it is read
     (Charles, Dec 9: "a much more alarming alert" when a learner is late or the client hasn't heard anything). */
  var ICON = {
    deadline: '<circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.5 1.5M9.5 3h5"/>',
    late: '<path d="M10.3 4.3 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0zM12 9.5v4.5M12 17h.01"/>',
    ask: '<path d="M9 4h6v3H9zM7 5.5H5.5v14.5h13V5.5H17M8.5 12h7M8.5 15.5h5"/>',
    message: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 4v-4A2.5 2.5 0 0 1 4 13.5z"/>',
    announce: '<path d="M4 10v4h3l7 4V6l-7 4zM17.5 9.5a3.5 3.5 0 0 1 0 5"/>',
    update: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8h.01"/>'
  };
  var TYPE_WORD = { late: "Late", deadline: "Deadline", ask: "Client ask", message: "Client message", announce: "Trainer announcement", update: "Update" };
  function typeOf(it) {
    var k = it && it.kind;
    if (k === "nudge") return it.data && it.data.stage === "late" ? "late" : "deadline";
    if (k === "banner") return "announce";
    if (k === "scope_change") return "ask";
    if (k === "info" && typeof it.link === "string" && /^\/(leads|client-lead)\b/.test(it.link)) return "message";
    return "update";
  }
  function typeIcon(t) {
    return '<svg class="nb-type-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICON[t] + "</svg>";
  }

  function run() { return String(root.FDE_RUN_URL || FALLBACK_RUN).replace(/\/$/, ""); }
  function siteRoot(doc) {
    var a = doc.querySelector('.topbar a[href$="index.html"]');
    return a ? a.getAttribute("href").replace(/index\.html$/, "") : "";
  }

  /* https URL -> as is; "/path?q#h" -> this site's page; anything else -> null. */
  function safeHref(link, base) {
    if (typeof link !== "string") return null;
    var s = link.trim();
    if (!s || s.length > 2000) return null;
    if (/^https:\/\//i.test(s)) {
      try { var u = new URL(s); return u.protocol === "https:" ? u.href : null; } catch (e) { return null; }
    }
    if (s.charAt(0) !== "/" || s.charAt(1) === "/" || s.charAt(1) === "\\") return null;
    var m = /^([^?#]*)(.*)$/.exec(s), path = m[1], rest = m[2];
    if (/[^\w\-./]/.test(path) || path.indexOf("..") >= 0) return null;
    var page = ROUTES[path] || ROUTES[path.replace(/\/$/, "")] || path.slice(1);
    return (base || "") + page + rest.replace(/[^\w\-.~!$&'()*+,;=:@/?#%]/g, "");
  }

  function ago(ms, now) {
    var d = Math.max(0, Math.round(((now || Date.now()) - Number(ms)) / 60000));
    if (!isFinite(d)) return "";
    if (d < 1) return "Just now";
    if (d < 60) return d + " min ago";
    var h = Math.round(d / 60);
    if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
    var days = Math.round(h / 24);
    return days === 1 ? "Yesterday" : days + " days ago";
  }

  function badgeWord(n) { return n > 99 ? "99+" : String(n); }

  /* ---- service calls ---- */
  var S = { doc: null, base: "", off: false, nextShell: false, deadline: false, late: false, unread: 0, items: [], next: null, open: false, timer: null, lastFocus: null };

  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  async function call(path, body, retried) {
    if (S.off) return null;
    var t = await token(retried);
    if (!t) return null;
    var res;
    try {
      res = await root.fetch(run() + path, {
        method: body ? "POST" : "GET",
        headers: Object.assign({ authorization: "Bearer " + t }, body ? { "content-type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) { return null; }
    if (res.status === 401 && !retried) return call(path, body, true);
    if (res.status === 503 || res.status === 404) { stop(); return null; }
    if (!res.ok) return null;
    try { return await res.json(); } catch (e) { return null; }
  }

  /* ---- bell (old pages) or the avatar menu (next/ pages) ---- */
  function el(tag, cls, txt) {
    var n = S.doc.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = String(txt);
    return n;
  }

  /* On the new pages (next/, marked <meta name="fde-shell" content="next">) notifications are a bell in the top bar,
     just left of the avatar (Charles, Dec 9 review of PR 202: the avatar menu was too busy). The bell carries no
     number; it gets a plain dot only while an unread Deadline item is waiting (his later Dec 9 note: no "2" badges,
     the notification only for due dates). Screen readers still hear the unread count. Opening the bell shows the
     list and marks it read.
     No "Mark all read": opening already does that. The look matches the avatar menu (next/learner.css .nb-next). */
  var BELL_SVG = '<svg class="nb-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + BELL + "</svg>";
  function mountNextBell(bar) {
    var doc = S.doc;
    var wrap = el("div", "nb nb-next");
    wrap.hidden = true;
    var btn = el("button", "nb-bell");
    btn.type = "button";
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "nb-panel");
    btn.innerHTML = BELL_SVG;
    var count = el("span", "nb-dot");
    count.setAttribute("aria-hidden", "true");
    count.hidden = true;
    btn.appendChild(count);
    S.nextShell = true;
    var panel = el("section", "nb-panel");
    panel.id = "nb-panel";
    panel.hidden = true;
    panel.setAttribute("aria-labelledby", "nb-title");
    var h = el("h2", "nb-title", "Notifications");
    h.id = "nb-title";
    var status = el("p", "nb-status");
    status.setAttribute("role", "status");
    var list = el("ul", "nb-list");
    var more = el("button", "nm-item nb-more", "Show older");
    more.type = "button";
    more.hidden = true;
    [h, status, list, more].forEach(function (n) { panel.appendChild(n); });
    wrap.appendChild(btn);
    wrap.appendChild(panel);
    var badge = bar.querySelector(".id-badge");
    bar.insertBefore(wrap, badge && badge.parentNode === bar ? badge : null);
    btn.addEventListener("click", function () { S.open ? close() : openPanel(); });
    more.addEventListener("click", function () { load(true); });
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); close(true); } });
    doc.addEventListener("click", function (e) { if (S.open && !wrap.contains(e.target)) close(); });
    doc.addEventListener("keydown", function (e) { if (S.open && e.key === "Escape" && !panel.contains(e.target)) close(true); });
    doc.addEventListener("fde-av-open", function () { if (S.open) close(); });   // one menu open at a time
    S.ui = { wrap: wrap, btn: btn, count: count, panel: panel, list: list, more: more, status: status, all: null };
    return S.ui;
  }

  function mount() {
    var doc = S.doc;
    var inner = doc.querySelector(".topbar-in");
    if (inner && doc.querySelector('meta[name="fde-shell"][content="next"]')) return inner.querySelector(".nb") ? null : mountNextBell(inner);
    var bar = doc.querySelector(".topbar-right") || doc.querySelector(".topbar");
    if (!bar || bar.querySelector(".nb")) return null;
    var wrap = el("div", "nb");
    wrap.hidden = true;
    var btn = el("button", "nb-bell");
    btn.type = "button";
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "nb-panel");
    btn.innerHTML = '<svg class="nb-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + BELL + "</svg>";
    var count = el("span", "nb-count");
    count.hidden = true;
    btn.appendChild(count);
    var panel = el("section", "nb-panel");
    panel.id = "nb-panel";
    panel.hidden = true;
    panel.setAttribute("aria-labelledby", "nb-title");
    var head = el("div", "nb-head");
    var h = el("h2", "nb-title", "Notifications");
    h.id = "nb-title";
    var all = el("button", "btn-soft nb-all", "Mark all read");
    all.type = "button";
    head.append(h, all);
    var list = el("ul", "nb-list");
    var more = el("button", "btn-soft nb-more", "Show older");
    more.type = "button";
    more.hidden = true;
    var status = el("p", "nb-status");
    status.setAttribute("role", "status");
    panel.append(head, status, list, more);
    wrap.append(btn, panel);
    var badge = bar.querySelector(".id-badge");
    bar.insertBefore(wrap, badge && badge.parentNode === bar ? badge : null);

    btn.addEventListener("click", function () { S.open ? close() : openPanel(); });
    all.addEventListener("click", markAll);
    more.addEventListener("click", function () { load(true); });
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); close(true); } });
    doc.addEventListener("click", function (e) { if (S.open && !wrap.contains(e.target)) close(); });
    doc.addEventListener("keydown", function (e) { if (S.open && e.key === "Escape" && !panel.contains(e.target)) close(true); });
    S.ui = { wrap: wrap, btn: btn, count: count, panel: panel, list: list, more: more, status: status, all: all };
    return S.ui;
  }

  function setUnread(n) {
    S.unread = Math.max(0, Number(n) || 0);
    var u = S.ui;
    if (!u) return;
    u.wrap.hidden = false;
    if (S.nextShell) {
      u.count.hidden = !S.deadline;
      u.wrap.classList.toggle("is-late", !!S.late);
      u.btn.setAttribute("aria-label", "Notifications" + (S.late ? ", a deadline was missed" : S.deadline ? ", a deadline is coming up" : "") + (S.unread ? ", " + S.unread + " unread" : ", none unread"));
      if (u.all) u.all.disabled = S.unread === 0;
      return;
    }
    u.count.hidden = S.unread === 0;
    u.count.textContent = badgeWord(S.unread);
    u.btn.setAttribute("aria-label", S.unread ? "Notifications, " + S.unread + " unread" : "Notifications, none unread");
    if (u.all) u.all.disabled = S.unread === 0;
  }

  function renderItem(it) {
    var li = el("li", "nb-item");
    if (!it.read) li.classList.add("is-new");
    var top = el("div", "nb-meta");
    if (S.nextShell) {
      var t = typeOf(it), kind = el("span", "nb-type nb-type-" + t);
      kind.innerHTML = typeIcon(t);
      kind.appendChild(el("span", null, TYPE_WORD[t]));
      li.setAttribute("data-type", t);
      top.appendChild(kind);
      if (!it.read) top.appendChild(el("span", "nb-new", "New"));
    } else {
      if (!it.read) top.appendChild(el("span", "nb-new", "New"));
      top.appendChild(el("span", "nb-kind", KIND_WORD[it.kind] || "Update"));
    }
    top.appendChild(el("span", "nb-time", ago(it.createdAt)));
    li.appendChild(top);
    li.appendChild(el("p", "nb-item-title", it.title || "Notification"));
    if (it.body) li.appendChild(el("p", "nb-item-body", it.body));
    var acts = el("div", "nb-acts");
    var href = safeHref(it.link, S.base);
    if (href) {
      var a = el("a", "nb-open", "Open");
      a.href = href;
      if (/^https:/i.test(href)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
      acts.appendChild(a);
    }
    var hide = el("button", "nb-hide", "Hide");
    hide.type = "button";
    hide.setAttribute("aria-label", "Hide " + (it.title || "notification"));
    hide.addEventListener("click", function () { dismiss(it.id, li); });
    acts.appendChild(hide);
    li.appendChild(acts);
    return li;
  }

  function render() {
    var u = S.ui;
    var shown = S.nextShell ? S.items.filter(function (x) { return typeOf(x) === "late"; }).concat(S.items.filter(function (x) { return typeOf(x) !== "late"; })) : S.items;
    u.list.replaceChildren.apply(u.list, shown.map(renderItem));
    u.more.hidden = !S.next;
    u.status.textContent = S.items.length ? "" : "You're all caught up.";
  }

  async function load(older) {
    var q = "/notifications?limit=" + PAGE + (older && S.next ? "&before=" + encodeURIComponent(S.next) : "");
    if (!older) S.ui.status.textContent = "Loading…";
    var r = await call(q);
    if (!r) { if (!older) S.ui.status.textContent = "Notifications couldn't load. Try again in a moment."; return; }
    var items = Array.isArray(r.items) ? r.items.filter(function (x) { return x && typeof x.id === "string"; }) : [];
    S.items = older ? S.items.concat(items) : items;
    S.next = r.next || null;
    if (r.unread != null) setUnread(r.unread);
    render();
    var fresh = items.filter(function (x) { return !x.read; }).map(function (x) { return x.id; });
    if (fresh.length) {
      var m = await call("/notifications/read", { ids: fresh });
      if (m) S.deadline = S.late = false;
      if (m && m.unread != null) setUnread(m.unread);
    }
  }

  function openPanel() {
    S.open = true;
    S.ui.btn.setAttribute("aria-expanded", "true");
    S.ui.panel.hidden = false;
    S.ui.panel.setAttribute("tabindex", "-1");
    S.ui.panel.focus();
    load(false);
  }
  function close(refocus) {
    S.open = false;
    S.ui.btn.setAttribute("aria-expanded", "false");
    S.ui.panel.hidden = true;
    S.items.forEach(function (x) { x.read = true; });
    if (refocus) S.ui.btn.focus();
  }

  async function markAll() {
    var r = await call("/notifications/read", { all: true });
    if (!r) return;
    S.items.forEach(function (x) { x.read = true; });
    setUnread(r.unread || 0);
    render();
  }

  async function dismiss(id, li) {
    var r = await call("/notifications/dismiss", { id: id });
    if (!r) return;
    var at = S.items.findIndex(function (x) { return x.id === id; });
    S.items = S.items.filter(function (x) { return x.id !== id; });
    render();
    // Keep keyboard focus in the list: the item that slid into place, else the bell.
    var hides = S.ui.list.querySelectorAll(".nb-hide");
    var target = hides[Math.min(Math.max(at, 0), hides.length - 1)];
    (target || S.ui.btn).focus();
  }

  async function poll() {
    if (S.doc.hidden) return;
    if (S.nextShell) {
      // The unread list itself (GET marks nothing read), so the bell knows whether a deadline is waiting.
      var l = await call("/notifications?unread=1&limit=" + PAGE);
      if (!l) return;
      var un = Array.isArray(l.items) ? l.items.filter(function (x) { return x && !x.read; }) : [];
      S.late = un.some(function (x) { return typeOf(x) === "late"; });
      S.deadline = S.late || un.some(function (x) { return typeOf(x) === "deadline"; });
      if (l.unread != null) setUnread(l.unread); else setUnread(un.length);
      return;
    }
    var r = await call("/notifications/unread-count");
    if (r && r.unread != null) setUnread(r.unread);
  }

  /* ---- sticky banners ---- */
  async function banners() {
    var r = await call("/notifications/banners");
    var items = r && Array.isArray(r.items) ? r.items.filter(function (x) { return x && typeof x.id === "string"; }) : [];
    var doc = S.doc;
    var host = doc.querySelector(".nb-banners");
    if (!items.length) { if (host) host.remove(); return; }
    if (!host) {
      host = el("section", "nb-banners");
      host.setAttribute("aria-label", "Announcements");
      var bar = doc.querySelector(".topbar");
      if (bar && bar.parentNode) bar.parentNode.insertBefore(host, bar.nextSibling);
      else doc.body.insertBefore(host, doc.body.firstChild);
    }
    host.replaceChildren.apply(host, items.slice(0, 3).map(function (it) {
      var b = el("div", "nb-banner");
      var words = el("div", "nb-banner-words");
      words.appendChild(el("p", "nb-banner-title", it.title || "Announcement"));
      if (it.body) words.appendChild(el("p", "nb-banner-body", it.body));
      var href = safeHref(it.link, S.base);
      if (href) {
        var a = el("a", "nb-banner-link", "Open");
        a.href = href;
        if (/^https:/i.test(href)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
        words.appendChild(a);
      }
      var x = el("button", "btn-soft nb-banner-close", "Close");
      x.type = "button";
      x.setAttribute("aria-label", "Close announcement: " + (it.title || ""));
      x.addEventListener("click", async function () {
        var d = await call("/notifications/dismiss", { id: it.id });
        if (!d) return;
        b.remove();
        if (!host.children.length) host.remove();
      });
      b.append(words, x);
      return b;
    }));
  }

  function stop() {
    S.off = true;
    if (S.timer) root.clearInterval(S.timer);
    if (S.ui) S.ui.wrap.hidden = true;
  }

  function init(doc) {
    S.doc = doc || root.document;
    if (!S.doc || !mount()) return false;
    S.base = siteRoot(S.doc);
    poll();
    banners();
    S.timer = root.setInterval(poll, POLL_MS);
    S.doc.addEventListener("visibilitychange", function () { if (!S.doc.hidden) poll(); });
    return true;
  }

  root.FDENotifications = { init: init, _test: { safeHref: safeHref, ago: ago, badgeWord: badgeWord, typeOf: typeOf, state: S } };
})(typeof window !== "undefined" ? window : globalThis);
