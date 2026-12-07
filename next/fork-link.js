/* fork-link.js: "Your fork" — the learner tells the platform which fork in fde-program is theirs.
   Charles, Dec 7: learners fork the starter repository into the fde-program organization (he adds them to the org),
   and "Repo name will just include their initials in front of original name no initials overlap". Then, 9:33 AM ET:
   "Why do you need their initials if you have their name? I think we just ask them to link their repo".
   So the learner pastes one thing: their fork's GitHub link (github.com/fde-program/<repo>) or its
   owner/name. The page checks only that the owner is fde-program and the name isn't the starter repository itself;
   it doesn't check initials or the name's shape (the backend's parse does the same, fde-backend PR 42).
   It sends fde-program/<name> to the backend's POST /leads/fork, which saves it and reads it on GitHub
   (fde-backend src/leads/index.js:119-125, src/leads/fork.js), and shows the answer as linked, not found, private,
   or not a fork of the starter repository.
   - Opened from the avatar menu (learner.js loads this file on demand) and from the client lead page's prompt.
   - GET /leads/state gives this week's starter repository (client.repo) and the saved fork, if any.
   - A native <dialog> with the brownfield setup popup's look (learner.css .bf). Nothing here is sent anywhere else. */
(function (root) {
  "use strict";
  var D = root.document;
  var ORG = "fde-program";
  var PART = /^[A-Za-z0-9._-]{1,100}$/;
  var REASON = {
    not_found: ["Not found", "There's no fde-program repository with that name yet. Check the link, or fork the starter repository into fde-program with your initials in front of its name, then check again."],
    not_a_fork: ["Not a fork of the starter", "That repository exists in fde-program, but it isn't a fork of this week's starter repository. Fork the starter repository again with your initials in front."],
    private: ["Private", "That fork is private, so the platform can't see it. Forks in the program stay public."],
    rate_limited: ["GitHub is busy", "GitHub isn't answering right now. Your fork is saved; check again in a few minutes."],
    github_unavailable: ["GitHub is busy", "GitHub isn't answering right now. Your fork is saved; check again in a few minutes."]
  };

  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function ident() { try { return JSON.parse(root.localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; } }
  // A pasted GitHub link (with or without its scheme, www. or .git) or "fde-program/AB-x" -> { owner, name }, else null.
  function parse(v) {
    var t = String(v == null ? "" : v).trim().replace(/[?#].*$/, "");
    t = t.replace(/^[a-z]+:\/*/i, "").replace(/^(www\.)?github\.com\//i, "");
    var p = t.split("/").filter(Boolean);
    if (p.length < 2) return null;
    var owner = p[0], name = p[1].replace(/\.git$/i, "");
    return PART.test(owner) && PART.test(name) && name !== "." && name !== ".." ? { owner: owner, name: name } : null;
  }
  function example(repo) { return "github.com/" + ORG + "/AB-" + (repo || "starter-repository"); }
  // What the learner typed -> { fork: "fde-program/<name>" } or { err: "what to fix" }.
  function check(v, repo) {
    var f = parse(v);
    if (!f) return { err: "Paste your fork's link, like " + example(repo) + "." };
    if (f.owner.toLowerCase() !== ORG) return { err: "That repository isn't in fde-program. Fork the starter repository into the fde-program organization, then link that fork." };
    if (repo && f.name.toLowerCase() === String(repo).toLowerCase()) return { err: "That's the starter repository itself. Link your fork of it." };
    // No check on the name beyond GitHub's rules (fde-backend PR 42 does the same): whether it really is a fork of
    // the starter is the backend's parent check on GitHub's own answer (src/leads/fork.js readFork).
    return { fork: ORG + "/" + f.name };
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
    body.appendChild(make("p", null, "Paste the link to your fork of the starter repository in fde-program, so the platform knows which fork is yours."));
    var form = make("form", "fk-form"); form.noValidate = true;
    var lab = make("label", "fk-label", "Your fork's link"); lab.setAttribute("for", "fk-url");
    var inp = make("input", "fk-input"); inp.id = "fk-url"; inp.type = "text"; inp.maxLength = 200;
    inp.autocomplete = "off"; inp.spellcheck = false; inp.setAttribute("autocapitalize", "none"); inp.setAttribute("inputmode", "url");
    inp.setAttribute("aria-describedby", "fk-name fk-err");
    var name = make("p", "fk-name"); name.id = "fk-name";
    var err = make("p", "fk-err"); err.id = "fk-err"; err.setAttribute("aria-live", "polite");
    var go = make("button", "btn btn-primary fk-go", "Link my fork"); go.type = "submit";
    form.appendChild(lab); form.appendChild(inp); form.appendChild(name); form.appendChild(err); form.appendChild(go);
    body.appendChild(form);
    var st = make("div", "fk-state"); st.setAttribute("role", "status"); st.hidden = true;
    body.appendChild(st);
    dlg.appendChild(body);

    inp.addEventListener("input", function () { err.textContent = ""; });
    form.addEventListener("submit", function (e) { e.preventDefault(); link(); });
    D.body.appendChild(dlg);
    ui = { inp: inp, name: name, err: err, go: go, st: st };
  }
  function paintName() {
    ui.name.textContent = "For example " + example(repo);
    ui.inp.placeholder = example(repo);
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
    if (!repo) { showState({ key: "error" }); return; }
    var c = check(ui.inp.value, repo);
    if (c.err) { ui.err.textContent = c.err; ui.inp.focus(); return; }
    busy = true; ui.go.disabled = true; ui.go.textContent = "Checking…";
    var r = await call("/leads/fork", { fork: c.fork });
    busy = false; ui.go.disabled = false; ui.go.textContent = "Link my fork";
    if (r.status === 401) return showState({ key: "unsigned" });
    if (r.status === 503 && r.body && r.body.error === "leads_disabled") return showState({ key: "closed" });
    if (!r.ok) {
      if (r.status === 400) { ui.err.textContent = "The platform couldn't read that as a fork in fde-program. Check the link."; return; }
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
    ui.inp.value = saved || "";
    paintName();
    if (saved) showState({ key: "saved", repo: saved });
    ui.inp.focus();
  }

  root.FDE_FORK = { open: open, _test: { parse: parse, check: check, stateOf: stateOf } };
  try { D.dispatchEvent(new CustomEvent("fde-fork-ready")); } catch (e) { /* old browser */ }
})(typeof window !== "undefined" ? window : this);
