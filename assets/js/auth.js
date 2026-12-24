/* auth.js — lightweight identity gate. First visit: enter access code -> the
   Worker validates it (server-side, against KV logins + a hardcoded fallback) and
   issues an HMAC-signed session token. No codes/hashes ship in page source anymore.
   On success we store the identity ({code,name,role}) AND the session token in
   localStorage; the token is sent as a bearer on trainer API calls. Sets
   window.FDE_getIdentity(). Not bank-grade, but validation now lives on the server. */
(function () {
  const KEY = "fde_identity";
  const TOKEN_KEY = "fde_session";
  const RUN = (window.FDE_RUN_URL || "").replace(/\/$/, "");
  const AUTH_BASE = document.currentScript && document.currentScript.src
    ? new URL(".", document.currentScript.src).href
    : "assets/js/";
  function get() {
    let idt = null;
    try { idt = JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; }
    // An email sign-in has no access code to fall back on: once its 30-day session
    // runs out, forget it so the sign-in card shows instead of features quietly failing.
    if (idt && idt.via === "email" && emailSessionExpired(idt.code)) { clear(); return null; }
    return idt;
  }
  function emailSessionExpired(token) {
    try {
      const b64 = String(token || "").split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
      const exp = JSON.parse(atob(b64)).exp;
      return typeof exp === "number" && exp < Date.now();
    } catch (e) { return false; }
  }
  function set(idt, token) {
    localStorage.setItem(KEY, JSON.stringify(idt));
    localStorage.setItem("fde_trainee_id", idt.code);
    localStorage.setItem("fde_trainee_name", idt.name);
    if (token) localStorage.setItem(TOKEN_KEY, token);
  }
  function clear() {
    localStorage.removeItem(KEY);
    localStorage.removeItem(TOKEN_KEY);
  }
  // Server-side validation: keep an invalid code distinct from an unavailable
  // sign-in service so learners get an honest recovery action. Never throws.
  async function resolve(code) {
    const c = (code || "").trim();
    if (!c) return { status: "invalid" };
    if (!RUN) return { status: "unavailable" };
    try {
      const r = await fetch(RUN + "/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: c }),
      });
      const data = await r.json();
      if (r.ok && data && data.ok) {
        return { status: "ok", idt: { code: c, name: data.name, role: data.role }, token: data.token };
      }
      if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 404) {
        return { status: "invalid" };
      }
      return { status: "unavailable" };
    } catch (e) { return { status: "unavailable" }; }
  }
  // Trainer-only nav link: shown site-wide (auth.js is global) when the session
  // role is "trainer". Learners never see it. Server still enforces trainer on
  // every /trainer/* route — this link is convenience, not the access control.
  function trainerNav(idt) {
    if (!idt || idt.role !== "trainer") return;
    const center = document.querySelector(".topbar-center");
    if (!center || center.querySelector(".trainer-nav")) return;
    // Derive the path to the desk from an existing site-root link (brand/Home
    // point at .../index.html), so the link resolves from subpages (weeks/, atlas/)
    // too — they use relative ../../ prefixes, not absolute paths.
    // The desk lives in the new design (next/trainer.html); the old trainer.html only forwards there.
    let href = "next/trainer.html";
    const root = document.querySelector('.topbar a[href$="index.html"]');
    if (root) href = root.getAttribute("href").replace(/index\.html$/, "next/trainer.html");
    const a = document.createElement("a");
    a.className = "topnav trainer-nav";
    a.href = href;
    a.textContent = "Trainer Dashboard";
    center.appendChild(a);
  }
  // Client lead link for any signed-in session, next to the other program pages.
  // The page itself says plainly when the cohort's lead isn't open yet.
  function leadNav(idt) {
    if (!idt) return;
    const center = document.querySelector(".topbar-center");
    if (!center || center.querySelector(".lead-nav")) return;
    let href = "client-lead.html";
    const root = document.querySelector('.topbar a[href$="index.html"]');
    if (root) href = root.getAttribute("href").replace(/index\.html$/, "client-lead.html");
    const a = document.createElement("a");
    a.className = "topnav lead-nav";
    a.href = href;
    a.textContent = "Client Lead";
    if (idt.role === "qc") { a.href = href + "#requirements"; a.textContent = "Client brief"; }   // QC reads briefs only
    if (/(^|\/)client-lead\.html$/.test(location.pathname)) a.setAttribute("aria-current", "page");
    center.appendChild(a);
  }
  function badge(idt) {
    // Mount into the navbar's right zone when present (3-zone topbar); fall
    // back to the bar itself on pages with the older single-row topbar.
    const bar = document.querySelector(".topbar-right") || document.querySelector(".topbar");
    if (!bar) return;
    let b = bar.querySelector(".id-badge");
    if (!b) { b = document.createElement("span"); b.className = "id-badge"; bar.appendChild(b); }
    const dot = document.createElement("span"); dot.className = "dot";
    const name = document.createElement("span"); name.textContent = String(idt.name || "Learner");
    const logout = document.createElement("a"); logout.href = "#"; logout.className = "logout"; logout.textContent = "log out";
    b.replaceChildren(dot, name);
    if (idt.role === "trainer") { const role = document.createElement("span"); role.className = "role"; role.textContent = "trainer"; b.appendChild(role); }
    // A QC auditor's login is view-only, so the badge says so (owner, Dec 18: a QC role that "can see all the
    // information" without performing actions).
    if (idt.role === "qc") { const role = document.createElement("span"); role.className = "role"; role.textContent = "QC, view only"; b.appendChild(role); }
    b.append(" ", logout);
    logout.addEventListener("click", e => { e.preventDefault(); clear(); location.reload(); });
  }
  function overlay() {
    const o = document.createElement("div");
    o.className = "login-overlay";
    o.setAttribute("role", "dialog");
    o.setAttribute("aria-modal", "true");
    o.setAttribute("aria-labelledby", "login-title");
    o.innerHTML =
      '<div class="login-card">' +
        '<div class="lc-brand">FDE program</div>' +
        '<h2 id="login-title">Sign in to continue</h2>' +
        '<p>Use the access code from your trainer. It connects saved readings, checks, and surveys to your learner profile.</p>' +
        '<label class="lc-label" for="fde-access-code">Access code</label>' +
        '<input id="fde-access-code" type="text" class="lc-input" autocomplete="off" spellcheck="false" maxlength="128" aria-describedby="login-error">' +
        '<button class="btn lc-go" type="button">Sign in</button>' +
        '<div class="lc-err" id="login-error" role="status" aria-live="polite"></div>' +
        '<p class="lc-privacy"><a></a></p>' +
      '</div>';
    // The privacy notice is readable before signing in (that page loads no sign-in).
    const pv = o.querySelector(".lc-privacy a");
    if (pv) { pv.href = AUTH_BASE + "../../next/privacy.html"; pv.textContent = "How we use your data"; }
    document.body.appendChild(o);
    Array.from(document.body.children).forEach(node => {
      if (node === o || node.tagName === "SCRIPT") return;
      node.inert = true;
      node.setAttribute("aria-hidden", "true");
    });
    const inp = o.querySelector(".lc-input"), err = o.querySelector(".lc-err"), go = o.querySelector(".lc-go");
    async function submit() {
      go.disabled = true; o.setAttribute("aria-busy", "true"); err.textContent = "";
      const m = await resolve(inp.value);
      if (m.status === "ok") { set(m.idt, m.token); location.reload(); return; }
      err.textContent = m.status === "invalid"
        ? "That code wasn’t recognized. Check it, or ask your trainer for a new code."
        : "Sign-in is temporarily unavailable. Your code was not changed. Check your connection and try again.";
      go.disabled = false; o.removeAttribute("aria-busy"); inp.focus();
    }
    go.addEventListener("click", submit);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") submit(); });
    o.addEventListener("keydown", e => {
      if (e.key !== "Tab") return;
      // The card can switch to the email form (email-signin.js), so look up what is
      // focusable now rather than trusting the first two fields.
      let focusable = typeof o.querySelectorAll === "function"
        ? Array.from(o.querySelectorAll("input, button, a[href]")).filter(node => !node.disabled)
        : [];
      if (!focusable.length) focusable = [inp, go].filter(node => !node.disabled);
      if (!focusable.length) { e.preventDefault(); return; }
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    setTimeout(() => inp.focus(), 50);
    offerEmail(o.querySelector(".login-card"));
  }

  // Email sign-in (email-signin.js). The session token stands in where the site sends
  // an access code today; the backend accepts either. via:"email" tells
  // ensureSession there is no code to re-mint a lapsed session with.
  function signedInByEmail(r) {
    set({ code: r.token, name: r.name, role: r.role, via: "email" }, r.token);
    location.reload();
  }
  function loadEmailSignin() {
    return loadScriptOnce(AUTH_BASE + "email-signin.js", () => !!window.FDEEmailSignin);
  }
  function offerEmail(card) {
    if (!card || !RUN) return;
    loadEmailSignin().then(() => window.FDEEmailSignin.offer(card, signedInByEmail)).catch(() => { /* access codes still work */ });
  }
  function emailLinkInHash() {
    const h = String((typeof location !== "undefined" && location && location.hash) || "");
    return /^#(signin|invite)=[0-9a-f]{64}$/.test(h);
  }
  // Sessions expire (~30 days) but the identity record does not, so a learner keeps
  // their badge and every code-authenticated feature while token-gated calls quietly
  // 401. The access code is already in localStorage, so a lapsed session can be
  // re-minted silently. Returns a fresh token, or "" if the code no longer resolves.
  async function ensureSession(force) {
    if (!force) {
      const t = localStorage.getItem(TOKEN_KEY);
      if (t) return t;
    }
    const idt = get();
    if (!idt || !idt.code) return "";
    if (idt.via === "email") {
      // No access code to re-mint with: the learner signs in by email again.
      if (!force) return idt.code;
      clear();
      return "";
    }
    const m = await resolve(idt.code);
    if (m.status !== "ok") return "";
    set(m.idt, m.token);
    return m.token;
  }

  function loadScriptOnce(src, ready) {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (ready()) return Promise.resolve();
      return new Promise((resolve, reject) => {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
      });
    }
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", reject, { once: true });
      document.head.appendChild(script);
    });
  }

  async function initBatchContext() {
    const bar = document.querySelector(".topbar-right") || document.querySelector(".topbar");
    if (bar && !bar.querySelector("[data-batch-context]")) {
      const host = document.createElement("div");
      host.className = "batch-context batch-context--compact";
      host.setAttribute("data-batch-context", "");
      host.textContent = "Loading batch…";
      bar.insertBefore(host, bar.firstChild);
    }
    try {
      await loadScriptOnce(AUTH_BASE + "curriculum-config.js", () => !!window.FDE_CURRICULUM_CONFIG);
      await loadScriptOnce(AUTH_BASE + "batch-context.js", () => !!window.FDEBatchContext);
      if (!window.FDEBatchContext.init(document, window.FDE_CURRICULUM_CONFIG, window.localStorage)) {
        throw new Error("Batch context failed to mount");
      }
    } catch (error) {
      document.querySelectorAll("[data-batch-context]").forEach(host => {
        host.textContent = "Batch context unavailable";
        host.setAttribute("role", "status");
        host.classList.add("batch-context-error");
      });
      if (!document.body.hasAttribute("data-curriculum-model") && !document.getElementById("curriculum-model-status")) {
        const status = document.createElement("section");
        status.id = "curriculum-model-status";
        status.className = "curriculum-model-empty";
        status.setAttribute("role", "alert");
        status.textContent = "Curriculum context failed to load. Reload the page to try again.";
        const insertion = document.querySelector(".hub-launcher") || document.querySelector(".tr-curriculum") || document.getElementById("cal") || document.querySelector("main") || document.querySelector("[data-curriculum-surface]");
        if (insertion && insertion.parentNode) insertion.parentNode.insertBefore(status, insertion);
        else document.body.appendChild(status);
      }
    }
  }

  // Shared AI look + pause notice (every page), then the bell for signed-in people.
  async function initAiAndBell(idt) {
    try { if (!window.FDEAI) await loadScriptOnce(AUTH_BASE + "ai-kit.js", () => !!window.FDEAI); } catch (e) { /* AI notice is optional */ }
    if (!idt || idt.role === "qc") return;   // a QC login has no alerts to show
    try {
      if (!window.FDENotifications) await loadScriptOnce(AUTH_BASE + "notifications.js", () => !!window.FDENotifications);
      window.FDENotifications.init(document);
    } catch (e) { /* the bell stays away; nothing else depends on it */ }
  }

  window.FDE_getIdentity = get;
  window.FDE_ensureSession = ensureSession;
  document.addEventListener("DOMContentLoaded", () => {
    initBatchContext();
    // Opened from an emailed sign-in or invite link: that card comes first, even for
    // someone already signed in on this device.
    if (RUN && emailLinkInHash()) {
      loadEmailSignin().then(() => {
        const link = window.FDEEmailSignin.takeLink();
        if (link) window.FDEEmailSignin.showLink(link, signedInByEmail);
      }).catch(() => { if (!get()) overlay(); });
      initAiAndBell(get());
      return;
    }
    const idt = get();
    if (idt) { window.FDE_IDENTITY = idt; if (idt.role === "trainer") document.body.classList.add("is-trainer"); if (idt.role === "qc") document.body.classList.add("is-qc"); trainerNav(idt); leadNav(idt); badge(idt); }
    if (idt && idt.role === "learner") {
      loadScriptOnce(AUTH_BASE + "privacy-notice.js", () => !!window.FDEPrivacyNotice)
        .then(() => window.FDEPrivacyNotice.check())
        .catch(() => { /* the notice never blocks learning */ });
    }
    // Only someone with no saved identity is asked to sign in. (Trainers and owners
    // have an identity too; tying this to the learner check above sent them back to
    // the sign-in card on every page load.)
    if (!idt) overlay();
    initAiAndBell(idt);
  });
})();
