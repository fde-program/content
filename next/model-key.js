/* model-key.js: your model key, as one reusable piece. It draws the same cards in three places:
     - the Model key page (model-key.html), mounted into #kp-root;
     - a dialog, opened from the avatar menu's "Model key" row on any page, or from any element with data-model-key;
     - the trainer desk's AI tab (trainer.html, "Your model key"), for trainers' own keys.
   Built from the approved draft (fde-program/week2-gateway/design/key-page-draft.html, element map beside it), then
   Charles's Dec 14 asks: a Rotate button for a leaked key that asks why; past 3 rotations a week the next is refused,
   the card asks what keeps letting the key out (a habit to break), and the trainers are told. Then Dec 15, his words:
   "have a list of keys where the key itself is going to be hidden after the first generate, they can one shot to copy it
   after that it goes hidden and requires a rotate if they lose/forget it. should be the same for us". So a new key shows
   once with one Copy, then it is hidden for good; "Your keys" lists each key by its last 4 characters and dates only.
   Trainers (fde-program/desk-ai-tab draft, approved Dec 15): 7-day keys, their own $2 a day, Rotate and End with no
   reason and no weekly limit. It talks to fde-backend only:
     GET  /gateway/key          { active, expiresAt, lifetimeDays, endedByTrainer, rotations: { used, limit } (null for
                                trainers), renewFree, renewFreeWhy, renewHours, limits } or 503 gateway_off. renewFree: a new
                                key now isn't a rotation ("Last 6 hours" before expiry, or the first since keys showed once),
                                so Rotate asks no reason (Charles, Dec 15)
     POST /gateway/key          {} makes a key when none works; { reason } rotates a learner's live one (429 rotation_limit);
                                trainers rotate with {}
     POST /gateway/key/revoke   ends a trainer's own key ({} ) now
     GET  /gateway/keys         { keys: [{ id, hint: "fdeg_…abcd", madeAt, expiresAt, status, endedAt, endedBy, madeBeforeShowOnce }] }
     GET  /me/progress          ai.today.byFeature["learner-gateway"].usd, today's spend by the learner's own apps
     GET  /trainer/burn         me.trainerKey.usd, today's spend on a trainer's own key
   A key is shown only once, right after it is made, and never written to storage or the console.
   Dec 15, his words: "in the model key we should have it be more responsive and fill up more of the page with the modal",
   "example page should use the same modal and use the colorized text like we did for week 3 code and should be a lot
   simpler please", "modal still requires too much side scrolling", then "draft looks good, send it" on the approved draft
   (fde-program/week2-gateway/design/dec15/key-dialog-draft.html, element map beside it). So the dialog is wide, the key
   sits beside the .env card and Your keys, and "See example code" swaps the same dialog to four short examples. */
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

  // One mounted view: a card area, the key list and the .env card, inside `host`.
  function View(host) {
    this.host = host; this.busy = false; this.limit = 2; this.status = null; this.trainer = false;
    host.textContent = "";
    this.card = el("section", "kp-card"); this.card.setAttribute("aria-live", "polite");
    this.err = el("p", "kp-err"); this.err.setAttribute("role", "alert");
    this.list = el("section", "kp-card kp-list"); this.list.hidden = true;
    // Two columns in the wide dialog (the key; then the .env card and Your keys), one column on the page and the desk.
    var grid = el("div", "kp-grid"), main = el("div", "kp-main"), side = el("div", "kp-side");
    main.appendChild(this.card); main.appendChild(this.err);
    side.appendChild(envCard()); side.appendChild(this.list);
    grid.appendChild(main); grid.appendChild(side); host.appendChild(grid);
  }
  function envCard() {
    var c = el("section", "kp-card kp-envcard"), head = el("div", "kp-envhead"), copy = btn("btn-quiet", "Copy lines");
    head.appendChild(el("h2", null, "Put it in your .env")); head.appendChild(copy); c.appendChild(head);
    c.appendChild(el("p", null, "Both key lines hold the same fdeg_ key. AWS_BEARER_TOKEN_BEDROCK is only the name boto3 looks for, so Nova and Titan embeddings use it too. It isn't a Bedrock key, and every call still goes through the FDE gateway."));
    var pre = el("pre", "kp-env"), code = el("code");
    code.textContent = "FDE_GATEWAY_BASE_URL=" + (run() ? run() + "/gateway" : "(the gateway address shows here once the page loads)") +
      "\nFDE_GATEWAY_KEY=fdeg_your_key\nAWS_BEARER_TOKEN_BEDROCK=fdeg_your_key";
    pre.appendChild(code); c.appendChild(pre);
    // The lines hold the placeholder fdeg_your_key, never a real key.
    copy.addEventListener("click", async function () {
      try { await root.navigator.clipboard.writeText(code.textContent); copy.textContent = "Copied"; }
      catch (e) { copy.textContent = "Select them and copy"; }
    });
    c.appendChild(el("p", "kp-fine", "Keep .env out of git. A key in a commit can be used by anyone until it ends."));
    var more = el("p", "kp-more"), ex = btn("btn-outline", "See example code");
    ex.setAttribute("data-go", "code");
    ex.addEventListener("click", function () { open("code"); });
    more.appendChild(ex); c.appendChild(more);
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
  // The new key, once: one Copy, then the text is gone for good (Charles, Dec 15). If the clipboard is blocked, the
  // text stays selectable until Done, then it is gone too.
  View.prototype.keyRow = function (key) {
    var row = el("div", "kp-key"), code = el("code", "kp-keytext", key), copy = btn("btn-quiet", "Copy");
    copy.addEventListener("click", async function () {
      try {
        await root.navigator.clipboard.writeText(key);
        row.textContent = "";
        row.className = "kp-key kp-key-gone";
        row.appendChild(el("p", "kp-fine", "Copied. The key is hidden now and can’t be shown again. If you lose it, rotate to get a new one."));
      } catch (e) { copy.textContent = "Select it and copy"; }
    });
    row.appendChild(code); row.appendChild(copy);
    return row;
  };

  View.prototype.load = async function () {
    var v = this;
    v.list.hidden = true;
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
    // fde-backend sends rotations: null for trainers, who rotate freely.
    v.trainer = r.body.rotations === null;
    if (r.body.limits && Number(r.body.limits.dayUsd) > 0) v.limit = Number(r.body.limits.dayUsd);
    v.loadList();
    if (r.body.active) return v.active();
    var make = btn("btn-primary", "Make a key");
    make.addEventListener("click", function () { v.make(); });
    if (r.body.endedByTrainer) {
      return v.fill("ended", "Your trainer ended your key", ["Your apps will get “key isn’t valid” until you make a new one. Ask your trainer if you’re not sure why.", v.acts([make])]);
    }
    v.fill("none", "You don’t have a key right now", [(v.trainer
      ? "Try learners’ code and apps the way they call the model. Your key has its own budget, so it never uses up what learners’ apps can spend. "
      : "Make one when you start today’s lab. ") + "Each key lasts " + (Number(r.body.lifetimeDays) || 2) + " days and can spend up to " + money(v.limit) + " a day.", v.acts([make])]);
  };

  // "Your keys": every key by its last 4 characters and its dates. Never the key itself.
  var ENDED_BY = { rotated: "Rotated", you: "Ended", trainer: "Ended by your trainer" };
  View.prototype.loadList = async function () {
    var v = this, r = await call("/gateway/keys", "GET");
    var keys = r.ok && r.body && Array.isArray(r.body.keys) ? r.body.keys : [];
    v.list.textContent = "";
    if (!keys.length) { v.list.hidden = true; return; }
    v.list.appendChild(el("h2", null, "Your keys"));
    var ul = el("ul", "kp-keys");
    keys.forEach(function (k) {
      var li = el("li", "kp-krow"), name = el("span", "kp-kname");
      name.appendChild(el("code", null, k.hint ? String(k.hint) : "Made before Dec 15"));
      if (k.madeAt) name.appendChild(el("span", "kp-fine", "Made " + when(k.madeAt)));
      var st = k.status === "active" ? "Works until " + when(k.expiresAt)
        : k.status === "ended" ? (ENDED_BY[k.endedBy] || "Ended") + (k.endedAt ? " " + when(k.endedAt) : "")
        : "Ran out " + when(k.expiresAt);
      var pill = el("span", "wst", st); pill.setAttribute("data-on", k.status === "active" ? "on" : "off");
      li.appendChild(name); li.appendChild(pill); ul.appendChild(li);
    });
    v.list.appendChild(ul);
    v.list.appendChild(el("p", "kp-fine", "Keys show once, right after you make them. Here you see only each key’s last 4 characters, so you can tell them apart. If you lose your key, rotate it."));
    v.list.hidden = false;
  };

  View.prototype.active = async function () {
    var v = this, s = v.status;
    var meter = el("div", "kp-meter"), line = el("span"), usd = el("b", "num", "$0.00"), of = el("span", "muted", " of " + money(v.limit) + " today");
    var bar = el("span", "kp-bar"), fill = el("i"); bar.setAttribute("aria-hidden", "true"); bar.appendChild(fill);
    line.appendChild(usd); line.appendChild(of); meter.appendChild(line); meter.appendChild(bar);
    var rotate = btn("btn-outline", "Rotate key"), buttons = [rotate];
    // A new key in the old key's last hours, or the first since keys showed once, isn't a rotation (fde-backend renewFree).
    var free = !v.trainer && s.renewFree === true;
    rotate.addEventListener("click", function () { if (v.trainer || free) v.confirm("rotate"); else v.rotateForm(); });
    if (v.trainer) {
      var end = btn("btn-quiet", "End key");
      end.addEventListener("click", function () { v.confirm("end"); });
      buttons.push(end);
    }
    v.fill("active", "Your key works until " + when(s.expiresAt), [meter,
      el("p", "kp-fine", v.trainer ? "Spending resets at midnight Eastern. Your key has its own budget, so learners’ apps never lose any of theirs."
        : "Spending resets at midnight Eastern. Your lessons’ AI help has its own limit, so your apps never use it up."),
      el("p", "kp-fine", "Your key was shown once, when you made it. Lost it? Rotate to get a new one."),
      free ? el("p", "kp-fine", freeLine(s)) : null,
      v.acts(buttons)].filter(Boolean));
    var spent = 0;
    if (v.trainer) {
      var t = await call("/trainer/burn", "GET");
      spent = t.ok && t.body && t.body.me && t.body.me.trainerKey ? Number(t.body.me.trainerKey.usd) || 0 : 0;
    } else {
      var r = await call("/me/progress", "GET");
      var f = r.ok && r.body && r.body.ai && r.body.ai.today && r.body.ai.today.byFeature && r.body.ai.today.byFeature[FEATURE];
      spent = f ? Number(f.usd) || 0 : 0;
    }
    usd.textContent = money(spent);
    fill.style.width = Math.min(100, v.limit > 0 ? (spent / v.limit) * 100 : 0).toFixed(0) + "%";
  };

  function freeLine(s) {
    return s && s.renewFreeWhy === "made_before_show_once"
      ? "Your first new key since keys started showing once doesn’t count toward your rotations this week."
      : "Your key ends within " + (Number(s && s.renewHours) || 6) + " hours, so a new key now doesn’t count toward your rotations this week.";
  }

  // Trainers: Rotate and End ask once, inline, with no reason (fde-backend skips the reason and the weekly limit).
  // Learners get the same short ask when the new key is free (renewFree); otherwise they rotate through the reason form.
  View.prototype.confirm = function (what) {
    var v = this, go = btn("btn-outline", what === "end" ? "End key" : "Rotate key"), back = btn("btn-quiet", "Keep it");
    back.addEventListener("click", function () { v.active(); });
    go.addEventListener("click", async function () {
      if (v.busy) return;
      v.busy = true; go.disabled = true;
      var r = await call(what === "end" ? "/gateway/key/revoke" : "/gateway/key", "POST", {});
      v.busy = false; go.disabled = false;
      if (what === "end") {
        if (!r.ok) { v.err.textContent = "Your key couldn’t be ended. Try again in a minute."; return; }
        return v.load();
      }
      if (!r.ok || !r.body || typeof r.body.key !== "string") { v.err.textContent = "Your key couldn’t be rotated. Try again in a minute."; return; }
      v.made(r.body);
    });
    v.fill(what, what === "end" ? "End your key now?" : "Rotate your key now?", [
      what === "end" ? "Anything using it stops working. You can make a new one any time." : "Your current key stops working now and you get a new one, shown once." + (!v.trainer && v.status && v.status.renewFree ? " This one doesn’t count as a rotation." : ""),
      v.acts([go, back])]);
    if (back.focus) back.focus();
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
        "Rotating ends your current key now and gives you a new one. Do it when the key got out (a commit, a screenshot, a chat) or when you’ve lost it.",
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
    v.fill("made", "Here’s your key", ["Copy it into your .env now. This is the only time it shows. After you copy it, it’s hidden for good, and a lost key needs a rotate.", v.keyRow(b.key),
      el("p", "kp-fine", "Works until " + when(b.expiresAt) + "."), v.acts([done])]);
    var copy = v.card.querySelector(".kp-key .btn");
    if (copy && copy.focus) copy.focus();
    v.loadList();
  };

  // ---------- the dialog, for the avatar menu and any [data-model-key] button ----------
  // Example code: the approved draft's four examples (Claude on the left; Nova and Titan through the Bedrock address on
  // the right; Titan added Dec 15, his words: "we prob should have en embedding call there too for the model examples"), coloured at build time by the Week 3 script (Shiki 4.6.1, VS Code
  // Light+ and Dark+, colorized brackets), so the page ships inline colours only. Each runs with only the .env above.
  var EXAMPLES = "<div class=\"kp-side\"><section><h2>By hand</h2><p>No library: one web request straight to the gateway.</p><pre class=\"w3-code\" data-lang=\"python\" tabindex=\"0\"><code><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">, </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">requests</span></span><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">from</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">dotenv</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">load_dotenv</span></span><span class=\"line\"><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">load_dotenv</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span><span class=\"line\"></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">base</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">environ</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">[</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"FDE_GATEWAY_BASE_URL\"</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">]</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">headers</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">{</span></span><span class=\"line\"><span style=\"color:#A31515;--shiki-dark:#CE9178\">    \"x-api-key\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">: </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">environ</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">[</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"FDE_GATEWAY_KEY\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">]</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#A31515;--shiki-dark:#CE9178\">    \"anthropic-version\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">: </span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"2023-06-01\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#0431FA;--shiki-dark:#FFD700\">}</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">body</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">{</span></span><span class=\"line\"><span style=\"color:#A31515;--shiki-dark:#CE9178\">    \"model\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">: </span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"claude-haiku-5-5\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#A31515;--shiki-dark:#CE9178\">    \"max_tokens\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">: </span><span style=\"color:#098658;--shiki-dark:#B5CEA8\">300</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#A31515;--shiki-dark:#CE9178\">    \"messages\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">: </span><span style=\"color:#319331;--shiki-dark:#DA70D6\">[</span></span><span class=\"line\"><span style=\"color:#000000;--shiki-dark:#D4D4D4\">        </span><span style=\"color:#7B3814;--shiki-dark:#179FFF\">{</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"role\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">: </span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"user\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">, </span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"content\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">: </span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"Say hello\"</span><span style=\"color:#7B3814;--shiki-dark:#179FFF\">}</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#000000;--shiki-dark:#D4D4D4\">    </span><span style=\"color:#319331;--shiki-dark:#DA70D6\">]</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#0431FA;--shiki-dark:#FFD700\">}</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">r</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">requests</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">post</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#0000FF;--shiki-dark:#569CD6\">f</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">{</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">base</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">}</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">/v1/messages\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">                  headers</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">headers</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">, </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">json</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">body</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span><span class=\"line\"><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">print</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">r</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">json</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">(</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">)</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">[</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"content\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">]</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">[</span><span style=\"color:#098658;--shiki-dark:#B5CEA8\">0</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">]</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">[</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"text\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">]</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span></code></pre></section><section><h2>With LangChain</h2><p>The same call through ChatAnthropic. Set the address, your key and max_tokens, 1,024 at most.</p><pre class=\"w3-code\" data-lang=\"python\" tabindex=\"0\"><code><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span></span><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">from</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">dotenv</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">load_dotenv</span></span><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">from</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">langchain_anthropic</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#267F99;--shiki-dark:#4EC9B0\">ChatAnthropic</span></span><span class=\"line\"><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">load_dotenv</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span><span class=\"line\"></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">llm</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#267F99;--shiki-dark:#4EC9B0\">ChatAnthropic</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    model</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"claude-haiku-5-5\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    base_url</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">environ</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">[</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"FDE_GATEWAY_BASE_URL\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">]</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    api_key</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">environ</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">[</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"FDE_GATEWAY_KEY\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">]</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    max_tokens</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#098658;--shiki-dark:#B5CEA8\">1024</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span><span class=\"line\"><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">print</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">llm</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">invoke</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">(</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"Say hello\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">)</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">text</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span></code></pre></section></div><div class=\"kp-side\"><section><h2>Nova with LangChain</h2><p>Nova goes to the gateway’s Bedrock address. Your key comes from AWS_BEARER_TOKEN_BEDROCK in your .env.</p><pre class=\"w3-code\" data-lang=\"python\" tabindex=\"0\"><code><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span></span><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">from</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">dotenv</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">load_dotenv</span></span><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">from</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">langchain_aws</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#267F99;--shiki-dark:#4EC9B0\">ChatBedrockConverse</span></span><span class=\"line\"><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">load_dotenv</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">  </span><span style=\"color:#008000;--shiki-dark:#6A9955\"># sets AWS_BEARER_TOKEN_BEDROCK</span></span><span class=\"line\"></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">base</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">environ</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">[</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"FDE_GATEWAY_BASE_URL\"</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">]</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">llm</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#267F99;--shiki-dark:#4EC9B0\">ChatBedrockConverse</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    model</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"us.amazon.nova-lite-v1:0\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    region_name</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"us-east-1\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    endpoint_url</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#0000FF;--shiki-dark:#569CD6\">f</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">{</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">base</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">}</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">/bedrock\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span><span class=\"line\"><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">print</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">llm</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">invoke</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">(</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"Say hello\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">)</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">text</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span></code></pre></section><section><h2>Embeddings with LangChain</h2><p>Titan turns text into 1024 numbers for search and RAG. It uses the same Bedrock address as Nova.</p><pre class=\"w3-code\" data-lang=\"python\" tabindex=\"0\"><code><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span></span><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">from</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">dotenv</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">load_dotenv</span></span><span class=\"line\"><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">from</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">langchain_aws</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#AF00DB;--shiki-dark:#C586C0\">import</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> </span><span style=\"color:#267F99;--shiki-dark:#4EC9B0\">BedrockEmbeddings</span></span><span class=\"line\"><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">load_dotenv</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">  </span><span style=\"color:#008000;--shiki-dark:#6A9955\"># sets AWS_BEARER_TOKEN_BEDROCK</span></span><span class=\"line\"></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">base</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">os</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">environ</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">[</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"FDE_GATEWAY_BASE_URL\"</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">]</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">emb</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#267F99;--shiki-dark:#4EC9B0\">BedrockEmbeddings</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    model_id</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"amazon.titan-embed-text-v2:0\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    region_name</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"us-east-1\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">    endpoint_url</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">=</span><span style=\"color:#0000FF;--shiki-dark:#569CD6\">f</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">{</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">base</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">}</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">/bedrock\"</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">,</span></span><span class=\"line\"><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span><span class=\"line\"><span style=\"color:#001080;--shiki-dark:#9CDCFE\">vec</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\"> = </span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">emb</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">.</span><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">embed_query</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#A31515;--shiki-dark:#CE9178\">\"Where is my claim?\"</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span></span><span class=\"line\"><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">print</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">(</span><span style=\"color:#795E26;--shiki-dark:#DCDCAA\">len</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">(</span><span style=\"color:#001080;--shiki-dark:#9CDCFE\">vec</span><span style=\"color:#319331;--shiki-dark:#DA70D6\">)</span><span style=\"color:#0431FA;--shiki-dark:#FFD700\">)</span><span style=\"color:#000000;--shiki-dark:#D4D4D4\">  </span><span style=\"color:#008000;--shiki-dark:#6A9955\"># 1024 numbers</span></span></code></pre></section></div>";
  var dlg = null, dview = null, views = null;
  function build() {
    if (dlg) return;
    dlg = el("dialog", "bf kp-dlg kp-wide"); dlg.id = "kp-dialog"; dlg.setAttribute("aria-labelledby", "kp-dlg-h");
    var head = el("div", "bf-head"), ttl = el("div");
    var h = el("h2", null, "Your model key"); h.id = "kp-dlg-h"; ttl.appendChild(h);
    ttl.appendChild(el("p", null, "Your own code reaches Claude, Nova and Titan embeddings through the program’s gateway with this one key."));
    head.appendChild(ttl);
    var x = el("button", "icon-btn bf-x"); x.type = "button"; x.setAttribute("aria-label", "Close");
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    x.addEventListener("click", function () { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); });
    head.appendChild(x); dlg.appendChild(head);
    var body = el("div", "bf-body kp"), keyView = el("div"), codeView = el("div");
    keyView.setAttribute("data-view", "key"); codeView.setAttribute("data-view", "code"); codeView.hidden = true;
    var back = el("p", "kp-back"), backBtn = btn("btn-quiet", "← Back to your key");
    backBtn.setAttribute("data-go", "key");
    backBtn.addEventListener("click", function () { show("key", true); });
    back.appendChild(backBtn); codeView.appendChild(back);
    var code = el("div", "kp-code"); code.innerHTML = EXAMPLES; codeView.appendChild(code);
    body.appendChild(keyView); body.appendChild(codeView); dlg.appendChild(body);
    D.body.appendChild(dlg);
    views = { key: keyView, code: codeView };
    dview = new View(keyView);
  }
  // Swapping views never reloads the key card, so a key that was just made stays on screen.
  function show(which, focus) {
    var to = views[which] ? which : "key";
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== to; });
    var first = focus ? views[to].querySelector("button") : null;
    if (first && first.focus) first.focus();
  }
  function open(which) {
    build();
    var was = !!dlg.open || dlg.hasAttribute("open");
    if (!was) { if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", ""); }
    show(which === "code" ? "code" : "key", which === "code");
    return was ? Promise.resolve() : dview.load();
  }
  function mount(host) { var v = new View(host); return v.load().then(function () { return v; }); }

  D.addEventListener("click", function (e) {
    for (var n = e.target; n && n !== D; n = n.parentNode) {
      if (n.getAttribute && n.hasAttribute && n.hasAttribute("data-model-key")) { if (e.preventDefault) e.preventDefault(); open("key"); return; }
    }
  });
  root.FDE_MODEL_KEY = { open: open, mount: mount };
  var host = D.getElementById("kp-root");
  if (host) mount(host);
  try { D.dispatchEvent(new root.CustomEvent("fde-model-key-ready")); } catch (e) { /* old browser */ }
})(typeof window !== "undefined" ? window : this);
