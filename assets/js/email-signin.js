/* email-signin.js: the learner side of email sign-in. auth.js loads it when the
   page opens from an emailed link (#signin=… or #invite=…), and on the sign-in
   card to offer email when the backend has it switched on. On the older pages that
   is a link under the access code; on the pages in next/ email comes first.

   Links are used only when the learner presses a button on the page, never on
   load: mail scanners (Outlook Safe Links and the like) open links to check them,
   and a link that died on open would be dead before the learner ever clicked.
   The token is taken out of the address bar at once, kept in memory, and sent by
   POST. Nothing here stores the email address. */
(function () {
  "use strict";
  const RUN = () => String(window.FDE_RUN_URL || "").replace(/\/$/, "");
  const HASH_RE = /^#(signin|invite)=([0-9a-f]{64})$/;

  // Reads #signin=… / #invite=… and scrubs it from the address bar and history.
  function takeLink() {
    const m = HASH_RE.exec(String((window.location && window.location.hash) || ""));
    if (!m) return null;
    try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) { /* keep going */ }
    return { kind: m[1], token: m[2] };
  }

  async function post(path, body) {
    const base = RUN();
    if (!base) return { status: 0, data: null };
    try {
      const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      let data = null;
      try { data = await r.json(); } catch (e) { data = null; }
      return { status: r.status, data };
    } catch (e) { return { status: 0, data: null }; }
  }

  let statusPromise = null;
  function emailSigninOn() {
    if (!statusPromise) {
      const base = RUN();
      statusPromise = !base ? Promise.resolve(false) : fetch(base + "/auth/email/status")
        .then(r => (r.ok ? r.json() : null)).then(d => !!(d && d.on)).catch(() => false);
    }
    return statusPromise;
  }

  const UNAVAILABLE = "Sign-in is temporarily unavailable. Check your connection and try again.";
  const BUSY = "Too many tries just now. Wait a few minutes, then try again.";

  // Set by auth.js on the pages in next/: { privacy: the notice's address, started: someone has pressed something in the
  // card }. null draws the older pages' card.
  let look = null;

  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(k => n.setAttribute(k, attrs[k]));
    if (text != null) n.textContent = text;
    return n;
  }
  function altButton(text) {
    if (look) return el("button", { type: "button", class: "btn btn-quiet lc-alt" }, text);
    const b = el("button", { type: "button", class: "lc-alt" }, text);
    b.style.cssText = "background:none;border:0;padding:0;margin-top:14px;font:inherit;font-size:14px;color:var(--accent);text-decoration:underline;cursor:pointer";
    return b;
  }
  function plainInput(id, type, autocomplete) {
    const i = el("input", { id, type, class: "lc-input", autocomplete, spellcheck: "false", maxlength: "254" });
    if (look) return i;
    i.style.textTransform = "none";
    i.style.letterSpacing = "0";
    return i;
  }

  // A full-screen card of its own, for pages opened from an emailed link.
  function ownOverlay() {
    const o = el("div", { class: "login-overlay", role: "dialog", "aria-modal": "true", "aria-labelledby": "es-title" });
    const card = el("div", { class: "login-card" });
    o.appendChild(card);
    document.body.appendChild(o);
    Array.from(document.body.children).forEach(node => {
      if (node === o || node.tagName === "SCRIPT") return;
      node.inert = true;
      node.setAttribute("aria-hidden", "true");
    });
    return card;
  }

  function frame(card, title, lead) {
    card.replaceChildren();
    card.appendChild(el("div", { class: "lc-brand" }, "FDE program"));
    card.appendChild(el("h2", { id: "es-title" }, title));
    if (look && card.parentNode) card.parentNode.setAttribute("aria-labelledby", "es-title");
    if (lead) card.appendChild(el("p", {}, lead));
    const err = el("div", { class: "lc-err", role: "status", "aria-live": "polite" });
    return err;
  }
  // The notice's link closes the card, so the second button goes in above it.
  function foot(card) {
    if (!look) return;
    const p = el("p", { class: "lc-privacy" });
    p.appendChild(el("a", { href: look.privacy }, "How we use your data"));
    card.appendChild(p);
  }
  function addAlt(card, b) { card.insertBefore(b, look ? card.querySelector(".lc-privacy") : null); }

  function busy(btn, err, on) {
    btn.disabled = on;
    if (on) err.textContent = "";
  }

  // Email, then the 6-digit code (or the link in the same email).
  function emailForm(card, done, opts) {
    const first = look && opts && opts.back;   // the first card someone sees, not the way out of a dead link
    const err = frame(card, first ? "Sign in" : "Sign in with your email",
      first ? "" : (opts && opts.lead) || "We'll email you a sign-in link and a 6-digit code. Use whichever is easier.");
    const label = el("label", { class: "lc-label", for: "es-email" }, "Email");
    const inp = plainInput("es-email", "email", "email");
    const go = el("button", { type: "button", class: "btn lc-go" }, "Email me a sign-in link");
    card.append(label, inp, go, err);
    if (opts && opts.back) { const b = altButton(look ? "Use an access code" : "Use my access code instead"); b.addEventListener("click", opts.back); card.appendChild(b); }
    foot(card);
    async function send() {
      if (go.disabled) return;
      const email = inp.value.trim();
      if (!email) { err.textContent = "Enter the email your trainer has for you."; inp.focus(); return; }
      busy(go, err, true);
      const r = await post("/auth/email/start", { email });
      busy(go, err, false);
      if (!card.contains(go)) return;   // they went to their access code meanwhile
      if (r.status === 200) { codeForm(card, done, email, opts); return; }
      err.textContent = r.status === 400 ? "That doesn't look like an email address."
        : r.status === 429 ? BUSY : UNAVAILABLE;
      inp.focus();
    }
    go.addEventListener("click", send);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") send(); });
    setTimeout(() => inp.focus(), 50);
  }

  function codeForm(card, done, email, opts) {
    const err = frame(card, "Check your email", look
      ? "If " + email + " is on your trainer’s list, a link and a code are on the way. Both work once, for 10 minutes."
      : "If that address is on your trainer's list, a sign-in email is on its way. Open its link, or type its 6-digit code here. Both work once, for 10 minutes.");
    const label = el("label", { class: "lc-label", for: "es-code" }, "6-digit code");
    const inp = plainInput("es-code", "text", "one-time-code");
    inp.setAttribute("inputmode", "numeric");
    inp.setAttribute("maxlength", "6");
    const go = el("button", { type: "button", class: "btn lc-go" }, "Sign in");
    const again = altButton("Send another email");
    again.addEventListener("click", () => emailForm(card, done, opts));
    card.append(label, inp, go, err, again);
    foot(card);
    // A code copied with its gap ("123 456") is longer than the field, which would cut its last digit.
    if (look) inp.addEventListener("paste", e => {
      const digits = String((e.clipboardData && e.clipboardData.getData("text")) || "").replace(/\D/g, "");
      if (digits.length === 6) { e.preventDefault(); inp.value = digits; }
    });
    async function verify() {
      if (go.disabled) return;
      const code = inp.value.replace(/\s+/g, "");
      if (!/^\d{6}$/.test(code)) { err.textContent = "Type the 6 digits from the email."; inp.focus(); return; }
      busy(go, err, true);
      const r = await post("/auth/email/verify", { email, code });
      if (r.status === 200 && r.data && r.data.ok) { done(r.data); return; }
      busy(go, err, false);
      err.textContent = r.status === 401 ? "That code didn't work. Use the newest email, or send another."
        : r.status === 429 ? BUSY : UNAVAILABLE;
      inp.focus();
    }
    go.addEventListener("click", verify);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") verify(); });
    setTimeout(() => inp.focus(), 50);
  }

  // #signin=…: one press uses the link.
  function signinLink(card, token, done) {
    const err = frame(card, "Finish signing in", "Press the button to sign in on this device.");
    const go = el("button", { type: "button", class: "btn lc-go" }, "Sign in");
    card.append(go, err);
    foot(card);
    go.addEventListener("click", async () => {
      busy(go, err, true);
      const r = await post("/auth/email/link", { token });
      if (r.status === 200 && r.data && r.data.ok) { done(r.data); return; }
      if (r.status === 401) {
        emailForm(card, done, { lead: "That sign-in link was already used or has expired. Each link works once, for 10 minutes. Send yourself a new one." });
        return;
      }
      busy(go, err, false);
      err.textContent = r.status === 429 ? BUSY : r.status === 404 ? "Email sign-in isn't switched on yet. Use your access code." : UNAVAILABLE;
      go.focus();
    });
    setTimeout(() => go.focus(), 50);
  }

  const INVITE_ERRORS = {
    bad_code: "That access code wasn't recognized. Check it and try again.",
    name_mismatch: "That access code doesn't match this invite. Use your own code, or ask your trainer.",
    bad_invite: "This invite link was already used or has expired. Each link works once, within 48 hours. If you already finished setup, sign in with your email. Otherwise ask your trainer to resend the invite.",
    invite_locked: "That was the 5th wrong access code, so this invite link is now locked. Ask your trainer to resend the invite.",
    name_shared: "Your trainer needs to add your email by hand. Sign in with your access code for now, and let your trainer know.",
    email_in_use: "This email is already tied to another login. Ask your trainer.",
    login_has_email: "Your login already has a different email for signing in. Use that one, or ask your trainer.",
    email_signin_off: "Email sign-in isn't switched on yet. Use your access code.",
    try_later: BUSY,
  };

  // #invite=…: one press signs the learner in and ties the email to their login.
  // Nothing is sent until the press, so a mail scanner opening the page can't use
  // the link. Invites sent before Dec 7 answer code_needed: then the access code
  // field appears, once.
  function inviteLink(card, token, done) {
    let err = frame(card, "Finish setting up",
      "Press the button to sign in. After this you can sign in with just your email.");
    const go = el("button", { type: "button", class: "btn lc-go" }, "Sign in");
    card.append(go, err);
    foot(card);
    let inp = null;
    function askCode() {
      err = frame(card, "Finish setting up", "This older invite needs the access code from your trainer, once. After this you can sign in with just your email.");
      const label = el("label", { class: "lc-label", for: "es-invite-code" }, "Access code");
      inp = el("input", { id: "es-invite-code", type: "text", class: "lc-input", autocomplete: "off", spellcheck: "false", maxlength: "128" });
      card.append(label, inp, go, err);
      foot(card);
      go.textContent = "Finish setup";
      inp.addEventListener("keydown", e => { if (e.key === "Enter") claim(); });
      setTimeout(() => inp.focus(), 50);
    }
    async function claim() {
      if (go.disabled) return;
      const code = inp ? inp.value.trim() : "";
      if (inp && !code) { err.textContent = "Type your access code."; inp.focus(); return; }
      busy(go, err, true);
      const r = await post("/auth/email/claim", inp ? { token, code } : { token });
      if (r.status === 200 && r.data && r.data.ok) { done(r.data); return; }
      busy(go, err, false);
      if (!card.contains(go)) return;   // they went to their email meanwhile
      const why = r.data && r.data.error;
      if (why === "code_needed" && !inp) { askCode(); return; }
      err.textContent = INVITE_ERRORS[why] || (r.status === 0 || r.status >= 500 ? UNAVAILABLE : inp ? INVITE_ERRORS.bad_code : INVITE_ERRORS.bad_invite);
      const left = r.data && r.data.left;
      if (left > 0 && left <= 2) err.textContent += " " + left + (left === 1 ? " try" : " tries") + " left before this link locks.";
      if (why === "invite_locked") { go.disabled = true; if (inp) inp.disabled = true; }
      if (why === "bad_invite") {
        const b = altButton("Sign in with my email");
        b.addEventListener("click", () => emailForm(card, done));
        if (!card.querySelector(".lc-alt")) addAlt(card, b);
      }
      (inp || go).focus();
    }
    go.addEventListener("click", claim);
    setTimeout(() => go.focus(), 50);
  }

  window.FDEEmailSignin = {
    takeLink,
    // For a page opened from an emailed link. done(result) gets {token, name, role}.
    showLink(link, done, nextLook) {
      look = nextLook || null;
      const card = ownOverlay();
      if (link.kind === "invite") inviteLink(card, link.token, done);
      else signinLink(card, link.token, done);
    },
    // Adds the email way in to the access-code card when it's switched on. On the pages in next/ the email form then
    // takes the card's place, unless someone has already started on the card in front of them.
    offer(card, done, nextLook) {
      if (!card) return;
      look = nextLook || null;
      return emailSigninOn().then(on => {
        if (!on || card.querySelector(".lc-alt")) return;
        const b = altButton(look ? "Use my email instead" : "Sign in with email instead");
        addAlt(card, b);
        const saved = Array.from(card.childNodes), code = card.querySelector(".lc-input");
        const back = () => {
          card.replaceChildren(...saved);
          if (!look) return;
          card.parentNode.setAttribute("aria-labelledby", "login-title");
          code.focus();
        };
        const byEmail = () => emailForm(card, done, { back });
        b.addEventListener("click", byEmail);
        if (look && !look.started && !code.value) byEmail();
      });
    },
  };
})();
