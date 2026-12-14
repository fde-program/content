/* model-key.js: your model key, as one reusable piece. It draws the same cards in two places:
     - the Model key page (model-key.html), mounted into #kp-root;
     - a dialog, opened from the avatar menu's "Model key" row on any page, or from any element with data-model-key.
   Built from the approved draft (fde-program/week2-gateway/design/key-page-draft.html, element map beside it), then
   Charles's Dec 14 asks: learners can find their key again and reuse it; a Rotate button for a leaked key that asks
   why; past 3 rotations a week the next is refused, the card asks what keeps letting the key out (a habit to break),
   and the trainers are told. It talks to fde-backend only:
     GET  /gateway/key          { active, expiresAt, lifetimeDays, endedByTrainer, rotations: { used, limit }, limits }
                                or 503 gateway_off
     POST /gateway/key          {} makes a key when none works; { reason } rotates a live one (429 rotation_limit)
     POST /gateway/key/reveal   { key } the live key again, for its own learner only
     GET  /me/progress          ai.today.byFeature["learner-gateway"].usd, today's spend by the learner's own apps
   A key is shown only on the learner's own press and never written to storage or the console. */
(function (root) {
  "use strict";
  var D = root.document;
  var SELF = (D.currentScript && D.currentScript.src) || "";
  // Outside model-key.html the styles load with the script, from beside it.
  if (SELF && !D.querySelector("link[data-model-key-css]") && D.head) {
    var css = D.createElement("link");
    css.rel = "stylesheet"; css.href = new URL("model-key.css", SELF).href; css.setAttribute("data-model-key-css", "");
    D.head.appendChild(css);
  }
  var FEATURE = "learner-gateway";
  var OPENS = "2026-12-15";                 // Charles, Dec 14: the gateway goes live Tuesday, Dec 15
  var REASON_MIN = 8;                       // fde-backend learner-gateway.js REASON_MIN

  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  async function call(path, method, payload, retried) {
    if (!run()) return { ok: false, status: 0, body: null };
    var t = await token(retried);
    if (!t) return { ok: false, status: 401, body: null };
    var res;
    try {
      res = await root.fetch(run() + path, {
        method: method || "GET",
        headers: Object.assign({ authorization: "Bearer " + t }, payload ? { "content-type": "application/json" } : {}),
        body: payload ? JSON.stringify(payload) : undefined
      });
    } catch (e) { return { ok: false, status: 0, body: null }; }
    if (res.status === 401 && !retried) return call(path, method, payload, true);
    var data = null;
    try { data = await res.json(); } catch (e) { /* empty */ }
    return { ok: res.ok && !!(data && data.ok), status: res.status, body: data };
  }

  function el(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function btn(cls, text) { var b = el("button", "btn " + cls, text); b.type = "button"; return b; }
  function money(x) { return "$" + (Number(x) || 0).toFixed(2); }
  function when(iso) {                                       // "Wed, Dec 16 at 3:12 PM", in the learner's own time zone
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " at " +
      d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  function today() {                                         // YYYY-MM-DD in Eastern time
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }

  // One mounted view: a card area plus the .env card, inside `host`.
  function View(host) {
    this.host = host; this.busy = false; this.limit = 2; this.status = null;
    host.textContent = "";
    this.card = el("section", "kp-card"); this.card.setAttribute("aria-live", "polite");
    this.err = el("p", "kp-err"); this.err.setAttribute("role", "alert");
    host.appendChild(this.card); host.appendChild(this.err); host.appendChild(envCard());
  }
  function envCard() {
    var c = el("section", "kp-card kp-envcard");
    c.appendChild(el("h2", null, "Put it in your .env"));
    c.appendChild(el("p", null, "The last two lines hold the same key. ChatAnthropic reads the first two lines; boto3 reads the third for Titan embeddings."));
    var pre = el("pre", "kp-env"), code = el("code");
    code.textContent = "FDE_GATEWAY_BASE_URL=" + (run() ? run() + "/gateway" : "(the gateway address shows here once the page loads)") +
      "\nFDE_GATEWAY_KEY=fdeg_your_key\nAWS_BEARER_TOKEN_BEDROCK=fdeg_your_key";
    pre.appendChild(code); c.appendChild(pre);
    c.appendChild(el("p", "kp-fine", "Keep .env out of git. A key in a commit can be used by anyone until it ends."));
    return c;
  }
  View.prototype.fill = function (state, title, parts) {
    var c = this.card;
    c.textContent = ""; c.setAttribute("data-state", state);
    c.appendChild(el("h2", null, title));
    (parts || []).forEach(function (p) { if (p) c.appendChild(typeof p === "string" ? el("p", null, p) : p); });
    this.err.textContent = "";
  };
  View.prototype.acts = function (buttons) { var a = el("div", "kp-acts"); buttons.forEach(function (b) { a.appendChild(b); }); return a; };
  View.prototype.keyRow = function (key) {
    var row = el("div", "kp-key"), code = el("code", "kp-keytext", key), copy = btn("btn-quiet", "Copy");
    copy.addEventListener("click", async function () {
      try { await root.navigator.clipboard.writeText(key); copy.textContent = "Copied"; }
      catch (e) { copy.textContent = "Select it and copy"; }
    });
    row.appendChild(code); row.appendChild(copy);
    return row;
  };

  View.prototype.load = async function () {
    var v = this;
    if (!run()) return v.fill("wait", "Model keys aren’t available here", ["This copy of the site isn’t connected to the program’s service."]);
    v.fill("wait", "Checking your key", ["One moment."]);
    var r = await call("/gateway/key", "GET");
    if (r.status === 401) return v.fill("signin", "Sign in to make a key", ["Sign in on the curriculum page with your access code, then come back here."]);
    if (r.status === 503 && r.body && r.body.error === "gateway_off") {
      return today() < OPENS
        ? v.fill("soon", "The model gateway goes live Tuesday, Dec 15", ["Come back then to make your key. Until then, plan your work for the week."])
        : v.fill("off", "Model keys aren’t switched on yet", ["Your trainer will tell you when they are."]);
    }
    if (!r.ok) return v.fill("error", "Your key couldn’t be checked", ["The program’s service didn’t answer. Try again in a minute."]);
    v.status = r.body;
    if (r.body.limits && Number(r.body.limits.dayUsd) > 0) v.limit = Number(r.body.limits.dayUsd);
    if (r.body.active) return v.active();
    var make = btn("btn-primary", "Make a key");
    make.addEventListener("click", function () { v.make(); });
    if (r.body.endedByTrainer) {
      return v.fill("ended", "Your trainer ended your key", ["Your apps will get “key isn’t valid” until you make a new one. Ask your trainer if you’re not sure why.", v.acts([make])]);
    }
    v.fill("none", "You don’t have a key right now", ["Make one when you start today’s lab. Each key lasts " + (Number(r.body.lifetimeDays) || 2) + " days and can spend up to " + money(v.limit) + " a day.", v.acts([make])]);
  };

  View.prototype.active = async function () {
    var v = this, s = v.status;
    var meter = el("div", "kp-meter"), line = el("span"), usd = el("b", "num", "$0.00"), of = el("span", "muted", " of " + money(v.limit) + " today");
    var bar = el("span", "kp-bar"), fill = el("i"); bar.setAttribute("aria-hidden", "true"); bar.appendChild(fill);
    line.appendChild(usd); line.appendChild(of); meter.appendChild(line); meter.appendChild(bar);
    var show = btn("btn-quiet", "Show my key"), rotate = btn("btn-outline", "Rotate key"), keyBox = el("div");
    show.addEventListener("click", async function () {
      if (v.busy) return;
      v.busy = true;
      var r = await call("/gateway/key/reveal", "POST", {});
      v.busy = false;
      if (!r.ok || !r.body || typeof r.body.key !== "string") { v.err.textContent = "Your key couldn’t be shown. If you lost it, rotate it to get a new one."; return; }
      keyBox.textContent = ""; keyBox.appendChild(v.keyRow(r.body.key));
      show.hidden = true;
    });
    rotate.addEventListener("click", function () { v.rotateForm(); });
    v.fill("active", "Your key works until " + when(s.expiresAt), [meter, keyBox,
      el("p", "kp-fine", "Spending resets at midnight Eastern. Your lessons’ AI help has its own limit, so your apps never use it up."),
      v.acts([show, rotate])]);
    var r = await call("/me/progress", "GET");
    var f = r.ok && r.body && r.body.ai && r.body.ai.today && r.body.ai.today.byFeature && r.body.ai.today.byFeature[FEATURE];
    var spent = f ? Number(f.usd) || 0 : 0;
    usd.textContent = money(spent);
    fill.style.width = Math.min(100, v.limit > 0 ? (spent / v.limit) * 100 : 0).toFixed(0) + "%";
  };

  // Rotate: end the live key and get a new one, with a reason. Past the weekly limit the form turns into the habit question.
  View.prototype.rotateForm = function () {
    var v = this, rot = (v.status && v.status.rotations) || { used: 0, limit: 3 };
    var over = rot.used >= rot.limit;
    var form = el("form", "kp-form"); form.noValidate = true;
    var lab = el("label", "kp-label", over ? "What keeps letting your key out, and what will you change?" : "Why are you rotating it?");
    var ta = el("textarea", "kp-input"); ta.id = "kp-reason-" + Math.random().toString(36).slice(2, 8); ta.rows = 3; ta.maxLength = 500;
    lab.setAttribute("for", ta.id);
    var go = btn(over ? "btn-primary" : "btn-outline", over ? "Send to my trainer" : "Rotate key"); go.type = "submit";
    var back = btn("btn-quiet", "Cancel");
    back.addEventListener("click", function () { v.active(); });
    form.appendChild(lab); form.appendChild(ta); form.appendChild(v.acts([go, back]));
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var reason = String(ta.value || "").trim();
      if (reason.length < REASON_MIN) { v.err.textContent = "Write a few words, so you and your trainer can see what happened."; ta.focus(); return; }
      if (v.busy) return;
      v.busy = true; go.disabled = true;
      var r = await call("/gateway/key", "POST", { reason: reason });
      v.busy = false; go.disabled = false;
      if (r.status === 429 && r.body && r.body.error === "rotation_limit") {
        return v.fill("limit", "Your trainer has your note", ["Your key still works. Your trainer can end it from the desk, and then you can make a fresh one.", habits()]);
      }
      if (!r.ok || !r.body || typeof r.body.key !== "string") { v.err.textContent = "Your key couldn’t be rotated. Try again in a minute."; return; }
      v.made(r.body);
    });
    if (over) {
      v.fill("habit", "You’ve rotated your key " + rot.used + " times this week", [
        "That’s the weekly limit, so this one goes to your trainer instead. A key that keeps getting out is a habit to break, not bad luck.",
        habits(), form]);
    } else {
      v.fill("rotate", "Rotate your key", [
        "Rotating ends your current key now and gives you a new one. Do it when the key got out: a commit, a screenshot, a chat.",
        el("p", "kp-fine", "You’ve rotated " + rot.used + " of " + rot.limit + " times this week."), form]);
    }
    ta.focus();
  };
  function habits() {
    var ul = el("ul", "kp-tips");
    ["Put .env in .gitignore before your first commit.", "Read the key from the environment in code, never paste it in.",
      "Crop keys out of screenshots, and never paste one into a chat or a ticket."].forEach(function (t) { ul.appendChild(el("li", null, t)); });
    return ul;
  }

  View.prototype.make = async function () {
    var v = this;
    if (v.busy) return;
    v.busy = true;
    var r = await call("/gateway/key", "POST", {});
    v.busy = false;
    if (!r.ok || !r.body || typeof r.body.key !== "string") {
      v.err.textContent = r.status === 503 ? "Model keys aren’t switched on yet." : "Your key couldn’t be made. Try again in a minute.";
      return;
    }
    v.made(r.body);
  };
  View.prototype.made = function (b) {
    var v = this, done = btn("btn-quiet", "Done");
    done.addEventListener("click", function () { v.load(); });
    v.fill("made", "Here’s your key", ["Copy it into your .env now. You can see it again here with Show my key.", v.keyRow(b.key),
      el("p", "kp-fine", "Works until " + when(b.expiresAt) + "."), v.acts([done])]);
    var copy = v.card.querySelector(".kp-key .btn");
    if (copy && copy.focus) copy.focus();
  };

  // ---------- the dialog, for the avatar menu and any [data-model-key] button ----------
  var dlg = null, dview = null;
  function open() {
    if (!dlg) {
      dlg = el("dialog", "bf kp-dlg"); dlg.id = "kp-dialog"; dlg.setAttribute("aria-labelledby", "kp-dlg-h");
      var head = el("div", "bf-head"), ttl = el("div");
      ttl.appendChild(el("p", "bf-kick", "Your profile"));
      var h = el("h2", null, "Your model key"); h.id = "kp-dlg-h"; ttl.appendChild(h); head.appendChild(ttl);
      var x = el("button", "icon-btn bf-x"); x.type = "button"; x.setAttribute("aria-label", "Close");
      x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      x.addEventListener("click", function () { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); });
      head.appendChild(x); dlg.appendChild(head);
      var body = el("div", "bf-body kp"); dlg.appendChild(body);
      D.body.appendChild(dlg);
      dview = new View(body);
    }
    if (typeof dlg.showModal === "function") { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
    return dview.load();
  }
  function mount(host) { var v = new View(host); return v.load().then(function () { return v; }); }

  D.addEventListener("click", function (e) {
    for (var n = e.target; n && n !== D; n = n.parentNode) {
      if (n.getAttribute && n.hasAttribute && n.hasAttribute("data-model-key")) { if (e.preventDefault) e.preventDefault(); open(); return; }
    }
  });
  root.FDE_MODEL_KEY = { open: open, mount: mount };
  var host = D.getElementById("kp-root");
  if (host) mount(host);
  try { D.dispatchEvent(new root.CustomEvent("fde-model-key-ready")); } catch (e) { /* old browser */ }
})(typeof window !== "undefined" ? window : this);
