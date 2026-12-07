/* fork-link.js: "Your fork" — the learner tells the platform which fork in fde-program is theirs.
   Charles, Dec 7: learners fork the starter repository into the fde-program organization (he adds them to the org),
   and "Repo name will just include their initials in front of original name no initials overlap".
   So a fork is named <INITIALS>-<starter repository>, for example AB-fde-pc-insurance-modernization: two to four
   letters, upper case, then a hyphen. The learner enters their initials (prefilled from their name, editable);
   the page builds fde-program/<INITIALS>-<starter> and sends it to the backend's POST /leads/fork, which saves it
   and reads it on GitHub (fde-backend src/leads/index.js:119-125, src/leads/fork.js:69-77). The answer is shown as:
   linked, not found, private, or not a fork of the starter repository.
   - Opened from the avatar menu (learner.js loads this file on demand) and from the client lead page's prompt.
   - GET /leads/state gives this week's starter repository (client.repo) and the saved fork, if any.
   - A native <dialog> with the brownfield setup popup's look (learner.css .bf). Nothing here is sent anywhere else. */
(function (root) {
  "use strict";
  var D = root.document;
  var ORG = "fde-program";
  var INITIALS = /^[A-Za-z]{2,4}$/;
  var REASON = {
    not_found: ["Not found", "There's no fde-program repository with that name yet. Fork the starter repository into fde-program and name it with your initials in front, then check again."],
    not_a_fork: ["Not a fork of the starter", "That repository exists in fde-program, but it isn't a fork of this week's starter repository. Fork the starter repository again with your initials in front."],
    private: ["Private", "That fork is private, so the platform can't see it. Forks in the program stay public."],
    rate_limited: ["GitHub is busy", "GitHub isn't answering right now. Your fork is saved; check again in a few minutes."],
    github_unavailable: ["GitHub is busy", "GitHub isn't answering right now. Your fork is saved; check again in a few minutes."]
  };

  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function ident() { try { return JSON.parse(root.localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; } }
  function initialsOf(name) {
    var p = String(name || "").replace(/[^A-Za-z\s'-]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (!p.length) return "";
    return (p[0].charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase();
  }
  function clean(v) { return String(v == null ? "" : v).trim().replace(/[\s.-]+$/, "").toUpperCase(); }
  function valid(v) { return INITIALS.test(String(v || "")); }
  function forkName(ini, repo) { return ORG + "/" + clean(ini) + "-" + repo; }
  // "fde-program/AB-fde-pc-insurance-modernization" -> "AB" when it follows the program's naming, else "".
  function initialsFrom(fork, repo) {
    var m = String(fork || "").match(/^fde-program\/([A-Za-z]{2,4})-(.+)$/i);
    return m && m[2].toLowerCase() === String(repo || "").toLowerCase() ? m[1].toUpperCase() : "";
  }
  // The backend's answer -> one of: linked, not_found, not_a_fork, private, busy.
  function stateOf(body) {
    var f = body && body.fork;
    if (!f) return { key: "error" };
    if (f.readable) return { key: "linked", repo: f.repo };
    return { key: f.reason || "github_unavailable", repo: f.repo };
  }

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

  var dlg = null, ui = {}, repo = "", busy = false;
  function build() {
    dlg = make("dialog", "bf fk");
    dlg.id = "fk-dialog";
    dlg.setAttribute("aria-labelledby", "fk-h");
    var head = make("div", "bf-head"), ttl = make("div");
    ttl.appendChild(make("p", "bf-kick", "Your profile"));
    var h = make("h2", null, "Your fork"); h.id = "fk-h";
    ttl.appendChild(h); head.appendChild(ttl);
    var x = make("button", "icon-btn bf-x"); x.type = "button"; x.setAttribute("aria-label", "Close");
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    x.addEventListener("click", function () { dlg.close(); });
    head.appendChild(x); dlg.appendChild(head);

    var body = make("div", "bf-body");
    body.appendChild(make("p", null, "Fork the starter repository into fde-program with your initials in front of its name. Then link it here so the platform knows which fork is yours."));
    var form = make("form", "fk-form"); form.noValidate = true;
    var lab = make("label", "fk-label", "Your initials"); lab.setAttribute("for", "fk-ini");
    var inp = make("input", "fk-input"); inp.id = "fk-ini"; inp.type = "text"; inp.maxLength = 4;
    inp.autocomplete = "off"; inp.spellcheck = false; inp.setAttribute("autocapitalize", "characters");
    inp.setAttribute("aria-describedby", "fk-name fk-err");
    var name = make("p", "fk-name"); name.id = "fk-name";
    var err = make("p", "fk-err"); err.id = "fk-err"; err.setAttribute("aria-live", "polite");
    var go = make("button", "btn btn-primary fk-go", "Link my fork"); go.type = "submit";
    form.appendChild(lab); form.appendChild(inp); form.appendChild(name); form.appendChild(err); form.appendChild(go);
    body.appendChild(form);
    var st = make("div", "fk-state"); st.setAttribute("role", "status"); st.hidden = true;
    body.appendChild(st);
    dlg.appendChild(body);

    inp.addEventListener("input", function () { paintName(); err.textContent = ""; });
    form.addEventListener("submit", function (e) { e.preventDefault(); link(); });
    D.body.appendChild(dlg);
    ui = { inp: inp, name: name, err: err, go: go, st: st };
  }
  function paintName() {
    var v = clean(ui.inp.value);
    ui.name.textContent = repo ? "The platform looks for " + forkName(valid(v) ? v : "XX", repo) : "";
  }
  function showState(s) {
    var st = ui.st;
    st.hidden = false; st.textContent = ""; st.setAttribute("data-state", s.key);
    var title, text;
    if (s.key === "linked") { title = "Linked"; text = s.repo + " is linked as your fork."; }
    else if (s.key === "unsigned") { title = "Sign in first"; text = "Sign in with your access code, then link your fork."; }
    else if (s.key === "closed") { title = "Not open yet"; text = "Linking a fork opens with your client lead. Your trainer opens it for your cohort."; }
    else if (s.key === "error") { title = "Couldn't check"; text = "Check your connection and try again."; }
    else if (s.key === "saved") { title = "Saved"; text = s.repo + " is saved as your fork. Press Link my fork to check it on GitHub."; }
    else { var r = REASON[s.key] || REASON.github_unavailable; title = r[0]; text = r[1]; }
    st.appendChild(make("b", "fk-state-t", title));
    st.appendChild(make("span", null, " " + text));
  }
  async function link() {
    if (busy) return;
    var v = clean(ui.inp.value);
    if (!valid(v)) { ui.err.textContent = "Use two to four letters, like AB."; ui.inp.focus(); return; }
    if (!repo) { showState({ key: "error" }); return; }
    ui.inp.value = v; busy = true; ui.go.disabled = true; ui.go.textContent = "Checking…";
    var r = await call("/leads/fork", { fork: forkName(v, repo) });
    busy = false; ui.go.disabled = false; ui.go.textContent = "Link my fork";
    if (r.status === 401) return showState({ key: "unsigned" });
    if (r.status === 503 && r.body && r.body.error === "leads_disabled") return showState({ key: "closed" });
    if (!r.ok) {
      if (r.status === 400) { ui.err.textContent = "That name doesn't work on GitHub. Use two to four letters."; return; }
      return showState({ key: "error" });
    }
    var s = stateOf(r.body);
    showState(s);
    try { D.dispatchEvent(new CustomEvent("fde-fork-linked", { detail: { fork: s.repo, state: s.key } })); } catch (e) { /* old browser */ }
  }
  async function open() {
    if (!dlg) build();
    ui.st.hidden = true; ui.err.textContent = "";
    var me = ident();
    if (typeof dlg.showModal === "function") { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
    if (!me) { showState({ key: "unsigned" }); return; }
    var r = await call("/leads/state");
    if (r.status === 401) return showState({ key: "unsigned" });
    if (!r.ok) return showState({ key: r.status === 503 || r.status === 404 ? "closed" : "error" });
    repo = (r.body.client && r.body.client.repo) || "";
    var saved = r.body.fork && r.body.fork.repo;
    ui.inp.value = initialsFrom(saved, repo) || initialsOf(me.name);
    paintName();
    if (saved) showState({ key: "saved", repo: saved });
    ui.inp.focus();
  }

  root.FDE_FORK = { open: open, _test: { initialsOf: initialsOf, clean: clean, valid: valid, forkName: forkName, initialsFrom: initialsFrom, stateOf: stateOf } };
  try { D.dispatchEvent(new CustomEvent("fde-fork-ready")); } catch (e) { /* old browser */ }
})(typeof window !== "undefined" ? window : this);
