/* cloud-pick.js: "Your cloud" — the learner picks AWS or Google Cloud and it is saved on their profile.
   Charles, Dec 7: "what happened to our GCP/AWS preference? Can we have that marked in their profile we need to split
   the group relatively evenly", then "They will pick but I'll also give them the details and have them work out who
   wants to work with what". So: the learner picks, nothing is assigned for them, and the trainer desk shows each
   learner's pick with a running count (trainer.html, Existing logins).
   - Saved with POST /auth/cloud {cloud: "aws" | "gcp"} on the learner's own login, which answers {ok, cloud}, or 401
     signed out, 403 for a trainer, 400 for anything else; read back from GET /auth/profile (profile.cloud), and shown
     on the desk from GET /auth/list (cloud on each learner). That is fde-backend PR 43 (D1 learner_profile). Until it
     is deployed the route answers 404, and the dialog says saving isn't switched on yet and keeps the pick in this
     browser only.
   - The pick also sets the lessons' cloud view (localStorage "fde_cloud_path", next/viz/cloudpath.js), so lessons
     open on the chosen cloud. The lesson switch can still show both for a visit; that doesn't change the profile.
   - A native <dialog> with the brownfield setup popup's look (learner.css .bf). Nothing here is sent anywhere else. */
(function (root) {
  "use strict";
  var D = root.document;
  var KEY = "fde_cloud_path";
  var NAMES = { aws: "AWS", gcp: "Google Cloud" };

  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function ident() { try { return JSON.parse(root.localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; } }
  function valid(v) { return v === "aws" || v === "gcp"; }
  function local() { try { var v = root.localStorage.getItem(KEY); return valid(v) ? v : ""; } catch (e) { return ""; } }
  function setLocal(v) { try { root.localStorage.setItem(KEY, v); } catch (e) { /* private mode */ } }

  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  async function call(path, payload, retried) {
    if (!run()) return { ok: false, status: 0, body: null };
    var t = await token(retried);
    if (!t) return { ok: false, status: 401, body: null };
    var res;
    try {
      res = await root.fetch(run() + path, {
        method: payload ? "POST" : "GET",
        headers: Object.assign({ authorization: "Bearer " + t }, payload ? { "content-type": "application/json" } : {}),
        body: payload ? JSON.stringify(payload) : undefined
      });
    } catch (e) { return { ok: false, status: 0, body: null }; }
    if (res.status === 401 && !retried) return call(path, payload, true);
    var data = null;
    try { data = await res.json(); } catch (e) { /* empty */ }
    return { ok: res.ok && !!(data && data.ok), status: res.status, body: data };
  }

  function make(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  var dlg = null, ui = {}, busy = false;
  function build() {
    dlg = make("dialog", "bf cp");
    dlg.id = "cp-dialog";
    dlg.setAttribute("aria-labelledby", "cp-h");
    var head = make("div", "bf-head"), ttl = make("div");
    ttl.appendChild(make("p", "bf-kick", "Your profile"));
    var h = make("h2", null, "Your cloud"); h.id = "cp-h";
    ttl.appendChild(h); head.appendChild(ttl);
    var x = make("button", "icon-btn bf-x"); x.type = "button"; x.setAttribute("aria-label", "Close");
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    x.addEventListener("click", function () { dlg.close(); });
    head.appendChild(x); dlg.appendChild(head);

    var body = make("div", "bf-body");
    body.appendChild(make("p", null, "Pick the cloud you'll build and study for. Your trainer shares what each path involves, and your cohort agrees a fairly even split between you."));
    var form = make("form", "cp-form"); form.noValidate = true;
    var fs = make("fieldset", "cp-set");
    fs.appendChild(make("legend", "fk-label", "Your cloud"));
    var radios = {};
    ["aws", "gcp"].forEach(function (k) {
      var lab = make("label", "cp-opt");
      var r = make("input"); r.type = "radio"; r.name = "cp-cloud"; r.value = k; r.id = "cp-" + k;
      lab.appendChild(r); lab.appendChild(make("span", null, NAMES[k]));
      fs.appendChild(lab); radios[k] = r;
    });
    form.appendChild(fs);
    var err = make("p", "fk-err"); err.id = "cp-err"; err.setAttribute("aria-live", "polite");
    var go = make("button", "btn btn-primary fk-go", "Save my cloud"); go.type = "submit";
    form.appendChild(err); form.appendChild(go);
    body.appendChild(form);
    var st = make("div", "fk-state"); st.setAttribute("role", "status"); st.hidden = true;
    body.appendChild(st);
    dlg.appendChild(body);
    form.addEventListener("submit", function (e) { e.preventDefault(); save(); });
    D.body.appendChild(dlg);
    ui = { radios: radios, err: err, go: go, st: st };
  }
  function picked() { return ui.radios.aws.checked ? "aws" : ui.radios.gcp.checked ? "gcp" : ""; }
  function check(v) { if (ui.radios[v]) ui.radios[v].checked = true; }
  function showState(key, v) {
    var st = ui.st, title, text;
    st.hidden = false; st.textContent = ""; st.setAttribute("data-state", key);
    if (key === "saved") { title = "Saved"; text = NAMES[v] + " is on your profile, and lessons open on it."; }
    else if (key === "current") { title = "On your profile"; text = NAMES[v] + "."; }
    else if (key === "local") { title = "Saved in this browser"; text = "Saving your cloud to your profile isn't switched on yet. Lessons open on " + NAMES[v] + " here."; }
    else if (key === "unsigned") { title = "Sign in first"; text = "Sign in with your access code, then pick your cloud."; }
    else if (key === "trainer") { title = "Learners only"; text = "Learners pick their own cloud. A trainer login doesn't have one."; }
    else { title = "Couldn't save"; text = "Check your connection and try again."; }
    st.appendChild(make("b", "fk-state-t", title));
    st.appendChild(make("span", null, " " + text));
  }
  async function save() {
    if (busy) return;
    var v = picked();
    if (!valid(v)) { ui.err.textContent = "Pick AWS or Google Cloud."; return; }
    ui.err.textContent = ""; busy = true; ui.go.disabled = true; ui.go.textContent = "Saving…";
    var r = await call("/auth/cloud", { cloud: v });
    busy = false; ui.go.disabled = false; ui.go.textContent = "Save my cloud";
    if (r.status === 401) return showState("unsigned");
    if (r.status === 403) return showState("trainer");
    if (r.status === 400) { ui.err.textContent = "Pick AWS or Google Cloud."; return; }
    if (r.status === 404) { setLocal(v); notify(v, false); return showState("local", v); }
    if (!r.ok || !valid(r.body.cloud)) return showState("error");
    setLocal(r.body.cloud); notify(r.body.cloud, true);
    check(r.body.cloud);
    showState("saved", r.body.cloud);
  }
  function notify(v, saved) {
    try { D.dispatchEvent(new CustomEvent("fde-cloud-path-change", { detail: { path: v } })); } catch (e) { /* old browser */ }
    try { D.dispatchEvent(new CustomEvent("fde-cloud-saved", { detail: { cloud: v, profile: saved } })); } catch (e) { /* old browser */ }
  }
  async function open() {
    if (!dlg) build();
    ui.st.hidden = true; ui.err.textContent = "";
    if (typeof dlg.showModal === "function") { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
    if (!ident()) return showState("unsigned");
    check(local());
    var r = await call("/auth/profile");
    var mine = r.ok && r.body.profile && r.body.profile.cloud;
    if (valid(mine)) { check(mine); showState("current", mine); }
  }

  root.FDE_CLOUD = { open: open, _test: { valid: valid } };
  try { D.dispatchEvent(new CustomEvent("fde-cloud-ready")); } catch (e) { /* old browser */ }
})(typeof window !== "undefined" ? window : this);
