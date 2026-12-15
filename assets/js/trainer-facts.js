/* Working assumptions on the trainer desk: the cohort fact log (fde-program/cohort-fact-log/plan.md).
   Draft approved by Charles on Dec 15, "Build it as drawn" (fde-program/cohort-fact-log/draft/working-assumptions.html
   and element-map.md), with two changes: the heading is "Needs your call", and tier 3 shows as a count on the tab.
   Data (fde-backend src/leads/facts-desk.js, trainer-only, per cohort):
   GET  /trainer/leads/facts -> { facts: [{ id, cohort, label, value, status, tier, reason, proposed, sources: [{ url, title,
        quote }], needsCall, askers: [{ asker, learnerId, learner, from, channel, at, followedUpAt }], learners, events: [{ at,
        who, action, from, to, note }] }], needsCall, schedule: { fromHour, toHour, nextRun, on } }
   POST /trainer/leads/facts/action { id, action: keep|use_research|official|edit|remove, value?, confirm? }
        use_research, edit and remove answer first with the correction drafts; confirm: true applies and sends them.
   GET  /trainer/leads/fact/conversation?asker= -> { reply, before } (trainer-only, fetched only when a trainer opens it).
   Nothing here deletes a fact: Remove marks it removed and sends the stakeholder's correction. */
(function (root) {
  "use strict";

  var S = { api: null, cohort: null, el: null, data: null, err: "", filter: "all", open: {}, convo: {}, dlg: null, seq: 0, cur: null };
  var STATUS = {
    assumed: { w: "Assumed", a: 'data-on="watch"' },
    confirmed: { w: "Confirmed", a: 'data-on="on"' },
    official: { w: "Official", a: 'data-s="submitted"' },
    removed: { w: "Removed", a: "" }
  };
  var ICON_ALERT = '<svg class="al-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 2.8 19.5h18.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10v4.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.9" r="1.1" fill="currentColor"/></svg>';

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  function uniq(a) { var o = []; a.forEach(function (x) { if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  // Times read in the class's time zone, ET, whatever the trainer's computer says.
  function when(ms) {
    if (!ms) return "";
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
    } catch (e) { return new Date(ms).toISOString().slice(0, 16).replace("T", " "); }
  }
  function hour(h) { h = Number(h) || 0; return (h % 12 || 12) + (h < 12 ? " AM" : " PM"); }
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
  // The figure learners had before the last change, when it changed.
  function was(f) {
    var ev = (f.events || []).filter(function (e) { return e.from && e.to && e.from !== e.to && e.to === f.value; });
    return ev.length ? ev[ev.length - 1].from : "";
  }
  // As drawn: "None needed: the figure held", "Sent by Wen, Tue 8:01 AM", "Correction sent by Agnes, Mon 4:03 PM".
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

  /* ---------- the three things a row opens: sources, history, conversation ---------- */
  function sourcesHTML(f) {
    var s = (f.sources || []).filter(function (x) { return safeUrl(x.url); });
    if (!s.length) return '<p class="wa-empty">No sources were kept.</p>';
    return '<ul class="wa-src">' + s.map(function (x) {
      return '<li><a href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(x.title || x.url) + "</a>" + (x.quote ? "<q>" + esc(x.quote) + "</q>" : "") + "</li>";
    }).join("") + "</ul>";
  }
  function convoHTML(f) {
    var c = S.convo[f.id];
    if (!c) return '<p class="muted">Loading…</p>';
    if (c.err) return '<p class="tr-err" role="alert">' + esc(c.err) + "</p>";
    var first = (f.askers || [])[0] || {};
    var msgs = (c.before || []).concat(c.reply ? [c.reply] : []);
    var h = '<p class="dk-privacy">Only trainers see this. Learners aren’t told you opened it.</p>';
    if (!msgs.length) h += '<p class="wa-empty">The message is no longer on file.</p>';
    else {
      h += '<ul class="tl-esc-list">' + msgs.map(function (m) {
        var who = m.from === "learner" ? first.learner || "Learner" : m.who || "Client";
        return '<li><p class="tl-esc-meta"><b>' + esc(who) + "</b> " + (m.channel === "email" ? "by email" : "in chat") + ", " + esc(when(m.at)) + "</p>" +
          (m.subject ? '<p class="tl-esc-subject">' + esc(m.subject) + "</p>" : "") +
          '<p class="tl-esc-body">' + esc(m.body) + (m.cut ? "…" : "") + "</p></li>";
      }).join("") + "</ul>";
    }
    var others = (f.askers || []).slice(1);
    if (others.length) h += '<p class="dk-privacy">Also asked: ' + esc(others.map(function (a) { return a.learner + " (" + when(a.at) + ")"; }).join(", ")) + ".</p>";
    return h;
  }
  function drop(f, kind) {
    if (kind === "src") return sourcesHTML(f);
    if (kind === "hist") return '<ul class="wa-hist">' + (f.events || []).map(function (e) { return "<li><time>" + esc(when(e.at)) + "</time><span>" + esc(histLine(e)) + "</span></li>"; }).join("") + "</ul>";
    return convoHTML(f);
  }
  function toggles(f) {
    var kinds = [["src", "Sources (" + (f.sources || []).length + ")"], ["hist", "History (" + (f.events || []).length + ")"], ["convo", "Show conversation"]];
    if (f.needsCall) kinds.shift();                            // tier 3 cards show their sources openly
    if (!(f.askers || []).length) kinds.pop();
    var h = '<p class="wa-more">';
    kinds.forEach(function (k) {
      var key = f.id + "-" + k[0];
      h += '<button type="button" class="linkish" data-fa-drop="' + esc(key) + '" aria-expanded="' + !!S.open[key] + '" aria-controls="fa-dp-' + esc(key) + '">' + esc(k[1]) + "</button>";
    });
    h += "</p>";
    kinds.forEach(function (k) {
      var key = f.id + "-" + k[0];
      h += '<div class="wa-drop" id="fa-dp-' + esc(key) + '"' + (S.open[key] ? "" : " hidden") + ">" + (S.open[key] ? drop(f, k[0]) : "") + "</div>";
    });
    return h;
  }

  /* ---------- render ---------- */
  function btn(act, f, label) { return '<button type="button" class="btn btn-quiet btn-sm" data-fa-act="' + act + '" data-fa-id="' + esc(f.id) + '">' + esc(label) + "</button>"; }
  function needCard(f) {
    var names = askerNames(f), g = givers(f);
    var since = (f.events || []).filter(function (e) { return e.who === "Research"; }).pop();
    return '<li class="al" data-tone="degraded" data-fa-fact="' + esc(f.id) + '">' +
      '<div class="al-top">' + ICON_ALERT + '<h3 class="al-name">' + esc(f.label) + "</h3>" + chip(f) + "</div>" +
      '<p class="al-what"><b>' + esc(f.reason || "Research couldn’t settle it.") + "</b>" + (since ? "Waiting since " + esc(when(since.at)) + "." : "") + "</p>" +
      '<dl class="kv"><div><dt>Learners have</dt><dd class="num">' + esc(f.value) + "</dd></div>" +
      '<div><dt>Research found</dt><dd class="num">' + esc(f.proposed || "No figure") + "</dd></div></dl>" +
      '<p class="wa-meta"><span>Asked by <b>' + names.length + "</b>: " + esc(list(names)) + "</span>" +
      (g.length ? "<span>Given by " + esc(list(g)) + "</span>" : "") + "</p>" +
      '<div><h4 class="wa-h3">Sources</h4>' + sourcesHTML(f) + "</div>" +
      '<div class="al-acts">' + (f.proposed ? btn("use", f, "Use " + f.proposed) : "") + btn("keep", f, "Keep " + f.value) + btn("edit", f, "Edit") + btn("remove", f, "Remove") + "</div>" +
      toggles(f) + "</li>";
  }
  function row(f) {
    var names = askerNames(f), g = givers(f), w = was(f), acts = "";
    if (f.status !== "removed") {
      if (f.status !== "official") acts += btn("official", f, "Make official");
      acts += btn("edit", f, "Edit") + btn("remove", f, "Remove");
    }
    return '<li class="wa-row" data-fa-fact="' + esc(f.id) + '" data-status="' + esc(f.status) + '">' +
      '<div class="wa-main">' +
        '<div class="wa-top"><h3 class="wa-topic">' + esc(f.label) + "</h3>" + chip(f) + "</div>" +
        '<p class="wa-val">' + esc(f.value) + (w ? ' <span class="wa-was">was ' + esc(w) + "</span>" : "") + "</p>" +
        (why(f) ? '<p class="wa-why">' + esc(why(f)) + "</p>" : "") +
        (acts ? '<div class="al-acts">' + acts + "</div>" : "") +
      "</div>" +
      '<dl class="cw-stats">' +
        "<div><dt>Asked by " + names.length + "</dt><dd>" + esc(list(names) || "No one yet") + "</dd></div>" +
        "<div><dt>Given by</dt><dd>" + esc(list(g) || "Not recorded") + "</dd></div>" +
        "<div><dt>Tier</dt><dd>" + esc(tierWords(f)) + "</dd></div>" +
        "<div><dt>Follow-up or correction</dt><dd>" + esc(followUp(f)) + "</dd></div>" +
      "</dl>" +
      '<div class="wa-full">' + toggles(f) + "</div></li>";
  }
  function runLine() {
    var s = (S.data && S.data.schedule) || {};
    if (s.on === false) return '<p class="wa-run">The fact log is off on the server, so nothing new is recorded or researched.</p>';
    return '<p class="wa-run">Research runs every 30 min, ' + hour(s.fromHour == null ? 8 : s.fromHour) + "–" + hour(s.toHour == null ? 18 : s.toHour) + " ET weekdays." +
      (s.nextRun ? " <b>Next run " + esc(when(s.nextRun)) + ".</b>" : "") + "</p>";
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
        (need.length ? '<p class="wa-intro">Research couldn’t settle these on its own. Learners keep the working figure until you decide, and nothing is emailed before you do.</p>' +
          '<ul class="al-grid wa-need">' + need.map(needCard).join("") + "</ul>"
          : '<p class="wa-empty">Nothing waits on you. New ones come from the next research run at the earliest.</p>') +
      "</section>" +
      '<section class="wa-sec" aria-labelledby="fa-set-h">' +
        '<div class="wa-tools"><h2 class="sec-h" id="fa-set-h">Settled</h2>' +
          '<div class="chips" role="group" aria-label="Show">' + F.map(function (x) {
            return '<button type="button" class="chip" data-fa-filter="' + x[0] + '" aria-pressed="' + (S.filter === x[0]) + '">' + x[1] + ' <span class="num">' + counts[x[0]] + "</span></button>";
          }).join("") + "</div></div>" +
        '<p class="wa-intro">Research agreed (tier 1) or found a different reasonable figure and the stakeholder sent the follow-up (tier 2). What you decide lands here too.</p>' +
        '<ul class="wa-list">' + (shown.length ? shown.map(row).join("") : '<li class="wa-row"><p class="wa-empty">None yet.</p></li>') + "</ul>" +
      "</section>";
  }

  /* ---------- load ---------- */
  function load() {
    var seq = ++S.seq;
    return S.api("/trainer/leads/facts").then(function (r) {
      if (seq !== S.seq) return;
      if (r && r.ok) { S.data = r.data; S.err = ""; }
      else S.err = r && r.status === 403 ? "Your trainer session has expired. Sign in again to see working assumptions." : r && r.status === 404 ? "Working assumptions aren’t on the server yet." : "Working assumptions couldn’t be loaded. Reload the page to try again.";
      render();
    }, function () { if (seq === S.seq) { S.err = "Working assumptions couldn’t be loaded. Check your connection and reload."; render(); } });
  }
  function openConvo(f) {
    if (S.convo[f.id] || !(f.askers || []).length) return;
    S.convo[f.id] = null;
    S.api("/trainer/leads/fact/conversation?asker=" + encodeURIComponent(f.askers[0].asker)).then(function (r) {
      S.convo[f.id] = r && r.ok ? r.data : { err: "The conversation couldn’t be loaded." };
      var d = S.el.querySelector('[id="fa-dp-' + f.id + '-convo"]');
      if (d && !d.hidden) d.innerHTML = convoHTML(f);
    }, function () { S.convo[f.id] = { err: "The conversation couldn’t be loaded." }; });
  }

  /* ---------- toast ---------- */
  var tt = null;
  function toast(msg) {
    var t = S.el && S.el.querySelector("[data-fa-toast]");
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    if (tt) clearTimeout(tt);
    tt = setTimeout(function () { t.hidden = true; }, 4200);
  }

  /* ---------- the correction draft (Use, Edit, Remove) ---------- */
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
    S.api("/trainer/leads/facts/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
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
    S.api("/trainer/leads/facts/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) {
      if (!(r && r.ok)) { q("[data-fa-err]").textContent = "It wasn’t saved, and nothing was sent. Try again."; q("[data-fa-send]").disabled = false; return; }
      var sent = Number(r.data.sent) || 0, held = Number(r.data.held) || 0, label = c.f.label;
      var tail = (sent ? " The correction went to " + plural(sent, "learner", "learners") + "." : " No email: no one needed a correction.") + (held ? " " + held + " held back by the checks." : "");
      toast(a.action === "remove" ? label + " removed." + tail : label + " is now " + r.data.value + "." + tail);
      S.convo = {}; closeDraft(); load();
    }, function () { q("[data-fa-err]").textContent = "It wasn’t saved. Check your connection."; q("[data-fa-send]").disabled = false; });
  }
  function quick(f, action) {
    S.api("/trainer/leads/facts/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id, action: action }) }).then(function (r) {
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
    var key = b.getAttribute("data-fa-drop");
    if (key) {
      var on = !S.open[key]; S.open[key] = on;
      b.setAttribute("aria-expanded", String(on));
      var id = key.replace(/-(src|hist|convo)$/, ""), kind = key.slice(id.length + 1), f = byId(id);
      var d = S.el.querySelector('[id="fa-dp-' + key + '"]');
      if (kind === "convo" && on && f) openConvo(f);
      if (d) { d.hidden = !on; d.innerHTML = on && f ? drop(f, kind) : ""; }
      return;
    }
    var flt = b.getAttribute("data-fa-filter");
    if (flt) { S.filter = flt; render(); var c = S.el.querySelector('[data-fa-filter="' + flt + '"]'); if (c && c.focus) c.focus(); return; }
    if (b.hasAttribute("data-fa-cancel")) { closeDraft(); return; }
    var act = b.getAttribute("data-fa-act"), fact = act && byId(b.getAttribute("data-fa-id"));
    if (!fact) return;
    if (act === "keep" || act === "official") quick(fact, act);
    else openDraft(fact, act, b);
  }

  function mount(el, opts) {
    S.el = el; S.api = opts.api; S.cohort = opts.cohort || null;
    el.innerHTML = '<div data-fa-body><p class="muted">Loading…</p></div>' + dialogHTML() + '<div class="wa-toast" role="status" aria-live="polite" data-fa-toast hidden></div>';
    S.dlg = el.querySelector("[data-fa-dlg]");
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
