/* client-delivery.js: the client delivery page (next/client-delivery.html).
   Draws the two projects as tabs, the selected project's weeks as chips, and the selected week's packet:
   the client message, what they handed over, questions to dig into, the stated problems, the deliverable
   and any quota risk. The data is window.CLIENT from client-delivery-data.js, the site's own file.
   Text is written as text; the one tag the data uses, <code>, is drawn as an element (see rich()).

   Which week shows: ?w= (and ?p=, with the old project names) in the address, as the current page reads them,
   else the week this viewer picked last time (remembered in this browser only), else Week 1.
   The client-work arc below the packet is the shared step diagram (viz/stepdiagram.js). */
(function () {
  "use strict";
  var C = window.CLIENT || {};
  var KEYS = Object.keys(C);
  var LEGACY = { healthcare: "insurance", riverbend: "insurance", finance: "payments", meridian: "payments" };
  var COMMS = { insurance: "juniper-vale", payments: "morrowfield" };
  var STORE = "fde-d:client-week";
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // The data's text may hold <code>...</code> and nothing else. Everything else is written as text.
  function rich(parent, s) {
    String(s == null ? "" : s).split(/(<code>[\s\S]*?<\/code>)/).forEach(function (part) {
      var m = /^<code>([\s\S]*)<\/code>$/.exec(part);
      if (m) parent.appendChild(el("code", null, m[1]));
      else if (part) parent.appendChild(document.createTextNode(part));
    });
    return parent;
  }
  // The data joins short facts with middle dots and dashes. The page writes them as plain text.
  function plain(s) { return String(s).replace(/ · Loss Desk/, " Loss Desk").replace(/ — /g, ", ").replace(/ \((.+?) · (Weeks .+?)\)$/, ". $2, $1"); }
  function weeksOf(k) { return Object.keys(C[k].weeks).map(Number).sort(function (a, b) { return a - b; }); }
  function owner(w) { for (var i = 0; i < KEYS.length; i++) if (C[KEYS[i]].weeks[w]) return KEYS[i]; return null; }
  function stored() { try { return Number(localStorage.getItem(STORE)) || 0; } catch (e) { return 0; } }
  function remember(w) { try { localStorage.setItem(STORE, String(w)); } catch (e) { /* a convenience only */ } }

  var state = { proj: KEYS[0], week: 1 };
  (function initial() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { q = { get: function () { return null; } }; }
    var w = Number(q.get("w")), p = q.get("p");
    if (p && LEGACY[p]) p = LEGACY[p];                       // old deep links stay usable
    if (!(p && C[p])) p = null;
    if (w >= 1 && w <= 10 && owner(w)) state.week = w;
    else if (p) state.week = weeksOf(p)[0];
    else if (owner(stored())) state.week = stored();
    state.proj = p && C[p].weeks[state.week] ? p : (owner(state.week) || state.proj);
  })();

  /* ---------- project tabs ---------- */
  var tabs = $("cd-projects"), panel = $("cd-panel"), weeksEl = $("cd-weeks"), weekEl = $("cd-week"), live = $("live");
  if (!tabs || !panel || !weekEl || !KEYS.length) return;

  KEYS.forEach(function (k) {
    var p = C[k];
    var b = el("button");
    b.type = "button";
    b.id = "cd-tab-" + k;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", "cd-panel");
    b.setAttribute("data-proj", k);
    b.appendChild(el("b", null, plain(p.label)));
    b.appendChild(el("span", null, plain(p.short).replace(/^./, function (c) { return c.toUpperCase(); })));
    b.addEventListener("click", function () { pick(k); });
    tabs.appendChild(b);
  });
  tabs.addEventListener("keydown", function (e) {
    var i = KEYS.indexOf(state.proj), n = i;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % KEYS.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + KEYS.length) % KEYS.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = KEYS.length - 1;
    else return;
    e.preventDefault();
    pick(KEYS[n]);
    $("cd-tab-" + KEYS[n]).focus();
  });

  function pick(k) {
    if (k === state.proj) return;
    state.proj = k;
    if (!C[k].weeks[state.week]) state.week = weeksOf(k)[0];   // follow the project into its own weeks
    changed();
  }
  function pickWeek(w) {
    if (w === state.week) return;
    state.week = w;
    state.proj = owner(w) || state.proj;
    changed();
  }
  function changed() {
    remember(state.week);
    try {
      var u = new URL(location.href);
      u.searchParams.set("w", String(state.week));
      u.searchParams.delete("p");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    } catch (e) { /* the address is a convenience too */ }
    render();
    var wk = C[state.proj].weeks[state.week];
    if (live && wk) live.textContent = "Week " + state.week + ": " + wk.title;
  }

  /* ---------- the week's packet ---------- */
  function section(title, body) {
    var s = el("section", "cd-sec");
    s.appendChild(el("h3", null, title));
    s.appendChild(body);
    return s;
  }
  function list(tag, cls, items) {
    var l = el(tag, cls);
    (items || []).forEach(function (t) { l.appendChild(rich(el("li"), t)); });
    return l;
  }

  function render() {
    var proj = C[state.proj], wk = proj.weeks[state.week];
    KEYS.forEach(function (k) {
      var t = $("cd-tab-" + k), on = k === state.proj;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", "cd-tab-" + state.proj);

    weeksEl.textContent = "";
    weeksOf(state.proj).forEach(function (w) {
      var b = el("button", "chip", "Week " + w);
      b.type = "button";
      b.setAttribute("aria-pressed", String(w === state.week));
      b.addEventListener("click", function () { pickWeek(w); });
      weeksEl.appendChild(b);
    });

    weekEl.textContent = "";
    if (!wk) { weekEl.appendChild(el("p", null, "No material for this week yet.")); return; }
    weekEl.setAttribute("aria-labelledby", "cd-week-h");
    var h = el("h2", null, wk.title);
    h.id = "cd-week-h";
    weekEl.appendChild(h);

    var tie = el("p", "cd-tie");
    tie.appendChild(el("b", null, "Curriculum tie-in: "));
    tie.appendChild(document.createTextNode(wk.tie + " "));
    var cur = el("a", null, "Week " + state.week + " on the curriculum");
    cur.href = "index.html#week-" + state.week;
    tie.appendChild(cur);
    weekEl.appendChild(tie);

    var acts = el("p", "cd-acts");
    var comms = el("a", "btn btn-outline", "Practice this project's persona communications");
    comms.href = "persona-communications.html?project=" + (COMMS[state.proj] || "juniper-vale");
    acts.appendChild(comms);
    weekEl.appendChild(acts);
    if (proj.starter) {
      var st = rich(el("p", "cd-starter"), proj.starter.replace(" · ", ": "));
      // the starter repository: only a link under the program's own GitHub organisation is drawn
      if (/^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+$/.test(proj.repo || "")) {
        st.appendChild(document.createTextNode(" "));
        var repo = el("a", "cd-repo", "Open the starter repository");
        repo.href = proj.repo;
        repo.target = "_blank";
        repo.rel = "noopener";
        st.appendChild(repo);
      }
      weekEl.appendChild(st);
    }

    var ask = el("div", "callout cd-ask");
    ask.appendChild(rich(el("p"), wk.ask));
    ask.appendChild(el("p", "cd-who", "From " + plain(proj.persona)));
    weekEl.appendChild(section("Client message", ask));
    weekEl.appendChild(section("What they handed over", list("ul", "cd-list", wk.handover)));
    weekEl.appendChild(section("Questions to dig into", list("ol", "cd-dig", wk.dig)));
    weekEl.appendChild(section("Current problems (stated / known)", list("ul", "cd-list", wk.stated)));
    var del = el("div");
    del.appendChild(rich(el("p", "cd-deliv"), wk.deliverable));
    if (wk.quota) {
      var q = el("p", "callout is-plain cd-quota");
      q.appendChild(el("b", null, "Quota / scope risk: "));
      rich(q, wk.quota);
      del.appendChild(q);
    }
    if (wk.tickets) {
      var tk = el("p", "callout is-plain cd-quota");
      tk.appendChild(el("b", null, "Tickets: "));
      rich(tk, wk.tickets);
      del.appendChild(tk);
    }
    weekEl.appendChild(section("This week's deliverable", del));
  }

  render();

  /* ---------- the client-work arc ---------- */
  var A = window.CLIENT_ARC, host = $("cd-arc"), ctl = $("cd-arc-ctl");
  if (A && host && window.FDEViz && window.FDEViz.stepDiagram) {
    var d = window.FDEViz.stepDiagram(host, [A.wide, A.narrow]);
    var mq = window.matchMedia ? window.matchMedia("(max-width: 899px)") : { matches: false };
    var step = A.steps;                                      // the last step: the whole arc, nothing highlighted
    var back = $("cd-arc-back"), next = $("cd-arc-next"), pos = $("cd-arc-pos");
    var show = function () {
      d.set(mq.matches ? 1 : 0, step);
      var whole = step === A.steps;
      back.hidden = whole;
      pos.textContent = whole ? "The whole arc" : "Step " + (step + 1) + " of " + A.steps;
      next.textContent = whole ? "Walk through it" : step === A.steps - 1 ? "Show the whole arc" : "Next";
    };
    back.addEventListener("click", function () { step = step === 0 ? A.steps : step - 1; show(); if (back.hidden) next.focus(); });
    next.addEventListener("click", function () { step = step === A.steps ? 0 : step + 1; show(); });
    if (mq.addEventListener) mq.addEventListener("change", show); else if (mq.addListener) mq.addListener(show);
    if (ctl) ctl.hidden = false;
    show();
  }
})();

/* Signed in (identity saved by auth.js): hide the sign-in prompt. */
try { if (window.FDE_getIdentity ? window.FDE_getIdentity() : localStorage.getItem("fde_identity")) document.documentElement.classList.add("cd-in"); } catch (e) { /* the prompt just stays */ }
