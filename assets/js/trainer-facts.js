/* GET /trainer/leads/facts { facts: [{ id, cohort, label, value, status, tier, reason, proposed, sources: [{ url,
   title, quote }], needsCall, askers: [{ asker, learnerId, learner, from, channel, at, followedUpAt }], learners,
   events: [{ at, who, action, from, to, note }] }], needsCall, schedule: { fromHour, toHour, nextRun, on } }
   POST /trainer/leads/facts/action { id, action: keep|use_research|official|edit|remove, value?, confirm? }
   use_research, edit and remove answer first with the correction drafts; confirm: true applies and sends them.
   GET /trainer/leads/fact/conversation?asker= { reply, before }
   Nothing here deletes a fact: Remove marks it removed and sends the correction. */
(function (root) {
  "use strict";

  var S = { api: null, cohort: null, el: null, data: null, err: "", filter: "all", open: null, convo: {}, dlg: null, sheet: null, seq: 0, cur: null };
  var STATUS = {
    assumed: { w: "Assumed", a: 'data-on="watch"' },
    confirmed: { w: "Confirmed", a: 'data-on="on"' },
    official: { w: "Official", a: 'data-s="submitted"' },
    removed: { w: "Removed", a: "" }
  };
  var ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  function uniq(a) { var o = []; a.forEach(function (x) { if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  // Class time (ET), whatever the trainer's computer says.
  function when(ms) {
    if (!ms) return "";
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
    } catch (e) { return new Date(ms).toISOString().slice(0, 16).replace("T", " "); }
  }
  function safeUrl(u) { u = String(u || ""); return /^https:\/\//.test(u) ? u : ""; }

  function cohortFacts() {
    var all = (S.data && S.data.facts) || [];
    var c = S.cohort ? S.cohort() : "__all";
    return !c || c === "__all" ? all : all.filter(function (f) { return String(f.cohort) === String(c); });
  }
  function byId(id) { var a = (S.data && S.data.facts) || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function askerNames(f) { return uniq((f.askers || []).map(function (a) { return a.learner; })); }
  function givers(f) { return uniq((f.askers || []).map(function (a) { return a.from; })); }
  function chip(f) { var s = STATUS[f.status] || STATUS.assumed; return '<span class="wst" ' + s.a + ">" + s.w + "</span>"; }
  function lastTrainer(f) { var e = (f.events || []).filter(function (x) { return x.who === "You" || x.who === "A trainer"; }); return e.length ? e[e.length - 1] : null; }
  function tierWords(f) {
    if (f.needsCall) return "3, your call";
    if (f.tier === 3) { var t = lastTrainer(f); return "3, decided by " + (t && t.who === "A trainer" ? "a trainer" : "you"); }
    if (f.tier === 1) return "1, research agreed";
    if (f.tier === 2) return "2, follow-up sent on its own";
    return "Waiting for research";
  }
  function was(f) {
    var ev = (f.events || []).filter(function (e) { return e.from && e.to && e.from !== e.to && e.to === f.value; });
    return ev.length ? ev[ev.length - 1].from : "";
  }
  function followUp(f) {
    var sent = (f.askers || []).filter(function (a) { return a.followedUpAt; });
    var held = (f.events || []).filter(function (e) { return e.action === "correction_held"; }).length;
    var t = lastTrainer(f), out;
    if (!sent.length) out = held ? "Held back by the checks" : "None needed: the figure held";
    else {
      var last = sent.reduce(function (a, b) { return b.followedUpAt > a.followedUpAt ? b : a; });
      var corr = t && /^(edit|remove|use_research)$/.test(t.action);
      out = (corr ? "Correction sent by " : "Sent by ") + (last.from || "the stakeholder") + ", " + when(last.followedUpAt);
      if (held) out += ". Some held back by the checks";
    }
    return out;
  }
  function why(f) {
    if (f.tier == null && f.status === "assumed") return "Research checks it in the next run.";
    if (f.tier === 3 && !f.needsCall) {
      var t = lastTrainer(f);
      return (t && t.note ? t.note + " " : "") + (f.proposed ? "Research had found " + f.proposed + "." : "");
    }
    return f.reason || "";
  }
  function histLine(e) {
    if (e.note) return e.who + ": " + e.note;
    if (e.action === "assumed") return e.who + " gave " + (e.to || "a figure") + " as a working figure";
    return e.who + ": " + e.action;
  }

  function sourcesHTML(f) {
    var s = (f.sources || []).filter(function (x) { return safeUrl(x.url); });
    if (!s.length) return '<p class="wa-empty">No sources were kept.</p>';
    return '<ul class="wa-src">' + s.map(function (x) {
      return '<li><a href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(x.title || x.url) + "</a>" + (x.quote ? "<q>" + esc(x.quote) + "</q>" : "") + "</li>";
    }).join("") + "</ul>";
  }
  function convoHTML(f) {
    var c = S.convo[f.id];
    if (!(f.askers || []).length) return "";
    if (!c) return '<p class="muted">Loading…</p>';
    if (c.err) return '<p class="tr-err" role="alert">' + esc(c.err) + "</p>";
    var first = f.askers[0], msgs = (c.before || []).concat(c.reply ? [c.reply] : []);
    if (!msgs.length) return '<p class="wa-empty">The message is no longer on file.</p>';
    return '<ul class="wa-talk">' + msgs.map(function (m) {
      var me = m.from === "learner", who = me ? first.learner || "Learner" : m.who || "Client";
      return "<li" + (me ? " data-me" : "") + '><p class="wa-by"><b>' + esc(who) + "</b> " + (m.channel === "email" ? "by email" : "in chat") + ", " + esc(when(m.at)) + "</p>" +
        (m.subject ? '<p class="wa-subject">' + esc(m.subject) + "</p>" : "") +
        '<p class="wa-said">' + esc(m.body) + (m.cut ? "…" : "") + "</p></li>";
    }).join("") + "</ul>";
  }
  /* The side panel: the conversation, then everything the cards no longer spell out. */
  function sheetHTML(f) {
    var g = givers(f), ask = f.askers || [], settled = !f.needsCall;
    return '<p class="muted">Only trainers see this. Learners aren’t told.</p><div data-fa-talk>' + convoHTML(f) + "</div>" +
      (ask.length ? "<h3>Asked by</h3><p>" + esc(list(ask.map(function (a) { return a.learner + " (" + when(a.at) + ")"; }))) + "." + (g.length ? " Given by " + esc(list(g)) + "." : "") + "</p>" : "") +
      (settled ? "<h3>How it was settled</h3><p>" + (why(f) ? esc(why(f)) + "<br>" : "") + "Tier " + esc(tierWords(f)) + ".<br>" + esc(followUp(f)) + ".</p>" : "") +
      "<h3>Sources</h3>" + sourcesHTML(f) +
      ((f.events || []).length ? '<h3>History</h3><ul class="wa-hist">' + f.events.map(function (e) { return "<li>" + esc(when(e.at)) + ", " + esc(histLine(e)) + "</li>"; }).join("") + "</ul>" : "");
  }
  function convoBtn(f) {
    var n = askerNames(f).length, open = S.open === f.id;
    return '<button type="button" class="linkish wa-conv" data-fa-convo="' + esc(f.id) + '" aria-expanded="' + open + '" aria-controls="fa-sheet">Show ' + (n ? "conversation" : "history") +
      '<span class="sr-only">: ' + esc(f.label) + "</span>" + (n && f.needsCall ? '<span class="muted">, ' + n + " asked</span>" : "") + "</button>";
  }
  function openAttr(f) { return S.open === f.id ? " data-open" : ""; }

  function btn(act, f, label) { return '<button type="button" class="btn btn-quiet btn-sm" data-fa-act="' + act + '" data-fa-id="' + esc(f.id) + '">' + esc(label) + '<span class="sr-only">: ' + esc(f.label) + "</span></button>"; }
  function needCard(f) {
    return '<li class="al" data-fa-fact="' + esc(f.id) + '"' + openAttr(f) + ">" +
      '<h3 class="al-name">' + esc(f.label) + '</h3><p class="wa-why">' + esc(f.reason || "Research couldn’t settle it.") + "</p>" +
      '<dl class="wa-two"><div><dt>Working</dt><dd class="num">' + esc(f.value) + "</dd></div>" +
      '<div><dt>Research</dt><dd class="num">' + esc(f.proposed || "No figure") + "</dd></div></dl>" +
      '<div class="al-acts">' + btn("keep", f, "Keep") + (f.proposed ? btn("use", f, "Use research") : "") + btn("edit", f, "Edit") + btn("remove", f, "Remove") + "</div>" +
      convoBtn(f) + "</li>";
  }
  function row(f) {
    var w = was(f), acts = "";
    if (f.status !== "removed") {
      if (f.status !== "official") acts += btn("official", f, "Make official");
      acts += btn("edit", f, "Edit") + btn("remove", f, "Remove");
    }
    return '<li class="wa-row" data-fa-fact="' + esc(f.id) + '" data-status="' + esc(f.status) + '"' + openAttr(f) + ">" +
      '<h3 class="wa-topic">' + esc(f.label) + "</h3>" +
      '<p class="wa-val">' + esc(f.value) + (w ? ' <span class="wa-was">was ' + esc(w) + "</span>" : "") + "</p>" + chip(f) +
      '<div class="al-acts">' + acts + "</div>" + convoBtn(f) + "</li>";
  }
  function hour(h) { h = Number(h) || 0; return (h % 12 || 12) + (h < 12 ? " AM" : " PM"); }
  function runLine() {
    var s = (S.data && S.data.schedule) || {};
    if (s.on === false) return '<p class="wa-run">The fact log is off on the server, so nothing new is recorded or researched.</p>';
    if (s.nextRun) return '<p class="wa-run">Next research run <b>' + esc(when(s.nextRun)) + "</b></p>";
    return '<p class="wa-run">Research runs every 30 min, ' + hour(s.fromHour == null ? 8 : s.fromHour) + "–" + hour(s.toHour == null ? 18 : s.toHour) + " ET weekdays.</p>";
  }
  function setTabCount(n) {
    var t = typeof document !== "undefined" && document.getElementById("tab-facts-n");
    if (t) t.textContent = n ? String(n) : "";
  }
  function render() {
    var el = S.el;
    if (!el) return;
    var box = el.querySelector("[data-fa-body]");
    if (!box) return;
    if (S.err) { box.innerHTML = '<p class="tr-err" role="alert">' + esc(S.err) + "</p>"; setTabCount(0); return; }
    if (!S.data) { box.innerHTML = '<p class="muted">Loading…</p>'; return; }
    var facts = cohortFacts();
    var need = facts.filter(function (f) { return f.needsCall; });
    var rest = facts.filter(function (f) { return !f.needsCall; });
    setTabCount(need.length);
    var counts = { all: rest.length, confirmed: 0, official: 0, removed: 0 };
    rest.forEach(function (f) { if (counts[f.status] != null) counts[f.status]++; });
    var order = { official: 0, confirmed: 1, assumed: 2, removed: 3 };
    var shown = rest.filter(function (f) { return S.filter === "all" || f.status === S.filter; })
      .sort(function (a, b) { return (order[a.status] || 0) - (order[b.status] || 0) || (b.updatedAt || 0) - (a.updatedAt || 0); });
    var F = [["all", "All"], ["confirmed", "Confirmed"], ["official", "Official"], ["removed", "Removed"]];
    box.innerHTML = runLine() +
      '<section class="wa-sec" aria-labelledby="fa-need-h">' +
        '<h2 class="sec-h" id="fa-need-h">Needs your call <span class="muted num">' + (need.length || "") + "</span></h2>" +
        (need.length ? '<p class="wa-intro">Learners keep the working figure until you decide, and nothing is emailed before you do.</p>' +
          '<ul class="al-grid wa-need">' + need.map(needCard).join("") + "</ul>"
          : '<p class="wa-empty">Nothing waits on you. New ones come from the next research run at the earliest.</p>') +
      "</section>" +
      '<section class="wa-sec" aria-labelledby="fa-set-h">' +
        '<div class="wa-tools"><h2 class="sec-h" id="fa-set-h">Settled</h2>' +
          '<div class="switcher" role="group" aria-label="Show">' + F.map(function (x) {
            return '<button type="button" data-fa-filter="' + x[0] + '" aria-pressed="' + (S.filter === x[0]) + '">' + x[1] + ' <span class="num">' + counts[x[0]] + "</span></button>";
          }).join("") + "</div></div>" +
        '<ul class="wa-list">' + (shown.length ? shown.map(row).join("") : '<li class="wa-row"><p class="wa-empty">None yet.</p></li>') + "</ul>" +
      "</section>";
    if (S.open) { var f = byId(S.open); if (f && facts.indexOf(f) > -1) drawSheet(f); else closeSheet(true); }
  }

  function load() {
    var seq = ++S.seq;
    return S.api("/trainer/leads/facts").then(function (r) {
      if (seq !== S.seq) return;
      if (r && r.ok) { S.data = r.data; S.err = ""; }
      else S.err = r && r.status === 403 ? "Your trainer session has expired. Sign in again to see working assumptions." : r && r.status === 404 ? "Working assumptions aren’t on the server yet." : "Working assumptions couldn’t be loaded. Reload the page to try again.";
      render();
    }, function () { if (seq === S.seq) { S.err = "Working assumptions couldn’t be loaded. Check your connection and reload."; render(); } });
  }
  function readConvo(f) {
    if (S.convo[f.id] && !S.convo[f.id].err || !(f.askers || []).length) return;
    var kept = S.convo;
    kept[f.id] = null;
    function done(v) {
      kept[f.id] = v;
      var d = S.open === f.id && S.sheet.querySelector("[data-fa-talk]");
      if (d) d.innerHTML = convoHTML(f);
    }
    S.api("/trainer/leads/fact/conversation?asker=" + encodeURIComponent(f.askers[0].asker)).then(function (r) {
      done(r && r.ok ? r.data : { err: "The conversation couldn’t be loaded." });
    }, function () { done({ err: "The conversation couldn’t be loaded." }); });
  }
  function drawSheet(f) {
    S.sheet.querySelector("h2").textContent = f.label;
    readConvo(f);
    S.sheet.querySelector("[data-fa-sheet-body]").innerHTML = sheetHTML(f);
  }
  function mark() {
    S.el.querySelectorAll("[data-fa-convo]").forEach(function (b) {
      var on = b.getAttribute("data-fa-convo") === S.open, li = b.closest("li");
      b.setAttribute("aria-expanded", String(on));
      if (on) li.setAttribute("data-open", ""); else li.removeAttribute("data-open");
    });
  }
  function openSheet(f) {
    S.open = f.id; S.sheet.hidden = false;
    drawSheet(f); mark();
    S.sheet.querySelector("[data-fa-sheet-body]").scrollTop = 0;
    S.sheet.querySelector("h2").focus({ preventScroll: true });
  }
  function closeSheet(quiet) {
    var id = S.open; if (!id) return;
    S.open = null; S.sheet.hidden = true; mark();
    var b = !quiet && (S.el.querySelector('[data-fa-convo="' + id + '"]') || S.el.querySelector('[data-fa-filter][aria-pressed="true"]'));
    if (b) b.focus({ preventScroll: true });
  }

  var tt = null;
  function toast(msg) {
    var t = S.el && S.el.querySelector("[data-fa-toast]");
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    if (tt) clearTimeout(tt);
    tt = setTimeout(function () { t.hidden = true; }, 4200);
  }

  function q(sel) { return S.dlg ? S.dlg.querySelector(sel) : null; }
  function namesById(f) { var m = {}; (f.askers || []).forEach(function (a) { if (a.learnerId) m[a.learnerId] = a.learner; }); return m; }
  function actionFor() {
    var c = S.cur; if (!c) return null;
    if (c.mode === "remove") return { action: "remove" };
    var v = String(q("[data-fa-val]").value || "").trim();
    if (!v || v === c.f.value) return null;
    return c.f.proposed && v === c.f.proposed ? { action: "use_research" } : { action: "edit", value: v };
  }
  function draftsHTML(f, drafts) {
    if (!drafts.length) return '<p class="wa-empty">No learner was told this figure, so no correction goes out.</p>';
    var names = namesById(f);
    return '<ul class="wa-drafts">' + drafts.map(function (d) {
      return '<li><dl class="wa-env"><dt>From</dt><dd>' + esc(list(givers(f)) || "The stakeholder") + (d.channel === "chat" ? ", in chat" : "") + "</dd>" +
        "<dt>To</dt><dd>" + esc(names[d.learner] || "A learner") + "</dd>" +
        (d.channel === "email" && d.subject ? "<dt>Subject</dt><dd>" + esc(d.subject) + "</dd>" : "") + "</dl>" +
        '<p class="wa-body">' + esc(d.body) + "</p>" +
        (d.ok ? "" : '<p class="tr-err">This one didn’t pass the checks, so it won’t be sent.</p>') + "</li>";
    }).join("") + "</ul>";
  }
  var pv = null;
  function preview() {
    var c = S.cur; if (!c) return;
    var a = actionFor(), send = q("[data-fa-send]"), out = q("[data-fa-drafts]"), err = q("[data-fa-err]");
    c.ready = null; send.disabled = true; err.textContent = "";
    if (!a) { out.innerHTML = '<p class="wa-empty">Type the new figure to see the correction.</p>'; return; }
    out.innerHTML = '<p class="muted">Drafting the correction…</p>';
    var key = JSON.stringify(a), body = { id: c.f.id, action: a.action };
    if (a.value != null) body.value = a.value;
    S.api("/trainer/leads/facts/action", { method: "POST", body: JSON.stringify(body) }).then(function (r) {
      if (S.cur !== c || JSON.stringify(actionFor()) !== key) return;
      if (!(r && r.ok)) { out.innerHTML = ""; err.textContent = r && r.data && r.data.error === "bad_value" ? "That figure can’t be used. Keep it short and plain." : "The correction couldn’t be drafted. Try again."; return; }
      out.innerHTML = draftsHTML(c.f, r.data.drafts || []);
      c.ready = { a: a, n: (r.data.drafts || []).filter(function (d) { return d.ok; }).length };
      send.disabled = false;
    }, function () { if (S.cur === c) err.textContent = "The correction couldn’t be drafted. Check your connection."; });
  }
  function openDraft(f, mode, invoker) {
    var d = S.dlg; if (!d) return;
    S.cur = { f: f, mode: mode, invoker: invoker };
    var g = list(givers(f)) || "The stakeholder";
    q("[data-fa-h]").textContent = (mode === "remove" ? "Remove " : "Change ") + f.label.charAt(0).toLowerCase() + f.label.slice(1);
    q("[data-fa-lede]").textContent = mode === "remove"
      ? "Learners were told " + f.value + ". " + g + " sends this correction, and the fact is marked removed, not deleted."
      : "Learners were told " + f.value + ". " + g + " sends this correction with the new value, and it becomes official.";
    q("[data-fa-valwrap]").hidden = mode === "remove";
    q("[data-fa-val]").value = mode === "use" ? f.proposed || "" : mode === "edit" ? f.value : "";
    q("[data-fa-send]").textContent = mode === "remove" ? "Send and remove" : "Send correction";
    if (!d.open && d.showModal) d.showModal(); else d.open = true;
    preview();
    var focus = mode === "remove" ? q("[data-fa-cancel]") : q("[data-fa-val]");
    if (focus && focus.focus) focus.focus();
  }
  function closeDraft() {
    var c = S.cur; S.cur = null;
    if (S.dlg && S.dlg.open) { if (S.dlg.close) S.dlg.close(); else S.dlg.open = false; }
    if (c && c.invoker && c.invoker.isConnected !== false && c.invoker.focus) c.invoker.focus();
  }
  function send() {
    var c = S.cur; if (!c || !c.ready) return;
    var a = c.ready.a, body = { id: c.f.id, action: a.action, confirm: true };
    if (a.value != null) body.value = a.value;
    q("[data-fa-send]").disabled = true;
    S.api("/trainer/leads/facts/action", { method: "POST", body: JSON.stringify(body) }).then(function (r) {
      if (!(r && r.ok)) { q("[data-fa-err]").textContent = "It wasn’t saved, and nothing was sent. Try again."; q("[data-fa-send]").disabled = false; return; }
      var sent = Number(r.data.sent) || 0, held = Number(r.data.held) || 0, label = c.f.label;
      var tail = (sent ? " The correction went to " + plural(sent, "learner", "learners") + "." : " No email: no one needed a correction.") + (held ? " " + held + " held back by the checks." : "");
      toast(a.action === "remove" ? label + " removed." + tail : label + " is now " + r.data.value + "." + tail);
      S.convo = {}; closeDraft(); load();
    }, function () { q("[data-fa-err]").textContent = "It wasn’t saved. Check your connection."; q("[data-fa-send]").disabled = false; });
  }
  function quick(f, action) {
    S.api("/trainer/leads/facts/action", { method: "POST", body: JSON.stringify({ id: f.id, action: action }) }).then(function (r) {
      if (!(r && r.ok)) { toast("That didn’t save. Try again."); return; }
      toast(action === "keep" ? f.label + " stays " + f.value + " and is official. No email: learners already have it." : f.label + " is official. No email: the value didn’t change.");
      load();
    }, function () { toast("That didn’t save. Check your connection."); });
  }

  function dialogHTML() {
    return '<dialog class="dk-dlg wa-dlg" data-fa-dlg aria-labelledby="fa-dr-h"><form class="dk-dlg-in" method="dialog" data-fa-form>' +
      '<h2 id="fa-dr-h" data-fa-h></h2><p class="wa-lede" data-fa-lede></p>' +
      '<label class="fl" data-fa-valwrap>New value<input type="text" data-fa-val autocomplete="off" maxlength="60"></label>' +
      '<div class="fl"><span>The correction, drafted in their voice</span><div data-fa-drafts></div></div>' +
      '<p class="tr-err" role="alert" data-fa-err></p>' +
      '<div class="dlg-acts"><button type="button" class="btn btn-quiet" data-fa-cancel>Cancel</button><button type="submit" class="btn btn-primary" data-fa-send disabled></button></div>' +
      "</form></dialog>";
  }

  function onClick(e) {
    var b = e.target && e.target.closest ? e.target.closest("button") : null;
    if (!b || !S.el) return;
    var id = b.getAttribute("data-fa-convo"), about = id && byId(id);
    if (about) { if (S.open === id) closeSheet(); else openSheet(about); return; }
    if (b.hasAttribute("data-fa-sheet-x")) { closeSheet(); return; }
    var flt = b.getAttribute("data-fa-filter");
    if (flt) { S.filter = flt; render(); if (S.open && !S.el.querySelector('[data-fa-convo="' + S.open + '"]')) closeSheet(true); var c = S.el.querySelector('[data-fa-filter="' + flt + '"]'); if (c && c.focus) c.focus(); return; }
    if (b.hasAttribute("data-fa-cancel")) { closeDraft(); return; }
    var act = b.getAttribute("data-fa-act"), fact = act && byId(b.getAttribute("data-fa-id"));
    if (!fact) return;
    if (act === "keep" || act === "official") quick(fact, act);
    else openDraft(fact, act, b);
  }

  function mount(el, opts) {
    S.el = el; S.api = opts.api; S.cohort = opts.cohort || null;
    el.innerHTML = '<div data-fa-body><p class="muted">Loading…</p></div>' + dialogHTML() +
      '<aside class="wa-sheet" id="fa-sheet" role="dialog" aria-labelledby="fa-sheet-h" hidden><header><h2 id="fa-sheet-h" tabindex="-1"></h2><button type="button" class="icon-btn" data-fa-sheet-x aria-label="Close the conversation">' + ICON_X + '</button></header><div data-fa-sheet-body></div></aside>' +
      '<div class="wa-toast" role="status" aria-live="polite" data-fa-toast hidden></div>';
    S.dlg = el.querySelector("[data-fa-dlg]");
    S.sheet = el.querySelector("#fa-sheet");
    // The panel leaves the page usable, so Escape closes it from anywhere, unless a dialog on top takes the key first.
    el.ownerDocument.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && S.open && !e.defaultPrevented && !el.ownerDocument.querySelector("dialog[open]") && !el.closest("[hidden]")) closeSheet();
    });
    el.addEventListener("click", onClick);
    var val = q("[data-fa-val]");
    if (val) val.addEventListener("input", function () { if (pv) clearTimeout(pv); pv = setTimeout(preview, 400); });
    var form = q("[data-fa-form]");
    if (form) form.addEventListener("submit", function (e) { if (e.preventDefault) e.preventDefault(); send(); });
    if (S.dlg) S.dlg.addEventListener("close", function () { if (S.cur) closeDraft(); });
    return load();
  }

  root.FDETrainerFacts = {
    mount: mount,
    refresh: function () { if (S.api) return load(); },
    rerender: render,
    _test: { S: S, tierWords: tierWords, was: was, followUp: followUp, when: when, cohortFacts: cohortFacts, preview: preview, send: send, onClick: onClick }
  };
})(typeof window !== "undefined" ? window : this);
