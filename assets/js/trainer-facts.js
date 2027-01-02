/* GET /trainer/leads/facts { facts: [{ id, cohort, label, value, status, tier, reason, proposed, sources: [{ url,
   title, quote }], needsCall, askers: [{ asker, learnerId, learner, from, channel, at, followedUpAt }], learners,
   events: [{ at, who, action, from, to, note }], question }], needsCall, schedule: { fromHour, toHour, nextRun, on } }
   POST /trainer/leads/facts/action { id, action: keep|use_research|official|edit|remove, value?, confirm? }
   use_research, edit and remove answer first with the correction drafts; confirm: true applies and sends them.
   GET /trainer/leads/fact/conversation?asker= { reply, before }
   A question that isn't a figure comes ready to draw, every word of it from the service:
   cards: [{ id, cohort, title, why, learnerId, learner, at, sides: [{ label, text, note, missing }] (two), details: [{ label,
   text, missing }], links: [{ label, url }], choices: [{ id, label, does, email }] }], and cardsFailed when they couldn't be read.
   GET /trainer/leads/flag/conversation?id= { reply, before }
   POST /trainer/leads/flags/decide { id, choice, confirm?, body? }: an email choice answers with the email first, and
   confirm sends it only with the body that was read.
   Nothing here deletes a fact: Remove marks it removed and sends the correction. */
(function (root) {
  "use strict";

  var S = { api: null, cohort: null, el: null, data: null, err: "", filter: "all", open: null, convo: {}, cards: {}, busy: {}, dlg: null, sheet: null, seq: 0, cur: null };
  var STATUS = {
    assumed: { w: "Assumed", a: 'data-on="watch"' },
    confirmed: { w: "Confirmed", a: 'data-on="on"' },
    official: { w: "Official", a: 'data-s="submitted"' },
    removed: { w: "Removed", a: "" }
  };
  var ICON_MORE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9.5l6 6 6-6"/></svg>';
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
  // The same with its date, for what may be read weeks later.
  function dated(ms) {
    if (!ms) return "";
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(ms)).replace(/\s/g, "\u00a0");
    } catch (e) { return new Date(ms).toISOString().slice(0, 16).replace("T", " "); }
  }
  function initials(name) {
    var a = String(name || "").trim().split(/\s+/).filter(Boolean);
    return a.length ? (a[0].charAt(0) + (a.length > 1 ? a[a.length - 1].charAt(0) : "")).toUpperCase() : "?";
  }
  function safeUrl(u) { u = String(u || ""); return /^https:\/\//.test(u) ? u : ""; }

  function ofCohort(all) {
    var c = S.cohort ? S.cohort() : "__all";
    return !c || c === "__all" ? all : all.filter(function (f) { return String(f.cohort) === String(c); });
  }
  function cohortFacts() { return ofCohort((S.data && S.data.facts) || []); }
  function byId(id) { var a = (S.data && S.data.facts) || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  // Ticket decisions a trainer made, newest first, as the service sends them.
  function settled() { return ofCohort((S.data && S.data.settled) || []); }
  function settledById(id) { return settled().filter(function (c) { return c.id === id; })[0] || null; }
  function decidedBy(c) { return "Decided by " + (c.by === "You" ? "you" : !c.by || c.by === "A trainer" ? "a trainer" : c.by) + ", " + dated(c.decidedAt); }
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
  function talkHTML(c, name, time) {
    time = time || when;
    if (!c) return '<p class="muted">Loading…</p>';
    if (c.err) return '<p class="tr-err" role="alert">' + esc(c.err) + "</p>";
    var msgs = (c.before || []).concat(c.reply ? [c.reply] : [], c.sent ? [c.sent] : []);
    if (!msgs.length) return '<p class="wa-empty">The message is no longer on file.</p>';
    return '<ul class="wa-talk">' + msgs.map(function (m) {
      var me = m.from === "learner", who = me ? name || "Learner" : m.who || "Client";
      return "<li" + (me ? " data-me" : "") + '><p class="wa-by"><b>' + esc(who) + "</b> " + (m.channel === "email" ? "by email" : "in chat") + ", " + esc(time(m.at)) + "</p>" +
        (m.subject ? '<p class="wa-subject">' + esc(m.subject) + "</p>" : "") +
        '<p class="wa-said">' + esc(m.body) + (m.cut ? "…" : "") + "</p></li>";
    }).join("") + "</ul>";
  }
  function convoHTML(f) { return (f.askers || []).length ? talkHTML(S.convo[f.id], f.askers[0].learner) : ""; }
  /* The side panel: the conversation, then everything the cards no longer spell out. */
  function sheetHTML(f) {
    var g = givers(f), ask = f.askers || [], settled = !f.needsCall;
    return '<p class="muted">Only trainers see this. Learners aren’t told.</p><div data-fa-talk>' + convoHTML(f) + "</div>" +
      (ask.length ? "<h3>Asked by</h3><p>" + esc(list(ask.map(function (a) { return a.learner + " (" + when(a.at) + ")"; }))) + "." + (g.length ? " Given by " + esc(list(g)) + "." : "") + "</p>" : "") +
      (settled ? "<h3>How it was settled</h3><p>" + (why(f) ? esc(why(f)) + "<br>" : "") + "Tier " + esc(tierWords(f)) + ".<br>" + esc(followUp(f)) + ".</p>" : "") +
      "<h3>Sources</h3>" + sourcesHTML(f) +
      ((f.events || []).length ? '<h3>History</h3><ul class="wa-hist">' + f.events.map(function (e) { return "<li>" + esc(when(e.at)) + ", " + esc(histLine(e)) + "</li>"; }).join("") + "</ul>" : "");
  }
  /* The side panel of a settled ticket decision. Nothing in it can be pressed: a decision has no undo. */
  function settledTalk(c) {
    var t = S.convo["done:" + c.id];
    return talkHTML(t, c.learner, dated) + (t && !t.err && c.emailed && !t.sent ? '<p class="wa-empty">The email that was sent is no longer on file.</p>' : "");
  }
  function settledHTML(c) {
    var links = (c.links || []).filter(function (l) { return safeUrl(l.url); });
    return '<p class="muted">Only trainers see this.</p>' +
      "<h3>What was chosen</h3><p><b>" + esc(c.chose || "The choice wasn’t saved.") + "</b></p>" + (c.did ? "<p>" + esc(c.did) + "</p>" : "") + '<p class="muted">' + esc(decidedBy(c)) + "</p>" +
      "<h3>The question</h3><p>" + esc(c.why) + "</p>" + twoHTML(c) +
      (c.details || []).map(function (d) { return "<h3>" + esc(d.label) + "</h3>" + (d.text ? "<p>" + esc(d.text) + "</p>" : '<p class="dc-none">' + esc(d.missing || "Not saved.") + "</p>"); }).join("") +
      "<h3>The emails</h3><div data-fa-talk>" + settledTalk(c) + "</div>" +
      (links.length ? '<h3>Links</h3><ul class="dc-links">' + links.map(function (l) { return '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + "</a></li>"; }).join("") + "</ul>" : "");
  }
  function settledRow(c) {
    return '<li class="wa-row" data-status="ticket"' + openAttr(c) + '><h3 class="wa-topic">' + esc(c.title) + "</h3>" +
      '<p class="wa-val">' + esc(c.chose || "The choice wasn’t saved.") + '</p><span class="wst">Ticket</span>' +
      '<p class="wa-who">' + esc(c.learner + ", " + c.ticket) + " <span>" + esc(decidedBy(c)) + "</span></p>" +
      '<button type="button" class="linkish wa-conv" data-fa-convo="' + esc(c.id) + '" aria-expanded="' + (S.open === c.id) + '" aria-controls="fa-sheet">Show details<span class="sr-only">: ' + esc(c.title) + "</span></button></li>";
  }
  function convoBtn(f) {
    var n = askerNames(f).length, open = S.open === f.id;
    return '<button type="button" class="linkish wa-conv" data-fa-convo="' + esc(f.id) + '" aria-expanded="' + open + '" aria-controls="fa-sheet">Show ' + (n ? "conversation" : "history") +
      '<span class="sr-only">: ' + esc(f.label) + "</span>" + "</button>";
  }
  function openAttr(f) { return S.open === f.id ? " data-open" : ""; }

  function btn(act, f, label) { return '<button type="button" class="btn btn-quiet btn-sm" data-fa-act="' + act + '" data-fa-id="' + esc(f.id) + '">' + esc(label) + '<span class="sr-only">: ' + esc(f.label) + "</span></button>"; }

  /* Two answers as runs of text, { t, on }: on for the words the other answer doesn't have. Joined again they are the
     answers, character for character. Two sentences with next to nothing in common get no marks: they would be all marks. Two short answers that mostly differ are marked whole. */
  function diff(a, b) {
    var A = String(a || "").match(/\s+|\S+/g) || [], B = String(b || "").match(/\s+|\S+/g) || [];
    function words(T) { var o = []; T.forEach(function (t, i) { if (/\S/.test(t)) o.push({ i: i, k: t.toLowerCase().replace(/^[^\w%$]+|[^\w%$]+$/g, "") || t }); }); return o; }
    var x = words(A), y = words(B), L = [], i, j, same = [{}, {}], n = 0;
    for (i = x.length; i >= 0; i--) { L[i] = []; for (j = y.length; j >= 0; j--) L[i][j] = i === x.length || j === y.length ? 0 : x[i].k === y[j].k ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); }
    for (i = 0, j = 0; i < x.length && j < y.length;) { if (x[i].k === y[j].k) { same[0][x[i++].i] = same[1][y[j++].i] = 1; n++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
    var most = Math.max(x.length, y.length), few = n / (most || 1), all = most <= 4 && few < 0.5, quiet = !all && few < 0.25;
    return [A, B].map(function (T, side) {
      var out = [];
      T.forEach(function (t, k) {
        var gap = !/\S/.test(t), on = all || !quiet && (gap ? k > 0 && k < T.length - 1 && !same[side][k - 1] && !same[side][k + 1] : !same[side][k]);
        if (out.length && out[out.length - 1].on === on) out[out.length - 1].t += t; else out.push({ t: t, on: on });
      });
      return out;
    });
  }
  function runs(parts) { return parts.map(function (p) { return p.on ? "<mark>" + esc(p.t) + "</mark>" : esc(p.t); }).join(""); }

  function people(names) { return names.length > 3 ? names[0] + " and " + (names.length - 1) + " others" : list(names); }
  function stop(t) { t = String(t || "").trim(); return t && !/[.!?]$/.test(t) ? t + "." : t; }
  function short(v) { return String(v || "").length <= 24; }
  // A figure as a card, in the same shape the service sends its own questions in.
  function figureCard(f) {
    var names = askerNames(f), g = givers(f), n = names.length, keep = short(f.value), use = f.proposed && short(f.proposed);
    return {
      id: f.id, f: f, title: f.question || f.label, at: f.createdAt, learner: n ? names[0] : "",
      why: (n ? people(names) + " asked" + (g.length ? " " + list(g) : "") + ". " : "") + stop(f.reason || "Research couldn’t settle it"),
      sides: [{ label: n ? "Learners were told" : "Working answer", text: f.value }, { label: "Research found", text: f.proposed, missing: "No figure was found." }],
      choices: [
        { act: "keep", label: keep ? "Keep " + f.value : "Keep this answer", does: "It becomes official. No email: learners already have it." },
        f.proposed ? { act: "use", label: use ? "Use " + f.proposed : "Use what research found", does: "It becomes official. You read the correction first" + (n ? ", then it goes to " + plural(n, "learner", "learners") + "." : ".") }
          : { act: "edit", label: "Use another one", does: "You type it and read the correction first" + (n ? ", then it goes to " + plural(n, "learner", "learners") + "." : ".") }]
    };
  }
  function needCards() {
    return cohortFacts().filter(function (f) { return f.needsCall; }).map(figureCard).concat(ofCohort((S.data && S.data.cards) || []))
      .sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
  }
  function cardById(id) { return needCards().filter(function (c) { return c.id === id; })[0] || null; }

  function sideHTML(x, parts) {
    return "<div><dt>" + esc(x.label) + "</dt><dd>" + (x.text ? '<span class="dc-said">' + runs(parts) + "</span>" + (x.note ? ' <span class="dc-note">' + esc(x.note) + "</span>" : "")
      : '<span class="dc-none">' + esc(x.missing || "Not saved.") + "</span>") + "</dd></div>";
  }
  function choiceBtn(c, x) {
    return '<button type="button" class="btn btn-quiet" ' + (x.act ? 'data-fa-act="' + esc(x.act) + '" data-fa-id="' : 'data-fa-choice="' + esc(x.id) + '" data-fa-of="') + esc(c.id) + '">' + esc(x.label) + "</button>";
  }
  function moreHTML(c) {
    var f = c.f, also = f ? (f.askers || []).slice(1) : [], links = (c.links || []).filter(function (l) { return safeUrl(l.url); });
    return '<section><h4>What was asked and answered</h4><div data-fa-talk="' + esc(c.id) + '">' + (f && !(f.askers || []).length ? '<p class="dc-none">No conversation was saved.</p>' : talkHTML(S.convo[c.id], c.learner)) + "</div>" +
        (also.length ? "<p>Also asked by " + esc(list(also.map(function (a) { return a.learner + " (" + when(a.at) + ")"; }))) + ".</p>" : "") + "</section>" +
      '<div class="dc-rest"><section><h4>What each choice does</h4><dl class="dc-does">' + c.choices.map(function (x) { return "<div><dt>" + esc(x.label) + "</dt><dd>" + esc(x.does) + "</dd></div>"; }).join("") + "</dl></section>" +
      (c.details || []).map(function (d) { return "<section><h4>" + esc(d.label) + "</h4>" + (d.text ? "<p>" + esc(d.text) + "</p>" : '<p class="dc-none">' + esc(d.missing || "Not saved.") + "</p>") + "</section>"; }).join("") +
      (links.length ? '<section><h4>Links</h4><ul class="dc-links">' + links.map(function (l) { return '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + "</a></li>"; }).join("") + "</ul></section>" : "") +
      (f ? "<section><h4>Sources</h4>" + sourcesHTML(f) + "</section>" +
        ((f.events || []).length ? '<section><h4>History</h4><ul class="wa-hist">' + f.events.map(function (e) { return "<li>" + esc(when(e.at)) + ", " + esc(histLine(e)) + "</li>"; }).join("") + "</ul></section>" : "") +
        '<div class="dc-own"><button type="button" class="btn btn-outline" data-fa-act="edit" data-fa-id="' + esc(f.id) + '">Edit the figure</button><button type="button" class="btn btn-outline" data-fa-act="remove" data-fa-id="' + esc(f.id) + '">Remove it</button></div>' : "") + "</div>";
  }
  function twoHTML(c) {
    var parts = c.sides[0].text && c.sides[1].text ? diff(c.sides[0].text, c.sides[1].text) : c.sides.map(function (x) { return [{ t: x.text || "", on: false }]; });
    return '<dl class="dc-two">' + sideHTML(c.sides[0], parts[0]) + sideHTML(c.sides[1], parts[1]) + "</dl>";
  }
  function needCard(c, i) {
    var open = !!S.cards[c.id];
    return '<li class="dc" data-fa-card="' + esc(c.id) + '"' + (open ? " data-open" : "") + '><div class="dc-top"><div class="dc-ask">' +
      '<h3><button type="button" data-fa-more aria-expanded="' + open + '" aria-controls="fa-more-' + i + '"><span>' + esc(c.title) + "</span>" + ICON_MORE + "</button></h3>" +
      '<p class="dc-why">' + esc(c.why) + "</p></div>" + twoHTML(c) +
      '<div class="dc-acts">' + c.choices.map(function (x) { return choiceBtn(c, x); }).join("") + "</div></div>" +
      '<div class="dc-x" id="fa-more-' + i + '"' + (open ? "" : " hidden") + ">" + moreHTML(c) + "</div></li>";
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
    var need = needCards(), part = S.data.cardsFailed;
    var rest = facts.filter(function (f) { return !f.needsCall; });
    setTabCount(need.length);
    var done = settled(), counts = { all: rest.length + done.length, ticket: done.length, confirmed: 0, official: 0, removed: 0 };
    rest.forEach(function (f) { if (counts[f.status] != null) counts[f.status]++; });
    var order = { official: 0, confirmed: 1, assumed: 2, removed: 3 };
    var shown = rest.filter(function (f) { return S.filter === "all" || f.status === S.filter; })
      .sort(function (a, b) { return (order[a.status] || 0) - (order[b.status] || 0) || (b.updatedAt || 0) - (a.updatedAt || 0); });
    var lines = (S.filter === "all" || S.filter === "ticket" ? done.map(settledRow) : []).concat(shown.map(row));
    var F = [["all", "All"]].concat(done.length || S.filter === "ticket" ? [["ticket", "Tickets"]] : [], [["confirmed", "Confirmed"], ["official", "Official"], ["removed", "Removed"]]);
    box.innerHTML = runLine() +
      '<section class="wa-sec" aria-labelledby="fa-need-h">' +
        '<h2 class="sec-h" id="fa-need-h" tabindex="-1">Needs your call <span class="muted num">' + (need.length || "") + "</span></h2>" +
        (part ? '<p class="tr-err" role="alert">Some questions and settled tickets couldn’t be loaded. Reload the page to try again.</p>' : "") +
        (need.length ? '<p class="wa-intro">Learners keep the answer they have until you decide, and nothing is emailed before you do.</p>' +
          '<ul class="dc-list">' + need.map(needCard).join("") + "</ul>"
          : part ? "" : '<p class="wa-empty">Nothing waits on you.</p>') +
      "</section>" +
      '<section class="wa-sec" aria-labelledby="fa-set-h">' +
        '<div class="wa-tools"><h2 class="sec-h" id="fa-set-h">Settled</h2>' +
          '<div class="switcher" role="group" aria-label="Show">' + F.map(function (x) {
            return '<button type="button" data-fa-filter="' + x[0] + '" aria-pressed="' + (S.filter === x[0]) + '">' + x[1] + ' <span class="num">' + counts[x[0]] + "</span></button>";
          }).join("") + "</div></div>" +
        '<ul class="wa-list">' + (lines.length ? lines.join("") : '<li class="wa-row"><p class="wa-empty">None yet.</p></li>') + "</ul>" +
      "</section>";
    need.forEach(function (c) { if (S.cards[c.id] && S.convo[c.id] === undefined) readCard(c); });
    if (S.open) { var f = openable(S.open); if (f && (facts.indexOf(f) > -1 || done.indexOf(f) > -1)) drawSheet(f); else closeSheet(true); }
  }

  function load() {
    var seq = ++S.seq;
    return S.api("/trainer/leads/facts").then(function (r) {
      if (seq !== S.seq) return;
      if (r && r.ok) { S.data = r.data; S.err = ""; }
      else S.err = r && r.status === 403 ? "Your trainer session has expired. Sign in again to see decisions." : r && r.status === 404 ? "Decisions aren’t on the server yet." : "Decisions couldn’t be loaded. Reload the page to try again.";
      render();
    }, function () { if (seq === S.seq) { S.err = "Decisions couldn’t be loaded. Check your connection and reload."; render(); } });
  }
  // Read once, when it is opened. put: what to do with it when it arrives.
  function readTalk(id, path, put) {
    if (S.convo[id] && !S.convo[id].err) return;
    var kept = S.convo;
    kept[id] = null;
    function done(v) { kept[id] = v; put(); }
    S.api(path).then(function (r) {
      done(r && r.ok ? r.data : { err: "The conversation couldn’t be loaded." });
    }, function () { done({ err: "The conversation couldn’t be loaded." }); });
  }
  var FACT_TALK = "/trainer/leads/fact/conversation?asker=";
  function readConvo(f) {
    if (!(f.askers || []).length) return;
    readTalk(f.id, FACT_TALK + encodeURIComponent(f.askers[0].asker), function () {
      var d = S.open === f.id && S.sheet.querySelector("[data-fa-talk]");
      if (d) d.innerHTML = convoHTML(f);
    });
  }
  function flagTalk(id) { return "/trainer/leads/flag/conversation?id=" + encodeURIComponent(id); }
  function readSettled(c) {
    readTalk("done:" + c.id, flagTalk(c.id), function () {
      var d = S.open === c.id && S.sheet.querySelector("[data-fa-talk]");
      if (d) d.innerHTML = settledTalk(c);
    });
  }
  function readCard(c) {
    if (c.f && !(c.f.askers || []).length) return;
    readTalk(c.id, c.f ? FACT_TALK + encodeURIComponent(c.f.askers[0].asker) : flagTalk(c.id), function () {
      var li = cardEl(c.id), d = li && li.querySelector("[data-fa-talk]");
      if (d) d.innerHTML = talkHTML(S.convo[c.id], c.learner);
    });
  }
  function cardEl(id) { var all = S.el.querySelectorAll("[data-fa-card]"); for (var i = 0; i < all.length; i++) if (all[i].getAttribute("data-fa-card") === id) return all[i]; return null; }
  function toggleCard(li) {
    var c = cardById(li.getAttribute("data-fa-card")); if (!c) return;
    var on = !S.cards[c.id], x = li.querySelector(".dc-x");
    if (on) S.cards[c.id] = true; else delete S.cards[c.id];
    li.querySelector("[data-fa-more]").setAttribute("aria-expanded", String(on));
    if (on) li.setAttribute("data-open", ""); else li.removeAttribute("data-open");
    x.hidden = !on;
    if (on) { if (S.convo[c.id] && S.convo[c.id].err) x.querySelector("[data-fa-talk]").innerHTML = talkHTML(null); readCard(c); }
  }
  function openable(id) { return byId(id) || settledById(id); }
  function drawSheet(f) {
    var ticket = !!f.decidedAt;
    S.sheet.querySelector("h2").textContent = ticket ? f.title : f.label;
    if (ticket) readSettled(f); else readConvo(f);
    S.sheet.querySelector("[data-fa-sheet-body]").innerHTML = ticket ? settledHTML(f) : sheetHTML(f);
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

  // The card that was decided is gone after the next read, so the focus moves to the one now in its place, or the heading.
  function next(id) {
    var at = needCards().map(function (c) { return c.id; }).indexOf(id);
    return load().then(function () {
      if (at < 0 || cardById(id)) return;
      var all = S.el.querySelectorAll("[data-fa-more]"), to = all[Math.min(at, all.length - 1)] || S.el.querySelector("#fa-need-h");
      if (to && to.focus) to.focus({ preventScroll: true });
    });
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
    if (c.card) return { choice: c.choice.id };
    if (c.mode === "remove") return { action: "remove" };
    var v = String(q("[data-fa-val]").value || "").trim();
    if (!v || v === c.f.value) return null;
    return c.f.proposed && v === c.f.proposed ? { action: "use_research" } : { action: "edit", value: v };
  }
  // An email the way its reader sees it in the inbox (next/client-lead.js): subject, sender, who it's to, the message.
  function mailHTML(d, i) {
    return '<article class="wa-mail"><h2 id="fa-mail-' + i + '">' + esc(d.channel === "email" ? d.subject || "No subject" : "Chat message") + "</h2>" +
      '<div class="wa-mail-h"><span class="wa-av" aria-hidden="true">' + esc(initials(d.from)) + "</span><p><b>" + esc(d.from) + "</b><span>To " + esc(d.to) + "</span></p>" +
      '<span data-fa-state>' + (d.ok ? "Not sent yet" : "Won’t be sent") + "</span></div>" +
      '<p class="wa-body">' + esc(d.body) + "</p>" +
      (d.ok ? "" : '<p class="tr-err">This one didn’t pass the checks, so it won’t be sent.</p>') + "</article>";
  }
  function draftsHTML(c, drafts) {
    if (!drafts.length) return '<p class="wa-empty">No learner was told this figure, so no email goes out.</p>';
    var names = c.card ? {} : namesById(c.f), from = c.card ? c.card.from : givers(c.f)[0];
    return drafts.map(function (d, i) {
      return mailHTML({ channel: d.channel, subject: d.subject, body: d.body, ok: d.ok, from: d.from || from || "The stakeholder", to: d.to || names[d.learner] || "A learner" }, i);
    }).join("");
  }
  // One short line beside the buttons: what the press does besides the email. Nothing when it can't be pressed.
  function sending(words) { var p = q("[data-fa-sending]"); p.textContent = words || ""; p.hidden = !words; }
  function named(id) { S.dlg.setAttribute("aria-labelledby", id); }
  function figureEffect(c, value, n) {
    return (n ? "Sending also " : "This ") + (c.mode === "remove" ? "removes “" + c.f.label + "”. It stays on file." : "makes " + value + " official.");
  }
  function route(c) { return c.card ? "/trainer/leads/flags/decide" : "/trainer/leads/facts/action"; }
  function asked(c, a) { var b = { id: c.card ? c.card.id : c.f.id }; if (a.choice) b.choice = a.choice; if (a.action) b.action = a.action; if (a.value != null) b.value = a.value; return b; }
  var pv = null;
  function preview() {
    var c = S.cur; if (!c) return;
    var a = actionFor(), send = q("[data-fa-send]"), out = q("[data-fa-drafts]"), err = q("[data-fa-err]");
    c.ready = null; send.disabled = true; err.textContent = "";
    sending(c.card ? c.choice.sending || c.choice.does : ""); named(c.card ? "fa-dr-h" : "fa-val-l");
    if (!a) { out.innerHTML = '<p class="wa-empty">Type the new figure to see the correction.</p>'; return; }
    out.innerHTML = '<p class="muted">' + (c.card ? "Drafting the email…" : "Drafting the correction…") + "</p>";
    var key = JSON.stringify(a), what = c.card ? "The email" : "The correction";
    S.api(route(c), { method: "POST", body: JSON.stringify(asked(c, a)) }).then(function (r) {
      if (S.cur !== c || JSON.stringify(actionFor()) !== key) return;
      if (!(r && r.ok)) { out.innerHTML = ""; err.textContent = r && r.data && r.data.error === "bad_value" ? "That figure can’t be used. Keep it short and plain." : r && r.status === 404 && c.card ? "This one is already settled. Close this and reload." : what + " couldn’t be drafted. Try again."; return; }
      var drafts = r.data.drafts || [];
      out.innerHTML = draftsHTML(c, drafts);
      c.ready = { a: a, body: c.card && drafts[0] ? drafts[0].body : null };
      if (drafts.length) named("fa-mail-0");
      if (c.card) { send.disabled = !(drafts[0] && drafts[0].ok); if (send.disabled) sending(""); return; }
      var n = drafts.filter(function (d) { return d.ok; }).length, remove = c.mode === "remove";
      send.disabled = false;
      send.textContent = n ? (remove ? "Send and remove" : "Send " + plural(n, "correction", "corrections")) : remove ? "Remove it" : "Make it official";
      sending(figureEffect(c, r.data.value, n));
    }, function () { if (S.cur === c) err.textContent = what + " couldn’t be drafted. Check your connection."; });
  }
  function showDialog(send, focus) {
    q("[data-fa-send]").textContent = send;
    if (!S.dlg.open && S.dlg.showModal) S.dlg.showModal(); else S.dlg.open = true;
    if (focus && focus.focus) focus.focus();
  }
  function showDraft(send, focus) { showDialog(send, focus); preview(); }
  // The heading and the line under it belong to a choice without an email. An email's heading is its subject.
  function heading(title, lede) {
    q("[data-fa-h]").textContent = title; q("[data-fa-lede]").textContent = lede || "";
    q("[data-fa-h]").hidden = q("[data-fa-lede]").hidden = !lede;
  }
  // A choice with an email shows the email. One that can't be undone shows both answers once more. Neither is saved here.
  function openChoice(card, choice, invoker) {
    if (!S.dlg) return;
    S.cur = { card: card, choice: choice, invoker: invoker };
    q("[data-fa-valwrap]").hidden = true;
    heading(choice.label, choice.email ? "" : choice.does);
    if (choice.email) return showDraft(choice.send || "Send this email", q("[data-fa-cancel]"));
    sending(""); named("fa-dr-h");
    q("[data-fa-drafts]").innerHTML = '<p class="wa-about">' + esc(card.title) + "</p>" + twoHTML(card);
    q("[data-fa-err]").textContent = "";
    S.cur.ready = { a: actionFor() };
    q("[data-fa-send]").disabled = false;
    showDialog(choice.label, q("[data-fa-cancel]"));
  }
  function openDraft(f, mode, invoker) {
    if (!S.dlg) return;
    S.cur = { f: f, mode: mode, invoker: invoker };
    heading("", "");
    q("[data-fa-val-l]").textContent = f.label;
    q("[data-fa-told]").textContent = (askerNames(f).length ? "Learners were told " : "Working answer: ") + stop(f.value);
    q("[data-fa-valwrap]").hidden = mode === "remove";
    q("[data-fa-val]").value = mode === "use" ? f.proposed || "" : mode === "edit" ? f.value : "";
    showDraft(mode === "remove" ? "Send and remove" : "Send correction", mode === "remove" ? q("[data-fa-cancel]") : q("[data-fa-val]"));
  }
  function closeDraft() {
    var c = S.cur; S.cur = null;
    if (S.dlg && S.dlg.open) { if (S.dlg.close) S.dlg.close(); else S.dlg.open = false; }
    if (c && c.invoker && c.invoker.isConnected !== false && c.invoker.focus) c.invoker.focus();
    if (c && c.late) next(c.card.id);
  }
  // Why a choice wasn't saved, from the service when it says.
  function lateWords(r) { return (r.data.error === "decided" && r.data.message) || "Another trainer settled this one first. Nothing was sent."; }
  function send() {
    var c = S.cur; if (!c || !c.ready || q("[data-fa-send]").disabled) return;
    var a = c.ready.a, body = asked(c, a);
    body.confirm = true;
    if (c.card && c.choice.email) body.body = c.ready.body;
    q("[data-fa-send]").disabled = true;
    return S.api(route(c), { method: "POST", body: JSON.stringify(body) }).then(function (r) {
      if (!(r && r.ok)) {
        var e = (r && r.data && r.data.error) || "";
        c.late = !!c.card && (e === "decided" || e === "not_found");
        q("[data-fa-err]").textContent = c.late ? lateWords(r) : c.card && e === "changed" ? "The email changed since you read it. Nothing was sent. Cancel and open it again." : "It wasn’t saved, and nothing was sent. Try again.";
        q("[data-fa-send]").disabled = !!c.card && /^(decided|not_found|changed)$/.test(e);
        return;
      }
      if (c.card) { toast(c.choice.done || (c.choice.email ? "The email went to " + c.card.learner + "." : "Saved. Nothing was sent.")); closeDraft(); return next(c.card.id); }
      var sent = Number(r.data.sent) || 0, held = Number(r.data.held) || 0, label = c.f.label;
      var tail = (sent ? " The correction went to " + plural(sent, "learner", "learners") + "." : " No email: no one needed a correction.") + (held ? " " + held + " held back by the checks." : "");
      toast(a.action === "remove" ? label + " removed." + tail : label + " is now " + r.data.value + "." + tail);
      S.convo = {}; closeDraft(); return next(c.f.id);
    }, function () { q("[data-fa-err]").textContent = c.card ? "No answer came back, so it may have been " + (c.choice.email ? "sent" : "saved") + ". Reload before you try again." : "It wasn’t saved. Check your connection."; if (!c.card) q("[data-fa-send]").disabled = false; });
  }
  // One press, one request: a second press on the same card waits for the first answer.
  function once(id, go) {
    if (S.busy[id]) return;
    S.busy[id] = true;
    function off() { delete S.busy[id]; }
    go().then(off, off);
  }
  function leave(c, x) {
    once(c.id, function () {
      return S.api("/trainer/leads/flags/decide", { method: "POST", body: JSON.stringify({ id: c.id, choice: x.id }) }).then(function (r) {
        var gone = r && r.data && /^(decided|not_found)$/.test(r.data.error || "");
        if (!(r && r.ok) && !gone) { toast("That didn’t save. Try again."); return; }
        toast(gone ? lateWords(r) : "Saved. Nothing was sent.");
        return next(c.id);
      }, function () { toast("That didn’t save. Check your connection."); });
    });
  }
  function quick(f, action) { once(f.id, function () {
    return S.api("/trainer/leads/facts/action", { method: "POST", body: JSON.stringify({ id: f.id, action: action }) }).then(function (r) {
      if (!(r && r.ok)) { toast("That didn’t save. Try again."); return; }
      toast(action === "keep" ? f.label + " stays " + f.value + " and is official. No email: learners already have it." : f.label + " is official. No email: the value didn’t change.");
      return next(f.id);
    }, function () { toast("That didn’t save. Check your connection."); });
  }); }

  function dialogHTML() {
    return '<dialog class="dk-dlg wa-dlg" data-fa-dlg aria-labelledby="fa-dr-h"><form class="dk-dlg-in" method="dialog" data-fa-form><div class="wa-read">' +
      '<h2 id="fa-dr-h" data-fa-h></h2><p class="wa-lede" data-fa-lede></p>' +
      '<label class="fl" data-fa-valwrap><span id="fa-val-l" data-fa-val-l></span> <span class="wa-told" data-fa-told></span><input type="text" data-fa-val autocomplete="off" maxlength="60"></label>' +
      '<div data-fa-drafts></div></div>' +
      '<div class="wa-foot"><p class="tr-err" role="alert" data-fa-err></p>' +
      '<div class="dlg-acts"><p class="wa-sending" aria-live="polite" data-fa-sending></p><button type="button" class="btn btn-quiet" data-fa-cancel>Cancel</button><button type="submit" class="btn btn-primary" data-fa-send disabled></button></div></div>' +
      "</form></dialog>";
  }

  // Words being selected in a card are for copying, not a press.
  function picking() { var s = typeof root.getSelection === "function" && root.getSelection(); return !!s && String(s).length > 0; }
  function onClick(e) {
    var b = e.target && e.target.closest ? e.target.closest("button") : null, li = e.target && e.target.closest ? e.target.closest("[data-fa-card]") : null;
    if (!S.el) return;
    if (li && (b ? b.hasAttribute("data-fa-more") : !e.target.closest("a, .dc-x") && !picking())) { toggleCard(li); return; }
    if (!b) return;
    var pick = b.getAttribute("data-fa-choice"), of = pick && cardById(b.getAttribute("data-fa-of"));
    if (of) {
      var x = of.choices.filter(function (y) { return y.id === pick; })[0];
      if (x) { if (x.email || x.confirm) openChoice(of, x, b); else leave(of, x); }
      return;
    }
    var id = b.getAttribute("data-fa-convo"), about = id && openable(id);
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
    _test: { S: S, tierWords: tierWords, was: was, followUp: followUp, diff: diff, when: when, cohortFacts: cohortFacts, preview: preview, send: send, onClick: onClick }
  };
})(typeof window !== "undefined" ? window : this);
