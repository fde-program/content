/* Sends the fork's fde-program/<name> to POST /leads/fork, which saves it and checks it on GitHub. GET /leads/state
   gives this week's starter repository (client.repo) and the saved fork. This page checks only that the owner is
   fde-program and that the name isn't the starter's own. */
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
  function check(v, repo) {
    var f = parse(v);
    if (!f) return { err: "Paste your fork's link, like " + example(repo) + "." };
    if (/\./.test(f.owner)) return { err: "That isn't a GitHub link. Your fork is on github.com, in fde-program." };
    if (f.owner.toLowerCase() !== ORG) return { err: "This one belongs to " + f.owner + ". Your fork should be in fde-program." };
    if (repo && f.name.toLowerCase() === String(repo).toLowerCase()) return { err: "That's the starter repository itself. Link your fork of it." };
    // Whether it really is a fork is the service's check, from GitHub's own answer.
    return { fork: ORG + "/" + f.name };
  }
  // One of: linked, not_found, not_a_fork, private, busy, or error with no answer.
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

  /* Used by the pop-up and by Week 1's last setup step (client-lead.js); id keeps their labels apart. */
  function makeForm(id, button) {
    var repo = "", busy = false;
    var el = make("div", "fk"), form = make("form", "fk-form"); form.noValidate = true;
    var lab = make("label", "fk-label", "GitHub link"); lab.setAttribute("for", id + "-url");
    var inp = make("input", "fk-input"); inp.id = id + "-url"; inp.type = "text"; inp.maxLength = 200;
    inp.autocomplete = "off"; inp.spellcheck = false; inp.setAttribute("autocapitalize", "none"); inp.setAttribute("inputmode", "url");
    inp.setAttribute("aria-describedby", id + "-line");
    var go = make("button", "btn btn-primary fk-go", button); go.type = "submit";
    var line = make("p", "fk-line"); line.id = id + "-line"; line.setAttribute("aria-live", "polite");
    [lab, inp, go, line].forEach(function (n) { form.appendChild(n); });
    var st = make("div", "fk-state"); st.setAttribute("role", "status"); st.hidden = true;
    el.appendChild(form); el.appendChild(st);

    function setLine(tone, text) {
      if (line.textContent !== text) line.textContent = text;
      line.setAttribute("data-tone", tone);
      if (tone === "bad") inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid");
    }
    // Until the link has an owner and a name, show the example; pressing the button says what is missing.
    // Typing is not read aloud letter by letter; the answer to a press is.
    function paint(pressed) {
      line.setAttribute("aria-live", pressed ? "polite" : "off");
      var c = check(inp.value, repo);
      if (c.fork) setLine("ok", c.fork.slice(ORG.length + 1) + ", in fde-program");
      else if (parse(inp.value) || pressed) setLine("bad", c.err);
      else setLine("", "Looks like " + example(repo));
      return c;
    }
    function showState(s) {
      st.hidden = false; st.textContent = ""; st.setAttribute("data-state", s.key);
      setLine("", "");
      var title, text;
      if (s.key === "linked") { title = "Linked"; text = s.repo + " is linked as your fork."; }
      else if (s.key === "unsigned") { title = "Sign in first"; text = "Sign in with your access code, then link your fork."; }
      else if (s.key === "closed") { title = "Not open yet"; text = "Linking a fork opens with your client lead. Your trainer opens it for your cohort."; }
      else if (s.key === "error") { title = "Couldn't check"; text = "Check your connection and try again."; }
      else if (s.key === "saved") { title = "Saved"; text = s.repo + " is saved as your fork. Press " + button + " to check it on GitHub."; }
      else { var r = REASON[s.key] || REASON.github_unavailable; title = r[0]; text = r[1]; }
      st.appendChild(make("b", "fk-state-t", title));
      st.appendChild(make("span", null, " " + text));
    }
    async function link() {
      if (busy) return;
      if (!repo) { if (st.hidden) showState({ key: "error" }); return; }
      st.hidden = true;
      var c = paint(true);
      if (c.err) { inp.focus(); return; }
      busy = true; go.disabled = true; go.textContent = "Checking…";
      var r = await call("/leads/fork", { fork: c.fork });
      busy = false; go.disabled = false; go.textContent = button;
      if (r.status === 401) return showState({ key: "unsigned" });
      if (r.status === 503 && r.body && r.body.error === "leads_disabled") return showState({ key: "closed" });
      if (!r.ok) {
        if (r.status === 400) { setLine("bad", "The platform couldn't read that as a fork in fde-program. Check the link."); return; }
        return showState({ key: "error" });
      }
      var s = stateOf(r.body);
      showState(s);
      try { D.dispatchEvent(new CustomEvent("fde-fork-linked", { detail: { fork: s.repo, state: s.key } })); } catch (e) { /* old browser */ }
    }
    inp.addEventListener("input", function () { if (!repo) return; st.hidden = true; paint(); });
    form.addEventListener("submit", function (e) { e.preventDefault(); link(); });
    return {
      el: el,
      state: showState,
      focus: function () { inp.focus(); },
      set: function (starter, saved) {
        repo = starter || ""; inp.value = saved || ""; st.hidden = true;
        paint();
        if (saved) showState({ key: "saved", repo: saved });
      }
    };
  }

  var dlg = null, ui = null;
  function build() {
    dlg = make("dialog", "bf fk-dlg");
    dlg.id = "fk-dialog";
    dlg.setAttribute("aria-labelledby", "fk-h");
    var head = make("div", "bf-head");
    var h = make("h2", null, "Link your fork"); h.id = "fk-h";
    head.appendChild(h);
    var x = make("button", "icon-btn bf-x"); x.type = "button"; x.setAttribute("aria-label", "Close");
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    x.addEventListener("click", function () { dlg.close(); });
    head.appendChild(x); dlg.appendChild(head);
    var body = make("div", "bf-body");
    ui = makeForm("fk", "Link fork");
    body.appendChild(ui.el); dlg.appendChild(body);
    D.body.appendChild(dlg);
  }
  async function open() {
    if (!dlg) build();
    ui.set("", "");
    var me = ident();
    if (typeof dlg.showModal === "function") { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
    if (!me) { ui.state({ key: "unsigned" }); return; }
    var r = await call("/leads/state");
    if (r.status === 401) return ui.state({ key: "unsigned" });
    if (!r.ok) return ui.state({ key: r.status === 503 || r.status === 404 ? "closed" : "error" });
    ui.set(r.body.client && r.body.client.repo, r.body.fork && r.body.fork.repo);
    ui.focus();
  }

  root.FDE_FORK = { open: open, form: makeForm, _test: { parse: parse, check: check, stateOf: stateOf } };
  try { D.dispatchEvent(new CustomEvent("fde-fork-ready")); } catch (e) { /* old browser */ }
})(typeof window !== "undefined" ? window : this);
