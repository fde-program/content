/* client-lead.js (next/): the client workspace, ported element by element from the locked direction D mockup
   (site-redesign/d/client.html with sim.js, client.js and client-notify.js) and wired to the real client lead
   service in place of the mockup's canned replies. Every class name, label and layout below is the mockup's; what
   changed, and why, is listed in fde-program/lead-workspace-d/element-map.md.

   The page: the slim app bar (project and week switcher, due date, Workspace / Requirements / Architecture tabs,
   starter prompt, bell), the workspace (rail with the Chat and Email switch, the chat with its pinned ask, the email
   inbox, reader and compose window, the week's notes column), and the Requirements view, which is static HTML that
   tools/build-client-lead.cjs writes and this file shows one week at a time.

   Reads the client lead service (the program's backend):
     GET  /leads/state          week, client, lead, ask, tasks, messages, signoffs, limits
     GET  /leads/unread         new lead chat and email counts
     POST /leads/chat           { message }           -> { reply, scopeChange, newItems }
     POST /leads/email          { subject, body, to } -> { reply: { due, visibleAt } }; the reply comes 5-30 min later.
                                                         to: left out in Week 1 (the lead); from Week 2 required, "main" or a key
                                                         from state.stakeholders (fde-backend src/leads/index.js emailRoster)
     POST /leads/tasks/tick     { id, done }
     POST /leads/signoff        retired (Dec 9): sign-off is ticket verdicts by email; the page no longer calls it
     POST /leads/show-trainer   { note? }
     POST /leads/seen           { channel }           clears the top bar's new-message count
   Everything shown (the learner's words, the lead's replies, trainer notes) is untrusted text. The DOM is built with
   createElement and textContent only; no markup strings are parsed. Reactions, drafts and checklist status are this
   browser's own (localStorage, in try/catch). */
(function (root) {
  "use strict";

  var REFRESH_MS = 120000, MAX_CHAT = 4000, MAX_EMAIL = 8000, GROUP_MS = 5 * 60000;
  var DECISIONS = {
    approved: { w: "Approved", kind: "agreed" },
    approved_with_conditions: { w: "Approved with conditions", kind: "agreed" },
    changes_requested: { w: "Changes requested", kind: "refused" },
    not_ready: { w: "Not ready to review", kind: "backlog" },
    escalated: { w: "With the program team", kind: "backlog" }
  };
  var PROMPTS = ["What does done look like by Monday?", "Who will use this first, and what do they do today?", "Can I play the ask back to check I’ve got it?"];
  var TASK_KIND = { requirement: "Requirement", user_story: "User story" };
  var SVG = "http://www.w3.org/2000/svg";
  var KEYS = { tab: "fde-lead:client-tab", reacts: "fde-lead:reacts-v1", drafts: "fde-lead:drafts-v1", check: "fde-lead:check-v1", notes: "fde-lead:notes-v1" };

  /* the mockup's icons, sim.js lines 29-58, client.js lines 25-32, client-notify.js lines 14-22 */
  var REACTS = [
    ["agree", "Agree", '<path d="M4 10.5l3.5 3.5L16 6" />'],
    ["noted", "Noted", '<path d="M6 3.5h8v13l-4-3-4 3z" />'],
    ["question", "Question", '<path d="M7.5 7.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8v.5" /><circle cx="10" cy="15.2" r=".6" fill="currentColor" />']
  ];
  var I = {
    check: '<path d="M4 10.5l3.5 3.5L16 6" />',
    clock: '<circle cx="10" cy="10" r="7" /><path d="M10 6v4l3 2" />',
    stop: '<path d="M7 3h6l4 4v6l-4 4H7l-4-4V7z" /><path d="M7 10h6" />',
    rec: '<path d="M5 3h10v14H5z" /><path d="M8 7h4M8 10h4M8 13h2" />',
    box: '<path d="M3 11h4l1.5 2h3L13 11h4" /><path d="M5 5h10l2 6v5H3v-5z" />',
    mail: '<rect x="3" y="5" width="14" height="10" rx="2" /><path d="M3.5 6l6.5 5 6.5-5" />',
    pin: '<path d="M7.5 3.5h5l-1 4 2.5 2.5h-8L8.5 7.5z" /><path d="M10 10v6.5" />',
    at: '<circle cx="10" cy="10" r="3" /><path d="M13 10v1.2a2 2 0 0 0 4 0V10a7 7 0 1 0-2.6 5.4" />',
    notes: '<path d="M5 3.5h10v13H5z" /><path d="M8 7h4M8 10h4M8 13h2.5" />',
    back: '<path d="M12.5 4L6.5 10l6 6" />',
    reply: '<path d="M8 5L3 10l5 5" /><path d="M3 10h9a5 5 0 0 1 5 5v1" />',
    pen: '<path d="M4 16l1-4 8.5-8.5 3 3L8 15z" /><path d="M11.5 5.5l3 3" />',
    x: '<path d="M5 5l10 10M15 5L5 15" />',
    inbox: '<path d="M3 11h4l1.5 2h3L13 11h4" /><path d="M5 5h10l2 6v5H3v-5z" />',
    sent: '<path d="M3 10l14-6-5 13-2.5-5.5z" /><path d="M9.5 11.5L17 4" />',
    // the workspace layout (client-layout.js): fold, move, hide and show a column
    chev: '<path d="M5 7.5l5 5 5-5" />',
    grip: '<circle cx="7.5" cy="5" r="1.2" fill="currentColor" stroke="none" /><circle cx="12.5" cy="5" r="1.2" fill="currentColor" stroke="none" /><circle cx="7.5" cy="10" r="1.2" fill="currentColor" stroke="none" /><circle cx="12.5" cy="10" r="1.2" fill="currentColor" stroke="none" /><circle cx="7.5" cy="15" r="1.2" fill="currentColor" stroke="none" /><circle cx="12.5" cy="15" r="1.2" fill="currentColor" stroke="none" />',
    fwd: '<path d="M7.5 4l6 6-6 6" />'
  };
  var NOTE = { stop: ["Refused, now on record", I.stop], cited: ["Decision on record", I.rec], agreed: ["Agreed, on record", I.check], backlog: ["Backlogged, on record", I.box], email: ["Email", I.mail] };
  var IC = {
    clock: '<circle cx="10" cy="10" r="7" /><path d="M10 6v4l3 2" />',
    check: '<path d="M4 10.5l3.5 3.5L16 6" />'
  };
  var BELL = {
    lead: '<path d="M4 5h12v8H9l-4 3v-3H4z" />',
    mail: '<rect x="3" y="5" width="14" height="10" rx="2" /><path d="M3.5 6l6.5 5 6.5-5" />',
    held: '<circle cx="10" cy="10" r="7" /><path d="M10 6v4l3 2" />',
    info: '<circle cx="10" cy="10" r="7" /><path d="M10 9v5M10 6.5v.2" />'
  };

  /* ======================================================================== small pure helpers (exported for tests) */
  // the service address comes only from window.FDE_RUN_URL (../assets/js/roster.js), never from this page
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function firstName(name) { return String(name || "Your lead").trim().split(/\s+/)[0] || "Your lead"; }
  function initials(name) {
    var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  }
  function decisionOf(d) { return DECISIONS[d] || { w: "Decision recorded", kind: "backlog" }; }
  function usageWord(l) {
    if (!l || !(l.chatCap > 0)) return "";
    var left = Math.max(0, l.chatCap - (l.chatToday || 0));
    return left === 0 ? "No chat messages left today. Email still works." : left + " of " + l.chatCap + " chat messages left today.";
  }
  /* sim.js lines 88-99: the mockup's time words */
  function fmt(ms, now) {
    var d = new Date(Number(ms)), t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return d.toDateString() === new Date(now || Date.now()).toDateString() ? t : d.toLocaleDateString([], { month: "short", day: "numeric" }) + ", " + t;
  }
  function fmtWhen(ms) { var d = new Date(Number(ms)); return d.toLocaleDateString([], { weekday: "short" }) + " " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function fmtDay(ms) { return new Date(Number(ms)).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }); }
  function isQuestion(t) { return /\?|^\s*(what|why|how|which|who|when|where|can|could|should|would|do|does|is|are|will)\b/i.test(t); }
  function span(mins) {
    if (mins < 90) return "about " + Math.max(1, Math.round(mins)) + " min";
    if (mins < 36 * 60) { var hr = Math.round(mins / 60); return hr >= 18 && mins < 30 * 60 ? "about a day" : "about " + hr + " hours"; }
    return "about " + Math.round(mins / 1440) + " days";
  }
  /* Monday's ask at 9 AM (plan and break it down), tickets by email by Tuesday, and delivery Friday: the PR to the
     fork's main by noon, Codex fixes by about 2 PM, and the client demo the next Monday at 10:30 AM (Charles, Dec 7 and
     Dec 10; the lead follows the same days, fde-backend src/leads/prompts.js dayNote). */
  /* The week shown is anchored to the cohort's current week (S.data.week from the backend): this Monday,
     moved by whole weeks for an earlier or later week. Before 9 AM on a Monday it is still that Monday's week.
     A cohort's holiday weeks move the ticket and pull request days (cohort-days.js). */
  /* The usual days, for a browser that still holds a page from before cohort-days.js. */
  var USUAL = { tickets: 1, pr: 4, ticketsDay: "Tuesday", prDay: "Friday" };
  function rhythm(now, w) {
    var t = now || Date.now(), d = new Date(t); d.setHours(9, 0, 0, 0);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    if (w != null) d.setDate(d.getDate() + 7 * (Number(w) - curWeek()));
    var on = root.FDE_COHORT_DAYS ? root.FDE_COHORT_DAYS.days(S.cohort, d) : USUAL;
    var ask = d.getTime(), check = ask + on.tickets * 864e5, due = ask + on.pr * 864e5 + 3 * 36e5, fix = due + 2 * 36e5, demo = ask + 7 * 864e5 + 1.5 * 36e5;
    return { on: on, ask: ask, check: check, due: due, fix: fix, demo: demo, step: t < check - 9 * 36e5 ? "ask" : t < check + 15 * 36e5 ? "check" : "due" };
  }
  /* The thread an email belongs to: its subject without Re:/Fwd: and case. */
  function threadKey(subject) {
    var s = String(subject || "").trim();
    for (var i = 0; i < 5; i++) { var n = s.replace(/^(re|fwd?|fw)\s*:\s*/i, ""); if (n === s) break; s = n; }
    return s.toLowerCase().replace(/\s+/g, " ") || "(no subject)";
  }
  /* From Week 2 email goes to the week's stakeholders, not the chat lead (Charles, Dec 9: the feature lead is on chat;
     the main stakeholder and the stakeholders are on email, and sign-off is on the tickets by email; the Friday pull
     request goes to Codex and the trainer, with no lead sign-off). state.contact.email says which. */
  function mailRoster(d) {
    if (!d || !d.contact || d.contact.email !== "stakeholders" || !Array.isArray(d.stakeholders)) return [];
    return d.stakeholders.filter(function (p) { return p && typeof p.key === "string" && p.key && p.name; });
  }
  function personNote(p) { return p.main ? "main stakeholder" : p.approver ? "approves tickets" : ""; }
  function personLabel(p) { var n = personNote(p); return p.name + (p.title ? ", " + p.title : "") + (n ? " (" + n + ")" : ""); }
  /* One thread per person and subject: messages[].to is null for the week's lead, else "main" or a stakeholder key. */
  function mailKey(to, subject) { return (to ? String(to).toLowerCase() + ":" : "") + threadKey(subject); }
  /* The newest verdict per ticket file, newest first. */
  function latestTickets(reviews) {
    var by = {};
    (Array.isArray(reviews) ? reviews : []).forEach(function (r) {
      if (!r || !r.ticket) return;
      var k = String(r.ticket);
      if (!by[k] || (Number(r.at) || 0) >= (Number(by[k].at) || 0)) by[k] = r;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
  }
  function reviewLine(r) {
    var who = r.by || "A stakeholder", ok = r.verdict === "approved";
    return who + (ok ? " approved " : " sent back ") + r.ticket + (r.note ? ": " + r.note : ".");
  }
  /* Oldest first. The service stamps a learner's message and the lead's chat reply with the same time
     (fde-backend src/leads/graph.js: both use rt.now), so on a tie the learner's message goes first:
     a reply always sits under the message it answers. */
  function byTime(a, b) {
    return ((Number(a.at) || 0) - (Number(b.at) || 0)) || ((a.sender === "learner" ? 0 : 1) - (b.sender === "learner" ? 0 : 1));
  }
  /* Email messages -> threads, newest thread first. */
  function groupThreads(messages) {
    var by = {}, order = [];
    (Array.isArray(messages) ? messages : []).filter(function (m) { return m.channel === "email"; })
      .sort(byTime)
      .forEach(function (m) {
        var k = mailKey(m.to, m.subject);
        if (!by[k]) { by[k] = { key: k, to: m.to || null, from: null, subject: String(m.subject || "(no subject)").replace(/^(re|fwd?|fw)\s*:\s*/i, ""), msgs: [], at: 0, fromLead: false, fromMe: false, week: m.week }; order.push(k); }
        var t = by[k];
        t.msgs.push(m);
        t.at = Math.max(t.at, Number(m.at) || 0);
        if (m.sender === "learner") t.fromMe = true; else t.fromLead = true;
        if (m.sender !== "learner" && m.from) t.from = m.from;
      });
    return order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.at - a.at; });
  }
  /* Chat messages and notes -> day separators and sender groups (same sender, within five minutes), as sim.js logHtml. */
  function groupChat(messages, now) {
    var out = [], lastDay = "", g = null, today = new Date(now || Date.now()).toDateString();
    (Array.isArray(messages) ? messages : []).slice().sort(byTime).forEach(function (m) {
      var dk = new Date(Number(m.at) || 0).toDateString();
      if (dk !== lastDay) { out.push({ type: "day", label: dk === today ? "Today" : fmtDay(m.at) }); lastDay = dk; g = null; }
      if (m.channel === "email" || m.sender === "system" || m.note) { out.push({ type: "note", m: m }); g = null; return; }
      if (g && g.sender === m.sender && (Number(m.at) || 0) - g.at < GROUP_MS) { g.msgs.push(m); return; }
      g = { type: "group", sender: m.sender, at: Number(m.at) || 0, msgs: [m] };
      out.push(g);
    });
    return out;
  }
  /* The unread mark for a channel from the server's count: the time of the newest lead message the learner has seen. */
  function markFromCount(messages, channel, count) {
    var lead = (Array.isArray(messages) ? messages : []).filter(function (m) { return m.channel === channel && m.sender !== "learner"; })
      .map(function (m) { return Number(m.at) || 0; }).sort(function (a, b) { return b - a; });
    if (!(count > 0)) return lead[0] || 0;
    return lead[count] || 0;
  }
  /* A quoted reply travels as its first line, "> Who: text" (the service keeps plain text); split it back out. */
  function splitQuote(text) {
    var m = /^> ([^:\n]{1,80}): ([^\n]*)\n\n?([\s\S]*)$/.exec(String(text || ""));
    return m ? { quote: { who: m[1], text: m[2] }, text: m[3] } : { quote: null, text: String(text || "") };
  }
  function failWords(r, fallback) {
    var p = root.FDEAI && root.FDEAI.pauseInfo && root.FDEAI.pauseInfo(r.body);
    if (p) return p.message;
    if (r.body && typeof r.body.message === "string" && r.body.message.trim()) return r.body.message.trim().slice(0, 400);
    if (r.status === 0) return "You look offline. Check your connection and try again.";
    if (r.status === 401) return "Your sign-in has lapsed. Reload the page and sign in again.";
    return fallback;
  }

  /* ======================================================================== state */
  var D = null;          // the document
  var S = {
    data: null, sel: 1, view: "chat", folder: "inbox", mailSel: null, compose: false, busy: false, timer: null,
    seen: { chat: 0, email: 0 }, marked: false, expect: {}, pending: null, notes: {}, lastLeadAt: 0, open: [1], want: 0, ask: 0
  };
  var typing = "", quote = null, replyOpen = false, pinOpen = false, mention = null;
  var ws, rail, sw, list, main, side, live;

  function store(k, v) {
    try { if (v === undefined) return JSON.parse(root.localStorage.getItem(k) || "null"); root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: keep going */ }
    return null;
  }
  var REACT = {}, DRAFTS = {}, CHECK = {};

  /* ======================================================================== DOM helpers */
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
  function add(n, kids) {
    (Array.isArray(kids) ? kids : [kids]).forEach(function (k) {
      if (k == null || k === false || k === "") return;
      if (Array.isArray(k)) { add(n, k); return; }
      n.appendChild(typeof k === "object" ? k : D.createTextNode(String(k)));
    });
    return n;
  }
  /* h("button", { class: "x", "data-w": 3, text: "…" }, [children]); a value of null or false leaves the attribute out */
  function h(tag, a, kids) {
    var n = D.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = String(v);
      else if (k === "value") n.value = String(v);
      else n.setAttribute(k, v === true ? "" : String(v));
    });
    return add(n, kids);
  }
  function fill(n, kids) { n.replaceChildren(); return add(n, kids); }
  function vh(t) { return h("span", { class: "vh", text: t }); }
  /* an icon from the mockup's own path strings, built as SVG elements */
  function ico(markup, cls) {
    var s = D.createElementNS(SVG, "svg");
    s.setAttribute("class", cls || "sim-ico"); s.setAttribute("viewBox", "0 0 20 20");
    s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    String(markup).replace(/<(path|circle|rect)\b([^>]*?)\s*\/>/g, function (all, tag, attrs) {
      var e = D.createElementNS(SVG, tag);
      attrs.replace(/([\w-]+)="([^"]*)"/g, function (x, k, v) { e.setAttribute(k, v); return x; });
      s.appendChild(e);
      return all;
    });
    return s;
  }
  function say(t) { if (!live) return; live.textContent = ""; root.setTimeout(function () { live.textContent = t; }, 40); }
  function mq(q) { return !!(root.matchMedia && root.matchMedia(q).matches); }
  function wide() { return mq("(min-width: 768px)"); }
  function widest() { return mq("(min-width: 1100px)"); }
  function reduced() { return mq("(prefers-reduced-motion: reduce)"); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function low(s) { s = String(s || ""); var m = /^(\S+)\s+(\S+)/.exec(s); if (/^[A-Z0-9]{2,}\b/.test(s) || (m && /^[A-Z][a-z]/.test(m[2]))) return s; return s.charAt(0).toLowerCase() + s.slice(1); }

  /* ======================================================================== the week data (client-lead-data.js) */
  function CL() { return root.CLIENT_LEAD || { projects: {}, weeks: {} }; }
  function CW(w) { return CL().weeks[w] || null; }
  function projOf(w) { var x = CW(w); return x ? x.e : ""; }
  function projInfo(w) { return CL().projects[projOf(w)] || {}; }
  /* A week asked for in the link (client-lead.html?w=2#requirements, from a lesson's client ask). It only picks
     among weeks that are open; a closed or unknown week falls back to the usual choice. */
  function wantedWeek(search) {
    var m = /(?:^|[?&])w=(\d{1,2})(?:&|$)/.exec(String(search || ""));
    var w = m ? +m[1] : 0;
    return w && CW(w) ? w : 0;
  }
  function allWeeks() { return Object.keys(CL().weeks).map(Number).sort(function (a, b) { return a - b; }); }
  function openWeeks() { return S.open.slice(); }
  function curWeek() { return S.data ? Number(S.data.week) || 1 : Math.max.apply(null, S.open); }
  function isCur(w) { return w === curWeek(); }
  function dueLabel(w) { var r = rhythm(null, w == null ? S.sel : w); return fmtDay(r.due) + ", " + new Date(r.due).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function weekOf(m) { return m.week == null ? curWeek() : Number(m.week); }
  function lead() {
    var l = S.data && S.data.lead ? S.data.lead : {};
    return { name: l.name || "Client lead", title: l.title || "Client lead", initials: initials(l.name || "Client lead") };
  }
  /* The lead who spoke in week w. Each week of a client can have its own chat lead, so a
     past week takes the name the server sends on that week's lead messages (fde-backend src/leads/index.js:130, :153,
     leadForWeek(x.week)), not this week's lead. Dec 15: Week 1's chat showed the Week 2 lead once Week 2 began.
     Names come from /leads/state only. */
  function pastLeadName(w) {
    var n = "";
    msgs().forEach(function (m) { if (m.channel === "chat" && m.sender === "lead" && m.from && weekOf(m) === w) n = String(m.from); });
    return n;
  }
  function leadFor(w) {
    if (projOf(w) !== projOf(curWeek())) return { name: "Client lead", title: "Client lead", initials: "CL" };
    if (isCur(w)) return lead();
    var n = pastLeadName(w);
    return n ? { name: n, title: "Client lead", initials: initials(n) } : { name: "Client lead", title: "Client lead", initials: "CL" };
  }
  function msgs() { return S.data && Array.isArray(S.data.messages) ? S.data.messages : []; }
  function chatOf(w) {
    var out = msgs().filter(function (m) { return (m.channel === "chat" || m.sender === "system") && weekOf(m) === w; });
    if (S.pending && w === curWeek()) out = out.concat([S.pending]);
    return out.concat(S.notes[w] || []);
  }
  function chatUnread() {
    if (S.view === "chat") return 0;
    return msgs().filter(function (m) { return m.channel === "chat" && m.sender === "lead" && (Number(m.at) || 0) > S.seen.chat; }).length;
  }
  function threads() { return groupThreads(msgs()); }
  function thread(key) { return threads().filter(function (t) { return t.key === key; })[0] || null; }
  function threadUnread(t) { return t.msgs.some(function (m) { return m.sender !== "learner" && (Number(m.at) || 0) > S.seen.email; }); }
  function mailUnread() { return threads().filter(threadUnread).length; }
  function folderList(f) { return threads().filter(function (t) { return f === "sent" ? t.fromMe : t.fromLead; }); }
  function roster() { return mailRoster(S.data); }
  /* The week's ticket approver, from /leads/state's roster; null in a week without stakeholders. */
  function approver() { return roster().filter(function (p) { return p.approver; })[0] || null; }
  /* The other person on a thread: the writer's name the service sent, else the roster entry for its to, else the lead. */
  function whoOf(t) {
    if (t && t.from) return { name: t.from, initials: initials(t.from) };
    var p = t && t.to ? roster().filter(function (x) { return x.key === t.to; })[0] : null;
    if (p) return { name: p.name, initials: initials(p.name) };
    if (t && t.to === "main") return { name: "Main stakeholder", initials: "MS" };
    return lead();
  }
  function personAv(p) { return { name: p.name, initials: initials(p.name) }; }

  /* ======================================================================== the rail (sim.js 387-457) */
  function focusKey(el) {
    if (!el || !el.getAttribute) return null;
    var attrs = ["data-w", "data-t", "data-view-btn", "data-new-mail", "data-folder", "data-reply", "data-pin", "data-notes", "data-go", "data-fold", "data-grip", "data-side-hide", "data-side-show", "data-layout-reset"];
    for (var i = 0; i < attrs.length; i++) if (el.hasAttribute(attrs[i])) return "[" + attrs[i] + (el.getAttribute(attrs[i]) ? '="' + String(el.getAttribute(attrs[i])).replace(/"/g, "") + '"' : "") + "]";
    var m = el.closest && el.closest(".sim-msg");
    if (m) {
      if (el.hasAttribute("data-quote")) return '[data-id="' + m.getAttribute("data-id") + '"] [data-quote]';
      if (el.hasAttribute("data-react")) return '[data-id="' + m.getAttribute("data-id") + '"] .sim-acts [data-react="' + el.getAttribute("data-react") + '"]';
    }
    if (el.id) return "#" + el.id;
    return null;
  }
  function keep(region, fn) {
    var a = D.activeElement, k = region && region.contains(a) ? focusKey(a) : null;
    fn();
    if (k) { var n = region.querySelector(k); if (n) n.focus(); }
  }
  function avatar(l, cls) { return h("span", { class: "sim-av " + (cls || ""), "aria-hidden": "true", text: l.initials }); }
  function aiMark() { return root.FDEAI && root.FDEAI.mark ? root.FDEAI.mark("AI") : null; }
  function badge(n) { return n ? h("span", { class: "sim-badge num" }, [vh(", "), String(n), vh(" unread")]) : null; }
  function lastMsg(w) { var ms = chatOf(w).filter(function (m) { return !m.note && m.sender !== "system"; }); return ms[ms.length - 1] || null; }
  function preview(w) { var m = lastMsg(w); if (!m) return ""; return (m.sender === "learner" ? "You: " : "") + splitQuote(m.body).text.replace(/\s+/g, " "); }
  function renderRail() { keep(rail, drawRail); }
  function drawRail() {
    sw.replaceChildren.apply(sw, [["chat", "Chat", chatUnread()], ["email", "Email", mailUnread()]].map(function (v) {
      return h("button", { type: "button", class: "sim-sw", "data-view-btn": v[0], "aria-pressed": String(S.view === v[0]) }, [v[1], badge(v[2])]);
    }));
    if (S.view === "email") { list.replaceChildren(mailRail()); return; }
    var by = {}, order = [];
    openWeeks().forEach(function (w) { var e = projOf(w); if (!by[e]) { by[e] = []; order.push(e); } by[e].push(w); });
    list.replaceChildren.apply(list, order.map(function (e) {
      var p = CL().projects[e] || {}, ws0 = CL().projects[e] ? CL().projects[e].weeks : by[e];
      return h("div", { class: "sim-group" }, [
        h("h4", { class: "sim-group-h" }, [p.label || e, h("span", { text: (p.team || "Solo") + ", Weeks " + ws0[0] + " to " + ws0[ws0.length - 1] })]),
        h("ul", null, by[e].map(function (w) {
          var l = leadFor(w), m = lastMsg(w), cur = w === S.sel, u = cur && S.view === "chat" ? 0 : (isCur(w) ? chatUnread() : 0);
          return h("li", null, h("button", { type: "button", class: "sim-conv", "data-w": w, "aria-current": cur ? "true" : null, "data-unread": u ? true : null }, [
            avatar(l, "sim-av-s"),
            h("span", { class: "sim-conv-t" }, [
              h("span", { class: "sim-conv-top" }, [h("b", { text: l.name }), m ? h("time", { class: "num", text: fmt(m.at).replace(/^[A-Z][a-z]{2} \d+, /, "") }) : null]),
              h("span", { class: "sim-conv-pre" }, [h("span", { class: "sim-wk num" }, ["W" + w, vh("eek " + w + ", " + (CW(w) ? CW(w).label : ""))]), " ", preview(w)])
            ]),
            u ? [h("span", { class: "sim-udot", "aria-hidden": "true" }), vh(", " + u + " unread")] : null
          ]));
        }))
      ]);
    }));
  }
  var FOLDERS = [["inbox", "Inbox", I.inbox], ["sent", "Sent", I.sent]];
  function mailRail() {
    var l = lead(), p = projInfo(curWeek());
    return h("div", { class: "sim-group" }, [
      h("p", { class: "sim-newmail" }, h("button", { type: "button", class: "btn btn-primary", "data-new-mail": true, disabled: S.data && S.data.paused ? true : null }, [ico(I.pen), "New email"])),
      h("h4", { class: "sim-group-h", text: "Folders" }),
      h("ul", null, FOLDERS.map(function (f) {
        var n = f[0] === "inbox" ? badge(mailUnread()) : h("span", { class: "sim-fcount num", text: folderList("sent").length });
        return h("li", null, h("button", { type: "button", class: "sim-folder", "data-folder": f[0], "aria-current": S.folder === f[0] ? "true" : null }, [ico(f[2]), h("span", { text: f[1] }), n]));
      })),
      h("h4", { class: "sim-group-h", text: "Contacts" }),
      roster().length ? h("ul", { class: "sim-contacts" }, roster().map(function (x) {
        var n = personNote(x);
        return h("li", { class: "sim-person" }, [avatar(personAv(x), "sim-av-s"), h("span", null, [h("b", null, [x.name, aiMark()]), h("span", { text: (x.title || "") + (n ? ", " + n : "") })])]);
      }))
        : h("ul", { class: "sim-contacts" }, h("li", { class: "sim-person" }, [avatar(l, "sim-av-s"), h("span", null, [h("b", null, [l.name, aiMark()]), h("span", { text: p.label || "" })])]))
    ]);
  }
  function arrows(e, sel, scope) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    var bs = $$(sel, scope), i = bs.indexOf(D.activeElement); if (i < 0) return;
    e.preventDefault(); bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus();
  }

  /* ======================================================================== chat (sim.js 459-600) */
  function people() { var l = lead(); return [{ role: l.name, sub: l.title, l: l }]; }
  /* message text: @mentions of the lead marked, `code` as code */
  function rich(text) {
    var names = people().map(function (p) { return escRe(p.role); }).filter(Boolean);
    var re = new RegExp("(`[^`]+`" + (names.length ? "|@(?:" + names.join("|") + ")" : "") + ")", "gi"), out = [];
    String(text).split(re).forEach(function (part, i) {
      if (!part) return;
      if (i % 2 === 0) out.push(part);
      else if (part.charAt(0) === "`") out.push(h("code", { text: part.slice(1, -1) }));
      else out.push(h("span", { class: "sim-mention", text: part }));
    });
    return out;
  }
  /* plain lines become paragraphs; a run of "| a | b |" lines becomes a small table (sim.js body()) */
  function body(text, leadIn) {
    var out = [], rows = null, para = [];
    function flushP() { if (para.length) { var p = h("p"); para.forEach(function (l, i) { if (i) p.appendChild(h("br")); add(p, rich(l)); }); out.push(p); para = []; } }
    function flushT() {
      if (!rows) return;
      var cells = rows.map(function (r) { return r.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map(function (c) { return c.trim(); }); })
        .filter(function (r) { return !r.every(function (c) { return /^:?-{2,}:?$/.test(c); }); });
      out.push(h("div", { class: "sim-tbl", tabindex: "0", role: "region", "aria-label": "Table" }, h("table", null, [
        h("thead", null, h("tr", null, cells[0].map(function (c) { return h("th", { scope: "col" }, rich(c)); }))),
        h("tbody", null, cells.slice(1).map(function (r) { return h("tr", null, r.map(function (c) { return h("td", null, rich(c)); })); }))
      ])));
      rows = null;
    }
    String(text).split("\n").forEach(function (l) {
      if (/^\s*\|.*\|\s*$/.test(l)) { flushP(); (rows = rows || []).push(l); }
      else { flushT(); if (l.trim()) para.push(l); else flushP(); }
    });
    flushT(); flushP();
    if (out[0] && out[0].tagName === "P") out[0].insertBefore(leadIn, out[0].firstChild); else out.unshift(h("p", { class: "vh" }, leadIn));
    return out;
  }
  function msgEl(m, isNew) {
    var react = REACT[m.id] || {}, other = m.sender !== "learner", q = splitQuote(m.body);
    var shown = other ? REACTS.filter(function (r) { return react[r[0]]; }).map(function (r) {
      return h("button", { type: "button", class: "sim-react", "data-react": r[0], "aria-pressed": "true", "aria-label": "Remove reaction: " + r[1] }, [ico(r[2]), h("span", { text: r[1] })]);
    }) : [];
    return h("div", { class: "sim-msg", "data-id": m.id, "data-new": isNew ? true : null }, [
      q.quote ? h("blockquote", { class: "sim-quote" }, [h("b", { text: q.quote.who }), " " + q.quote.text]) : null,
      body(q.text, vh(fmt(m.at) + ": ")),
      shown.length ? h("div", { class: "sim-reacts" }, shown) : null,
      m.id === "pending" ? null : h("div", { class: "sim-acts", role: "group", "aria-label": "Message actions" }, [
        h("button", { type: "button", class: "sim-act", "data-quote": true, "aria-label": "Reply with a quote", title: "Reply with a quote" }, ico(I.reply)),
        other ? REACTS.map(function (r) {
          return h("button", { type: "button", class: "sim-act", "data-react": r[0], "aria-pressed": String(!!react[r[0]]), "aria-label": "React: " + r[1], title: r[1] }, ico(r[2]));
        }) : null
      ])
    ]);
  }
  function noteEl(m, isNew) {
    var k = m.note || "cited", d = NOTE[k] || NOTE.cited;
    return h("li", { class: "sim-note", "data-k": k, "data-new": isNew ? true : null }, [ico(d[1]), h("span", null, [h("b", { text: d[0] + ":" }), " " + (m.body || "")])]);
  }
  function logEls(w, newIds) {
    var l = leadFor(w);
    return groupChat(chatOf(w)).map(function (x) {
      if (x.type === "day") return h("li", { class: "sim-day" }, h("span", { text: x.label }));
      if (x.type === "note") return noteEl(x.m, newIds && newIds.indexOf(x.m.id) >= 0);
      var me = x.sender === "learner";
      return h("li", { class: "sim-grp", "data-from": me ? "me" : "lead" }, [
        me ? h("span", { class: "sim-av sim-av-me", "aria-hidden": "true", text: "You" }) : avatar(l),
        h("div", { class: "sim-grp-b" }, [
          h("p", { class: "sim-grp-h" }, [h("b", { text: me ? "You" : l.name }), me ? null : aiMark(), " ", h("time", { class: "num", datetime: new Date(x.at).toISOString(), text: fmt(x.at) })]),
          x.msgs.map(function (m) { return msgEl(m, !!(newIds && newIds.indexOf(m.id) >= 0)); })
        ])
      ]);
    });
  }
  function backBtn(attr, label) { var a = { type: "button", class: "icon-btn sim-back", "aria-label": label }; a[attr] = true; return h("button", a, ico(I.back)); }
  // The live ask wins; then the week's pin (the lead service's ask); then the mockup's one-line ask.
  function pinnedAsk(x, live, full) {
    if (live) return { line: live.title || (x.pin && x.pin.title) || x.askLine || "", full: live.request || "" };
    if (x.pin) return { line: x.pin.title || "", full: x.pin.request || "" };
    return { line: x.askLine || "", full: full || "" };
  }
  function askOf(w) {
    var x = CW(w) || {}, c = root.CLIENT && x.e && CL().projects[x.e] ? root.CLIENT[CL().projects[x.e].client] : null;
    var cw = c && c.weeks ? c.weeks[w] : null;
    return pinnedAsk(x, isCur(w) && S.data && S.data.ask ? S.data.ask : null, cw ? String(cw.ask || "").replace(/<\/?code>/g, "") : "");
  }
  function drawChat(focusHead) {
    var w = S.sel, l = leadFor(w), cur = isCur(w), paused = !!(S.data && S.data.paused), ask = askOf(w);
    main.removeAttribute("aria-label"); main.setAttribute("aria-labelledby", "sim-main-h");
    var pres = paused ? "unavailable right now" : low(l.title);
    var compose = cur && !paused ? h("form", { class: "sim-compose", id: "sim-form", novalidate: true }, [
      h("div", { class: "sim-qprev", id: "sim-qprev", hidden: true }),
      h("div", { class: "sim-prompts", role: "group", "aria-label": "Quick prompts" }, PROMPTS.map(function (q) { return h("button", { type: "button", class: "chip sim-prompt", "data-prompt": true, text: q }); })),
      h("div", { class: "sim-row" }, [
        h("button", { type: "button", class: "icon-btn sim-atbtn", "data-at": true, "aria-label": "Mention a lead" }, ico(I.at)),
        h("div", { class: "sim-inwrap" }, [
          h("label", { class: "vh", for: "sim-in", text: "Message the Week " + w + " conversation" }),
          h("textarea", { id: "sim-in", rows: "1", maxlength: String(MAX_CHAT), placeholder: "Ask a question, argue for a change, or play back what you heard…", enterkeyhint: "send", "aria-autocomplete": "list", "aria-controls": "sim-mention", "aria-expanded": "false" }),
          h("ul", { class: "sim-mbox", id: "sim-mention", role: "listbox", "aria-label": "People to mention", hidden: true })
        ]),
        h("button", { type: "submit", class: "btn btn-primary sim-send", disabled: S.busy ? true : null, text: "Send" })
      ]),
      h("p", { class: "sim-kbd", text: "Enter sends, Shift+Enter adds a line, @ mentions a lead." }),
      h("p", { class: "sim-limit", id: "sim-limit", role: "status", text: usageWord(S.data && S.data.limits) })
    ]) : h("p", { class: "sim-ro", text: paused ? firstName(l.name) + " is unavailable right now. Your trainer will be in touch." : "Week " + w + " is closed. Its messages stay here to read." });
    main.replaceChildren(
      h("header", { class: "sim-th-head" }, [
        backBtn("data-back", "Back to conversations"),
        h("span", { class: "sim-stack" }, avatar(l)),
        h("div", { class: "sim-th-t" }, [
          h("h3", { id: "sim-main-h", tabindex: "-1", text: "Week " + w + ", " + (CW(w) ? CW(w).label : "") }),
          h("p", { class: "sim-th-meta" }, [h("span", { class: "sim-pres", "data-p": paused ? "away" : null, text: l.name + ", " + pres }),
            cur && approver() ? h("span", { text: "Approves tickets by email: " + approver().name }) : null])
        ]),
        h("button", { type: "button", class: "icon-btn sim-notes-btn", "data-notes": true, "aria-label": "Your notes for Week " + w }, ico(I.notes))
      ]),
      h("div", { class: "sim-pin", id: "sim-pin" }, [
        ico(I.pin),
        h("div", { class: "sim-pin-t" }, [
          h("p", { class: "sim-pin-k", text: "This week’s ask" }),
          h("p", { class: "sim-pin-line", text: ask.line }),
          h("div", { class: "sim-pin-full", id: "sim-pin-full", hidden: pinOpen ? null : true }, [
            h("blockquote", null, h("p", { text: ask.full || ask.line })),
            h("p", { class: "sim-pin-from", text: "As written, from " + l.name + ". Due " + dueLabel() + "." })
          ])
        ]),
        h("button", { type: "button", class: "linkish sim-pin-b", "data-pin": true, "aria-expanded": String(pinOpen), "aria-controls": "sim-pin-full", text: pinOpen ? "Less" : "Full ask" })
      ]),
      h("ol", { class: "sim-log", id: "sim-log", "aria-label": "Messages, Week " + w, tabindex: "0" }, logEls(w)),
      h("p", { class: "sim-typing", id: "sim-typing", hidden: typing && cur ? null : true }, [
        h("span", { class: "sim-dots", "aria-hidden": "true" }, [h("i"), h("i"), h("i")]), h("span", { id: "sim-typing-t", text: typing })
      ]),
      compose
    );
    renderQuote(); scrollLog(); watchCompose();
    if (focusHead) $("#sim-main-h").focus();
  }
  var composeRO = null;
  function watchCompose() {
    var f = $("#sim-form"); if (!f) return;
    function set() { D.body.style.setProperty("--cl-compose-h", Math.ceil(f.getBoundingClientRect().height) + "px"); }
    if (composeRO) composeRO.disconnect();
    if (root.ResizeObserver) { composeRO = new root.ResizeObserver(set); composeRO.observe(f); } else set();
  }
  function scrollLog() { var log = $("#sim-log"); if (log) log.scrollTop = log.scrollHeight; }
  function refreshLog(newIds) {
    if (S.view !== "chat") return;
    var log = $("#sim-log"); if (!log) return;
    keep(log, function () { log.replaceChildren.apply(log, logEls(S.sel, reduced() ? null : newIds)); });
    scrollLog();
  }
  function renderQuote() {
    var box = $("#sim-qprev"); if (!box) return;
    if (!quote || quote.w !== S.sel) { box.hidden = true; box.replaceChildren(); return; }
    box.hidden = false;
    box.replaceChildren(h("p", null, [h("b", { text: "Replying to " + quote.who }), " " + quote.text]), h("button", { type: "button", class: "linkish", "data-unquote": true, text: "Remove quote" }));
  }
  function setTyping(label) {
    typing = label || "";
    var t = $("#sim-typing"); if (!t) return;
    t.hidden = !label; $("#sim-typing-t").textContent = typing;
    if (label) scrollLog();
  }
  function autoGrow(t) { if (!t) return; t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight + 2, 160) + "px"; }
  function setLimit(text, tone) { var n = $("#sim-limit"); if (!n) return; n.textContent = text || ""; if (tone) n.setAttribute("data-tone", tone); else n.removeAttribute("data-tone"); }

  /* @mentions: a small listbox under the composer (sim.js 662-692) */
  function closeMention() {
    mention = null; var box = $("#sim-mention"), inp = $("#sim-in"); if (!box) return;
    box.hidden = true; box.replaceChildren(); inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant");
  }
  function drawMention() {
    var box = $("#sim-mention"), inp = $("#sim-in"); if (!box || !mention) return;
    if (!mention.list.length) { closeMention(); return; }
    box.hidden = false; inp.setAttribute("aria-expanded", "true");
    box.replaceChildren.apply(box, mention.list.map(function (p, i) {
      return h("li", { role: "option", id: "sim-mo-" + i, "data-mo": i, "aria-selected": String(i === mention.i) }, [avatar(p.l, "sim-av-xs"), h("span", null, [h("b", { text: p.role }), h("span", { text: p.sub })])]);
    }));
    inp.setAttribute("aria-activedescendant", "sim-mo-" + mention.i);
  }
  function updateMention() {
    var inp = $("#sim-in"); if (!inp) return;
    var before = inp.value.slice(0, inp.selectionStart), m = /(^|\s)@([^\s@]*)$/.exec(before);
    if (!m) { closeMention(); return; }
    var q = m[2].toLowerCase();
    mention = { at: before.length - m[2].length - 1, q: m[2], list: people().filter(function (p) { return !q || p.role.toLowerCase().indexOf(q) >= 0; }), i: 0 };
    drawMention();
  }
  function pickMention(i) {
    var inp = $("#sim-in"); if (!mention || !mention.list[i]) return;
    var role = mention.list[i].role, end = mention.at + 1 + mention.q.length;
    inp.value = inp.value.slice(0, mention.at) + "@" + role + " " + inp.value.slice(end);
    var pos = mention.at + role.length + 2; closeMention(); inp.focus(); inp.setSelectionRange(pos, pos); autoGrow(inp);
  }

  /* ======================================================================== email (sim.js 766-960) */
  function mailStatus(t) {
    var last = t.msgs[t.msgs.length - 1];
    if (last.sender === "learner") {
      var due = S.expect[t.key];
      if (due) { var mins = Math.max(0, Math.ceil((due - Date.now()) / 60000)); return mins ? "Reply expected in " + span(mins) : "Reply arriving"; }
      return "Sent";
    }
    return threadUnread(t) ? "New" : "Replied";
  }
  function setMpane(v) { var m = $("#sim-mail"); if (m) m.setAttribute("data-mpane", v); }
  function drawMail(focusHead) {
    main.removeAttribute("aria-labelledby"); main.setAttribute("aria-label", "Email");
    main.replaceChildren(h("div", { class: "sim-mail", id: "sim-mail", "data-mpane": S.compose || thread(S.mailSel) ? "read" : "list" }, [
      h("p", { class: "sim-notice" }, [ico(I.clock), h("span", null, [h("b", { text: "In real client work replies can take days." }), " Here your first email of the day gets an answer in 20 to 30 minutes, and later ones come faster, down to 5 to 10. Ask early: a slow answer can still block you. Your client team works 8 AM to 6 PM ET on weekdays, so if someone gives you a working figure late in the day, they'll confirm it or send a correction the next morning."])]),
      h("section", { class: "sim-mlist", id: "sim-mlist", "aria-labelledby": "sim-mlist-h" }),
      h("section", { class: "sim-read", id: "sim-read", "aria-label": "Reading pane" })
    ]));
    drawMailList(); drawReader();
    if (focusHead) { var hd = $(S.compose || thread(S.mailSel) ? "#sim-main-h" : "#sim-mlist-h"); if (hd) hd.focus(); }
  }
  function drawMailList() {
    var box = $("#sim-mlist"); if (!box) return;
    keep(box, function () {
      var ts = folderList(S.folder), name = S.folder === "sent" ? "Sent" : "Inbox", p = projInfo(curWeek());
      box.replaceChildren(
        h("header", { class: "sim-mhead" }, [backBtn("data-back", "Back to folders"), h("h3", { id: "sim-mlist-h", tabindex: "-1" }, [name + " ", h("span", { class: "num", text: ts.length })])]),
        ts.length ? h("ul", { class: "sim-mrows", "aria-labelledby": "sim-mlist-h" }, ts.map(function (t) {
          var m = t.msgs[t.msgs.length - 1], cur = S.mailSel === t.key && !S.compose, un = threadUnread(t), who = whoOf(t);
          return h("li", null, h("button", { type: "button", class: "sim-mrow", "data-t": t.key, "aria-current": cur ? "true" : null, "data-unread": un ? true : null }, [
            avatar(who, "sim-av-s"),
            h("span", { class: "sim-mrow-t" }, [
              h("span", { class: "sim-mrow-top" }, [h("b", { text: (S.folder === "sent" ? "To " : "") + who.name }), h("time", { class: "num", text: fmt(t.at) })]),
              h("span", { class: "sim-mrow-subj" }, [un ? vh("Unread. ") : null, t.subject]),
              h("span", { class: "sim-conv-pre" }, [DRAFTS[t.key] ? [h("span", { class: "sim-draft-k", text: "Draft" }), " "] : null, (m.sender === "learner" ? "You: " : "") + String(m.body || "").replace(/\s+/g, " ")]),
              h("span", { class: "sim-mrow-meta" }, [(p.label || "") + ", ", h("span", { "data-status": t.key, text: low(mailStatus(t)) })])
            ])
          ]));
        })) : h("p", { class: "sim-empty sim-pad", text: S.folder === "sent" ? "Nothing sent yet." : "No email yet." })
      );
    });
  }
  function meAv() { return h("span", { class: "sim-av sim-av-me sim-av-s", "aria-hidden": "true", text: "You" }); }
  function winEl(mode, t) {
    var neu = mode === "new", l = lead(), p = projInfo(curWeek()), last = t ? t.msgs[t.msgs.length - 1] : null;
    var hid = neu ? "sim-main-h" : "sim-win-h", d = DRAFTS[neu ? "new" : t.key], ros = roster(), who = t ? whoOf(t) : l;
    // From Week 2 the learner picks who an email is for: no default, so the choice is theirs (stakeholder-site-spec.md).
    // A reply goes back to the thread's person; an older thread with no person (the lead's) asks again.
    var pick = ros.length && (neu || !t.to), want = d && d.to ? d.to : "";
    return h("form", { class: "sim-win", id: "sim-mail-form", "data-mode": mode, novalidate: true, "aria-labelledby": hid }, [
      h("div", { class: "sim-win-bar" }, [
        h(neu ? "h3" : "h4", { id: hid, tabindex: "-1", text: neu ? "New message" : "Reply" }),
        h("button", { type: "button", class: "icon-btn", "data-discard": true, "aria-label": "Discard " + (neu ? "new message" : "reply") }, ico(I.x))
      ]),
      h("div", { class: "sim-win-f" }, [
        pick ? [h("label", { for: "sim-to", class: "sim-win-k", text: "To" }), h("select", { id: "sim-to", required: true, "aria-describedby": "sim-err" },
            [h("option", { value: "", selected: want ? null : true, text: "Choose who this is for" })].concat(ros.map(function (x) { return h("option", { value: x.key, selected: want === x.key ? true : null, text: personLabel(x) }); })))]
          : neu ? [h("label", { for: "sim-to", class: "sim-win-k", text: "To" }), h("select", { id: "sim-to" }, h("option", { value: "lead", selected: true, text: l.name + ", " + (p.label || "") }))]
          : [h("span", { class: "sim-win-k", id: "sim-to-k", text: "To" }), h("ul", { class: "sim-chips", "aria-labelledby": "sim-to-k" }, h("li", { class: "sim-chip", text: who.name }))],
        h("label", { for: "sim-subj", class: "sim-win-k", text: "Subject" }),
        h("input", { id: "sim-subj", type: "text", autocomplete: "off", spellcheck: "true", maxlength: "200", value: d && d.subj != null ? d.subj : neu ? "" : "Re: " + t.subject }),
        h("label", { for: "sim-body", class: "sim-win-k", text: "Message" }),
        h("textarea", { id: "sim-body", rows: neu ? "9" : "6", maxlength: String(MAX_EMAIL), placeholder: "Set the expectation, the evidence boundary, the owner and the next step…", value: d ? d.body : "" })
      ]),
      last ? h("details", { class: "sim-quoted" }, [h("summary", { text: "Quoted email" }), h("blockquote", null, [
        h("p", { class: "sim-quoted-h", text: "On " + fmtWhen(last.at) + ", " + (last.sender === "learner" ? "you" : last.from || who.name) + " wrote:" }), h("p", { text: last.body || "" })
      ])]) : null,
      h("p", { class: "sim-err", id: "sim-err", role: "alert" }),
      h("div", { class: "sim-win-acts" }, [
        h("button", { type: "submit", class: "btn btn-primary", disabled: S.busy ? true : null, text: "Send" }),
        h("button", { type: "button", class: "btn btn-quiet", "data-save-draft": true, text: "Save draft" }),
        h("button", { type: "button", class: "linkish", "data-discard": true, text: "Discard" }),
        h("span", { class: "sim-saved", id: "sim-saved", role: "status", text: d && d.at ? "Draft saved " + fmt(d.at) : "" })
      ])
    ]);
  }
  function drawReader() {
    var box = $("#sim-read"); if (!box) return;
    var vals = {}, act = D.activeElement, actId = box.contains(act) ? act.id : null, k = box.contains(act) ? focusKey(act) : null, sel = null;
    ["sim-subj", "sim-body", "sim-to"].forEach(function (id) { var e = $("#" + id); if (e) vals[id] = e.value; });
    if (actId && act.selectionStart != null) sel = [act.selectionStart, act.selectionEnd];
    var t = thread(S.mailSel), p = projInfo(curWeek()), paused = !!(S.data && S.data.paused);
    if (S.compose) box.replaceChildren(h("div", { class: "sim-rpad" }, winEl("new")));
    else if (!t) box.replaceChildren(h("div", { class: "sim-read-empty" }, [ico(I.inbox), h("p", { text: "Select an email to read it, or write a new one." })]));
    else {
      var waiting = t.msgs[t.msgs.length - 1].sender === "learner", who = whoOf(t);
      box.replaceChildren(
        h("header", { class: "sim-th-head" }, [
          backBtn("data-mback", "Back to " + (S.folder === "sent" ? "Sent" : "Inbox")),
          h("div", { class: "sim-th-t" }, [h("h3", { id: "sim-main-h", tabindex: "-1", text: t.subject }),
            h("p", { class: "sim-th-meta" }, [h("span", { text: (p.label || "") + (t.week ? ", Week " + t.week : "") }), h("span", { "data-status": t.key, text: mailStatus(t) })])]),
          h("button", { type: "button", class: "btn btn-outline sim-replybtn", "data-reply": true, "aria-expanded": String(replyOpen), disabled: replyOpen || paused ? true : null }, [ico(I.reply), "Reply"])
        ]),
        h("div", { class: "sim-rpad" }, [
          h("ol", { class: "sim-mails", "aria-label": "Messages in this email" }, t.msgs.map(function (m, i) {
            var me = m.sender === "learner", isLast = i === t.msgs.length - 1, due = S.expect[t.key];
            return h("li", { class: "sim-mailmsg", "data-from": me ? "me" : "sponsor" }, [
              h("div", { class: "sim-mailmsg-h" }, [me ? meAv() : avatar(m.from ? personAv({ name: m.from }) : who, "sim-av-s"), h("p", null, [h("b", null, [me ? "You" : m.from || who.name, me ? null : aiMark()]), h("span", { text: "To " + (me ? who.name : "you") })]), h("time", { class: "num", text: fmt(m.at) })]),
              h("p", { class: "sim-mailmsg-b", text: m.body || "" }),
              me && isLast && due ? h("p", { class: "sim-expect" }, [ico(I.clock), "Expected reply: " + span(Math.max(1, (due - (Number(m.at) || Date.now())) / 60000))]) : null
            ]);
          })),
          waiting ? h("p", { class: "sim-wait" }, h("span", { class: "num", "data-status": t.key, text: mailStatus(t) })) : null,
          replyOpen ? winEl("reply", t) : null
        ])
      );
    }
    Object.keys(vals).forEach(function (id) { var e = $("#" + id); if (e) e.value = vals[id]; });
    var n = actId ? $("#" + actId) : k ? box.querySelector(k) : null;
    if (n) { n.focus(); if (sel) try { n.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text field */ } }
  }
  function openMail(key, user) {
    var t = thread(key); if (!t) return;
    S.mailSel = key; S.compose = false; replyOpen = false;
    if (folderList(S.folder).indexOf(t) < 0 && !folderList(S.folder).some(function (x) { return x.key === key; })) S.folder = t.fromLead ? "inbox" : "sent";
    markSeen("email");
    renderRail(); drawMailList(); drawReader(); setMpane("read");
    if (user) { setPane("main"); if (!widest()) $("#sim-main-h").focus(); else { var r = $('.sim-mrow[data-t="' + key.replace(/"/g, "") + '"]', main); if (r) r.focus(); } }
  }
  function startCompose() {
    if (S.data && S.data.paused) return;
    S.compose = true; replyOpen = false;
    if (S.view !== "email") { S.view = "email"; renderRail(); drawMail(false); } else drawReader();
    setMpane("read"); setPane("main"); var s = $("#sim-subj"); if (s) s.focus();
  }
  // The Sign-off card's button: a new email to whoever approves this week's tickets (the approver stakeholder from
  // Week 2, the lead in Week 1), with a subject. A draft the learner already started is kept as it is.
  function ticketsDraft(w, ros, prev) {
    if (prev && (prev.body || prev.subj)) return prev;
    var ap = (ros || []).filter(function (x) { return x.approver; })[0];
    return { body: "", subj: "Week " + w + " tickets for sign-off", to: ap ? ap.key : "", at: Date.now() };
  }
  function emailTickets() {
    if (S.data && S.data.paused) return;
    DRAFTS["new"] = ticketsDraft(S.sel, roster(), DRAFTS["new"]);
    startCompose();
    var b = $("#sim-body"); if (b) b.focus();
  }
  function openReply() {
    if (!thread(S.mailSel)) return;
    replyOpen = true; drawReader();
    var b = $("#sim-body"); if (b) { b.focus(); try { b.setSelectionRange(b.value.length, b.value.length); } catch (er) { /* fine */ } }
  }
  function saveDraft() {
    var key = S.compose ? "new" : S.mailSel, b = $("#sim-body"), s = $("#sim-subj");
    var to = $("#sim-to");
    DRAFTS[key] = { body: b ? b.value : "", subj: s ? s.value : "", to: to && to.value !== "lead" ? to.value : "", at: Date.now() };
    store(KEYS.drafts, DRAFTS); drawMailList();
    var sv = $("#sim-saved"); if (sv) sv.textContent = "Draft saved " + fmt(DRAFTS[key].at);
  }

  /* ======================================================================== the notes column (sim.js 963-1010) */
  function drawSideSafe() { if (LAY() && LAY().hold()) return; keep(side, drawSide); }
  // Who approves this week\u2019s tickets: /leads/state ticketsBy (fde-backend), else the lead (Week 1, Dana).
  function ticketsByName(l) { return (S.data && typeof S.data.ticketsBy === "string" && S.data.ticketsBy) || l.name; }
  function signoffsOf(w) { return (S.data && Array.isArray(S.data.signoffs) ? S.data.signoffs : []).filter(function (s) { return isCur(w) && (s.week == null || Number(s.week) === w); }); }
  // The notes column, shorter (Charles, Dec 9: "definitely put the code review and the tickets up there"; "deadline
  // should stay"; "The coded review should be at the top"; "Just put the date ... Friday 12/11, Tuesday 12/8").
  // Order: Code review, Tickets (with the deadlines), Decisions and questions, People, the foot. The task list and the
  // This week card are no longer shown; their data is untouched.
  function shortDay(ms) { var d = new Date(Number(ms)); return d.toLocaleDateString([], { weekday: "short" }) + " " + (d.getMonth() + 1) + "/" + d.getDate(); }
  var TWORD = { approved: "Approved", changes_requested: "Sent back" };
  // One row per ticket: /leads/state tickets (fde-backend, by number) when the backend sends it, else the newest verdict
  // per ticket from ticketReviews.
  function ticketRows(d) {
    d = d || {};
    if (Array.isArray(d.tickets)) return d.tickets;
    return latestTickets(d.ticketReviews).map(function (x) { return { key: null, title: x.ticket, verdict: x.verdict, note: x.note }; });
  }
  // The dates the learner plans around: tickets to the approver (Tuesday), the pull request (Friday noon), the fixes
  // for Codex's review (Friday about 2 PM), the demo of that pull request (the next Monday, 10:30 AM). "now" marks the
  // one they're working toward.
  function deadlines(r, who, now) {
    var list = [["check", "Tickets to " + who, r.check], ["due", "Pull request", r.due], ["fix", "Codex fixes", r.fix], ["demo", "Demo", r.demo]];
    return list.map(function (x) {
      var s = x[0] === "demo" ? (now > r.fix ? "now" : "next")
        : x[0] === "fix" ? (now > r.fix ? "past" : now > r.due ? "now" : "next")
        : x[0] === r.step && now <= r.due ? "now" : x[2] < now ? "past" : "next";
      return { key: x[0], label: x[1], at: x[2], s: s };
    });
  }
  /* The learner's own layout (client-layout.js, Charles, Dec 18: "allow the chat sections to be draggable &
     collapsible"): each notes card has a fold button on its title and a grip that moves it; the order and folds live
     in this browser only. Without client-layout.js the cards keep their usual order and open state. */
  function LAY() { return root.FDE_CLIENT_LAYOUT || null; }
  function folded(id) { return LAY() ? LAY().folded(id) : id === "people"; }
  function arranged(items) { return LAY() ? LAY().arrange(items) : items.map(function (x) { return x.node; }); }
  function foldBtn(id, label, sum) {
    var f = folded(id);
    return h("button", { type: "button", class: "nc-fold", "data-fold": id, "aria-expanded": String(!f), "aria-controls": "nc-b-" + id },
      [ico(I.chev, "sim-ico nc-chev"), h("span", { class: "nc-t", text: label }), sum ? h("span", { class: "nc-sum num", text: sum }) : null]);
  }
  function grip(key, label) {
    return h("button", { type: "button", class: "nc-grip", "data-grip": key, "aria-label": "Move " + label + ". Up and down arrow keys move it; you can also drag it.", title: "Drag to move" }, ico(I.grip, "sim-ico"));
  }
  // Code review: codex-review.js fills #pg-codex (open pull requests in the learner's fork, Ask Codex once a day, the
  // week's final review). The node is built once and moved into each redraw, so what the script drew stays. Until a
  // pull request is open (or reviews aren't switched on), only the one line shows (client-lead.css .sim-cx).
  var cxBox = null, cxBooted = false;
  function codexBox() {
    if (cxBox) return cxBox;
    var f = folded("codex");
    cxBox = h("div", { class: "sim-cx nc", "data-card": "codex", "data-name": "Codex review" }, [
      h("p", { class: "sim-cx-line" }, [h("span", null, [h("b", { text: "Codex review" }), h("span", { text: "Open a pull request in your fork to ask Codex for a review." })]), grip("codex-line", "Codex review")]),
      h("section", { class: "sim-card", id: "pg-codex", "aria-labelledby": "pg-codex-h", hidden: true }, [
        h("div", { class: "wl-top nc-head" }, [
          h("h4", { id: "pg-codex-h" }, h("button", { type: "button", class: "nc-fold", "data-fold": "codex", "aria-expanded": String(!f), "aria-controls": "nc-b-codex" }, [
            ico(I.chev, "sim-ico nc-chev"), h("span", { class: "nc-t", text: "Codex review" }), h("span", { class: "wst nc-sum", id: "pg-codex-state" })])),
          grip("codex", "Codex review")
        ]),
        h("div", { class: "nc-body", id: "nc-b-codex", hidden: f }, [
          h("ul", { class: "cx-l", id: "pg-codex-list" }),
          h("p", { class: "sim-small", id: "pg-codex-note" })
        ])
      ])
    ]);
    return cxBox;
  }
  function bootCodex() {
    if (cxBooted || !cxBox || !cxBox.isConnected || !root.FDE_CODEX_REVIEW || typeof root.FDE_CODEX_REVIEW.boot !== "function") return;
    cxBooted = true;
    root.FDE_CODEX_REVIEW.boot();
  }
  function drawSide() {
    var w = S.sel, r = rhythm(null, w), l = leadFor(w), cur = isCur(w), paused = !!(S.data && S.data.paused);
    var who = firstName(ticketsByName(l));
    var qs = chatOf(w).filter(function (m) { return m.sender === "learner" && m.id !== "pending" && isQuestion(splitQuote(m.body).text); });
    var decs = signoffsOf(w).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    var tix = cur ? ticketRows(S.data) : [], okN = tix.filter(function (x) { return x.verdict === "approved"; }).length;
    var fT = folded("tickets"), fD = folded("decisions");
    // The usual order (Charles, Dec 9): Codex review, Tickets, Decisions and questions, People; a learner's own order
    // from client-layout.js comes first.
    var cards = [
      { id: "codex", node: cur ? codexBox() : null },
      { id: "tickets", node: cur ? h("section", { class: "sim-card nc", "data-card": "tickets", "data-name": "Tickets", "aria-labelledby": "sim-tix-h" }, [
        h("div", { class: "nc-head" }, [h("h4", { id: "sim-tix-h" }, foldBtn("tickets", "Tickets", tix.length ? okN + " of " + tix.length + " approved" : "")), grip("tickets", "Tickets")]),
        h("div", { class: "nc-body", id: "nc-b-tickets", hidden: fT }, [
        h("ol", { class: "sim-steps sim-dl", "aria-label": "Deadlines" }, deadlines(r, who, Date.now()).map(function (x) {
          return h("li", { "data-s": x.s }, [h("b", { text: x.label }), h("span", { class: "num", text: shortDay(x.at) }), x.s === "now" ? vh(", now") : null]);
        })),
        tix.length ? h("ul", { class: "sim-tix" }, tix.map(function (x) {
          var v = x.verdict === "approved" ? "ok" : x.verdict ? "back" : "none";
          return h("li", { "data-v": v }, [
            h("span", { class: "sim-tn num", text: x.key || "" }), h("span", { class: "sim-tt", text: x.title || x.file || "" }),
            h("span", { class: "sim-ts", text: TWORD[x.verdict] || "No verdict yet" }),
            x.note && v === "back" ? h("span", { class: "sim-tnote", text: x.note }) : null
          ]);
        })) : h("p", { class: "sim-empty", text: "No tickets yet. Put one markdown file per ticket under docs/tickets/ in your fork." }),
        h("p", { class: "sim-small", text: "Email " + who + " the link to docs/tickets/ in your fork, or a fixed ticket. The reply updates this list." }),
        h("div", { class: "sim-sign-acts" }, h("button", { type: "button", class: "btn btn-primary", "data-email-tickets": true, disabled: paused ? true : null, text: "Email " + who }))
      ])]) : null },
      { id: "decisions", node: h("section", { class: "sim-card nc", "data-card": "decisions", "data-name": "Decisions and questions", "aria-labelledby": "sim-dq-h" }, [
        h("div", { class: "nc-head" }, [h("h4", { id: "sim-dq-h" }, foldBtn("decisions", "Decisions and questions", String(decs.length + Math.min(qs.length, 3)))), grip("decisions", "Decisions and questions")]),
        h("div", { class: "nc-body", id: "nc-b-decisions", hidden: fD }, [
        decs.length ? h("ol", { class: "sim-decs" }, decs.map(function (d) {
          var dc = decisionOf(d.decision);
          return h("li", { "data-kind": dc.kind }, [h("span", { class: "sim-dk", text: dc.w + (d.appeal ? ", on appeal" : "") }), h("p", { text: d.message || "" }), h("span", { class: "sim-qtag", text: fmtWhen(d.at) })]);
        })) : null,
        qs.length ? h("ol", { class: "sim-qs" }, qs.slice(-3).reverse().map(function (q) { return h("li", null, [h("p", { text: splitQuote(q.body).text }), h("span", { class: "sim-qtag", text: fmtWhen(q.at) })]); }))
          : h("p", { class: "sim-empty", text: "None yet. A good first one: what does done look like by Monday?" })
      ])]) },
      { id: "people", node: h("details", { class: "sim-card sim-people nc", id: "sim-people", "data-card": "people", "data-name": "People on this project", open: !folded("people") }, [
        h("summary", null, [ico(I.chev, "sim-ico nc-chev"), h("span", { class: "nc-t", text: "People on this project" }), h("span", { class: "num", text: "1" }), grip("people", "People on this project")]),
        h("ul", null, h("li", { class: "sim-person" }, [avatar(l, "sim-av-s"), h("span", null, [h("b", null, [l.name, aiMark()]), h("span", { text: l.title + ". Scope and questions by chat or email. Tickets are approved by email." })])]))
      ]) }
    ];
    fill(side, [
      h("header", { class: "sim-side-head" }, [backBtn("data-sback", "Back to the conversation"), h("h3", { id: "sim-side-h", tabindex: "-1", text: "Week " + w + " notes" }),
        h("button", { type: "button", class: "icon-btn ws-hide", "data-side-hide": true, "aria-label": "Hide notes", title: "Hide notes" }, ico(I.fwd))]),
      arranged(cards),
      h("div", { class: "sim-foot" }, [
        cur ? h("details", { class: "sim-flag" }, [
          h("summary", { text: "Show this conversation to your trainer" }),
          h("label", { class: "vh", for: "sim-flag-note", text: "What should your trainer look at? (optional)" }),
          h("textarea", { id: "sim-flag-note", rows: "2", maxlength: "800", placeholder: "What should your trainer look at?" }),
          h("div", { class: "sim-sign-acts" }, h("button", { type: "button", class: "btn btn-quiet", "data-flag": true, text: "Send to my trainer" })),
          h("p", { class: "sim-status", id: "sim-flag-status", role: "status" })
        ]) : null,
        h("a", { class: "linkish", href: "atlas.html#at-mindset", text: "The FDE mindset, in the Atlas" }),
        h("p", { class: "sim-small", text: "The client lead is played by AI. Your trainer can read these conversations." }),
        LAY() ? h("button", { type: "button", class: "linkish nc-reset", "data-layout-reset": true, text: "Reset the layout" }) : null
      ]),
      h("div", { class: "ws-strip" }, [h("button", { type: "button", class: "icon-btn", "data-side-show": true, "aria-label": "Show notes", title: "Show notes" }, ico(I.back)), h("span", { "aria-hidden": "true", text: "Notes" })])
    ]);
    if (cur) bootCodex();
  }

  /* ======================================================================== views and selection (sim.js 1152-1170) */
  function setPane(v) { ws.setAttribute("data-pane", v); ws.setAttribute("data-view", S.view); }
  function renderMain(focusHead) { if (S.view === "email") drawMail(focusHead); else drawChat(focusHead); }
  function renderAll() { renderRail(); renderMain(); drawSideSafe(); }
  function setView(v) {
    if (S.view === v) return;
    S.view = v; S.compose = false; replyOpen = false;
    renderRail(); renderMain(); drawSideSafe(); setPane(wide() ? "main" : "list");
    markSeen(v);
    var b = $('[data-view-btn="' + v + '"]', sw); if (b) b.focus();
  }
  function select(w, user) {
    if (w !== S.sel) { quote = null; pinOpen = false; }
    S.sel = w;
    if (S.view === "email") S.view = "chat";
    renderRail(); renderMain(user && !wide()); drawSideSafe();
    if (user) setPane("main");
    markSeen("chat");
    Bar.sync();
  }

  /* ======================================================================== the service */
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  /* -> { ok, status, body } and never throws. */
  /* The newest open week, sent with every call. The server reads it only for trainers and practice testers
     (fde-backend src/leads/index.js:82) and ignores it for learners, whose week comes from their cohort's first
     class day. Without it a trainer's page opens on the newest open week, then the server's answer (week 1, since a
     trainer login has no cohort date) shrinks the switcher back to Week 1 (Dec 14). */
  function weekParam(path) { return S.ask ? (path.indexOf("?") < 0 ? "?" : "&") + "week=" + S.ask : ""; }
  async function call(path, payload, retried) {
    if (!run()) return { ok: false, status: 0, body: null };
    var t = await token(retried);
    if (!t) return { ok: false, status: 401, body: null };
    var res;
    try {
      res = await root.fetch(run() + path + weekParam(path), {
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
  /* The learner has seen the lead's messages on this channel: clear the top bar's count. */
  function markSeen(ch) {
    if (!S.data || D.hidden || $("#cl-p-work").hidden) return;
    if (ch === "chat" && (S.view !== "chat" || !isCur(S.sel))) return;
    var newest = 0;
    msgs().forEach(function (m) { if (m.sender !== "learner" && m.channel === ch) newest = Math.max(newest, Number(m.at) || 0); });
    if (!(newest > S.seen[ch])) return;
    S.seen[ch] = newest;
    call("/leads/seen", { channel: ch }).then(function () { try { D.dispatchEvent(new CustomEvent("fde-lead-seen")); } catch (e) { /* old browser */ } });
  }
  function showGate(kind) {
    var g = $("#cl-gate"), sim = $("#sim");
    g.hidden = kind === "ready"; sim.hidden = kind !== "ready";
    var words = {
      loading: ["Loading your client lead…", ""],
      signin: ["Sign in to talk to your client lead", "Use the access code from your trainer to see the requirements and the architecture and to talk to your client lead."],
      closed: ["Your client lead isn’t open yet", "Your trainer opens the client lead for your cohort. Until then, practise with Persona communications."],
      error: ["Your client lead couldn’t load", "Check your connection and reload the page. If it keeps happening, tell your trainer."]
    }[kind];
    if (!words) return;
    $("#cl-gate-title").textContent = words[0];
    $("#cl-gate-body").textContent = words[1];
    $("#cl-gate-practice").hidden = kind !== "closed";
    $("#cl-gate-signin").hidden = kind !== "signin";
  }
  /* The learner already has this message on screen: the workspace tab is up, on the chat of its week or on email. */
  function looking(m, tab) {
    if (tab === undefined) tab = D && D.body ? D.body.getAttribute("data-cl-view") : null;
    if (tab !== "workspace") return false;
    return m.channel === "email" ? S.view === "email" : S.view === "chat" && weekOf(m) === S.sel;
  }
  /* new lead messages since the last look become bell notifications (client-notify.js) */
  function nudge(d, first) {
    var newest = S.lastLeadAt, name = firstName(lead().name);
    (d.messages || []).forEach(function (m) {
      var at = Number(m.at) || 0;
      if (m.sender !== "lead" || at <= S.lastLeadAt) return;
      newest = Math.max(newest, at);
      var unseen = at > S.seen[m.channel === "email" ? "email" : "chat"];
      if (first && !unseen) return;
      Notify.push({
        id: "msg-" + m.id, kind: m.channel === "email" ? "mail" : "lead", at: at, toast: !first && !looking(m),
        title: m.channel === "email" ? (m.from ? firstName(m.from) : name) + " replied by email" : name + " sent a message",
        body: m.channel === "email" ? m.subject || "" : splitQuote(m.body).text.slice(0, 140),
        act: m.channel === "email" ? { label: "Open email", go: "mail:" + mailKey(m.to, m.subject) } : { label: "Open chat", go: "chat:" + weekOf(m) }
      });
    });
    S.lastLeadAt = newest;
  }
  function apply(d, first) {
    S.data = d;
    var cw = Number(d.week) || 1, ws0 = allWeeks().filter(function (w) { return w <= cw; });
    S.open = ws0.length ? ws0 : [cw];
    if (first) S.sel = S.open.indexOf(S.want) >= 0 ? S.want : cw;
    else if (S.open.indexOf(S.sel) < 0) S.sel = cw;
    nudge(d, first);
    forkPrompt(d);
  }
  /* No fork linked yet: a short prompt above the workspace opens "Your fork" (fork-link.js). */
  function forkPrompt(d) {
    var box = $("#cl-fork"); if (!box) return;
    box.hidden = !!(d && d.fork) || !root.FDE_FORK;
    var b = $("#cl-fork-btn");
    if (b && !b._fk) { b._fk = true; b.addEventListener("click", function () { if (root.FDE_FORK) root.FDE_FORK.open(); }); }
  }
  function onForkLinked(e) {
    if (e.detail && e.detail.fork && S.data) { S.data.fork = { repo: e.detail.fork }; forkPrompt(S.data); }
  }
  async function load(quiet) {
    if (!quiet) showGate("loading");
    var calls = [call("/leads/state")];
    if (!S.marked) calls.push(call("/leads/unread"));
    // The learner's cohort, for its holiday weeks. Without an answer the usual days stay, and the next load asks again.
    var mine = S.cohort == null ? call("/me/class-link").then(function (c) {
      if (c.ok) S.cohort = String(c.body.cohort || (c.body.link && c.body.link.cohort) || "").slice(0, 40);
    }) : null;
    var rs = await Promise.all(calls), r = rs[0];
    await mine;
    if (r.ok) {
      var first = !S.marked;
      if (first) {
        var u = rs[1] && rs[1].ok ? rs[1].body : null, ms = r.body.messages;
        S.seen.chat = markFromCount(ms, "chat", u ? u.chat : Infinity);
        S.seen.email = markFromCount(ms, "email", u ? u.email : Infinity);
        S.marked = true;
      }
      apply(r.body, first);
      showGate("ready");
      if (first) setPane(wide() ? "main" : "list");
      renderAll(); Bar.sync();
      markSeen(S.view);
      return true;
    }
    if (quiet) return false;
    if (r.status === 401) showGate("signin");
    else if (r.status === 503 || r.status === 404) showGate("closed");
    else showGate("error");
    return false;
  }

  /* ======================================================================== actions */
  async function sendChat() {
    var inp = $("#sim-in"); if (!inp || S.busy || !S.data) return;
    var text = inp.value.trim(), w = S.sel;
    if (!text) { inp.focus(); return; }
    closeMention();
    var q = quote && quote.w === w ? quote : null;
    var wire = (q ? "> " + q.who.replace(/[:\n]/g, " ") + ": " + q.text.replace(/\n/g, " ") + "\n\n" : "") + text;
    S.busy = true;
    S.pending = { id: "pending", channel: "chat", sender: "learner", body: wire.slice(0, MAX_CHAT), at: Date.now(), week: w };
    quote = null; inp.value = ""; autoGrow(inp); renderQuote(); setLimit("");
    $(".sim-send", main).disabled = true;
    refreshLog(["pending"]);
    setTyping(firstName(lead().name) + " is typing…");
    var r = await call("/leads/chat", { message: wire.slice(0, MAX_CHAT) });
    setTyping("");
    S.pending = null; S.busy = false;
    var send = $(".sim-send", main); if (send) send.disabled = false;
    if (!r.ok) {
      inp = $("#sim-in"); if (inp) { inp.value = text; autoGrow(inp); }
      refreshLog();
      setLimit(failWords(r, "That message didn’t send. Try again."), "error");
      return;
    }
    var name = firstName(lead().name), before = msgs().map(function (m) { return m.id; });
    if (r.body.scopeChange) (S.notes[w] = S.notes[w] || []).push({ id: "n" + Date.now(), note: "cited", at: Date.now(), body: name + " changed the scope. Your trainer has been told, and your task list may have new items." });
    else if (r.body.newItems) (S.notes[w] = S.notes[w] || []).push({ id: "n" + Date.now(), note: "agreed", at: Date.now(), body: "Your task list picked up " + r.body.newItems + (r.body.newItems === 1 ? " new item." : " new items.") });
    await load(true);
    refreshLog(msgs().filter(function (m) { return before.indexOf(m.id) < 0; }).map(function (m) { return m.id; }));
    say(name + " replied.");
    inp = $("#sim-in"); if (inp) inp.focus();
  }
  async function sendMail(form) {
    if (S.busy || !S.data) return;
    var bodyT = $("#sim-body").value.trim(), subj = $("#sim-subj").value.trim(), err = $("#sim-err"), mode = form.getAttribute("data-mode");
    err.textContent = "";
    if (mode === "new" && (!subj || !bodyT)) { err.textContent = "Add a subject and a message."; (subj ? $("#sim-body") : $("#sim-subj")).focus(); return; }
    if (!bodyT) { err.textContent = "Write a reply first."; $("#sim-body").focus(); return; }
    var t = mode === "new" ? null : thread(S.mailSel), ros = roster(), sel = $("#sim-to");
    var to = !ros.length ? null : sel && sel.value && sel.value !== "lead" ? sel.value : t && t.to ? t.to : "";
    if (ros.length && !to) { err.textContent = "Choose who this email is for."; if (sel) sel.focus(); return; }
    if (!subj) subj = "Re: " + (t ? t.subject : "");
    S.busy = true; $('#sim-mail-form [type="submit"]').disabled = true;
    var payload = { subject: subj.slice(0, 200), body: bodyT.slice(0, MAX_EMAIL) };
    if (to) payload.to = to;
    var r = await call("/leads/email", payload);
    S.busy = false;
    var b = $('#sim-mail-form [type="submit"]'); if (b) b.disabled = false;
    if (!r.ok) {
      // pick_stakeholder and unknown_stakeholder carry this week's roster: refresh the picker, keep what was typed.
      if (r.body && Array.isArray(r.body.stakeholders) && S.data) {
        S.data.stakeholders = r.body.stakeholders; S.data.contact = { chat: "lead", email: r.body.stakeholders.length ? "stakeholders" : "lead" };
        drawReader(); var ns = $("#sim-to"); if (ns) ns.focus();
      }
      err = $("#sim-err"); if (err) err.textContent = failWords(r, "That email didn’t send. Try again."); return;
    }
    var key = mailKey(to, subj), reply = (r.body && r.body.reply) || {};
    if (reply.visibleAt) S.expect[key] = Number(reply.visibleAt);
    delete DRAFTS[mode === "new" ? "new" : S.mailSel]; store(KEYS.drafts, DRAFTS);
    S.compose = false; replyOpen = false; S.mailSel = key; if (mode === "new") S.folder = "sent";
    await load(true);
    if (S.view === "email") { drawMail(false); setMpane("read"); }
    var hd = $("#sim-main-h"); if (hd) hd.focus();
    var tt = thread(key);
    say("Email sent" + (mode === "new" ? ", filed in Sent" : "") + ". " + (tt ? mailStatus(tt) : "Sent") + ".");
  }
  async function tick(box) {
    var id = box.getAttribute("data-task"), done = box.checked, st = $("#sim-task-status");
    box.disabled = true;
    var r = await call("/leads/tasks/tick", { id: id, done: done });
    box.disabled = false;
    if (!r.ok) { box.checked = !done; if (st) st.textContent = failWords(r, "That didn’t save. Try again."); return; }
    (S.data.tasks || []).forEach(function (t) { if (String(t.id) === String(id)) { t.done = done; if (t.status) t.status = done ? "done" : "open"; } });
    drawSideSafe(); Bar.sync();
    var back = $('[data-task="' + String(id).replace(/"/g, "") + '"]', side); if (back) back.focus();
  }
  async function flag() {
    var btn = $("[data-flag]", side), note = $("#sim-flag-note"), st = $("#sim-flag-status");
    btn.disabled = true;
    var r = await call("/leads/show-trainer", { note: note.value.trim().slice(0, 800) });
    btn.disabled = false;
    if (!r.ok) { st.textContent = failWords(r, "That didn’t reach your trainer. Try again."); return; }
    note.value = "";
    st.textContent = "Your trainer will look at this conversation.";
  }

  /* ======================================================================== events (sim.js 400-760, 1012) */
  function wire() {
    rail.addEventListener("click", function (e) {
      var v = e.target.closest("[data-view-btn]"); if (v) { setView(v.getAttribute("data-view-btn")); return; }
      var b = e.target.closest("[data-w]"); if (b) { select(+b.getAttribute("data-w"), true); return; }
      var f = e.target.closest("[data-folder]");
      if (f) {
        S.folder = f.getAttribute("data-folder"); S.compose = false; replyOpen = false;
        if (S.mailSel && !folderList(S.folder).some(function (t) { return t.key === S.mailSel; })) S.mailSel = null;
        renderRail(); drawMail(false); setMpane("list"); setPane("main");
        if (!wide()) $("#sim-mlist-h").focus();
        return;
      }
      if (e.target.closest("[data-new-mail]")) startCompose();
    });
    list.addEventListener("keydown", function (e) { arrows(e, ".sim-conv, .sim-folder", list); });
    main.addEventListener("input", function (e) { if (e.target.id === "sim-in") { autoGrow(e.target); updateMention(); } });
    main.addEventListener("mousedown", function (e) { if (e.target.closest("[data-mo]")) e.preventDefault(); });
    main.addEventListener("focusout", function (e) { if (e.target.id === "sim-in") root.setTimeout(function () { if (D.activeElement && D.activeElement.id !== "sim-in") closeMention(); }, 120); });
    main.addEventListener("keydown", function (e) {
      if (e.target.id === "sim-in") {
        if (mention && mention.list.length) {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); mention.i = (mention.i + (e.key === "ArrowDown" ? 1 : -1) + mention.list.length) % mention.list.length; drawMention(); return; }
          if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pickMention(mention.i); return; }
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMention(); return; }
        }
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendChat(); return; }
      }
      if (e.target.classList && e.target.classList.contains("sim-mrow")) arrows(e, ".sim-mrow", main);
    });
    main.addEventListener("submit", function (e) {
      e.preventDefault();
      if (e.target.id === "sim-form") sendChat();
      else if (e.target.id === "sim-mail-form") sendMail(e.target);
    });
    main.addEventListener("click", function (e) {
      var t = e.target;
      var mo = t.closest("[data-mo]"); if (mo) { pickMention(+mo.getAttribute("data-mo")); return; }
      if (t.closest("[data-at]")) {
        var inp0 = $("#sim-in"), p0 = inp0.selectionStart || inp0.value.length, pre = inp0.value.slice(0, p0);
        var ins = (pre && !/\s$/.test(pre) ? " @" : "@");
        inp0.value = pre + ins + inp0.value.slice(p0); inp0.focus(); inp0.setSelectionRange(p0 + ins.length, p0 + ins.length); updateMention();
        return;
      }
      if (t.closest("[data-back]")) { setPane("list"); var cur = $(".sim-conv[aria-current], .sim-folder[aria-current]", list); if (cur) cur.focus(); return; }
      if (t.closest("[data-notes]")) { setPane("side"); var sh = $("#sim-side-h"); if (sh) sh.focus(); return; }
      if (t.closest("[data-mback]")) { setMpane("list"); var row = $(".sim-mrow[aria-current]", main) || $("#sim-mlist-h"); if (row) row.focus(); return; }
      var pin = t.closest("[data-pin]");
      if (pin) { pinOpen = !pinOpen; $("#sim-pin-full").hidden = !pinOpen; pin.setAttribute("aria-expanded", String(pinOpen)); pin.textContent = pinOpen ? "Less" : "Full ask"; return; }
      var tr = t.closest("[data-t]"); if (tr) { openMail(tr.getAttribute("data-t"), true); return; }
      if (t.closest("[data-reply]")) { openReply(); return; }
      if (t.closest("[data-save-draft]")) { saveDraft(); return; }
      if (t.closest("[data-discard]")) {
        var key = S.compose ? "new" : S.mailSel; if (DRAFTS[key]) { delete DRAFTS[key]; store(KEYS.drafts, DRAFTS); }
        if (S.compose) {
          S.compose = false; drawMailList(); drawReader(); setMpane(thread(S.mailSel) ? "read" : "list");
          var nb = thread(S.mailSel) ? $("#sim-main-h") : $("[data-new-mail]", rail); if (nb) nb.focus();
        } else { replyOpen = false; drawMailList(); drawReader(); var rb2 = $("[data-reply]", main); if (rb2) rb2.focus(); }
        say("Discarded.");
        return;
      }
      var pr = t.closest("[data-prompt]");
      if (pr) { var inp = $("#sim-in"); inp.value = pr.textContent; autoGrow(inp); inp.focus(); return; }
      if (t.closest("[data-unquote]")) { quote = null; renderQuote(); $("#sim-in").focus(); return; }
      var msg = t.closest(".sim-msg"); if (!msg) return;
      var id = msg.getAttribute("data-id"), m = chatOf(S.sel).filter(function (x) { return String(x.id) === id; })[0]; if (!m) return;
      if (t.closest("[data-quote]")) {
        if (!$("#sim-in")) return;
        var txt = splitQuote(m.body).text.replace(/\s+/g, " ");
        quote = { w: S.sel, who: m.sender === "learner" ? "You" : leadFor(S.sel).name, text: txt.length > 140 ? txt.slice(0, 137).replace(/\s+\S*$/, "") + "…" : txt };
        renderQuote(); $("#sim-in").focus(); say("Replying to the message with a quote.");
        return;
      }
      var rb = t.closest("[data-react]");
      if (rb) {
        var k = rb.getAttribute("data-react"), rx = REACT[id] = REACT[id] || {}; rx[k] = !rx[k];
        store(KEYS.reacts, REACT);
        msg.parentNode.replaceChild(msgEl(m, false), msg);
        var back = $('[data-id="' + id + '"] .sim-acts [data-react="' + k + '"]', main); if (back) back.focus();
        say((rx[k] ? "Reacted: " : "Removed reaction: ") + REACTS.filter(function (r) { return r[0] === k; })[0][1] + ".");
      }
    });
    side.addEventListener("click", function (e) {
      if (e.target.closest("[data-sback]")) { setPane("main"); var hd = $("#sim-main-h"); if (hd) hd.focus(); return; }
      if (e.target.closest("[data-email-tickets]")) { emailTickets(); return; }
      if (e.target.closest("[data-flag]")) flag();
    });
    side.addEventListener("change", function (e) { if (e.target.hasAttribute && e.target.hasAttribute("data-task")) tick(e.target); });
    var wasWide = wide();
    root.addEventListener("resize", function () { var n = wide(); if (n !== wasWide) { wasWide = n; if (n && ws.getAttribute("data-pane") !== "main") setPane("main"); } });
    D.addEventListener("visibilitychange", function () { if (!D.hidden && S.data) markSeen(S.view); });
    $("#cl-gate-signin-btn").addEventListener("click", function () {
      try { root.localStorage.removeItem("fde_identity"); root.localStorage.removeItem("fde_session"); } catch (e) { /* storage blocked */ }
      root.location.reload();
    });
  }

  /* ======================================================================== the bell and toasts (client-notify.js, without the demo clock) */
  var Notify = (function () {
    var KEY = "fde-lead:client-notes-v1", MAX_TOASTS = 2, TOAST_MS = 9000;
    var bell, count, panel, toasts, N = { list: [] }, shown = [], lastFocus = null;
    function save() { store(KEY, N); }
    function when(ms) {
      var d = new Date(ms), t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString([], { weekday: "short" }) + " " + t;
    }
    function unread() { return N.list.filter(function (n) { return !n.read; }).length; }
    function drawCount() {
      if (!count) return;
      var u = unread();
      count.hidden = !u; count.textContent = u > 9 ? "9+" : String(u);
      bell.setAttribute("aria-label", "Notifications" + (u ? ", " + u + " new" : ""));
    }
    function xBtn(cls, label, attr) {
      var a = { type: "button", class: "icon-btn " + cls, "aria-label": label }; if (attr) a[attr[0]] = attr[1];
      return h("button", a, ico('<path d="M6 6l8 8M14 6l-8 8" />', "cl-x"));
    }
    function actBtn(n, cls) { return n.act ? h("button", { type: "button", class: cls, "data-go": n.act.go, "data-nid": n.id, text: n.act.label }) : null; }
    function drawPanel() {
      if (!panel) return;
      var l = N.list.slice().sort(function (a, b) { return b.at - a.at; });
      panel.replaceChildren(
        h("div", { class: "cl-np-h" }, [h("h2", { id: "cl-np-title", tabindex: "-1", text: "Notifications" }), l.length ? h("button", { type: "button", class: "linkish", "data-clear": true, text: "Clear all" }) : null]),
        l.length ? h("ul", { class: "cl-np-list", "aria-labelledby": "cl-np-title" }, l.map(function (n) {
          return h("li", { class: "cl-note", "data-kind": n.kind, "data-unread": n.read ? null : true }, [
            ico(BELL[n.kind] || BELL.info, "cl-ico"),
            h("div", { class: "cl-note-b" }, [h("p", null, [h("b", { text: n.title }), n.read ? null : vh(", new")]), n.body ? h("p", { text: n.body }) : null,
              h("p", { class: "cl-note-m" }, [h("time", { class: "num", text: when(n.at) }), actBtn(n, "cl-note-act")])]),
            xBtn("cl-note-x", "Dismiss: " + n.title, ["data-drop", n.id])
          ]);
        })) : h("p", { class: "cl-np-empty", text: "Nothing new. Nudges show up here when a lead is waiting on you, a reply lands, or Monday gets close." })
      );
    }
    function openPanel(open) {
      if (!panel || !bell) return;
      if (open) {
        lastFocus = D.activeElement;
        drawPanel(); panel.hidden = false; bell.setAttribute("aria-expanded", "true");
        N.list.forEach(function (n) { n.read = true; }); save(); drawCount();
        var hd = D.getElementById("cl-np-title"); if (hd) hd.focus();
        D.dispatchEvent(new CustomEvent("fde:popover", { detail: "notes" }));
      } else if (!panel.hidden) {
        panel.hidden = true; bell.setAttribute("aria-expanded", "false");
        if (lastFocus && panel.contains(D.activeElement)) bell.focus();
      }
    }
    function route(go) { D.dispatchEvent(new CustomEvent("fde:go", { detail: go })); }
    function removeToast(t, now) {
      var i = shown.indexOf(t); if (i < 0) return;
      shown.splice(i, 1); root.clearTimeout(t.timer);
      var hadFocus = t.el.contains(D.activeElement);
      if (now || reduced()) t.el.remove();
      else { t.el.setAttribute("data-out", ""); root.setTimeout(function () { t.el.remove(); }, 220); }
      if (hadFocus && bell) bell.focus();
    }
    function arm(t) {
      root.clearTimeout(t.timer);
      t.timer = root.setTimeout(function () {
        if (t.el.matches(":hover") || t.el.contains(D.activeElement)) { arm(t); return; }
        removeToast(t);
      }, TOAST_MS);
    }
    function toast(n) {
      if (!toasts || (panel && !panel.hidden)) return;
      while (shown.length >= MAX_TOASTS) removeToast(shown[0], true);
      var el = h("div", { class: "cl-toast", "data-kind": n.kind }, [
        ico(BELL[n.kind] || BELL.info, "cl-ico"),
        h("div", { class: "cl-toast-b" }, [h("p", null, h("b", { text: n.title })), n.body ? h("p", { text: n.body }) : null, n.act ? h("p", { class: "cl-toast-a" }, actBtn(n, "cl-toast-act")) : null]),
        xBtn("cl-toast-x", "Dismiss notification")
      ]);
      var t = { id: n.id, el: el, timer: 0 };
      el.addEventListener("click", function (e) {
        if (e.target.closest(".cl-toast-x")) { removeToast(t); return; }
        var go = e.target.closest("[data-go]");
        if (go) { var x = N.list.filter(function (m) { return m.id === n.id; })[0]; if (x) { x.read = true; save(); drawCount(); } removeToast(t, true); route(go.getAttribute("data-go")); }
      });
      el.addEventListener("focusout", function () { arm(t); });
      toasts.appendChild(el); shown.push(t); arm(t);
    }
    function push(n) {
      if (!n || !n.id || N.list.some(function (m) { return m.id === n.id; }) || (N.gone || []).indexOf(n.id) >= 0) return false;
      var item = { id: n.id, kind: n.kind || "info", title: n.title, body: n.body || "", at: n.at || Date.now(), act: n.act || null, read: false };
      N.list.push(item);
      if (N.list.length > 30) N.list = N.list.slice(-30);
      save(); drawCount();
      if (panel && !panel.hidden) drawPanel();
      if (n.toast !== false) toast(item);
      return true;
    }
    function init() {
      bell = D.getElementById("cl-bell"); count = D.getElementById("cl-bell-n");
      panel = D.getElementById("cl-npanel"); toasts = D.getElementById("cl-toasts");
      var saved = store(KEY); if (saved && Array.isArray(saved.list)) N = saved;
      if (bell) bell.addEventListener("click", function () { openPanel(panel.hidden); });
      D.addEventListener("fde:popover", function (e) { if (e.detail !== "notes") openPanel(false); });
      D.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel && !panel.hidden) { openPanel(false); bell.focus(); } });
      D.addEventListener("pointerdown", function (e) { if (panel && !panel.hidden && !panel.contains(e.target) && !bell.contains(e.target)) openPanel(false); });
      if (panel) panel.addEventListener("click", function (e) {
        var t = e.target, drop = t.closest("[data-drop]");
        if (drop) {
          var id = drop.getAttribute("data-drop"), li = drop.closest("li"), next = li && (li.nextElementSibling || li.previousElementSibling);
          var nextId = next ? next.querySelector("[data-drop]").getAttribute("data-drop") : null;
          N.list = N.list.filter(function (n) { return n.id !== id; }); N.gone = (N.gone || []).concat(id).slice(-200); save(); drawPanel(); drawCount();
          var f = nextId ? panel.querySelector('[data-drop="' + nextId.replace(/"/g, "") + '"]') : null;
          (f || D.getElementById("cl-np-title")).focus();
          return;
        }
        if (t.closest("[data-clear]")) { N.gone = (N.gone || []).concat(N.list.map(function (n) { return n.id; })).slice(-200); N.list = []; save(); drawPanel(); drawCount(); D.getElementById("cl-np-title").focus(); return; }
        var go = t.closest("[data-go]");
        if (go) { openPanel(false); route(go.getAttribute("data-go")); }
      });
      drawCount();
    }
    return { init: init, push: push, open: function () { openPanel(true); } };
  })();

  /* ======================================================================== the app bar, tabs, requirements and starter prompt (client.js) */
  var Bar = (function () {
    var NAMES = { workspace: "cl-t-work", requirements: "cl-t-req", architecture: "cl-t-arch" };
    var tablist, tabs, swb, menu, due, sheet, ta, smsg, opener = null;
    var STATUS = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]];
    function week() { return S.sel; }
    function nameOf(id) { return Object.keys(NAMES).filter(function (k) { return NAMES[k] === id; })[0]; }
    function show(name, focus) {
      if (!NAMES[name]) name = "workspace";
      if (S.qc && name === "workspace") name = "requirements";   // a QC login reads the briefs only
      tabs.forEach(function (t) {
        var on = t.id === NAMES[name], panel = D.getElementById(t.getAttribute("aria-controls"));
        t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; panel.hidden = !on;
      });
      D.body.setAttribute("data-cl-view", name);
      if (name === "requirements") syncReq();
      if (name === "workspace" && S.data) markSeen(S.view);
      store(KEYS.tab, name);
      if (root.history && root.history.replaceState) try { root.history.replaceState(null, "", root.location.pathname + root.location.search + "#" + name); } catch (e) { /* file: URLs */ }
      D.dispatchEvent(new CustomEvent("fde:client-view", { detail: name }));
      if (focus === "tab") $("#" + NAMES[name]).focus();
      else if (focus === "panel") $("#" + $("#" + NAMES[name]).getAttribute("aria-controls")).focus();
    }
    function projLabel(w) { var p = projInfo(w); return p.label || projOf(w); }
    function drawBar() {
      var w = week(), x = CW(w);
      if (!x) return;
      $("#cl-sw-p").textContent = projLabel(w);
      $("#cl-sw-w").textContent = "Week " + w + ", " + x.label;
      swb.setAttribute("aria-label", projLabel(w) + ", Week " + w + ". Change week");
      due.hidden = false;
      due.replaceChildren(ico(IC.clock, "cl-ico"), h("span", null, [h("span", { class: "cl-due-k", text: "Due" }), " " + dueLabel()]));
    }
    function drawMenu() {
      var w = week(), by = {}, order = [];
      openWeeks().forEach(function (x) { var e = projOf(x); if (!by[e]) { by[e] = []; order.push(e); } by[e].push(x); });
      menu.replaceChildren.apply(menu, order.map(function (e) {
        var p = CL().projects[e] || {};
        return h("div", { class: "cl-menu-g" }, [
          h("p", { class: "cl-menu-h", id: "cl-mh-" + e }, [p.label || e, h("span", { text: p.team || "" })]),
          h("ul", { "aria-labelledby": "cl-mh-" + e }, by[e].map(function (x) {
            return h("li", null, h("button", { type: "button", class: "cl-menu-i", "data-week": x, "aria-current": x === w ? "true" : null }, [h("span", { class: "num", text: "Week " + x }), CW(x).label]));
          }))
        ]);
      }));
    }
    function openMenu(open) {
      if (open) { drawMenu(); menu.hidden = false; swb.setAttribute("aria-expanded", "true"); var c = $("[aria-current]", menu) || $(".cl-menu-i", menu); if (c) c.focus(); D.dispatchEvent(new CustomEvent("fde:popover", { detail: "menu" })); }
      else { menu.hidden = true; swb.setAttribute("aria-expanded", "false"); }
    }
    function setWeek(w) { if (w === S.sel) return; if (S.data) select(w, false); else { S.sel = w; sync(); } }
    function sync() { drawBar(); if (!menu.hidden) drawMenu(); if (!$("#cl-p-req").hidden) syncReq(); }
    function check(w, i, v) {
      CHECK[w] = CHECK[w] || {};
      if (v !== undefined) { CHECK[w][i] = v; store(KEYS.check, CHECK); }
      return CHECK[w][i] || "todo";
    }
    /* From Week 2 (Charles, Dec 9): who is on chat, who is on email, who approves tickets, and each ticket
       file's latest verdict. Names come from /leads/state only, never from this repository. */
    function teamEl(w) {
      var ros = isCur(w) ? roster() : [];
      if (!ros.length) return null;
      var l = lead(), main = ros.filter(function (x) { return x.main; })[0], appr = ros.filter(function (x) { return x.approver; })[0];
      var tix = latestTickets(S.data.ticketReviews);
      return h("section", { class: "cl-blk cl-team", id: "cl-team-" + w, "aria-labelledby": "cl-team-" + w + "-h" }, [
        h("h4", { id: "cl-team-" + w + "-h", text: "Who you work with this week" }),
        h("ul", { class: "cl-when" }, [
          h("li", null, [h("b", { text: "Chat:" }), " " + l.name + ", " + l.title + "."]),
          main ? h("li", null, [h("b", { text: "Email:" }), " " + main.name + (main.title ? ", " + main.title : "") + ", reads the week’s stakeholder emails to check the work still fits what the business needs."]) : null,
          appr ? h("li", null, [h("b", { text: "Tickets:" }), " by " + rhythm(null, w).on.ticketsDay + ", put one markdown file per ticket under ", h("code", { text: "docs/tickets/" }), " in your fork and email the link to " + appr.name + ", who approves each one or sends it back."]) : null
        ]),
        tix.length ? h("h4", { class: "cl-h-quiet", text: "Tickets" }) : null,
        tix.length ? h("ul", { class: "cl-tix" }, tix.map(function (x) {
          var ok = x.verdict === "approved";
          return h("li", { "data-v": ok ? "ok" : "back" }, [h("code", { text: x.ticket }), h("span", { text: (ok ? "Approved" : "Sent back") + (x.by ? " by " + x.by : "") }), !ok && x.note ? h("span", { class: "cl-tix-n", text: x.note }) : null]);
        })) : null
      ]);
    }
    function syncTeam(w, art) {
      var old = $(".cl-team", art), el = teamEl(w);
      if (!el) { if (old) old.remove(); return; }
      if (old) old.replaceWith(el);
      else { var slot = $(".cl-wait-slot", art); if (slot) slot.after(el); }
    }
    function syncReq() {
      var w = week(), r = rhythm(null, w), order = ["ask", "check", "due"];
      $$(".cl-week").forEach(function (a) { a.hidden = +a.getAttribute("data-week") !== w; });
      var art = $("#cl-w" + w); if (!art) return;
      if (S.data) syncTeam(w, art);
      var del = $("#cl-w" + w + "-del");
      if (del) del.lastChild.textContent = "Deliver by " + r.on.prDay + " noon";
      $$(".cl-time li", art).forEach(function (li) {
        var k = li.getAttribute("data-step"), d = $(".cl-time-d", li);
        if (d) d.textContent = k === "due" ? dueLabel(w) : fmtDay(r[k]);
        li.setAttribute("data-s", k === r.step ? "now" : order.indexOf(k) < order.indexOf(r.step) ? "past" : "next");
        if (k === r.step) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      });
      $$('.cl-check[data-check="' + w + '"] > li', art).forEach(function (li) {
        var i = li.getAttribute("data-i"), st = check(w, i), lab = STATUS.filter(function (s) { return s[0] === st; })[0][1], t = $(".cl-check-t", li);
        li.setAttribute("data-st", st);
        var b = $(".cl-st", li);
        if (S.qc) { if (b) b.hidden = true; return; }   // nothing to tick for a QC login
        if (!b) { b = h("button", { type: "button", class: "cl-st", "data-i": i }); li.insertBefore(b, li.firstChild); }
        b.replaceChildren(st === "done" ? ico(IC.check, "cl-ico") : h("span", { class: "cl-st-dot", "aria-hidden": "true" }), h("span", { text: lab }));
        b.setAttribute("aria-label", "Status " + lab + ": " + (t ? t.textContent : "") + ". Change status");
      });
    }
    function bullets(l) { return l.map(function (s) { return "- " + s; }).join("\n"); }
    function starterText(w) {
      var x = CW(w), p = projInfo(w), c = root.CLIENT && p.client ? root.CLIENT[p.client] : null, cur = isCur(w);
      var ask = cur && S.data && S.data.ask ? S.data.ask : null;
      var open = cur && S.data && Array.isArray(S.data.tasks) ? S.data.tasks.filter(function (t) { return !(t.done || t.status === "done"); }).map(function (t) { return t.text || t.title || ""; }).filter(Boolean) : [];
      var conds = [];
      signoffsOf(w).forEach(function (s) { (s.conditions || []).forEach(function (c0) { if (typeof c0 === "string") conds.push(c0); }); });
      var out = [
        "I am a forward-deployed engineer on " + (p.label || x.e) + ", Week " + w + ": " + x.label + ". Help me plan and build this week's delivery. Ask me before you assume anything about the client's system.",
        "", "Goal: " + pinnedAsk(x, ask, "").line,
        "", "Requirements:", bullets(x.deliverParts && x.deliverParts.length ? x.deliverParts : [x.deliverHead || x.askLine])
      ];
      if (open.length) out.push("", "Still open on my task list with the client:", bullets(open));
      if (conds.length) out.push("", "Conditions from the client's sign-off:", bullets(conds));
      if (x.deliverParts && x.deliverParts.length) out.push("", "Must land by " + dueLabel() + ":", bullets(x.deliverParts));
      if (c && c.starter) out.push("", "Setup: " + String(c.starter).replace(/<\/?code>/g, ""));
      out.push("", "Start by listing what you would build first and what you need from me.");
      return out.join("\n");
    }
    function openSheet() {
      var w = week();
      opener = D.activeElement;
      $("#cl-starter-h").textContent = "Starter prompt, Week " + w;
      $("#cl-starter-sub").textContent = "Built from this week’s requirements and what your client lead has on record. Paste it into your own coding assistant.";
      ta.value = starterText(w); smsg.textContent = "";
      if (sheet.showModal) { try { sheet.showModal(); } catch (e) { sheet.setAttribute("open", ""); } } else sheet.setAttribute("open", "");
      $("#cl-starter-copy").focus();
    }
    function closeSheet() { if (sheet.close) sheet.close(); else sheet.removeAttribute("open"); }
    function compose(text) {
      if (S.view !== "chat") { S.view = "chat"; renderRail(); renderMain(); drawSideSafe(); }
      if (S.sel !== curWeek()) select(curWeek(), false);
      setPane("main");
      var inp = $("#sim-in"); if (!inp) return;
      inp.value = text; autoGrow(inp); inp.focus(); try { inp.setSelectionRange(text.length, text.length); } catch (e) { /* fine */ }
      say("Question added to the message box. Edit it or press Enter to send.");
    }
    function init() {
      tablist = $(".cl-tabs"); tabs = $$(".cl-tab", tablist);
      swb = $("#cl-switch"); menu = $("#cl-menu"); due = $("#cl-due");
      sheet = $("#cl-starter"); ta = $("#cl-starter-t"); smsg = $("#cl-starter-msg");
      var top = $(".topbar"), rootEl = D.documentElement;
      function measure() { rootEl.style.setProperty("--cl-top", (top ? Math.round(top.getBoundingClientRect().height) : 52) + "px"); }
      measure();
      if (root.ResizeObserver && top) new root.ResizeObserver(measure).observe(top); else root.addEventListener("resize", measure);
      rootEl.classList.add("cl-on");
      tablist.hidden = false;
      $$("[data-tab]").forEach(function (p) { p.setAttribute("role", "tabpanel"); p.setAttribute("aria-labelledby", p.getAttribute("data-tab")); });
      tablist.addEventListener("click", function (e) { var t = e.target.closest(".cl-tab"); if (t) show(nameOf(t.id)); });
      tablist.addEventListener("keydown", function (e) {
        var i = tabs.indexOf(D.activeElement); if (i < 0) return;
        var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (n == null) return;
        e.preventDefault(); show(nameOf(tabs[(n + tabs.length) % tabs.length].id), "tab");
      });
      swb.hidden = false; swb.removeAttribute("aria-haspopup");
      $("#cl-bar-r").hidden = false;
      swb.addEventListener("click", function () { openMenu(menu.hidden); });
      menu.addEventListener("click", function (e) { var b = e.target.closest("[data-week]"); if (!b) return; setWeek(+b.getAttribute("data-week")); openMenu(false); swb.focus(); });
      menu.addEventListener("keydown", function (e) {
        var bs = $$(".cl-menu-i", menu), i = bs.indexOf(D.activeElement);
        if (e.key === "Escape") { e.preventDefault(); openMenu(false); swb.focus(); return; }
        if ((e.key === "ArrowDown" || e.key === "ArrowUp") && i >= 0) { e.preventDefault(); bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus(); }
      });
      D.addEventListener("pointerdown", function (e) { if (!menu.hidden && !menu.contains(e.target) && !swb.contains(e.target)) openMenu(false); });
      D.addEventListener("fde:popover", function (e) { if (e.detail !== "menu" && !menu.hidden) openMenu(false); });
      $(".cl-req").addEventListener("click", function (e) {
        var st = e.target.closest(".cl-st");
        if (st) {
          var w = week(), i = st.getAttribute("data-i"), cur = STATUS.map(function (s) { return s[0]; }).indexOf(check(w, i));
          check(w, i, STATUS[(cur + 1) % STATUS.length][0]); syncReq();
          var back = $("#cl-w" + w + ' .cl-st[data-i="' + i + '"]'); if (back) back.focus();
          return;
        }
        var dq = e.target.closest(".cl-digq");
        if (dq) { show("workspace"); if (S.data && !S.data.paused) compose(dq.textContent.trim()); }
      });
      sheet.addEventListener("close", function () { if (opener && opener.focus && D.contains(opener)) opener.focus(); });
      sheet.addEventListener("click", function (e) { if (e.target.closest("[data-close]") || e.target === sheet) closeSheet(); });
      $("#cl-starter-open").addEventListener("click", openSheet);
      $("#cl-starter-copy").addEventListener("click", function () {
        function fallback() {
          ta.focus(); ta.select();
          var ok = false; try { ok = D.execCommand && D.execCommand("copy"); } catch (e) { ok = false; }
          smsg.textContent = ok ? "Copied." : "Selected. Press Ctrl+C, or Cmd+C on a Mac, to copy.";
        }
        var nav = root.navigator;
        if (nav && nav.clipboard && nav.clipboard.writeText) nav.clipboard.writeText(ta.value).then(function () { smsg.textContent = "Copied. Paste it into your coding assistant."; }, fallback);
        else fallback();
      });
      D.addEventListener("fde:go", function (e) {
        var g = String(e.detail || "").split(":");
        if (g[0] === "starter") { openSheet(); return; }
        if (g[0] === "req") {
          var w = +g[1]; if (CW(w)) setWeek(w);
          show("requirements");
          var hd = g[2] === "art" ? $("#cl-w" + w + "-art") : $("#cl-w" + w + "-h");
          if (hd) { hd.setAttribute("tabindex", "-1"); hd.focus(); if (hd.scrollIntoView) hd.scrollIntoView({ block: "start" }); }
          return;
        }
        if (!S.data) return;
        show("workspace");
        if (g[0] === "chat") { var cw = +g[1]; if (S.open.indexOf(cw) >= 0) select(cw, false); if (S.view !== "chat") setView("chat"); setPane("main"); var h0 = $("#sim-main-h"); if (h0) h0.focus(); }
        else if (g[0] === "mail") { var key = g.slice(1).join(":"); if (S.view !== "email") { S.view = "email"; renderRail(); drawMail(false); } openMail(key, true); }
      });
      root.setInterval(function () { if (!$("#cl-p-req").hidden) syncReq(); }, 30000);
      drawBar();
      /* #chat and #email (the site's menu) open the workspace on that view; #requirements and #architecture their tabs */
      var hs = (root.location.hash || "").slice(1);
      if (hs === "chat" || hs === "email") { S.view = hs; show("workspace"); }
      else show(NAMES[hs] ? hs : store(KEYS.tab) || "workspace");
      // The same links used from this page change only the hash. show() replaces it without firing this again.
      root.addEventListener("hashchange", function () {
        var to = (root.location.hash || "").slice(1), mail = to === "chat" || to === "email";
        if (!mail && !NAMES[to]) return;
        if (mail && !S.qc) { if (S.data) setView(to); else S.view = to; }
        show(mail ? "workspace" : to, "tab");
      });
    }
    return { init: init, sync: sync, show: show };
  })();

  /* ======================================================================== start */
  function init(doc) {
    D = doc || root.document;
    D.addEventListener("fde-fork-linked", onForkLinked);
    ws = $("#sim-ws");
    if (!ws || !$(".cl-tabs")) return false;
    REACT = store(KEYS.reacts) || {}; DRAFTS = store(KEYS.drafts) || {}; CHECK = store(KEYS.check) || {};
    var ow = Array.isArray(root.FDE_OPEN_WEEKS) && root.FDE_OPEN_WEEKS.length ? root.FDE_OPEN_WEEKS.map(Number) : [1];
    S.open = ow; S.ask = Math.max.apply(null, ow); S.want = wantedWeek(root.location && root.location.search);
    S.sel = ow.indexOf(S.want) >= 0 ? S.want : Math.max.apply(null, ow);
    ws.replaceChildren(
      h("nav", { class: "sim-rail", "aria-labelledby": "sim-rail-h" }, [h("h3", { class: "vh", id: "sim-rail-h", text: "Conversations and email" }),
        h("div", { class: "sim-rail-top" }, [h("div", { class: "sim-switch", role: "group", "aria-label": "Workspace view" }),
          h("button", { type: "button", class: "icon-btn ws-hide", "data-rail-hide": true, "aria-label": "Hide conversations", title: "Hide conversations" }, ico(I.back))]),
        h("div", { class: "sim-list", id: "sim-list" }),
        h("div", { class: "ws-strip" }, [h("button", { type: "button", class: "icon-btn", "data-rail-show": true, "aria-label": "Show conversations", title: "Show conversations" }, ico(I.fwd)), h("span", { "aria-hidden": "true", text: "Conversations" })])]),
      h("section", { class: "sim-main", id: "sim-main", "aria-labelledby": "sim-main-h" }),
      h("aside", { class: "sim-side", id: "sim-side", "aria-labelledby": "sim-side-h" })
    );
    rail = $(".sim-rail", ws); sw = $(".sim-switch", ws); list = $("#sim-list"); main = $("#sim-main"); side = $("#sim-side"); live = $("#sim-live");
    wire();
    if (LAY()) LAY().mount(ws, { say: say, redraw: drawSideSafe });
    Notify.init();
    Bar.init();
    var idt = typeof root.FDE_getIdentity === "function" ? root.FDE_getIdentity() : null;
    if (!idt) { showGate("signin"); return true; }
    if (idt.role === "qc") { qcMode(); return true; }
    load(false);
    // Emails land 5 to 30 minutes after sending; pick them up while the page is open.
    S.timer = root.setInterval(function () { if (!D.hidden && S.data && !S.busy) load(true); }, REFRESH_MS);
    return true;
  }

  /* A QC auditor's login (role "qc") sees the client briefs and nothing else here (owner, Dec 18: "Lessons and
     briefs only"): the Requirements and Architecture tabs stay; the workspace (chat and email), the starter
     prompt, the bell, the status ticks and the "ask the lead" questions are hidden. Nothing is loaded from the
     server, which refuses a QC login on every lead route anyway. */
  function qcMode() {
    S.qc = true;
    D.documentElement.classList.add("cl-qc");
    ["#cl-t-work", "#cl-starter-open", "#cl-bell", "#cl-p-work"].forEach(function (sel) { var n = $(sel); if (n) n.hidden = true; });
    $$(".cl-digq, .cl-st").forEach(function (n) { n.hidden = true; });
    // The menu's "How their system works" links to #architecture; anything else opens the briefs.
    Bar.show(root.location && root.location.hash === "#architecture" ? "architecture" : "requirements");
  }

  root.FDELeadWorkspace = {
    init: init,
    _test: {
      firstName: firstName, initials: initials, decisionOf: decisionOf, usageWord: usageWord, ticketsDraft: ticketsDraft, failWords: failWords, shortDay: shortDay, ticketRows: ticketRows, deadlines: deadlines,
      threadKey: threadKey, mailKey: mailKey, mailRoster: mailRoster, personLabel: personLabel, latestTickets: latestTickets, reviewLine: reviewLine, groupThreads: groupThreads, groupChat: groupChat, markFromCount: markFromCount, splitQuote: splitQuote,
      isQuestion: isQuestion, span: span, rhythm: rhythm, looking: looking, dueLabel: dueLabel, pinnedAsk: pinnedAsk, wantedWeek: wantedWeek, weekParam: weekParam, leadFor: leadFor, state: S
    }
  };
  if (root.document) {
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", function () { init(root.document); });
    else init(root.document);
  }
})(typeof window !== "undefined" ? window : globalThis);
