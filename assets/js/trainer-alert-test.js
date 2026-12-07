/* trainer-alert-test.js: an owner-only "Send test alert" button on the trainer desk.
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

  async function send(btn, out) {
    btn.disabled = true;
    out.className = "tr-msg";
    out.textContent = "Sending…";
    var res;
    try {
      var r = await fetch(RUN + "/trainer/alerts/test", {
        method: "POST",
        headers: { "content-type": "application/json", "Authorization": "Bearer " + token() },
        body: "{}"
      });
      var data = null;
      try { data = await r.json(); } catch (e) { data = null; }
      res = describe(r.status, data);
    } catch (e) {
      res = { tone: "err", text: "Error: the backend could not be reached. Check your connection and try again." };
    }
    out.className = res.tone === "ok" ? "tr-msg" : "tr-err";
    out.textContent = res.text;
    btn.disabled = false;
  }

  function mount() {
    var card = document.querySelector("#panel-admin [data-owner-only]");
    if (!card || card.querySelector("[data-alert-test]")) return;
    var box = document.createElement("div");
    box.setAttribute("data-alert-test", "");
    box.className = "card"; // the mockup's card (d/trainer.css .card); the mockup has no alert-email card, so it keeps its words
    box.innerHTML =
      '<h2 class="sub-h">Alert emails</h2>' +
      '<p class="muted">Send one test alert to the program’s alert address to check that alert emails arrive.</p>' +
      '<button class="btn btn-quiet btn-sm" type="button" data-alert-test-go>Send test alert</button>' +
      '<p class="tr-msg" role="status" aria-live="polite" data-alert-test-out></p>';
    card.appendChild(box);
    var btn = box.querySelector("[data-alert-test-go]");
    var out = box.querySelector("[data-alert-test-out]");
    btn.addEventListener("click", function () { send(btn, out); });
  }

  if (typeof window !== "undefined" && window.__FDE_ALERT_TEST_EXPORT__) {
    window.__FDE_ALERT_TEST_EXPORT__({ describe: describe, mount: mount });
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
