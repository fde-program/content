/* Practice pages template: persona, interview, coding and survey pages.
   Data comes inline in each page as window.PR (copied from the current site's pages for the approved drafts);
   Coding prep writes its modules into the page itself, so its outside links are plain new-tab anchors.
   No network calls. Storage is per-viewer convenience only, under "fde-d:pr-", and every access is wrapped. */
(function () {
  "use strict";

  var F = window.FDE || {};
  var PR = window.PR || {};

  /* A QC auditor's login (role "qc") reads lessons and client briefs only (owner, Dec 18: "Lessons and briefs
     only"), so the practice interview shows a short note in place of the app; the server refuses it too. */
  (function qcGate() {
    var qc = false;
    try { var i = JSON.parse(localStorage.getItem("fde_identity") || "null"); qc = !!(i && i.role === "qc"); } catch (e) { qc = false; }
    var iv = document.getElementById("iv");
    if (!qc || !iv) return;
    iv.hidden = true;
    var flow = document.getElementById("iv-flow"); if (flow) flow.hidden = true;
    var note = document.createElement("p");
    note.className = "pr-note";
    note.id = "qc-note";
    note.textContent = "The practice interview is for learners. Your QC login can read the lessons and the client briefs.";
    iv.parentNode.insertBefore(note, iv);
    window.FDE_QC_BLOCKED = true;
  })();
  if (window.FDE_QC_BLOCKED) return;
  var esc0 = F.esc || function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  /* typographic apostrophes on display text, then escape */
  function esc(s) { return esc0(String(s).replace(/([A-Za-z])'([A-Za-z])/g, "$1\u2019$2")); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function ls(k, fb) { try { var v = localStorage.getItem("fde-d:pr-" + k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } }
  function save(k, v) { try { localStorage.setItem("fde-d:pr-" + k, JSON.stringify(v)); } catch (e) { /* storage blocked: keep going */ } }
  function reduced() { return F.reducedMotion ? F.reducedMotion() : false; }
  function typing(e) { return F.isTyping ? F.isTyping(e) : /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || ""); }
  function enter(el, dir) {
    el.removeAttribute("data-enter");
    void el.offsetWidth; // restart the keyframe
    el.setAttribute("data-enter", dir || "fwd");
    el.addEventListener("animationend", function done() { el.removeAttribute("data-enter"); el.removeEventListener("animationend", done); });
  }
  function announcer(id) {
    var node = document.getElementById(id);
    if (!node) { node = document.createElement("p"); node.className = "sr-only"; node.id = id; node.setAttribute("aria-live", "polite"); document.body.appendChild(node); }
    return function (t) { node.textContent = ""; setTimeout(function () { node.textContent = t; }, 40); };
  }
  function clockText(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function cap(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }
  function scrollToTop(el) {
    var top = el.getBoundingClientRect().top;
    if (top < 60 || top > window.innerHeight * 0.6) el.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
  }
  function copyText(text, btn, say) {
    var label = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", label);
    function done() { btn.textContent = "Copied"; say("Copied to the clipboard."); setTimeout(function () { btn.textContent = label; }, 1800); }
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) done(); else say("Copy did not work here. Open the prompt and select the text instead.");
    }
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback(); }
    catch (e) { fallback(); }
  }

  /* ---------- stepper: one pre-rendered section at a time, with pips, Previous/Next and arrow keys ---------- */
  function Stepper(root, key, onChange) {
    var secs = $$(".pr-step", root), pips = $$(".pr-pip", root);
    var bar = $(".pr-stepbar", root), prev = $("[data-prev]", bar), next = $("[data-next]", bar), count = $(".pr-count", bar);
    bar.hidden = false;
    var cur = Math.max(0, Math.min(secs.length - 1, ls(key, 0) | 0));
    secs.forEach(function (s, i) { if ("#" + s.id === location.hash) cur = i; });
    function title(i) { return $(".pr-step-h", secs[i]).textContent; }
    function go(i, user) {
      i = Math.max(0, Math.min(secs.length - 1, i));
      var dir = i < cur ? "back" : "fwd";
      secs.forEach(function (s, j) { s.toggleAttribute("data-current", j === i); });
      pips.forEach(function (p, j) { if (j === i) p.setAttribute("aria-current", "step"); else p.removeAttribute("aria-current"); });
      prev.hidden = i === 0;
      next.hidden = i === secs.length - 1;
      next.textContent = i + 1 < secs.length ? "Next: " + (pips[i + 1].querySelector(".pr-pip-t").textContent) : "Next";
      count.textContent = "Step " + (i + 1) + " of " + secs.length;
      if (user && i !== cur) {
        enter(secs[i], dir);
        scrollToTop(root);
        $(".pr-step-h", secs[i]).focus({ preventScroll: true });
        try { history.replaceState(null, "", "#" + secs[i].id); } catch (e) { /* file: or sandboxed */ }
      }
      if (user) pips[i].scrollIntoView({ block: "nearest", inline: "nearest" });
      cur = i;
      save(key, i);
      if (onChange) onChange(i, user);
    }
    prev.addEventListener("click", function () { go(cur - 1, true); });
    next.addEventListener("click", function () { go(cur + 1, true); });
    pips.forEach(function (p, i) { p.addEventListener("click", function () { go(i, true); }); });
    document.addEventListener("keydown", function (e) {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      if (e.target.closest && e.target.closest("input, select, textarea, details, [role=tablist], [contenteditable]")) return;
      if (e.key === "ArrowRight") { go(cur + 1, true); e.preventDefault(); }
      if (e.key === "ArrowLeft") { go(cur - 1, true); e.preventDefault(); }
    });
    go(cur, false);
    return { go: go, cur: function () { return cur; }, mark: function (i, on) { if (pips[i]) pips[i].toggleAttribute("data-done", !!on); } };
  }

  /* tablist keyboard: arrows, Home, End */
  function tabKeys(list, sel, activate) {
    list.addEventListener("keydown", function (e) {
      var tabs = $$(sel, list), i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      var n = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (n === undefined) return;
      e.preventDefault();
      n = (n + tabs.length) % tabs.length;
      tabs[n].focus();
      activate(tabs[n]);
    });
  }

  /* =================================================================== persona */
  function persona() {
    var E = window.FDEPersonaCommunications, A = window.CLIENT_ASKS || PR.asks;
    var host = document.getElementById("pc");
    if (!E || !A || !host) return;
    host.hidden = false;
    var book = E.fixtureBook, PROJECTS = Object.keys(book.scenarios);
    var say = announcer("pc-live");
    var saved = ls("persona", null);
    var S = saved && saved.state && saved.state.version === book.version ? saved
      : { state: E.initialState(), offset: 0, found: {}, week: {}, read: {}, reveal: false, sel: {} };
    var st = S.state, composing = false, view = "list";
    PROJECTS.forEach(function (p) {
      S.found[p] = S.found[p] || {}; if (S.week[p] == null) S.week[p] = 0;
      st.projects[p].threads.forEach(function (t) { if (S.read[t.id] == null) S.read[t.id] = true; });
    });
    if (["chat", "inbox", "coach"].indexOf(S.tab) < 0) S.tab = "chat";
    function persist() { save("persona", S); }
    function now() { return Date.now() + (S.offset || 0); }
    function P() { return st.selectedProject; }
    function scen() { return E.getScenario(P()); }
    function proj() { return st.projects[P()]; }
    function weeksOf(p) { return Object.keys(A.weeks).map(Number).filter(function (w) { return A.weeks[w].e === p; }).sort(function (a, b) { return a - b; }); }
    function weekOfFact(p, factId) { return weeksOf(p)[E.getScenario(p).factOrder.indexOf(factId)]; }
    function fmt(ms) {
      var d = new Date(ms), t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      return d.toDateString() === new Date(now()).toDateString() ? t : d.toLocaleDateString([], { month: "short", day: "numeric" }) + ", " + t;
    }
    var INTENT = { clarify: "a clarifying question", negotiate: "a negotiation", pushback: "pushback" };

    /* engagement switcher */
    var eng = $("#pc-eng");
    eng.innerHTML = PROJECTS.map(function (p) {
      var e = A.engagements[p] || {};
      return '<button type="button" role="tab" class="pc-eng-tab" id="pc-e-' + p + '" data-p="' + p + '" aria-controls="pc-brief">' +
        "<b>" + esc(e.label || book.scenarios[p].projectLabel) + "</b><span>" + esc(e.phase || "") + "</span></button>";
    }).join("");
    function pickProject(p) { st.selectedProject = p; composing = false; view = "list"; persist(); renderAll(); }
    eng.addEventListener("click", function (e) { var b = e.target.closest("[data-p]"); if (b) pickProject(b.getAttribute("data-p")); });
    tabKeys(eng, "[role=tab]", function (b) { pickProject(b.getAttribute("data-p")); });

    /* week chips */
    var weeksHost = $("#pc-weeks");
    weeksHost.addEventListener("click", function (e) {
      var b = e.target.closest("[data-wi]"); if (!b) return;
      S.week[P()] = +b.getAttribute("data-wi"); persist(); renderWeeks(); renderBrief();
    });
    function renderWeeks() {
      var p = P(), sc = scen();
      weeksHost.innerHTML = weeksOf(p).map(function (w, i) {
        var f = S.found[p][sc.factOrder[i]];
        return '<button type="button" class="chip pc-week" data-wi="' + i + '" aria-pressed="' + (S.week[p] === i) + '"' + (f ? " data-found" : "") + '>' +
          '<span class="pc-tick" aria-hidden="true"></span>Week ' + w + (f ? ", " + esc(sc.facts[sc.factOrder[i]].label) : "") +
          '<span class="vh">' + (f ? ", requirement worked out" : ", requirement not worked out yet") + "</span></button>";
      }).join("");
    }

    /* the brief: this week's ask and the requirement under it */
    var brief = $("#pc-brief");
    function renderBrief() {
      var p = P(), sc = scen(), wi = S.week[p], w = weeksOf(p)[wi], ask = A.weeks[w], factId = sc.factOrder[wi], fact = sc.facts[factId];
      var found = !!S.found[p][factId], show = found || S.reveal;
      var n = sc.factOrder.filter(function (f) { return S.found[p][f]; }).length;
      brief.innerHTML =
        '<h2 id="pc-brief-h">This week’s ask</h2>' +
        '<p class="pc-from">Week ' + w + " of " + (A.engagements[p] || {}).label + ", in the client’s words</p>" +
        '<blockquote class="pc-ask"><p>' + esc(ask.ask) + "</p></blockquote>" +
        '<div class="pc-req"' + (found ? " data-found" : "") + '><h3>The requirement under the ask</h3>' +
        (show
          ? '<dl><dt>' + esc(fact.label) + "</dt><dd>" + esc(fact.text) + "</dd><dt>What the client needs</dt><dd>" + esc(cap(fact.businessOutcome)) +
            '.</dd><dt>Smallest safe step</dt><dd>' + esc(cap(fact.safeStep)) + ".</dd></dl>" +
            (found ? "" : '<p class="pr-hint">Shown from the scenario facts. You have not surfaced it in conversation yet.</p>')
          : '<p class="pr-hint">Not worked out yet. Ask the technical lead about this ask in chat, or write to the sponsor. When a reply turns on this week’s requirement, it shows here.</p>') +
        "</div>" +
        '<div class="pc-progress"><span class="num">Worked out: ' + n + " of " + sc.factOrder.length + '</span><span class="pc-pbar" aria-hidden="true"><i style="--p:' + (n / sc.factOrder.length) + '"></i></span></div>' +
        '<label class="pc-switch"><input type="checkbox" role="switch" id="pc-reveal"' + (S.reveal ? " checked" : "") + "> Show every scenario fact, as the live page does</label>" +
        '<p><button type="button" class="btn btn-quiet" id="pc-reset">Reset this engagement</button></p>';
    }
    brief.addEventListener("change", function (e) { if (e.target.id === "pc-reveal") { S.reveal = e.target.checked; persist(); renderBrief(); $("#pc-reveal").focus(); } });
    brief.addEventListener("click", function (e) {
      if (e.target.id !== "pc-reset") return;
      st.projects[P()] = E.initialState().projects[P()];
      S.found[P()] = {}; composing = false; view = "list";
      persist(); renderAll(); say("This engagement is back to its start.");
    });

    function markFound(p, factId) {
      if (!factId || S.found[p][factId]) return false;
      S.found[p][factId] = true;
      var w = weekOfFact(p, factId), sc = E.getScenario(p);
      if (p === P()) { S.week[p] = sc.factOrder.indexOf(factId); renderWeeks(); renderBrief(); }
      say("Requirement worked out: " + sc.facts[factId].label + ", Week " + w + ".");
      return true;
    }

    /* channel tabs */
    var TABS = [["chat", "Technical-lead chat"], ["inbox", "Stakeholder inbox"], ["coach", "Formative coaching"]];
    var tabsHost = $("#pc-tabs");
    function unread() { return proj().threads.filter(function (t) { return S.read[t.id] === false; }).length; }
    function renderTabs() {
      var u = unread();
      tabsHost.innerHTML = TABS.map(function (t) {
        return '<button type="button" role="tab" class="pc-tab" id="pc-tab-' + t[0] + '" data-tab="' + t[0] + '" aria-controls="pc-panel-' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '" tabindex="' + (S.tab === t[0] ? 0 : -1) + '">' +
          t[1] + (t[0] === "inbox" && u ? ' <span class="pc-badge num" aria-label="' + u + ' unread">' + u + "</span>" : "") + "</button>";
      }).join("");
      TABS.forEach(function (t) { $("#pc-panel-" + t[0]).hidden = S.tab !== t[0]; });
    }
    function pickTab(t, focus) {
      if (S.tab === t) return;
      S.tab = t; persist(); if (t === "inbox") renderInbox(); else renderTabs(); enter($("#pc-panel-" + t), "fade");
      if (focus) $("#pc-tab-" + t).focus();
    }
    tabsHost.addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) pickTab(b.getAttribute("data-tab")); });
    tabKeys(tabsHost, "[role=tab]", function (b) { pickTab(b.getAttribute("data-tab"), true); });

    /* ----- chat with the technical lead ----- */
    var chat = $("#pc-panel-chat");
    function msgHtml(m, isNew) {
      if (m.from === "found") {
        var sc = scen();
        return '<li class="pc-found"' + (isNew ? " data-new" : "") + '>Requirement worked out: ' + esc(sc.facts[m.factId].label) + ", Week " + weekOfFact(P(), m.factId) + "</li>";
      }
      var lead = m.from !== "learner";
      return '<li class="pc-msg" data-from="' + (lead ? "lead" : "learner") + '"' + (isNew ? " data-new" : "") + '><span class="pc-msg-meta">' +
        (lead ? esc(scen().technicalLeadLabel) + (m.intent ? ", reading your message as " + INTENT[m.intent] : "") : "You") + ", " + fmt(m.at) +
        "</span><p>" + esc(m.text) + "</p></li>";
    }
    function renderChat() {
      var sc = scen();
      chat.innerHTML =
        '<div class="pc-panel-head"><h3>' + esc(sc.technicalLeadLabel) + '</h3><p class="pr-hint">Ask for clarification, negotiate scope, or test respectful pushback. The lead answers from the same scenario facts every time.</p></div>' +
        '<ol class="pc-log" id="pc-log" aria-label="Chat with the technical lead">' + proj().chat.map(function (m) { return msgHtml(m); }).join("") + "</ol>" +
        '<p class="pc-typing" id="pc-typing"></p>' +
        '<form class="pc-compose" id="pc-chat-form"><div class="pc-sugg" aria-label="Suggested messages">' +
        sc.chatPrompts.map(function (q) { return '<button type="button" class="chip" data-sugg>' + esc(q) + "</button>"; }).join("") + "</div>" +
        '<label class="sr-only" for="pc-chat-in">Message the technical lead</label><div class="pc-row">' +
        '<textarea id="pc-chat-in" rows="2" placeholder="' + esc(PR.chatHint || "") + '"></textarea>' +
        '<button type="submit" class="btn btn-primary">Send</button></div></form>';
      var log = $("#pc-log"); log.scrollTop = log.scrollHeight;
    }
    function appendChat(m) {
      var log = $("#pc-log"); if (!log) return;
      log.insertAdjacentHTML("beforeend", msgHtml(m, !reduced()));
      log.scrollTop = log.scrollHeight;
    }
    chat.addEventListener("click", function (e) {
      var s = e.target.closest("[data-sugg]"); if (!s) return;
      var inp = $("#pc-chat-in"); inp.value = s.textContent; inp.focus();
    });
    chat.addEventListener("keydown", function (e) {
      if (e.target.id === "pc-chat-in" && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#pc-chat-form").requestSubmit(); }
    });
    chat.addEventListener("submit", function (e) {
      e.preventDefault();
      var inp = $("#pc-chat-in"), text = inp.value.trim(), p = P();
      if (!text) { inp.focus(); return; }
      var m = { from: "learner", at: now(), text: text };
      proj().chat.push(m); appendChat(m); inp.value = ""; persist();
      $("#pc-typing").textContent = "The lead is typing…";
      setTimeout(function () {
        var r = E.generateChatReply(p, text), reply = { from: "lead", at: now(), text: r.text, factId: r.factId, intent: r.intent };
        st.projects[p].chat.push(reply);
        var isNew = markFound(p, r.factId);
        if (isNew) st.projects[p].chat.push({ from: "found", at: now(), factId: r.factId });
        persist();
        if (P() !== p) return;
        var t = $("#pc-typing"); if (t) t.textContent = "";
        appendChat(reply); if (isNew) appendChat({ from: "found", factId: r.factId });
        say("The lead replied.");
      }, reduced() ? 250 : 750);
    });

    /* ----- stakeholder inbox: list, reading pane, compose, delayed replies ----- */
    var inbox = $("#pc-panel-inbox");
    function status(t) { return E.threadStatus(t, now()); }
    function statusWord(s) { return s === "replied" ? "Replied" : s === "sent" ? "Sent" : "Awaiting reply"; }
    function sortedThreads() { return proj().threads.slice().sort(function (a, b) { return last(b).at - last(a).at || (b.sentAt || 0) - (a.sentAt || 0); }); }
    function last(t) { return t.messages[t.messages.length - 1]; }
    function selThread() {
      var ts = sortedThreads(), id = S.sel[P()];
      return ts.filter(function (t) { return t.id === id; })[0] || ts[0] || null;
    }
    function wide() { return !!(window.matchMedia && matchMedia("(min-width: 768px)").matches); }
    function waitLeft(t) { return Math.max(0, Math.ceil((t.deliverAt - now()) / 60000)); }
    function renderInbox() {
      var sc = scen(), cur = selThread();
      if (cur) S.sel[P()] = cur.id;
      if (cur && !composing && S.tab === "inbox" && (view === "read" || wide())) S.read[cur.id] = true;
      var rows = sortedThreads().map(function (t) {
        var s = status(t), l = last(t), fromSponsor = l.from === "stakeholder";
        return '<li><button type="button" class="pc-thread" data-th="' + esc(t.id) + '"' + (cur && t.id === cur.id && !composing ? ' aria-current="true"' : "") + (S.read[t.id] === false ? " data-unread" : "") + ">" +
          '<span class="pc-dot" aria-hidden="true"></span><span class="pc-t-from">' + (fromSponsor ? esc(sc.stakeholderLabel) : "To: " + esc(sc.stakeholderLabel)) + "</span>" +
          '<span class="pc-t-time num">' + fmt(l.at) + "</span>" +
          '<span class="pc-t-sub">' + (S.read[t.id] === false ? '<span class="vh">Unread. </span>' : "") + esc(t.subject) + "</span>" +
          '<span class="pc-t-snip"><span class="pc-status" data-s="' + s + '">' + statusWord(s) + (s !== "replied" ? ", about " + waitLeft(t) + " min" : "") + "</span>. " + esc(l.text) + "</span></button></li>";
      }).join("");
      var read;
      if (composing) {
        read = '<form class="pc-cform" id="pc-cform"><button type="button" class="btn btn-quiet pc-back" data-back>Back to inbox</button><h3>' + (composing.re ? "Reply" : "New message") + "</h3>" +
          '<div class="pc-crow"><label for="pc-to">To</label><input id="pc-to" type="text" readonly value="' + esc(sc.stakeholderLabel) + '"></div>' +
          '<div class="pc-crow"><label for="pc-sub">Subject</label><input id="pc-sub" type="text" maxlength="140" required value="' + esc(composing.subject || "") + '"></div>' +
          '<label class="sr-only" for="pc-body">Message</label><textarea id="pc-body" maxlength="3000" required placeholder="' + esc(PR.composeHint || "") + '"></textarea>' +
          '<div class="pc-row"><button type="submit" class="btn btn-primary">Send in simulation</button><button type="button" class="btn btn-quiet" data-discard>Discard</button></div>' +
          '<p class="pr-hint">Nothing leaves this browser. The sponsor’s reply arrives 15 to 30 minutes after you send, on the clock below.</p></form>';
      } else if (cur) {
        var s = status(cur);
        read = '<button type="button" class="btn btn-quiet pc-back" data-back>Back to inbox</button><h3>' + esc(cur.subject) + '</h3><p class="pc-status" data-s="' + s + '">' + statusWord(s) + "</p>" +
          cur.messages.map(function (m) {
            var mine = m.from === "learner";
            return '<article class="pc-mail-msg"><p class="pc-mail-head"><span><b>' + (mine ? "You" : esc(sc.stakeholderLabel)) + "</b> to " + (mine ? esc(sc.stakeholderLabel) : "you") + '</span><span class="num">' + fmt(m.at) + "</span></p><p>" + esc(m.text) + "</p></article>";
          }).join("") +
          (s !== "replied" && cur.deliverAt
            ? '<div class="pc-wait" role="status"><p><b>Reply arrives in about ' + waitLeft(cur) + " min.</b> The sponsor answers 15 to 30 minutes after you send, as on the live page. Use the demo clock to skip ahead.</p>" +
              '<span class="pc-wait-bar" aria-hidden="true"><i style="--p:' + Math.min(1, (now() - cur.sentAt) / (cur.deliverAt - cur.sentAt)).toFixed(3) + '"></i></span></div>'
            : '<p><button type="button" class="btn btn-outline" data-reply>Reply</button></p>');
      } else {
        read = '<p class="pr-hint">Compose a message to start a thread with the sponsor.</p>';
      }
      inbox.innerHTML =
        '<div class="pc-mail" data-view="' + (composing || view === "read" ? "read" : "list") + '"><div class="pc-mlist"><div class="pc-mtool"><h3>Inbox</h3><button type="button" class="btn btn-primary" data-compose>Compose</button></div>' +
        '<ul class="pc-threads" aria-label="Threads with the sponsor">' + rows + "</ul></div>" +
        '<div class="pc-read" id="pc-read">' + read + "</div></div>" +
        '<div class="pc-clock"><span>Demo clock <b class="num">' + fmt(now()) + "</b></span>" +
        '<button type="button" class="btn btn-outline" data-adv="15">Advance 15 min</button><button type="button" class="btn btn-outline" data-adv="30">Advance 30 min</button>' +
        (S.offset ? '<button type="button" class="btn btn-quiet" data-adv="0">Back to real time</button>' : "") +
        "<span>The live page shows this clock only in its test mode.</span></div>";
      renderTabs();
    }
    inbox.addEventListener("click", function (e) {
      var b;
      if ((b = e.target.closest("[data-th]"))) { S.sel[P()] = b.getAttribute("data-th"); composing = false; view = "read"; persist(); renderInbox(); var h = $("#pc-read h3"); if (h) { h.tabIndex = -1; h.focus(); } return; }
      if (e.target.closest("[data-compose]")) { composing = { subject: "" }; renderInbox(); $("#pc-sub").focus(); return; }
      if (e.target.closest("[data-reply]")) { var t = selThread(); composing = { re: true, subject: /^re:/i.test(t.subject) ? t.subject : "Re: " + t.subject }; renderInbox(); $("#pc-body").focus(); return; }
      if (e.target.closest("[data-discard]")) { composing = false; renderInbox(); $("[data-compose]", inbox).focus(); return; }
      if (e.target.closest("[data-back]")) { composing = false; view = "list"; renderInbox(); var r = $(".pc-thread[aria-current]", inbox) || $("[data-compose]", inbox); r.focus(); return; }
      if ((b = e.target.closest("[data-adv]"))) {
        var m = +b.getAttribute("data-adv");
        S.offset = m ? (S.offset || 0) + m * 60000 : 0;
        persist(); tick(true);
        say(m ? "Demo clock moved ahead " + m + " minutes." : "Demo clock is back to real time.");
        var again = $('[data-adv="' + m + '"]', inbox) || $("[data-adv]", inbox); if (again) again.focus();
      }
    });
    inbox.addEventListener("submit", function (e) {
      e.preventDefault();
      var subject = $("#pc-sub").value.trim(), body = $("#pc-body").value.trim();
      if (!subject) { $("#pc-sub").focus(); return; }
      if (!body) { $("#pc-body").focus(); return; }
      var t = E.createEmailThread(P(), { subject: subject, body: body }, now(), P() + "-thread-" + (st.nextThreadNumber++));
      t.status = "awaiting";
      proj().threads.push(t); S.sel[P()] = t.id; S.read[t.id] = true; composing = false; view = "read";
      persist(); renderInbox();
      say("Sent in the simulation. The sponsor replies in about " + waitLeft(t) + " minutes.");
      var h = $("#pc-read h3"); if (h) { h.tabIndex = -1; h.focus(); }
    });

    /* delayed replies: the live page's own deterministic deliverAt, revealed by the real rules */
    function tick(force) {
      var pending = {};
      PROJECTS.forEach(function (p) { st.projects[p].threads.forEach(function (t) { if (!t.messages.some(function (m) { return m.from === "stakeholder"; })) pending[t.id] = p; }); });
      var changed = E.revealDueReplies(st, now()), arrived = 0;
      Object.keys(pending).forEach(function (id) {
        var p = pending[id], t = st.projects[p].threads.filter(function (x) { return x.id === id; })[0];
        var r = t && t.messages.filter(function (m) { return m.from === "stakeholder"; })[0];
        if (r) { S.read[id] = false; arrived++; markFound(p, r.factId); }
      });
      if (changed || force) { persist(); if (!composing) renderInbox(); else renderTabs(); }
      if (arrived) say(arrived === 1 ? "New reply from the sponsor." : arrived + " new replies from the sponsor.");
    }
    setInterval(function () { tick(S.tab === "inbox" && !composing); }, 15000);

    /* ----- formative coaching ----- */
    var coach = $("#pc-panel-coach");
    function renderCoach() {
      coach.innerHTML = '<div class="pc-panel-head"><h3>Communication coaching</h3><p class="pr-hint">Review your chat and stakeholder messages for clarity, question quality, persuasion, respectful pushback, expectation-setting, and rapport. This is formative practice only.</p></div>' +
        '<p><button type="button" class="btn btn-primary" id="pc-coach-run">Review my communication</button></p><p class="pr-hint" id="pc-coach-stat" aria-live="polite"></p><ul class="pc-coach" id="pc-coach-list"></ul>' +
        '<p class="pr-hint"><b>Hard boundary:</b> coaching does not determine, change, export, or feed grades, assessment results, progress completion, trainer manifests, or scored rubrics.</p>';
    }
    coach.addEventListener("click", function (e) {
      if (e.target.id !== "pc-coach-run") return;
      var text = E.transcriptText(st, P()), stat = $("#pc-coach-stat"), list = $("#pc-coach-list");
      if (!text.trim()) { list.innerHTML = ""; stat.textContent = "Send a chat message or an email first. Coaching reads only what you wrote."; return; }
      var r = E.coachTranscript(text), n = r.criteria.filter(function (c) { return c.signal === "evidence-present"; }).length;
      stat.textContent = "Showing in your messages: " + n + " of " + r.criteria.length + ". Formative only, nothing is scored.";
      list.innerHTML = r.criteria.map(function (c) {
        var ok = c.signal === "evidence-present";
        return '<li class="pc-crit" data-s="' + c.signal + '"><b>' + esc(c.label) + '</b><span class="state" data-state="' + (ok ? "done" : "not-started") + '">' + (ok ? "Showing" : "Try next") + "</span><p>" + esc(c.message) + "</p></li>";
      }).join("");
    });

    function renderAll() {
      $$(".pc-eng-tab", eng).forEach(function (b) {
        var on = b.getAttribute("data-p") === P();
        b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1;
      });
      renderWeeks(); renderBrief(); renderChat(); renderInbox(); renderCoach(); renderTabs();
    }
    renderAll();
    tick(false);
  }

  /* =================================================================== interview */
  function interview() {
    var root = $("#iv");
    if (!root) return;
    var C = PR.copy || {}, say = announcer("iv-live"), W = window.WEEKS || [];
    var flowEl = $("#iv-flow");
    var FLOWS = {
      interview: { steps: ["Customize", "Questions", "Scoring", "Results"], at: { lobby: 0, question: 1, scoring: 2, results: 3 } },
      design: { steps: ["Track", "Scope and design", "Explain", "Adapt", "Results"], at: { track: 0, scen: 0, design: 1, explain: 2, reviewing: 3, adapt: 3, dresults: 4 } },
      collab: { steps: ["Pick material", "Chat", "Feedback"], at: { collab: 0, cchat: 1, cresults: 2 } }
    };
    var iv = { week: 1, days: [], cum: false, count: 10, qi: 0, qs: [], recs: [], id: null, queue: null, done: null };
    var sd = { track: null, pick: null, clar: [] };
    var cb = { week: 1, days: [], id: null, who: "", left: 0, canFinish: false, closed: false, busy: false, log: [], res: null };
    var timers = [];
    function clearTimers() { timers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); timers = []; }
    function screen(name) { return $('[data-screen="' + name + '"]', root); }
    var curRec = null;
    function show(name) {
      clearTimers();
      unmountEx();
      if (curRec) { try { curRec.stop(); } catch (e) { /* already stopped */ } curRec = null; }
      hush();
      var el = screen(name);
      if (RENDER[name]) RENDER[name](el);
      // a drawn screen is drawn again each time it opens, so empty the one being left: no second #iv-ans behind it
      $$(".iv-screen", root).forEach(function (s) { if (s !== el && !s.hidden && RENDER[s.getAttribute("data-screen")]) s.innerHTML = ""; s.hidden = s !== el; });
      if (!reduced()) enter(el, "fwd");
      var flow = null;
      Object.keys(FLOWS).forEach(function (k) { if (name in FLOWS[k].at) flow = FLOWS[k]; });
      flowEl.hidden = !flow;
      if (flow) {
        var at = flow.at[name];
        flowEl.innerHTML = flow.steps.map(function (s, i) { return "<li" + (i === at ? ' aria-current="step"' : i < at ? " data-done" : "") + ">" + s + (i < at ? '<span class="vh">, done</span>' : "") + "</li>"; }).join("");
      }
      scrollToTop(flow ? flowEl : root);
      var h = $("h2", el); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-mode],[data-track],[data-show]"); if (!b) return;
      if (b.hasAttribute("data-mode")) { var m = b.getAttribute("data-mode"); show(m === "interview" ? "lobby" : m === "design" ? "track" : "collab"); }
      else if (b.hasAttribute("data-track")) { sd = { track: b.getAttribute("data-track"), pick: null, clar: [] }; show("scen"); }
      else show(b.getAttribute("data-show"));
    });
    /* the drawing canvas: React, ReactDOM and Excalidraw are served from this site (assets/vendor/, each with a SOURCE.md)
       and load only when a design session opens */
    var exLoad = null;
    function loadEx() {
      if (window.ExcalidrawLib && window.React && window.ReactDOM) return Promise.resolve();
      if (exLoad) return exLoad;
      var base = new URL("../assets/vendor/", document.baseURI).href;
      window.EXCALIDRAW_ASSET_PATH = base + "excalidraw/0.17.6/";
      function one(src) {
        return new Promise(function (res, rej) {
          var s = document.createElement("script"); s.src = base + src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
        });
      }
      exLoad = one("react/18.2.0/react.production.min.js").then(function () { return one("react-dom/18.2.0/react-dom.production.min.js"); })
        .then(function () { return one("excalidraw/0.17.6/excalidraw.production.min.js"); })
        .then(function () { if (!(window.ExcalidrawLib && window.ExcalidrawLib.Excalidraw)) throw new Error("canvas"); }, function (e) { exLoad = null; throw e; });
      return exLoad;
    }
    function dark() { var t = document.documentElement.getAttribute("data-theme"); return t ? t === "dark" : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); }
    function mountEx(host) {
      try {
        host.innerHTML = "";
        var R = window.React, Lib = window.ExcalidrawLib, root = window.ReactDOM.createRoot(host);
        root.render(R.createElement(Lib.Excalidraw, {
          theme: dark() ? "dark" : "light",
          initialData: sd.sceneData || null,
          excalidrawAPI: function (api) { sd.api = api; },
          UIOptions: { canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false }, tools: { image: false } }
        }));
        sd.ex = root;
      } catch (e) { host.innerHTML = '<p class="pr-hint">The drawing canvas didn\'t load. You can still scope with the client and describe your design out loud in the next step.</p>'; }
    }
    function unmountEx() {
      if (sd.api) { try { sd.sceneData = { elements: sd.api.getSceneElements() }; } catch (e) { /* keep the last copy */ } }
      if (sd.ex) { try { sd.ex.unmount(); } catch (e) { /* already gone */ } }
      sd.ex = null; sd.api = null;
    }
    function sceneJson() {
      if (!sd.api) return sd.scene || null;
      try { return JSON.stringify({ type: "excalidraw", version: 2, elements: sd.api.getSceneElements() || [], appState: { viewBackgroundColor: "#ffffff" }, files: {} }); } catch (e) { return null; }
    }
    function pngOf() {
      var Lib = window.ExcalidrawLib;
      if (!sd.api || !Lib || !Lib.exportToBlob) return Promise.resolve(null);
      try {
        var els = sd.api.getSceneElements() || []; if (!els.length) return Promise.resolve(null);
        return Lib.exportToBlob({
          elements: els, files: sd.api.getFiles ? sd.api.getFiles() : {}, mimeType: "image/png", quality: 0.8,
          appState: { exportBackground: true, viewBackgroundColor: "#ffffff", exportWithDarkMode: false },
          getDimensions: function (w, h) { var k = Math.min(1, 1400 / Math.max(w, h)); return { width: Math.round(w * k), height: Math.round(h * k), scale: k }; }
        }).then(function (blob) {
          return new Promise(function (res) { var r = new FileReader(); r.onloadend = function () { res(r.result); }; r.onerror = function () { res(null); }; r.readAsDataURL(blob); });
        }, function () { return null; });
      } catch (e) { return Promise.resolve(null); }
    }
    function thumb() { return sd.png && /^data:image\/png;base64,/.test(sd.png) ? '<div class="iv-panel"><h3>Your design</h3><img class="sd-thumb" src="' + sd.png + '" alt="Your diagram, as you left it"></div>' : ""; }
    function srcLine(s) {
      var u = null; try { u = s.sourceUrl ? new URL(s.sourceUrl) : null; } catch (e) { u = null; }
      var ok = u && u.protocol === "https:" && !u.username && !u.password;
      if (!s.liveSystem && !ok) return "";
      return '<p class="pr-hint">Grounded in: ' + (ok ? '<a href="' + esc0(u.href) + '" target="_blank" rel="noopener">' + esc(s.liveSystem || u.hostname) + "</a>" : esc(s.liveSystem || "")) + "</p>";
    }
    function trackTitle() { return (PR.tracks.filter(function (t) { return t.id === sd.track; })[0] || {}).t || ""; }
    function scopeMin() { return iv.days.length ? 2 : 10; }
    function est(n) { var m = n * 3 + 15; return m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min"; }

    /* an answer box: Record (speech to text in this browser, with a real countdown) or Type instead, then
       review the transcript and submit. onSubmit gets the text and the delivery numbers the judge reads. */
    var STT = window.STT || null, MAXC = 2200;
    function words(s) { s = String(s || "").trim(); return s ? s.split(/\s+/).length : 0; }
    function fillers(s) {
      s = " " + String(s || "").toLowerCase() + " ";
      var n = 0;
      ["um", "uh", "uhh", "er", "erm", "ah", "like", "you know", "kind of", "sort of", "i mean"].forEach(function (w) {
        var re = new RegExp("(^|[^a-z])" + w.replace(/ /g, "\\s+") + "(?=[^a-z]|$)", "g");
        while (re.exec(s)) n++;
      });
      return n;
    }
    function delivery(text, t0, t1, spoken) {
      var w = words(text), ms = spoken && t0 && t1 > t0 ? t1 - t0 : null, f = fillers(text);
      return { durationMs: ms, words: w, wpm: ms ? Math.round(w / (ms / 60000)) : null, fillerCount: f, fillerRate: Math.round(f / Math.max(w, 1) * 1000) / 1000, mode: spoken ? "speech" : "typed" };
    }
    function answerBox(host, capMs, submitLabel, onSubmit) {
      var rec = null, t0 = 0, t1 = 0, spoken = false, canSpeak = !!(STT && STT.supported());
      function ready() {
        host.innerHTML = '<div class="iv-rec">' + (canSpeak ? '<button type="button" class="btn btn-primary" data-rec>Record</button>' : "") + '<button type="button" class="btn btn-' + (canSpeak ? "quiet" : "primary") + '" data-type>Type instead</button></div>' +
          '<p class="pr-hint">' + (canSpeak ? "Record turns your speech into text in this browser, for up to " + Math.round(capMs / 60000) + " minutes. You review the text before you submit." : "Speaking your answer needs Chrome or Edge. Type it here instead.") + "</p>";
      }
      function recording() {
        spoken = true; t0 = Date.now(); t1 = 0;
        host.innerHTML = '<div class="iv-rec"><span class="iv-recdot" aria-hidden="true"></span><span>Recording…</span><span class="iv-clock num" id="iv-clock">' + clockText(capMs) + '</span><button type="button" class="btn btn-primary" data-stop>Stop and review</button></div><p class="pr-hint num" id="iv-wc" aria-live="off">0 words</p>';
        rec = STT.createRecorder({
          onUpdate: function (t) { var n = $("#iv-wc", host); if (n) n.textContent = words(t) + " words" + (words(t) > 270 ? ", nearly at the limit" : ""); if (words(t) >= 300) stop(); },
          onError: function (e) { if (e && e.error !== "no-speech" && e.error !== "aborted") { var r0 = rec; rec = null; curRec = null; try { if (r0) r0.stop(); } catch (x) { /* gone */ } say("Speech capture stopped. Type your answer instead."); spoken = false; review("", "Speech capture isn't working in this browser right now, so type your answer."); } }
        });
        curRec = rec; rec.start();
        say("Recording. " + Math.round(capMs / 60000) + " minutes.");
        var t = setInterval(function () {
          var left = capMs - (Date.now() - t0), c = $("#iv-clock", host);
          if (c) c.textContent = clockText(left);
          if (left <= 0) { stop(); say("Time is up."); }
        }, 250);
        timers.push(t);
        $("[data-stop]", host).focus();
      }
      function stop() {
        if (!rec) return;
        var r = rec; rec = null; curRec = null; t1 = Date.now();
        try { r.stop(); } catch (e) { /* already stopped */ }
        var got = r.getTranscript();
        if (!got) { spoken = false; review("", "Nothing was picked up. Type your answer, or record again."); }
        else review(got, "");
      }
      function review(text, note) {
        clearTimers();
        host.innerHTML = '<div class="pr-field"><label for="iv-ans">Your answer <span class="pr-hint">' + esc(note || (spoken ? C.editHint || "" : "Type what you would say")) + '</span></label><textarea id="iv-ans" rows="7" maxlength="' + MAXC + '"></textarea><p class="pr-hint num" id="iv-wc" aria-live="off"></p></div>' +
          '<p class="iv-row"><button type="button" class="btn btn-primary" data-submit>' + submitLabel + "</button>" + (canSpeak ? '<button type="button" class="btn btn-quiet" data-rec>Record again</button>' : "") + "</p>";
        var ta = $("#iv-ans", host);
        ta.value = String(text || "").slice(0, MAXC);
        function count() { var n = words(ta.value); $("#iv-wc", host).textContent = n + " words" + (n > 245 ? ". " + (C.long || "") : ""); }
        ta.oninput = count; count(); ta.focus();
      }
      host.onclick = function (e) {
        var b = e.target.closest("button"); if (!b || b.disabled) return;
        if (b.hasAttribute("data-rec")) recording();
        else if (b.hasAttribute("data-stop")) stop();
        else if (b.hasAttribute("data-type")) { spoken = false; review("", ""); }
        else if (b.hasAttribute("data-submit")) {
          var text = (($("#iv-ans", host) || {}).value || "").trim();
          if (!text) { say("Write or record an answer first."); $("#iv-ans", host).focus(); return; }
          b.disabled = true;
          onSubmit(text, delivery(text, t0, t1, spoken));
        }
      };
      ready();
    }

    /* the scored interview: questions, judging and the final scores all come from the program, through live.js.
       The access code goes only in the body of /session and /interview/start; the rest carry the interview's id. */
    function live() { return window.FDE_LIVE && window.FDE_LIVE.ready() ? window.FDE_LIVE : null; }
    function slug(w, d) { return "w" + String(w).padStart(2, "0") + "d" + (d + 1); }
    function judge(r) {
      var L = live(), body = { interviewId: iv.id, questionId: r.q.id, transcript: r.text, delivery: r.delivery };
      function once() { return L.post("/judge", body).then(function (x) { if (!x.ok || !x.data || !x.data.ok) throw new Error("judge"); return x.data; }); }
      return once().catch(function () { return once(); }).then(function (d) { r.fb = d; }, function () { r.fb = null; });
    }
    /* chat text: ``` fences become code blocks with a Copy button, `ticks` become inline code, the rest is escaped prose */
    function rich(t) {
      var s = String(t == null ? "" : t), out = "", last = 0, m, re = /```([\w+-]*)[ \t]*\r?\n?([\s\S]*?)```/g;
      function prose(p) {
        p = p.replace(/^\n+|\n+$/g, ""); if (!p) return "";
        return "<p>" + p.split(/(`[^`\n]+`)/).map(function (x) { return /^`[^`\n]+`$/.test(x) ? "<code>" + esc0(x.slice(1, -1)) + "</code>" : esc(x); }).join("").replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br>") + "</p>";
      }
      while ((m = re.exec(s))) {
        out += prose(s.slice(last, m.index)) + '<div class="cb-code"><div class="cb-code-h"><span>' + esc0((m[1] || "code").toLowerCase()) + '</span><button type="button" class="cb-copy" data-copy>Copy</button></div><pre><code>' + esc0((m[2] || "").replace(/\s+$/, "")) + "</code></pre></div>";
        last = re.lastIndex;
      }
      return out + prose(s.slice(last));
    }
    var tts = ls("iv-tts", true);
    function speak(t) { if (STT && STT.tts) STT.tts.speak(t, tts); }
    function hush() { if (STT && STT.tts) STT.tts.cancel(); }

    var RENDER = {
      lobby: function (el) {
        var wk = W[iv.week - 1] || { days: [] }, L = live(), code = L ? L.code() : "";
        el.innerHTML = '<h2 id="iv-lobby-h">Customize your interview</h2>' +
          '<p class="pr-hint" id="iv-sess" role="status"></p>' +
          '<div class="iv-panel"><div class="iv-cols">' +
          '<div class="pr-field"><label for="iv-week">Week</label><select class="pr-input" id="iv-week">' + W.map(function (w) { return '<option value="' + w.w + '"' + (w.w === iv.week ? " selected" : "") + ">Week " + w.w + "</option>"; }).join("") + "</select></div>" +
          '<fieldset class="pr-field iv-fs"><legend class="pr-hint">Days (optional — leave empty for the whole week)</legend><div class="iv-days">' +
          wk.days.map(function (d, i) { return '<button type="button" class="chip" data-day="' + i + '" aria-pressed="' + (iv.days.indexOf(i) >= 0) + '" title="' + esc(d.t) + '">' + (F.WEEKDAYS || ["Mon", "Tue", "Wed", "Thu", "Fri"])[i] + '<span class="vh">: ' + esc(d.t) + "</span></button>"; }).join("") +
          '</div><p class="pr-hint" id="iv-scope"></p></fieldset></div>' +
          '<label class="pr-checkrow"><input type="checkbox" id="iv-cum"' + (iv.cum ? " checked" : "") + "> <span>Cumulative — also draw from prior weeks' material</span></label>" +
          '<label class="pr-checkrow"><input type="checkbox" id="iv-tts"' + (tts ? " checked" : "") + "> <span>Read each question aloud</span></label>" +
          '<div class="pr-field"><label for="iv-count">Number of questions <b class="num" id="iv-count-v"></b></label><input type="range" class="iv-slider" id="iv-count" min="2" max="20" step="1"></div>' +
          '<p class="iv-est"><span class="pr-hint">Est. time</span><b class="num" id="iv-est"></b><span class="pr-hint">About 3 minutes a question, plus 15 minutes to read your feedback.</span></p></div>' +
          '<div class="iv-panel"><h3>How it works</h3><ol class="iv-how">' + PR.how.map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ol></div>" +
          '<p class="iv-row"><button type="button" class="btn btn-quiet" data-show="arena">Back</button><button type="button" class="btn btn-primary" id="iv-start">Start interview</button></p><p class="pr-hint" id="iv-start-msg" role="status"></p>';
        var sess = $("#iv-sess", el), startBtn = $("#iv-start", el);
        if (!L) { sess.textContent = "Interviews aren't available right now. Try again later."; startBtn.disabled = true; }
        else if (!code) { sess.textContent = "Sign in to take a scored interview."; startBtn.disabled = true; }
        else L.post("/session", { passcode: code }).then(function (r) {
          var d = r.data || {};
          if (!r.ok || !d.ok) { if (d.error === "bad_passcode") { sess.textContent = "Your sign-in wasn't recognized. Log out and sign in again."; startBtn.disabled = true; } return; }
          if (d.practice) { sess.textContent = "Practice account: no daily limit."; return; }
          var left = d.attemptsRemaining | 0;
          sess.textContent = (left ? left + " interview" + (left > 1 ? "s" : "") + " left today. " : "No interviews left today. Back tomorrow. ") + (d.weeklyInterviewDone ? "This week's interview is done, so extra runs are all upside." : "You haven't done this week's interview yet.");
          if (!left) startBtn.disabled = true;
        }, function () { /* the lobby still works; start reports any problem */ });
        function sync() {
          iv.count = Math.max(scopeMin(), Math.min(20, iv.count));
          var s = $("#iv-count", el); s.value = iv.count;
          $("#iv-count-v", el).textContent = iv.count;
          $("#iv-est", el).textContent = est(iv.count);
          $("#iv-scope", el).textContent = iv.days.length ? "Specific days: 2 questions minimum." : "Whole week: 10 questions minimum.";
        }
        el.onchange = function (e) {
          if (e.target.id === "iv-week") { iv.week = +e.target.value; iv.days = []; RENDER.lobby(el); $("#iv-week", el).focus(); }
          if (e.target.id === "iv-cum") iv.cum = e.target.checked;
          if (e.target.id === "iv-tts") { tts = e.target.checked; save("iv-tts", tts); if (!tts) hush(); }
        };
        el.oninput = function (e) { if (e.target.id === "iv-count") { iv.count = +e.target.value; sync(); } };
        el.onclick = function (e) {
          var d = e.target.closest("[data-day]");
          if (d) { var i = +d.getAttribute("data-day"), k = iv.days.indexOf(i); if (k >= 0) iv.days.splice(k, 1); else iv.days.push(i); d.setAttribute("aria-pressed", String(k < 0)); sync(); }
          if (e.target.id === "iv-start" && !startBtn.disabled) begin();
        };
        function begin() {
          var msg = $("#iv-start-msg", el), sel = iv.days.length ? iv.days.slice().sort() : wk.days.map(function (_, i) { return i; });
          startBtn.disabled = true; msg.textContent = "Starting…";
          L.post("/interview/start", { passcode: L.code(), days: sel.map(function (i) { return slug(iv.week, i); }), cumulative: iv.cum, count: iv.count }).then(function (r) {
            var dd = r.data || {};
            if (r.ok && dd.ok && dd.questions && dd.questions.length) {
              iv.id = dd.interviewId; iv.qs = dd.questions; iv.count = dd.questions.length; iv.qi = 0; iv.recs = []; iv.queue = Promise.resolve(); iv.done = null;
              return show("question");
            }
            startBtn.disabled = false;
            msg.textContent = dd.error === "cap_reached" ? "You've used today's interviews. Back tomorrow." : dd.error === "bad_passcode" ? "Your sign-in wasn't recognized. Log out and sign in again." : "The interview didn't start. Try again in a moment.";
          }, function () { startBtn.disabled = false; msg.textContent = "The interview didn't start. Check your connection and try again."; });
        }
        sync();
      },
      question: function (el) {
        var n = iv.count, i = iv.qi, q = iv.qs[i] || {};
        el.innerHTML = '<h2 id="iv-q-h">Question ' + (i + 1) + " of " + n + "</h2>" +
          '<div class="iv-ticks" aria-hidden="true">' + Array.from({ length: n }, function (_, j) { return "<i" + (j < i ? " data-done" : j === i ? " data-cur" : "") + "></i>"; }).join("") + "</div>" +
          '<div class="iv-panel"><div class="iv-q">' + (q.topic ? '<span class="chip">' + esc(q.topic) + "</span>" : "") + '<p class="iv-q-t">' + esc(q.prompt || "") + "</p>" +
          (STT && STT.tts && STT.tts.supported() ? '<button type="button" class="btn btn-quiet btn-sm" id="iv-say">Read it again</button>' : "") + '</div><div id="iv-ans-box"></div></div>';
        var again = $("#iv-say", el); if (again) again.onclick = function () { STT.tts.speak(q.prompt, true); };
        speak(q.prompt);
        answerBox($("#iv-ans-box", el), 120000, i + 1 < n ? "Submit answer" : "Submit and finish", function (text, dl) {
          hush();
          var r = { q: q, text: text, delivery: dl, fb: undefined };
          iv.recs.push(r);
          iv.queue = iv.queue.then(function () { return judge(r); });
          iv.qi++;
          if (iv.qi < n) { show("question"); say("Answer saved. Question " + (iv.qi + 1) + "."); } else show("scoring");
        });
      },
      scoring: function (el) {
        el.innerHTML = '<h2 id="iv-s-h">Scoring your interview</h2><p class="iv-lede" role="status" id="iv-s-msg">' + esc(C.scoring || "") + "</p>" +
          '<p class="pr-hint num" id="iv-s-prog"></p><p class="iv-row" id="iv-s-retry" hidden><button type="button" class="btn btn-primary">Try again</button></p>';
        var prog = $("#iv-s-prog", el), retry = $("#iv-s-retry", el);
        var tick = setInterval(function () { var d = iv.recs.filter(function (r) { return r.fb !== undefined; }).length; prog.textContent = d + " of " + iv.recs.length + " answers scored"; }, 300);
        timers.push(tick);
        function finish() {
          retry.hidden = true; $("#iv-s-msg", el).textContent = C.scoring || "";
          iv.queue.then(function () { return live().post("/interview/finish", { interviewId: iv.id }); }).then(function (r) {
            if (!r.ok || !r.data || !r.data.ok) throw new Error("finish");
            iv.done = r.data; show("results");
          }).catch(function () { $("#iv-s-msg", el).textContent = "Your answers are in, but the final score didn't come back."; retry.hidden = false; $("button", retry).focus(); });
        }
        $("button", retry).onclick = finish;
        finish();
      },
      results: function (el) {
        var d = iv.done || {}, ov = d.overall || {}, by = {};
        iv.recs.forEach(function (r) { by[r.q.id] = r; });
        var pq = (d.perQuestion || []).map(function (p) { var r = by[p.questionId] || {}; return { n: (p.idx | 0) + 1, prompt: p.prompt, topic: p.topic, score: p.score, strengths: p.strengths || [], improvements: p.improvements || [], delivery: p.delivery, answer: r.text || "", model: r.fb && r.fb.modelAnswer }; });
        function list(t, a) { return a && a.length ? "<h4>" + t + "</h4><ul>" + a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; }
        iv.report = pq;
        el.innerHTML = '<h2 id="iv-r-h">Interview complete</h2>' +
          '<div class="iv-panel"><p class="iv-score"><b class="num">' + (d.interviewScore | 0) + '</b><span class="pr-hint">/100</span>' + (d.personalBestToday ? '<span class="chip">Personal best today</span>' : "") + "</p>" +
          (ov.summary ? '<p class="iv-sum">' + esc(ov.summary) + "</p>" : "") +
          '<div class="iv-two">' + "<div>" + list("Top strengths", ov.topStrengths) + "</div><div>" + list("Focus areas", ov.focusAreas) + "</div></div>" +
          (ov.softSkills ? "<h4>Delivery and soft skills</h4><p>" + esc(ov.softSkills) + "</p>" : "") + "</div>" +
          '<div class="iv-panel"><h3>Per-question breakdown</h3>' + pq.map(function (p) {
            return '<details class="pr-disc"><summary><span>Question ' + p.n + (p.topic ? ", " + esc(p.topic) : "") + '</span><b class="num">' + (p.score | 0) + '</b></summary><div class="pr-disc-body">' +
              '<p class="pr-hint">' + esc(p.prompt || "") + "</p><h4>Your answer</h4><p>" + (p.answer ? esc(p.answer) : '<span class="pr-hint">(no answer captured)</span>') + "</p>" +
              list("Strengths", p.strengths) + list("Improve", p.improvements) + (p.delivery ? "<h4>Delivery</h4><p>" + esc(p.delivery) + "</p>" : "") +
              (p.model ? "<h4>A strong answer</h4><p>" + esc(p.model) + "</p>" : "") + "</div></details>";
          }).join("") + "</div>" +
          '<p class="pr-hint iv-gap">' + esc(C.notSaved || "") + " Download it before you leave this page.</p>" +
          '<p class="iv-row"><button type="button" class="btn btn-primary" id="iv-dl">Download my feedback</button><button type="button" class="btn btn-quiet" data-show="arena">Back to the arena</button></p>';
        $("#iv-dl", el).onclick = function () {
          var lines = ["AI interview feedback", "Score: " + (d.interviewScore | 0) + "/100", ""];
          if (ov.summary) lines.push(ov.summary, "");
          (ov.topStrengths || []).forEach(function (x) { lines.push("+ " + x); });
          (ov.focusAreas || []).forEach(function (x) { lines.push("- " + x); });
          if (ov.softSkills) lines.push("", "Delivery: " + ov.softSkills);
          pq.forEach(function (p) {
            lines.push("", "Question " + p.n + " (" + (p.score | 0) + "/100): " + (p.prompt || ""), "Your answer: " + (p.answer || "(none)"));
            p.strengths.forEach(function (x) { lines.push("+ " + x); });
            p.improvements.forEach(function (x) { lines.push("- " + x); });
            if (p.delivery) lines.push("Delivery: " + p.delivery);
          });
          var a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
          a.download = "ai-interview-feedback.txt";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        };
      },
      /* System design simulator: scenarios, the client, both critics and the final score come from the program,
         through live.js. The access code goes only in the body of /design/scenarios and /design/start; the rest
         carry the session id. The drawing canvas is Excalidraw, served from this site (assets/vendor/). */
      scen: function (el) {
        var L = live(), code = L ? L.code() : "";
        el.innerHTML = '<h2 id="iv-sc-h">' + esc(trackTitle()) + " scenarios</h2>" + '<p class="iv-lede">' + esc(C.sdScope || "") + "</p>" +
          '<p class="pr-hint" id="sd-msg" role="status">Loading scenarios…</p><ul class="iv-cards iv-cards-2 sd-cards" id="sd-list"></ul>' +
          '<p class="iv-row"><button type="button" class="btn btn-quiet" data-show="track">Back</button><button type="button" class="btn btn-quiet" data-show="playbook">Playbook</button></p>';
        var msg = $("#sd-msg", el), list = $("#sd-list", el);
        if (!L) { msg.textContent = "The simulator isn't available right now. Try again later."; return; }
        if (!code) { msg.textContent = "Sign in to run a scored design session."; return; }
        L.post("/design/scenarios", { passcode: code, track: sd.track }).then(function (r) {
          var x = r.data || {};
          if (!r.ok || !x.ok) { msg.textContent = x.error === "bad_passcode" ? "Your sign-in wasn't recognized. Log out and sign in again." : "Couldn't load the scenarios. Go back and pick the track again."; return; }
          var done = {}; (x.completed || []).forEach(function (id) { done[id] = true; });
          var scs = (x.scenarios || []).slice();
          scs.sort(function (a, b) { return (b.id === sd.pick) - (a.id === sd.pick); });
          msg.textContent = scs.length ? "" : "No scenarios for this track yet.";
          list.innerHTML = scs.map(function (s) {
            return '<li class="iv-panel sd-card"><h3>' + esc(s.title || "") + (s.id === sd.pick ? ' <span class="chip">This week’s brief</span>' : "") + (done[s.id] ? ' <span class="chip">Done before</span>' : "") + "</h3>" +
              '<p class="sd-brief-t">' + esc(s.clientBrief || "") + "</p>" + srcLine(s) +
              '<p class="iv-row"><button type="button" class="btn btn-primary" data-sc="' + esc(s.id || "") + '">' + (done[s.id] ? "Practice again" : "Start, about 20 min") + "</button></p></li>";
          }).join("");
        }, function () { msg.textContent = "Couldn't reach the program. Check your connection and go back to try again."; });
        el.onclick = function (e) {
          var b = e.target.closest("[data-sc]"); if (!b || b.disabled) return;
          b.disabled = true; msg.textContent = "Opening the session…";
          L.post("/design/start", { passcode: L.code(), scenarioId: b.getAttribute("data-sc") }).then(function (r) {
            var x = r.data || {};
            if (r.ok && x.ok && x.sessionId) {
              sd = { track: sd.track, pick: sd.pick, id: x.sessionId, sc: x.scenario || {}, start: Date.now(), deadline: +x.deadlineAt || Date.now() + 1200000, end: 0, clar: [], scene: null, png: null, explain: "", delivery: null, sub: null, fu: [], fi: 0, res: null };
              show("design"); return;
            }
            b.disabled = false;
            msg.textContent = x.error === "cap_reached" ? "You've used today's System design attempt. Come back tomorrow; your best this week counts."
              : x.error === "bad_passcode" ? "Your sign-in wasn't recognized. Log out and sign in again." : "Couldn't open the session. Try again in a moment.";
          }, function () { b.disabled = false; msg.textContent = "Couldn't reach the program. Try again."; });
        };
      },
      design: function (el) {
        var L = live(), ph = PR.phases.slice(0, 3), s = sd.sc || {};
        el.innerHTML = '<h2 id="iv-d-h">' + esc(s.title || "System Design Simulator") + '</h2><p class="iv-lede">' + esc(C.sdSub || "") + "</p>" +
          '<div class="iv-panel"><div class="iv-phases" aria-hidden="true">' + ph.map(function (p, i) { return '<span class="iv-phase" data-ph="' + i + '"><i></i>' + esc(p[0].replace(/^\d\.\s*/, "")) + ", " + esc(p[2]) + "</span>"; }).join("") + "</div>" +
          '<p class="pr-hint num" id="iv-elapsed" role="timer" aria-live="off"></p></div>' +
          '<div class="iv-design"><div class="sd-canvas" id="sd-canvas" aria-label="Diagram canvas"><p class="pr-hint">Loading the drawing canvas…</p></div>' +
          '<div class="iv-panel iv-panel-flush"><h3>Client brief</h3><p class="sd-brief-t">' + esc(s.clientBrief || "") + "</p>" + srcLine(s) +
          '<p class="pr-hint">' + esc(C.brief1 || "") + '</p><p class="pr-hint">' + esc(C.brief2 || "") + "</p>" +
          '<h3>Clarify with the client</h3><p class="pr-hint">' + esc(C.clarify || "") + '</p><ul class="iv-chatlog" id="iv-clog" aria-label="Your questions and the client’s answers"></ul><p class="pc-typing" id="sd-ctyping"></p>' +
          '<form class="pc-row" id="iv-clar"><label class="sr-only" for="iv-clar-in">Question for the client</label><textarea class="pr-input" id="iv-clar-in" rows="2" maxlength="1000" placeholder="' + esc(C.clarifyPh || "") + '"></textarea>' +
          (STT && STT.supported && STT.supported() ? '<button type="button" class="btn btn-quiet" id="sd-mic" aria-pressed="false">Speak</button>' : "") +
          '<button type="submit" class="btn btn-outline" id="sd-ask">Ask</button></form></div></div>' +
          '<p class="iv-row"><button type="button" class="btn btn-primary" id="sd-done">Done, explain and submit</button><button type="button" class="btn btn-quiet" id="sd-leave">Leave without scoring</button></p>';
        var log = $("#iv-clog", el), typing = $("#sd-ctyping", el), inp = $("#iv-clar-in", el), ask = $("#sd-ask", el), micBtn = $("#sd-mic", el), mode = "typed", asking = false;
        function drawLog() {
          log.innerHTML = sd.clar.map(function (t) { return t.role === "learner" ? "<li data-me>" + esc(t.text) + "</li>" : "<li>" + esc(t.text) + "</li>"; }).join("");
          log.scrollTop = log.scrollHeight;
        }
        function stopMic() { if (curRec) { try { curRec.stop(); } catch (e) { /* already stopped */ } curRec = null; } if (micBtn) { micBtn.setAttribute("aria-pressed", "false"); micBtn.textContent = "Speak"; } }
        el.onsubmit = function (e) {
          e.preventDefault();
          var q = inp.value.trim(); if (!q || asking) return;
          stopMic(); asking = true; ask.disabled = true;
          sd.clar.push({ role: "learner", text: q }); inp.value = ""; drawLog(); typing.textContent = "The client is typing…";
          L.post("/design/clarify", { sessionId: sd.id, question: q, mode: mode }).then(function (r) {
            var x = r.data || {}; asking = false; ask.disabled = false; mode = "typed"; typing.textContent = "";
            if (r.ok && x.ok) { sd.clar.push({ role: "client", text: String(x.answer || "") }); drawLog(); say("The client answered: " + String(x.answer || "").slice(0, 300)); }
            else { sd.clar.pop(); inp.value = q; drawLog(); typing.textContent = "The client didn't answer. Ask again."; }
          }, function () { asking = false; ask.disabled = false; sd.clar.pop(); inp.value = q; drawLog(); typing.textContent = "Couldn't reach the program. Ask again."; });
        };
        inp.onkeydown = function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); el.onsubmit(e); } };
        if (micBtn) micBtn.onclick = function () {
          if (curRec) { stopMic(); inp.focus(); return; }
          curRec = STT.createRecorder({
            onUpdate: function (t) { inp.value = t.slice(0, 1000); mode = "speech"; },
            onError: function (k) { stopMic(); if (k !== "no-speech" && k !== "aborted") typing.textContent = "Speech capture isn't working in this browser right now, so type your question."; },
            onEnd: function () { curRec = null; if (micBtn) { micBtn.setAttribute("aria-pressed", "false"); micBtn.textContent = "Speak"; } }
          });
          micBtn.setAttribute("aria-pressed", "true"); micBtn.textContent = "Stop";
          try { curRec.start(); } catch (e) { stopMic(); }
        };
        drawLog();
        var leave = $("#sd-leave", el), armed = 0;
        leave.onclick = function () {
          if (armed && Date.now() - armed < 5000) { show("track"); return; }
          armed = Date.now(); leave.textContent = "Press again to leave. This attempt won't be scored.";
          timers.push(setTimeout(function () { armed = 0; leave.textContent = "Leave without scoring"; }, 5000));
        };
        $("#sd-done", el).onclick = function () {
          var b = this; b.disabled = true; b.textContent = "Saving your diagram…";
          sd.end = sd.end || Date.now(); sd.scene = sceneJson();
          pngOf().then(function (p) { sd.png = p; show("explain"); });
        };
        var host = $("#sd-canvas", el);
        loadEx().then(function () { if (el.hidden || sd.ex) return; mountEx(host); }, function () {
          host.innerHTML = '<p class="pr-hint">The drawing canvas didn\'t load. You can still scope with the client and describe your design out loud in the next step.</p>';
        });
        timers.push(setInterval(function () {
          var j = sceneJson(); if (!j || j.length === sd.snapLen) return;
          sd.snapLen = j.length; L.post("/design/snapshot", { sessionId: sd.id, sceneJson: j }).then(null, function () {});
        }, 25000));
        function frame() {
          var ms = Date.now() - sd.start, m = ms / 60000, bounds = [[0, 5], [5, 15], [15, 20]], left = sd.deadline - Date.now();
          $("#iv-elapsed", el).textContent = left >= 0 ? "Design budget: " + clockText(ms) + " of 20:00" : "Over the 20-minute target by " + clockText(-left) + ". Each extra minute costs a point.";
          $$(".iv-phase", el).forEach(function (p, i) {
            var b = bounds[i], f = Math.max(0, Math.min(1, (m - b[0]) / (b[1] - b[0])));
            p.style.setProperty("--p", f.toFixed(3));
            p.toggleAttribute("data-cur", m >= b[0] && (m < b[1] || i === 2));
          });
        }
        frame(); timers.push(setInterval(frame, 1000));
      },
      explain: function (el) {
        el.innerHTML = '<h2 id="iv-x-h">Explain your design</h2><p class="iv-lede">' + esc(C.explain || "") + "</p>" + thumb() +
          '<div class="iv-panel"><p class="pr-hint">' + esc(C.explainHint || "") + '</p><div id="iv-x-box"></div></div>';
        answerBox($("#iv-x-box", el), 600000, "Submit design for review", function (t, d) { sd.explain = t.trim(); sd.delivery = d; show("reviewing"); });
      },
      reviewing: function (el) {
        el.innerHTML = '<h2 id="iv-v-h">Two experts are reviewing your design</h2><p class="iv-lede" role="status" id="sd-rv">' + esc(C.reviewing || "") + '</p><p class="iv-row" id="sd-rv-retry" hidden><button type="button" class="btn btn-primary">Try again</button></p>';
        var L = live(), retry = $("#sd-rv-retry", el);
        function go() {
          retry.hidden = true; $("#sd-rv", el).textContent = C.reviewing || "";
          L.post("/design/submit", { sessionId: sd.id, sceneJson: sd.scene, scenePng: sd.png, explanation: sd.explain, delivery: sd.delivery, designElapsedMs: (sd.end || Date.now()) - sd.start }).then(function (r) {
            var x = r.data || {};
            if (r.ok && x.ok) { sd.sub = x; sd.fu = (x.followups || []).map(function (f) { return { question: String((f && f.question) || f || ""), transcript: "", delivery: null }; }); sd.fi = 0; show("adapt"); return; }
            $("#sd-rv", el).textContent = "The review didn't come back. Your design is kept here; try again."; retry.hidden = false;
          }, function () { $("#sd-rv", el).textContent = "Couldn't reach the program. Your design is kept here; try again."; retry.hidden = false; });
        }
        $("button", retry).onclick = go; go();
      },
      adapt: function (el) {
        var n = sd.fu.length, f = sd.fu[sd.fi] || null;
        el.innerHTML = '<h2 id="iv-a-h">Design submitted, one more round</h2><p class="iv-lede">' + esc(C.adaptLede || "") + "</p>" + thumb() +
          '<div class="iv-panel"><h3>Re-think your design (adaptability round)</h3><p class="pr-hint">' + esc(C.adaptHow || "") + "</p>" +
          (f ? '<p class="iv-q"><span class="chip">Follow-up ' + (sd.fi + 1) + " of " + n + '</span></p><p class="iv-q-t">' + esc(f.question) + '</p><div id="iv-a-box"></div>' : '<p class="pr-hint">No follow-ups this time.</p><div id="iv-a-box"></div>') +
          '</div><p class="pr-hint" id="sd-fmsg" role="status"></p><p class="iv-row" id="sd-fretry" hidden><button type="button" class="btn btn-primary">Try again</button></p>';
        var L = live(), msg = $("#sd-fmsg", el), retry = $("#sd-fretry", el);
        function finish() {
          retry.hidden = true; msg.textContent = "Scoring and revealing your feedback…";
          L.post("/design/followup", { sessionId: sd.id, answers: sd.fu }).then(function (r) {
            var x = r.data || {};
            if (r.ok && x.ok) { sd.res = x; show("dresults"); return; }
            msg.textContent = "Your feedback didn't come back. Your answers are kept here; try again."; retry.hidden = false;
          }, function () { msg.textContent = "Couldn't reach the program. Your answers are kept here; try again."; retry.hidden = false; });
        }
        $("button", retry).onclick = finish;
        if (!f) { $("#iv-a-box", el).innerHTML = '<p class="iv-row"><button type="button" class="btn btn-primary">See my feedback</button></p>'; $("#iv-a-box button", el).onclick = finish; return; }
        answerBox($("#iv-a-box", el), 120000, sd.fi < n - 1 ? "Next follow-up" : "Submit and reveal my feedback", function (t, d) {
          f.transcript = t.trim(); f.delivery = d;
          if (sd.fi < n - 1) { sd.fi++; show("adapt"); } else { $("#iv-a-box", el).innerHTML = ""; finish(); }
        });
      },
      dresults: function (el) {
        var x = sd.res || {}, dm = x.dims || {};
        function li(a) { return (a || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join(""); }
        function list(h, a) { var s = li(a); return s ? "<h4>" + h + "</h4><ul>" + s + "</ul>" : ""; }
        var tp = typeof x.timePenalty === "number" ? x.timePenalty : 0, asks = sd.clar.filter(function (t) { return t.role === "learner"; });
        el.innerHTML = '<h2 id="iv-dr-h">Design complete</h2>' +
          '<div class="iv-panel"><p class="iv-score"><b class="num">' + (typeof x.finalScore === "number" ? x.finalScore : "—") + '</b><span class="pr-hint">/100</span>' + (x.personalBestToday ? '<span class="chip">Personal best today</span>' : "") + (x.mastered ? '<span class="chip">Clears the mastery bar</span>' : "") + "</p>" +
          (x.summary ? '<p class="iv-sum">' + esc(x.summary) + "</p>" : "") +
          '<div class="iv-dims">' + [["Completeness", dm.completeness], ["Design quality", dm.design_quality], ["Scoping", dm.scoping], ["Deliverability (the why)", dm.deliverability], ["Adaptability", dm.adaptability]].map(function (d) { return '<p class="iv-dim"><span>' + d[0] + '</span><b class="num">' + (typeof d[1] === "number" ? d[1] : "—") + "</b></p>"; }).join("") + "</div>" +
          (typeof x.elapsedMin === "number" ? '<p class="pr-hint">Design time: ' + x.elapsedMin + " min, target " + (x.timeTarget || 20) + ". " + (tp > 0 ? tp + " point" + (tp > 1 ? "s" : "") + " off for running over." : "On target, no time penalty.") + "</p>" : "") +
          (x.adaptabilityNote ? '<p class="pr-hint">Adaptability: ' + esc(x.adaptabilityNote) + "</p>" : "") + "</div>" +
          '<div class="iv-panel">' + list("What you did well", x.topStrengths) + list("Focus areas", x.focusAreas) + list("Questions you should have asked", x.questionsYouShouldHaveAsked) + list("Next time", x.actionableItems) + "</div>" +
          '<div class="iv-panel"><h3>Your clarifying questions (' + asks.length + ")</h3>" + (asks.length ? '<ol class="iv-how">' + asks.map(function (t) { return "<li>" + esc(t.text) + "</li>"; }).join("") + "</ol>" : '<p class="pr-hint">None asked.</p>') + "</div>" +
          '<p class="iv-row"><button type="button" class="btn btn-primary" data-show="track">Another scenario</button><button type="button" class="btn btn-quiet" data-show="arena">Back to the arena</button></p>';
      },
      /* Collaborator Chat: the teammate and the grade come from the program, through live.js. The access code goes
         only in the body of /collab/start; message and finish carry the chat's id. */
      collab: function (el) {
        var wk = W[cb.week - 1] || { days: [] }, L = live(), code = L ? L.code() : "";
        el.innerHTML = '<h2 id="iv-c-h">Collaborator Chat</h2><p class="pr-hint" id="cb-sess" role="status"></p>' +
          '<div class="iv-panel"><div class="iv-cols">' +
          '<div class="pr-field"><label for="cb-week">Week</label><select class="pr-input" id="cb-week">' + W.map(function (w) { return '<option value="' + w.w + '"' + (w.w === cb.week ? " selected" : "") + ">Week " + w.w + "</option>"; }).join("") + "</select></div>" +
          '<fieldset class="pr-field iv-fs"><legend class="pr-hint">Days (optional — leave empty for the whole week)</legend><div class="iv-days">' +
          wk.days.map(function (d, i) { return '<button type="button" class="chip" data-cday="' + i + '" aria-pressed="' + (cb.days.indexOf(i) >= 0) + '" title="' + esc(d.t) + '">' + (F.WEEKDAYS || ["Mon", "Tue", "Wed", "Thu", "Fri"])[i] + '<span class="vh">: ' + esc(d.t) + "</span></button>"; }).join("") +
          '</div><p class="pr-hint" id="cb-scope"></p></fieldset></div></div>' +
          '<div class="iv-panel"><h3>How it works</h3><ol class="iv-how">' + PR.collabHow.map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ol></div>" +
          '<p class="iv-row"><button type="button" class="btn btn-quiet" data-show="arena">Back</button><button type="button" class="btn btn-primary" id="cb-start">Start the chat</button></p><p class="pr-hint" id="cb-msg" role="status"></p>';
        var sess = $("#cb-sess", el), startBtn = $("#cb-start", el), msg = $("#cb-msg", el);
        if (!L) { sess.textContent = "The chat isn't available right now. Try again later."; startBtn.disabled = true; }
        else if (!code) { sess.textContent = "Sign in to start a scored chat."; startBtn.disabled = true; }
        function scope() {
          $("#cb-scope", el).textContent = cb.days.length
            ? cb.days.length + " day" + (cb.days.length > 1 ? "s" : "") + " selected. Your teammate's mix-up comes from this material."
            : "Whole week. Your teammate's mix-up can come from anywhere this week.";
        }
        scope();
        el.onchange = function (e) { if (e.target.id === "cb-week") { cb.week = +e.target.value; cb.days = []; RENDER.collab(el); $("#cb-week", el).focus(); } };
        el.oninput = null;
        el.onclick = function (e) {
          var d = e.target.closest("[data-cday]");
          if (d) { var i = +d.getAttribute("data-cday"), k = cb.days.indexOf(i); if (k >= 0) cb.days.splice(k, 1); else cb.days.push(i); d.setAttribute("aria-pressed", String(k < 0)); scope(); }
          if (e.target.id === "cb-start" && !startBtn.disabled) begin();
        };
        function begin() {
          var sel = cb.days.length ? cb.days.slice().sort() : wk.days.map(function (_, i) { return i; });
          startBtn.disabled = true; msg.textContent = "Your teammate is typing…";
          L.post("/collab/start", { passcode: L.code(), days: sel.map(function (i) { return slug(cb.week, i); }) }).then(function (r) {
            var x = r.data || {};
            if (r.ok && x.ok && x.sessionId) {
              cb.id = x.sessionId; cb.who = x.colleague || "Your teammate"; cb.left = typeof x.messagesLeft === "number" ? x.messagesLeft : (x.maxTurns || 20) - (x.turnsUsed || 1);
              cb.canFinish = false; cb.closed = false; cb.busy = false; cb.res = null;
              cb.log = [{ by: "them", t: String(x.opening || "") }];
              show("cchat"); return;
            }
            startBtn.disabled = false;
            msg.textContent = x.error === "cap_reached" ? "You've used today's Collaborator Chats. Come back tomorrow."
              : x.error === "bad_passcode" ? "Your sign-in wasn't recognized. Log out and sign in again."
              : "Couldn't start the chat. Try again in a moment.";
            if (x.error === "cap_reached" || x.error === "bad_passcode") startBtn.disabled = true;
          }, function () { startBtn.disabled = false; msg.textContent = "Couldn't reach the program. Check your connection and try again."; });
        }
      },
      cchat: function (el) {
        var L = live(), mic = !!(STT && STT.supported && STT.supported());
        el.innerHTML = '<h2 id="iv-cc-h">Chat with ' + esc(cb.who) + "</h2>" +
          '<div class="iv-panel"><div class="pc-panel-head"><p class="pr-hint">Help them see where they went wrong. Ask questions, explain, share a resource or a small code fix. Code in ``` fences shows as code.</p>' +
          '<p class="cb-left" id="cb-left" role="status"></p></div>' +
          '<ol class="pc-log" id="cb-log" aria-label="Chat with ' + esc(cb.who) + '"></ol>' +
          '<p class="pc-typing" id="cb-typing"></p>' +
          '<form class="pc-compose" id="cb-form"><label class="vh" for="cb-in">Your reply</label><div class="pc-row cb-row">' +
          '<textarea class="pr-input" id="cb-in" rows="3" maxlength="4000" placeholder="Type your reply. Ctrl+Enter or Cmd+Enter sends."></textarea>' +
          (mic ? '<button type="button" class="btn btn-quiet" id="cb-mic" aria-pressed="false">Speak</button>' : "") +
          '<button type="submit" class="btn btn-primary" id="cb-send">Send</button></div></form>' +
          '<p class="iv-row"><button type="button" class="btn btn-primary" id="cb-finish" disabled>Finish and get feedback</button><button type="button" class="btn btn-quiet" data-show="arena">Leave the chat</button></p>' +
          '<p class="pr-hint" id="cb-fmsg" role="status">Finish unlocks after a couple of replies.</p></div>';
        var log = $("#cb-log", el), input = $("#cb-in", el), send = $("#cb-send", el), fin = $("#cb-finish", el), typing = $("#cb-typing", el), fmsg = $("#cb-fmsg", el), micBtn = $("#cb-mic", el);
        function draw() {
          log.innerHTML = cb.log.map(function (m) {
            if (m.by === "sys") return '<li class="pc-found">' + esc(m.t) + "</li>";
            var me = m.by === "me";
            return '<li class="pc-msg cb-msg" data-from="' + (me ? "learner" : "lead") + '"><span class="pc-msg-meta">' + (me ? "You" : esc(cb.who)) + '</span><div class="cb-body">' + rich(m.t) + "</div></li>";
          }).join("");
          log.scrollTop = log.scrollHeight;
          var n = Math.max(0, cb.left | 0);
          $("#cb-left", el).textContent = n + " message" + (n === 1 ? "" : "s") + " left";
          $("#cb-left", el).toggleAttribute("data-low", n <= 3);
          input.disabled = send.disabled = cb.closed || cb.busy;
          if (micBtn) micBtn.disabled = cb.closed || cb.busy;
          fin.disabled = !cb.canFinish || cb.busy;
          if (cb.canFinish && !cb.busy) fmsg.textContent = cb.closed ? "That's the message limit. Finish to get your feedback." : "Finish whenever it feels resolved.";
        }
        function stopMic() { if (curRec) { try { curRec.stop(); } catch (e) { /* already stopped */ } curRec = null; } if (micBtn) { micBtn.setAttribute("aria-pressed", "false"); micBtn.textContent = "Speak"; } }
        function go() {
          var t = input.value.trim();
          if (!t || cb.busy || cb.closed) { if (!t) input.focus(); return; }
          stopMic();
          cb.busy = true; cb.log.push({ by: "me", t: t }); input.value = ""; typing.textContent = cb.who + " is typing…"; draw();
          L.post("/collab/message", { sessionId: cb.id, text: t }).then(function (r) {
            var x = r.data || {}; cb.busy = false; typing.textContent = "";
            if (r.ok && x.ok) {
              cb.log.push({ by: "them", t: String(x.reply || "") });
              say(cb.who + " replied: " + String(x.reply || "").slice(0, 300));
              if (typeof x.messagesLeft === "number") cb.left = x.messagesLeft;
              if (x.canFinish) cb.canFinish = true;
              if (x.capped) { cb.closed = true; cb.canFinish = true; cb.log.push({ by: "sys", t: "That's the message limit. Wrap up and finish for feedback." }); }
            } else if (x.error === "cap_reached") {
              cb.closed = true; cb.canFinish = true; cb.left = 0; cb.log.pop(); input.value = t;
              cb.log.push({ by: "sys", t: "That's the message limit. Finish for feedback." });
            } else { cb.log.pop(); input.value = t; typing.textContent = cb.who + " didn't answer. Send it again."; }
            draw(); (cb.closed ? fin : input).focus();
          }, function () { cb.busy = false; cb.log.pop(); input.value = t; typing.textContent = "Couldn't reach the program. Send it again."; draw(); });
        }
        $("#cb-form", el).onsubmit = function (e) { e.preventDefault(); go(); };
        log.onclick = function (e) {
          var b = e.target.closest("[data-copy]"); if (!b) return;
          var c = b.closest(".cb-code"), txt = c ? $("code", c).textContent : "";
          try { navigator.clipboard.writeText(txt).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1400); }, function () {}); } catch (err) { /* clipboard blocked */ }
        };
        input.onkeydown = function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } };
        if (micBtn) micBtn.onclick = function () {
          if (curRec) { stopMic(); input.focus(); return; }
          var base = input.value ? input.value.replace(/\s+$/, "") + " " : "";
          curRec = STT.createRecorder({
            onUpdate: function (t) { input.value = (base + t).slice(0, 4000); },
            onError: function (k) { stopMic(); if (k !== "no-speech" && k !== "aborted") typing.textContent = "Speech capture isn't working in this browser right now, so type your reply."; },
            onEnd: function () { curRec = null; if (micBtn) { micBtn.setAttribute("aria-pressed", "false"); micBtn.textContent = "Speak"; } }
          });
          micBtn.setAttribute("aria-pressed", "true"); micBtn.textContent = "Stop";
          try { curRec.start(); } catch (e) { stopMic(); }
        };
        fin.onclick = function () {
          if (!cb.canFinish || cb.busy) return;
          stopMic(); cb.busy = true; fmsg.textContent = "Scoring the chat. This takes a few seconds."; draw();
          L.post("/collab/finish", { sessionId: cb.id }).then(function (r) {
            var x = r.data || {}; cb.busy = false;
            if (r.ok && x.ok) { cb.res = x; show("cresults"); return; }
            fmsg.textContent = x.error === "too_short" ? "Chat a bit more before finishing, at least a couple of replies." : "Couldn't score the chat. Try Finish again.";
            if (x.error === "too_short" && !cb.closed) cb.canFinish = false;
            draw();
          }, function () { cb.busy = false; fmsg.textContent = "Couldn't reach the program. Try Finish again."; draw(); });
        };
        draw();
      },
      cresults: function (el) {
        var x = cb.res || {}, dm = x.dims || {};
        function li(a) { return (a || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join(""); }
        el.innerHTML = '<h2 id="iv-cr-h">Collaborator Chat feedback</h2>' +
          '<div class="iv-panel"><p class="iv-score"><b class="num">' + (typeof x.score === "number" ? x.score : "—") + '</b><span class="pr-hint">/100</span>' + (x.practice ? '<span class="chip">Practice account, not recorded</span>' : "") + "</p>" +
          '<p class="iv-sum">' + (x.colleagueResolved ? esc(cb.who) + " came away understanding it." : esc(cb.who) + " is still working through it. How you collaborated is what counts.") + "</p>" +
          '<div class="iv-dims">' + [["Collaboration", dm.collaboration], ["Curiosity", dm.curiosity], ["Resourcefulness", dm.resourcefulness], ["Sincerity", dm.sincerity]].map(function (d) { return '<p class="iv-dim"><span>' + d[0] + '</span><b class="num">' + (typeof d[1] === "number" ? d[1] : "—") + "</b></p>"; }).join("") + "</div></div>" +
          '<div class="iv-panel iv-two"><div><h3>What you did well</h3><ul>' + (li(x.strengths) || "<li>None noted.</li>") + "</ul></div><div><h3>To grow</h3><ul>" + (li(x.improvements) || "<li>None noted.</li>") + "</ul></div></div>" +
          '<p class="iv-row"><button type="button" class="btn btn-primary" data-show="collab">New chat</button><button type="button" class="btn btn-quiet" data-show="arena">Back to the arena</button></p>';
      },
      playbook: function (el) {
        el.innerHTML = '<h2 id="iv-p-h">System design playbook</h2><p class="iv-lede">' + esc(C.playbook || "") + "</p>" +
          '<div class="iv-panel"><h3>How to spend your time</h3><div class="sv-wrap"><table class="iv-table"><thead><tr><th scope="col">Phase</th><th scope="col">Where</th><th scope="col">Target time</th></tr></thead><tbody>' +
          PR.phases.map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + '</td><td class="num">' + esc(r[2]) + "</td></tr>"; }).join("") + "</tbody></table></div></div>" +
          '<div class="iv-panel"><h3>The five moves</h3><ol class="iv-moves">' + PR.moves.map(function (m) { return '<li><span class="n num" aria-hidden="true">' + m.n + "</span><b>" + esc(m.t) + "</b><p>" + esc(m.b) + "</p></li>"; }).join("") + "</ol></div>" +
          '<div class="iv-panel iv-two"><div><h3>Earns points</h3><ul>' + PR.earns.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div><div><h3>Loses points</h3><ul>" + PR.loses.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div></div>" +
          '<p class="iv-row"><button type="button" class="btn btn-quiet" data-show="arena">Back</button></p>';
      }
    };
    /* ai-interview.html?sd=<scenario id> (from the System design brief) opens that scenario's track with it first */
    var want = null; try { want = new URLSearchParams(location.search).get("sd"); } catch (e) { want = null; }
    if (want && /^[a-z0-9-]{1,80}$/.test(want)) { sd = { track: /^ag-/.test(want) ? "agentic" : "fullstack", pick: want, clar: [] }; show("scen"); }
  }

  /* =================================================================== coding */
  /* Coding prep: the tiers, modules and problem rows are written into the page (every outside link is a new-tab
     anchor there); this part only shows one tier and module at a time, keeps checkmarks in this browser, and opens
     the thinking-partner preview, which takes the problem's link from its row. */
  function coding() {
    var root = $("#cd"), tiersEl = $("#cd-tiers");
    if (!root || !tiersEl) return;
    var say = announcer("cd-live"), tabs = $$("[role=tab]", tiersEl), panels = $$(".cd-panel", root);
    var done = ls("coding", {}), pos = ls("coding-pos", { tier: 0, mod: {} });
    function mods(ti) { return $$(".cd-mod", panels[ti]); }
    function isDone(row) { return !!done[row.getAttribute("data-slug")]; }
    function count(list) { return list.filter(function (r) { return !isDone(r); }).length; }
    function modState(m) {
      var ess = $$(".cd-ess .cd-prob", m), left = count(ess);
      if (ess.length && left) return left + " essential" + (left > 1 ? "s" : "") + " left";
      var reps = count($$(".cd-add .cd-prob", m));
      return reps ? (ess.length ? "Essentials done, " : "Reps module, ") + reps + " rep" + (reps > 1 ? "s" : "") + " open" : "Module complete";
    }
    function curMod(ti) { return Math.max(0, Math.min((pos.mod[ti] | 0), mods(ti).length - 1)); }
    function sync() {
      $$(".cd-prob", root).forEach(function (row) { var d = isDone(row); row.toggleAttribute("data-done", d); $("input", row).checked = d; });
      tabs.forEach(function (b, ti) {
        var ess = $$(".cd-ess .cd-prob", panels[ti]), n = ess.length - count(ess);
        $(".cd-n", b).textContent = n + " of " + ess.length + " essentials";
        $(".cd-prog i", b).style.setProperty("--p", (ess.length ? n / ess.length : 0).toFixed(3));
      });
      panels.forEach(function (p, ti) {
        var pills = $$(".cd-mod-pill", p);
        mods(ti).forEach(function (m, mi) { var st = modState(m); $(".cd-st", m).textContent = st; $(".vh", pills[mi]).textContent = ", " + st; });
      });
    }
    function show(dir) {
      var ti = pos.tier, mi = curMod(ti);
      tabs.forEach(function (b, i) { b.setAttribute("aria-selected", String(i === ti)); b.tabIndex = i === ti ? 0 : -1; });
      panels.forEach(function (p, i) { p.hidden = i !== ti; });
      mods(ti).forEach(function (m, i) { m.hidden = i !== mi; });
      $$(".cd-mod-pill", panels[ti]).forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === mi)); });
      if (dir) enter(mods(ti)[mi], dir);
    }
    function goMod(i, dir) {
      pos.mod[pos.tier] = i; save("coding-pos", pos); show(dir);
      scrollToTop($(".cd-mods", panels[pos.tier])); $(".cd-mod-h", mods(pos.tier)[curMod(pos.tier)]).focus({ preventScroll: true });
    }
    function goTier(i, focusTab) { pos.tier = i; save("coding-pos", pos); show("fade"); if (focusTab) tabs[i].focus(); }
    tiersEl.addEventListener("click", function (e) { var b = e.target.closest("[data-tier]"); if (b) goTier(+b.getAttribute("data-tier")); });
    tabKeys(tiersEl, "[role=tab]", function (b) { goTier(+b.getAttribute("data-tier"), true); });
    function setDone(s, v) {
      if (v) done[s] = 1; else delete done[s];
      save("coding", done); sync();
      say(modState(mods(pos.tier)[curMod(pos.tier)]) + ".");
    }
    root.addEventListener("change", function (e) { var row = e.target.closest(".cd-prob"); if (row && e.target.type === "checkbox") setDone(row.getAttribute("data-slug"), e.target.checked); });
    root.addEventListener("click", function (e) {
      var b;
      if ((b = e.target.closest("[data-lc]"))) { setDone(b.closest(".cd-prob").getAttribute("data-slug"), true); return; }
      if ((b = e.target.closest(".cd-mod-pill"))) { var i = +b.getAttribute("data-mod"), c = curMod(pos.tier); if (i !== c) goMod(i, i > c ? "fwd" : "back"); return; }
      if ((b = e.target.closest("[data-step]"))) { var st = +b.getAttribute("data-step"); goMod(curMod(pos.tier) + st, st > 0 ? "fwd" : "back"); return; }
      if (e.target.closest("[data-next-tier]")) { goTier(pos.tier + 1); scrollToTop(tiersEl); tabs[pos.tier].focus({ preventScroll: true }); return; }
      if ((b = e.target.closest("[data-cc]"))) openPartner(b.closest(".cd-prob"), b);
    });

    /* the thinking partner, shown the way the lesson's Ask tab is: context chips, a form, an honest note */
    /* The thinking partner talks to the program's /coach/* routes through next/live.js, as the current
       Coding prep page does: the problem brief and starter come from the service by slug, and each turn
       sends the learner's words and their scratchpad. The access code goes only in the request body;
       sessions are kept by the service's own random id. The partner never writes code. */
    var sheet, pads = ls("coding-pad", {}), chats = ls("coding-chat", {}), sids = ls("coding-sid", {}), briefs = ls("coding-brief", {});
    var opener = null, curSlug = null, lang = "python", busy = false, capped = false, SID_AGE = 6 * 60 * 60 * 1000;
    var L = window.FDE_LIVE;
    function who() { return L && L.ready() ? L.code() : ""; }
    function buildSheet() {
      sheet = document.createElement("dialog");
      sheet.className = "cd-sheet"; sheet.setAttribute("aria-labelledby", "cd-sh-h");
      sheet.innerHTML = '<div class="cd-sheet-in"><div class="cd-sheet-head"><h2 id="cd-sh-h"></h2><span class="cd-diff" id="cd-sh-d"></span><a class="btn btn-outline" id="cd-sh-lc" target="_blank" rel="noopener">Open on LeetCode</a><button type="button" class="btn btn-quiet" data-close>Close</button></div>' +
        '<div class="cd-sheet-body"><section aria-labelledby="cd-task-h"><h3 class="pr-h3" id="cd-task-h">The task</h3><p class="cd-ask" id="cd-ask"></p><div id="cd-ex"></div><ul class="cd-cons" id="cd-cons"></ul>' +
        '<h3 class="pr-h3" id="cd-ump-h">UMPIRE</h3><ol class="cd-ump" id="cd-ump">' + PR.umpire.map(function (u) { return "<li>" + esc(u) + "</li>"; }).join("") + '</ol><p class="cd-rule">' + esc(PR.coachRule || "") + "</p></section>" +
        '<section class="cd-pad" aria-labelledby="cd-pad-h"><div class="in-prompt-head"><h3 class="pr-h3" id="cd-pad-h">Scratchpad</h3><div class="cd-langs" role="group" aria-label="Language"><button type="button" class="chip" data-lang="python">Python</button><button type="button" class="chip" data-lang="java">Java</button></div></div>' +
        '<label class="sr-only" for="cd-code">Scratchpad code</label><textarea id="cd-code" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea><p class="pr-hint">' + esc(PR.scratch || "") + "</p></section>" +
        '<section class="cd-chat" aria-labelledby="cd-chat-h"><div class="in-prompt-head"><h3 class="pr-h3" id="cd-chat-h">Thinking partner</h3><span class="cd-turns num" id="cd-turns"></span></div><div class="ctx-chips" id="cd-ctx" aria-label="What the partner is using"></div><ul class="cd-log" id="cd-log" aria-live="polite"></ul>' +
        '<form id="cd-form"><label class="sr-only" for="cd-in">Your thinking</label><textarea class="pr-input" id="cd-in" rows="3" placeholder="' + esc(PR.coachPh || "") + '"></textarea><p class="iv-row iv-row-tight"><button type="submit" class="btn btn-primary" id="cd-send">Send</button></p></form>' +
        '<p class="pr-hint" id="cd-foot"></p></section></div></div>';
      document.body.appendChild(sheet);
      sheet.addEventListener("click", function (e) {
        if (e.target === sheet || e.target.closest("[data-close]")) closePartner();
        var l = e.target.closest("[data-lang]"); if (l) { lang = l.getAttribute("data-lang"); syncPad(); }
      });
      sheet.addEventListener("cancel", function (e) { e.preventDefault(); closePartner(); });
      $("#cd-code", sheet).addEventListener("input", function (e) { pads[curSlug] = pads[curSlug] || {}; pads[curSlug][lang] = e.target.value; save("coding-pad", pads); });
      $("#cd-in", sheet).addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#cd-form", sheet).requestSubmit(); } });
      $("#cd-form", sheet).addEventListener("submit", function (e) {
        e.preventDefault();
        if (busy || capped) return;
        var inp = $("#cd-in", sheet), text = inp.value.trim(), slug = curSlug; if (!text) return;
        if (sidFor(slug)) { inp.value = ""; return talk(slug, text); }
        setBusy(true);
        start(slug).then(function (ok) { setBusy(false); if (ok && slug === curSlug) { inp.value = ""; talk(slug, text); } });
      });
    }
    function sidFor(slug) { var x = sids[slug]; return x && Date.now() - x.at < SID_AGE ? x.id : null; }
    function setSid(slug, id) { if (id) sids[slug] = { id: id, at: Date.now() }; else delete sids[slug]; save("coding-sid", sids); }
    function add(slug, by, text) {
      var c = chats[slug] = chats[slug] || [];
      c.push({ by: by, t: String(text || "") });
      // notices stay on screen only; the kept transcript is the last 40 turns of the conversation
      save("coding-chat", Object.keys(chats).reduce(function (o, k) {
        o[k] = chats[k].filter(function (x) { return x.by !== "sys"; }).slice(-40); return o;
      }, {}));
      if (slug === curSlug) drawLog();
    }
    function fmt(t) { return esc(t).replace(/`([^`\n]{1,60})`/g, "<code>$1</code>").replace(/\n/g, "<br>"); }
    function syncPad() {
      $$("[data-lang]", sheet).forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang)); });
      $("#cd-code", sheet).value = ((pads[curSlug] || {})[lang]) || "";
    }
    function drawLog() {
      var c = chats[curSlug] || [];
      $("#cd-log", sheet).innerHTML = c.map(function (x) {
        if (x.by === "me") return "<li data-me>" + esc(x.t) + "</li>";
        if (x.by === "sys") return "<li data-sys>" + esc(x.t) + "</li>";
        return "<li>" + fmt(x.t) + "</li>";
      }).join("") + (busy ? '<li data-wait><span aria-hidden="true">…</span><span class="vh">The partner is thinking</span></li>' : "");
      var log = $("#cd-log", sheet); log.scrollTop = log.scrollHeight;
    }
    function drawBrief(slug, note) {
      var b = briefs[slug], ask = $("#cd-ask", sheet);
      $("#cd-ex", sheet).innerHTML = ""; $("#cd-cons", sheet).innerHTML = "";
      if (!b) { ask.textContent = note || "Open it on LeetCode with the link above to read the problem."; return; }
      if (b.known === false) { ask.textContent = "This one isn't in the problem bank yet. Open it on LeetCode and tell the partner what it asks in your own words, which is the Understand step anyway."; return; }
      ask.textContent = b.ask || "";
      $("#cd-ex", sheet).innerHTML = (b.examples || []).map(function (x) { return '<pre class="cd-ex">' + esc(x) + "</pre>"; }).join("");
      $("#cd-cons", sheet).innerHTML = (b.constraints || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
    }
    function gotBrief(slug, b) {
      if (!b) return;
      briefs[slug] = b; save("coding-brief", briefs);
      // the official starter fills an empty pad, never one with work in it
      if (b.starter) ["python", "java"].forEach(function (l) {
        pads[slug] = pads[slug] || {};
        if (!(pads[slug][l] || "").trim() && b.starter[l]) pads[slug][l] = String(b.starter[l]);
      });
      save("coding-pad", pads);
      if (slug === curSlug) { drawBrief(slug); syncPad(); }
    }
    function setBusy(on) { busy = on; $("#cd-send", sheet).disabled = on || capped; $("#cd-in", sheet).disabled = capped; drawLog(); }
    function lock(msg) { capped = true; setBusy(busy); $("#cd-foot", sheet).textContent = msg; }
    function budget(slug, d) {
      if (slug !== curSlug) return;
      var t = $("#cd-turns", sheet), left = d.budgetLeft, total = d.budgetTotal;
      t.textContent = left == null ? "" : left + " message" + (left === 1 ? "" : "s") + " left today";
      t.title = left == null ? "" : "Shared across every assistant on the site" + (total ? ", " + total + " a day" : "") + ". Reloading doesn't reset it.";
      var n = window.FDE_usageNotice && left != null ? window.FDE_usageNotice(left, total) : null;
      if (n && n.text) add(slug, "sys", n.text);
    }
    function start(slug) {
      return L.post("/coach/start", { passcode: who(), slug: slug }).then(function (r) {
        var d = r.data || {};
        if (!d.ok) {
          add(slug, "sys", d.error === "bad_passcode" ? "That access code isn't recognized. Log out from the top bar and sign in again." : "Couldn't reach the partner right now. Your scratchpad still works, so try again in a minute.");
          return false;
        }
        setSid(slug, d.sessionId); gotBrief(slug, d.problem);
        add(slug, "partner", d.opening); budget(slug, d);
        return true;
      }, function () { add(slug, "sys", "Couldn't reach the partner. Your scratchpad still works, so try again in a minute."); return false; });
    }
    function talk(slug, text) {
      add(slug, "me", text); setBusy(true);
      L.post("/coach/message", { sessionId: sidFor(slug), text: text, code: (((pads[slug] || {})[lang]) || "").slice(0, 4000), lang: lang }).then(function (r) {
        var d = r.data || {}; setBusy(false);
        if (d.ok) { add(slug, "partner", d.reply); budget(slug, d); if (d.capped) lock("That's the end of this conversation for this problem."); return; }
        if (d.error === "cap_reached") { add(slug, "sys", "That's the end of this conversation's runway. Take a real swing at it on LeetCode; that's where the reps count."); lock("That's the end of this conversation for this problem."); }
        else if (d.error === "day_cap_reached") { add(slug, "sys", "You've used today's partner budget. Come back tomorrow; the module's reading and video are on the page meanwhile."); lock("Today's partner budget is used up."); }
        else if (d.error === "session_not_found") { setSid(slug, null); add(slug, "sys", "That conversation timed out. Say it again and I'll pick it back up."); }
        else add(slug, "sys", "Something went wrong on the partner's side. Try that again.");
      }, function () { setBusy(false); add(slug, "sys", "Network hiccup. Try that again."); });
    }
    function openPartner(row, from) {
      if (!row) return;
      if (!sheet) buildSheet();
      var name = row.getAttribute("data-n"), pat = row.getAttribute("data-p"), d = row.getAttribute("data-d");
      curSlug = row.getAttribute("data-slug"); opener = from;
      $("#cd-sh-h", sheet).textContent = name;
      var dd = $("#cd-sh-d", sheet); dd.textContent = PR.DIFF[d] || ""; dd.setAttribute("data-d", d);
      $("#cd-sh-lc", sheet).href = $("[data-lc]", row).href;
      $("#cd-ctx", sheet).innerHTML = '<span class="ctx-chip">Using: ' + esc(name) + '</span><span class="ctx-chip">' + esc(pat) + '</span><span class="ctx-chip">Your scratchpad rides along</span>';
      capped = false; $("#cd-turns", sheet).textContent = "";
      $("#cd-foot", sheet).textContent = "Enter sends, Shift+Enter starts a new line. The partner asks one question at a time and never writes code.";
      var slug = curSlug, code = who();
      if (!code) {
        drawBrief(slug, L && L.ready() ? "Sign in to load this problem and talk it through." : "The partner isn't available right now. Open the problem on LeetCode meanwhile.");
        lock(L && L.ready() ? "Sign in to use the thinking partner." : "The partner isn't available right now.");
      } else if (sidFor(slug) && (chats[slug] || []).length) {
        // a live conversation: replay it, and fetch only the brief, which costs nothing
        drawBrief(slug, "Loading the problem…");
        if (!briefs[slug]) L.post("/coach/brief", { passcode: code, slug: slug }).then(function (r) {
          if (r.data && r.data.ok) gotBrief(slug, r.data.problem); else if (slug === curSlug) drawBrief(slug);
        }, function () { if (slug === curSlug) drawBrief(slug); });
      } else {
        // opening a problem starts a conversation, as on the current page; the service's opening is curated and free
        chats[slug] = []; setSid(slug, null);
        drawBrief(slug, "Loading the problem…");
        busy = true;
        start(slug).then(function () { setBusy(false); if (slug === curSlug && !briefs[slug]) drawBrief(slug); });
      }
      syncPad(); setBusy(busy);
      if (typeof sheet.showModal === "function") sheet.showModal(); else sheet.setAttribute("open", "");
      $("#cd-in", sheet).focus();
    }
    function closePartner() {
      if (typeof sheet.close === "function") sheet.close(); else sheet.removeAttribute("open");
      if (opener && document.contains(opener)) opener.focus();
    }

    pos.tier = Math.max(0, Math.min(tabs.length - 1, pos.tier | 0));
    sync(); show();
  }

  /* =================================================================== survey */
  function survey() {
    var root = $("#sv-steps"); if (!root) return;
    var vals = ls("survey-w" + PR.week, {}), topics = PR.topics || [];
    $$("[data-sv]", root).forEach(function (el) {
      var k = el.getAttribute("data-sv"), v = vals[k];
      if (v == null) return;
      if (el.type === "radio") el.checked = String(v) === el.value; else el.value = v;
    });
    function answered(i) { return !!(vals["min" + i] || vals["diff" + i] || vals["conf" + i]); }
    var stepper = Stepper(root, "survey-step", function (i) { if (i === topics.length + 1) summary(); });
    function sync() {
      var n = 0;
      topics.forEach(function (t, i) { var a = answered(i); if (a) n++; stepper.mark(i, a); });
      stepper.mark(topics.length, PR.qs.some(function (q) { return vals[q.k]; }));
      stepper.mark(topics.length + 1, !!vals._submitted);
      $("#sv-prog").textContent = n + " of " + topics.length + " topics answered";
      $("#sv-bar").style.setProperty("--p", (n / topics.length).toFixed(3));
    }
    function summary() {
      var dash = '<span class="pr-hint">—</span>';
      $("#sv-summary").innerHTML = '<div class="sv-wrap"><table class="sv-sum"><thead><tr>' + PR.cols.map(function (c) { return '<th scope="col">' + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        topics.map(function (t, i) {
          return '<tr><th scope="row">' + esc(t.replace(" · ", ": ")) + '</th><td class="num">' + (vals["min" + i] ? esc(vals["min" + i]) : dash) + '</td><td class="num">' + (vals["diff" + i] || dash) + '</td><td class="num">' + (vals["conf" + i] || dash) + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        '<dl class="pc-req sv-dl">' + PR.qs.map(function (q) { return "<dt>" + q.label + "</dt><dd>" + (vals[q.k] ? esc(vals[q.k]) : dash) + "</dd>"; }).join("") + "</dl>";
    }
    root.addEventListener("input", onIn); root.addEventListener("change", onIn);
    function onIn(e) {
      var k = e.target.getAttribute && e.target.getAttribute("data-sv"); if (!k) return;
      vals[k] = e.target.value; delete vals._submitted;
      save("survey-w" + PR.week, vals); sync();
      $("#sv-msg").textContent = "";
    }
    // Submit sends the same record the current survey page sends, to the program's /track,
    // through next/live.js. Answers stay saved in this browser either way.
    var btn = $("#sv-submit"), msg = $("#sv-msg");
    btn.addEventListener("click", function () {
      var live = window.FDE_LIVE, trainee = live ? live.code() : "";
      save("survey-w" + PR.week, vals);
      if (!live || !live.ready()) { msg.textContent = "Saved in this browser. Sending isn't available right now, so try again later."; return; }
      if (!trainee) { msg.textContent = "Sign in first, then submit, so your answers reach the program. They're saved in this browser meanwhile."; return; }
      // The id carries no access code: the service files the record under the login it resolves from
      // trainee, which travels only in the body and is dropped before the record is stored.
      var rec = {
        id: "survey-w" + PR.week, type: "survey", trainee: trainee, week: PR.week,
        topics: topics.map(function (t, i) {
          return { topic: t, minutes: Number(vals["min" + i] || 0), difficulty: vals["diff" + i] || null, confidence: vals["conf" + i] || null };
        }),
        hours: vals.hours || "", pace: vals.pace || "", quota: vals.quota || "", stuck: vals.stuck || "", feedback: vals.feedback || "",
        ts: new Date().toISOString()
      };
      btn.disabled = true; msg.textContent = "Sending…";
      function notSent() { msg.textContent = "It didn't send. Your answers are saved here, so try again in a moment."; }
      live.post("/track", rec).then(function (r) {
        if (!r.ok || (r.data && r.data.ok === false)) return notSent();
        vals._submitted = rec.ts; save("survey-w" + PR.week, vals); sync();
        msg.textContent = "Sent to the program. Thank you.";
      }, notSent).then(function () { btn.disabled = false; });
    });
    sync();
  }

  var page = document.body.getAttribute("data-page");
  var run = { persona: persona, interview: interview, coding: coding, survey: survey }[page];
  if (run) run();
})();
