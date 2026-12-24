/* The one file through which next/ resource pages send anything to the program's service.
   The address comes only from window.FDE_RUN_URL (../assets/js/roster.js), never from a page,
   and only the paths listed in PATHS can be reached. The learner's code travels only in the body,
   never in an address, id or key. post() resolves { ok, status, data } for any reply and rejects
   only when nothing came back. */
(function () {
  "use strict";
  var RUN = String(window.FDE_RUN_URL || "").replace(/\/$/, "");
  var PATHS = ["/track", "/coach/brief", "/coach/start", "/coach/message", "/design/assignment",
    "/session", "/interview/start", "/judge", "/interview/finish",
    "/collab/start", "/collab/message", "/collab/finish",
    "/design/scenarios", "/design/start", "/design/clarify", "/design/snapshot", "/design/submit", "/design/followup", "/design/resume"];

  function ident() {
    try { return window.FDE_getIdentity ? window.FDE_getIdentity() : JSON.parse(localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; }
  }
  function code() { var i = ident(); return i && i.code ? String(i.code) : ""; }

  function post(path, body) {
    if (!RUN) return Promise.reject(new Error("offline"));
    if (PATHS.indexOf(path) < 0) return Promise.reject(new Error("unknown path"));
    return fetch(RUN + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        // the service answers errors in JSON too ({ ok: false, error }), so pass every reply on
        var json = (r.headers.get("content-type") || "").indexOf("json") > -1;
        return (json ? r.json() : r.text()).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
      });
  }

  window.FDE_LIVE = { ready: function () { return !!RUN; }, code: code, post: post };
})();
