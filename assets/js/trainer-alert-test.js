/* trainer-alert-test.js: the owner-only "Alert emails" card on the trainer desk (design:
   fde-program/site-redesign-d/d/trainer-additions.html section 7): how many people get
   alerts (a count, never an address), the last test, the last alert, and "Send a test email".
   It sits inside the Admin tab's owner tools card ([data-owner-only]), which trainer.html
   shows only when /auth/list says this session is an owner; the Worker also refuses
   non-owners (owner_only). It calls POST /trainer/alerts/test with the desk's sign-in
   and says what happened: sent, not sent (and why), or an error. Kept in its own file
   so it does not touch the desk scripts other open changes edit. */
(function () {
  "use strict";
  var RUN = (window.FDE_RUN_URL || "").replace(/\/$/, "");

  var SKIP = {
    no_api_key: "the email service key is not set on the backend yet",
    no_recipients: "no alert address is set on the backend yet",
    daily_cap: "today's alert email limit has been reached",
    empty: "the test message was empty"
  };
  var ERR = {
    owner_only: "only an owner can send a test alert",
    forbidden: "your trainer session has expired, so sign in again",
    network: "the email service could not be reached"
  };

  function token() { try { return localStorage.getItem("fde_session") || ""; } catch (e) { return ""; } }
  function word(map, key) { return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : String(key || "unknown").replace(/[^a-z0-9_ -]/gi, "").slice(0, 60); }

  function describe(status, data) {
    data = data || {};
    if (data.ok) {
      var n = Number(data.recipients) || 0;
      return { tone: "ok", text: "Sent to " + n + (n === 1 ? " address" : " addresses") + ". Look for “[FDE alert] Test alert” in the inbox." };
    }
    if (data.skipped) return { tone: "warn", text: "Not sent: " + word(SKIP, data.skipped) + "." };
    if (data.error) return { tone: "err", text: "Error: " + word(ERR, data.error) + "." };
    return { tone: "err", text: "Error: the backend answered " + (Number(status) || "with no status") + "." };
  }

  // Who gets alerts, as a count only (trainer-additions.html section 7). The backend answers the test with
  // recipients: the number of addresses set (never the addresses).
  var WHEN = "when the site reaches 80% or 100% of its daily AI ceiling, a learner nears or reaches their daily limit or is paused for a loop, or a message is flagged as an injection try.";
  function whoText(n) { return n == null ? "Sent to the program’s alert addresses " + WHEN : "Sent to " + n + (n === 1 ? " person " : " people ") + WHEN; }
  function pillFor(tone) { return tone === "ok" ? "on" : tone === "warn" ? "watch" : "off"; }
  function clock() { return new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }

  async function send(btn, box) {
    var out = box.querySelector("[data-alert-test-out]"), last = box.querySelector("[data-alert-test-last]"), who = box.querySelector("[data-alert-who]");
    btn.disabled = true;
    out.className = "tr-msg";
    out.textContent = "Sending…";
    var res, data = null;
    try {
      var r = await fetch(RUN + "/trainer/alerts/test", {
        method: "POST",
        headers: { "content-type": "application/json", "Authorization": "Bearer " + token() },
        body: "{}"
      });
      try { data = await r.json(); } catch (e) { data = null; }
      res = describe(r.status, data);
    } catch (e) {
      res = { tone: "err", text: "Error: the backend could not be reached. Check your connection and try again." };
    }
    if (data && typeof data.recipients === "number" && isFinite(data.recipients)) who.textContent = whoText(Math.max(0, Math.floor(data.recipients)));
    last.textContent = (res.tone === "ok" ? "Sent" : res.tone === "warn" ? "Not sent" : "Failed") + " · Today " + clock();
    last.className = "wst";
    last.setAttribute("data-on", pillFor(res.tone));
    out.className = res.tone === "ok" ? "tr-msg" : "tr-err";
    out.textContent = res.text;
    btn.disabled = false;
  }

  // Last alert: the newest meter event that raises an alert email, from GET /trainer/burn (assets/js/trainer-ai-use.js).
  function drawLast(box) {
    var el = box.querySelector("[data-alert-last]");
    var AI = window.FDETrainerAI;
    var a = AI && AI.lastAlert ? AI.lastAlert() : null;
    if (!a) { el.textContent = AI ? "None in the recent log" : "—"; return; }
    var d = new Date(a.at);
    el.textContent = a.what + (isNaN(d) ? "" : " · " + d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric" }));
  }

  function mount() {
    // Beside "What trainers did" in the Admin tab's owner-only part (trainer-additions.html section 7).
    var card = document.querySelector("#panel-admin [data-owner-only] .cards2") || document.querySelector("#panel-admin [data-owner-only]");
    if (!card || card.querySelector("[data-alert-test]")) return;
    var box = document.createElement("div");
    box.setAttribute("data-alert-test", "");
    box.className = "card";
    box.innerHTML =
      '<h2 class="sub-h">Alert emails</h2>' +
      '<p class="muted" style="font-size:var(--t-small)" data-alert-who></p>' +
      '<ul class="lst"><li><span>Last test</span><span class="muted" data-alert-test-last>None sent from here yet</span></li>' +
      '<li><span>Last alert</span><span class="muted" data-alert-last>—</span></li></ul>' +
      '<div class="row-acts"><button class="btn btn-quiet btn-sm" type="button" data-alert-test-go>Send a test email</button></div>' +
      '<p class="tr-msg" role="status" aria-live="polite" data-alert-test-out></p>';
    box.querySelector("[data-alert-who]").textContent = whoText(null);
    card.appendChild(box);
    var btn = box.querySelector("[data-alert-test-go]");
    btn.addEventListener("click", function () { send(btn, box); });
    drawLast(box);
    if (typeof window.addEventListener === "function") window.addEventListener("fde:burn", function () { drawLast(box); });
  }

  if (typeof window !== "undefined" && window.__FDE_ALERT_TEST_EXPORT__) {
    window.__FDE_ALERT_TEST_EXPORT__({ describe: describe, mount: mount, whoText: whoText });
    return;
  }
  function start() {
    mount();
    var root = document.getElementById("tr-app") || document.body;
    new MutationObserver(mount).observe(root, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
