/* Load after day-summary.js: the delivery block goes above the section that file adds. */
(function () {
  "use strict";

  var WORKER = (window.FDE_RUN_URL || "https://fde-backend.jestercharles.workers.dev").replace(/\/$/, "");
  var SESSION_MAX_AGE = 6 * 60 * 60 * 1000; // the service forgets a session after 6 hours

  var S = {
    mode: "reading",
    id: "",
    week: "",
    title: "",
    concepts: [],
    sessionId: null,
    busy: false,
    capped: false,
    started: false,
    messages: [],
    prompt: null,
  };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  function ident() {
    try { return window.FDE_getIdentity ? window.FDE_getIdentity() : JSON.parse(lsGet("fde_identity") || "null"); }
    catch (e) { return null; }
  }

  function scopeKey() { return S.mode === "week" ? "week:" + S.week : S.id; }
  function logKey() { return "rc-log-" + scopeKey(); }
  function sidKey() { return "rc-sid-" + scopeKey(); }
  function promptKey() { return "rc-prompt-" + S.id; }
  function digestKey() { return "rc-digest-" + S.week; }

  function loadSession() {
    try {
      var rec = JSON.parse(lsGet(sidKey()) || "null");
      if (rec && rec.id && Date.now() - rec.at < SESSION_MAX_AGE) return rec.id;
    } catch (e) {}
    lsDel(sidKey());
    return null;
  }
  function saveSession(id) { lsSet(sidKey(), JSON.stringify({ id: id, at: Date.now() })); }

  // The service's reading ids: the file name, with its week folder in front when the name has none (w01 pages are
  // d1.html).
  function readingIdFromPath() {
    var parts = location.pathname.split("/").filter(Boolean);
    var stem = (parts.pop() || "").replace(/\.html$/, "");
    var week = parts.pop() || "";
    if (!/^w\d\d$/.test(week) || !stem) return "";
    return /^w\d\d/.test(stem) ? stem : week + stem;
  }

  function meta(n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute("content") : ""; }
  function el(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function fmt(s) {
    var parts = String(s == null ? "" : s).split(/```/);
    var out = "";
    for (var i = 0; i < parts.length; i++) {
      if (i % 2 === 1) {
        out += '<pre class="rc-code">' + esc(parts[i].replace(/^[a-z]*\n/i, "")) + "</pre>";
      } else {
        out += esc(parts[i])
          .replace(/`([^`\n]{1,80})`/g, "<code>$1</code>")
          .replace(/\*\*([^*\n]{1,120})\*\*/g, "<b>$1</b>")
          .replace(/\n/g, "<br>");
      }
    }
    return out;
  }

  function copyText(text, btn) {
    var done = function () {
      var was = btn.textContent;
      btn.textContent = "✓ Copied";
      btn.classList.add("is-copied");
      setTimeout(function () { btn.textContent = was; btn.classList.remove("is-copied"); }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  // Used when the learner is signed out or the service can't be reached. Built from this page's title, concepts and
  // headings.
  function fallbackPrompt() {
    var headings = [].slice.call(document.querySelectorAll(".reading-col .step h2"))
      .map(function (h) { return h.textContent.trim(); }).filter(Boolean).slice(0, 8);
    var concepts = S.concepts.map(function (c) { return c.replace(/-/g, " "); });
    var lines = [
      "I just finished a training reading and I want to apply it to this codebase today.",
      "",
      "Reading: " + S.title,
      concepts.length ? "Techniques it covered: " + concepts.join(", ") : null,
      headings.length ? "Sections: " + headings.join(" · ") : null,
      "",
      "Do this, in order:",
      "1. Orient yourself in this repo first — read the README, the entry points, and any AI/agent config already here. Tell me in three lines what this project is and where the relevant code lives. Ask me before assuming a stack.",
      "2. Find the place in this codebase where the techniques above are most relevant — either already implemented (possibly badly) or conspicuously missing.",
      "3. Propose the smallest change that puts one of those techniques into real use here. One technique, not all of them.",
      "4. Produce a concrete artifact for it — a file, a test, a doc, or a diff. Not a list of suggestions.",
      "5. Tell me how I can check it worked: the command to run, the output to expect, or the assertion that should now pass.",
      "",
      "Before making sweeping changes, ask me any question whose answer would change your approach.",
    ];
    return lines.filter(function (l) { return l !== null; }).join("\n");
  }

  function post(path, payload) {
    return fetch(WORKER + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }).then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); });
  }

  function buildDeliveryBlock() {
    var col = document.querySelector(".reading-col");
    if (!col || col.querySelector(".rc-deliver")) return;

    var wrap = document.createElement("section");
    wrap.className = "rc-deliver";
    wrap.setAttribute("aria-label", "Use this reading today");
    wrap.innerHTML =
      '<div class="rc-k">Use this today</div>' +
      "<h2>Put this reading to work before you forget it</h2>" +
      '<p class="rc-sub">Reading it once is not learning it. This is a ready-to-paste Claude Code prompt that ' +
      "takes today's patterns into a repo you're already working in — orient, find the spot, produce one real " +
      "artifact, check that it worked.</p>" +
      '<button class="rc-cta" id="rcCta">⚡ Get today\'s delivery prompt</button>' +
      '<div class="rc-cta-sub">Want it aimed at <em>your</em> project? ' +
      '<button class="rc-link" id="rcCtaChat">Talk it through with the assistant</button> and it\'ll write you a custom one.</div>';

    var summary = col.querySelector(".day-summary");
    if (summary) col.insertBefore(wrap, summary); else col.appendChild(wrap);

    el("rcCta").addEventListener("click", function () { open("prompt"); });
    el("rcCtaChat").addEventListener("click", function () { open("chat"); });
  }

  function buildFab() {
    if (el("rcFab")) return;
    var b = document.createElement("button");
    b.id = "rcFab";
    b.className = "rc-fab";
    b.type = "button";
    b.innerHTML = '<span aria-hidden="true">✳</span> Ask about this reading';
    b.title = "Talk to an assistant grounded in this page";
    b.addEventListener("click", function () { open("chat"); });
    document.body.appendChild(b);
  }

  function buildModal() {
    if (el("rcModal")) return;
    var wrap = document.createElement("div");
    wrap.className = "rc-overlay";
    wrap.id = "rcModal";
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="rc-shell" role="dialog" aria-modal="true" aria-label="Reading assistant">' +
        '<header class="rc-top">' +
          '<div class="rc-id"><span class="rc-name" id="rcName"></span><span class="rc-week" id="rcWeek"></span></div>' +
          '<div class="rc-actions"><span class="rc-turns" id="rcTurns"></span>' +
            '<button class="rc-x" id="rcX" aria-label="Close">✕</button></div>' +
        "</header>" +
        '<div class="rc-tabbar" id="rcTabs">' +
          '<button class="rc-tab on" data-pane="chat">Ask</button>' +
          '<button class="rc-tab" data-pane="prompt">Delivery prompt</button>' +
        "</div>" +
        '<div class="rc-panes">' +
          '<section class="rc-pane rc-chat on" data-pane="chat">' +
            '<div class="rc-log" id="rcLog"></div>' +
            '<div class="rc-composer">' +
              '<textarea id="rcInput" rows="2" placeholder="Ask anything about this reading — or how it connects to an earlier week."></textarea>' +
              '<button id="rcSend">Send</button>' +
            "</div>" +
            '<div class="rc-foot" id="rcFoot">Enter sends · Shift+Enter for a new line · grounded in this page\'s text</div>' +
          "</section>" +
          '<section class="rc-pane rc-prompt" data-pane="prompt">' +
            '<div class="rc-ph" id="rcPh">Delivery prompt <span class="rc-kind" id="rcKind"></span></div>' +
            '<p class="rc-phsub" id="rcPhSub">Paste this into Claude Code inside a project you already have open.</p>' +
            '<pre class="rc-promptbox" id="rcPromptBox">Loading…</pre>' +
            '<div class="rc-prow">' +
              '<button class="rc-copy" id="rcCopy">Copy prompt</button>' +
              '<button class="rc-alt" id="rcCustom">Customize for my project</button>' +
            "</div>" +
            '<div class="rc-custom" id="rcCustomWrap" hidden>' +
              '<label for="rcCustomNote">What are you working on? Stack, repo, what you\'re trying to ship.</label>' +
              '<textarea id="rcCustomNote" rows="3" placeholder="e.g. a FastAPI service with a Postgres store; I\'m adding a retrieval endpoint this week"></textarea>' +
              '<button class="rc-alt" id="rcCustomGo">Write me a custom prompt</button>' +
            "</div>" +
            '<div class="rc-pnote" id="rcPNote"></div>' +
          "</section>" +
        "</div>" +
      "</div>";
    document.body.appendChild(wrap);

    el("rcX").addEventListener("click", close);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !wrap.hidden) close();
    });
    el("rcTabs").addEventListener("click", function (e) {
      var b = e.target.closest(".rc-tab");
      if (b) showPane(b.dataset.pane);
    });
    el("rcSend").addEventListener("click", send);
    el("rcInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
    });
    el("rcCopy").addEventListener("click", function () {
      copyText(el("rcPromptBox").textContent, el("rcCopy"));
    });
    el("rcCustom").addEventListener("click", function () {
      var w = el("rcCustomWrap");
      w.hidden = !w.hidden;
      if (!w.hidden) el("rcCustomNote").focus();
    });
    el("rcCustomGo").addEventListener("click", customPrompt);
  }

  function showPane(name) {
    var wrap = el("rcModal");
    wrap.querySelectorAll(".rc-tab").forEach(function (t) { t.classList.toggle("on", t.dataset.pane === name); });
    wrap.querySelectorAll(".rc-pane").forEach(function (p) { p.classList.toggle("on", p.dataset.pane === name); });
    if (name === "prompt") loadPrompt();
    if (name === "chat") el("rcInput").focus();
  }

  function pushMsg(role, text, opts) {
    var log = el("rcLog");
    var d = document.createElement("div");
    d.className = "rc-msg rc-" + role + (opts && opts.sys ? " rc-sys" : "");
    d.innerHTML = (role === "assistant" ? '<span class="rc-who">Assistant</span>' : "") + "<div>" + fmt(text) + "</div>";
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    if (!(opts && opts.transient)) {
      S.messages.push({ role: role, text: text });
      lsSet(logKey(), JSON.stringify(S.messages.slice(-40)));
    }
    return d;
  }

  // Shown on purpose: this course teaches retrieval, and this is retrieval at work.
  function noteLoaded(ids) {
    if (!ids || !ids.length) return;
    var d = document.createElement("div");
    d.className = "rc-loaded";
    d.textContent = "↺ pulled in " + ids.join(", ") + " to answer that";
    el("rcLog").appendChild(d);
  }

  function setBusy(on) {
    S.busy = on;
    el("rcSend").disabled = on || S.capped;
    el("rcInput").disabled = S.capped;
  }
  // Drawn here and never sent to the assistant, so it costs no model call.
  function usageNotice(left, total) {
    if (!window.FDE_usageNotice) return;
    var n = window.FDE_usageNotice(left, total);
    if (!n) return;
    var log = el("rcLog");
    if (!log) return;
    var d = document.createElement("div");
    d.className = "rc-usage" + (n.pct >= 80 ? " is-low" : "");
    d.textContent = n.text;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
  }

  function budgetLabel(left, total) {
    var t = el("rcTurns");
    if (left == null) { t.textContent = ""; t.title = ""; return; }
    t.textContent = left + " message" + (left === 1 ? "" : "s") + " left today";
    t.title = "Shared across every assistant on the site" + (total ? " — " + total + " a day" : "") +
      ". Reloading doesn't reset it.";
    t.classList.toggle("is-low", left <= 10);
  }
  function lockChat(msg) {
    S.capped = true;
    el("rcInput").disabled = true;
    el("rcSend").disabled = true;
    el("rcFoot").textContent = msg;
  }

  function startSession() {
    var idt = ident();
    if (!idt || !idt.code) {
      pushMsg("assistant", "Sign in with your cohort access code to talk about this reading — the button is in the top-right of the page. The delivery prompt tab still works without it.", { transient: true, sys: true });
      lockChat("Sign in to start a conversation.");
      return Promise.resolve(false);
    }
    var path = S.mode === "week" ? "/reading/week/start" : "/reading/start";
    var payload = S.mode === "week" ? { passcode: idt.code, week: S.week } : { passcode: idt.code, reading: S.id };
    return post(path, payload).then(function (r) {
      if (!r.data || !r.data.ok) {
        var msg = r.data && r.data.error === "bad_passcode"
          ? "That access code isn't recognized — sign in again from the top-right of the page."
          : "Couldn't reach the assistant right now. The reading and the delivery prompt still work; try again in a minute.";
        pushMsg("assistant", msg, { transient: true, sys: true });
        lockChat("Assistant unavailable.");
        return false;
      }
      S.sessionId = r.data.sessionId;
      saveSession(S.sessionId);
      if (r.data.week && r.data.digest) {
        S.title = r.data.week.label || S.title;
        el("rcName").textContent = S.title;
        el("rcWeek").textContent = r.data.week.days.length + " readings";
        renderDigest(r.data.digest, r.data.week);
      }
      if (r.data.reading) {
        S.title = r.data.reading.title || S.title;
        el("rcName").textContent = S.title;
        el("rcWeek").textContent = r.data.reading.weekTitle
          ? "Week " + parseInt(String(r.data.reading.week).slice(1), 10) + " · " + r.data.reading.weekTitle : "";
      }
      pushMsg("assistant", r.data.opening);
      budgetLabel(r.data.budgetLeft, r.data.budgetTotal);
      usageNotice(r.data.budgetLeft, r.data.budgetTotal);
      return true;
    }).catch(function () {
      pushMsg("assistant", "Couldn't reach the assistant (network). The delivery prompt tab still works.", { transient: true, sys: true });
      lockChat("Assistant unavailable.");
      return false;
    });
  }

  function send() {
    if (S.busy || S.capped) return;
    var input = el("rcInput");
    var text = input.value.trim();
    if (!text) return;
    if (!S.sessionId) {
      setBusy(true);
      startSession().then(function (ok) { setBusy(false); if (ok) send(); });
      return;
    }
    input.value = "";
    pushMsg("learner", text);
    setBusy(true);
    var thinking = pushMsg("assistant", "…", { transient: true });
    thinking.classList.add("rc-thinking");

    post("/reading/message", { sessionId: S.sessionId, text: text }).then(function (r) {
      thinking.remove();
      setBusy(false);
      var d = r.data || {};
      if (!d.ok) {
        if (d.error === "cap_reached") {
          pushMsg("assistant", "That's this conversation's runway. Reload the page to start a fresh one — and take the comprehension check while it's still warm.", { sys: true });
          lockChat("Conversation cap reached for this reading.");
          return;
        }
        if (d.error === "day_cap_reached") {
          pushMsg("assistant", "You've used today's assistant budget. The reading, the prompt and the check are all still here.", { sys: true });
          lockChat("Daily cap reached.");
          return;
        }
        if (d.error === "session_not_found") {
          S.sessionId = null; lsDel(sidKey());
          pushMsg("assistant", "That session timed out. Say it again and I'll pick it back up.", { transient: true, sys: true });
          return;
        }
        pushMsg("assistant", "Something went sideways on my end. Try that again.", { transient: true, sys: true });
        return;
      }
      pushMsg("assistant", d.reply);
      noteLoaded(d.loaded);
      budgetLabel(d.budgetLeft, d.budgetTotal);
      usageNotice(d.budgetLeft, d.budgetTotal);
      if (d.capped) lockChat("Conversation cap reached for this reading.");
    }).catch(function () {
      thinking.remove();
      setBusy(false);
      pushMsg("assistant", "Network hiccup — try that again.", { transient: true, sys: true });
    });
  }

  function renderPrompt(text, kind, note) {
    S.prompt = { text: text, kind: kind };
    el("rcPromptBox").textContent = text;
    el("rcKind").textContent = kind === "custom" ? "· customized for you"
      : kind === "offline" ? "· offline template" : "· today's reading";
    el("rcPNote").textContent = note || "";
  }

  // A week session must never show the day's heading, or stay on its "Loading…".
  function resetRail() {
    var kind = el("rcKind");
    kind.textContent = "";
    el("rcCustomWrap").hidden = true;
    el("rcPNote").textContent = "";
    if (S.mode === "week") {
      el("rcPh").textContent = "Week recap ";
      el("rcPh").appendChild(kind);
      el("rcPhSub").textContent = "What the assistant is grounded in.";
      el("rcPromptBox").textContent = "";
      el("rcCopy").textContent = "Copy recap";
      el("rcCopy").hidden = true;
      el("rcCustom").hidden = true;
      el("rcInput").placeholder = "Ask anything about this week — what it argued, how two days connect, what to review.";
      el("rcFoot").textContent = "Enter sends · Shift+Enter for a new line · grounded in the whole week";
    } else {
      el("rcPh").textContent = "Delivery prompt ";
      el("rcPh").appendChild(kind);
      el("rcPhSub").textContent = "Paste this into Claude Code inside a project you already have open.";
      el("rcCopy").textContent = "Copy prompt";
      el("rcCopy").hidden = false;
      el("rcCustom").hidden = false;
    }
  }

  // A replayed session never calls /reading/week/start, so the recap is loaded here.
  function loadDigest() {
    var cached = null;
    try { cached = JSON.parse(lsGet(digestKey()) || "null"); } catch (e) {}
    if (cached && cached.digest && cached.week) { renderDigest(cached.digest, cached.week); return; }
    el("rcPromptBox").textContent = "Reading the week…";
    var idt = ident();
    if (!idt || !idt.code) { el("rcPromptBox").textContent = "Sign in with your cohort access code to load the week."; return; }
    // The service keeps one recap per week, so this makes no model call. A live session is kept.
    post("/reading/week/start", { passcode: idt.code, week: S.week }).then(function (r) {
      var d = r.data || {};
      if (d.ok && d.digest) { renderDigest(d.digest, d.week); if (!S.sessionId) { S.sessionId = d.sessionId; saveSession(d.sessionId); } }
      else el("rcPromptBox").textContent = "Couldn't load the week recap. The assistant still works.";
    }).catch(function () {
      el("rcPromptBox").textContent = "Couldn't load the week recap. The assistant still works.";
    });
  }

  function renderDigest(digest, week) {
    try { lsSet(digestKey(), JSON.stringify({ digest: digest, week: week })); } catch (e) {}
    var kind = el("rcKind");
    el("rcPh").textContent = "Week recap ";
    el("rcPh").appendChild(kind);
    kind.textContent = "· abridged, " + week.days.length + " days";
    el("rcPhSub").textContent = "What the assistant is grounded in. Ask it for the detail behind any line — it pulls the full day.";
    el("rcPromptBox").textContent = digest;
    el("rcCopy").textContent = "Copy recap";
    el("rcCopy").hidden = false;
    el("rcCustom").hidden = true;
    el("rcPNote").innerHTML = '<div class="rc-daylist-k">The five days</div>' + week.days.map(function (d) {
      return '<a class="rc-daylink" href="' + d.path + '">' + d.id + " — " + d.title + "</a>";
    }).join("");
    el("rcInput").placeholder = "Ask anything about this week — what it argued, how two days connect, what to do with it.";
    el("rcFoot").textContent = "Enter sends · Shift+Enter for a new line · grounded in all " +
      week.days.length + " readings from this week";
  }

  function loadPrompt() {
    if (S.mode === "week") return;
    if (S.prompt) return;
    var cached = lsGet(promptKey());
    if (cached) renderPrompt(cached, "generic");

    var idt = ident();
    if (!idt || !idt.code) {
      renderPrompt(fallbackPrompt(), "offline",
        "Sign in with your cohort code for the version generated from today's actual reading.");
      return;
    }
    if (!cached) el("rcPromptBox").textContent = "Writing today's prompt…";
    post("/reading/prompt", { passcode: idt.code, reading: S.id }).then(function (r) {
      var d = r.data || {};
      if (!d.ok || !d.prompt) {
        if (!cached) renderPrompt(fallbackPrompt(), "offline",
          d.error === "day_cap_reached" ? "Today's assistant budget is used up — here's the offline template."
            : "Couldn't reach the generator, so here's the offline template.");
        return;
      }
      renderPrompt(d.prompt, "generic");
      lsSet(promptKey(), d.prompt);
    }).catch(function () {
      if (!cached) renderPrompt(fallbackPrompt(), "offline", "Couldn't reach the generator, so here's the offline template.");
    });
  }

  function customPrompt() {
    var note = el("rcCustomNote").value.trim();
    var go = el("rcCustomGo");
    var idt = ident();
    if (!idt || !idt.code) {
      el("rcPNote").textContent = "Sign in with your cohort access code to get a customized prompt.";
      return;
    }
    var run = function () {
      go.disabled = true;
      go.textContent = "Writing…";
      post("/reading/prompt/custom", { sessionId: S.sessionId, note: note }).then(function (r) {
        go.disabled = false;
        go.textContent = "Write me a custom prompt";
        var d = r.data || {};
        if (!d.ok || !d.prompt) {
          el("rcPNote").textContent = d.error === "day_cap_reached"
            ? "Today's assistant budget is used up — the generic prompt above still works."
            : "Couldn't write a custom one just now. The generic prompt above still works.";
          return;
        }
        renderPrompt(d.prompt, "custom",
          "Built from what you told the assistant. The generic version is one page reload away.");
        el("rcCustomWrap").hidden = true;
      }).catch(function () {
        go.disabled = false;
        go.textContent = "Write me a custom prompt";
        el("rcPNote").textContent = "Network hiccup — try that again.";
      });
    };
    // The custom prompt is written from the conversation, so it needs a session.
    if (!S.sessionId) startSession().then(function (ok) { if (ok) run(); }); else run();
  }

  function close() {
    var m = el("rcModal");
    if (!m) return;
    m.hidden = true;
    document.body.style.overflow = "";
  }

  function open(tab) {
    buildModal();
    el("rcName").textContent = S.title;
    // A replayed transcript never calls /reading/start, so take the week line from the page.
    if (!el("rcWeek").textContent) {
      var m = document.querySelector(".lede .meta span");
      if (m) el("rcWeek").textContent = m.textContent.trim();
    }
    el("rcModal").hidden = false;
    document.body.style.overflow = "hidden";
    resetRail();
    showPane(tab || "chat");
    // Wide screens show both panes and hide the tabs, so load the rail now.
    if (S.mode === "week") loadDigest(); else loadPrompt();

    if (S.started) return;
    S.started = true;

    var sid = loadSession();
    var stored = [];
    try { stored = JSON.parse(lsGet(logKey()) || "[]"); } catch (e) { stored = []; }
    if (sid && stored.length) {
      S.sessionId = sid;
      S.messages = stored;
      stored.forEach(function (m) { pushMsg(m.role, m.text, { transient: true }); });
      budgetLabel(null);
    } else {
      S.sessionId = null;
      lsDel(logKey());
      startSession();
    }
  }

  function mountWeekButtons() {
    var cells = document.querySelectorAll(".cal-week");
    if (!cells.length) return false;
    var mounted = 0;
    cells.forEach(function (cell) {
      if (cell.querySelector(".rc-weekask")) return;
      var m = (cell.querySelector(".ww") || {}).textContent || "";
      var n = parseInt(String(m).replace(/[^0-9]/g, ""), 10);
      if (!n) return;
      var week = "w" + String(n).padStart(2, "0");
      if (!WEEKS_WITH_READINGS[week]) return;
      var b = document.createElement("button");
      b.className = "rc-weekask";
      b.type = "button";
      b.innerHTML = '<span aria-hidden="true">✳</span> Ask about this week';
      b.title = "Talk through the whole week with an assistant that has read all of it";
      b.addEventListener("click", function () {
        S.mode = "week";
        S.week = week;
        S.title = "Week " + n;
        S.started = false;
        S.sessionId = null;
        S.messages = [];
        var log = el("rcLog"); if (log) log.innerHTML = "";
        open("chat");
      });
      cell.appendChild(b);
      mounted++;
    });
    return mounted > 0;
  }

  // Weeks with reading pages, kept by hand: a button on any other week would get a 400.
  var WEEKS_WITH_READINGS = { w01: 1, w02: 1, w03: 1, w04: 1, w05: 1, w06: 1 };

  function init() {
    S.id = readingIdFromPath();
    if (S.id && document.querySelector(".reading-col")) {
      var h1 = document.querySelector(".lede h1");
      S.title = h1 ? h1.textContent.trim() : document.title;
      S.concepts = (meta("fde-concepts") || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
      buildDeliveryBlock();
      buildFab();
      window.FDE_openReading = open;
      return;
    }
    // The page's own script draws the grid and may not have run yet.
    if (document.getElementById("cal")) {
      var tries = 0;
      var tick = function () {
        if (mountWeekButtons() || ++tries > 40) return;
        setTimeout(tick, 100);
      };
      tick();
      // The grid is redrawn when progress arrives, which removes the buttons.
      window.addEventListener("fde-progress-sync", function () { setTimeout(mountWeekButtons, 0); });
      window.FDE_openReading = open;
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
