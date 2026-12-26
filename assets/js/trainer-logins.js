/* The Logins tab's own parts on the trainer desk: Add a login, Bulk invite, Add an email, Revoked and Invites waiting.
   trainer.html draws the table and passes in its lists; trainer-email-signin.js has the email requests and their words.
   A send with no clear answer is remembered here until the page closes, so it is never repeated by accident. */
(function (root) {
  "use strict";

  let K = null; // what trainer.html passes to mount
  const E = () => root.FDETrainerEmail;
  const emailOn = () => !!(E() && E().isOn());
  const $ = id => document.getElementById(id);
  const esc = s => K.esc(s);
  const ic = n => (n === "mail" ? (root.FDE && root.FDE.icons && root.FDE.icons.mail) || "" : root.FDETrainerCohort ? root.FDETrainerCohort.ic(n) : "");

  const tidy = s => String(s || "").replace(/\s+/g, " ").trim();
  const fold = s => tidy(s).toLowerCase();
  const same = (a, b) => !!fold(a) && fold(a) === fold(b);
  const people = n => n + (n === 1 ? " person" : " people");
  const emails = n => n + (n === 1 ? " email" : " emails");
  const quiet = (attrs, words) => '<button type="button" class="btn btn-quiet" ' + attrs + ">" + words + "</button>";
  const solid = (attrs, words) => '<button type="button" class="btn go" ' + attrs + ">" + words + "</button>";

  const SESSION = "Your trainer session has expired. Sign in again in another tab, then try once more. What you typed stays here.";
  const LAG = "The lists can take a minute to catch up.";
  // Only a 4xx answer proves that nothing was sent or changed.
  const refused = r => r.status >= 400 && r.status < 500;
  function reason(r) {
    const e = r.data && r.data.error;
    return (e && ((E() && E().RESULT_TEXT[e]) || e)) || r.status || "no answer";
  }
  function refusal(what, r) {
    const known = r.data && r.data.error && E() && E().RESULT_TEXT[r.data.error];
    return r.status === 403 && !known ? SESSION : what + ": " + reason(r) + ". Nothing changed.";
  }

  function cohortWord(slug) {
    const c = K.cohorts().find(x => x.slug === slug);
    return c ? root.FDETrainerCohort.called(c) : "";
  }
  const ROLE_WORD = { learner: "login", practice: "practice login", qc: "QC login", trainer: "trainer login" };
  function loginWord(l) {
    const at = l.role === "trainer" ? "" : cohortWord(l.cohort);
    return "a " + (ROLE_WORD[l.role] || "login") + (at ? " in " + at : l.role === "trainer" ? "" : " with no cohort");
  }
  // The service matches an invite to a login by name, so this decides who gets the link.
  function match(name) {
    const all = K.logins().filter(l => same(l.name, name)), l = all[0];
    return { l, all, kind: !l ? "new" : all.length > 1 ? "shared" : l.role !== "learner" ? "other" : l.email ? "has" : "bare" };
  }
  function sentAgo(v) { return E().sentWord(v.sentAt).toLowerCase(); }
  function waiting(name) {
    const v = INVITES.list.find(x => same(x.name, name));
    return v ? " An invite sent " + (sentAgo(v) || "earlier") + " is still waiting." : "";
  }

  /* ---- sends with no clear answer ---- */
  let UNSURE = [];
  // Notes what the lists showed just before a send, so anything new in them afterwards came from it.
  function remember(kind, name, email) {
    const held = UNSURE.filter(m => about(m, name, email));
    const m = {
      kind, name, email, held, checked: false, shown: false,
      ids: new Set(K.logins().map(l => l.id)), mails: new Set(K.logins().filter(l => l.email).map(l => l.id)),
      refs: INVITES.load === "ready" ? new Map(INVITES.list.map(v => [v.ref, v.sentAt])) : null
    };
    UNSURE = UNSURE.filter(x => !held.includes(x)).concat(m);
    return m;
  }
  function about(m, name, email) { return same(m.name, name) || same(m.email, email); }
  function forget(m) { UNSURE = UNSURE.filter(x => x !== m); }
  // A refused repeat says nothing about the try before it.
  function putBack(m) { forget(m); UNSURE = UNSURE.concat(m.held); }
  function proof(m) {
    const invite = m.kind === "invite" && m.refs && INVITES.list.find(v => same(v.name, m.name) && !(m.refs.has(v.ref) && m.refs.get(v.ref) === v.sentAt));
    const login = K.logins().find(l => same(l.name, m.name) && (!m.ids.has(l.id) || (m.kind === "invite" && l.email && !m.mails.has(l.id))));
    return { invite, login, is: invite || (login && login.email && m.kind === "invite") ? "sent" : login ? "added" : "unknown" };
  }
  function recall(name, email) {
    const m = UNSURE.find(x => about(x, name, email));
    if (!m) return null;
    const is = proof(m).is;
    if (is === "sent") m.shown = true;
    else if (m.shown) { forget(m); return null; } // it was there, and has been cancelled or used since
    return m;
  }
  async function look(kind) {
    const got = await Promise.all([K.reload(), kind === "invite" ? loadInvites() : true]);
    return got.every(Boolean);
  }

  /* ---- shared by the pop-ups ---- */
  // p.question() is what closing would lose, or null. p.busy holds the pop-up while a send is out.
  function bind(id, p) {
    const d = $(id);
    p.d = d; p.busy = false; p.asked = null;
    d.querySelector(".dk-dlg-in").insertAdjacentHTML("beforeend", '<div class="dk-cf-ask" hidden><p id="' + id + '-ask"></p><div class="dk-cf-acts">' +
      '<button type="button" class="btn go" data-keep aria-describedby="' + id + '-ask"></button><button type="button" class="btn" data-drop></button></div></div>');
    const box = d.querySelector(".dk-cf-ask");
    p.ask = q => {
      const back = p.asked && p.asked.back;
      p.asked = q && { ...q, back: document.activeElement };
      box.hidden = !q;
      d.querySelectorAll(".lg-go").forEach(x => { x.hidden = !!q; });
      if (!q) return back;
      box.querySelector("p").innerHTML = q.words;
      box.querySelector("[data-keep]").textContent = q.keep;
      box.querySelector("[data-drop]").textContent = q.drop;
      box.querySelector("[data-keep]").focus();
      return null;
    };
    p.may = () => {
      if (p.busy) return false;
      if (p.asked) return true;
      const q = p.question();
      if (q) p.ask({ ...q, then: () => K.close(d) });
      return !q;
    };
    p.lock = on => {
      p.busy = on;
      d.querySelectorAll("[data-lock]").forEach(x => x.toggleAttribute("inert", on));
      d.querySelectorAll("button").forEach(b => { if (on) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); });
      if (!on && !d.open) K.open(d); // a browser can close a pop-up during a send, and its result must still be seen
    };
    d._may = p.may;
    d.addEventListener("cancel", e => { if (e.target === d && !p.may()) e.preventDefault(); });
    d.addEventListener("keydown", e => {
      if (e.key === "Escape" && !p.may()) e.preventDefault();
      if (e.key === "Enter" && e.repeat && e.target.localName !== "textarea") e.preventDefault();
    });
    d.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      if (e.detail > 1 || b.getAttribute("aria-disabled") === "true") { e.preventDefault(); return; }
      if (b.hasAttribute("data-keep")) { const back = p.ask(null); (back && d.contains(back) && !back.closest("[hidden]") ? back : d.querySelector("h2")).focus(); }
      else if (b.hasAttribute("data-drop")) { const then = p.asked.then; p.ask(null); then(); }
      else if (p.press) p.press(b);
    });
    d.addEventListener("input", () => { if (p.asked) p.ask(null); });
  }
  function tell(el, words, plain) {
    el.toggleAttribute("data-plain", !!plain);
    el.textContent = words;
    if (el._field) { root.FDETrainerUI.clearFieldError(el._field, el); el._field = null; el.textContent = words; }
  }
  function fault(input, el, words) { tell(el, ""); el._field = input; root.FDETrainerUI.setFieldError(input, el, words, true); }

  /* ---- Add a login ---- */
  const ROLE_HELP = {
    learner: "Counts in the cohort and gets lessons, client work and practice.",
    practice: "Can try everything. Not scored, and sees no learner data.",
    qc: "View only, and not counted as a learner.",
    trainer: "Gets this desk. Pick the cohorts they can see on the Admin tab."
  };
  const ADD = {
    view: "form", code: "", copied: false, warned: "",
    question() {
      if (ADD.view === "code") return ADD.copied ? null : { words: "<b>Close without the code?</b> It hasn’t been copied, and it can’t be shown again.", keep: "Keep it open", drop: "Close without the code" };
      const typed = ADD.view === "form" && ["f-name", "f-last", "f-email"].some(id => tidy($(id).value));
      return typed ? { words: "<b>Close without adding them?</b> What you typed here will be lost.", keep: "Keep editing", drop: "Close" } : null;
    },
    press(b) {
      const does = b.getAttribute("data-a");
      if (b.id === "f-code") add("code");
      else if (b.id === "f-again") add(typed().mailed ? "email" : "code", true);
      else if (does === "copy") copyCode();
      else if (does === "done") { if (ADD.may()) K.close(ADD.d); }
      else if (does === "another") {
        const q = ADD.question();
        if (q) ADD.ask({ ...q, words: q.words.replace("Close without", "Go on without"), drop: "Go on without the code", then: anotherLogin }); else anotherLogin();
      }
    }
  };
  function typed() {
    const role = $("f-role").value || "learner", mailed = emailOn() && role === "learner";
    return { role, mailed, name: tidy($("f-name").value + " " + $("f-last").value), email: mailed ? $("f-email").value.trim() : "", cohort: $("f-cohort").value };
  }
  function secondPerson(name, m) {
    return name + " already has " + (m.all.length > 1 ? m.all.length + " logins" : loginWord(m.l)) + ". A new code makes another person with the same name.";
  }
  // Who an email to this name would reach, when that isn't simply someone new.
  function linkWords(name, m) {
    if (m.kind === "bare") return name + " already has " + loginWord(m.l) + ", with no email. The link goes to that login, and nobody is moved." + waiting(name);
    if (m.kind === "has") return name + " already has " + loginWord(m.l) + ", with the email " + m.l.email + ". Nothing is sent. To change the email, press Access on their row and remove it there, then press Add email.";
    if (m.kind === "other") return name + " already has " + loginWord(m.l) + ", and a link only goes to a learner’s login. Nothing is sent. Change the name, or give a code instead.";
    if (m.kind === "shared") return m.all.length + " logins are called " + name + ", so a link can’t tell them apart. Nothing is sent. Press Add email on the right row instead.";
    return "";
  }
  function paintAdd() {
    if (ADD.busy) return;
    const t = typed(), m = match(t.name), mem = recall(t.name, t.email), is = mem && proof(mem).is;
    $("f-email-f").hidden = !t.mailed;
    $("f-role-h").textContent = ROLE_HELP[t.role] || "";
    const revoked = K.revoked().some(l => same(l.name, t.name));
    const words = mem ? (is === "sent" ? "The lists show that " + mem.name + "’s email went out. To send another, press Resend under Invites waiting." : (mem.kind === "invite" ? "An email to " : "Adding ") + mem.name + " couldn’t be confirmed. The lists are checked before anything is sent again.") :
      t.mailed && m.l ? linkWords(t.name, m) : m.l ? secondPerson(t.name, m) :
      revoked ? "A revoked login is called " + t.name + ". If it’s the same person, restore it with Show revoked instead." : "";
    if ($("f-note").textContent !== words) $("f-note").textContent = words;
    const second = ADD.warned && ADD.warned === warning(t.name, m), go = mem ? "Check the lists" : t.mailed ? (m.kind === "bare" ? "Send the email" : "Add and send email") : second ? "Make a second login" : "Create code";
    $("f-go").innerHTML = (t.mailed && !mem ? ic("mail") : "") + go;
    $("f-code").hidden = !t.mailed || !!mem;
    $("f-code").textContent = second ? "Make a second login" : "Give me a code instead";
    $("f-again").hidden = !(mem && mem.checked && is !== "sent");
    $("f-again").textContent = t.mailed ? "Send it again anyway" : "Add it again anyway";
  }
  function warning(name, m) { return fold(name) + " " + m.all.map(l => l.id).join(" "); }

  async function add(how, again) {
    if (ADD.busy) return;
    const t = typed(), err = $("f-err"), stop = words => { ADD.lock(false); paintAdd(); tell(err, words); };
    if (ADD.asked) ADD.ask(null);
    tell(err, "");
    if (!tidy($("f-name").value)) return fault($("f-name"), err, "Enter a first name.");
    if (how === "email" && !t.email) return fault($("f-email"), err, "Type their email, or press “Give me a code instead”.");
    if (how === "email" && !E().looksLikeEmail(t.email)) return fault($("f-email"), err, "That isn’t an email address.");
    const old = recall(t.name, t.email);
    ADD.lock(true);
    $("f-go").focus(); // the field that had focus is inert now
    tell(err, old && !again ? "Checking the lists…" : how === "email" ? "Sending…" : "Adding…", true);
    if (old && !again) return settleAdd(old, await look(old.kind));
    if (!K.fresh() && !await K.reload()) return stop("The logins couldn’t be loaded, so this name couldn’t be checked. Nothing was sent. Try again in a moment.");
    const m = match(t.name);
    if (how === "email" && !["new", "bare"].includes(m.kind)) { stop(""); return fault($("f-name"), err, linkWords(t.name, m)); }
    if (how === "email" && m.kind === "new" && !t.cohort) { stop(""); return fault($("f-cohort"), err, "Pick a cohort. Nobody has this name yet, so they need one to get a login."); }
    if (how === "code" && m.l && !again && ADD.warned !== warning(t.name, m)) {
      ADD.warned = warning(t.name, m);
      return stop(secondPerson(t.name, m) + " Press “Make a second login” if you want that.");
    }
    const mem = remember(how === "email" ? "invite" : "code", t.name, t.email);
    const r = how === "email" ? await E().invite([{ name: t.name, email: t.email }], t.cohort) : await K.post("/auth/add", { name: t.name, role: t.role, cohort: t.cohort });
    if (refused(r)) { putBack(mem); return stop(refusal(how === "email" ? "The email wasn’t sent" : "Could not add the login", r)); }
    if (how === "email") {
      const all = r.ok && r.data.results, x = Array.isArray(all) && all.length === 1 && all[0];
      if (!x) return settleAdd(mem, await look("invite"));
      if (x.ok) forget(mem); else putBack(mem);
      look("invite");
      if (!x.ok) return stop("Not sent: " + (E().RESULT_TEXT[x.error] || x.error || "the service gave no reason") + ".");
      return showAdded(m.kind === "bare" ? "The link went to " + t.name + "’s login" + inCohort(m.l.cohort) + "." : t.name + " is in " + cohortWord(t.cohort) + ".", "The login email went to " + t.email + ".", WAITS);
    }
    if (!r.ok || !r.data.code) return settleAdd(mem, await look("code"));
    forget(mem);
    K.reload();
    ADD.code = String(r.data.code); ADD.copied = false;
    const at = cohortWord(t.cohort), who = r.data.name || t.name;
    showAdded(at && t.role !== "trainer" ? who + " is in " + at + "." : who + " has " + (t.role === "trainer" ? "a trainer login." : "a login with no cohort."), "Give them this code now. It can’t be shown again.", "No email was sent.", "code");
  }
  const inCohort = slug => (cohortWord(slug) ? " in " + cohortWord(slug) : "");
  const WAITS = "It sits under Invites waiting on this page until they open it. You can send it again from there.";
  // Says what the lists show after a send that wasn't confirmed.
  function settleAdd(m, read) {
    const p = proof(m), at = p.login ? inCohort(p.login.cohort) : "";
    if (read && p.is === "sent") {
      m.shown = true;
      return showAdded(m.name + "’s email went out.", "The answer was lost, but the lists show it" + (p.invite ? ", sent " + (sentAgo(p.invite) || "just now") : "") + ".", p.invite ? WAITS : "");
    }
    if (read && m.kind === "code" && p.is === "added") {
      forget(m);
      return showAdded(m.name + " has a login" + at + ".", "The answer was lost, and the code with it. To get a new one, press Access on their row, then Issue new code.", "");
    }
    m.checked = read;
    ADD.lock(false); paintAdd();
    tell($("f-err"), "This couldn’t be confirmed, so " + (m.kind === "invite" ? "the email may have gone out. " : "the login may have been added. ") +
      (!read ? "The lists couldn’t be loaded either. Press “Check the lists” before anything is sent again." :
        (p.is === "added" ? "The list shows a new login for " + m.name + at + ", but no email yet. " : m.name + " isn’t in the lists yet. ") + LAG + " Press “" + $("f-again").textContent + "” only if you’re sure it’s missing: " + (m.kind === "invite" ? "they could get two emails." : "it could make two people.")));
  }
  function showAdded(lead, rest, note, kind) {
    ADD.lock(false);
    ADD.view = kind || "sent"; ADD.warned = "";
    $("f-form").hidden = true;
    $("f-done").hidden = false;
    $("f-done").innerHTML = '<p class="lg-did" id="f-did">' + (kind ? "" : ic("ok")) + "<span><b>" + esc(lead) + "</b> " + esc(rest) + "</span></p>" +
      (kind ? '<div class="lg-code"><b class="dk-code" id="r-code">' + esc(ADD.code) + "</b>" + quiet('data-a="copy" aria-describedby="f-did"', "Copy") + '</div><p class="tr-err" id="f-said" data-plain role="status"></p>' : "") +
      (note ? '<p class="dk-cf-h">' + esc(note) + "</p>" : "") +
      '<div class="lg-go">' + quiet('data-a="another"', "Add another") + solid('data-a="done"' + (kind ? "" : ' aria-describedby="f-did"'), "Done") + "</div>";
    $("f-done").querySelector(kind ? '[data-a="copy"]' : '[data-a="done"]').focus();
  }
  async function copyCode() {
    const c = root.navigator && root.navigator.clipboard, code = ADD.code;
    let ok = false;
    try { if (c && c.writeText) { await c.writeText(code); ok = true; } } catch (e) { /* said below */ }
    if (ADD.code !== code || !$("f-said")) return;
    if (ok) ADD.copied = true;
    tell($("f-said"), ok ? "Copied." : "It couldn’t be copied. Select the code and copy it yourself.", ok);
  }
  // The code goes from the page as soon as its view does.
  function clearAdded() {
    ADD.code = ""; ADD.copied = false; ADD.view = "form"; ADD.warned = "";
    $("f-done").innerHTML = ""; $("f-done").hidden = true; $("f-form").hidden = false;
    ["f-name", "f-last", "f-email"].forEach(id => { $(id).value = ""; });
    tell($("f-err"), "");
    paintAdd();
  }
  function anotherLogin() { clearAdded(); $("f-name").focus(); }

  /* ---- Bulk invite: the list, the check, what happened ---- */
  const BULK = {
    view: "list", rows: [], cohort: "", out: [], left: [],
    question() { return BULK.view !== "done" && tidy($("ei-list").value) ? { words: "<b>Close without sending?</b> The list you typed here will be lost.", keep: "Keep editing", drop: "Close" } : null; },
    press(b) {
      const does = b.getAttribute("data-b");
      if (does === "back") backToList();
      else if (does === "send") sendRows(judge(BULK.rows, BULK.cohort).flatMap((j, i) => j.to ? [{ name: tidy(BULK.rows[i].name), email: BULK.rows[i].email.trim(), to: j.to }] : []));
      else if (does === "again") { BULK.rows[Number(b.getAttribute("data-i"))].again = true; paintRows(); BULK.d.querySelector('[data-b="send"]').focus(); }
      else if (does === "look") lookAgain();
      else if (does === "resend") sendRows(BULK.out.filter(x => proof(x.mem).is !== "sent"));
      else if (does === "fix") { const lines = BULK.left.map(x => [x.name, x.email].filter(Boolean).join(", ")); showBulk("list"); $("ei-list").value = lines.join("\n"); $("ei-list").focus(); }
      else if (does === "done") K.close(BULK.d);
    }
  };
  function showBulk(view) {
    BULK.view = view;
    [["ei-form", "list"], ["ei-check", "check"], ["ei-done", "done"]].forEach(([id, v]) => { $(id).hidden = v !== view; });
    BULK.d.querySelector("h2").textContent = "Bulk invite";
  }
  // What each line does. Only a line with a "to" is sent: "new" adds a login, "old" uses the one they have.
  function judge(rows, cohort) {
    const byMail = new Map(), byName = new Map();
    return rows.map(r => {
      const name = tidy(r.name), email = r.email.trim();
      const fix = (field, words) => ({ is: "fix", field, words }), skip = words => ({ is: "skip", words: words + ". Skipped" });
      if (!name) return fix("name", "No name. Add it here");
      if (name.includes("@")) return fix("name", "That’s an address, not a name. Fix it here");
      if (!email) return fix("email", "No email. Add it here");
      if (!E().looksLikeEmail(email)) return fix("email", "Not an email address. Fix it here");
      const mem = recall(name, email), m = match(name);
      if (mem && proof(mem).is === "sent") return skip("Already sent, and the lists show it");
      if (m.kind === "has") return skip("Already has " + loginWord(m.l));
      if (m.kind === "other") return skip("Already has " + loginWord(m.l) + ". A link only goes to a learner");
      if (m.kind === "shared") return skip(m.all.length + " logins share this name. Use Add email on the right row");
      const twin = byMail.get(fold(email));
      if (twin) return { is: "skip", words: same(twin, name) ? "Listed twice, sent once" : "Same address as " + twin + ". Sent once" };
      if (byName.has(fold(name))) return fix("name", "Another line has this name. Change it, or it’s left out");
      if (mem && !r.again) return { is: "risk", words: "The last try couldn’t be confirmed, so it may have been sent" };
      if (m.kind === "new" && !cohort) return { is: "left", words: "No login has this name. Go back and pick a cohort to add one" };
      byMail.set(fold(email), name); byName.set(fold(name), 1);
      const to = m.kind === "bare" ? "old" : "new";
      return { is: "send", to, words: (to === "old" ? "Goes to the login they already have" + inCohort(m.l.cohort) + "." + waiting(name) : "Gets an email") + (mem ? " again, and may get two" : "") };
    });
  }
  function sumWords(js) {
    const count = k => js.filter(j => j.is === k).length, n = count("send"), old = js.filter(j => j.to === "old").length, to = cohortWord(BULK.cohort), fix = count("fix"), risk = count("risk"), left = count("left");
    const one = (k, a, b) => k + " " + (k === 1 ? a : b);
    return "<b>" + (n ? people(n) + (n === 1 ? " gets" : " get") + " an email" + (old ? "" : (n === 1 ? " and joins " : " and join ") + esc(to)) + "." : "Nobody gets an email yet.") + "</b>" +
      (!old ? "" : old === n ? (n === 1 ? " It goes to the login they already have." : " Each goes to the login they already have.") : " " + one(n - old, "joins ", "join ") + esc(to) + ", and " + one(old, "goes", "go") + " to the login they already have.") +
      (fix ? " " + (fix === 1 ? "1 needs a fix. Fix it below, or it’s left out." : fix + " need a fix. Fix them below, or they’re left out.") : "") +
      (risk ? " " + one(risk, "may have been sent already, so it’s left out.", "may have been sent already, so they’re left out.") : "") +
      (left ? " " + one(left, "has no login and no cohort to join.", "have no login and no cohort to join.") : "") +
      (n ? " Check each address, because whoever opens a link is signed in as that person." : "");
  }
  const MARK = { send: "mail", fix: "fix", skip: "ok", risk: "bad", left: "bad" };
  function paintRows() {
    const js = judge(BULK.rows, BULK.cohort), body = $("ei-rows");
    BULK.rows.forEach((r, i) => {
      const j = js[i], tr = body.children[i];
      ["name", "email"].forEach((k, at) => {
        const cell = tr.children[at], needs = j.field === k || (k === "name" ? !tidy(r.name) : !E().looksLikeEmail(r.email.trim()));
        let input = cell.querySelector("input");
        if (needs && !input) { cell.innerHTML = '<input type="text" data-k="' + k + '" data-i="' + i + '" value="' + esc(r[k]) + '" aria-label="' + (k === "name" ? "Name" : "Email") + ", line " + (i + 1) + '" aria-describedby="ei-w' + i + '" autocomplete="off" spellcheck="false">'; input = cell.querySelector("input"); }
        else if (!input && !cell.textContent) cell.textContent = r[k];
        if (input) input.toggleAttribute("data-bad", needs);
      });
      const words = ic(MARK[j.is]) + '<span id="ei-w' + i + '">' + esc(j.words) + "</span>" + (j.is === "risk" ? '<button type="button" class="linkish" data-b="again" data-i="' + i + '">Send it again anyway</button>' : "");
      const cell = tr.children[2];
      if (cell._was !== words) { cell.innerHTML = '<div class="lg-w">' + words + "</div>"; cell._was = words; }
      tr.setAttribute("data-is", j.is);
    });
    const sum = sumWords(js), n = js.filter(j => j.to).length, send = BULK.d.querySelector('[data-b="send"]');
    if ($("ei-sum")._was !== sum) { $("ei-sum").innerHTML = sum; $("ei-sum")._was = sum; }
    send.hidden = !n;
    send.innerHTML = ic("mail") + "Send " + emails(n);
  }
  async function checkList() {
    if (BULK.busy) return;
    const area = $("ei-list"), err = $("ei-err"), lines = E().parseInviteLines(area.value);
    if (BULK.asked) BULK.ask(null);
    tell(err, "");
    if (!lines.length) return fault(area, err, "Paste at least one line: Name, email.");
    if (lines.length > 40) return fault(area, err, "That’s " + lines.length + " lines. Up to 40 at a time, so split the list.");
    const open = lines.some(x => { const m = recall(x.name, x.email); return m && proof(m).is !== "sent"; });
    if (open || !K.fresh()) {
      BULK.lock(true); $("ei-go").focus();
      tell(err, "Checking the lists…", true);
      const read = await look(open ? "invite" : "code");
      BULK.lock(false);
      if (!read) return tell(err, "The lists couldn’t be loaded, so these names couldn’t be checked. Nothing was sent. Try again in a moment.");
      tell(err, "");
    }
    BULK.rows = lines.map(x => ({ at: x.at, name: x.name, email: x.email }));
    BULK.cohort = $("ei-cohort").value;
    $("ei-check").innerHTML = '<p class="lg-sum" id="ei-sum" role="status"></p><div class="tbl-wrap" data-lock><table class="rt lg-chk"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">What happens</th></tr></thead><tbody id="ei-rows">' +
      BULK.rows.map(() => '<tr><th scope="row"></th><td></td><td></td></tr>').join("") + '</tbody></table></div><p class="tr-err" id="ei-said" role="status"></p><div class="lg-go">' + quiet('data-b="back"', "Back to the list") + solid('data-b="send"', "") + "</div>";
    showBulk("check");
    paintRows();
    BULK.d.querySelector("h2").focus();
  }
  function backToList() {
    const lines = $("ei-list").value.split(/\r?\n/);
    BULK.rows.filter(r => r.edited).forEach(r => { lines[r.at] = [tidy(r.name), r.email.trim()].filter(Boolean).join(", "); });
    $("ei-list").value = lines.join("\n");
    showBulk("list");
    $("ei-list").focus();
  }
  async function sendRows(entries) {
    if (BULK.busy || !entries.length) return;
    const said = BULK.view === "check" ? $("ei-said") : $("ei-told"), js = BULK.view === "check" ? judge(BULK.rows, BULK.cohort) : null;
    BULK.lock(true);
    tell(said, "Sending " + emails(entries.length) + "…", true);
    entries = entries.map(x => ({ name: x.name, email: x.email, to: x.to, mem: remember("invite", x.name, x.email) }));
    const r = await E().invite(entries.map(x => ({ name: x.name, email: x.email })), BULK.cohort);
    if (refused(r)) {
      entries.forEach(x => putBack(x.mem));
      BULK.lock(false);
      return tell(said, refusal("Nothing was sent", r));
    }
    if (js) BULK.left = BULK.rows.map((x, i) => ({ name: tidy(x.name), email: x.email.trim(), is: js[i].is, field: js[i].field })).filter(x => ["fix", "risk", "left"].includes(x.is));
    const all = r.ok && Array.isArray(r.data.results) && r.data.results.length === entries.length ? r.data.results : null;
    BULK.out = entries;
    if (!all) { const read = await look("invite"); BULK.lock(false); return showUnsure(read); }
    entries.forEach((x, i) => { x.ok = !!(all[i] && all[i].ok); x.error = (all[i] && all[i].error) || ""; if (x.ok) forget(x.mem); else putBack(x.mem); });
    look("invite");
    BULK.lock(false);
    showSent();
  }
  // Nothing more to do from here for these, so "Fix the ones left" leaves them out.
  const SETTLED = ["duplicate", "already_linked", "login_has_email", "name_shared"];
  function showSent() {
    const ok = BULK.out.filter(x => x.ok), not = BULK.out.filter(x => !x.ok), to = cohortWord(BULK.cohort);
    const joined = ok.length && ok.every(x => x.to === "new") ? (ok.length === 1 ? " " + esc(ok[0].name) + " is in " : " They’re in ") + esc(to) + "." : "";
    const lines = not.map(x => x.name + " wasn’t sent: " + (E().RESULT_TEXT[x.error] || x.error || "the service gave no reason") + ".")
      .concat(BULK.left.map(x => (x.name || x.email) + " was left out. " + (x.is === "risk" ? "An earlier send couldn’t be confirmed." : x.is === "left" ? "They have no login, and no cohort was picked." : x.field === "name" ? "The name needs a fix." : "The address needs a fix.")));
    BULK.left = not.filter(x => !SETTLED.includes(x.error)).concat(BULK.left);
    const n = BULK.left.length;
    drawDone(ok.length ? "ok" : "bad", "<span><b>" + (ok.length ? emails(ok.length) + " sent." + joined : "No emails were sent.") + "</b></span>",
      lines, ok.length ? "Each link works once, for 48 hours. After that they sign in with just their email." : "",
      (n ? quiet('data-b="fix"', n === 1 ? "Fix the one left" : "Fix the " + n + " left") : "") + solid('data-b="done"', "Done"));
  }
  function showUnsure(read) {
    const say = x => { const p = proof(x.mem); if (p.is === "sent") x.mem.shown = true; return p.is === "sent" ? "went out" + (p.invite ? ", sent " + (sentAgo(p.invite) || "just now") : "") : p.is === "added" ? "has a login now, but no email shows yet" : "isn’t in the lists yet"; };
    BULK.out.forEach(x => { x.mem.checked = read; });
    const lines = read ? BULK.out.map(x => x.name + " " + say(x) + ".") : [], n = read ? BULK.out.filter(x => proof(x.mem).is !== "sent").length : 0;
    if (read && !n) return drawDone("ok", "<span><b>" + (BULK.out.length === 1 ? "The email" : "All " + emails(BULK.out.length)) + " went out.</b> The answer was lost, but the lists show " + (BULK.out.length === 1 ? "it." : "them.") + "</span>", lines, "", solid('data-b="done"', "Done"));
    drawDone("bad", "<span><b>This couldn’t be confirmed.</b> " + (BULK.out.length === 1 ? "The email may have gone out." : "Some or all of the " + emails(BULK.out.length) + " may have gone out.") + (read ? "" : " The lists couldn’t be loaded either, so check them before you send anything again.") + "</span>",
      lines, read ? LAG + " Send again only if you’re sure: anyone whose email did go out gets a second one." : "",
      (n ? quiet('data-b="resend"', n === 1 ? "Send 1 again anyway" : "Send " + n + " again anyway") : "") + solid('data-b="look"', "Check the lists"));
  }
  async function lookAgain() {
    if (BULK.busy) return;
    BULK.lock(true);
    tell($("ei-told"), "Checking the lists…", true);
    const read = await look("invite");
    BULK.lock(false);
    showUnsure(read);
  }
  function drawDone(is, lead, lines, note, acts) {
    $("ei-done").innerHTML = '<div id="ei-did"><p class="lg-did" data-is="' + is + '">' + ic(is) + lead + "</p>" + (lines.length ? '<ul class="lg-lines">' + lines.map(x => "<li>" + esc(x) + "</li>").join("") + "</ul>" : "") +
      (note ? '<p class="dk-cf-h">' + esc(note) + "</p>" : "") + '</div><p class="tr-err" id="ei-told" role="status"></p><div class="lg-go">' + acts + "</div>";
    showBulk("done");
    $("ei-list").value = "";
    const main = $("ei-done").querySelector(".go");
    main.setAttribute("aria-describedby", "ei-did");
    main.focus();
  }

  /* ---- Add an email to a login ---- */
  const MAILS = new Map(); // login id -> { email, checked } for an email that was sent and never confirmed
  const MAIL = {
    l: null,
    question() { const was = MAILS.get(MAIL.l.id); return tidy($("em-email").value) && !(was && was.email === $("em-email").value.trim()) ? { words: "<b>Close without adding it?</b> The email you typed will be lost.", keep: "Keep editing", drop: "Close" } : null; },
    press(b) { if (b.id === "em-again") addEmail(true); }
  };
  function paintEmail() {
    const was = MAILS.get(MAIL.l.id);
    $("em-go").textContent = was ? "Check the list" : "Add email";
    $("em-again").hidden = !(was && was.checked);
  }
  function openEmail(b) {
    const l = K.logins().find(x => x.id === b.getAttribute("data-email-add")), was = l && MAILS.get(l.id);
    if (!l || MAIL.busy) return;
    MAIL.l = l; MAIL.d._opener = b;
    $("em-who").textContent = "Email for " + l.name + ". Use this when an invite can’t be used (for example two learners share a name). They can sign in with it straight away.";
    $("em-email").value = was ? was.email : "";
    tell($("em-err"), was ? "The last try couldn’t be confirmed, so it may have been saved." : "");
    K.said("");
    paintEmail();
    K.open(MAIL.d);
    $("em-email").focus();
  }
  async function addEmail(again) {
    if (MAIL.busy) return;
    const l = MAIL.l, err = $("em-err"), email = $("em-email").value.trim(), was = MAILS.get(l.id);
    if (MAIL.asked) MAIL.ask(null);
    tell(err, "");
    if (!email) return fault($("em-email"), err, "Type their email.");
    if (!E().looksLikeEmail(email)) return fault($("em-email"), err, E().EMAIL_TEXT.bad_email);
    MAIL.lock(true); $("em-go").focus();
    let words = "";
    if (!was || again) {
      tell(err, "Adding…", true);
      const r = await E().setEmail(l.id, email);
      if (r.ok) { MAILS.delete(l.id); return emailAdded(l, email); }
      if (refused(r)) { words = E().EMAIL_TEXT[r.data && r.data.error] || refusal("Could not add the email", r); K.reload(); }
      else MAILS.set(l.id, { email, checked: false });
    } else tell(err, "Checking the list…", true);
    if (!words) {
      const read = await K.reload(), now = K.logins().find(x => x.id === l.id), mem = MAILS.get(l.id);
      if (read && now && now.email) { MAILS.delete(l.id); return emailAdded(l, now.email, true); }
      mem.checked = read;
      words = "This couldn’t be confirmed, so it may have been saved. " + (read ? "The list still shows no email for " + l.name + ". " + LAG + " Press “Add it again anyway” only if you’re sure." : "The list couldn’t be loaded either. Press “Check the list” before you add it again.");
    }
    MAIL.lock(false); paintEmail();
    tell(err, words);
  }
  function emailAdded(l, email, lost) {
    MAIL.lock(false);
    $("em-email").value = "";
    K.close(MAIL.d);
    K.said(lost ? "The answer was lost, but the list shows an email for " + l.name + ": " + email + "." : l.name + " can sign in with " + email + " now.");
    if (!lost) K.reload();
  }

  /* ---- Revoked ---- */
  const REVOKED = { busy: "", risk: new Map() }; // login id -> whether the list was read since a restore that wasn't confirmed
  function drawRevoked() {
    const list = K.revoked(), ul = $("rv-list"), msg = $("rv-msg"), fresh = K.fresh();
    const at = document.activeElement, had = ul.contains(at) && at.getAttribute("data-restore");
    msg.hidden = !!list.length;
    msg.textContent = fresh ? "Nothing revoked." : K.failed() ? "The revoked logins couldn’t be loaded." : "Loading…";
    $("rv-retry").hidden = !K.failed();
    ul.innerHTML = list.map(l => "<li><span><b>" + esc(l.name) + '</b> <span class="muted">' + esc(K.roleWord(l)) + (l.revokedAt ? ", " + esc(String(l.revokedAt).slice(0, 10)) : "") + "</span></span>" +
      '<button type="button" class="btn btn-quiet" data-restore="' + esc(l.id) + '"' + (REVOKED.busy ? ' aria-disabled="true"' : "") + ">" + (REVOKED.busy === l.id ? "Restoring…" : REVOKED.risk.get(l.id) ? "Restore again anyway" : "Restore") + '<span class="vh"> ' + esc(l.name) + "</span></button></li>").join("");
    if (had) ([...ul.querySelectorAll("[data-restore]")].find(b => b.getAttribute("data-restore") === had) || $("lg-revoked").querySelector("h2")).focus();
  }
  async function restore(id) {
    const l = K.revoked().find(x => x.id === id), said = $("rv-said");
    if (REVOKED.busy || !l) return;
    const back = () => K.logins().some(x => x.id === id);
    REVOKED.busy = id; said.textContent = ""; drawRevoked();
    let words, read;
    if (REVOKED.risk.get(id) === false) read = await K.reload(); // not known yet, so look before sending again
    else {
      const r = await K.post("/auth/restore", { id });
      if (r.ok) { REVOKED.risk.delete(id); words = l.name + " is restored."; K.reload(); }
      else if (refused(r)) words = r.status === 403 ? "Your trainer session has expired. Sign in again to restore logins. Nothing changed." : "Could not restore " + l.name + " (" + reason(r) + "). Nothing changed.";
      else read = await K.reload();
    }
    if (!words) {
      if (read && back()) { REVOKED.risk.delete(id); words = "The answer was lost, but the list shows " + l.name + " is restored."; }
      else {
        REVOKED.risk.set(id, read);
        words = "Restoring " + l.name + " couldn’t be confirmed, so it may have gone through. " + (read ? "The list still shows them as revoked. " + LAG : "The list couldn’t be loaded either. Press Restore to check it before anything is sent again.");
      }
    }
    REVOKED.busy = "";
    drawRevoked();
    said.textContent = words;
  }

  /* ---- Invites waiting ---- */
  const INVITES = { load: "loading", list: [], ask: null, busy: "", said: "", seq: 0, last: null, risk: new Map() };
  function loadInvites() {
    const seq = ++INVITES.seq;
    INVITES.last = E().invites().then(r => {
      if (seq !== INVITES.seq) return INVITES.last;
      const ok = r.ok && Array.isArray(r.data.invites);
      INVITES.load = ok ? "ready" : "error";
      INVITES.why = r.status === 403 ? "Your trainer session has expired. Sign in again to see them." : "";
      if (ok) INVITES.list = r.data.invites;
      if (INVITES.ask && !INVITES.list.some(v => v.ref === INVITES.ask.v.ref)) INVITES.ask = null;
      drawInvites();
      paintAdd();
      return ok;
    });
    return INVITES.last;
  }
  function askWords(a) {
    const v = a.v, who = v.name + (v.email ? " (" + v.email + ")" : "");
    return (a.risk ? "The last try couldn’t be confirmed, so " + (a.does === "resend" ? "this may be a second email. " : "it may be cancelled already. ") : "") +
      (a.does === "resend" ? "Send " + who + " a sign-in link? It works once, within 48 hours, and signs them in with no access code. The old link stops working." +
        (a.cohort ? " If they have no login yet, one is added in " + cohortWord(a.cohort) + "." : "") : "Cancel " + v.name + "’s invite? The link stops working.");
  }
  function drawInvites() {
    const box = $("iv-list"), at = document.activeElement, had = box.contains(at) && at.closest("li") && at.closest("[data-iv]");
    const spot = had && [had.closest("li").getAttribute("data-ref"), had.getAttribute("data-iv")];
    const off = INVITES.busy ? ' aria-disabled="true"' : "";
    const row = v => {
      const a = INVITES.ask && INVITES.ask.v.ref === v.ref ? INVITES.ask : null, ago = sentAgo(v), state = E().STATE_TEXT[v.state];
      const act = (does, words) => '<button type="button" class="linkish" data-iv="' + does + '"' + off + ">" + words + '<span class="vh"> ' + esc(v.name) + "’s invite</span></button>";
      return '<li data-ref="' + esc(v.ref) + '"><div class="lg-iv"><p>' + esc(v.name) + (ago ? ", sent " + esc(ago) : "") + (state ? '<b class="lg-bad">' + esc(state) + "</b>" : "") + (v.email ? "<small>" + esc(v.email) + "</small>" : "") + "</p>" +
        (a ? "" : "<div>" + act("resend", "Resend") + act("cancel", "Cancel") + "</div>") + "</div>" +
        (a ? '<div class="lg-ivq" role="group" aria-labelledby="iv-q"><p id="iv-q">' + esc(askWords(a)) + '</p><div class="dk-cf-acts">' +
          '<button type="button" class="btn btn-quiet" data-iv="yes"' + off + ">" + (INVITES.busy ? (a.does === "resend" ? "Sending…" : "Cancelling…") : a.does === "resend" ? (a.risk ? "Send it again anyway" : "Send a new link") : "Cancel the invite") + "</button>" +
          '<button type="button" class="btn btn-quiet" data-iv="no" aria-describedby="iv-q"' + off + ">" + (a.does === "resend" ? "Don’t send" : "Keep the invite") + "</button></div></div>" : "") + "</li>";
    };
    const list = INVITES.list;
    box.innerHTML = (INVITES.load === "error" ? '<div class="lg-no"><p><b>The invites couldn’t be loaded.</b> ' + esc(INVITES.why || "Check your connection and try again.") + '</p><button type="button" class="btn btn-quiet" data-iv="load">Try again</button></div>' : "") +
      (list.length ? "<ul>" + list.map(row).join("") + "</ul>" : INVITES.load === "loading" ? '<p class="muted"><span class="bone" data-n="l"></span><span class="vh">Loading…</span></p>' : INVITES.load === "ready" ? '<p class="muted">No invites waiting.</p>' : "");
    if ($("iv-said").textContent !== INVITES.said) $("iv-said").textContent = INVITES.said;
    if (had) toInvite(spot[0], spot[1]);
  }
  function toInvite(ref, does) {
    const li = [...$("iv-list").querySelectorAll("li")].find(x => x.getAttribute("data-ref") === ref);
    ((li && (li.querySelector('[data-iv="' + does + '"]') || li.querySelector("[data-iv]"))) || $("iv-h")).focus();
  }
  // The same invite after a read: its own entry, or the one that replaced it.
  function nowOf(v) { return INVITES.list.find(x => x.ref === v.ref) || INVITES.list.find(x => same(x.name, v.name) && x.email === v.email); }
  // What the list proves about a try that got no answer, or "" when it can't tell.
  function found(v, does, read) {
    const now = nowOf(v);
    if (!read) return "";
    if (!now) return does === "cancel" ? "The answer was lost, but " + v.name + "’s invite is gone from the list." : v.name + "’s invite isn’t waiting any more.";
    return does === "resend" && now.sentAt !== v.sentAt ? "The answer was lost, but the list shows a new link for " + v.name + ", sent " + (sentAgo(now) || "just now") + "." : "";
  }
  async function pressInvite(b) {
    const does = b.getAttribute("data-iv"), li = b.closest("li"), v = li && INVITES.list.find(x => x.ref === li.getAttribute("data-ref"));
    if (INVITES.busy) return;
    if (does === "load") { b.setAttribute("aria-disabled", "true"); b.textContent = "Trying…"; const ok = await loadInvites(); (ok ? $("iv-h") : $("iv-list").querySelector('[data-iv="load"]')).focus(); return; }
    if (does === "no") { const was = INVITES.ask.does; INVITES.ask = null; drawInvites(); toInvite(v.ref, was); return; }
    if (does === "yes") { sendInvite(); return; }
    INVITES.said = "";
    const old = INVITES.risk.get(v.ref);
    if (old) {
      INVITES.busy = v.ref; INVITES.said = "Checking the list…"; drawInvites();
      const read = await loadInvites(), words = found(old.v, old.does, read);
      INVITES.busy = "";
      if (words) INVITES.risk.delete(v.ref);
      INVITES.said = words || (read ? "" : "The invites couldn’t be loaded, so nothing was sent. Try again in a moment.");
      if (words || !read) { drawInvites(); toInvite(v.ref, does); return; }
    }
    INVITES.ask = { v: { ...(nowOf(v) || v) }, does, risk: !!old, cohort: does === "resend" ? K.cohort() : "" };
    drawInvites();
    toInvite(INVITES.ask.v.ref, "no");
  }
  async function sendInvite() {
    const { v, does, cohort } = INVITES.ask;
    INVITES.busy = v.ref; drawInvites();
    const r = does === "resend" ? await E().resend(v.ref, cohort) : await E().cancel(v.ref), read = await loadInvites();
    let words;
    if (r.ok) { INVITES.risk.delete(v.ref); words = does === "resend" ? "A new link went to " + v.name + (v.email ? " (" + v.email + ")" : "") + "." : v.name + "’s invite is cancelled."; }
    else if (refused(r)) words = r.status === 403 && !(r.data && E().RESULT_TEXT[r.data.error]) ? "Your trainer session has expired. Sign in again. Nothing changed." : (does === "resend" ? "Could not resend: " : "Could not cancel: ") + reason(r) + ". Nothing changed.";
    else {
      words = found(v, does, read);
      if (words) INVITES.risk.delete(v.ref);
      else {
        INVITES.risk.set(v.ref, { v, does });
        words = "This couldn’t be confirmed, so " + (does === "resend" ? "a new link may have gone out. " : "the invite may be cancelled. ") +
          (read ? "The list still shows the invite" + (sentAgo(v) ? " sent " + sentAgo(v) : "") + ". " + LAG : "The list couldn’t be loaded either.");
      }
    }
    INVITES.busy = ""; INVITES.ask = null; INVITES.said = words;
    drawInvites();
    toInvite(v.ref, does);
    if (does === "resend") K.reload(); // it may have added a login
  }

  /* k: api, esc, open, close, said, reload, fresh, failed, retry, logins, revoked, cohorts, cohort, roleWord (trainer.html). */
  function mount(k) {
    K = Object.assign({}, k, {
      async post(path, body) { try { return await k.api(path, { method: "POST", body: JSON.stringify(body) }); } catch (e) { return { ok: false, status: 0, data: null }; } }
    });
    bind("lg-add", ADD); bind("lg-invite", BULK); bind("lg-email", MAIL);
    const send = (id, run) => $(id).addEventListener("submit", e => { e.preventDefault(); run(); });
    send("f-form", () => add(typed().mailed ? "email" : "code"));
    send("ei-form", checkList);
    send("em-form", () => addEmail(false));
    ["input", "change"].forEach(on => $("f-form").addEventListener(on, () => { if (!ADD.busy) { ADD.warned = ""; tell($("f-err"), ""); paintAdd(); } }));
    ADD.d.addEventListener("copy", () => { if (ADD.view === "code") ADD.copied = true; });
    ADD.d.addEventListener("close", () => { if (ADD.view !== "form" && !ADD.busy) clearAdded(); });
    $("ei-form").addEventListener("input", () => { if (!BULK.busy) tell($("ei-err"), ""); });
    $("ei-check").addEventListener("input", e => {
      const k = e.target.getAttribute("data-k"), r = k && BULK.rows[Number(e.target.getAttribute("data-i"))];
      if (!r) return;
      r[k] = e.target.value; r.edited = true; r.again = false;
      tell($("ei-said"), "");
      paintRows();
    });
    MAIL.d.addEventListener("close", () => { // the row was drawn again, so its button is a new one
      if (MAIL.d._opener.isConnected) return;
      const id = MAIL.l.id, b = [...$("list-body").querySelectorAll("[data-email-add], [data-access]")].find(x => (x.getAttribute("data-email-add") || x.getAttribute("data-access")) === id);
      (b || $("lg-q")).focus();
    });
    $("em-form").addEventListener("input", () => { if (!MAIL.busy) tell($("em-err"), ""); });
    $("list-body").addEventListener("click", e => { const b = e.target.closest("[data-email-add]"); if (b) openEmail(b); });
    $("rv-list").addEventListener("click", e => { const b = e.target.closest("[data-restore]"); if (b && !(e.detail > 1)) restore(b.getAttribute("data-restore")); });
    $("rv-retry").addEventListener("click", () => K.reload());
    $("iv-list").addEventListener("click", e => { const b = e.target.closest("[data-iv]"); if (b && !(e.detail > 1) && b.getAttribute("aria-disabled") !== "true") pressInvite(b); });
    $("iv-list").addEventListener("keydown", e => {
      if (e.key === "Enter" && e.repeat) e.preventDefault();
      const no = e.key === "Escape" && !INVITES.busy && $("iv-list").querySelector('[data-iv="no"]');
      if (no) pressInvite(no);
    });
    paintAdd();
  }
  // Email sign-in is known to be on or off.
  function mailKnown(on) { paintAdd(); if (on) { drawInvites(); loadInvites(); } }
  // The logins list changed, or couldn't be read.
  function listed() { drawRevoked(); paintAdd(); }
  // A pop-up is about to open from its button; coming back from New cohort doesn't pass here.
  function opening(id) {
    K.said("");
    if (id === "lg-revoked") $("rv-said").textContent = "";
    if (id === "lg-add" && !ADD.busy) { if (ADD.asked) ADD.ask(null); clearAdded(); $("f-role").value = "learner"; $("f-cohort").value = K.cohort(); paintAdd(); }
    if (id === "lg-invite" && !BULK.busy) { if (BULK.asked) BULK.ask(null); showBulk("list"); $("ei-list").value = ""; $("ei-cohort").value = K.cohort(); tell($("ei-err"), ""); }
  }

  root.FDETrainerLogins = { mount, mailKnown, listed, opening };
})(typeof window !== "undefined" ? window : globalThis);
