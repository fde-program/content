/* privacy-notice.js — first-login privacy notice for learners.
 *
 * auth.js loads this for signed-in learners only. It asks the Worker whether the
 * learner has accepted the current notice (GET /auth/privacy). If not, it shows the
 * notice once; ticking the box and pressing Continue records the version and time
 * on the learner's profile (POST /auth/privacy/ack), where trainers can see it.
 *
 * NOTICE_VERSION must match PRIVACY_NOTICE_VERSION in fde-backend. Bump both, and
 * next/privacy.html, whenever the wording changes, so every learner sees it again.
 *
 * It never blocks learning on a failure: if the Worker doesn't have the route yet
 * or can't be reached, the page carries on and the learner is asked next time.
 */
(function () {
  "use strict";

  var NOTICE_VERSION = "2026-12-15";
  var OK_KEY = "fde_privacy_ok";
  var RUN = (window.FDE_RUN_URL || "https://fde-backend.jestercharles.workers.dev").replace(/\/$/, "");
  var BASE = document.currentScript && document.currentScript.src
    ? new URL("../../", document.currentScript.src).href
    : "";

  var ITEMS = [
    ["What we keep", "your name and access code, your email address if you sign in by email, your progress, check and quiz answers, surveys, daily summaries, interview and system design results, and what you type or say to the site's assistants and client leads. We also keep the cloud you picked (AWS or Google Cloud), your fork's link, the pull requests into your fork's main branch each week, and how many AI requests you made each day and what they cost. For each lesson day, we keep which chapters you reached and which checks you answered, by position only and not what you wrote, so your trainer can see how far into each day you got."],
    ["How long", "the plan is to delete your detailed data, including progress, answers, chats, scores, reports and AI call logs, 14 days after your cohort's last class day. That automatic deletion isn't switched on yet, so until it is, your data stays until the FDE program team deletes it. Your trainer can have it deleted for you at any time."],
    ["After deletion", "the FDE program may keep a short record, with your name, cohort, dates, days completed and best interview, design and pair scores, to answer later recruiting inquiries. What that record holds and how long it's kept are still being decided, and you'll be asked to read this notice again when they are."],
    ["Who sees it", "you, your trainers and the program owner. Client leads and other learners don't see your interview or design results."],
    ["AI providers", "your messages go to Anthropic's Claude API to get a reply. Before anything is sent, the site removes text that looks like an email address, phone number, card or ID number, or key. Each call is logged in Langfuse under a coded id instead of your name, and trainers can match that id to you to review and fix problems. Your trainers and the program owner may also read your chats and these logs to improve the lessons, prompts and the site. Your name can still appear in the chat text itself, for example when a client lead greets you. The FDE program doesn't use your data to train AI models, and Anthropic doesn't train on API data."],
    ["Your app's AI calls", "when your own app calls a model with your gateway key, the FDE program's gateway sends it to Amazon Bedrock after the same text removal, and logs the text your app sent and the reply in Langfuse under your coded id."],
    ["Flags", "the site flags messages that look like prompt injection or an attempt to break the site or a client lead, and your trainers can see those flags and read the flagged message."],
    ["Other services", "Cloudflare runs the site's backend and stores your data. Resend sends your sign-in emails. GitHub hosts your fork. In the Week 2 retrieval demos, Cloudflare turns your question into numbers and Chroma Cloud searches the course index with them."],
    // PENDING: once Codex's "improve the model" setting is off for platform-triggered
    // reviews, add that here (and in next/privacy.html).
    ["Your code", "your fork lives in the program's GitHub organization and is public. The platform can read its commits, changed files and pull requests to track your weekly progress and to show your client lead what you've built. Code reviews on your pull requests run with OpenAI Codex."],
    ["Feedback button", "what you send with the Feedback button goes on the program's public GitHub issue board, with the page and section you were on but without your name, email or code. The site removes text that looks like an email address, phone number, key or your own name before filing it. A private note linking the report to you, for trainers only, is deleted with the rest of your data."],
    ["Voice answers", "speaking an answer uses your browser's speech recognition. In Chrome, that sends the audio to Google."],
    ["Your browser", "the site keeps your sign-in and progress in your browser's local storage. It sets no cookies and runs no ads or analytics."],
    ["Please don't share", "passwords, keys, real client or company data, or personal details about anyone, in chats or in your repo."],
    ["Questions or deletion", "ask your trainer. To have your data deleted sooner, ask your trainer for a deletion request, and the FDE program team will delete it."]
  ];

  function remembered() { try { return localStorage.getItem(OK_KEY) === NOTICE_VERSION; } catch (e) { return false; } }
  function remember() { try { localStorage.setItem(OK_KEY, NOTICE_VERSION); } catch (e) {} }

  async function request(path, opts) {
    var token = window.FDE_ensureSession ? await window.FDE_ensureSession() : "";
    if (!token) return null;
    var headers = { authorization: "Bearer " + token };
    if (opts && opts.body) headers["content-type"] = "application/json";
    var r = await fetch(RUN + path, Object.assign({ headers: headers }, opts || {}));
    var data = null;
    try { data = await r.json(); } catch (e) { data = null; }
    return { status: r.status, data: data };
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function show() {
    var o = el("div", "login-overlay privacy-overlay");
    o.setAttribute("role", "dialog");
    o.setAttribute("aria-modal", "true");
    o.setAttribute("aria-labelledby", "privacy-title");
    var card = el("div", "login-card privacy-card");
    var h = el("h2", null, "How the FDE program uses your data");
    h.id = "privacy-title";
    var intro = el("p", null, "Please read this once before you start.");
    var list = el("ul", "privacy-list");
    ITEMS.forEach(function (it) {
      var li = el("li");
      li.appendChild(el("b", null, it[0] + ": "));
      li.appendChild(document.createTextNode(it[1]));
      list.appendChild(li);
    });
    var more = el("p", "privacy-more");
    var a = el("a", null, "Open this notice on its own page");
    a.href = BASE + "next/privacy.html";
    a.target = "_blank";
    a.rel = "noopener";
    more.appendChild(a);
    var row = el("label", "privacy-check");
    var box = document.createElement("input");
    box.type = "checkbox";
    box.id = "privacy-ok";
    row.appendChild(box);
    row.appendChild(document.createTextNode(" I've read this."));
    var go = el("button", "btn lc-go", "Continue");
    go.type = "button";
    go.disabled = true;
    var err = el("div", "lc-err");
    err.setAttribute("role", "status");
    err.setAttribute("aria-live", "polite");
    card.append(h, intro, list, more, row, go, err);
    o.appendChild(card);
    document.body.appendChild(o);

    var hidden = [];
    Array.from(document.body.children).forEach(function (node) {
      if (node === o || node.tagName === "SCRIPT" || node.inert) return;
      node.inert = true;
      node.setAttribute("aria-hidden", "true");
      hidden.push(node);
    });
    function close() {
      hidden.forEach(function (node) { node.inert = false; node.removeAttribute("aria-hidden"); });
      o.remove();
    }

    box.addEventListener("change", function () { go.disabled = !box.checked; });
    go.addEventListener("click", async function () {
      go.disabled = true; err.textContent = "";
      try {
        var r = await request("/auth/privacy/ack", { method: "POST", body: JSON.stringify({ version: NOTICE_VERSION }) });
        if (r && r.status === 200 && r.data && r.data.ok) { remember(); close(); return; }
        if (r && r.status === 409) { err.textContent = "This notice was just updated. Reload the page to read the new version."; return; }
        err.textContent = "That didn't save. Check your connection and press Continue again.";
      } catch (e) {
        err.textContent = "That didn't save. Check your connection and press Continue again.";
      }
      go.disabled = !box.checked;
    });
    o.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var focusable = Array.from(o.querySelectorAll("a, input, button")).filter(function (n) { return !n.disabled; });
      if (!focusable.length) return;
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    setTimeout(function () { box.focus(); }, 50);
  }

  async function check() {
    if (remembered()) return;
    try {
      var r = await request("/auth/privacy");
      if (!r || r.status !== 200 || !r.data || !r.data.ok) return; // route not live yet, or no session
      if (!r.data.needed) { remember(); return; }
      if (r.data.version && r.data.version !== NOTICE_VERSION) return; // stale page; next load picks up the new text
      show();
    } catch (e) { /* never block learning on a failure */ }
  }

  window.FDEPrivacyNotice = { version: NOTICE_VERSION, items: ITEMS, check: check };
})();
