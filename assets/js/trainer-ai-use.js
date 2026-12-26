/* The desk's Usage tab, and the AI use in the learner panel.
   GET /trainer/burn { metered, site (owners only: date, usd, ceiling, byFeature, budgets), learners: [{ id, name, cohort,
   today: { usd, n, byFeature, flags }, trend: [{ date, usd, n, byFeature }], paused, limit, uncapped }], me,
   events: [{ type, at, learnerId, feature }] }
   GET /trainer/gateway?id= { active, expiresAt, endedByTrainer }, never the key
   GET /trainer/attempts?id= { date, practice, kinds: [{ kind: "iv"|"sd", base, extra, allowed, used, left, canAdd,
   grants: [{ at, by }] }] }
   Learners' Ask chats stay private: nothing here reads or shows what anyone wrote. */
(function (root) {
  "use strict";

  /* at: when the meter was last read, 0 to read it again at the next look. read: the time of the numbers on screen.
     ask: the one open question. sending: writes with no answer yet. risk: writes that got no clear answer, so a repeat could do it twice. */
  var S = { api: null, data: null, at: 0, read: 0, err: "", el: null, top: null, opts: null, live: false, loading: null, scope: "", tried: "", keys: {}, tries: {}, next: null, sending: {}, open: null,
    ask: null, risk: {}, said: {}, table: null, many: false, pick: "" };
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
  // App calls cost fractions of a cent, so spend under a cent shows instead of "$0.00".
  function spent(v) { var n = num(v); return n > 0 && n < 0.01 ? (n < 0.001 ? "under $0.001" : "$" + n.toFixed(3)) : usd(n); }
  function appReq(gw) { var r = num(gw.req), a = num(gw.n); return plural(r, "request", "requests") + (r > a ? ", " + a + " answered" : ""); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function pct(a, b) { return b > 0 ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : (a > 0 ? 100 : 0); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function when(v) {
    var d = typeof v === "number" ? new Date(v) : new Date(String(v || ""));
    if (isNaN(d)) return "";
    return d.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
  }
  function dayWord(iso, how) {
    var p = String(iso || "").split("-");
    if (p.length !== 3) return esc(iso);
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-US", how || { weekday: "short", month: "short", day: "numeric" });
  }
  function shortDay(iso) { return dayWord(iso, { weekday: "short" }); }

  function status(row) {
    var u = num(row.today && row.today.usd), lim = num(row.limit);
    if (row.paused) return { is: "paused", on: "off", w: PAUSE_WORD[row.paused.reason] || "Paused" };
    if (row.uncapped) return { is: "on", on: "on", w: "No limit" };
    if (row.limit != null && lim === 0) return { is: "zero", on: "off", w: "AI off" };
    if (lim > 0 && u >= lim * 0.8) return { is: "near", on: "watch", w: "Near limit" };
    return { is: "on", on: "on", w: "On" };
  }
  function barTone(st) { return st.on === "off" ? "var(--fault)" : st.on === "watch" ? "var(--degraded)" : ""; }
  function barHTML(part, st) {
    var tone = st ? barTone(st) : "";
    return '<span class="sp-bar"><i style="width:' + part + "%" + (tone ? ";--pc:" + tone : "") + '"></i></span>';
  }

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

  /* ---------- What is known about the cohort in the bar ---------- */
  function everyone(c) { return !c || c === "__all"; }
  function rowsOf(data, c) {
    return ((data && data.learners) || []).filter(function (r) { return r && HEX.test(String(r.id || "")) && (everyone(c) || r.cohort === c); });
  }
  /* is: wait, failed, off, empty or ok. old: the last read failed and these are the numbers from the one before. */
  function viewOf(c) {
    var failed = !!S.err && S.tried === c;
    if (!covers(c)) return { is: failed ? "failed" : "wait", rows: [] };
    var rows = S.data.metered ? rowsOf(S.data, c) : [];
    return { is: !S.data.metered ? "off" : rows.length ? "ok" : "empty", rows: rows, old: failed };
  }
  // Only owners get the meter's own date. Its day is Eastern, wherever the trainer is.
  function dayNow(data) {
    if (data && data.site && data.site.date) return data.site.date;
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(S.read || Date.now()));
  }

  /* ---------- The table ---------- */
  var RANK = { paused: 0, near: 1 };
  function rankOf(r) { var k = RANK[status(r).is]; return k == null ? 2 : k; }
  function byName(a, b) { return String(a.name || "").localeCompare(String(b.name || "")); }
  function sorted(rows) { return rows.slice().sort(function (a, b) { return rankOf(a) - rankOf(b) || byName(a, b); }); }

  function keyWord(k) {
    if (!k || (k.pending && k.active == null && !k.fail)) return '<span class="bone" data-n="s"></span><span class="vh">Loading</span>';
    if (k.fail) return '<span class="muted">Not read</span>';
    if (k.active) return '<span class="wst" data-on="on">Works until ' + esc(shortWhen(k.expiresAt)) + "</span>";
    if (k.endedByTrainer) return '<span class="wst" data-on="off">Ended by a trainer</span>';
    return '<span class="muted">None</span>';
  }
  function shortWhen(iso) { var d = new Date(String(iso || "")); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { weekday: "short" }); }

  var COLS = [
    { head: "Learner", html: function (r, data, many) { return '<button type="button" class="linkish rname" data-open="' + esc(r.id) + '">' + esc(r.name) + "</button>" + (many && r.cohort ? '<span class="rco">' + esc(r.cohort) + "</span>" : ""); } },
    { head: "Lessons", html: function (r) {
      var t = r.today || {}, u = num(t.usd), lim = num(r.limit);
      return '<span class="num">' + spent(u) + (r.uncapped ? "" : " of " + usd(lim)) + "</span>" + (r.uncapped ? "" : barHTML(pct(u, lim), status(r))) + '<span class="us-sub num">' + plural(num(t.n), "request", "requests") + "</span>";
    } },
    { head: "Their apps", html: function (r) {
      var gw = (r.today && r.today.byFeature && r.today.byFeature[GW_FEATURE]) || {};
      if (!num(gw.req) && !num(gw.n) && !num(gw.usd)) return '<span class="muted">Not today</span>';
      return '<span class="num">' + spent(gw.usd) + '</span><span class="us-sub num">' + appReq(gw) + (num(gw.peak) ? ", busiest minute " + num(gw.peak) : "") + "</span>";
    } },
    { head: "Status", html: function (r) { var st = status(r); return '<span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span>"; } },
    { head: "Model key", html: function (r) { return keyWord(S.keys[r.id]); } },
    { head: "Flags", num: true, html: function (r, data) { var f = flagCount(r, data); return f ? '<span class="wst" data-s="late">' + plural(f, "injection try", "injection tries") + "</span>" : "0"; } }
  ];
  function openersOf(r) {
    var k = S.keys[r.id];
    return [r.paused ? "unpause" : "limit"].concat(k && k.active ? ["endkey"] : []);
  }
  function openerHTML(what, r) {
    var act = ACTS[what];
    return '<button type="button" class="btn btn-quiet btn-sm" aria-label="' + act.opener + " for " + esc(r.name) + '" ' + act.attr + '="' + esc(r.id) + '">' + act.opener + "</button>";
  }
  function cellHTML(col, i, inner) {
    var tag = i ? "td" : "th";
    return "<" + tag + (i ? ' data-l="' + col.head + '"' : ' scope="row"') + (col.num ? ' class="num-r"' : "") + ">" + inner + "</" + tag + ">";
  }
  function rowHTML(r, data, many) {
    return '<tbody data-us-row="' + esc(r.id) + '"><tr>' + COLS.map(function (col, i) { return cellHTML(col, i, col.html(r, data, many)); }).join("") +
      '<td class="us-acts">' + openersOf(r).map(function (what) { return openerHTML(what, r); }).join("") + "</td></tr></tbody>";
  }
  function headHTML() {
    return "<thead><tr>" + COLS.map(function (col) { return '<th scope="col"' + (col.num ? ' class="num-r"' : "") + ">" + col.head + "</th>"; }).join("") + '<th scope="col"><span class="vh">Actions</span></th></tr></thead>';
  }
  /* The whole table as text. A redraw changes only the cells that differ (drawTable). */
  function rosterHTML(data, cohort) {
    var many = everyone(cohort);
    return '<table class="rt us-tbl"><caption class="vh">AI use today, by learner</caption>' + headHTML() + sorted(rowsOf(data, cohort)).map(function (r) { return rowHTML(r, data, many); }).join("") + "</table>";
  }
  function waitTableHTML() {
    var bone = '<span class="bone" data-n="s"></span>';
    var row = "<tr>" + COLS.map(function (col, i) { return cellHTML(col, i, i === 1 ? '<span class="num">' + bone + "</span>" + barHTML(0) + '<span class="us-sub">' + bone + "</span>" : bone); }).join("") + '<td class="us-acts"><span class="bone us-b-btn"></span></td></tr>';
    return '<table class="rt us-tbl" aria-busy="true"><caption class="vh">AI use today, loading</caption>' + headHTML() + "<tbody>" + row + "</tbody><tbody>" + row + "</tbody><tbody>" + row + "</tbody><tbody>" + row + "</tbody></table>";
  }

  function active() { var at = S.el || (S.open && S.open.box), doc = at && at.ownerDocument; return (doc && doc.activeElement) || null; }
  function lost() { var a = active(); return !a || a === a.ownerDocument.body || a.tagName === "DIALOG" || a.isConnected === false || !!a.disabled; }

  function drawTable(v, c) {
    var el = S.el;
    el.hidden = v.is !== "ok" && v.is !== "wait";
    if (v.is !== "ok") { S.table = null; el.innerHTML = v.is === "wait" ? waitTableHTML() : ""; return; }
    var many = everyone(c), live = S.table && S.many === many;
    if (!live) {
      S.many = many;
      el.innerHTML = rosterHTML(S.data, c);
      var table = el.querySelector("table");
      if (!table) return;
      S.table = { node: table, rows: {} };
      table.querySelectorAll("[data-us-row]").forEach(keep);
      table.addEventListener("click", pressed);
      table.addEventListener("keydown", held);
    }
    var t = S.table, shown = {};
    v.rows.forEach(function (r) {
      shown[r.id] = true;
      if (!t.rows[r.id]) {
        var made = el.ownerDocument.createElement("table");
        made.innerHTML = rowHTML(r, S.data, many);
        t.node.appendChild(keep(made.querySelector("tbody")).node);
      }
      drawRow(r);
    });
    Object.keys(t.rows).forEach(function (id) { if (!shown[id]) { t.rows[id].node.remove(); delete t.rows[id]; } });
    // Rows keep their places while someone is working in them.
    if (t.node.contains(active()) || (S.ask && S.ask.at === "table")) return;
    var now = Array.from(t.node.querySelectorAll("[data-us-row]")), want = sorted(v.rows).map(function (r) { return t.rows[r.id].node; });
    if (want.some(function (n, i) { return n !== now[i]; })) want.forEach(function (n) { t.node.appendChild(n); });
  }
  function keep(node) {
    var cells = Array.from(node.querySelectorAll("td, th"));
    return S.table.rows[node.getAttribute("data-us-row")] = { node: node, cells: cells.slice(0, COLS.length), was: [], acts: cells[COLS.length], more: null };
  }
  function drawRow(r) {
    var t = S.table && S.table.rows[r.id];
    if (!t) return;
    COLS.forEach(function (col, i) {
      var h = col.html(r, S.data, S.many);
      if (t.was[i] !== h) { if (t.was[i] != null) t.cells[i].innerHTML = h; t.was[i] = h; }
    });
    var want = openersOf(r), had = t.acts.contains(active());
    Array.from(t.acts.children).forEach(function (b) { if (want.indexOf(actionOf(b)) < 0) b.remove(); });
    want.forEach(function (what, i) {
      if (t.acts.querySelector("[" + ACTS[what].attr + "]")) return;
      var made = t.acts.ownerDocument.createElement("div");
      made.innerHTML = openerHTML(what, r);
      t.acts.insertBefore(made.children[0], t.acts.children[i] || null);
    });
    if (had && lost()) t.acts.children[0].focus({ preventScroll: true });
    drawMore(r.id);
  }
  /* Under a learner's row: the open question, or what came of the last one. */
  function drawMore(id) {
    var t = S.table && S.table.rows[id], a = S.ask, mine = a && a.at === "table" && a.id === id, said = S.said[id];
    if (!t) return;
    if (!mine && !said) { if (t.more) { t.more.node.remove(); t.more = null; } return; }
    if (!t.more) {
      var tr = t.node.ownerDocument.createElement("tr");
      tr.className = "us-more";
      tr.innerHTML = '<td colspan="' + (COLS.length + 1) + '"><div class="us-slot"></div><p class="us-said" role="status"></p></td>';
      t.node.appendChild(tr);
      t.more = { node: tr, slot: tr.querySelector(".us-slot"), said: tr.querySelector(".us-said") };
    }
    if (mine && a.node.parentNode !== t.more.slot) t.more.slot.appendChild(a.node);
    tell(t.more.said, said);
  }
  function tell(p, said) {
    var t = said ? said.t : "";
    if (p.textContent !== t) p.textContent = t;
    p.toggleAttribute("data-bad", !!(said && said.bad));
  }

  /* ---------- The line on top ---------- */
  function lineHTML(v) {
    var pair = function (label, value) { return "<div><dt>" + label + '</dt><dd class="num">' + value + "</dd></div>"; };
    var bone = '<span class="bone" data-n="s"></span>', heads = ["Lessons today", "Their apps today", "Paused", "Near their limit"];
    var day = "<h2>" + dayWord(dayNow(S.data), { weekday: "long", month: "short", day: "numeric" }) + "</h2>";
    if (v.is === "wait") return day + '<p class="vh">Loading AI use</p><dl aria-hidden="true">' + heads.map(function (h) { return pair(h, bone); }).join("") + "</dl>";
    if (v.is !== "ok") return "";
    var sum = function (of) { return v.rows.reduce(function (a, r) { return a + num(of(r.today || {})); }, 0); };
    var count = function (is) { return v.rows.filter(function (r) { return status(r).is === is; }).length; };
    var got = [spent(sum(function (t) { return t.usd; })), spent(sum(function (t) { return t.byFeature && t.byFeature[GW_FEATURE] && t.byFeature[GW_FEATURE].usd; })), count("paused"), count("near")];
    return day + "<dl>" + heads.map(function (h, i) { return pair(h, got[i]); }).join("") + "</dl>";
  }
  function failHTML(words) { return "<p>" + esc(words) + '</p><button type="button" class="btn btn-quiet" data-us-again>Try again</button>'; }
  function put(at, html) { if (at && at.usHtml !== html) { at.usHtml = html; at.innerHTML = html; } }
  function drawTop(v) {
    var top = S.top;
    if (!top) return;
    if (!top.querySelector(".us-line")) {
      top.innerHTML = '<div class="us-line"></div><div class="us-fail" role="status"></div><p class="us-said" role="status"></p>';
      top.addEventListener("click", again);
    }
    put(top.querySelector(".us-line"), lineHTML(v));
    put(top.querySelector(".us-fail"), v.old ? failHTML(S.err + " These numbers were read " + when(S.read) + ".") : "");
    tell(top.querySelector(".us-said"), S.said[""]);
  }
  async function again(e) {
    if (!e.target.closest("[data-us-again]") || S.loading) return;
    await load(true);
    var h = C.el && C.el.querySelector("#aic-h");
    if (h && lost()) h.focus({ preventScroll: true });
  }

  /* ---------- Reading ---------- */
  function keyDue(r) { var k = S.keys[r.id]; return !k || Date.now() - k.at > 60000; }
  /* Active, its end date, or ended by a trainer; never the key itself. Marked first, so a second draw while a read is out doesn't read it again. */
  async function readKey(id) {
    var res, mine = S.keys[id] = Object.assign({}, S.keys[id], { at: Date.now(), pending: true });
    try { res = await S.api("/trainer/gateway?id=" + encodeURIComponent(id)); } catch (e) { res = { ok: false }; }
    if (S.keys[id] !== mine) return;
    var b = res && res.ok && res.data, row = rowFor(id);
    S.keys[id] = b ? { at: Date.now(), active: !!b.active, expiresAt: b.expiresAt || "", endedByTrainer: !!b.endedByTrainer } : { at: Date.now(), fail: true, active: mine.active };
    if (row) { settle(); drawRow(row); lock(); }
  }
  var KEY_MAX = 40;
  async function loadKeys() {
    var due = viewOf(cohortNow()).rows.filter(keyDue).slice(0, KEY_MAX);
    if (!S.api || !due.length) return;
    await Promise.all(due.map(function (r) { return readKey(r.id); }));
    loadKeys();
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
    if (S.tried !== c) S.err = "";
    S.tried = c;
    S.loading = (async function () {
      var r;
      try { r = await S.api("/trainer/burn" + (everyone(c) ? "" : "?cohort=" + encodeURIComponent(c))); } catch (e) { r = { ok: false, status: 0 }; }
      if (r.ok && r.data) { S.data = r.data; S.scope = r.data.cohort || "__all"; S.err = ""; S.at = S.read = Date.now(); }
      else S.err = r.status === 403 ? "Your trainer session has expired. Sign in again to see AI use." : "AI use can’t be read right now.";
      S.loading = null;
      if (typeof root.dispatchEvent === "function" && typeof root.CustomEvent === "function") root.dispatchEvent(new root.CustomEvent("fde:burn"));
      renderRoster();
      return S.data;
    })();
    lock();
    return S.loading;
  }

  function cohortNow() { return S.opts && S.opts.cohort ? S.opts.cohort() : "__all"; }
  function renderRoster() {
    if (!S.el) return;
    var c = cohortNow();
    if (S.pick !== c) {
      S.pick = c; S.table = null; S.said = {};
      if (S.ask && S.ask.at === "table") shut(S.ask);
    }
    // Once per pick, so a failed read doesn't loop.
    if (S.live && S.api && !covers(c) && !S.loading && S.tried !== c) load(false);
    var v = viewOf(c);
    settle();
    drawTop(v);
    drawTable(v, c);
    renderChart();
    lock();
    if (S.live) loadKeys();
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

  /* ---------- Set limit, Unpause, End key, and Add a try ----------
     what: a key of ACTS. at: "table" or "panel". Only a 4xx proves that nothing changed. After any other failure the page
     reads again and says what the read shows; where a repeat could do harm, the next question names it. */
  function meterOf(a) { var ai = a.at === "panel" && S.open && S.open.l.id === a.id && S.open.ai; return (ai && ai.metered && ai) || rowFor(a.id) || {}; }
  function kindOf(a) { var t = S.tries[a.id]; return ((t && t.data && t.data.kinds) || []).find(function (k) { return k.kind === a.kind; }) || {}; }
  function triesWord(k) { return num(k.used) + " of " + num(k.allowed) + " used" + (num(k.extra) ? " (" + num(k.extra) + " added)" : "") + ", " + num(k.left) + " left"; }
  function readMeter(a) { return after(a.id).then(function () { return !S.err && !!rowFor(a.id); }); }
  var ACTS = {
    limit: {
      attr: "data-ai-limit", path: "/trainer/burn/limit", opener: "Set limit", go: "Save", busy: "Saving…", no: "The limit didn’t save.", look: "their limit", safe: " Saving the same limit twice does no harm.",
      ask: function (a) { return "Daily AI limit for " + a.name + ", in dollars. 0 turns their AI off."; },
      done: function (a, r) {
        var now = r.data && r.data.limit, row = rowFor(a.id);
        if (row && typeof now === "number") row.limit = now;
        return typeof now === "number" ? "Saved. " + a.name + "’s limit is " + usd(now) + " a day." : "Saved. " + a.name + " is back on the default limit.";
      },
      open: function () { return true; },
      read: readMeter,
      was: function (a) { return meterOf(a).limit; },
      shows: function (a) {
        var now = meterOf(a).limit;
        return { yes: a.sent === null ? now !== a.was : now === a.sent, t: now == null ? "They have no limit now." : "Their limit reads " + usd(now) + " a day now." };
      }
    },
    unpause: {
      attr: "data-ai-unpause", path: "/trainer/burn/unpause", opener: "Unpause", go: "Unpause", again: "Unpause again anyway", busy: "Saving…", no: "They weren’t unpaused.", look: "whether they’re paused",
      ask: function (a) { return "Unpause " + a.name + "’s AI? Over their daily limit, this gives them one more day’s allowance today."; },
      risk: function (a) { return "Unpause " + a.name + "’s AI again? If the first one went through, this can give them a second extra day’s allowance today."; },
      done: function (a) { var row = rowFor(a.id); if (row) row.paused = null; return "Unpaused. Their AI tools work again."; },
      open: function (a) { return !!meterOf(a).paused; },
      read: readMeter,
      shows: function (a) { var on = !!meterOf(a).paused; return { yes: !on, t: a.name + (on ? " still shows as paused." : " isn’t paused now.") }; }
    },
    endkey: {
      attr: "data-ai-endkey", path: "/trainer/gateway/revoke", opener: "End key", go: "End key", again: "End their key again anyway", busy: "Ending…", no: "The key didn’t end.", look: "their key",
      ask: function (a) { return "End " + a.name + "’s model key now? Their apps stop working until they make a new key, which doesn’t count as a rotation."; },
      risk: function (a) { return "End " + a.name + "’s model key again? If the first one went through, this ends any new key they’ve made since."; },
      done: function (a) { return "Ended. " + a.name + " can make a new key from their Model key page."; },
      open: function (a) { return !!(S.keys[a.id] && S.keys[a.id].active); },
      read: function (a) { return readKey(a.id).then(function () { return !S.keys[a.id].fail; }); },
      shows: function (a) { var on = !!(S.keys[a.id] && S.keys[a.id].active); return { yes: !on, t: on ? "Their key still works." : a.name + " has no working key now." }; }
    },
    try: {
      attr: "data-try-add", path: "/trainer/attempts/grant", go: "Add a try", again: "Add another anyway", busy: "Adding…", no: "The try wasn’t added.", look: "their tries",
      risk: function (a) { return "Add another " + TRY_LOW[a.kind] + " try for " + a.name + "? If the first one went through, this adds a second."; },
      done: function (a, r) {
        var kinds = r.data && r.data.kinds;
        if (Array.isArray(kinds)) S.tries[a.id] = { at: Date.now(), data: r.data };
        a.fresh = Array.isArray(kinds);
        var k = kindOf(a);
        return a.fresh && k.kind ? "Added. " + a.name + " has " + plural(num(k.left), TRY_LOW[a.kind] + " try", TRY_LOW[a.kind] + " tries") + " left today." : "Added.";
      },
      open: function (a) { return !!S.risk[riskOf(a)] && !!kindOf(a).canAdd; },
      read: function (a) {
        return (a.fresh ? Promise.resolve() : loadTries(a.id, true)).then(function () {
          if (S.open && S.open.l.id === a.id) drawTries(S.open.box, S.open.l);
          return !S.tries[a.id].fail && !S.tries[a.id].missed;
        });
      },
      was: function (a) { return num(kindOf(a).extra); },
      shows: function (a) { var k = kindOf(a); return { yes: num(k.extra) > a.was, t: TRY_WORD[a.kind] + " reads " + triesWord(k) + " now." }; }
    }
  };
  // Each answer about tries replaces both counts, so they go one at a time.
  function lockOf(a) { return a.what + " " + a.id; }
  function riskOf(a) { return lockOf(a) + (a.kind ? " " + a.kind : ""); }

  /* Dollars a day; 0 turns their AI off. */
  function parseLimit(v) {
    var s = String(v == null ? "" : v).trim().replace(/^\$/, "");
    if (!s) return { ok: true, usd: null };
    var n = Number(s), cents = Math.round(n * 100) / 100;
    return isFinite(n) && n >= 0 && (cents > 0 || n === 0) ? { ok: true, usd: cents } : { ok: false };
  }
  function whyNot(a, r) {
    var act = ACTS[a.what], err = r.data && r.data.error, still = S.risk[riskOf(a)] ? " This second try changed nothing." : " Nothing changed.";
    return (err === "owner_only_over_limit" ? "They’re over their daily limit, so only the program owner can unpause them." :
      err === "grant_limit" ? "That’s the most extra tries for one day." :
      r.status === 401 ? "Your trainer session has expired. Sign in again." :
      r.status === 403 ? "You can only change learners in cohorts you train." : act.no + " The service refused it (error " + r.status + ").") + still;
  }
  function say(a, t, bad) {
    var said = { t: t, bad: !!bad };
    if (a.at === "panel" && panelHas(a.id)) { S.open.said[a.what === "try" ? "tries" : "ai"] = said; show(); return; }
    if (a.what === "try") return;
    var on = S.table && S.table.rows[a.id];
    S.said[on ? a.id : ""] = on ? said : { t: a.name + ". " + t, bad: said.bad };
    if (on) drawMore(a.id); else if (S.top) drawTop(viewOf(cohortNow()));
  }
  async function post(path, body) {
    var none = { ok: false, status: 0, data: null };
    try { return (await S.api(path, { method: "POST", body: JSON.stringify(body) })) || none; } catch (e) { return none; }
  }
  async function after(id) {
    await load(true);
    if (S.open && S.open.l.id === id && S.open.refresh) S.open.refresh();
  }
  /* body: what to send besides the id. */
  async function send(a, body) {
    var act = ACTS[a.what], risk = riskOf(a), o = S.open;
    S.sending[lockOf(a)] = true;
    a.was = act.was ? act.was(a) : null;
    a.sent = body.usd;
    if (o && a.at === "panel" && !a.node) o.spot = spotOf(active());
    lock();
    say(a, act.busy);
    var r = await post(act.path, Object.assign({ id: a.id }, body)), done = false;
    if (r.ok) {
      delete S.risk[risk];
      say(a, act.done(a, r));
      await act.read(a);
      done = true;
    } else if (r.status >= 400 && r.status < 500) say(a, whyNot(a, r), true);
    else {
      say(a, "This couldn’t be confirmed. Reading " + act.look + " again…", true);
      var got = await act.read(a), now = act.shows(a);
      done = got && now.yes;
      if (done) delete S.risk[risk]; else { if (act.again) S.risk[risk] = a; S.at = 0; if (a.kind) S.tries[a.id].at = 0; }
      say(a, done ? "This couldn’t be confirmed at first. " + now.t : (got ? "This couldn’t be confirmed. " + now.t : "This couldn’t be confirmed, and " + act.look + " couldn’t be read.") + " Check it before you try again." + (act.safe || ""), true);
    }
    delete S.sending[lockOf(a)];
    if (S.ask === a && (done || !act.open(a))) shut(a, true);
    else if (S.ask === a && S.risk[risk]) fill(a);
    lock();
  }
  function known(a) {
    var k = S.keys[a.id];
    return a.what === "try" ? !!kindOf(a).kind : a.what === "endkey" ? !!k && !k.pending && !k.fail : "limit" in meterOf(a);
  }
  /* A later read can answer what a write could not. */
  function settle() {
    Object.keys(S.risk).forEach(function (k) {
      var a = S.risk[k];
      if (!S.sending[lockOf(a)] && known(a) && ACTS[a.what].shows(a).yes) delete S.risk[k];
    });
    var a = S.ask;
    if (a && !S.sending[lockOf(a)] && !ACTS[a.what].open(a)) shut(a, true);
  }

  /* The question itself is one node that is only ever moved, so a redraw keeps what is typed in it. */
  function openAsk(a) {
    if (S.ask) shut(S.ask);
    if (a.at === "table") { var was = S.said; S.said = {}; Object.keys(was).forEach(function (id) { if (id) drawMore(id); }); if (S.top) drawTop(viewOf(cohortNow())); }
    else { S.open.said[a.what === "try" ? "tries" : "ai"] = null; show(); }
    a.node = (S.el || S.open.box).ownerDocument.createElement("div");
    a.node.className = "us-ask";
    a.node.setAttribute("role", "group");
    a.node.setAttribute("aria-labelledby", "us-q");
    a.node.addEventListener("click", answered);
    a.node.addEventListener("keydown", typed);
    S.ask = a;
    place();
    fill(a, true);
    lock();
    if (S.risk[riskOf(a)] && a.what === "unpause") load(false);
  }
  function fill(a, fresh) {
    var act = ACTS[a.what], risk = !!S.risk[riskOf(a)], had = fresh || a.node.contains(active()) || lost();
    var b = function (does, word) { return '<button type="button" class="btn btn-quiet" data-us="' + does + '">' + word + "</button>"; };
    a.go = risk ? act.again : act.go;
    a.node.innerHTML = (a.what === "limit" ? '<label for="us-lim" id="us-q">' + esc(act.ask(a)) + '</label><div class="us-field"><span aria-hidden="true">$</span><input id="us-lim" type="text" inputmode="decimal" autocomplete="off"></div>' :
      '<p id="us-q">' + esc(risk ? act.risk(a) : act.ask(a)) + "</p>") +
      '<div class="us-btns">' + b("no", "Cancel") + (a.what === "limit" ? b("default", "Use the default") : "") + b("go", a.go) + "</div>";
    var box = a.node.querySelector("input"), now = meterOf(a);
    if (box) box.value = now.limit == null || now.uncapped ? "" : num(now.limit).toFixed(2);
    if (!had) return;
    (box || a.node.querySelector('[data-us="no"]')).focus({ preventScroll: true });
    if (box) box.setSelectionRange(0, box.value.length);
    if (a.node.scrollIntoView) a.node.scrollIntoView({ block: "nearest" });
  }
  function place() {
    var a = S.ask;
    if (!a || !a.node) return;
    if (a.at === "table") { drawMore(a.id); return; }
    var slot = S.open && S.open.l.id === a.id && S.open.box.querySelector(a.what === "try" ? "#dk-tries-ask" : "#dk-ai-ask");
    if (slot && a.node.parentNode !== slot) slot.appendChild(a.node);
  }
  function shut(a, back) {
    var had = a.node.contains(active());
    if (S.ask === a) S.ask = null;
    a.node.remove();
    if (a.at === "table") drawMore(a.id);
    lock();
    if (back && (had || lost())) home(a);
  }
  // Back to the button that opened it, or to what took its place.
  function home(a) {
    var t = S.table && S.table.rows[a.id], at = a.at === "table" ? t && t.acts : S.open && S.open.box;
    if (!at) return;
    var b = at.querySelector("[" + ACTS[a.what].attr + '="' + (a.kind || a.id) + '"]');
    if (b && b.disabled && a.at === "panel") { S.open.spot = spotOf(b); return; }
    (b && !b.disabled ? b : a.at === "table" ? at.children[0] : at.querySelector("[data-ai-limit]") || at).focus({ preventScroll: true });
  }
  function answered(e) {
    var a = S.ask, b = e.target.closest("[data-us]");
    if (!a || !b || e.detail > 1 || S.sending[lockOf(a)]) return;
    var does = b.getAttribute("data-us");
    if (does === "no") { shut(a, true); return; }
    if (a.what !== "limit") { send(a, a.kind ? { kind: a.kind } : {}); return; }
    var box = a.node.querySelector("input"), p = does === "default" ? { ok: true, usd: null } : parseLimit(box.value);
    var bad = !p.ok || (does === "go" && p.usd === null);
    if (bad) box.setAttribute("aria-invalid", "true"); else box.removeAttribute("aria-invalid");
    if (bad) { say(a, "Enter a dollar amount like 0.50, or press Use the default.", true); box.focus(); return; }
    send(a, { usd: p.usd });
  }
  function held(e) { if (e.key === "Enter" && e.repeat) e.preventDefault(); }
  function typed(e) {
    held(e);
    var a = S.ask;
    if (!a || e.repeat) return;
    if (e.key === "Enter" && e.target === a.node.querySelector("input")) { e.preventDefault(); a.node.querySelector('[data-us="go"]').click(); }
    // In the panel, Escape would otherwise close the whole dialog.
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!S.sending[lockOf(a)]) shut(a, true); }
  }
  function pressed(e) {
    var b = e.target.closest("button"), what = actionOf(b);
    if (!b || e.detail > 1) return;
    if (b.hasAttribute("data-open")) { if (S.opts && S.opts.open) S.opts.open(b.getAttribute("data-open"), b); return; }
    if (what) press(what, b.getAttribute(ACTS[what].attr), "table", (rowFor(b.getAttribute(ACTS[what].attr)) || {}).name);
  }
  /* A second press of the same button puts its question away. */
  function press(what, id, at, name) {
    var a = S.ask, key = what + " " + id;
    if (S.sending[key]) return;
    if (a && lockOf(a) === key && a.at === at) { shut(a, true); return; }
    openAsk({ what: what, id: id, at: at, name: String(name || "this learner") });
  }

  function actionOf(b) { return Object.keys(ACTS).find(function (k) { return b && b.hasAttribute && b.hasAttribute(ACTS[k].attr); }); }
  function spotOf(b) { var k = actionOf(b); return k ? "[" + ACTS[k].attr + '="' + b.getAttribute(ACTS[k].attr) + '"]' : ""; }
  function lock() {
    var a = S.ask;
    [S.el, S.open && S.open.box].forEach(function (at) {
      if (!at) return;
      Object.keys(ACTS).forEach(function (k) {
        at.querySelectorAll("[" + ACTS[k].attr + "]").forEach(function (b) {
          var id = k === "try" ? S.open.l.id : b.getAttribute(ACTS[k].attr);
          b.disabled = !!S.sending[k + " " + id];
          if (k !== "try") b.setAttribute("aria-expanded", String(!!a && a.what === k && a.id === id && at.contains(a.node)));
        });
      });
    });
    if (a && a.node) {
      var on = !!S.sending[lockOf(a)], box = a.node.querySelector("input"), go = a.node.querySelector('[data-us="go"]');
      a.node.querySelectorAll("button").forEach(function (b) { if (on) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); });
      if (box) box.readOnly = on;
      if (go) go.textContent = on ? ACTS[a.what].busy : a.go;
    }
    [S.top, C.el].forEach(function (at) {
      if (at) at.querySelectorAll("[data-us-again]").forEach(function (b) { b.textContent = S.loading ? "Reading…" : "Try again"; if (S.loading) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); });
    });
    refocus();
  }
  function refocus() {
    var o = S.open;
    if (!o || !o.spot || o.box.isConnected === false) return;
    if (!lost()) { o.spot = ""; return; }
    var b = o.box.querySelector(o.spot);
    if (b && b.disabled) return;
    o.spot = "";
    (b || o.box).focus({ preventScroll: true });
  }

  /* ---------- The learner panel's Practice and AI tab ---------- */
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
    var st = status({ today: t, paused: ai.paused, limit: lim });
    var ask = t.byFeature && t.byFeature[ASK_FEATURE] ? num(t.byFeature[ASK_FEATURE].n) : 0;
    var gw = (t.byFeature && t.byFeature[GW_FEATURE]) || {};
    var today = '<div class="ld-blk"><div class="wl-top"><h3>AI today</h3><span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span></div>" +
      '<div class="meter"><span><b class="num">' + usd(u) + "</b> " + (lim == null ? "" : '<span class="muted">of their ' + usd(lim) + " daily limit</span>") + "</span>" + barHTML(lim == null ? 0 : pct(u, lim), st) + "</div>" +
      '<dl class="kv"><div><dt>Requests</dt><dd class="num">' + num(t.n) + "</dd></div>" +
      '<div><dt>Ask requests</dt><dd class="num">' + ask + "</dd></div>" +
      '<div><dt>App spend (model key)</dt><dd class="num">' + spent(gw.usd) + "</dd></div>" +
      '<div><dt>App requests</dt><dd class="num">' + num(gw.req) + "</dd></div>" +
      '<div><dt>App answers</dt><dd class="num">' + num(gw.n) + "</dd></div>" +
      '<div><dt>App busiest minute</dt><dd class="num">' + num(gw.peak) + "</dd></div>" +
      "<div><dt>Resets</dt><dd>Midnight ET</dd></div></dl>" +
      '<div class="row-acts">' + (ai.paused ? '<button type="button" class="btn btn-quiet btn-sm" data-ai-unpause="' + esc(l.id) + '">Unpause</button>' : "") +
      '<button type="button" class="btn btn-quiet btn-sm" data-ai-limit="' + esc(l.id) + '">Set limit</button></div>' +
      '<div id="dk-ai-ask"></div><p class="us-said" id="dk-ai-msg" role="status" aria-live="polite"></p></div>';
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
      var act = k.canAdd ? '<button type="button" class="btn btn-quiet btn-sm" data-try-add="' + esc(k.kind) + '" aria-label="Add ' + (k.kind === "iv" ? "an " : "a ") + esc(TRY_LOW[k.kind]) + " try for " + esc(l.name) + '">Add a try</button>' :
        '<span class="dk-muted">Most for one day</span>';
      return '<li><span><b>' + esc(word) + '</b> <span class="tries-n">' + esc(triesWord(k)) + "</span></span>" + act + "</li>";
    }).join("");
    var given = [];
    kinds.forEach(function (k) { (k.grants || []).forEach(function (g) { given.push(TRY_WORD[k.kind] + ", " + (g.by || "a trainer") + (clock(g.at) ? " at " + clock(g.at) : "")); }); });
    return h + '<ul class="tries">' + rows + '</ul><div id="dk-tries-ask"></div>' +
      '<p class="us-said" id="dk-tries-msg" role="status" aria-live="polite"></p>' +
      (given.length ? "<p>Added today: " + esc(given.join("; ")) + ".</p>" : "") +
      '<p class="dk-muted">Tries reset at midnight ET. Adding one keeps their past attempts and scores as they are.</p>';
  }
  async function loadTries(id, force) {
    var c = S.tries[id];
    if (c && !force && (c.pending || Date.now() - c.at < 30000)) return c.wait || c;
    var landed, r, old = c && c.data, mine = S.tries[id] = { at: Date.now(), pending: true, data: old, wait: new Promise(function (ok) { landed = ok; }) };
    try { r = await S.api("/trainer/attempts?id=" + encodeURIComponent(id)); } catch (e) { r = { ok: false, status: 0 }; }
    var whole = r && r.ok && r.data && (r.data.practice || Array.isArray(r.data.kinds));
    if (S.tries[id] === mine) S.tries[id] = whole ? { at: Date.now(), data: r.data } : force && old ? { at: 0, data: old, missed: true } :
      { at: Date.now(), fail: r && r.status === 403 ? "You can only see tries for learners in cohorts you train." : "Their tries didn’t load. Reopen this learner to try again." };
    landed(S.tries[id]);
    settle();
    return S.tries[id];
  }
  function drawTries(box, l) {
    var slot = box && box.querySelector("#dk-tries");
    if (!slot) return;
    if (l.role === "practice") { slot.hidden = true; return; }    // practice logins have no daily cap
    paint(slot, triesHTML(S.tries[l.id], l));
    show();
    slot.querySelectorAll("[data-try-add]").forEach(function (b) {
      b.addEventListener("keydown", held);
      b.addEventListener("click", function (e) { if (!(e.detail > 1)) addTry(l, b.getAttribute("data-try-add")); });
    });
    lock();
  }
  function paint(at, html) {
    var a = active(), mine = S.ask && S.ask.at === "panel" && S.ask.node.contains(a) ? a : null;
    if (S.open && a && !mine && at.contains(a)) S.open.spot = spotOf(a) || S.open.spot;
    at.innerHTML = html;
    place();
    if (mine && mine.isConnected !== false) mine.focus({ preventScroll: true });
  }
  function panelHas(id) { var o = S.open, d = o && o.box.closest("dialog"); return !!o && o.l.id === id && o.box.isConnected !== false && (!d || d.open); }
  function show() {
    var o = S.open;
    [["ai", "#dk-ai-msg"], ["tries", "#dk-tries-msg"]].forEach(function (x) { var m = o && o.box.querySelector(x[1]); if (m) tell(m, o.said[x[0]]); });
  }
  function addTry(l, kind) {
    var a = { what: "try", id: l.id, kind: kind, at: "panel", name: l.name };
    if (S.risk[riskOf(a)]) openAsk(a); else return send(a, { kind: kind });
  }
  function renderPanel(box, ai, l, refresh, onTries) {
    if (!box) return;
    if (!S.open || S.open.box !== box) {
      if (S.ask && S.ask.at === "panel") shut(S.ask);
      S.open = { box: box, spot: "", said: {} };
    }
    S.open.l = l; S.open.ai = ai; S.open.refresh = refresh;
    settle();
    paint(box, aiTabHTML(ai, l));
    drawTries(box, l);
    var tc = S.tries[l.id];
    if (S.api && l.role !== "practice" && (!tc || tc.pending || Date.now() - tc.at >= 30000)) loadTries(l.id, false).then(function () { drawTries(box, l); if (onTries) onTries(); });
    ["limit", "unpause"].forEach(function (what) {
      var b = box.querySelector("[" + ACTS[what].attr + "]");
      if (!b) return;
      b.addEventListener("keydown", held);
      b.addEventListener("click", function (e) { if (!(e.detail > 1)) press(what, l.id, "panel", l.name); });
    });
    show();
    lock();
  }

  /* ---------- The chart ----------
     Lesson spend (today.usd) and app spend (byFeature["learner-gateway"]) are separate budgets, added here. */
  var TOP = 3;
  // slots: each learner's color, 1 to 8. A learner keeps theirs for as long as they are among the highest by either measure.
  var C = { el: null, metric: "usd", focus: 6, geo: null, days: [], lines: [], all: [], slots: {}, ro: null };
  function lastDays(today) {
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
  function highest(all, metric) {
    var total = function (l) { return l.pts.reduce(function (a, p) { return a + val(p, metric); }, 0); };
    return all.slice().sort(function (a, b) { return total(b) - total(a) || byName(a, b); }).slice(0, TOP);
  }
  /* Four learners or fewer are all drawn; past that, the three highest by the measure on show and "Everyone else". */
  function chartLines(data, cohort) {
    var days = lastDays(dayNow(data));
    var all = rowsOf(data, cohort).map(function (r) { return { id: r.id, name: String(r.name || "Learner"), pts: days.map(function (d) { return dayOf(r, d); }) }; });
    var few = all.length <= TOP + 1, lines = few ? all.slice() : highest(all, C.metric);
    var kept = few ? all : highest(all, "usd").concat(highest(all, "n")).filter(function (l, i, a) { return a.indexOf(l) === i; });
    var was = C.slots, taken = {};
    C.slots = {};
    kept.forEach(function (l) { if (was[l.id]) { C.slots[l.id] = was[l.id]; taken[was[l.id]] = true; } });
    kept.slice().sort(byName).forEach(function (l) {
      for (var n = 1; !C.slots[l.id]; n++) if (!taken[n]) { C.slots[l.id] = n; taken[n] = true; }
    });
    lines.forEach(function (l) { l.slot = C.slots[l.id]; });
    if (!few) lines.push({ id: "", name: "Everyone else", other: true, pts: days.map(function (_, i) {
      return all.reduce(function (a, l) { var p = l.pts[i]; return lines.indexOf(l) >= 0 ? a : { lessonUsd: a.lessonUsd + p.lessonUsd, lessonN: a.lessonN + p.lessonN, appUsd: a.appUsd + p.appUsd, appN: a.appN + p.appN }; }, { lessonUsd: 0, lessonN: 0, appUsd: 0, appN: 0 });
    }) });
    return { days: days, lines: lines, all: all.sort(byName) };
  }
  function val(p, metric) { return (metric || C.metric) === "usd" ? p.lessonUsd + p.appUsd : p.lessonN + p.appN; }
  function fmtV(v) { return C.metric === "usd" ? spent(v) : String(Math.round(v)); }
  function stroke(l) { return l.other ? "var(--text-muted)" : "var(--ai-s" + l.slot + ")"; }
  /* Steps of 1, 2 or 5 (and tens of them), so each grid label is exact in the digits it shows. */
  function ticksOf(max) {
    var step = C.metric === "usd" ? 0.001 : 1, up = [2, 2.5, 2], i = 0;
    max = max || 1;
    while (max / step > 4) step = +(step * up[i++ % 3]).toPrecision(1);
    var out = [], digits = C.metric !== "usd" || step >= 1 ? 0 : step >= 0.01 ? 2 : 3;
    for (var k = 0; k * step < max + step; k++) out.push({ v: k * step, t: (C.metric === "usd" ? "$" : "") + (k ? (k * step).toFixed(digits) : "0") });
    return out;
  }
  function endWord(i) { return i === C.days.length - 1 ? "Today" : ""; }

  function chartShell() {
    return '<div class="ai-head"><h2 class="sub-h" id="aic-h" tabindex="-1">AI use, last 7 days</h2>' +
      '<div class="switcher seg" role="group" aria-label="Show"><button type="button" aria-pressed="true" data-m="usd">Spend</button><button type="button" aria-pressed="false" data-m="n">Requests</button></div></div>' +
      '<div class="us-fail" id="aic-note" role="status"></div>' +
      '<div id="aic-draw"><p class="chart-sub" id="aic-sub"></p>' +
      '<div class="bone ai-bone" id="aic-wait"></div>' +
      '<div class="ai-chart" id="aic-box" tabindex="0" role="img" aria-labelledby="aic-h aic-sub" aria-describedby="aic-hint"><svg id="aic-svg" aria-hidden="true"></svg><div class="ai-tip" id="aic-tip" aria-hidden="true"></div></div>' +
      '<p class="vh" id="aic-hint">Use the left and right arrow keys to read each day.</p><p class="vh" id="aic-say" role="status"></p>' +
      '<ol class="ai-ends" id="aic-ends"></ol>' +
      '<p class="ai-more" id="aic-more"><button type="button" class="linkish" id="aic-tbl-btn" aria-expanded="false" aria-controls="aic-tbl">See the numbers by day</button></p>' +
      '<div class="tbl-wrap" id="aic-tbl" hidden></div></div>' +
      '<div class="ai-site" id="aic-site" hidden></div>';
  }
  /* site is null for trainers who aren't owners. */
  var METERS = ["Whole site, lessons", "Learner apps", "Trainer keys"];
  function siteHTML(s) {
    if (!s || typeof s !== "object") return "";
    var bf = s.byFeature || {}, b = s.budgets || {};
    var meter = function (label, v, cap) {
      return "<div><span>" + label + ': <b class="num">' + usd(v) + "</b>" + (cap ? " of " + usd(cap) : "") + "</span>" + barHTML(pct(num(v), num(cap))) + "</div>";
    };
    return meter(METERS[0], s.usd, s.ceiling) +
      meter(METERS[1], bf[GW_FEATURE] && bf[GW_FEATURE].usd, b.learnerApps) +
      meter(METERS[2], bf[TK_FEATURE] && bf[TK_FEATURE].usd, b.trainerKeys);
  }
  function siteWaitHTML() { return METERS.map(function (m) { return "<div><span>" + m + ': <span class="bone" data-n="s"></span></span>' + barHTML(0) + "</div>"; }).join(""); }

  var GAP = 18;
  // The widest name in the chart's own type.
  function widest(svg, names) {
    svg.innerHTML = names.map(function (n) { return '<text class="lbl">' + esc(n) + "</text>"; }).join("");
    return Math.max.apply(null, Array.from(svg.querySelectorAll(".lbl")).map(function (t) { return t.getComputedTextLength ? t.getComputedTextLength() : t.textContent.length * 7.5; }));
  }
  function drawChart() {
    var el = C.el;
    if (!el) return;
    var box = el.querySelector("#aic-box"), svg = el.querySelector("#aic-svg"), list = el.querySelector("#aic-ends");
    if (!box || !svg || !C.lines.length) return;
    var W = box.clientWidth;
    if (!W) return;                                 // the tab is hidden; the ResizeObserver draws it when shown
    var H = svg.clientHeight || 260, n = C.days.length, max = 0;
    C.lines.forEach(function (l) { l.pts.forEach(function (p) { max = Math.max(max, val(p)); }); });
    var ticks = ticksOf(max), top = ticks[ticks.length - 1].v;
    // A name goes at the end of its line when every one fits there whole. Otherwise a number does, and the names go under the chart.
    var room = widest(svg, C.lines.map(function (l) { return l.name; })) + 22, fits = room <= W * 0.36;
    var padL = 14 + 8 * Math.max.apply(null, ticks.map(function (t) { return t.t.length; })), padR = fits ? room : 34, padT = 12, padB = 26;
    var x = function (i) { return padL + i * (W - padL - padR) / (n - 1); };
    var y = function (v) { return padT + (H - padT - padB) * (1 - v / top); };
    C.geo = { x: x, y: y, W: W };
    var h = "";
    ticks.forEach(function (t) {
      h += '<line class="grid" x1="' + padL + '" x2="' + (W - padR + 8) + '" y1="' + y(t.v) + '" y2="' + y(t.v) + '"/>';
      h += '<text class="ax" x="' + (padL - 8) + '" y="' + (y(t.v) + 4) + '" text-anchor="end">' + t.t + "</text>";
    });
    var every = x(1) - x(0) < 40 ? 2 : 1;
    C.days.forEach(function (d, i) { if ((n - 1 - i) % every === 0) h += '<text class="ax" x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + (endWord(i) || esc(shortDay(d))) + "</text>"; });
    h += '<line class="xh" id="aic-xh" x1="0" x2="0" y1="' + padT + '" y2="' + (H - padB) + '" visibility="hidden"/>';
    // Drawn from the back: everyone else first.
    C.lines.slice().reverse().forEach(function (l) { h += '<polyline class="ln" points="' + l.pts.map(function (p, i) { return x(i) + "," + y(val(p)); }).join(" ") + '" stroke="' + stroke(l) + '"/>'; });
    var ends = C.lines.map(function (l) { return { l: l, y: y(val(l.pts[n - 1])) }; });
    // Lines that end level are named in the order they came in, the higher one first.
    ends.sort(function (a, b) {
      for (var i = n - 1; i >= 0; i--) { var d = val(b.l.pts[i]) - val(a.l.pts[i]); if (Math.abs(d) > 1e-9) return d; }
      return 0;
    });
    ends.forEach(function (e, k) { e.ly = k === 0 ? e.y : Math.max(e.y, ends[k - 1].ly + GAP); });
    // Names stay above the day row: when many lines end low, the stack moves up instead of off the chart.
    ends.forEach(function (e, k) { e.ly = Math.min(e.ly, H - padB - 6 - (ends.length - 1 - k) * GAP); });
    var at = x(n - 1);
    ends.forEach(function (e, k) {
      if (Math.abs(e.ly - e.y) > 4) h += '<line class="ld" x1="' + (at + 5) + '" y1="' + e.y + '" x2="' + (at + 13) + '" y2="' + e.ly + '" stroke="' + stroke(e.l) + '"/>';
      h += '<text class="lbl" x="' + (at + 16) + '" y="' + (e.ly + 4) + '">' + (fits ? esc(e.l.name) : k + 1) + "</text>";
    });
    // Where ends meet, the dot on top is the one named first.
    ends.slice().reverse().forEach(function (e) { h += '<circle class="dot" cx="' + at + '" cy="' + e.y + '" r="4" fill="' + stroke(e.l) + '"/>'; });
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.innerHTML = h + '<g id="aic-hov"></g>';
    list.innerHTML = fits ? "" : ends.map(function (e, k) { return '<li><b class="num">' + (k + 1) + '</b><span class="sw" style="--tone:' + stroke(e.l) + '"></span><span>' + esc(e.l.name) + "</span></li>"; }).join("");
    if (box.classList.contains("hot")) showDay(C.focus);
  }
  function splitWord(p) { return C.metric === "usd" ? "Lessons " + spent(p.lessonUsd) + ", apps " + spent(p.appUsd) : "Lessons " + p.lessonN + ", apps " + p.appN; }
  function showDay(i, aloud) {
    var el = C.el, g = C.geo;
    if (!el || !g) return;
    C.focus = i;
    var xh = el.querySelector("#aic-xh"), hov = el.querySelector("#aic-hov"), tip = el.querySelector("#aic-tip"), xx = g.x(i);
    if (!xh || !hov || !tip) return;
    xh.setAttribute("x1", xx); xh.setAttribute("x2", xx); xh.setAttribute("visibility", "visible");
    hov.innerHTML = C.lines.map(function (l) { return '<circle class="dot" cx="' + xx + '" cy="' + g.y(val(l.pts[i])) + '" r="4.5" fill="' + stroke(l) + '"/>'; }).join("");
    var day = (endWord(i) ? endWord(i) + ", " : "") + dayWord(C.days[i]), order = C.lines.slice().sort(function (a, b) { return val(b.pts[i]) - val(a.pts[i]); });
    tip.innerHTML = "<b>" + day + "</b><ul>" + order.map(function (l) {
      return '<li><span class="sw" style="--tone:' + stroke(l) + '"></span><span>' + esc(l.name) + '</span><span class="num">' + fmtV(val(l.pts[i])) + '</span><span class="split">' + splitWord(l.pts[i]) + "</span></li>";
    }).join("") + "</ul>";
    var tw = tip.offsetWidth || 0, left = xx + 14;
    if (left + tw > g.x(C.days.length - 1)) left = xx - tw - 14; // clear of the names
    tip.style.left = Math.max(0, left) + "px";
    tip.classList.add("on");
    if (aloud) el.querySelector("#aic-say").textContent = day + ". " + order.map(function (l) { return l.name + ", " + fmtV(val(l.pts[i])) + ". " + splitWord(l.pts[i]); }).join(". ") + ".";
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
  /* Every learner, not only the ones with a line. */
  function tableHTML() {
    var heads = C.days.map(function (d, i) { return endWord(i) || dayWord(d); });
    return '<table class="rt us-days"><caption class="vh">' + (C.metric === "usd" ? "Spend" : "Requests") + ', lessons and apps together, by day</caption><thead><tr><th scope="col">Learner</th>' +
      heads.map(function (h) { return '<th scope="col" class="num-r">' + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      C.all.map(function (l) { return '<tr><th scope="row">' + esc(l.name) + "</th>" + l.pts.map(function (p, i) { return '<td class="num-r" data-l="' + heads[i] + '">' + fmtV(val(p)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  }
  var WORDS = { off: "The AI meter isn’t switched on, so there’s no AI use to show.", empty: "No learners to show for this cohort." };
  function renderChart() {
    var el = C.el, v = viewOf(cohortNow()), $ = function (q) { return el.querySelector(q); };
    if (!el) return;
    if (!$("#aic-box")) { el.innerHTML = chartShell(); wireChart(); }
    put($("#aic-note"), v.is === "failed" ? failHTML(S.err) : WORDS[v.is] ? "<p>" + WORDS[v.is] + "</p>" : "");
    var ok = v.is === "ok", cd = ok ? chartLines(S.data, cohortNow()) : { days: [], lines: [], all: [] };
    C.days = cd.days; C.lines = cd.lines; C.all = cd.all; C.focus = Math.max(0, Math.min(C.focus, 6));
    $("#aic-draw").hidden = $(".seg").hidden = !ok && v.is !== "wait";
    $("#aic-wait").hidden = ok;
    $("#aic-box").hidden = $("#aic-more").hidden = !ok;
    $("#aic-sub").textContent = "Lessons and their own apps together." + (C.lines.some(function (l) { return l.other; }) ? " The three highest, and everyone else." : "");
    $("#aic-tbl").innerHTML = ok ? tableHTML() : "";
    if (!ok) $("#aic-ends").innerHTML = "";
    var site = $("#aic-site"), sh = v.is === "wait" ? (S.opts && S.opts.owner && S.opts.owner() ? siteWaitHTML() : "") : v.is === "ok" || v.is === "empty" ? siteHTML(S.data.site) : "";
    put(site, sh); site.hidden = !sh;
    drawChart();
  }
  function wireChart() {
    var el = C.el, box = el.querySelector("#aic-box");
    var nearest = function (clientX) {
      var r = box.getBoundingClientRect(), px = clientX - r.left, best = 0, bd = 1e9;
      C.days.forEach(function (_, i) { var d = Math.abs(C.geo.x(i) - px); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    var point = function (e) { if (!C.geo) return; box.classList.add("hot"); showDay(nearest(e.clientX)); };
    box.addEventListener("pointermove", point);
    box.addEventListener("pointerdown", point);
    box.addEventListener("pointerleave", hideDay);
    box.addEventListener("focus", function () { box.classList.add("hot"); showDay(C.focus); });
    box.addEventListener("blur", hideDay);
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); showDay(Math.max(0, C.focus - 1), true); }
      else if (e.key === "ArrowRight") { e.preventDefault(); showDay(Math.min(C.days.length - 1, C.focus + 1), true); }
      else if (e.key === "Escape") hideDay();
    });
    el.addEventListener("click", again);
    el.querySelectorAll(".seg button").forEach(function (b) {
      b.addEventListener("click", function () {
        C.metric = b.getAttribute("data-m") === "n" ? "n" : "usd";
        el.querySelectorAll(".seg button").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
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
    /* opts.wait draws the loading shape and reads nothing; mounting again without it starts the reads. */
    mountRoster: function (el, opts) {
      S.el = el; S.opts = opts || {}; S.top = S.opts.top || null; S.api = S.api || S.opts.api; S.live = !S.opts.wait;
      renderRoster();
      return S.live ? load(false) : Promise.resolve(null);
    },
    mountChart: function (el, opts) { C.el = el; if (!S.opts) S.opts = opts || {}; S.api = S.api || (opts && opts.api); renderChart(); return S.live ? load(false) : Promise.resolve(null); },
    drawChart: drawChart,
    use: function (api) { S.api = api; },
    load: load,
    renderRoster: renderRoster,
    renderPanel: renderPanel,
    row: rowFor,
    used: used,
    lastAlert: lastAlert,
    _test: { state: S, triesHTML: triesHTML, chartLines: chartLines, siteHTML: siteHTML, rosterHTML: rosterHTML, aiTabHTML: aiTabHTML, parseLimit: parseLimit, lastAlert: lastAlert, ASK_FEATURE: ASK_FEATURE }
  };
})(typeof window !== "undefined" ? window : globalThis);
