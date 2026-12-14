/* model-key.js: the Model key page (next/model-key.html), from the approved draft
   (fde-program/week2-gateway/design/key-page-draft.html). It talks to fde-backend only:
     GET  /gateway/key         { active, expiresAt, lifetimeDays, endedByTrainer, limits: { dayUsd } }  or 503 gateway_off
     POST /gateway/key         { key, expiresAt, lifetimeDays }  (making a key ends the old one)
     POST /gateway/key/revoke  ends the learner's own key
     GET  /me/progress         ai.today.byFeature["learner-gateway"].usd, today's spend by the learner's own apps
   The new key is held in this page's memory only, shown once, and never written to storage or the console. */
(function (root) {
  "use strict";
  var D = root.document;
  var FEATURE = "learner-gateway";

  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  async function call(path, method, retried) {
    if (!run()) return { ok: false, status: 0, body: null };
    var t = await token(retried);
    if (!t) return { ok: false, status: 401, body: null };
    var res;
    try { res = await root.fetch(run() + path, { method: method || "GET", headers: { authorization: "Bearer " + t } }); }
    catch (e) { return { ok: false, status: 0, body: null }; }
    if (res.status === 401 && !retried) return call(path, method, true);
    var data = null;
    try { data = await res.json(); } catch (e) { /* empty */ }
    return { ok: res.ok && !!(data && data.ok), status: res.status, body: data };
  }

  function $(id) { return D.getElementById(id); }
  function say(t) { var n = $("live"); if (n) n.textContent = t; }
  function err(t) { var n = $("kp-err"); if (n) n.textContent = t || ""; }
  function money(x) { return "$" + (Number(x) || 0).toFixed(2); }
  // "Sat, Dec 12 at 3:12 PM", in the learner's own time zone.
  function when(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    var time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return day + " at " + time;
  }
  var CARDS = ["kp-wait", "kp-none", "kp-made", "kp-active", "kp-ended"];
  function show(id) { CARDS.forEach(function (c) { var n = $(c); if (n) n.hidden = c !== id; }); }
  function wait(title, text) { $("h-wait").textContent = title; $("kp-wait-p").textContent = text; show("kp-wait"); }

  var limitUsd = 2, busy = false;
  function sub(days) {
    $("kp-sub").textContent = "Your own code reaches Claude and Titan embeddings through the program’s gateway with this key. Each key lasts " +
      days + " days and can spend up to " + money(limitUsd).replace(".00", "") + " a day.";
  }

  async function spend() {
    var r = await call("/me/progress", "GET");
    var f = r.ok && r.body && r.body.ai && r.body.ai.today && r.body.ai.today.byFeature && r.body.ai.today.byFeature[FEATURE];
    var usd = f ? Number(f.usd) || 0 : 0;
    $("kp-usd").textContent = money(usd);
    $("kp-of").textContent = "of " + money(limitUsd) + " today";
    $("kp-bar").style.width = Math.min(100, limitUsd > 0 ? (usd / limitUsd) * 100 : 0).toFixed(0) + "%";
  }

  async function load() {
    err("");
    if (!run()) { wait("Model keys aren’t available here", "This copy of the site isn’t connected to the program’s service."); return; }
    var r = await call("/gateway/key", "GET");
    if (r.status === 401) { wait("Sign in to make a key", "Sign in on the curriculum page with your access code, then come back here."); return; }
    if (r.status === 503 && r.body && r.body.error === "gateway_off") {
      wait("Model keys aren’t switched on yet", "Your trainer will tell you when they are. Until then, plan your work for the week.");
      return;
    }
    if (!r.ok) { wait("Your key couldn’t be checked", "The program’s service didn’t answer. Try again in a minute."); return; }
    var b = r.body;
    if (b.limits && Number(b.limits.dayUsd) > 0) limitUsd = Number(b.limits.dayUsd);
    sub(Number(b.lifetimeDays) || 2);
    if (b.active) {
      $("h-active").textContent = "Your key works until " + when(b.expiresAt);
      show("kp-active");
      await spend();
    } else if (b.endedByTrainer) {
      show("kp-ended");
    } else {
      show("kp-none");
    }
  }

  async function make() {
    if (busy) return;
    busy = true; err("");
    var r = await call("/gateway/key", "POST");
    busy = false;
    if (!r.ok || !r.body || typeof r.body.key !== "string") {
      err(r.status === 503 ? "Model keys aren’t switched on yet." : "Your key couldn’t be made. Try again in a minute.");
      return;
    }
    $("kp-key").textContent = r.body.key;                  // shown this once; never stored
    $("kp-made-until").textContent = "Works until " + when(r.body.expiresAt) + ". Making another key ends this one.";
    $("kp-copy").textContent = "Copy";
    show("kp-made");
    say("Your new key is ready. Copy it now.");
    $("kp-copy").focus();
  }

  var endArmed = null;
  async function end() {
    var b = $("kp-end");
    if (!endArmed) {                                        // a second press ends it: the learner's apps stop until a new key
      b.textContent = "Press again to end it";
      endArmed = root.setTimeout(function () { endArmed = null; b.textContent = "End this key"; }, 4000);
      return;
    }
    root.clearTimeout(endArmed); endArmed = null; b.textContent = "End this key";
    if (busy) return;
    busy = true; err("");
    var r = await call("/gateway/key/revoke", "POST");
    busy = false;
    if (!r.ok) { err("Your key couldn’t be ended. Try again in a minute."); return; }
    show("kp-none");
    say("Your key is ended.");
  }

  async function copy() {
    var text = $("kp-key").textContent, b = $("kp-copy");
    try { await root.navigator.clipboard.writeText(text); b.textContent = "Copied"; say("Key copied."); }
    catch (e) { b.textContent = "Select it and copy"; }
  }

  function start() {
    var env = $("kp-env");
    if (env && run()) env.textContent = "FDE_GATEWAY_BASE_URL=" + run() + "/gateway\nFDE_GATEWAY_KEY=fdeg_your_key\nAWS_BEARER_TOKEN_BEDROCK=fdeg_your_key";
    Array.prototype.forEach.call(D.querySelectorAll("[data-make]"), function (b) { b.addEventListener("click", make); });
    $("kp-end").addEventListener("click", end);
    $("kp-copy").addEventListener("click", copy);
    load();
  }
  root.FDE_MODEL_KEY = { load: load };
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
})(window);
