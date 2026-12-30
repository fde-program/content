/* model-key.js: your model key, as one reusable piece. It draws the same cards in three places:
     - the Model key page (model-key.html), mounted into #kp-root;
     - a dialog, opened from the avatar menu's "Model key" row on any page, or from any element with data-model-key;
     - the trainer desk's AI tab (trainer.html, "Your model key"), for trainers' own keys.
   With a working key: the key, "Your keys" beside it, and the .env lines under both, also once a trainer has the note.
   Every other state is the one card, with "Your keys" beside it when there are old ones. A new key shows once; after
   Copy, Done or closing the window it is gone from the page for good, and "Your keys" lists each one by its last 4
   characters. A learner says why they need a new one; past the weekly limit the note goes to the trainer instead.
   Trainers have longer keys, no reason to give and no weekly limit.
   It talks to fde-backend only:
     GET  /gateway/key          { active, expiresAt, lifetimeDays, endedByTrainer, rotations: { used, limit } (null for
                                trainers), renewFree, renewFreeWhy, renewHours, limits } or 503 gateway_off. renewFree: a new
                                key now doesn't count toward the weekly limit (the old one's last hours, or the first since
                                keys showed once), so no reason is asked
     POST /gateway/key          {} makes a key when none works; { reason } replaces a learner's live one (429 rotation_limit);
                                trainers replace with {}
     POST /gateway/key/revoke   ends a trainer's own key ({}) now
     GET  /gateway/keys         { keys: [{ id, hint: "fdeg_…abcd", madeAt, expiresAt, status, endedAt, endedBy, madeBeforeShowOnce }] }
     GET  /me/progress          ai.today.byFeature["learner-gateway"].usd, today's spend by the learner's own apps
     GET  /trainer/burn         me.trainerKey.usd, today's spend on a trainer's own key
   A key is never written to storage or the console. "See example code" swaps the dialog to four short examples. */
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
  var OPENS = "2026-12-15";                 // the day the gateway went live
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

  function day(iso) {                                        // "Wed, Dec 16"
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }
  function off(r) { return r.status === 503 && !!r.body && r.body.error === "gateway_off"; }
  function wantsReason(r) { return !!r.body && r.body.error === "reason_required"; }   // a key works already
  // The start of the words for a press that may have worked: no answer, or one that says neither yes nor no.
  function unsure(r) { return r.status === 0 ? "No answer came back, " : r.status >= 500 || r.status < 300 ? "We couldn’t tell if that worked, " : ""; }

  // One mounted view: the card, the key list and the .env card, inside `host`.
  function View(host) {
    this.host = host; this.busy = false; this.limit = 2; this.status = null; this.trainer = false; this.keys = 0; this.turn = 0;
    this.doubt = "";                                         // what to say about a press that may have worked, until the keys are read
    host.textContent = "";
    this.card = el("section", "kp-card"); this.card.setAttribute("aria-live", "polite");
    this.err = el("p", "kp-err"); this.err.setAttribute("role", "alert");
    this.list = el("section", "kp-card kp-list"); this.list.hidden = true;
    this.env = envCard(); this.env.hidden = true;
    var main = el("div", "kp-main"); this.grid = el("div", "kp-grid");
    main.appendChild(this.card); main.appendChild(this.err);
    this.grid.appendChild(main); this.grid.appendChild(this.list); this.grid.appendChild(this.env);
    host.appendChild(this.grid);
  }
  function envCard() {
    var c = el("section", "kp-card kp-envcard"), head = el("div", "kp-envhead"), acts = el("div", "kp-acts");
    var ex = btn("btn-quiet", "See example code"), copy = btn("btn-quiet", "Copy lines");
    ex.setAttribute("data-go", "code");
    ex.addEventListener("click", function () { open("code"); });
    acts.appendChild(ex); acts.appendChild(copy);
    head.appendChild(el("h2", null, "Put it in your .env file")); head.appendChild(acts); c.appendChild(head);
    var pre = el("pre", "kp-env"), code = el("code");
    code.textContent = "FDE_GATEWAY_BASE_URL=" + (run() ? run() + "/gateway" : "(the gateway address shows here once the page loads)") +
      "\nFDE_GATEWAY_KEY=fdeg_your_key\nAWS_BEARER_TOKEN_BEDROCK=fdeg_your_key";
    pre.appendChild(code); c.appendChild(pre);
    // The lines hold the placeholder fdeg_your_key, never a real key.
    copy.addEventListener("click", async function () {
      try { await root.navigator.clipboard.writeText(code.textContent); copy.textContent = "Copied"; }
      catch (e) { copy.textContent = "Select them and copy"; }
    });
    c.appendChild(el("p", "kp-fine", "Use the same key on both lines. Never commit this file."));
    return c;
  }
  View.prototype.fill = function (state, title, parts) {
    var c = this.card, h = el("h2", null, title);
    c.textContent = ""; c.setAttribute("data-state", state);
    c.appendChild(h);
    (parts || []).forEach(function (p) { if (p) c.appendChild(typeof p === "string" ? el("p", null, p) : p); });
    this.err.textContent = "";
    this.place();
    return h;
  };
  // What shows beside the card. While the service is asked again, what is there stays there.
  View.prototype.place = function () {
    var state = this.card.getAttribute("data-state"), full = state === "active" || state === "copied" || state === "limit";
    if (state === "wait") return;
    this.env.hidden = !full;
    this.list.hidden = !this.keys || !(full || state === "none" || state === "ended");
    this.grid.toggleAttribute("data-full", full || !this.list.hidden);
  };
  View.prototype.acts = function (buttons) { var a = el("div", "kp-acts"); buttons.forEach(function (b) { a.appendChild(b); }); return a; };

  // Turning a pressed button off, or drawing over it, drops focus. This puts it on a button, on the card's button number
  // `to`, or else on its title. Someone who has moved on is left where they are.
  View.prototype.land = function (to) {
    var at = D.activeElement;
    if (at && at !== D.body) return;
    if (typeof to === "number") to = this.card.querySelectorAll(".btn")[to] || this.card.querySelector("h2");
    if (to.tagName === "H2") to.tabIndex = -1;
    to.focus();
  };
  // What a press that brought no key says, with focus back on its button.
  View.prototype.failed = function (r, go, maybe, no) {
    var start = off(r) ? "" : unsure(r);
    if (start) this.doubt = start + maybe;
    this.err.textContent = off(r) ? "Model keys aren’t switched on yet." : start ? this.doubt : no;
    this.land(go);
  };

  // Reads the keys and shows what is there. After a press, i is the button to land on.
  View.prototype.load = async function (i) {
    var v = this, turn = ++v.turn, doubt = v.doubt;
    if (!run()) return v.fill("wait", "Model keys aren’t available here", ["This copy of the site isn’t connected to the program’s service."]);
    v.fill("wait", "Checking your key", ["One moment."]);
    if (i != null) v.land(-1);
    var r = await call("/gateway/key", "GET");
    if (turn !== v.turn) return;                             // a key was made meanwhile, and it shows only once
    if (r.ok && v.doubt === doubt) v.doubt = "";             // a press that went unsure during this read stays in doubt
    var drawn = v.draw(r);
    v.err.textContent = v.doubt;
    if (i != null) v.land(i);
    return drawn;
  };
  View.prototype.draw = function (r) {
    var v = this;
    if (r.status === 401) return v.fill("signin", "Sign in to make a key", ["Sign in on the curriculum page, then come back here."]);
    if (off(r)) {
      return today() < OPENS
        ? v.fill("soon", "The model gateway goes live Tuesday, Dec 15", ["Come back then to make your key. Until then, plan your work for the week."])
        : v.fill("off", "Model keys aren’t switched on yet", ["Your trainer will tell you when they are."]);
    }
    if (!r.ok) return v.fill("error", "Your key couldn’t be checked", ["The program’s service didn’t answer. Try again in a minute."]);
    v.status = r.body;
    // fde-backend sends rotations: null for trainers, who replace their key freely.
    v.trainer = r.body.rotations === null;
    if (r.body.limits && Number(r.body.limits.dayUsd) > 0) v.limit = Number(r.body.limits.dayUsd);
    v.loadList();
    if (r.body.active) return v.active();
    var make = btn("kp-go", "Make a key");
    make.addEventListener("click", function () { v.make(make); });
    if (r.body.endedByTrainer) {
      return v.fill("ended", "Your trainer ended your key", ["Your apps will get “key isn’t valid” until you make a new one. Ask your trainer if you’re not sure why.", v.acts([make])]);
    }
    v.fill("none", "You don’t have a key right now", [(v.trainer
      ? "Try learners’ code and apps the way they call the model. Your key has its own budget, so it never uses up what learners’ apps can spend. Each key"
      : "Make one when you start today’s lab. It") + " lasts " + (Number(r.body.lifetimeDays) || 2) + " days and can spend up to " + money(v.limit) + " a day.", v.acts([make])]);
  };

  // "Your keys": every key by its last 4 characters and the day it was made. Never the key itself.
  var ENDED_BY = { rotated: "Replaced", you: "Ended", trainer: "Ended by your trainer" };
  View.prototype.loadList = async function () {
    var v = this, asked = v.asked = {}, r = await call("/gateway/keys", "GET");
    if (asked !== v.asked) return;
    var keys = r.ok && r.body && Array.isArray(r.body.keys) ? r.body.keys : [];
    v.keys = keys.length;
    v.list.textContent = "";
    v.list.appendChild(el("h2", null, "Your keys"));
    var ul = el("ul", "kp-keys");
    keys.forEach(function (k) {
      var li = el("li", "kp-krow"), on = k.status === "active";
      li.appendChild(el("b", null, k.hint ? "ends in " + String(k.hint).split("…").pop() : "Made before Dec 15"));
      var st = el("span", "wst", on ? "Works now" : k.status === "ended" ? ENDED_BY[k.endedBy] || "Ended" : "Ran out");
      st.setAttribute("data-on", on ? "on" : "off"); li.appendChild(st);
      if (k.madeAt) li.appendChild(el("span", "kp-fine", "Made " + day(k.madeAt)));
      ul.appendChild(li);
    });
    v.list.appendChild(ul);
    v.list.appendChild(el("p", "kp-fine", "You see a whole key once, right after you make it."));
    v.place();
  };

  View.prototype.active = async function () {
    var v = this, s = v.status;
    var meter = el("div", "kp-meter"), line = el("span"), usd = el("b", "num", "$0.00"), of = el("span", null, " of " + money(v.limit) + " today");
    var bar = el("span", "kp-bar"), fill = el("i"); bar.setAttribute("aria-hidden", "true"); bar.appendChild(fill);
    line.appendChild(usd); line.appendChild(of); meter.appendChild(line); meter.appendChild(bar);
    var again = btn("kp-go", "Get a new key"), buttons = [again];
    // A new key in the old key's last hours, or the first since keys showed once, doesn't count (fde-backend renewFree).
    var free = !v.trainer && s.renewFree === true;
    again.addEventListener("click", function () { if (v.trainer || free) v.confirm("rotate"); else v.rotateForm(); });
    if (v.trainer) {
      var end = btn("btn-quiet", "End key");
      end.addEventListener("click", function () { v.confirm("end"); });
      buttons.push(end);
    }
    v.fill("active", "Works until " + when(s.expiresAt), [meter,
      el("p", "kp-fine", "Starts over at midnight ET. " + (v.trainer ? "Your key has its own budget, so learners’ apps never lose any of theirs." : "This is separate from the AI help in lessons.")),
      "Lost it, or it got out? Get a new one. The old key stops working right away." +
        (free ? " " + freeLine(s) : s.rotations ? " You’ve done this " + s.rotations.used + " of " + s.rotations.limit + " times this week." : ""),
      v.acts(buttons)]);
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
  // "Keep my key" and "Cancel": back to the key, with focus on the button that opened the question. After a press that may
  // have worked, the key on file may be gone, so the keys are read again first.
  View.prototype.back = function (words, i) {
    var v = this, b = btn("btn-quiet", words);
    b.addEventListener("click", function () { if (v.doubt) return v.load(i || 0); v.active(); v.card.querySelectorAll(".btn")[i || 0].focus(); });
    return b;
  };

  function freeLine(s) {
    return s && s.renewFreeWhy === "made_before_show_once"
      ? "Your first new key since keys started showing once doesn’t count toward your limit this week."
      : "Your key ends within " + (Number(s && s.renewHours) || 6) + " hours, so a new key now doesn’t count toward your limit this week.";
  }

  // Trainers: a new key and End ask once, inline, with no reason (fde-backend skips the reason and the weekly limit).
  // Learners get the same short ask when the new key doesn't count (renewFree); otherwise they say why first.
  View.prototype.confirm = function (what) {
    var v = this, ends = what === "end", go = btn("kp-go", ends ? "End key" : "Get a new key"), back = v.back(ends ? "Keep it" : "Keep my key", ends ? 1 : 0);
    go.addEventListener("click", async function () {
      if (v.busy) return;
      v.busy = true; go.disabled = true;
      var r = await call(ends ? "/gateway/key/revoke" : "/gateway/key", "POST", {});
      v.busy = false; go.disabled = false;
      if (ends && r.ok || wantsReason(r)) return v.load(0);
      if (ends) return v.failed(r, go, "so your key may have ended. Reload this page to check.", "Your key couldn’t be ended. Try again in a minute.");
      v.replaced(r, go);
    });
    v.fill(what, ends ? "End your key now?" : "Get a new key now?", [
      ends ? "Anything using it stops working. You can make a new one any time." : "The old one stops working right away, and the new one shows once." + (!v.trainer && v.status && v.status.renewFree ? " This one doesn’t count toward your limit." : ""),
      v.acts([go, back])]);
    if (back.focus) back.focus();
  };
  View.prototype.replaced = function (r, go, maybe) {
    if (r.ok && r.body && typeof r.body.key === "string") return this.made(r.body);
    this.failed(r, go, maybe || "so your old key may have stopped working. Reload this page to check before you ask again.", "You couldn’t get a new key. Try again in a minute.");
  };

  // A learner's new key, with why. Past the weekly limit the same form asks what keeps letting the key out.
  View.prototype.rotateForm = function () {
    var v = this, counted = v.status && v.status.rotations, rot = counted || { used: 0, limit: 3 };
    var over = rot.used >= rot.limit;
    var form = el("form", "kp-form"); form.noValidate = true;
    var ta = el("textarea", "kp-input"); ta.id = "kp-reason-" + Math.random().toString(36).slice(2, 8); ta.rows = 3; ta.maxLength = 500;
    var go = btn("kp-go", over ? "Send to my trainer" : "Get a new key"); go.type = "submit";
    if (over) {
      var lab = el("label", "kp-label", "What keeps letting it out, and what will you change?");
      lab.setAttribute("for", ta.id); form.appendChild(lab);
    }
    form.appendChild(ta);
    if (!over) form.appendChild(el("p", "kp-fine", "Your trainer can read this."));
    form.appendChild(v.acts([go, v.back(over ? "Cancel" : "Keep my key")]));
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var reason = String(ta.value || "").trim();
      if (reason.length < REASON_MIN) { v.err.textContent = "Write a few words, so you and your trainer can see what happened."; ta.focus(); return; }
      if (v.busy) return;
      v.busy = true; go.disabled = true;
      var r = await call("/gateway/key", "POST", { reason: reason });
      v.busy = false; go.disabled = false;
      if (r.status === 429 && r.body && r.body.error === "rotation_limit") {
        v.fill("limit", "Your trainer has your note", ["Your key still works. Your trainer can end it from the desk, and then you can make a fresh one.", habits()]);
        return v.land(0);
      }
      v.replaced(r, go, over && "so your trainer may already have your note. Ask them before you send it again.");
    });
    if (over) {
      v.fill("habit", "You’ve replaced it " + rot.used + " times this week", [
        "That’s the limit, so your trainer handles the next one. Your key still works for now.", habits(), form]);
    } else {
      var h = v.fill("rotate", "Why do you need a new key?", [
        "The old one stops working right away." + (counted ? " This is " + (rot.used + 1) + " of " + rot.limit + " this week." : ""), form]);
      h.id = ta.id + "-h"; ta.setAttribute("aria-labelledby", h.id);
    }
    ta.focus();
  };
  var TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>';
  function habits() {
    var ul = el("ul", "kp-tips");
    ["Put .env in .gitignore before your first commit", "Read the key from the environment, never paste it into code",
      "Crop keys out of screenshots, chats and tickets"].forEach(function (t) { var li = el("li"); li.innerHTML = TICK; li.appendChild(el("span", null, t)); ul.appendChild(li); });
    return ul;
  }

  View.prototype.make = async function (go) {
    var v = this;
    if (v.busy) return;
    v.busy = true; go.disabled = true;
    var r = await call("/gateway/key", "POST", {});
    v.busy = false; go.disabled = false;
    if (r.ok && r.body && typeof r.body.key === "string") return v.made(r.body);
    if (wantsReason(r)) return v.load(0);
    v.failed(r, go, "so your key may have been made. Reload this page to check before you press again.", "Your key couldn’t be made. Try again in a minute.");
  };
  // The new key, once. If the clipboard is blocked the text stays selectable until Done.
  View.prototype.made = function (b) {
    var box = this.host.closest("dialog");
    if (box && !box.hasAttribute("open")) return;            // the window was closed first, so the key never goes into the page
    var v = this, turn = ++v.turn, copy = btn("kp-go", "Copy key"), done = btn("btn-quiet", "Done");
    var row = el("div", "kp-key"), until = el("p", "kp-fine", "Works until " + when(b.expiresAt));
    row.appendChild(el("code", "kp-keytext", b.key)); v.doubt = "";
    done.addEventListener("click", function () { v.load(0); });
    copy.addEventListener("click", async function () {
      try { await root.navigator.clipboard.writeText(b.key); }
      catch (e) { if (turn === v.turn) v.err.textContent = "Your browser didn’t copy it. Select the key and copy it yourself."; return; }
      if (turn !== v.turn) return;
      var h = v.fill("copied", "Copied. Paste it into your .env file", ["The key is hidden now and can’t be shown again. If you lose it, get a new one.", v.acts([done, until])]);
      h.tabIndex = -1; h.focus();
    });
    v.fill("made", "Copy your new key now", ["You can’t see it again after you copy it.", row, v.acts([copy, done, until])]);
    copy.focus();
    v.loadList();
  };

  // The window closed before the key was copied: it leaves the page, as Done does. Opening again reads the keys.
  View.prototype.closed = function () {
    if (this.card.getAttribute("data-state") !== "made") return;
    this.turn++;
    this.fill("wait", "Checking your key", ["One moment."]);
  };

  // ---------- the dialog, for the avatar menu and any [data-model-key] button ----------
  // Example code: Claude on the left, Nova and Titan through the Bedrock address on the right, coloured at build time by
  // the Week 3 script (Shiki 4.6.1, VS Code Light+ and Dark+, colorized brackets). Each runs with only the .env lines.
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
    x.addEventListener("click", function () { if (dlg.close) return dlg.close(); dlg.removeAttribute("open"); dview.closed(); });
    head.appendChild(x); dlg.appendChild(head);
    var body = el("div", "bf-body kp"), keyView = el("div"), codeView = el("div");
    keyView.setAttribute("data-view", "key"); codeView.setAttribute("data-view", "code"); codeView.hidden = true;
    var back = el("p", "kp-back"), backBtn = btn("btn-quiet", "Back to your key");
    backBtn.setAttribute("data-go", "key");
    backBtn.addEventListener("click", function () { show("key", true); });
    back.appendChild(backBtn); codeView.appendChild(back);
    codeView.appendChild(el("p", null, "Both key lines hold the same fdeg_ key. AWS_BEARER_TOKEN_BEDROCK is only the name boto3 looks for, so Nova and Titan embeddings use it too. It isn't a Bedrock key, and every call still goes through the FDE gateway."));
    var code = el("div", "kp-code"); code.innerHTML = EXAMPLES; codeView.appendChild(code);
    body.appendChild(keyView); body.appendChild(codeView); dlg.appendChild(body);
    D.body.appendChild(dlg);
    views = { key: keyView, code: codeView };
    dview = new View(keyView);
    dlg.addEventListener("close", function () { dview.closed(); });
  }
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
