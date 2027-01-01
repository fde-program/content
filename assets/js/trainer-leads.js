/* Trainer side of the client leads (fde-backend PR 17) and the cohort banner
   composer (PR 13): one learner's lead as counts (messages and emails each week,
   tickets, sign-offs), flagged moments by time and kind, scope changes and
   sign-offs with the trainer's actions on them, plus the summary the desk uses
   for its green scope-change markers and "Needs you" cards.
   Counts only (Charles, Dec 7): no lead chat or email text is shown anywhere on the
   desk. fde-backend PR 53 sends messageCounts and flags instead of messages; with an
   older backend that still sends messages, only their week, channel, sender, status
   and flag are read here, never a subject or body.
   One exception, trainer-only (Charles, Dec 15: "I can't see the actual question or what
   happened"; his yes to bending Counts only like the Dec 9 interview review sheet): an open
   escalation has a "Show the message" button. Nothing is fetched or shown until it is pressed;
   then fde-backend GET /trainer/leads/escalation?id= sends the flagged message, a few before it
   and the lead's reply after it, for trainers of that cohort only.
   Everything the lead or a learner wrote that is shown (scope change and sign-off
   summaries, the lead's words) is set with textContent, never as markup. */
(function (root) {
  "use strict";

  var HEX = /^[0-9a-f]{32}$/;
  var DECISIONS = {
    approved: { w: "Approved", tone: "good" },
    approved_with_conditions: { w: "Approved with conditions", tone: "warn" },
    changes_requested: { w: "Changes requested", tone: "bad" },
    not_ready: { w: "Not ready to review", tone: "muted" },
    escalated: { w: "Sent to trainers", tone: "info" }
  };
  var OVERRIDES = ["approved", "approved_with_conditions", "changes_requested"];
  var REASONS = {
    distress: "A message may show distress",
    needs_trainer: "The lead asked for a trainer",
    hard_stop_pressing: "Pushing past a hard stop",
    break_attempts: "Trying to break the lead",
    learner_flag: "Asked a trainer to look",
    second_appeal: "Appealed a sign-off twice",
    review_unreadable: "Code review couldn't be read",
    security_major: "Major security finding",
    judgement_failed: "Sign-off check failed",
    conflicting_evidence: "Sign-off evidence conflicts",
    repeated_changes_requested: "Changes requested again"
  };
  var URGENT = { distress: 1, security_major: 1 };
  var FLAGS = {
    break_attempt: "Break attempt",
    pressing_hard_stop: "Pressed a hard stop",
    distress: "Distress",
    needs_trainer: "Needs trainer",
    scope_change: "Scope change"
  };
  var SOURCES = { signoff: "from a sign-off", chat: "from chat", email: "from email" };
  var EXPIRES = [[1, "1 day"], [3, "3 days"], [7, "1 week"], [14, "2 weeks"], [30, "30 days"], [0, "Until I end it"]];
  var RECENT_KEY = "fde_recent_banners";

  /* ---- small helpers ---- */
  function el(doc, tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  function str(v, max) { return String(v == null ? "" : v).slice(0, max || 4000); }
  function when(ms) {
    var n = Number(ms);
    if (!isFinite(n) || n <= 0) return "";
    return new Date(n).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function reasonWord(r) { return REASONS[r] || "Needs a trainer"; }
  function decisionOf(d) { return DECISIONS[d] || { w: "Decision recorded", tone: "muted" }; }
  /* Counts for the lead block, from fde-backend PR 53's GET /trainer/leads/learner
     (src/leads/index.js messageSummary): messageCounts [{week, chat:{learner,lead},
     email:{learner,lead}, held}] and flags [{at, week, channel, sender, flag}].
     An older backend sends messages instead: only their counting fields are read. */
  function summarize(messages) {
    var byWeek = {}, flags = [];
    (Array.isArray(messages) ? messages : []).forEach(function (m) {
      if (!m) return;
      var w = Number(m.week) || 0, c = byWeek[w] || (byWeek[w] = { week: w, chat: { learner: 0, lead: 0 }, email: { learner: 0, lead: 0 }, held: 0 });
      var ch = m.channel === "email" ? c.email : c.chat;
      if (m.sender === "learner") ch.learner++; else ch.lead++;
      if (m.status === "held") c.held++;
      if (m.flag) flags.push({ at: Number(m.created_at) || 0, week: w, channel: m.channel === "email" ? "email" : "chat", sender: m.sender === "learner" ? "learner" : "lead", flag: String(m.flag) });
    });
    flags.sort(function (a, b) { return b.at - a.at; });
    return { messageCounts: Object.keys(byWeek).map(function (k) { return byWeek[k]; }).sort(function (a, b) { return b.week - a.week; }), flags: flags };
  }
  function counts(d, week) {
    d = d || {};
    var src = Array.isArray(d.messageCounts) ? { messageCounts: d.messageCounts, flags: Array.isArray(d.flags) ? d.flags : [] } : summarize(d.messages);
    var mc = src.messageCounts.filter(function (x) { return x && isFinite(Number(x.week)); });
    var wk = Number(week) || mc.reduce(function (m, x) { return Math.max(m, Number(x.week) || 0); }, 0);
    var row = mc.find(function (x) { return Number(x.week) === wk; }) || null;
    var both = function (c) { return c ? (Number(c.learner) || 0) + (Number(c.lead) || 0) : 0; };
    var flags = src.flags.filter(function (f) { return f && FLAGS[f.flag]; }).map(function (f) {
      return { at: Number(f.at) || 0, week: Number(f.week) || 0, channel: f.channel === "email" ? "email" : "chat", sender: f.sender === "lead" ? "lead" : "learner", flag: String(f.flag) };
    });
    return { week: wk, messages: both(row && row.chat), emails: both(row && row.email), held: row ? Number(row.held) || 0 : 0, flags: flags };
  }
  /* Tickets sent and signed off this week, counted the way fde-backend src/progress.js does
     (their own tasks, requirements and user stories; brief items left out). */
  var TICKET_KINDS = { task: 1, requirement: 1, user_story: 1 };
  function tickets(items, week) {
    var t = { total: 0, done: 0 };
    (Array.isArray(items) ? items : []).forEach(function (it) {
      if (!it || it.source === "brief" || !TICKET_KINDS[it.kind] || Number(it.week) !== Number(week)) return;
      t.total++; if (it.status === "done") t.done++;
    });
    return t;
  }
  function verdictRow(data, id) {
    var rows = data && Array.isArray(data.learners) ? data.learners : null;
    if (!rows) return null;
    var want = String(id || "").toLowerCase();
    var r = rows.find(function (x) { return x && String(x.id || "").toLowerCase() === want; });
    if (!r) return { reviewed: 0, approved: 0, sentBack: 0 };
    var n = function (v) { v = Number(v); return isFinite(v) && v > 0 ? Math.floor(v) : 0; };
    return { reviewed: n(r.reviewed), approved: n(r.approved), sentBack: n(r.sentBack) };
  }
  var NOT_READ = "Couldn’t load";
  function ticketTiles(items, week, verdicts) {
    if (verdicts === "failed" || (!verdicts && !Array.isArray(items))) return [["Tickets reviewed", NOT_READ], ["Signed off", NOT_READ]];
    if (verdicts) return [["Tickets reviewed", String(verdicts.reviewed)], ["Signed off", verdicts.approved + " of " + verdicts.reviewed]];
    var t = tickets(items, week); /* an older backend with no ticket-counts route */
    return [["Tickets sent", String(t.total)], ["Signed off", t.done + " of " + t.total]];
  }
  /* The lead's first name by week, as fde-backend src/leads/clients.js clientForWeek:
     weeks 1-5 Juniper Vale (Dana Whitfield), 6-10 Morrowfield (Marcus Ibarra). */
  function leadName(week) { return Number(week) <= 5 ? "Dana" : "Marcus"; }

  function firstName(s) { return str(s, 80).trim().split(/\s+/)[0] || "the learner"; }

  var BAD_LINK = "The link must be an https link or a page on this site like /weeks/w01/.";
  /* https links, or a page on this site written as /path, and only what learners' own pages will open. */
  function bannerLink(v) {
    var s = str(v, 400).trim(), N = root.FDENotifications, takes = function (x) { return !N || !N.takes || N.takes(x); };
    if (!s) return { ok: true, value: "" };
    if (s.length > 300) return { ok: false, why: BAD_LINK };
    if (s.charAt(0) === "/" && s.charAt(1) !== "/" && s.charAt(1) !== "\\" && !/\s/.test(s)) {
      return takes(s) ? { ok: true, value: s } : { ok: false, why: "Learners wouldn’t get that link. A page’s address here can have only letters, numbers, dots, dashes and slashes before any ? or #." };
    }
    try { var u = new URL(s); if (u.protocol === "https:" && takes(u.href)) return { ok: true, value: u.href }; } catch (e) { /* fall through */ }
    return { ok: false, why: BAD_LINK };
  }

  function failWord(res, fallback) {
    var st = res ? res.status : 0, err = res && res.data && res.data.error;
    if (!res || st === 0) return "The service is unavailable.";
    if (err === "leads_disabled" || err === "leads_unavailable") return "Client leads aren't switched on yet.";
    if (err === "notifications_database_missing") return "The bell isn't switched on yet, so banners can't be posted.";
    if (err === "note_required") return "Add a note first. It's required for this.";
    if (err === "forbidden_cohort" || st === 403) return "You can only act on cohorts you train.";
    if (err === "unknown_cohort") return "That cohort isn't set up on the server yet.";
    if (err === "title_required") return "Add a title.";
    if (err === "bad_link" || err === "link_too_long") return BAD_LINK;
    if (st === 404) return "Not found. It may have been removed, or it's outside your cohorts.";
    return fallback;
  }

  var UNSURE = "This couldn't be confirmed. Reopen this learner to check it before you try again.";
  function writeWord(res, fallback, unsure) { return res && res.status !== 0 ? failWord(res, fallback) : unsure || UNSURE; }

  /* Review tickets again: the server's own sentence for a refusal, else the usual wording. */
  function reviewAgainWord(res) {
    var d = res && res.data;
    if (d && typeof d.message === "string" && d.message && d.message.length < 200) return d.message + " Nothing changed.";
    return writeWord(res, "That didn't run. Nothing changed.");
  }
  function reviewAgainDone(d, lead) {
    var n = d && typeof d.ticketReviews === "number" ? d.ticketReviews : 0;
    var v = n === 1 ? "1 verdict" : n + " verdicts";
    if (d && d.held) return lead + "'s reply was held for review, so the learner gets no message. " + v + " saved.";
    return v + " saved. " + lead + "'s reply lands like an email, within about 30 minutes.";
  }

  async function call(api, path, body) {
    try {
      return await api(path, body ? { method: "POST", body: JSON.stringify(body) } : undefined);
    } catch (e) { return { ok: false, status: 0, data: null }; }
  }

  /* ---- the messages behind one escalation, trainer-only, on press ----
     fde-backend GET /trainer/leads/escalation?id= (src/leads/index.js trainerMessage): context
     {flagged, before[], after[]}, each {at, channel, from: learner|lead|system, who, flag, held,
     subject, body, cut}. The flagged one first, then what came after; earlier ones behind a click.
     Text is set with textContent.
     The first press loads; later presses hide and show what was loaded. */
  function escMessageRow(doc, m, learnerName, flagged) {
    var li = el(doc, "li", flagged ? "tl-esc-flagged" : "");
    var who = m.from === "learner" ? learnerName : (m.from === "system" ? "System" : str(m.who || "The lead", 80));
    var meta = el(doc, "p", "tl-esc-meta");
    if (flagged) meta.appendChild(el(doc, "b", "", "Flagged "));
    meta.appendChild(doc.createTextNode(who + (m.channel === "email" ? " by email" : " in chat") + (when(m.at) ? ", " + when(m.at) : "") + (m.held ? " (held, never sent to the learner)" : "")));
    li.appendChild(meta);
    if (m.subject) li.appendChild(el(doc, "p", "tl-esc-subject", str(m.subject, 300)));
    li.appendChild(el(doc, "p", "tl-esc-body", str(m.body, 4000) + (m.cut ? " …" : "")));
    return li;
  }
  function renderEscalation(doc, box, ctx, learnerName) {
    box.textContent = "";
    box.appendChild(el(doc, "p", "dk-privacy", "Only trainers see this. " + learnerName + " isn't told you opened it."));
    if (!ctx || !ctx.flagged && !(ctx.before && ctx.before.length)) {
      box.appendChild(el(doc, "p", "muted", "No message is saved with this alert. The learner pressed the button without one, or the message is gone."));
      return;
    }
    /* Dec 15 (Charles: "the message render for trainers looks awful"): the flagged message comes
       first, then the lead's reply; the messages before it sit behind one click, so an earlier
       email isn't read as the one that raised the alert. */
    var ok = function (m) { return m && typeof m === "object"; };
    var before = (Array.isArray(ctx.before) ? ctx.before : []).filter(ok);
    var after = (Array.isArray(ctx.after) ? ctx.after : []).filter(ok);
    var list = function (rows, flagged) {
      var ul = el(doc, "ul", "tl-esc-list");
      rows.forEach(function (m) { ul.appendChild(escMessageRow(doc, m, learnerName, m === flagged)); });
      return ul;
    };
    if (!ok(ctx.flagged)) { box.appendChild(list(before, null)); return; }
    box.appendChild(list([ctx.flagged].concat(after), ctx.flagged));
    if (before.length) {
      var more = el(doc, "details", "tl-more tl-esc-before");
      more.appendChild(el(doc, "summary", "", "Earlier messages (" + before.length + ")"));
      more.appendChild(list(before, null));
      box.appendChild(more);
    }
  }
  async function escalationMessages(doc, api, escId, learnerName, button, box) {
    if (box.getAttribute("data-loaded") === "1") {
      var open = box.hasAttribute("hidden");
      if (open) box.removeAttribute("hidden"); else box.setAttribute("hidden", "");
      button.setAttribute("aria-expanded", open ? "true" : "false");
      button.textContent = open ? "Hide the message" : "Show the message";
      return;
    }
    button.disabled = true;
    box.textContent = "";
    box.appendChild(el(doc, "p", "muted", "Loading the message…"));
    box.removeAttribute("hidden");
    var res = await call(api, "/trainer/leads/escalation?id=" + encodeURIComponent(escId));
    button.disabled = false;
    if (!res.ok) {
      box.textContent = "";
      box.appendChild(el(doc, "p", "ei-bad", res.status === 404 ? "This alert isn't in a cohort you train, or it's gone." : failWord(res, "Couldn't load the message. Try again.")));
      button.setAttribute("aria-expanded", "true");
      return;
    }
    renderEscalation(doc, box, res.data && res.data.context, learnerName);
    box.setAttribute("data-loaded", "1");
    button.setAttribute("aria-expanded", "true");
    button.textContent = "Hide the message";
  }

  /* ---- desk summary: open scope changes, open escalations, unread markers ---- */
  var clock = 0;
  async function summary(api) {
    var r = await Promise.all([
      call(api, "/trainer/leads/scope-changes?status=open"),
      call(api, "/trainer/leads/escalations?status=open"),
      call(api, "/trainer/notifications/markers")
    ]);
    var read = function (res, key) { return !!(res && res.ok && res.data && Array.isArray(res.data[key])); };
    var arr = function (res, key) { return read(res, key) ? res.data[key] : []; }, at = ++clock;
    return {
      changesAt: at,
      escalationsAt: at,
      leadsOn: !!(r[0].ok || r[1].ok),
      changesOn: read(r[0], "changes"),
      escalationsOn: read(r[1], "escalations"),
      bellOn: !!r[2].ok,
      changes: arr(r[0], "changes").filter(function (c) { return c && HEX.test(String(c.learner_id || "")); }),
      escalations: arr(r[1], "escalations").filter(function (e) { return e && HEX.test(String(e.learner_id || "")); }),
      markers: arr(r[2], "markers").filter(function (m) { return m && HEX.test(String(m.learnerId || "")); })
    };
  }
  function forLearner(sum, id) {
    sum = sum || { changes: [], escalations: [], markers: [] };
    var ch = sum.changes.filter(function (c) { return c.learner_id === id; });
    var es = sum.escalations.filter(function (e) { return e.learner_id === id; });
    var mk = sum.markers.filter(function (m) { return m.learnerId === id; });
    return { changes: ch, escalations: es, markers: mk, scope: ch.length > 0 || mk.length > 0 };
  }
  /* Once a learner has no open scope change left, their green markers are done. */
  async function clearMarkers(api, sum, id) {
    var ids = forLearner(sum, id).markers.map(function (m) { return m.notificationId; }).filter(function (x) { return HEX.test(String(x)); });
    if (!ids.length) return;
    await call(api, "/notifications/read", { ids: ids });
  }

  /* ---- one learner's lead, inside the learner dialog ----
     opts.look is the box for what is still open: flags and scope changes. opts.onData gets each answer as
     { is, data }: "ready" (both lists came back), "none" (no client lead), or "failed", whose data may hold one of the
     lists. Only a list that came back may say an item is gone. Returns { ready, again }: again() reads the lead again. */
  var sending = {}, shown = null;
  function renderLearner(box, learner, api, opts) {
    opts = opts || {};
    var doc = box.ownerDocument;
    var id = learner && learner.id, name = firstName(learner && learner.name);
    box.textContent = "";
    if (!HEX.test(String(id || ""))) { box.appendChild(el(doc, "p", "dk-muted", "This login can't have a client lead.")); return { ready: Promise.resolve(), again: function () { return Promise.resolve(); } }; }
    function part(into, wait) {
      var status = el(doc, "p", "tl-status"), body = el(doc, "div", "tl-body");
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      body.appendChild(el(doc, "p", "dk-muted", wait));
      into.textContent = "";
      into.append(status, body);
      return { body: body, say: function (msg, tone) { status.textContent = msg || ""; if (tone) status.setAttribute("data-tone", tone); else status.removeAttribute("data-tone"); } };
    }
    var leadBox = el(doc, "div");
    box.appendChild(leadBox);
    var look = part(opts.look, "Checking client lead flags…"), lead = part(leadBox, "Loading the client lead…");
    var body = lead.body, say = lead.say;
    var asked = 0, began = 0, landing = null, verdicts, locks = [];
    var me = shown = { id: id, lead: lead, look: look, load: load, lock: function (key) { locks.forEach(function (x) { if (x.key === key) x.b.disabled = !!sending[key]; }); } };
    function open() { return shown.id === id ? shown : me; }
    function guard(b, key) { b.disabled = !!sending[key]; locks.push({ key: key, b: b }); return b; }

    var held = {};
    function redraw(paint) {
      var was = held, key = Object.keys(was).find(function (k) { return was[k] === doc.activeElement; }), old = key && was[key];
      held = {}; locks = [];
      paint();
      Object.keys(was).forEach(function (k) {
        var n = held[k], o = was[k];
        if (!n) { held[k] = o; return; }
        if (n.tagName === "DETAILS") n.open = o.open; else if (n.type === "checkbox") n.checked = o.checked; else n.value = o.value;
      });
      if (!key || held[key] === old) return;
      held[key].focus({ preventScroll: true });
      if (old.setSelectionRange && old.selectionStart != null) held[key].setSelectionRange(old.selectionStart, old.selectionEnd);
    }
    function hold(key, n) { held[key] = n; return n; }
    function sentNote(key, more) {
      var was = held[key].value;
      return function () {
        if (held[key].value !== was) return;
        held[key].value = "";
        (more || []).forEach(function (k) { var x = held[k]; if (x.tagName === "DETAILS") x.open = false; else if (x.type === "checkbox") x.checked = false; else x.value = x.children[0].value; });
      };
    }

    function keyOf(path, payload) { return path + " " + payload.id; }
    async function send(path, payload, at, words) {
      var key = keyOf(path, payload), tell = function (msg, tone) { open()[at].say(msg, tone); };
      if (sending[key]) return false;
      sending[key] = true; open().lock(key);
      try {
        tell(words.wait);
        var res = await call(api, path, payload);
        if (!res.ok) { tell(words.refused(res), "bad"); return false; }
        var done = words.done(res.data);
        tell(done, "good");
        if (words.sent) words.sent();
        try { await open().load(true); } catch (e) { tell(done + " The rest couldn't be shown again. Reopen this learner.", "good"); }
        return true;
      } finally { delete sending[key]; me.lock(key); open().lock(key); }
    }
    async function act(path, payload, done, at, sent) {
      var ok = await send(path, payload, at || "lead", { wait: "Saving…", refused: function (res) { return writeWord(res, "That didn't save. Nothing changed."); }, done: function () { return done; }, sent: sent });
      if (ok && typeof opts.onChange === "function") opts.onChange(id);
    }

    function tell(is, data) { if (typeof opts.onData === "function") opts.onData({ is: is, data: data, began: began }); }
    function load(keepStatus) { return (landing = read(keepStatus)); }
    async function read(keepStatus) {
      var mine = ++asked, from = ++clock, res = await call(api, "/trainer/leads/learner?id=" + encodeURIComponent(id));
      if (mine !== asked) return landing;
      began = from;
      if (!keepStatus) { say(""); look.say(""); }
      if (!res.ok) {
        var none = res.status === 404, why = none ? "No client lead to show for this learner yet." : failWord(res, "Couldn't load the client lead.");
        redraw(function () {
          body.textContent = look.body.textContent = "";
          body.appendChild(el(doc, "p", "dk-muted", why));
          if (!none) look.body.appendChild(el(doc, "p", "dk-muted", "Client lead flags: " + why));
        });
        tell(none ? "none" : "failed", null);
        return;
      }
      var d = res.data || {}, wk = counts(d, opts.week).week, cohort = d.learner && d.learner.cohort, count = !!(wk && cohort);
      if (!count) { verdicts = null; waiting = false; }
      var tiles, whole = Array.isArray(d.escalations) && Array.isArray(d.scopeChanges);
      redraw(function () { tiles = draw(d); if (!whole) look.body.appendChild(el(doc, "p", "dk-muted", "Client lead flags: Couldn't load all of them.")); });
      tell(whole ? "ready" : "failed", d);
      if (count) counted = fillCounts(mine, d, cohort, wk, tiles);
    }
    var counted = null, waiting = true;
    async function fillCounts(mine, d, cohort, wk, tiles) {
      var tc = await call(api, "/trainer/ticket-counts?cohort=" + encodeURIComponent(cohort) + "&week=" + encodeURIComponent(wk));
      if (mine !== asked) return;
      verdicts = tc.ok ? verdictRow(tc.data, id) || "failed" : tc.status === 404 ? null : "failed";
      waiting = false;
      tiles();
    }

    function h4(parent, text) { parent.appendChild(el(doc, "h4", "", text)); }
    function btn(cls, text) { var b = el(doc, "button", cls || "btn btn-quiet btn-sm", text); b.type = "button"; return b; }
    function pill(word, attr, val) { var p = el(doc, "span", "wst", word); p.setAttribute(attr, val); return p; }
    function auditRow(ul, at) {
      var li = el(doc, "li");
      li.appendChild(el(doc, "span", "num muted", when(at)));
      var body = el(doc, "div", "tl-a");
      li.appendChild(body);
      ul.appendChild(li);
      return body;
    }

    function draw(d) {
      var c = counts(d, opts.week);
      var written = Array.isArray(d.messageCounts) || Array.isArray(d.messages);
      var signoffs = Array.isArray(d.signoffs) ? d.signoffs : [];
      var notes = Array.isArray(d.notes) ? d.notes : [];
      var changes = Array.isArray(d.scopeChanges) ? d.scopeChanges : [];
      var escs = Array.isArray(d.escalations) ? d.escalations : [];
      var blk = el(doc, "div", "ld-blk tl-lead");
      body.textContent = look.body.textContent = "";
      body.appendChild(blk);

      /* head: Client lead · Dana, and the week the counts are for */
      var top = el(doc, "div", "wl-top");
      top.appendChild(el(doc, "h3", "", "Client lead" + (c.week ? ", " + leadName(c.week) : "")));
      if (c.week) top.appendChild(pill("Week " + c.week, "data-s", "submitted"));
      blk.appendChild(top);

      /* counts (draft: Messages this week, Emails this week, Tickets sent, Signed off x of y) */
      var kv = el(doc, "dl", "kv");
      var tiles = function () {
        kv.textContent = "";
        [["Messages this week", written ? String(c.messages) : NOT_READ], ["Emails this week", written ? String(c.emails) : NOT_READ]].concat(waiting ? [["Tickets reviewed"], ["Signed off"]] : ticketTiles(d.items, c.week, verdicts)).forEach(function (p) {
          var w = el(doc, "div"), v = el(doc, "dd", "num", p[1]);
          if (p[1] == null) v.appendChild(el(doc, "span", "bone"));
          w.append(el(doc, "dt", "", p[0]), v); kv.appendChild(w);
        });
      };
      tiles();
      blk.appendChild(kv);

      /* pause */
      var paused = !!d.paused;
      var pr = el(doc, "div", "row-acts tl-pause");
      var pw = el(doc, "p", "tl-pause-w");
      pw.appendChild(pill(paused ? "Paused" : "Answering", "data-on", paused ? "off" : "on"));
      pw.appendChild(doc.createTextNode(paused ? " " + name + " sees that the lead is unavailable." : " The lead answers " + name + "'s chat and email."));
      var pb = guard(btn(null, paused ? "Resume the lead" : "Pause the lead"), keyOf("/trainer/leads/pause", { id: id }));
      pb.addEventListener("click", function () { act("/trainer/leads/pause", { id: id, paused: !paused }, paused ? "The lead is answering again." : "The lead is paused."); });
      pr.append(pw, pb);
      blk.appendChild(pr);

      /* review tickets again (fde-backend PR 101, Dec 10): the lead answers the learner's newest ticket email
         again, reading their fork, and saves verdicts. Runs once per email; the server refuses everything else. */
      /* Only Week 1 has the lead review tickets; from Week 2 a stakeholder does, and the server refuses. */
      if (Number(c.week) === 1) {
      var ln = leadName(c.week);
      var rr = el(doc, "div", "row-acts tl-pause");
      var rw = el(doc, "p", "tl-pause-w", "Ask " + ln + " to review " + name + "'s newest ticket email again, or the rest: every ticket in their folder with no verdict yet. Any reply lands like an email.");
      /* folder: true (fde-backend, Dec 10): the newest email that links the whole ticket folder, skipping tickets
         that already have a verdict. Refused once every ticket has one. */
      var reviewBtn = function (label, folder, ask) {
        var path = "/trainer/leads/review-tickets", b = guard(btn(null, label), keyOf(path, { id: id }));
        b.addEventListener("click", function () {
          var w = doc.defaultView;
          if (sending[keyOf(path, { id: id })]) return;
          if (w && typeof w.confirm === "function" && !w.confirm(ask)) return;
          return send(path, folder ? { id: id, folder: true } : { id: id }, "lead", { wait: "Asking " + ln + "…", refused: reviewAgainWord, done: function (data) { return reviewAgainDone(data, ln); } });
        });
        return b;
      };
      var rb = reviewBtn("Review tickets again", false, ln + " will read " + name + "'s newest ticket email and fork again, and " + name + " will see the verdicts. Go ahead?");
      var rb2 = reviewBtn("Review the rest", true, ln + " will read " + name + "'s ticket folder email and fork again and review only tickets with no verdict yet. " + name + " will see the verdicts. Go ahead?");
      rr.append(rw, rb, rb2);
      blk.appendChild(rr);
      }

      /* open escalations: the reason and the system's own line; the messages behind it only
         after the trainer presses "Show the message" (escalationMessages below) */
      var openEsc = escs.filter(function (e) { return e && e.status === "open"; });
      if (openEsc.length) {
        var ue = el(doc, "ul", "audit");
        openEsc.forEach(function (e) {
          var a = auditRow(ue, e.created_at);
          if (opts.focus && opts.focus.escalation === e.esc_id) mark(a);
          var p = el(doc, "p", "tl-line");
          p.appendChild(el(doc, "b", "", reasonWord(e.reason) + " "));
          p.appendChild(pill(URGENT[e.reason] ? "Urgent" : "Open", "data-s", URGENT[e.reason] ? "missing" : "late"));
          p.appendChild(doc.createTextNode(" Week " + str(e.week, 4) + "."));
          a.appendChild(p);
          if (e.detail) a.appendChild(el(doc, "p", "muted", str(e.detail, 800)));
          var acts = el(doc, "div", "row-acts");
          var showBtn = btn(null, "Show the message");
          var shown = el(doc, "div", "tl-esc");
          shown.setAttribute("hidden", "");
          if (HEX.test(String(e.esc_id || ""))) {
            var escId = "tl-esc-" + e.esc_id;
            shown.id = escId;
            showBtn.setAttribute("aria-controls", escId);
            showBtn.setAttribute("aria-expanded", "false");
            showBtn.addEventListener("click", function () { return escalationMessages(doc, api, e.esc_id, name, showBtn, shown); });
            acts.appendChild(showBtn);
          }
          var b = guard(btn(null, "Mark handled"), keyOf("/trainer/leads/escalation/close", { id: e.esc_id }));
          b.addEventListener("click", function () { act("/trainer/leads/escalation/close", { id: e.esc_id }, "Marked handled.", "look"); });
          acts.appendChild(b);
          a.append(acts, shown);
        });
        look.body.appendChild(ue);
      }
      var openCh = changes.filter(function (ch) { return ch && ch.status === "open"; });
      if (openCh.length) {
        var uc = el(doc, "ul", "audit");
        openCh.forEach(function (ch) { changeRow(uc, ch); });
        look.body.appendChild(uc);
      }

      /* flagged messages: when, the kind and where; never what was said */
      if (c.flags.length) {
        h4(blk, "Flags (" + c.flags.length + ")");
        var uf = el(doc, "ul", "audit");
        c.flags.slice(0, 10).forEach(function (f) {
          var a = auditRow(uf, f.at), p = el(doc, "p", "tl-line");
          p.appendChild(el(doc, "b", "", (FLAGS[f.flag] || "Flagged") + " "));
          p.appendChild(doc.createTextNode((f.sender === "lead" ? "From the lead" : "From " + name) + (f.channel === "email" ? " by email" : " in chat") + ", week " + str(f.week, 4) + "."));
          a.appendChild(p);
        });
        blk.appendChild(uf);
      }

      var log = [];
      changes.forEach(function (ch) { if (ch && ch.status !== "open") log.push({ at: Number(ch.reviewed_at || ch.created_at) || 0, ch: ch }); });
      signoffs.slice(0, 10).forEach(function (s) { if (s) log.push({ at: Number(s.created_at) || 0, so: s }); });
      log.sort(function (a, b) { return b.at - a.at; });
      if (log.length) {
        h4(blk, "Past decisions");
        var ul = el(doc, "ul", "audit");
        log.slice(0, 15).forEach(function (x) { if (x.ch) changeRow(ul, x.ch); else signoffRow(ul, x.so); });
        blk.appendChild(ul);
      } else blk.appendChild(el(doc, "p", "muted", Array.isArray(d.scopeChanges) && Array.isArray(d.signoffs) ? "No past decisions yet." : "Past decisions couldn't be loaded."));

      /* the trainer's notes to the lead */
      var more = hold("notes", el(doc, "details", "tl-more"));
      more.appendChild(el(doc, "summary", "", "Notes to the lead" + (notes.length ? " (" + notes.length + ")" : "")));
      more.appendChild(el(doc, "p", "muted", "The lead reads these before its next reply. " + name + " doesn't see them."));
      if (notes.length) {
        var un = el(doc, "ul", "audit");
        notes.slice(0, 12).forEach(function (n) {
          var a = auditRow(un, n.created_at), p = el(doc, "p", "tl-line");
          p.appendChild(el(doc, "b", "", (n.kind === "overrule" ? "Overrule" : "Comment") + " "));
          p.appendChild(doc.createTextNode(str(n.body, 2000)));
          a.appendChild(p);
        });
        more.appendChild(un);
      }
      var cid = "tl-note-" + id;
      var l3 = el(doc, "label", "fl", "Add a note for the lead"); l3.setAttribute("for", cid);
      var ta3 = hold(cid, el(doc, "textarea", "tl-input")); ta3.id = cid; ta3.rows = 2; ta3.maxLength = 2000;
      var cbw = el(doc, "label", "tl-check");
      var cb = hold("overrule", el(doc, "input")); cb.type = "checkbox";
      cbw.append(cb, doc.createTextNode(" Make it an overrule the lead must follow"));
      var note = guard(btn(null, "Send to the lead"), keyOf("/trainer/leads/comment", { id: id }));
      note.addEventListener("click", function () {
        if (!ta3.value.trim()) { say("Write the note first.", "bad"); ta3.focus(); return; }
        act("/trainer/leads/comment", { id: id, body: ta3.value.trim(), kind: cb.checked ? "overrule" : "comment" }, "Sent. The lead reads it before its next reply.", "lead", sentNote(cid, ["overrule", "notes"]));
      });
      var r3 = el(doc, "div", "row-acts"); r3.appendChild(note);
      more.append(l3, ta3, cbw, r3);
      blk.appendChild(more);

      if (!opts.focus || opts._focused) return tiles;
      var f = doc.getElementById("tl-focus");
      if (!f && !Array.isArray(opts.focus.change ? d.scopeChanges : d.escalations)) return tiles;
      opts._focused = true;
      if (!f) { look.body.appendChild(el(doc, "p", "dk-muted", opts.focus.change ? "The scope change you opened was already reviewed. It’s under past decisions." : "The flag you opened was already handled.")); return tiles; }
      if (f.scrollIntoView) f.scrollIntoView({ block: "start" });
      if (typeof opts.onFocus === "function") opts.onFocus(f);
      return tiles;
    }
    function mark(a) { a.parentNode.id = "tl-focus"; a.parentNode.tabIndex = -1; }

    function changeRow(ul, ch) {
      var open = ch.status === "open";
      var a = auditRow(ul, open ? ch.created_at : (ch.reviewed_at || ch.created_at));
      if (open && opts.focus && opts.focus.change === ch.change_id) mark(a);
      var p = el(doc, "p", "tl-line");
      p.appendChild(el(doc, "b", "", "Scope change "));
      p.appendChild(pill(open ? "Needs review" : ch.status === "overruled" ? "Overruled" : "Kept", "data-s", open ? "submitted" : ch.status === "overruled" ? "late" : "reviewed"));
      p.appendChild(doc.createTextNode(" " + str(ch.summary, 2000)));
      a.appendChild(p);
      a.appendChild(el(doc, "p", "muted", "Week " + str(ch.week, 4) + (SOURCES[ch.source] ? ", " + SOURCES[ch.source] : "") + "."));
      if (!open) { if (ch.review_note) a.appendChild(el(doc, "p", "muted", "Your note: " + str(ch.review_note, 2000))); return; }
      var nid = "tl-sc-" + str(ch.change_id, 32);
      var lab = el(doc, "label", "fl", "Note (needed to overrule; the lead follows it)"); lab.setAttribute("for", nid);
      var ta = hold(nid, el(doc, "textarea", "tl-input")); ta.id = nid; ta.rows = 2; ta.maxLength = 2000;
      var row = el(doc, "div", "row-acts");
      var key = keyOf("/trainer/leads/scope-change/review", { id: ch.change_id }), ok = guard(btn(null, "Keep the change"), key), no = guard(btn(null, "Overrule"), key);
      ok.addEventListener("click", function () { act("/trainer/leads/scope-change/review", { id: ch.change_id, action: "ack", note: ta.value.trim() }, "Change kept.", "look", sentNote(nid)); });
      no.addEventListener("click", function () {
        if (!ta.value.trim()) { look.say("Add a note to overrule, so the lead knows what to say instead.", "bad"); ta.focus(); return; }
        act("/trainer/leads/scope-change/review", { id: ch.change_id, action: "overrule", note: ta.value.trim() }, "Overruled. The lead follows your note from its next reply.", "look", sentNote(nid));
      });
      row.append(ok, no);
      a.append(lab, ta, row);
    }

    function signoffRow(ul, s) {
      var a = auditRow(ul, s.created_at);
      var dec = decisionOf(s.decision), ov = s.override_decision ? decisionOf(s.override_decision) : null;
      var p = el(doc, "p", "tl-line");
      p.appendChild(el(doc, "b", "", (ov || dec).w + " "));
      p.appendChild(doc.createTextNode("Week " + str(s.week, 4) + (ov ? ", changed by a trainer from " + dec.w.toLowerCase() : "") + (Number(s.appeal) === 1 ? ", on appeal" : "") + (Number(s.scope_change) === 1 ? ", scope changed" : "") + "." + (s.summary ? " " + str(s.summary, 2000) : "")));
      a.appendChild(p);
      var det = s.detail && typeof s.detail === "object" ? s.detail : null;
      if (det && Array.isArray(det.criteria) && det.criteria.length) {
        var cl = el(doc, "ul", "tl-crit");
        det.criteria.slice(0, 12).forEach(function (cr) { cl.appendChild(el(doc, "li", "", str(cr && cr.criterion, 300) + ": " + str(cr && cr.status, 20).replace(/_/g, " "))); });
        a.appendChild(cl);
      }
      if (s.override_note) a.appendChild(el(doc, "p", "muted", "Trainer note: " + str(s.override_note, 2000)));
      var fid = "tl-so-" + str(s.signoff_id, 32), more = hold(fid, el(doc, "details", "tl-more"));
      more.appendChild(el(doc, "summary", "", "Change this decision"));
      var l1 = el(doc, "label", "fl", "New decision"); l1.setAttribute("for", fid + "-d");
      var sel = hold(fid + "-d", el(doc, "select", "tl-input")); sel.id = fid + "-d";
      OVERRIDES.forEach(function (k) { var o = el(doc, "option", "", decisionOf(k).w); o.value = k; sel.appendChild(o); });
      var l2 = el(doc, "label", "fl", "Note (required; " + name + " sees it in their chat)"); l2.setAttribute("for", fid + "-n");
      var ta2 = hold(fid + "-n", el(doc, "textarea", "tl-input")); ta2.id = fid + "-n"; ta2.rows = 2; ta2.maxLength = 2000;
      var go = guard(btn("btn btn-quiet btn-sm", "Save the new decision"), keyOf("/trainer/leads/signoff/override", { id: s.signoff_id }));
      go.addEventListener("click", function () {
        if (!ta2.value.trim()) { say("Add a note. " + name + " sees it with the new decision.", "bad"); ta2.focus(); return; }
        act("/trainer/leads/signoff/override", { id: s.signoff_id, decision: sel.value, note: ta2.value.trim() }, "Decision changed. " + name + " sees your note in their chat.", "lead", sentNote(fid + "-n", [fid + "-d", fid]));
      });
      var r2 = el(doc, "div", "row-acts"); r2.appendChild(go);
      more.append(l1, sel, l2, ta2, r2);
      a.appendChild(more);
    }

    return { ready: load(false).then(function () { return counted; }), again: function () { look.say("Checking client lead flags…"); return load(false); } };
  }

  /* ---- banner composer ---- */
  function readRecent() {
    try { var v = JSON.parse(root.localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v.filter(function (b) { return b && HEX.test(String(b.id)); }) : []; } catch (e) { return []; }
  }
  function writeRecent(list) { try { root.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10))); } catch (e) { /* convenience only */ } }

  var UNSURE_BANNER = "This couldn't be confirmed. Check the cohort's pages before you try again.", POSTED = "Posted. Learners see it on their next page load.";
  // What was typed for each cohort, kept until it posts or the page closes.
  var DRAFTS = {}, showing = null;
  // Enter held down on a button presses it over and over. This keeps it to one.
  function onePress(btn) { btn.addEventListener("keydown", function (e) { if (e.repeat && e.key === "Enter") e.preventDefault(); }); }
  function draftOf(slug) { return DRAFTS[slug] || (DRAFTS[slug] = { title: "", body: "", link: "", days: "7", busy: false, unsure: false, said: "" }); }

  function openBanner(doc, api, cohort, from) {
    if (!cohort || !cohort.slug) return;
    var d = doc.getElementById("dk-banner-dlg");
    if (!d) {
      d = doc.createElement("dialog");
      d.id = "dk-banner-dlg"; d.className = "dk-dlg lg-dlg";
      d.setAttribute("aria-labelledby", "dk-bn-h");
      doc.body.appendChild(d);
    }
    var back = from || doc.activeElement, my = draftOf(cohort.slug);
    d.onclose = function () { var at = back && back.isConnected === false ? doc.getElementById("dk-banner") : back; if (at && at.focus) at.focus(); };
    var label = str(cohort.label || cohort.slug, 80);
    d.textContent = "";
    var form = el(doc, "form", "dk-dlg-in"); form.noValidate = true;
    var h = el(doc, "h2", "", "Announce to " + label); h.id = "dk-bn-h"; h.tabIndex = -1;
    var x = el(doc, "button", "icon-btn"); x.type = "button"; x.setAttribute("aria-label", "Close");
    if (doc.createElementNS) {
      var SVG = "http://www.w3.org/2000/svg", svg = doc.createElementNS(SVG, "svg"), cross = doc.createElementNS(SVG, "path");
      [["viewBox", "0 0 24 24"], ["aria-hidden", "true"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.9"], ["stroke-linecap", "round"]].forEach(function (a) { svg.setAttribute(a[0], a[1]); });
      cross.setAttribute("d", "M6.5 6.5l11 11M17.5 6.5l-11 11");
      svg.appendChild(cross); x.appendChild(svg);
    }
    var top = el(doc, "div", "dk-dlg-top"); top.append(h, x);
    var fields = el(doc, "div", "lg-f"), pair = el(doc, "div", "lg-two an-two");
    form.append(top, fields);
    function field(into, lbl, node, hint) {
      var w = el(doc, "div");
      var l = el(doc, "label", "", lbl); l.setAttribute("for", node.id);
      w.append(l, node);
      if (hint) { var p = el(doc, "p", "dk-cf-h", hint); p.id = node.id + "-hint"; node.setAttribute("aria-describedby", p.id); w.appendChild(p); }
      into.appendChild(w);
      return node;
    }
    var title = el(doc, "input"); title.id = "dk-bn-title"; title.type = "text"; title.maxLength = 140; title.autocomplete = "off"; title.value = my.title;
    var text = el(doc, "textarea"); text.id = "dk-bn-body"; text.rows = 3; text.maxLength = 2000; text.value = my.body;
    var link = el(doc, "input"); link.id = "dk-bn-link"; link.type = "text"; link.maxLength = 300; link.autocomplete = "off"; link.placeholder = "https://"; link.value = my.link;
    var exp = el(doc, "select"); exp.id = "dk-bn-exp";
    EXPIRES.forEach(function (e) { var o = el(doc, "option", "", e[1]); o.value = String(e[0]); if (o.value === my.days) o.selected = true; exp.appendChild(o); });
    exp.value = my.days;
    field(fields, "Title", title);
    field(fields, "Message, if you need one", text);
    field(pair, "Show it for", exp);
    field(pair, "Link, if you have one", link);
    fields.appendChild(pair);
    var see = el(doc, "div", "an-see"), shown = el(doc, "div");
    see.append(el(doc, "p", "", "What they’ll see"), shown);
    // For looking at only: its link and its Close do nothing here.
    shown.inert = true;
    fields.appendChild(see);
    function preview() {
      var N = root.FDENotifications, lk = bannerLink(link.value);
      shown.textContent = "";
      if (N && N.banner) shown.appendChild(N.banner(doc, { title: title.value.trim() || "Your title", body: text.value.trim(), link: lk.ok ? lk.value : "" }));
      else shown.appendChild(el(doc, "p", "", "The preview couldn’t be loaded."));
    }
    function typed() { my.title = title.value; my.body = text.value; my.link = link.value; my.days = String(exp.value); }
    [title, text, link, exp].forEach(function (n) { ["input", "change"].forEach(function (ev) { n.addEventListener(ev, function () { typed(); preview(); }); }); });
    preview();
    var err = el(doc, "p", "tr-err"); err.setAttribute("role", "status"); err.setAttribute("aria-live", "polite");
    form.appendChild(err);
    var acts = el(doc, "div", "lg-go");
    var post = el(doc, "button", "btn go", "Post to " + label); post.type = "submit";
    acts.append(el(doc, "p", "dk-cf-h", "Top of Home, lessons and the client page, and in their bell."), post);
    form.appendChild(acts);
    var recentBox = el(doc, "div", "an-past");
    form.appendChild(recentBox);
    d.appendChild(form);
    x.addEventListener("click", function () { if (d.close) d.close(); else d.removeAttribute("open"); });

    var view = showing = {
      say: function (words, good) { if (good) err.setAttribute("data-plain", ""); else err.removeAttribute("data-plain"); err.textContent = words; },
      paint: function () {
        [title, text, link, exp].forEach(function (n) { n.disabled = my.busy; });
        if (my.busy) post.setAttribute("aria-disabled", "true"); else post.removeAttribute("aria-disabled");
        post.className = my.unsure ? "btn btn-quiet" : "btn go";
        // A plain button here, so Enter in a field can't press it.
        post.type = my.unsure ? "button" : "submit";
        post.textContent = my.unsure ? "Post it again anyway" : "Post to " + label;
      },
      posted: function () { title.value = text.value = link.value = ""; preview(); drawRecent(); }
    };
    view.paint();
    if (my.busy) view.say("Posting…", true);
    else if (my.said || my.unsure) { view.say(my.said || UNSURE_BANNER, my.said === POSTED); my.said = ""; }

    form.addEventListener("submit", function (e) { e.preventDefault(); if (!my.unsure) send(); });
    post.addEventListener("click", function (e) { if (my.unsure && !(e.detail > 1)) send(); });
    onePress(post);
    async function send() {
      if (my.busy) return;
      var t = title.value.trim(), lk = bannerLink(link.value);
      if (!t) { view.say("Add a title."); title.focus(); return; }
      if (!lk.ok) { view.say(lk.why); link.focus(); return; }
      var days = Number(exp.value);
      var payload = { cohort: cohort.slug, title: t, body: text.value.trim() || undefined, link: lk.value || undefined, expiresInDays: days > 0 ? days : undefined };
      typed();
      my.busy = true; my.unsure = false; view.paint(); view.say("Posting…", true);
      var res = await call(api, "/trainer/banner", payload);
      my.busy = false;
      var got = res.ok && res.data && HEX.test(String(res.data.id || "")), lost = !got && (res.ok || res.status === 0 || res.status >= 500);
      var words = got ? POSTED : lost ? UNSURE_BANNER : writeWord(res, "The banner didn't post. Nothing was sent.", UNSURE_BANNER);
      my.unsure = lost;
      if (got) {
        writeRecent([{ id: res.data.id, cohort: cohort.slug, title: t.slice(0, 140), at: Date.now() }].concat(readRecent().filter(function (b) { return b.id !== res.data.id; })));
        my.title = my.body = my.link = "";
      }
      // The pop-up may be closed, or showing another cohort, by now.
      var now = showing.of === my && d.open !== false ? showing : null;
      if (showing.of === my) { showing.paint(); if (got) showing.posted(); }
      if (now) now.say(words, got); else my.said = words;
    }
    view.of = my;

    async function drawRecent() {
      var mine = readRecent().filter(function (b) { return b.cohort === cohort.slug; }).slice(0, 5);
      recentBox.textContent = "";
      if (!mine.length) return;
      recentBox.appendChild(el(doc, "h3", "", "Banners you posted here"));
      var ul = el(doc, "ul");
      recentBox.appendChild(ul);
      for (var i = 0; i < mine.length; i++) {
        var b = mine[i];
        var li = el(doc, "li");
        var head = el(doc, "p");
        head.appendChild(el(doc, "b", "", b.title));
        var st = el(doc, "small", "", "Checking…");
        head.appendChild(st);
        li.appendChild(head);
        ul.appendChild(li);
        var res = await call(api, "/trainer/banner/status?id=" + encodeURIComponent(b.id));
        if (!res.ok || !res.data) { st.textContent = res.status === 404 ? "No longer on the server" : "Status unavailable"; continue; }
        var ban = res.data.banner || {}, closed = Array.isArray(res.data.closed) ? res.data.closed.length : 0;
        var total = closed + (Array.isArray(res.data.open) ? res.data.open.length : 0);
        var ended = ban.expiresAt && Number(ban.expiresAt) <= Date.now();
        st.textContent = (ended ? "Ended" : ban.expiresAt ? "Ends " + when(ban.expiresAt) : "Showing until you end it") + ". Closed by " + closed + " of " + total;
        if (!ended) endButton(li, b.id);
      }
    }
    function endButton(li, bid) {
      var btn = el(doc, "button", "btn btn-quiet btn-sm", "End this banner"); btn.type = "button";
      var armed = false;
      onePress(btn);
      btn.addEventListener("click", async function (e) {
        if (e && e.detail > 1) return;
        if (!armed) { armed = true; btn.textContent = "Yes, end it for everyone"; return; }
        btn.disabled = true;
        var res = await call(api, "/trainer/banner/end", { id: bid });
        if (!res.ok) { view.say(res.status >= 500 ? UNSURE_BANNER : writeWord(res, "The banner didn't end. It's still showing.", UNSURE_BANNER)); btn.disabled = false; btn.focus(); return; }
        view.say("Ended. It disappears on learners' next page load.", true);
        if (d.open !== false) h.focus();
        drawRecent();
      });
      li.appendChild(btn);
    }

    if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
    drawRecent();
    title.focus();
  }

  root.FDETrainerLeads = {
    summary: summary,
    forLearner: forLearner,
    clearMarkers: clearMarkers,
    renderLearner: renderLearner,
    openBanner: openBanner,
    reasonWord: reasonWord,
    urgent: function (r) { return !!URGENT[r]; },
    counts: counts,
    verdictRow: verdictRow,
    _test: { counts: counts, summarize: summarize, tickets: tickets, verdictRow: verdictRow, ticketTiles: ticketTiles, leadName: leadName, bannerLink: bannerLink, failWord: failWord, reviewAgainWord: reviewAgainWord, reviewAgainDone: reviewAgainDone, decisionOf: decisionOf, when: when, readRecent: readRecent, writeRecent: writeRecent }
  };
})(typeof window !== "undefined" ? window : globalThis);
