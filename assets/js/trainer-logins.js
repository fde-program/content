/* The Logins tab's own parts on the trainer desk: Add a login, Bulk invite, Add an email, Revoked and Invites waiting.
   trainer.html draws the table and passes in its lists; trainer-email-signin.js has the email requests and their words.
   Each send is remembered here until the lists show it, so it is never repeated by accident. */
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
  // The lists hold a hint like a…@example.com, so this can only say that an address may be the same.
  function hints(hint, email) {
    const h = fold(hint), m = fold(email);
    return !!h && !!m && h[0] === m[0] && h.slice(h.lastIndexOf("@")) === m.slice(m.lastIndexOf("@"));
  }
  function inviteWords(v) { return "An invite" + (v.email ? " to " + v.email : "") + (sentAgo(v) ? ", sent " + sentAgo(v) + "," : "") + " is still waiting"; }
  // The end of a line about someone who already has an invite, when this email goes to another address.
  function mention(v, email) { return v ? " " + inviteWords(v) + "." + (email && v.email && !hints(v.email, email) ? " If that address is wrong, cancel it first." : "") : ""; }
  const isRevoked = name => K.revoked().some(l => same(l.name, name));
  const revokedWords = name => "A revoked login is called " + name + ". If it’s the same person, restore it with Show revoked instead.";
  const BLIND = "The invites waiting couldn’t be loaded, so an earlier invite can’t be ruled out.";

  /* ---- what this page has sent ---- */
  // done: the service said yes. shown: the lists have it. A record goes once the lists have caught up with it.
  let SENDS = [];
  // Notes what the lists showed just before a send, so anything new in them afterwards came from it.
  function remember(kind, name, email) {
    const held = SENDS.filter(m => same(m.name, name));
    const m = {
      kind, name, email, held, done: false, checked: false, shown: false,
      ids: new Set(K.logins().map(l => l.id)), mails: new Set(K.logins().filter(l => l.email).map(l => l.id)),
      refs: INVITES.load === "ready" ? new Map(INVITES.list.map(v => [v.ref, v.sentAt])) : null
    };
    SENDS = SENDS.filter(x => !held.includes(x)).concat(m);
    return m;
  }
  function forget(m) { SENDS = SENDS.filter(x => x !== m); }
  // A refused repeat says nothing about the try before it.
  function putBack(m) { forget(m); SENDS = SENDS.concat(m.held); }
  function proof(m) {
    const isNew = v => (m.refs ? !(m.refs.has(v.ref) && m.refs.get(v.ref) === v.sentAt) : m.done && hints(v.email, m.email));
    const invite = m.kind === "invite" && INVITES.list.find(v => same(v.name, m.name) && isNew(v));
    const login = K.logins().find(l => same(l.name, m.name) && (!m.ids.has(l.id) || (m.kind === "invite" && l.email && !m.mails.has(l.id))));
    return { invite, login, is: invite || (login && login.email && m.kind === "invite") ? "sent" : login ? "added" : "unknown" };
  }
  // An email that was shown stays until its invite is cancelled or used, because only the record has the full address.
  function catchUp() {
    SENDS = SENDS.filter(m => {
      const is = proof(m).is;
      if (m.kind === "code") return is !== "added";
      const was = m.shown;
      m.shown = is === "sent";
      return m.shown || !was;
    });
  }
  // What a send to this name and address could repeat. is: "" nothing, "unsure", "done" (the lists don't show it yet),
  // "waiting" (they do), or "elsewhere" (it went to another address). hold: no press here may send it.
  function earlier(name, typedEmail) {
    const email = E() && E().looksLikeEmail(typedEmail) ? typedEmail : "";
    const waitingFor = who => INVITES.list.find(v => same(v.name, who) && !E().STATE_TEXT[v.state]);
    const open = SENDS.filter(x => !x.shown || waitingFor(x.name));
    const m = open.find(x => same(x.name, name)) || (email && open.find(x => same(x.email, email)));
    const v = waitingFor(m && m.shown ? m.name : name);
    if (m) {
      if (m.kind === "invite" && email && same(m.name, name) && !same(m.email, email)) {
        const known = m.done || m.shown;
        return { is: "elsewhere", m, v, hold: known, words: "An email for " + m.name + (known ? " went to " : " may have gone to ") + m.email + ", not to this address. " +
          (m.shown ? "Cancel that invite under Invites waiting first" : known ? "The lists don’t show it yet. When they do, cancel that invite under Invites waiting first" : "If that invite shows under Invites waiting, cancel it there first") };
      }
      if (m.shown) return { is: "waiting", m, v, words: "An email already went to " + m.email + " for " + m.name + ", and the invite is still waiting" };
      if (m.done) return { is: "done", m, v, words: (m.kind === "invite" ? "An email already went to " + m.email + " for " + m.name : m.name + " was just added with a code") + ", and the lists don’t show it yet" };
      return { is: "unsure", m, v, words: "The last try couldn’t be confirmed, so " + (m.kind === "invite" ? "it may have been sent" : "they may have a login already") };
    }
    return v && email && hints(v.email, email) ? { is: "waiting", v, words: inviteWords(v) } : { is: "", v, words: "" };
  }
  async function look(kind) {
    const got = await Promise.all([K.reload(), kind === "invite" ? loadInvites() : true]);
    return got.every(Boolean);
  }

  /* ---- shared by the pop-ups ---- */
  const openPopup = () => [...document.querySelectorAll("dialog")].find(d => d.open);
  function whenNoneOpen(run) {
    const d = openPopup();
    if (!d) return run();
    let ran = false;
    d.addEventListener("close", () => { if (!ran) { ran = true; whenNoneOpen(run); } });
  }
  // p.question() is what closing would lose, or null. p.busy holds the pop-up while a send is out.
  // p.result() is what it says now, for the tab's status line when another pop-up is in the way (p.late).
  function bind(id, p) {
    const d = $(id);
    p.d = d; p.busy = false; p.asked = null; p.late = false;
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
      if (on || d.open) return;
      if (!openPopup()) return K.open(d); // a browser can close a pop-up during a send, and its result must still be seen
      p.late = true;
      Promise.resolve().then(() => { const words = p.result(); if (words) K.said(words); }); // once the result is drawn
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
    view: "form", code: "", copied: false, warned: "", blind: false, added: [],
    question() {
      if (ADD.view === "code") return ADD.copied ? null : { words: "<b>Close without the code?</b> It hasn’t been copied, and it can’t be shown again.", keep: "Keep it open", drop: "Close without the code" };
      const typed = ADD.view === "form" && ["f-name", "f-last", "f-email"].some(id => tidy($(id).value));
      return typed ? { words: "<b>Close without adding them?</b> What you typed here will be lost.", keep: "Keep editing", drop: "Close" } : null;
    },
    result() {
      if (ADD.view === "form") return $("f-err").textContent && typed().name + ": " + $("f-err").textContent;
      if (ADD.view === "sent") return [$("f-did").textContent, unseen()].filter(Boolean).join(" ");
      whenNoneOpen(() => {
        if (ADD.view !== "code" || ADD.d.open) return;
        ADD.late = false;
        K.said("");
        K.open(ADD.d);
        $("f-done").querySelector('[data-a="copy"]').focus();
      });
      return "A code for " + ADD.added[ADD.added.length - 1].name + " is ready. It shows when you close the pop-up that’s open.";
    },
    press(b) {
      const does = b.getAttribute("data-a");
      if (b.id === "f-code") add("code");
      else if (b.id === "f-again") add(typed().email ? "email" : "code", true);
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
    if (m.kind === "bare") return name + " already has " + loginWord(m.l) + ", with no email. The link goes to that login, and nobody is moved.";
    if (m.kind === "has") return name + " already has " + loginWord(m.l) + ", with the email " + m.l.email + ". Nothing is sent. To change the email, press Access on their row and remove it there, then press Add email.";
    if (m.kind === "other") return name + " already has " + loginWord(m.l) + ", and a link only goes to a learner’s login. Nothing is sent. Change the name, or give a code instead.";
    if (m.kind === "shared") return m.all.length + " logins are called " + name + ", so a link can’t tell them apart. Nothing is sent. Press Add email on the right row instead.";
    return "";
  }
  const takesLink = m => m.kind === "new" || m.kind === "bare";
  function waitingWords(e) {
    return e.m ? "The lists show that " + e.m.name + "’s email went out. To send another, press Resend under Invites waiting." :
      inviteWords(e.v) + ". Nothing is sent. To send another, press Resend under Invites waiting. If that address is wrong, cancel it there first.";
  }
  // The lists are read before anything else happens to a send that they don't show, or that went to another address.
  const lookFirst = e => ["unsure", "done", "elsewhere"].includes(e.is);
  const againWord = t => (t.email ? "Send it again anyway" : "Add it again anyway");
  const againRisk = (t, e) => " Press “" + againWord(t) + "” only if you’re sure: " + (t.email && e.m.kind === "invite" ? "they could get two emails." : "it could make two people.");
  function noteWords(t, m, e) {
    if (e.is === "unsure") return (e.m.kind === "invite" ? "An email to " : "Adding ") + e.m.name + " couldn’t be confirmed. The lists are checked before anything is sent again.";
    if (e.is === "done") return e.words + "." + againRisk(t, e);
    if (e.is === "elsewhere") return e.words + ".";
    if (t.mailed && m.l && !takesLink(m)) return linkWords(t.name, m);
    if (t.mailed && e.is === "waiting") return waitingWords(e);
    const who = t.mailed && m.l ? linkWords(t.name, m) : m.l ? secondPerson(t.name, m) : isRevoked(t.name) ? revokedWords(t.name) : "";
    return (who + mention(e.v, t.email) + (t.mailed && t.name && INVITES.load === "error" ? " " + BLIND : "")).trim();
  }
  function paintAdd() {
    if (ADD.busy) return;
    const t = typed(), m = match(t.name), e = earlier(t.name, t.email), first = lookFirst(e), said = $("f-err").textContent;
    $("f-email-f").hidden = !t.mailed;
    $("f-role-h").textContent = ROLE_HELP[t.role] || "";
    const words = noteWords(t, m, e), note = said.startsWith(words) ? "" : words; // one message, not two
    if ($("f-note").textContent !== note) $("f-note").textContent = note;
    const second = ADD.warned && ADD.warned === warning(t.name, m);
    const go = first ? "Check the lists" : !t.mailed ? (second ? "Make a second login" : "Create code") : ADD.blind ? "Send without checking" : m.kind === "bare" ? "Send the email" : "Add and send email";
    $("f-go").innerHTML = (t.mailed && !first ? ic("mail") : "") + go;
    $("f-code").hidden = !t.mailed || first;
    $("f-code").textContent = second ? "Make a second login" : "Give me a code instead";
    $("f-again").hidden = !first || e.hold || !(e.m.done || e.m.checked);
    $("f-again").textContent = againWord(t);
  }
  function warning(name, m) { return fold(name) + " " + m.all.map(l => l.id).join(" "); }

  async function add(how, again) {
    if (ADD.busy) return;
    const t = typed(), err = $("f-err"), stop = (words, plain) => { ADD.lock(false); tell(err, words, plain); paintAdd(); };
    const stopAt = (id, words) => { ADD.lock(false); fault($(id), err, words); paintAdd(); };
    if (ADD.asked) ADD.ask(null);
    tell(err, "");
    if (!tidy($("f-name").value)) return fault($("f-name"), err, "Enter a first name.");
    const old = earlier(t.name, t.email);
    if (lookFirst(old) && !again) {
      ADD.lock(true);
      $("f-go").focus(); // the field that had focus is inert now
      tell(err, "Checking the lists…", true);
      const read = await look(old.m.kind);
      if (old.is === "unsure") return settleAdd(old.m, read);
      old.m.checked = read;
      const now = earlier(t.name, t.email), unread = read ? "" : " The lists couldn’t be loaded.";
      if (now.is === "elsewhere") return stopAt("f-email", now.words + "." + unread + (now.hold || !read ? "" : againRisk(t, now)));
      if (now.is === "done") return stop(read ? "The lists don’t show it yet. That can take a minute." : unread.trim() + " Try again in a moment.", read);
      return now.is === "waiting" && t.mailed ? stopAt("f-name", waitingWords(now)) : stop("The lists have caught up, so you can go on.", true);
    }
    if (how === "email" && !t.email) return fault($("f-email"), err, "Type their email, or press “Give me a code instead”.");
    if (how === "email" && !E().looksLikeEmail(t.email)) return fault($("f-email"), err, "That isn’t an email address.");
    ADD.lock(true);
    $("f-go").focus();
    tell(err, how === "email" ? "Sending…" : "Adding…", true);
    if (!K.fresh() && !await K.reload()) return stop("The logins couldn’t be loaded, so this name couldn’t be checked. Nothing was sent. Try again in a moment.");
    if (how === "email" && !ADD.blind && INVITES.load !== "ready" && !await loadInvites() && !again) {
      ADD.blind = true;
      return stop(BLIND + " Nothing was sent. Press “Send without checking” if you’re sure.");
    }
    const m = match(t.name), now = earlier(t.name, t.email);
    if (how === "email" && !takesLink(m)) return stopAt("f-name", linkWords(t.name, m));
    if (how === "email" && now.is === "waiting") return stopAt("f-name", waitingWords(now));
    if (how === "email" && now.hold) return stopAt("f-email", now.words + ".");
    if (how === "email" && m.kind === "new" && !t.cohort) return stopAt("f-cohort", "Pick a cohort. Nobody has this name yet, so they need one to get a login.");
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
      if (x.ok) mem.done = true; else putBack(mem);
      look("invite");
      if (!x.ok) return stop("Not sent: " + (E().RESULT_TEXT[x.error] || x.error || "the service gave no reason") + ".");
      if (m.kind === "new") ADD.added.push({ name: t.name, email: t.email, role: t.role, cohort: t.cohort });
      return showAdded(m.kind === "bare" ? "The link went to " + t.name + "’s login" + inCohort(m.l.cohort) + "." : t.name + " is in " + cohortWord(t.cohort) + ".", "The login email went to " + t.email + ".", WAITS);
    }
    if (!r.ok || !r.data.code) return settleAdd(mem, await look("code"));
    mem.done = true;
    K.reload();
    ADD.code = String(r.data.code); ADD.copied = false;
    const at = cohortWord(t.cohort), who = r.data.name || t.name;
    ADD.added.push({ name: who, role: t.role, cohort: t.cohort });
    showAdded(at && t.role !== "trainer" ? who + " is in " + at + "." : who + " has " + (t.role === "trainer" ? "a trainer login." : "a login with no cohort."), "Give them this code now. It can’t be shown again.", "No email was sent.", "code");
  }
  const inCohort = slug => (cohortWord(slug) ? " in " + cohortWord(slug) : "");
  const WAITS = "It sits under Invites waiting on this page until they open it. You can send it again from there.";
  // Says what the lists show after a send that wasn't confirmed.
  function settleAdd(m, read) {
    const p = proof(m), at = p.login ? inCohort(p.login.cohort) : "";
    if (read && (p.is === "sent" || m.kind === "code") && p.login && !m.ids.has(p.login.id)) ADD.added.push(p.login);
    if (read && p.is === "sent") return showAdded(m.name + "’s email went out.", "The answer was lost, but the lists show it" + (p.invite ? ", sent " + (sentAgo(p.invite) || "just now") : "") + ". It went to " + m.email + ".", p.invite ? WAITS : "");
    if (read && m.kind === "code" && p.is === "added") {
      forget(m);
      return showAdded(m.name + " has a login" + at + ".", "The answer was lost, and the code with it. To get a new one, press Access on their row, then Issue new code.", "");
    }
    m.checked = read;
    ADD.lock(false);
    tell($("f-err"), "This couldn’t be confirmed, so " + (m.kind === "invite" ? "the email may have gone out. " : "the login may have been added. ") +
      (!read ? "The lists couldn’t be loaded either. Press “Check the lists” before anything is sent again." :
        (p.is === "added" ? "The list shows a new login for " + m.name + at + ", but no email yet. " : m.name + " isn’t in the lists yet. ") + LAG + " Press “" + againWord(typed()) + "” only if you’re sure it’s missing: " + (m.kind === "invite" ? "they could get two emails." : "it could make two people.")));
    paintAdd();
  }
  // Who was added from this pop-up and doesn't show in the table, and why.
  function unseen() {
    const words = ADD.added.map(l => [l, K.leftOut(l)]).filter(x => x[1]).map(x => x[0].name + " was added, but isn’t in the table because " + x[1] + ".").join(" ");
    ADD.added = [];
    return words;
  }
  function showAdded(lead, rest, note, kind) {
    ADD.lock(false);
    ADD.view = kind || "sent"; ADD.warned = ""; ADD.blind = false;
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
    ADD.code = ""; ADD.copied = false; ADD.view = "form"; ADD.warned = ""; ADD.blind = false;
    $("f-done").innerHTML = ""; $("f-done").hidden = true; $("f-form").hidden = false;
    ["f-name", "f-last", "f-email"].forEach(id => { $(id).value = ""; });
    tell($("f-err"), "");
    paintAdd();
  }
  function anotherLogin() { clearAdded(); $("f-name").focus(); }

  /* ---- Bulk invite: the list, the check, what happened ---- */
  const BULK = {
    // js: what each row does, as last painted. send: exactly what the button on screen sends.
    view: "list", rows: [], js: [], send: [], cohort: "", out: [], left: [],
    question() {
      const n = BULK.left.length;
      if (BULK.view === "done") return n ? { words: "<b>Close with " + n + (n === 1 ? " line" : " lines") + " left?</b> " + (n === 1 ? "It wasn’t" : "They weren’t") + " sent, and closing loses " + (n === 1 ? "it." : "them."), keep: "Keep it open", drop: "Close" } : null;
      return tidy($("ei-list").value) ? { words: "<b>Close without sending?</b> The list you typed here will be lost.", keep: "Keep editing", drop: "Close" } : null;
    },
    result() { return BULK.view === "done" ? $("ei-did").textContent : BULK.view === "check" ? $("ei-said").textContent : $("ei-err").textContent; },
    press(b) {
      const does = b.getAttribute("data-b");
      if (does === "back") backToList();
      else if (does === "send" || does === "resend") sendRows(BULK.send);
      else if (does === "again") { const i = Number(b.getAttribute("data-i")); BULK.rows[i].again = BULK.js[i].words; tell($("ei-said"), ""); paintRows(); BULK.d.querySelector('[data-b="send"]').focus(); }
      else if (does === "look") lookAgain();
      else if (does === "fix") { const lines = BULK.left.map(x => [x.name, x.email].filter(Boolean).join(", ")); showBulk("list"); $("ei-list").value = lines.join("\n"); $("ei-list").focus(); }
      else if (does === "done") { if (BULK.may()) K.close(BULK.d); }
    }
  };
  function showBulk(view) {
    BULK.view = view;
    [["ei-form", "list"], ["ei-check", "check"], ["ei-done", "done"]].forEach(([id, v]) => { $(id).hidden = v !== view; });
    BULK.d.querySelector("h2").textContent = "Bulk invite";
  }
  // What each line does. Only a line with a "to" is sent: "new" adds a login, "old" uses the one they have.
  // A press on a held line counts only for the words it was under, so a new reason asks again.
  function judge(rows) {
    const byMail = new Map(), byName = new Set();
    return rows.map(r => {
      const name = tidy(r.name), email = r.email.trim();
      const fix = (field, words) => ({ is: "fix", field, words }), skip = words => ({ is: "skip", words: words + ". Skipped" });
      if (!name) return fix("name", "No name. Add it here");
      if (name.includes("@")) return fix("name", "That’s an address, not a name. Fix it here");
      if (!email) return fix("email", "No email. Add it here");
      if (!E().looksLikeEmail(email)) return fix("email", "Not an email address. Fix it here");
      const m = match(name), e = earlier(name, email);
      if (m.kind === "has") return skip("Already has " + loginWord(m.l));
      if (m.kind === "other") return skip("Already has " + loginWord(m.l) + ". A link only goes to a learner");
      if (m.kind === "shared") return skip(m.all.length + " logins share this name. Use Add email on the right row");
      const twin = byMail.get(fold(email));
      if (twin) return { is: "skip", words: same(twin, name) ? "Listed twice, sent once" : "Same address as " + twin + ". Sent once" };
      if (byName.has(fold(name))) return fix("name", "Another line has this name. Change it, or it’s left out");
      const why = [e.words, m.kind === "new" && isRevoked(name) ? revokedWords(name) : ""].filter(Boolean).join(". ");
      if (why && (e.hold || r.again !== why)) return { is: "risk", words: why, press: e.hold ? "" : e.is ? "Send it again anyway" : "Send it anyway" };
      byMail.set(fold(email), name); byName.add(fold(name));
      const old = m.kind === "bare";
      return { is: "send", to: old ? "old" : "new", words: (old ? "Goes to the login they already have" + inCohort(m.l.cohort) + "." : "Gets an email") +
        (e.is ? (old ? " They may get two emails." : " again, and may get two") : e.v ? (old ? "" : ".") + mention(e.v, email) : "") };
    });
  }
  function sumWords(js) {
    const count = k => js.filter(j => j.is === k).length, n = count("send"), old = js.filter(j => j.to === "old").length, to = cohortWord(BULK.cohort), fix = count("fix"), risk = count("risk");
    const one = (k, a, b) => k + " " + (k === 1 ? a : b);
    return "<b>" + (n ? people(n) + (n === 1 ? " gets" : " get") + " an email" + (old ? "" : (n === 1 ? " and joins " : " and join ") + esc(to)) + "." : "Nobody gets an email yet.") + "</b>" +
      (!old ? "" : old === n ? (n === 1 ? " It goes to the login they already have." : " Each goes to the login they already have.") : " " + one(n - old, "joins ", "join ") + esc(to) + ", and " + one(old, "goes", "go") + " to the login they already have.") +
      (fix ? " " + (fix === 1 ? "1 needs a fix. Fix it below, or it’s left out." : fix + " need a fix. Fix them below, or they’re left out.") : "") +
      (risk ? " " + one(risk, "is left out for now. Its line says why.", "are left out for now. Their lines say why.") : "") +
      (INVITES.load === "error" ? " " + BLIND : "") +
      (n ? " Check each address, because whoever opens a link is signed in as that person." : "");
  }
  const MARK = { send: "mail", fix: "fix", skip: "ok", risk: "bad" };
  function paintRows() {
    const js = judge(BULK.rows), body = $("ei-rows"), at = document.activeElement;
    BULK.js = js;
    BULK.send = BULK.rows.flatMap((r, i) => (js[i].to ? [{ name: tidy(r.name), email: r.email.trim(), to: js[i].to }] : []));
    BULK.rows.forEach((r, i) => {
      const j = js[i], tr = body.children[i];
      ["name", "email"].forEach((k, at) => {
        const cell = tr.children[at], needs = j.field === k || (k === "name" ? !tidy(r.name) : !E().looksLikeEmail(r.email.trim()));
        let input = cell.querySelector("input");
        if (needs && !input) { cell.innerHTML = '<input type="text" data-k="' + k + '" data-i="' + i + '" value="' + esc(r[k]) + '" aria-label="' + (k === "name" ? "Name" : "Email") + ", line " + (i + 1) + '" aria-describedby="ei-w' + i + '" autocomplete="off" spellcheck="false">'; input = cell.querySelector("input"); }
        else if (!input && !cell.textContent) cell.textContent = r[k];
        if (input) input.toggleAttribute("data-bad", needs);
      });
      const words = ic(MARK[j.is]) + '<span id="ei-w' + i + '">' + esc(j.words) + "</span>" + (j.press ? '<button type="button" class="linkish" data-b="again" data-i="' + i + '">' + j.press + "</button>" : "");
      const cell = tr.children[2];
      if (cell._was !== words) {
        const had = cell.contains(at);
        cell.innerHTML = '<div class="lg-w">' + words + "</div>"; cell._was = words;
        if (had) (cell.querySelector("button") || BULK.d.querySelector("h2")).focus();
      }
      tr.setAttribute("data-is", j.is);
    });
    const sum = sumWords(js), n = BULK.send.length, send = BULK.d.querySelector('[data-b="send"]');
    if ($("ei-sum")._was !== sum) { $("ei-sum").innerHTML = sum; $("ei-sum")._was = sum; }
    if (!n && at === send) BULK.d.querySelector("h2").focus();
    send.hidden = !n;
    send.innerHTML = ic("mail") + "Send " + emails(n);
  }
  // Draws an open check again after the lists changed. Returns what is different about the send, or "".
  function repaintBulk() {
    if (BULK.busy || BULK.view !== "check") return "";
    const key = () => BULK.send.map(x => x.name + "\n" + x.email + "\n" + x.to).join("\n"), was = key(), before = BULK.send.length;
    paintRows();
    const n = BULK.send.length;
    return key() === was ? "" : "The lists changed while this was open. " + (n === before ? "Check the rows again." : (n ? emails(n) + " will be sent now, not " : "Nothing will be sent now, not ") + (n ? before : emails(before)) + ".");
  }
  async function checkList() {
    if (BULK.busy) return;
    const area = $("ei-list"), err = $("ei-err"), lines = E().parseInviteLines(area.value);
    if (BULK.asked) BULK.ask(null);
    tell(err, "");
    if (!lines.length) return fault(area, err, "Paste at least one line: Name, email.");
    if (lines.length > 40) return fault(area, err, "That’s " + lines.length + " lines. Up to 40 at a time, so split the list.");
    if (!$("ei-cohort").value) return fault($("ei-cohort"), err, "Pick a cohort. Anyone on the list who has no login yet joins it.");
    const open = lines.some(x => lookFirst(earlier(x.name, x.email))), blind = INVITES.load !== "ready";
    if (open || blind || !K.fresh()) {
      BULK.lock(true); $("ei-go").focus();
      tell(err, "Checking the lists…", true);
      const [logins, invites] = await Promise.all([open || !K.fresh() ? K.reload() : true, open || blind ? loadInvites() : true]);
      BULK.lock(false);
      if (!logins || (open && !invites)) return tell(err, "The lists couldn’t be loaded, so these names couldn’t be checked. Nothing was sent. Try again in a moment.");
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
    const said = BULK.view === "check" ? $("ei-said") : $("ei-told"), js = BULK.view === "check" ? BULK.js : null;
    BULK.lock(true);
    tell(said, "Sending " + emails(entries.length) + "…", true);
    entries = entries.map(x => ({ name: x.name, email: x.email, to: x.to, mem: remember("invite", x.name, x.email) }));
    const r = await E().invite(entries.map(x => ({ name: x.name, email: x.email })), BULK.cohort);
    if (refused(r)) {
      entries.forEach(x => putBack(x.mem));
      BULK.lock(false);
      return tell(said, [refusal("Nothing was sent", r), repaintBulk()].filter(Boolean).join(" "));
    }
    if (js) BULK.left = BULK.rows.map((x, i) => ({ name: tidy(x.name), email: x.email.trim(), is: js[i].is, field: js[i].field, words: js[i].words })).filter(x => ["fix", "risk"].includes(x.is));
    const all = r.ok && Array.isArray(r.data.results) && r.data.results.length === entries.length ? r.data.results : null;
    BULK.out = entries;
    if (!all) { const read = await look("invite"); BULK.lock(false); return showUnsure(read); }
    entries.forEach((x, i) => { x.ok = !!(all[i] && all[i].ok); x.error = (all[i] && all[i].error) || ""; if (x.ok) x.mem.done = true; else putBack(x.mem); });
    look("invite");
    BULK.lock(false);
    showSent();
  }
  // Nothing more to do from here for these, so "Fix the ones left" leaves them out.
  const SETTLED = ["duplicate", "already_linked", "login_has_email", "name_shared"];
  const leftLines = () => BULK.left.map(x => (x.name || x.email) + " was left out. " + (x.is === "risk" ? x.words.replace(/\.$/, "") + "." : x.field === "name" ? "The name needs a fix." : "The address needs a fix."));
  const fixButton = () => { const n = BULK.left.length; return n ? quiet('data-b="fix"', n === 1 ? "Fix the one left" : "Fix the " + n + " left") : ""; };
  function showSent() {
    const ok = BULK.out.filter(x => x.ok), not = BULK.out.filter(x => !x.ok), to = cohortWord(BULK.cohort);
    const joined = ok.length && ok.every(x => x.to === "new") ? (ok.length === 1 ? " " + esc(ok[0].name) + " is in " : " They’re in ") + esc(to) + "." : "";
    const lines = not.map(x => x.name + " wasn’t sent: " + (E().RESULT_TEXT[x.error] || x.error || "the service gave no reason") + ".").concat(leftLines());
    BULK.left = not.filter(x => !SETTLED.includes(x.error)).concat(BULK.left);
    drawDone(ok.length ? "ok" : "bad", "<span><b>" + (ok.length ? emails(ok.length) + " sent." + joined : "No emails were sent.") + "</b></span>",
      lines, ok.length ? "Each link works once, for 48 hours. After that they sign in with just their email." : "", fixButton() + solid('data-b="done"', "Done"));
  }
  function showUnsure(read) {
    const say = x => { const p = proof(x.mem); return p.is === "sent" ? "went out" + (p.invite ? ", sent " + (sentAgo(p.invite) || "just now") : "") : p.is === "added" ? "has a login now, but no email shows yet" : "isn’t in the lists yet"; };
    BULK.out.forEach(x => { x.mem.checked = read; });
    BULK.send = read ? BULK.out.filter(x => proof(x.mem).is !== "sent") : [];
    const lines = (read ? BULK.out.map(x => x.name + " " + say(x) + ".") : []).concat(leftLines()), n = BULK.send.length;
    if (read && !n) return drawDone("ok", "<span><b>" + (BULK.out.length === 1 ? "The email" : "All " + emails(BULK.out.length)) + " went out.</b> The answer was lost, but the lists show " + (BULK.out.length === 1 ? "it." : "them.") + "</span>", lines, "", fixButton() + solid('data-b="done"', "Done"));
    drawDone("bad", "<span><b>This couldn’t be confirmed.</b> " + (BULK.out.length === 1 ? "The email may have gone out." : "Some or all of the " + emails(BULK.out.length) + " may have gone out.") + (read ? "" : " The lists couldn’t be loaded either, so check them before you send anything again.") + "</span>",
      lines, read ? LAG + " Send again only if you’re sure: anyone whose email did go out gets a second one." : "",
      fixButton() + (n ? quiet('data-b="resend"', n === 1 ? "Send 1 again anyway" : "Send " + n + " again anyway") : "") + solid('data-b="look"', "Check the lists"));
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
    result() { return $("em-err").textContent && MAIL.l.name + "’s email: " + $("em-err").textContent; },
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
    const shows = () => (K.logins().find(x => x.id === l.id) || {}).email;
    if (shows()) return emailAdded(l, "The list already shows an email for " + l.name + ": " + shows() + ". Nothing was sent.");
    MAIL.lock(true); $("em-go").focus();
    let words = "";
    if (!was || again) {
      tell(err, "Adding…", true);
      const r = await E().setEmail(l.id, email);
      if (r.ok) { MAILS.delete(l.id); K.reload(); return emailAdded(l, l.name + " can sign in with " + email + " now."); }
      if (refused(r)) { words = E().EMAIL_TEXT[r.data && r.data.error] || refusal("Could not add the email", r); K.reload(); }
      else MAILS.set(l.id, { email, checked: false });
    } else tell(err, "Checking the list…", true);
    if (!words) {
      const read = await K.reload();
      if (shows()) return emailAdded(l, "The answer was lost, but the list shows an email for " + l.name + ": " + shows() + ".");
      MAILS.get(l.id).checked = read;
      words = "This couldn’t be confirmed, so it may have been saved. " + (read ? "The list still shows no email for " + l.name + ". " + LAG + " Press “Add it again anyway” only if you’re sure." : "The list couldn’t be loaded either. Press “Check the list” before you add it again.");
    }
    MAIL.lock(false); paintEmail();
    tell(err, words);
  }
  function emailAdded(l, words) {
    tell($("em-err"), "");
    MAIL.lock(false);
    $("em-email").value = "";
    K.close(MAIL.d);
    K.said(words);
  }

  /* ---- Revoked ---- */
  const REVOKED = {
    id: "", // the login being restored
    risk: new Map(), // login id -> whether the list was read since a restore that wasn't confirmed
    question: () => null,
    result: () => $("rv-said").textContent
  };
  function drawRevoked() {
    const list = K.revoked(), ul = $("rv-list"), msg = $("rv-msg"), fresh = K.fresh();
    const at = document.activeElement, had = ul.contains(at) && at.getAttribute("data-restore");
    msg.hidden = !!list.length;
    msg.textContent = fresh ? "Nothing revoked." : K.failed() ? "The revoked logins couldn’t be loaded." : "Loading…";
    $("rv-retry").hidden = !K.failed();
    ul.innerHTML = list.map(l => "<li><span><b>" + esc(l.name) + '</b> <span class="muted">' + esc(K.roleWord(l)) + (l.revokedAt ? ", " + esc(String(l.revokedAt).slice(0, 10)) : "") + "</span></span>" +
      '<button type="button" class="btn btn-quiet" data-restore="' + esc(l.id) + '"' + (REVOKED.id ? ' aria-disabled="true"' : "") + ">" + (REVOKED.id === l.id ? "Restoring…" : REVOKED.risk.get(l.id) ? "Restore again anyway" : "Restore") + '<span class="vh"> ' + esc(l.name) + "</span></button></li>").join("");
    if (had) ([...ul.querySelectorAll("[data-restore]")].find(b => b.getAttribute("data-restore") === had) || $("lg-revoked").querySelector("h2")).focus();
  }
  async function restore(id) {
    const l = K.revoked().find(x => x.id === id), said = $("rv-said");
    if (REVOKED.busy || !l) return;
    const back = () => K.logins().some(x => x.id === id);
    REVOKED.lock(true); REVOKED.id = id; said.textContent = ""; drawRevoked();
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
    REVOKED.id = ""; REVOKED.lock(false);
    drawRevoked();
    said.textContent = words;
  }

  /* ---- Invites waiting ---- */
  const INVITES = { load: "loading", list: [], ask: null, busy: "", said: "", seq: 0, last: null, risk: new Map() }; // risk: ref -> the resend or cancel that got no answer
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
      listsMoved();
      return ok;
    });
    return INVITES.last;
  }
  function askWords(a) {
    const v = a.v, who = v.name + (v.email ? " (" + v.email + ")" : "");
    return (a.risk === "resend" ? "The last resend couldn’t be confirmed, so " + (a.does === "resend" ? "this may be a second email. " : "a new link may have gone out. ") :
      a.risk === "cancel" ? "The last try to cancel this couldn’t be confirmed, so it may be cancelled already. " : "") +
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
          '<button type="button" class="btn btn-quiet" data-iv="yes"' + off + ">" + (INVITES.busy ? (a.does === "resend" ? "Sending…" : "Cancelling…") : a.does === "resend" ? (a.risk === "resend" ? "Send it again anyway" : "Send a new link") : "Cancel the invite") + "</button>" +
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
    INVITES.ask = { v: { ...(nowOf(v) || v) }, does, risk: old ? old.does : "", cohort: does === "resend" ? K.cohort() : "" };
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

  /* k: api, esc, open, close, said, reload, fresh, failed, logins, revoked, cohorts, cohort, leftOut, roleWord (trainer.html). */
  function mount(k) {
    K = Object.assign({}, k, {
      async post(path, body) { try { return await k.api(path, { method: "POST", body: JSON.stringify(body) }); } catch (e) { return { ok: false, status: 0, data: null }; } }
    });
    bind("lg-add", ADD); bind("lg-invite", BULK); bind("lg-email", MAIL); bind("lg-revoked", REVOKED);
    const send = (id, run) => $(id).addEventListener("submit", e => { e.preventDefault(); run(); });
    send("f-form", () => add(typed().mailed ? "email" : "code"));
    send("ei-form", checkList);
    send("em-form", () => addEmail(false));
    ["input", "change"].forEach(on => $("f-form").addEventListener(on, () => { if (!ADD.busy) { ADD.warned = ""; ADD.blind = false; tell($("f-err"), ""); paintAdd(); } }));
    ADD.d.addEventListener("copy", () => { if (ADD.view === "code") ADD.copied = true; });
    ADD.d.addEventListener("close", () => {
      if (ADD.busy) return;
      const words = unseen();
      if (words) K.said(words);
      if (ADD.view !== "form") clearAdded();
    });
    $("ei-form").addEventListener("input", () => { if (!BULK.busy) tell($("ei-err"), ""); });
    $("ei-check").addEventListener("input", e => {
      const k = e.target.getAttribute("data-k"), r = k && BULK.rows[Number(e.target.getAttribute("data-i"))];
      if (!r) return;
      r[k] = e.target.value; r.edited = true; r.again = "";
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
  function startEmail(on) { paintAdd(); if (on) { drawInvites(); loadInvites(); } }
  function redrawLists() { drawRevoked(); listsMoved(); }
  function listsMoved() {
    catchUp();
    MAILS.forEach((was, id) => { if ((K.logins().find(l => l.id === id) || {}).email) MAILS.delete(id); });
    paintAdd();
    const words = repaintBulk();
    if (words) tell($("ei-said"), words, true);
  }
  // A pop-up is about to open from its button; coming back from New cohort doesn't pass here.
  // One whose result landed behind another pop-up opens as it was left, so that result can be read.
  function opening(id) {
    const p = { "lg-add": ADD, "lg-invite": BULK, "lg-revoked": REVOKED }[id], late = p && p.late;
    K.said("");
    if (!p || p.busy) return;
    p.late = false;
    if (p.asked) p.ask(null);
    if (late) return;
    if (p === REVOKED) $("rv-said").textContent = "";
    if (p === ADD) { ADD.added = []; clearAdded(); $("f-role").value = "learner"; $("f-cohort").value = K.cohort(); paintAdd(); }
    if (p === BULK) { const all = K.cohorts(); BULK.left = []; showBulk("list"); $("ei-list").value = ""; $("ei-cohort").value = K.cohort() || (all.length === 1 ? all[0].slug : ""); tell($("ei-err"), ""); }
  }

  root.FDETrainerLogins = { mount, startEmail, redrawLists, opening };
})(typeof window !== "undefined" ? window : globalThis);
