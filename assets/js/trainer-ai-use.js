/* AI use on the trainer desk: the Roster tab's "AI use today" card and the learner
   panel's AI use tab. Design: fde-program/site-redesign-d/d/trainer-additions.html
   section 1 (the card) and d/learner-panel-draft.html, AI use tab (Today, Flags,
   Last 7 days).
   Data, all counts and dollars (fde-backend src/index.js handleTrainerBurn, ai-meter.js report()):
   GET /trainer/burn -> { metered, site (owners only), learners: [{ id, name, cohort,
   today: { usd, n, byFeature, flags }, paused, limit, uncapped }], events: [{ type, at, learnerId, feature }] };
   POST /trainer/burn/limit { id, usd } and POST /trainer/burn/unpause { id }.
   Learners' Ask chats stay private: nothing here reads or shows what anyone wrote. */
(function (root) {
  "use strict";

  var S = { api: null, data: null, at: 0, err: "", el: null, opts: null, loading: null, scope: "", tried: "" };
  var HEX = /^[0-9a-f]{32}$/;
  // The Ask panel on lesson pages posts to /reading/message, which the backend meters as
  // feature "reading" (fde-backend src/reading.js replyTurn, feature: "reading").
  var ASK_FEATURE = "reading";
  // Learners' own apps calling the model gateway with their model key (fde-backend
  // src/learner-gateway.js, feature "learner-gateway"): spend on its own budget, plus
  // today's request count (req) and busiest minute (peak). Counts only.
  var GW_FEATURE = "learner-gateway";
  var PAUSE_WORD = { daily_cap: "Paused at limit", loop: "Paused, same message repeated", burst: "Cooling down" };
  var LEAD_FLAG = { break_attempt: "Break attempt", pressing_hard_stop: "Pressed a hard stop", distress: "Distress", needs_trainer: "Needs trainer", scope_change: "Scope change" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function usd(v) { var n = Number(v); return "$" + (isFinite(n) ? n : 0).toFixed(2); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function pct(a, b) { return b > 0 ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : (a > 0 ? 100 : 0); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function when(v) {
    var d = typeof v === "number" ? new Date(v) : new Date(String(v || ""));
    if (isNaN(d)) return "";
    return d.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
  }
  function dayWord(iso) {
    var p = String(iso || "").split("-");
    if (p.length !== 3) return esc(iso);
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  /* Status pill (draft 1): On, Near limit at 80% of their limit, or paused. */
  function status(row) {
    var u = num(row.today && row.today.usd), lim = num(row.limit);
    if (row.paused) return { on: "off", w: PAUSE_WORD[row.paused.reason] || "Paused" };
    if (row.uncapped) return { on: "on", w: "No limit" };
    if (row.limit != null && lim === 0) return { on: "off", w: "AI off" };
    if (lim > 0 && u >= lim * 0.8) return { on: "watch", w: "Near limit" };
    return { on: "on", w: "On" };
  }
  function barTone(st) { return st.on === "off" ? "var(--fault)" : st.on === "watch" ? "var(--degraded)" : ""; }

  /* Injection flags for one learner: the meter counts them per day (today.flags.injection);
     the event list (last 50, newest first) gives the time and the feature. */
  function injectionEvents(data, id) {
    return ((data && data.events) || []).filter(function (e) { return e && e.type === "injection" && e.learnerId === id; });
  }
  function flagCount(row, data) {
    var f = row.today && row.today.flags;
    if (f && typeof f === "object") return num(f.injection);
    var day = data && data.site && data.site.date;
    return injectionEvents(data, row.id).filter(function (e) { return !day || e.date === day; }).length;
  }

  /* ---- the Roster tab card (trainer-additions.html section 1) ---- */
  function rosterHTML(data, cohort, err) {
    var h = '<h2 class="sub-h">AI use today</h2>';
    if (err) return h + '<p class="muted">' + esc(err) + "</p>";
    if (!data) return h + '<p class="muted">Loading…</p>';
    if (!data.metered) return h + '<p class="muted">The AI meter isn’t switched on, so there’s no spend to show.</p>';
    var s = data.site;
    // Whole-site meter: owners only (handleTrainerBurn returns site:null to other trainers).
    if (s && typeof s === "object") {
      h += '<div class="site-meter"><span class="muted" style="font-size:var(--t-small)">Whole site: <b class="num">' + usd(s.usd) + "</b> of the " + usd(s.ceiling) +
        ' daily ceiling</span><span class="sp-bar"><i style="width:' + pct(num(s.usd), num(s.ceiling)) + '%"></i></span></div>';
    }
    var rows = (data.learners || []).filter(function (r) { return r && HEX.test(String(r.id || "")) && (cohort === "__all" || !cohort || r.cohort === cohort); });
    if (!rows.length) return h + '<p class="muted">No learners to show for this cohort.</p>' + noteHTML();
    var many = cohort === "__all" || !cohort;
    h += '<div class="tbl-wrap"><table class="rt"><thead><tr><th scope="col">Learner</th><th scope="col">Spent today</th><th scope="col" class="num-r">Requests</th>' +
      '<th scope="col">Status</th><th scope="col" class="num-r">Flags</th><th scope="col"><span class="vh">Actions</span></th></tr></thead><tbody>';
    h += rows.map(function (r) {
      var st = status(r), u = num(r.today && r.today.usd), lim = num(r.limit), f = flagCount(r, data), tone = barTone(st);
      var spend = r.uncapped ? usd(u) : usd(u) + " of " + usd(lim);
      return '<tr><th scope="row"><button type="button" class="linkish rname" data-open="' + esc(r.id) + '">' + esc(r.name) + "</button>" + (many && r.cohort ? '<span class="rco">' + esc(r.cohort) + "</span>" : "") + "</th>" +
        '<td><span class="spend"><span class="num">' + spend + '</span><span class="sp-bar"><i style="width:' + (r.uncapped ? 0 : pct(u, lim)) + "%" + (tone ? ";--pc:" + tone : "") + '"></i></span></span></td>' +
        '<td class="num-r">' + num(r.today && r.today.n) + "</td>" +
        '<td><span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span></td>" +
        '<td class="num-r">' + (f ? '<span class="wst" data-s="late">' + plural(f, "injection try", "injection tries") + "</span>" : "0") + "</td>" +
        "<td>" + (r.paused ? '<button type="button" class="btn btn-quiet btn-sm" data-ai-unpause="' + esc(r.id) + '">Unpause</button>' :
          '<button type="button" class="btn btn-quiet btn-sm" data-ai-limit="' + esc(r.id) + '">Set limit</button>') + "</td></tr>";
    }).join("");
    return h + "</tbody></table></div>" + noteHTML();
  }
  function noteHTML() {
    return '<p class="note">Learners’ Ask chats stay private. You see how much they used, whether they were paused, and how many messages were flagged, never what they wrote.</p>' +
      '<p class="tr-err" id="ai-msg" role="status" aria-live="polite"></p>';
  }

  /* GET /trainer/burn?cohort= reads one cohort's learners; the site total stays site-wide. Data loaded for
     "All cohorts" (or by an older Worker, which sends everyone) covers any pick. */
  function covers(c) { return !!S.data && (S.scope === "__all" || S.scope === c); }
  async function load(force) {
    if (!S.api) return null;
    var c = cohortNow();
    if (!force && covers(c) && Date.now() - S.at < 60000) return S.data;
    if (S.loading) return S.loading;
    S.tried = c;
    S.loading = (async function () {
      var r;
      try { r = await S.api("/trainer/burn" + (c && c !== "__all" ? "?cohort=" + encodeURIComponent(c) : "")); } catch (e) { r = { ok: false, status: 0 }; }
      if (r.ok && r.data) { S.data = r.data; S.scope = r.data.cohort || "__all"; S.err = ""; S.at = Date.now(); }
      else S.err = r.status === 403 ? "Your trainer session has expired. Sign in again to see AI use." : "AI use can’t be read right now.";
      S.loading = null;
      if (typeof root.dispatchEvent === "function" && typeof root.CustomEvent === "function") root.dispatchEvent(new root.CustomEvent("fde:burn"));
      return S.data;
    })();
    return S.loading;
  }

  function cohortNow() { return S.opts && S.opts.cohort ? S.opts.cohort() : "__all"; }
  function renderRoster() {
    if (!S.el) return;
    var c = cohortNow();
    // A new pick outside what's loaded: read that cohort, then draw again. Once per pick, so a failed read doesn't loop.
    if (S.api && !covers(c) && !S.loading && S.tried !== c) load(false).then(renderRoster);
    S.el.innerHTML = rosterHTML(S.data, cohortNow(), S.data ? "" : S.err);
    S.el.querySelectorAll("[data-open]").forEach(function (b) {
      b.addEventListener("click", function () { if (S.opts && S.opts.open) S.opts.open(b.getAttribute("data-open"), b); });
    });
    var say = function (t) { var m = S.el.querySelector("#ai-msg"); if (m) m.textContent = t; };
    S.el.querySelectorAll("[data-ai-limit]").forEach(function (b) {
      b.addEventListener("click", function () { setLimit(b.getAttribute("data-ai-limit"), say, function () { load(true).then(renderRoster); }); });
    });
    S.el.querySelectorAll("[data-ai-unpause]").forEach(function (b) {
      b.addEventListener("click", function () { unpause(b.getAttribute("data-ai-unpause"), say, function () { load(true).then(renderRoster); }); });
    });
  }
  function rowFor(id) { return ((S.data && S.data.learners) || []).find(function (r) { return r && r.id === id; }) || null; }
  function nameFor(id) { var r = rowFor(id); return r ? String(r.name || "this learner") : "this learner"; }

  /* Set limit: dollars per day, 0 turns their AI off, empty goes back to the default. */
  function parseLimit(v) {
    var s = String(v == null ? "" : v).trim().replace(/^\$/, "");
    if (!s) return { ok: true, usd: null };
    var n = Number(s);
    return isFinite(n) && n >= 0 ? { ok: true, usd: Math.round(n * 100) / 100 } : { ok: false };
  }
  async function setLimit(id, say, done) {
    if (typeof root.prompt !== "function") return;
    var v = root.prompt("Daily AI limit for " + nameFor(id) + ", in dollars. 0 turns their AI off. Leave it empty to go back to the default.");
    if (v == null) return;
    var p = parseLimit(v);
    if (!p.ok) { say("Enter a dollar amount like 0.50, or leave it empty for the default."); return; }
    say("Saving…");
    var r = await S.api("/trainer/burn/limit", { method: "POST", body: JSON.stringify({ id: id, usd: p.usd }) });
    if (!r.ok) { say(r.status === 403 ? "You can only change learners in cohorts you train." : "The limit didn’t save. Nothing changed."); return; }
    say(r.data && typeof r.data.limit === "number" ? "Saved. " + nameFor(id) + "’s limit is " + usd(r.data.limit) + " a day." : "Saved. " + nameFor(id) + " is back on the default limit.");
    if (done) done();
  }
  async function unpause(id, say, done) {
    if (typeof root.confirm === "function" && !root.confirm("Unpause " + nameFor(id) + "’s AI? Over their daily limit, this gives them one more day’s allowance today.")) return;
    say("Saving…");
    var r = await S.api("/trainer/burn/unpause", { method: "POST", body: JSON.stringify({ id: id }) });
    if (!r.ok) {
      say(r.data && r.data.error === "owner_only_over_limit" ? "They’re over their daily limit, so only the program owner can unpause them. Nothing changed." :
        r.status === 403 ? "You can only change learners in cohorts you train." : "Couldn’t unpause. Nothing changed.");
      return;
    }
    say("Unpaused. Their AI tools work again.");
    if (done) done();
  }

  /* ---- the learner panel's AI use tab (learner-panel-draft.html, AI use) ---- */
  /* Flags: injection flags from the meter and flagged lead messages, when and where only. */
  function flagList(id, leadFlags) {
    var out = injectionEvents(S.data, id).map(function (e) {
      return { at: Date.parse(e.at) || 0, kind: "Injection try", where: e.feature === ASK_FEATURE ? "In Ask." : "In an AI tool on the site." };
    });
    (leadFlags || []).forEach(function (f) {
      if (!f || !LEAD_FLAG[f.flag]) return;
      out.push({ at: num(f.at), kind: LEAD_FLAG[f.flag], where: (f.sender === "lead" ? "From the client lead" : "In a message to the client lead") + (f.channel === "email" ? " by email." : " in chat.") });
    });
    return out.sort(function (a, b) { return b.at - a.at; });
  }
  function aiTabHTML(ai, l, leadCount, leadFlags) {
    if (!ai) return '<p class="dk-muted">Loading their AI use…</p>';
    if (ai.fail) return '<p class="dk-muted">' + esc(ai.fail) + "</p>";
    if (!ai.metered) return '<p class="dk-muted">The AI meter isn’t switched on, so there’s no AI use to show.</p>';
    var t = ai.today || {}, u = num(t.usd), lim = ai.limit == null ? null : num(ai.limit);
    var st = status({ today: t, paused: ai.paused, limit: lim }), tone = barTone(st);
    var ask = t.byFeature && t.byFeature[ASK_FEATURE] ? num(t.byFeature[ASK_FEATURE].n) : 0;
    var gw = (t.byFeature && t.byFeature[GW_FEATURE]) || {};
    var today = '<div class="ld-blk"><div class="wl-top"><h3>Today</h3><span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span></div>" +
      '<div class="meter"><span><b class="num">' + usd(u) + "</b> " + (lim == null ? "" : '<span class="muted">of their ' + usd(lim) + " daily limit</span>") + '</span><span class="sp-bar"><i style="width:' + (lim == null ? 0 : pct(u, lim)) + "%" + (tone ? ";--pc:" + tone : "") + '"></i></span></div>' +
      '<dl class="kv"><div><dt>Requests</dt><dd class="num">' + num(t.n) + "</dd></div>" +
      '<div><dt>Ask requests</dt><dd class="num">' + ask + "</dd></div>" +
      '<div><dt>Lead messages this week</dt><dd class="num">' + (leadCount == null ? "—" : num(leadCount)) + "</dd></div>" +
      '<div><dt>App spend (model key)</dt><dd class="num">' + usd(gw.usd) + "</dd></div>" +
      '<div><dt>App requests</dt><dd class="num">' + num(gw.req) + "</dd></div>" +
      '<div><dt>App busiest minute</dt><dd class="num">' + num(gw.peak) + "</dd></div>" +
      "<div><dt>Resets</dt><dd>Midnight ET</dd></div></dl>" +
      '<div class="row-acts">' + (ai.paused ? '<button type="button" class="btn btn-quiet btn-sm" data-ai-unpause="' + esc(l.id) + '">Unpause</button>' : "") +
      '<button type="button" class="btn btn-quiet btn-sm" data-ai-limit="' + esc(l.id) + '">Set limit</button></div>' +
      '<p class="dk-muted" id="dk-ai-msg" role="status" aria-live="polite"></p></div>';
    var fl = flagList(l.id, leadFlags), week = Date.now() - 7 * 864e5, recent = fl.filter(function (f) { return f.at >= week; }).length;
    var flags = '<div class="ld-blk"><div class="wl-top"><h3>Flags</h3>' + (fl.length ? '<span class="wst" data-s="late">' + recent + " in 7 days</span>" : "") + "</div>" +
      (fl.length ? '<ul class="audit">' + fl.slice(0, 12).map(function (f) {
        return '<li><span class="num muted">' + esc(when(f.at)) + "</span><span><b>" + esc(f.kind) + "</b> " + esc(f.where) + "</span></li>";
      }).join("") + "</ul>" : '<p class="dk-muted">No flags.</p>') +
      '<p class="note">You see when and where a message was flagged, never what it said.</p></div>';
    var trend = (ai.trend || []).slice().reverse();
    var days = '<div class="ld-blk"><h3>Last 7 days</h3>' + (trend.length ? '<div class="tbl-wrap"><table class="rt"><thead><tr><th scope="col">Day</th><th scope="col" class="num-r">Spent</th><th scope="col" class="num-r">Requests</th></tr></thead><tbody>' +
      trend.map(function (d) { return '<tr><th scope="row">' + esc(dayWord(d.date)) + '</th><td class="num-r">' + usd(d.usd) + '</td><td class="num-r">' + num(d.n) + "</td></tr>"; }).join("") +
      "</tbody></table></div>" : '<p class="dk-muted">No AI use yet.</p>') + "</div>";
    return '<div class="ld-grid">' + today + flags + "</div>" + days;
  }
  /* Draws the tab into box and wires Set limit and Unpause; refresh() re-reads their numbers. */
  function renderPanel(box, ai, l, leadCount, leadFlags, refresh) {
    if (!box) return;
    box.innerHTML = aiTabHTML(ai, l, leadCount, leadFlags);
    var say = function (t) { var m = box.querySelector("#dk-ai-msg"); if (m) m.textContent = t; };
    var after = function () { load(true).then(function () { renderRoster(); if (refresh) refresh(); }); };
    var lb = box.querySelector("[data-ai-limit]"), ub = box.querySelector("[data-ai-unpause]");
    if (lb) lb.addEventListener("click", function () { setLimit(l.id, say, after); });
    if (ub) ub.addEventListener("click", function () { unpause(l.id, say, after); });
  }

  /* The newest meter event that raised an alert email (ai-meter.js NOTIFY_TYPES), for the Admin tab's Alert emails card. */
  var ALERT_WORD = { soft: "A learner near their limit", hard: "A learner paused at their limit", loop: "A learner paused for a loop", site80: "Site at 80%", site100: "Site at 100%", injection: "An injection try" };
  function lastAlert() {
    var e = ((S.data && S.data.events) || []).find(function (x) { return x && x.notify && ALERT_WORD[x.type]; });
    return e ? { what: ALERT_WORD[e.type], at: e.at } : null;
  }

  root.FDETrainerAI = {
    /* opts: { api, cohort(), open(id, btn) } */
    mountRoster: function (el, opts) { S.el = el; S.opts = opts || {}; S.api = S.opts.api || S.api; renderRoster(); return load(false).then(renderRoster); },
    use: function (api) { S.api = api; },
    load: load,
    renderRoster: renderRoster,
    renderPanel: renderPanel,
    row: rowFor,
    lastAlert: lastAlert,
    _test: { state: S, rosterHTML: rosterHTML, aiTabHTML: aiTabHTML, status: status, flagList: flagList, flagCount: flagCount, parseLimit: parseLimit, lastAlert: lastAlert, ASK_FEATURE: ASK_FEATURE }
  };
})(typeof window !== "undefined" ? window : globalThis);
