/* GET /trainer/burn { metered, site (owners only: usd, ceiling, byFeature, budgets), learners: [{ id, name, cohort,
   today: { usd, n, byFeature, flags }, trend: [{ date, usd, n, byFeature }], paused, limit, uncapped }], me,
   events: [{ type, at, learnerId, feature }] }
   GET /trainer/gateway?id= { active, expiresAt, endedByTrainer }, never the key
   GET /trainer/attempts?id= { date, practice, kinds: [{ kind: "iv"|"sd", base, extra, allowed, used, left, canAdd,
   grants: [{ at, by }] }] }
   Learners' Ask chats stay private: nothing here reads or shows what anyone wrote. */
(function (root) {
  "use strict";

  var S = { api: null, data: null, at: 0, err: "", el: null, opts: null, loading: null, scope: "", tried: "", keys: {}, tries: {}, next: null, sending: {}, open: null };
  var HEX = /^[0-9a-f]{32}$/;
  // The Ask panel's use is counted as "reading".
  var ASK_FEATURE = "reading";
  // Learners' own apps on their model key: their own budget, with today's requests (req) and busiest minute (peak).
  var GW_FEATURE = "learner-gateway";
  // Trainers' own model keys: their own budget, shown to owners only.
  var TK_FEATURE = "trainer-gateway";
  var PAUSE_WORD = { daily_cap: "Paused at limit", loop: "Paused, same message repeated", burst: "Cooling down" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function usd(v) { var n = Number(v); return "$" + (isFinite(n) ? n : 0).toFixed(2); }
  // App calls cost fractions of a cent, so show spend under a cent instead of "$0.00".
  function appUsd(v) { var n = num(v); return n > 0 && n < 0.01 ? (n < 0.001 ? "under $0.001" : "$" + n.toFixed(3)) : usd(n); }
  function appReq(gw) { var r = num(gw.req), a = num(gw.n); return plural(r, "request", "requests") + (r > a ? ", " + a + " answered" : ""); }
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

  function status(row) {
    var u = num(row.today && row.today.usd), lim = num(row.limit);
    if (row.paused) return { on: "off", w: PAUSE_WORD[row.paused.reason] || "Paused" };
    if (row.uncapped) return { on: "on", w: "No limit" };
    if (row.limit != null && lim === 0) return { on: "off", w: "AI off" };
    if (lim > 0 && u >= lim * 0.8) return { on: "watch", w: "Near limit" };
    return { on: "on", w: "On" };
  }
  function barTone(st) { return st.on === "off" ? "var(--fault)" : st.on === "watch" ? "var(--degraded)" : ""; }

  /* The event list holds only the last 50, so the day's count comes from today.flags.injection when it is sent. */
  function injectionEvents(data, id) {
    return ((data && data.events) || []).filter(function (e) { return e && e.type === "injection" && e.learnerId === id; });
  }
  function flagCount(row, data) {
    var f = row.today && row.today.flags;
    if (f && typeof f === "object") return num(f.injection);
    var day = data && data.site && data.site.date;
    return injectionEvents(data, row.id).filter(function (e) { return !day || e.date === day; }).length;
  }

  function keyWord(k) {
    if (!k || k.pending) return '<span class="muted">…</span>';
    if (k.fail) return '<span class="muted">Not read</span>';
    if (k.active) return '<span class="wst" data-on="on">Works until ' + esc(shortWhen(k.expiresAt)) + "</span>";
    if (k.endedByTrainer) return '<span class="wst" data-on="off">Ended by a trainer</span>';
    return '<span class="muted">None</span>';
  }
  function shortWhen(iso) { var d = new Date(String(iso || "")); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { weekday: "short" }); }
  function rosterHTML(data, cohort, err) {
    var h = '<h2 class="sub-h">Today</h2>';
    if (err) return h + '<p class="muted">' + esc(err) + "</p>";
    if (!data) return h + '<p class="muted">Loading…</p>';
    if (!data.metered) return h + '<p class="muted">The AI meter isn’t switched on, so there’s no spend to show.</p>';
    var rows = (data.learners || []).filter(function (r) { return r && HEX.test(String(r.id || "")) && (cohort === "__all" || !cohort || r.cohort === cohort); });
    if (!rows.length) return h + '<p class="muted">No learners to show for this cohort.</p>' + noteHTML();
    var many = cohort === "__all" || !cohort;
    h += '<div class="tbl-wrap"><table class="rt"><thead><tr><th scope="col">Learner</th><th scope="col">Lessons</th><th scope="col">Their apps</th>' +
      '<th scope="col">Status</th><th scope="col">Model key</th><th scope="col" class="num-r">Flags</th><th scope="col"><span class="vh">Actions</span></th></tr></thead><tbody>';
    h += rows.map(function (r) {
      var st = status(r), u = num(r.today && r.today.usd), lim = num(r.limit), f = flagCount(r, data), tone = barTone(st);
      var gw = (r.today && r.today.byFeature && r.today.byFeature[GW_FEATURE]) || {};
      var spend = r.uncapped ? usd(u) : usd(u) + " of " + usd(lim);
      return '<tr><th scope="row"><button type="button" class="linkish rname" data-open="' + esc(r.id) + '">' + esc(r.name) + "</button>" + (many && r.cohort ? '<span class="rco">' + esc(r.cohort) + "</span>" : "") + "</th>" +
        '<td><span class="spend"><span class="num">' + spend + '</span><span class="sp-bar"><i style="width:' + (r.uncapped ? 0 : pct(u, lim)) + "%" + (tone ? ";--pc:" + tone : "") + '"></i></span><span class="sub num">' + plural(num(r.today && r.today.n), "request", "requests") + "</span></span></td>" +
        '<td><span class="spend"><span class="num">' + appUsd(gw.usd) + '</span><span class="sub num">' + appReq(gw) + (num(gw.peak) ? ", busiest minute " + num(gw.peak) : "") + "</span></span></td>" +
        '<td><span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span></td>" +
        "<td>" + keyWord(S.keys[r.id]) + "</td>" +
        '<td class="num-r">' + (f ? '<span class="wst" data-s="late">' + plural(f, "injection try", "injection tries") + "</span>" : "0") + "</td>" +
        '<td><span class="row-acts">' + (r.paused ? '<button type="button" class="btn btn-quiet btn-sm" data-ai-unpause="' + esc(r.id) + '">Unpause</button>' :
          '<button type="button" class="btn btn-quiet btn-sm" data-ai-limit="' + esc(r.id) + '">Set limit</button>') +
        (S.keys[r.id] && S.keys[r.id].active ? '<button type="button" class="btn btn-quiet btn-sm" data-ai-endkey="' + esc(r.id) + '">End key</button>' : "") + "</span></td></tr>";
    }).join("");
    return h + "</tbody></table></div>" + noteHTML();
  }
  /* Active, its end date, or ended by a trainer; never the key itself. */
  var KEY_MAX = 40;
  async function loadKeys(rows) {
    if (!S.api) return;
    var todo = rows.filter(function (r) { var k = S.keys[r.id]; return !k || Date.now() - k.at > 60000; }).slice(0, KEY_MAX);
    if (!todo.length) return;
    // Marked first, so a second draw while these are out doesn't read them again.
    todo.forEach(function (r) { S.keys[r.id] = { at: Date.now(), pending: true }; });
    await Promise.all(todo.map(async function (r) {
      var res;
      try { res = await S.api("/trainer/gateway?id=" + encodeURIComponent(r.id)); } catch (e) { res = { ok: false }; }
      var b = res && res.ok && res.data;
      S.keys[r.id] = b ? { at: Date.now(), active: !!b.active, expiresAt: b.expiresAt || "", endedByTrainer: !!b.endedByTrainer } : { at: Date.now(), fail: true };
    }));
  }
  function noteHTML() {
    return '<p class="note">Learners’ Ask chats stay private. You see how much they used, whether they were paused, and how many messages were flagged, never what they wrote.</p>' +
      '<p class="tr-err" id="ai-msg" role="status" aria-live="polite">' + esc(S.msg || "") + "</p>";
  }

  /* A reply holds one cohort, or everyone when it names no cohort; one with everyone covers any pick. */
  function covers(c) { return !!S.data && (S.scope === "__all" || S.scope === c); }
  async function load(force) {
    if (!S.api) return null;
    var c = cohortNow();
    if (!force && covers(c) && Date.now() - S.at < 60000) return S.data;
    if (S.loading) {
      if (!force) return S.loading;
      if (!S.next) S.next = S.loading.then(function () { S.next = null; return load(true); });
      return S.next;
    }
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
    // Once per pick, so a failed read doesn't loop.
    if (S.api && !covers(c) && !S.loading && S.tried !== c) load(false).then(renderRoster);
    S.el.innerHTML = rosterHTML(S.data, cohortNow(), S.data ? "" : S.err);
    S.el.querySelectorAll("[data-open]").forEach(function (b) {
      b.addEventListener("click", function () { if (S.opts && S.opts.open) S.opts.open(b.getAttribute("data-open"), b); });
    });
    // The last action's message survives the redraw that follows it.
    var say = function (t) { S.msg = t; var m = S.el.querySelector("#ai-msg"); if (m) m.textContent = t; };
    S.el.querySelectorAll("[data-ai-limit]").forEach(function (b) {
      b.addEventListener("click", function () { setLimit(b.getAttribute("data-ai-limit"), say, function () { return after(b.getAttribute("data-ai-limit")); }); });
    });
    S.el.querySelectorAll("[data-ai-endkey]").forEach(function (b) {
      b.addEventListener("click", function () { endKey(b.getAttribute("data-ai-endkey"), say, function () { delete S.keys[b.getAttribute("data-ai-endkey")]; renderRoster(); }); });
    });
    S.el.querySelectorAll("[data-ai-unpause]").forEach(function (b) {
      b.addEventListener("click", function () { unpause(b.getAttribute("data-ai-unpause"), say, function () { return after(b.getAttribute("data-ai-unpause")); }); });
    });
    lock();
    renderChart();
    var shown = ((S.data && S.data.metered && S.data.learners) || []).filter(function (r) { return r && HEX.test(String(r.id || "")) && (c === "__all" || !c || r.cohort === c); });
    if (shown.some(function (r) { var k = S.keys[r.id]; return !k || Date.now() - k.at > 60000; })) loadKeys(shown).then(renderRoster);
  }
  function readFor(c) {
    if (S.err) return "failed";
    if (covers(c)) return S.data.metered === false ? "off" : "ok";
    return S.data && !S.loading ? "failed" : "wait";
  }
  function uses(t) {
    if (!t) return false;
    var by = t.byFeature || {};
    return num(t.n) > 0 || num(t.usd) > 0 || Object.keys(by).some(function (k) { return num(by[k] && by[k].n) > 0 || num(by[k] && by[k].req) > 0; });
  }
  function anyUse(x) { return !!x && (uses(x.today) || (x.trend || []).some(uses)); }
  function used(l, ai) {
    var row = rowFor(l.id), t = S.tries[l.id], kinds = t && t.data && t.data.kinds;
    if (l.role === "practice") kinds = kinds || [];
    if (anyUse(row) || anyUse(ai) || injectionEvents(S.data, l.id).length || (row && flagCount(row, S.data)) || (kinds || []).some(function (k) { return num(k.used) > 0; })) return "yes";
    return ai && ai.metered && readFor(l.cohort) === "ok" && Array.isArray(kinds) ? "no" : "unknown";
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
  var ACTIONS = { "data-ai-limit": "limit", "data-ai-unpause": "unpause", "data-ai-endkey": "endkey", "data-try-add": "try" };
  function actionOf(b) { return Object.keys(ACTIONS).find(function (k) { return b && b.hasAttribute && b.hasAttribute(k); }); }
  function spotOf(b) { var k = actionOf(b); return k ? "[" + k + '="' + b.getAttribute(k) + '"]' : ""; }
  function lock() {
    [S.el, S.open && S.open.box].forEach(function (at) {
      if (!at) return;
      Object.keys(ACTIONS).forEach(function (k) {
        at.querySelectorAll("[" + k + "]").forEach(function (b) { b.disabled = !!S.sending[ACTIONS[k] + " " + (k === "data-try-add" ? S.open.l.id : b.getAttribute(k))]; });
      });
    });
    refocus();
  }
  function refocus() {
    var o = S.open, doc = o && o.box.ownerDocument, a = doc && doc.activeElement;
    if (!o || !o.spot || o.box.isConnected === false) return;
    if (a && a !== doc.body && a.tagName !== "DIALOG" && a.isConnected !== false && !a.disabled) { o.spot = ""; return; }
    var b = o.box.querySelector(o.spot);
    if (b && b.disabled) return;
    o.spot = "";
    (b || o.box).focus({ preventScroll: true });
  }
  async function once(what, id, run) {
    var key = what + " " + id, o = S.open;
    if (S.sending[key]) return;
    S.sending[key] = true;
    if (o && o.l.id === id) o.spot = spotOf(o.box.ownerDocument && o.box.ownerDocument.activeElement);
    lock();
    try { await run(); } finally { delete S.sending[key]; lock(); }
  }
  async function post(path, body) {
    var none = { ok: false, status: 0, data: null };
    try { return (await S.api(path, { method: "POST", body: JSON.stringify(body) })) || none; } catch (e) { return none; }
  }
  function unsure(what) { S.at = 0; return "This couldn’t be confirmed. Check " + what + " before you try again."; }
  async function after(id) {
    await load(true);
    renderRoster();
    if (S.open && S.open.l.id === id && S.open.refresh) S.open.refresh();
  }
  function setLimit(id, say, done) { return once("limit", id, function () { return sendLimit(id, say, done); }); }
  function endKey(id, say, done) { return once("endkey", id, function () { return sendEndKey(id, say, done); }); }
  function unpause(id, say, done) { return once("unpause", id, function () { return sendUnpause(id, say, done); }); }
  async function sendLimit(id, say, done) {
    if (typeof root.prompt !== "function") return;
    var v = root.prompt("Daily AI limit for " + nameFor(id) + ", in dollars. 0 turns their AI off. Leave it empty to go back to the default.");
    if (v == null) return;
    var p = parseLimit(v);
    if (!p.ok) { say("Enter a dollar amount like 0.50, or leave it empty for the default."); return; }
    say("Saving…");
    var r = await post("/trainer/burn/limit", { id: id, usd: p.usd });
    if (!r.ok) { say(r.status === 0 ? unsure("their limit") : r.status === 403 ? "You can only change learners in cohorts you train." : "The limit didn’t save. Nothing changed."); return; }
    say(r.data && typeof r.data.limit === "number" ? "Saved. " + nameFor(id) + "’s limit is " + usd(r.data.limit) + " a day." : "Saved. " + nameFor(id) + " is back on the default limit.");
    if (done) await done();
  }
  /* Their access code and progress stay as they are, and their next key is free. */
  async function sendEndKey(id, say, done) {
    if (typeof root.confirm === "function" && !root.confirm("End " + nameFor(id) + "’s model key now? Their apps stop working until they make a new key, which doesn’t count as a rotation.")) return;
    say("Ending…");
    var r = await post("/trainer/gateway/revoke", { id: id });
    if (!r.ok) { say(r.status === 0 ? unsure("their key") : r.status === 403 ? "You can only change learners in cohorts you train." : "The key didn’t end. Nothing changed."); return; }
    say("Ended. " + nameFor(id) + " can make a new key from their Model key page.");
    if (done) await done();
  }
  async function sendUnpause(id, say, done) {
    if (typeof root.confirm === "function" && !root.confirm("Unpause " + nameFor(id) + "’s AI? Over their daily limit, this gives them one more day’s allowance today.")) return;
    say("Saving…");
    var r = await post("/trainer/burn/unpause", { id: id }), row = rowFor(id);
    if (!r.ok) {
      say(r.data && r.data.error === "owner_only_over_limit" ? "They’re over their daily limit, so only the program owner can unpause them. Nothing changed." :
        r.status === 0 ? unsure("whether they’re paused") : r.status === 403 ? "You can only change learners in cohorts you train." : "Couldn’t unpause. Nothing changed.");
      return;
    }
    if (row) row.paused = null;
    say("Unpaused. Their AI tools work again.");
    if (done) await done();
  }

  function flagList(id) {
    return injectionEvents(S.data, id).map(function (e) {
      return { at: Date.parse(e.at) || 0, kind: "Injection try", where: e.feature === ASK_FEATURE ? "In Ask." : "In an AI tool on the site." };
    }).sort(function (a, b) { return b.at - a.at; });
  }
  var NO_FLAGS = { ok: "No flags.", wait: "Loading their AI flags…", failed: "Their AI flags couldn’t be read right now.", off: "The AI meter isn’t switched on, so there are no flags to show." };
  var MOST_EVENTS = 50;
  function noFlags(l, row, today) {
    var is = readFor(l.cohort), list = S.data && S.data.events;
    if (is !== "ok") return NO_FLAGS[is];
    if (today) return plural(today, "injection try", "injection tries") + " today.";
    return row && Array.isArray(list) && list.length < MOST_EVENTS ? NO_FLAGS.ok : "None listed. Older flags may not show here.";
  }
  function aiFlagsHTML(l) {
    var fl = flagList(l.id), week = Date.now() - 7 * 864e5, recent = fl.filter(function (f) { return f.at >= week; }).length;
    var row = rowFor(l.id), today = row && readFor(l.cohort) === "ok" ? flagCount(row, S.data) : 0, word = today > recent ? today + " today" : fl.length ? recent + " in 7 days" : "";
    return '<div class="ld-blk"><div class="wl-top"><h3>AI flags</h3>' + (word ? '<span class="wst" data-s="late">' + word + "</span>" : "") + "</div>" +
      (fl.length ? '<ul class="audit">' + fl.slice(0, 12).map(function (f) {
        return '<li><span class="num muted">' + esc(when(f.at)) + "</span><span><b>" + esc(f.kind) + "</b> " + esc(f.where) + "</span></li>";
      }).join("") + "</ul>" : '<p class="dk-muted">' + noFlags(l, row, today) + "</p>") +
      '<p class="dk-muted">You see when and where a message was flagged, never what it said.</p></div>';
  }
  function weekHTML(ai, l) {
    var row = rowFor(l.id), src = row && (row.trend || []).length ? row : { trend: ai.trend || [] };
    var list = src.trend.filter(function (d) { return d && d.date; }), split = list.some(function (d) { return d.byFeature; });
    if (!list.length) return '<div class="ld-blk"><h3>Last 7 days</h3><p class="dk-muted">No AI use yet.</p></div>';
    var pts = list.map(function (d) { return Object.assign({ date: d.date }, dayOf(src, d.date)); });
    var sum = function (k) { return pts.reduce(function (a, p) { return a + p[k]; }, 0); };
    var top = Math.max.apply(null, pts.map(function (p) { return p.lessonN + p.appN; }));
    var part = function (n, s) { return n ? '<i data-s="' + s + '" style="height:' + pct(n, top) + "%;--tone:var(--ai-s" + s + ')"></i>' : ""; };
    return '<div class="ld-blk ai-viz d7-card"><div class="wl-top"><h3>Last 7 days</h3>' + (split ? '<ul class="d7-key"><li style="--tone:var(--ai-s1)">Their own app <b class="num">' + sum("appN") + '</b></li><li style="--tone:var(--ai-s2)">Lessons <b class="num">' + sum("lessonN") + "</b></li></ul>" : "") + "</div>" +
      '<ol class="d7">' + pts.map(function (p) {
        return '<li><b class="num">' + (p.lessonN + p.appN) + '<span class="vh"> requests' + (split ? ", " + p.appN + " from their own app and " + p.lessonN + " on lessons" : "") + "</span></b>" +
          '<span class="d7-bar" aria-hidden="true">' + part(p.lessonN, 2) + part(p.appN, 1) + "</span>" +
          '<span><span aria-hidden="true">' + esc(shortDay(p.date)) + '</span><span class="vh">' + esc(dayWord(p.date)) + ", </span></span>" +
          '<span class="num muted">' + usd(p.lessonUsd + p.appUsd) + "</span></li>";
      }).join("") + "</ol>" +
      '<p class="dk-muted">Requests a day and what they cost' + (split ? "." : ", on lessons only. Their own app isn’t split out here.") + "</p></div>";
  }
  function aiTabHTML(ai, l) {
    if (!ai) return '<div class="ld-blk ai-wait"><h3>AI today</h3><p class="dk-muted">Loading their AI use…</p></div><div class="ld-blk ai-wait"><h3>Last 7 days</h3><p class="dk-muted">Loading…</p></div>' + aiFlagsHTML(l) + TRIES_SLOT;
    if (ai.fail) return '<div class="ld-blk"><h3>AI today</h3><p class="dk-muted">' + esc(ai.fail) + "</p></div>" + aiFlagsHTML(l) + TRIES_SLOT;
    if (!ai.metered) return '<div class="ld-blk"><h3>AI today</h3><p class="dk-muted">The AI meter isn’t switched on, so there’s no AI use to show.</p></div>' + TRIES_SLOT;
    var t = ai.today || {}, u = num(t.usd), lim = ai.limit == null ? null : num(ai.limit);
    var st = status({ today: t, paused: ai.paused, limit: lim }), tone = barTone(st);
    var ask = t.byFeature && t.byFeature[ASK_FEATURE] ? num(t.byFeature[ASK_FEATURE].n) : 0;
    var gw = (t.byFeature && t.byFeature[GW_FEATURE]) || {};
    var today = '<div class="ld-blk"><div class="wl-top"><h3>AI today</h3><span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span></div>" +
      '<div class="meter"><span><b class="num">' + usd(u) + "</b> " + (lim == null ? "" : '<span class="muted">of their ' + usd(lim) + " daily limit</span>") + '</span><span class="sp-bar"><i style="width:' + (lim == null ? 0 : pct(u, lim)) + "%" + (tone ? ";--pc:" + tone : "") + '"></i></span></div>' +
      '<dl class="kv"><div><dt>Requests</dt><dd class="num">' + num(t.n) + "</dd></div>" +
      '<div><dt>Ask requests</dt><dd class="num">' + ask + "</dd></div>" +
      '<div><dt>App spend (model key)</dt><dd class="num">' + appUsd(gw.usd) + "</dd></div>" +
      '<div><dt>App requests</dt><dd class="num">' + num(gw.req) + "</dd></div>" +
      '<div><dt>App answers</dt><dd class="num">' + num(gw.n) + "</dd></div>" +
      '<div><dt>App busiest minute</dt><dd class="num">' + num(gw.peak) + "</dd></div>" +
      "<div><dt>Resets</dt><dd>Midnight ET</dd></div></dl>" +
      '<div class="row-acts">' + (ai.paused ? '<button type="button" class="btn btn-quiet btn-sm" data-ai-unpause="' + esc(l.id) + '">Unpause</button>' : "") +
      '<button type="button" class="btn btn-quiet btn-sm" data-ai-limit="' + esc(l.id) + '">Set limit</button></div>' +
      '<p class="dk-muted" id="dk-ai-msg" role="status" aria-live="polite"></p></div>';
    return today + weekHTML(ai, l) + aiFlagsHTML(l) + TRIES_SLOT;
  }

  /* Adding a try only raises today's allowance: past attempts, scores and reports stay as they are. The block has
     its own slot, so the meter's redraws keep it. */
  var TRIES_SLOT = '<div class="ld-blk" id="dk-tries" aria-labelledby="dk-tries-h"></div>';
  var TRY_WORD = { iv: "AI interview", sd: "System design" }, TRY_LOW = { iv: "AI interview", sd: "system design" };
  function clock(iso) { var d = new Date(String(iso || "")); return isNaN(d) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
  function triesHTML(t, l) {
    var h = '<h3 id="dk-tries-h">Practice tries today</h3>';
    if (!t || (t.pending && !t.data)) return h + '<p class="dk-muted">Loading their tries…</p>';
    if (t.fail) return h + '<p class="dk-muted">' + esc(t.fail) + "</p>";
    var kinds = (t.data && t.data.kinds) || [];
    if (t.data && t.data.practice) return h + '<p class="dk-muted">Practice logins have no daily limit.</p>';
    if (!kinds.length) return h + '<p class="dk-muted">No tries to show.</p>';
    var rows = kinds.filter(function (k) { return TRY_WORD[k.kind]; }).map(function (k) {
      var word = TRY_WORD[k.kind];
      var nums = num(k.used) + " of " + num(k.allowed) + " used" + (num(k.extra) ? " (" + num(k.extra) + " added)" : "") + ", " + num(k.left) + " left";
      var act = k.canAdd ? '<button type="button" class="btn btn-quiet btn-sm" data-try-add="' + esc(k.kind) + '" aria-label="Add ' + (k.kind === "iv" ? "an " : "a ") + esc(TRY_LOW[k.kind]) + " try for " + esc(l.name) + '">Add a try</button>' :
        '<span class="dk-muted">Most for one day</span>';
      return '<li><span><b>' + esc(word) + '</b> <span class="tries-n">' + esc(nums) + "</span></span>" + act + "</li>";
    }).join("");
    var given = [];
    kinds.forEach(function (k) { (k.grants || []).forEach(function (g) { given.push(TRY_WORD[k.kind] + ", " + (g.by || "a trainer") + (clock(g.at) ? " at " + clock(g.at) : "")); }); });
    return h + '<ul class="tries">' + rows + "</ul>" +
      (given.length ? "<p>Added today: " + esc(given.join("; ")) + ".</p>" : "") +
      '<p class="dk-muted">Tries reset at midnight ET. Adding one keeps their past attempts and scores as they are.</p>' +
      '<p class="dk-muted" id="dk-tries-msg" role="status" aria-live="polite"></p>';
  }
  async function loadTries(id, force) {
    var c = S.tries[id];
    if (c && !force && (c.pending || Date.now() - c.at < 30000)) return c.wait || c;
    var landed, r, mine = S.tries[id] = { at: Date.now(), pending: true, data: c && c.data, wait: new Promise(function (ok) { landed = ok; }) };
    try { r = await S.api("/trainer/attempts?id=" + encodeURIComponent(id)); } catch (e) { r = { ok: false, status: 0 }; }
    var whole = r && r.ok && r.data && (r.data.practice || Array.isArray(r.data.kinds));
    if (S.tries[id] === mine) S.tries[id] = whole ? { at: Date.now(), data: r.data } :
      { at: Date.now(), fail: r && r.status === 403 ? "You can only see tries for learners in cohorts you train." : "Their tries didn’t load. Reopen this learner to try again." };
    landed(S.tries[id]);
    return S.tries[id];
  }
  function drawTries(box, l) {
    var slot = box && box.querySelector("#dk-tries");
    if (!slot) return;
    if (l.role === "practice") { slot.hidden = true; return; }    // practice logins have no daily cap
    paint(slot, triesHTML(S.tries[l.id], l));
    show("tries");
    slot.querySelectorAll("[data-try-add]").forEach(function (b) {
      b.addEventListener("click", function () { addTry(l, b.getAttribute("data-try-add")); });
    });
    lock();
  }
  function paint(at, html) {
    var a = at.ownerDocument && at.ownerDocument.activeElement;
    if (S.open && a && at.contains(a)) S.open.spot = spotOf(a) || S.open.spot;
    at.innerHTML = html;
  }
  var SAY_AT = { ai: "#dk-ai-msg", tries: "#dk-tries-msg" };
  function show(where) { var o = S.open, m = o && o.said[where] ? o.box.querySelector(SAY_AT[where]) : null; if (m) m.textContent = o.said[where]; }
  function sayIn(id, where) { return function (t) { if (S.open && S.open.l.id === id) { S.open.said[where] = t; show(where); } }; }
  function addTry(l, kind) { return once("try", l.id, function () { return sendTry(l, kind); }); }
  async function sendTry(l, kind) {
    var say = sayIn(l.id, "tries");
    say("Adding…");
    var r = await post("/trainer/attempts/grant", { id: l.id, kind: kind });
    if (!r.ok) {
      if (r.status === 0 && S.tries[l.id]) S.tries[l.id].at = 0;
      say(r.data && r.data.error === "grant_limit" ? "That’s the most extra tries for one day. Nothing changed." :
        r.status === 0 ? unsure("their tries") : r.status === 403 ? "You can only change learners in cohorts you train." : "The try wasn’t added. Nothing changed.");
      return;
    }
    var kinds = r.data && r.data.kinds, k = Array.isArray(kinds) ? kinds.find(function (x) { return x.kind === kind; }) : null;
    if (Array.isArray(kinds)) S.tries[l.id] = { at: Date.now(), data: r.data }; else await loadTries(l.id, true);
    say(k ? "Added. " + l.name + " has " + plural(num(k.left), (TRY_LOW[kind] || "") + " try", (TRY_LOW[kind] || "") + " tries") + " left today." : "Added.");
    if (S.open && S.open.l.id === l.id) drawTries(S.open.box, S.open.l);
  }
  function renderPanel(box, ai, l, refresh, onTries) {
    if (!box) return;
    if (!S.open || S.open.box !== box) S.open = { box: box, spot: "", said: {} };
    S.open.l = l; S.open.refresh = refresh;
    paint(box, aiTabHTML(ai, l));
    show("ai");
    drawTries(box, l);
    var tc = S.tries[l.id];
    if (S.api && l.role !== "practice" && (!tc || tc.pending || Date.now() - tc.at >= 30000)) loadTries(l.id, false).then(function () { drawTries(box, l); if (onTries) onTries(); });
    var lb = box.querySelector("[data-ai-limit]"), ub = box.querySelector("[data-ai-unpause]");
    var on = function (b, run) { if (b) b.addEventListener("click", function () { run(l.id, sayIn(l.id, "ai"), function () { return after(l.id); }); }); };
    on(lb, setLimit);
    on(ub, unpause);
    lock();
  }

  /* Lesson spend (today.usd) and app spend (byFeature["learner-gateway"]) are separate budgets, added here for the
     chart. Colors go in a fixed order by name, so neighbors stay easy to tell apart; past 8 lines the rest fold
     into "Everyone else". */
  var SLOTS = 8;
  var C = { el: null, opts: null, metric: "usd", focus: 6, geo: null, days: [], lines: [], ro: null };
  function lastDays(today) {                       // the meter's date is Eastern
    var p = String(today || "").split("-"), out = [];
    var base = p.length === 3 ? Date.UTC(+p[0], +p[1] - 1, +p[2]) : Date.now();
    for (var i = 6; i >= 0; i--) out.push(new Date(base - i * 864e5).toISOString().slice(0, 10));
    return out;
  }
  function dayOf(row, iso) {
    var d = (row.trend || []).find(function (t) { return t && t.date === iso; }) || {};
    var app = (d.byFeature && d.byFeature[GW_FEATURE]) || {};
    return { lessonUsd: num(d.usd), lessonN: num(d.n), appUsd: num(app.usd), appN: num(app.n) };
  }
  function chartLines(data, cohort) {
    var rows = ((data && data.learners) || []).filter(function (r) { return r && HEX.test(String(r.id || "")) && (cohort === "__all" || !cohort || r.cohort === cohort); });
    var days = lastDays(data && data.site && data.site.date);
    var lines = rows.map(function (r) { return { id: r.id, name: String(r.name || "Learner"), pts: days.map(function (d) { return dayOf(r, d); }) }; });
    if (lines.length > SLOTS) {
      var total = function (l) { return l.pts.reduce(function (a, p) { return a + p.lessonUsd + p.appUsd; }, 0); };
      lines.sort(function (a, b) { return total(b) - total(a); });
      var rest = lines.slice(SLOTS - 1);
      lines = lines.slice(0, SLOTS - 1);
      lines.push({ id: "", name: "Everyone else", other: true, pts: days.map(function (_, i) {
        return rest.reduce(function (a, l) { var p = l.pts[i]; return { lessonUsd: a.lessonUsd + p.lessonUsd, lessonN: a.lessonN + p.lessonN, appUsd: a.appUsd + p.appUsd, appN: a.appN + p.appN }; }, { lessonUsd: 0, lessonN: 0, appUsd: 0, appN: 0 });
      }) });
    }
    var named = lines.filter(function (l) { return !l.other; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    named.forEach(function (l, k) { l.slot = k + 1; });
    return { days: days, lines: lines };
  }
  function val(p) { return C.metric === "usd" ? p.lessonUsd + p.appUsd : p.lessonN + p.appN; }
  function fmtV(v) { return C.metric === "usd" ? usd(v) : String(Math.round(v)); }
  function stroke(l) { return l.other ? "var(--text-muted)" : "var(--ai-s" + l.slot + ")"; }
  function niceMax(m) { if (m <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  function shortDay(iso) { var p = String(iso).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-US", { weekday: "short" }); }

  function chartShell() {
    return '<div class="ai-head"><h2 class="sub-h" id="aic-h">AI use, last 7 days</h2>' +
      '<div class="switcher seg" role="group" aria-label="Show"><button type="button" aria-pressed="true" data-m="usd">Spend</button><button type="button" aria-pressed="false" data-m="n">Requests</button></div></div>' +
      '<p class="chart-sub" id="aic-sub">Each learner’s lessons and their own apps together, per day.</p>' +
      '<p class="muted" id="aic-note" hidden></p>' +
      '<div class="ai-chart" id="aic-box" tabindex="0" role="img" aria-labelledby="aic-h aic-sub" aria-describedby="aic-hint"><svg id="aic-svg" aria-hidden="true"></svg><div class="ai-tip" id="aic-tip" aria-hidden="true"></div></div>' +
      '<p class="vh" id="aic-hint">Use the left and right arrow keys to read each day.</p>' +
      '<ul class="ai-legend" id="aic-legend"></ul>' +
      '<p class="ai-more"><button type="button" class="linkish" id="aic-tbl-btn" aria-expanded="false" aria-controls="aic-tbl">See the numbers by day</button></p>' +
      '<div class="tbl-wrap" id="aic-tbl" hidden></div>' +
      '<div class="ai-site" id="aic-site" hidden></div>';
  }
  /* site is null for trainers who aren't owners. */
  function siteHTML(s) {
    if (!s || typeof s !== "object") return "";
    var bf = s.byFeature || {}, b = s.budgets || {};
    var meter = function (label, v, cap) {
      return "<div><span>" + label + ': <b class="num">' + usd(v) + "</b>" + (cap ? " of " + usd(cap) : "") + '</span><span class="sp-bar"><i style="width:' + pct(num(v), num(cap)) + '%"></i></span></div>';
    };
    return meter("Whole site, lessons", s.usd, s.ceiling) +
      meter("Learner apps", bf[GW_FEATURE] && bf[GW_FEATURE].usd, b.learnerApps) +
      meter("Trainer keys", bf[TK_FEATURE] && bf[TK_FEATURE].usd, b.trainerKeys);
  }
  function drawChart() {
    var el = C.el;
    if (!el) return;
    var box = el.querySelector("#aic-box"), svg = el.querySelector("#aic-svg");
    if (!box || !svg) return;
    var W = box.clientWidth;
    if (!W) return;                                 // the tab is hidden; the ResizeObserver draws it when shown
    var H = svg.clientHeight || 260, narrow = W < 520;
    var padL = 44, padR = narrow ? 76 : 116, padT = 12, padB = 26, n = C.days.length;
    var max = 0;
    C.lines.forEach(function (l) { l.pts.forEach(function (p) { max = Math.max(max, val(p)); }); });
    var top = niceMax(max * 1.1);
    var x = function (i) { return padL + i * (W - padL - padR) / (n - 1); };
    var y = function (v) { return padT + (H - padT - padB) * (1 - v / top); };
    C.geo = { x: x, y: y, W: W };
    var h = "";
    for (var t = 0; t <= 4; t++) {
      var v = top * t / 4, yy = y(v);
      h += '<line class="grid" x1="' + padL + '" x2="' + (W - padR + 8) + '" y1="' + yy + '" y2="' + yy + '"/>';
      h += '<text class="ax" x="' + (padL - 8) + '" y="' + (yy + 4) + '" text-anchor="end">' + (C.metric === "usd" ? "$" + v.toFixed(v < 1 && v > 0 ? 2 : 0) : Math.round(v)) + "</text>";
    }
    C.days.forEach(function (d, i) { h += '<text class="ax" x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(shortDay(d)) + "</text>"; });
    h += '<line class="xh" id="aic-xh" x1="0" x2="0" y1="' + padT + '" y2="' + (H - padB) + '" visibility="hidden"/>';
    var ends = [];
    C.lines.forEach(function (l) {
      h += '<polyline class="ln" points="' + l.pts.map(function (p, i) { return x(i) + "," + y(val(p)); }).join(" ") + '" stroke="' + stroke(l) + '"/>';
      ends.push({ l: l, y: y(val(l.pts[n - 1])) });
    });
    ends.sort(function (a, b) { return a.y - b.y; });
    ends.forEach(function (e, k) { e.ly = k === 0 ? e.y : Math.max(e.y, ends[k - 1].ly + 16); });
    // Names stay above the day row: when many lines end low, the stack moves up instead of off the chart.
    ends.forEach(function (e, k) { e.ly = Math.min(e.ly, H - padB - 6 - (ends.length - 1 - k) * 16); });
    ends.forEach(function (e) {
      h += '<circle class="dot" cx="' + x(n - 1) + '" cy="' + e.y + '" r="4" fill="' + stroke(e.l) + '"/>';
      h += '<text class="lbl" x="' + (x(n - 1) + 10) + '" y="' + (e.ly + 4) + '">' + esc(narrow ? e.l.name.split(" ")[0] : e.l.name) + "</text>";
    });
    h += '<g id="aic-hov"></g>';
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.innerHTML = h;
    if (box.classList.contains("hot")) showDay(C.focus);
  }
  function showDay(i) {
    var el = C.el, g = C.geo;
    if (!el || !g) return;
    C.focus = i;
    var xh = el.querySelector("#aic-xh"), hov = el.querySelector("#aic-hov"), tip = el.querySelector("#aic-tip"), xx = g.x(i);
    if (!xh || !hov || !tip) return;
    xh.setAttribute("x1", xx); xh.setAttribute("x2", xx); xh.setAttribute("visibility", "visible");
    hov.innerHTML = C.lines.map(function (l) { return '<circle class="dot" cx="' + xx + '" cy="' + g.y(val(l.pts[i])) + '" r="4.5" fill="' + stroke(l) + '"/>'; }).join("");
    var rows = C.lines.slice().sort(function (a, b) { return val(b.pts[i]) - val(a.pts[i]); }).map(function (l) {
      var p = l.pts[i], split = C.metric === "usd" ? "Lessons " + usd(p.lessonUsd) + ", apps " + usd(p.appUsd) : "Lessons " + p.lessonN + ", apps " + p.appN;
      return '<li><span class="sw" style="background:' + stroke(l) + '"></span><span>' + esc(l.name) + '</span><span class="num">' + fmtV(val(p)) + '</span><span class="split">' + split + "</span></li>";
    }).join("");
    tip.innerHTML = "<b>" + dayWord(C.days[i]) + "</b><ul>" + rows + "</ul>";
    var tw = tip.offsetWidth || 0, left = xx + 14;
    if (left + tw > g.W) left = xx - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.classList.add("on");
  }
  function hideDay() {
    var el = C.el;
    if (!el) return;
    var box = el.querySelector("#aic-box"), tip = el.querySelector("#aic-tip"), xh = el.querySelector("#aic-xh"), hov = el.querySelector("#aic-hov");
    if (box) box.classList.remove("hot");
    if (tip) tip.classList.remove("on");
    if (xh) xh.setAttribute("visibility", "hidden");
    if (hov) hov.innerHTML = "";
  }
  function legendHTML() {
    return C.lines.map(function (l) { return '<li><span class="sw" style="background:' + stroke(l) + '"></span>' + esc(l.name) + "</li>"; }).join("");
  }
  function tableHTML() {
    var head = '<thead><tr><th scope="col">Day</th>' + C.lines.map(function (l) { return '<th scope="col" class="num-r">' + esc(l.other ? l.name : l.name.split(" ")[0]) + "</th>"; }).join("") + "</tr></thead>";
    var body = C.days.map(function (d, i) { return { d: d, i: i }; }).reverse().map(function (o) {
      return '<tr><th scope="row">' + dayWord(o.d) + "</th>" + C.lines.map(function (l) { return '<td class="num-r">' + fmtV(val(l.pts[o.i])) + "</td>"; }).join("") + "</tr>";
    }).join("");
    return '<table class="rt"><caption class="vh">' + (C.metric === "usd" ? "Spend" : "Requests") + ", lessons and apps together, by day</caption>" + head + "<tbody>" + body + "</tbody></table>";
  }
  function renderChart() {
    var el = C.el;
    if (!el) return;
    if (!el.querySelector("#aic-box")) { el.innerHTML = chartShell(); wireChart(); }
    var box = el.querySelector("#aic-box"), note = el.querySelector("#aic-note");
    note.textContent = ""; note.hidden = true;
    var say = function (t) { note.textContent = t; note.hidden = false; };
    if (!S.data) { say(S.err || "Loading…"); C.lines = []; box.hidden = true; return; }
    if (!S.data.metered) { say("The AI meter isn’t switched on, so there’s no AI use to show."); box.hidden = true; return; }
    var cd = chartLines(S.data, cohortNow());
    C.days = cd.days; C.lines = cd.lines; C.focus = Math.min(C.focus, C.days.length - 1);
    box.hidden = !C.lines.length;
    if (!C.lines.length) say("No learners to show for this cohort.");
    el.querySelector("#aic-legend").innerHTML = C.lines.length > 1 ? legendHTML() : "";
    el.querySelector("#aic-tbl").innerHTML = C.lines.length ? tableHTML() : "";
    var site = el.querySelector("#aic-site"), sh = siteHTML(S.data.site);
    site.innerHTML = sh; site.hidden = !sh;
    drawChart();
  }
  function wireChart() {
    var el = C.el, box = el.querySelector("#aic-box");
    var nearest = function (clientX) {
      var r = box.getBoundingClientRect(), px = clientX - r.left, best = 0, bd = 1e9;
      C.days.forEach(function (_, i) { var d = Math.abs(C.geo.x(i) - px); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    box.addEventListener("pointermove", function (e) { if (!C.geo) return; box.classList.add("hot"); showDay(nearest(e.clientX)); });
    box.addEventListener("pointerdown", function (e) { if (!C.geo) return; box.classList.add("hot"); showDay(nearest(e.clientX)); });
    box.addEventListener("pointerleave", hideDay);
    box.addEventListener("focus", function () { box.classList.add("hot"); showDay(C.focus); });
    box.addEventListener("blur", hideDay);
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); showDay(Math.max(0, C.focus - 1)); }
      else if (e.key === "ArrowRight") { e.preventDefault(); showDay(Math.min(C.days.length - 1, C.focus + 1)); }
      else if (e.key === "Escape") hideDay();
    });
    el.querySelectorAll(".seg button").forEach(function (b) {
      b.addEventListener("click", function () {
        C.metric = b.getAttribute("data-m") === "n" ? "n" : "usd";
        el.querySelectorAll(".seg button").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
        el.querySelector("#aic-sub").textContent = C.metric === "usd" ? "Each learner’s lessons and their own apps together, per day." : "Requests from each learner’s lessons and their own apps together, per day.";
        renderChart();
      });
    });
    var tb = el.querySelector("#aic-tbl-btn");
    tb.addEventListener("click", function () {
      var t = el.querySelector("#aic-tbl"), open = t.hidden;
      t.hidden = !open; tb.setAttribute("aria-expanded", String(open));
      tb.textContent = open ? "Hide the numbers by day" : "See the numbers by day";
    });
    if (typeof root.ResizeObserver === "function") { C.ro = new root.ResizeObserver(function () { drawChart(); }); C.ro.observe(box); }
    else if (typeof root.addEventListener === "function") root.addEventListener("resize", drawChart);
  }

  var ALERT_WORD = { soft: "A learner near their limit", hard: "A learner paused at their limit", loop: "A learner paused for a loop", site80: "Site at 80%", site100: "Site at 100%", injection: "An injection try" };
  function lastAlert() {
    var e = ((S.data && S.data.events) || []).find(function (x) { return x && x.notify && ALERT_WORD[x.type]; });
    return e ? { what: ALERT_WORD[e.type], at: e.at } : null;
  }

  root.FDETrainerAI = {
    mountRoster: function (el, opts) { S.el = el; S.opts = opts || {}; S.api = S.api || S.opts.api; renderRoster(); return load(false).then(renderRoster); },
    mountChart: function (el, opts) { C.el = el; if (!S.opts) S.opts = opts || {}; S.api = S.api || (opts && opts.api); renderChart(); return load(false).then(renderChart); },
    renderChart: renderChart,
    drawChart: drawChart,
    use: function (api) { S.api = api; },
    load: load,
    renderRoster: renderRoster,
    renderPanel: renderPanel,
    row: rowFor,
    used: used,
    lastAlert: lastAlert,
    _test: { endKey: endKey, triesHTML: triesHTML, addTry: addTry, loadTries: loadTries, state: S, chart: C, chartLines: chartLines, lastDays: lastDays, siteHTML: siteHTML, keyWord: keyWord, rosterHTML: rosterHTML, aiTabHTML: aiTabHTML, status: status, flagList: flagList, flagCount: flagCount, parseLimit: parseLimit, lastAlert: lastAlert, ASK_FEATURE: ASK_FEATURE }
  };
})(typeof window !== "undefined" ? window : globalThis);
