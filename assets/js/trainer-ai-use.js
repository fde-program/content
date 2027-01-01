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

  var S = { api: null, data: null, dataCohort: "", readAt: 0, readAgain: false, triedCohort: "", err: "", loading: null, next: null, known: {}, turns: 0,
    el: null, top: null, site: null, opts: null, live: false, table: null, many: false, shownCohort: "", open: null, question: null, inFlight: {}, unconfirmed: {}, said: {} };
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
    if (row.limit === undefined) return { is: "unread", on: "", w: "Limit not read" };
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

  /* What is known about one learner's limit, pause, key or tries, under the name of the action that changes it (ACTS).
     from: the turn this came from. A read takes its turn when it begins and a write when it ends, so a read that began
     before a write never replaces what is known since. A limit of undefined was changed and not read yet. */
  function known(what, id) { var k = what + " " + id; return S.known[k] || (S.known[k] = { data: {}, from: 0, at: 0 }); }
  function turn() { return ++S.turns; }
  function learn(what, id, from, data) {
    var k = known(what, id), was = k.data;
    if (from < k.from) return;
    k.data = data; k.from = from; k.at = Date.now(); k.fail = "";
    if (Object.keys(was).some(function (f) { return was[f] !== undefined && JSON.stringify(was[f]) !== JSON.stringify(data[f]); })) unsay(what, id);
  }
  function learnMeter(r, from) {
    learn("limit", r.id, from, { limit: r.limit == null ? null : r.limit, uncapped: r.uncapped != null ? !!r.uncapped : r.limit == null && !!known("limit", r.id).data.uncapped });
    learn("unpause", r.id, from, { paused: r.paused ? { reason: r.paused.reason } : null });
  }
  function latest(r) { return Object.assign({}, r, known("limit", r.id).data, known("unpause", r.id).data); }

  function everyone(c) { return !c || c === "__all"; }
  function rowsOf(data, c) {
    return ((data && data.learners) || []).filter(function (r) { return r && HEX.test(String(r.id || "")) && (everyone(c) || r.cohort === c); }).map(latest);
  }
  /* is: wait, failed, off, empty or ok. old: the last read failed and these are the numbers from an earlier one. */
  function viewOf(c) {
    if (!covers(c)) return { is: S.err && S.triedCohort === c ? "failed" : "wait", rows: [] };
    var rows = S.data.metered ? rowsOf(S.data, c) : [];
    return { is: !S.data.metered ? "off" : rows.length ? "ok" : "empty", rows: rows, old: !!S.err };
  }
  // Only owners get the meter's own date. Its day is Eastern, wherever the trainer is.
  function dayNow(data) {
    if (data && data.site && data.site.date) return data.site.date;
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(S.readAt || Date.now()));
  }

  var RANK = { paused: 0, near: 1 };
  function rankOf(r) { var k = RANK[status(r).is]; return k == null ? 2 : k; }
  function byName(a, b) { return String(a.name || "").localeCompare(String(b.name || "")); }
  function sorted(rows) { return rows.slice().sort(function (a, b) { return rankOf(a) - rankOf(b) || byName(a, b); }); }

  function keyWord(k) {
    var key = k.data;
    if (k.fail && !key.endedByTrainer) return '<span class="muted">Not read</span>';
    if (key.active == null) return '<span class="bone" data-n="s"></span><span class="vh">Loading</span>';
    if (key.active) return '<span class="wst" data-on="on">Works until ' + esc(shortWhen(key.expiresAt)) + "</span>";
    if (key.endedByTrainer) return '<span class="wst" data-on="off">Ended by a trainer</span>';
    return '<span class="muted">None</span>';
  }
  function shortWhen(iso) { var d = new Date(String(iso || "")); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { weekday: "short" }); }

  var COLS = [
    { head: "Learner", html: function (r, data, many) { return '<button type="button" class="linkish rname" data-open="' + esc(r.id) + '">' + esc(r.name) + "</button>" + (many && r.cohort ? '<span class="rco">' + esc(r.cohort) + "</span>" : ""); } },
    { head: "Lessons", html: function (r) {
      var t = r.today || {}, u = num(t.usd), none = r.uncapped || r.limit == null;
      return '<span class="num">' + spent(u) + (none ? "" : " of " + usd(r.limit)) + "</span>" + (none ? "" : barHTML(pct(u, num(r.limit)), status(r))) + '<span class="us-sub num">' + plural(num(t.n), "request", "requests") + "</span>";
    } },
    { head: "Their apps", html: function (r) {
      var gw = (r.today && r.today.byFeature && r.today.byFeature[GW_FEATURE]) || {};
      if (!num(gw.req) && !num(gw.n) && !num(gw.usd)) return '<span class="muted">Not today</span>';
      return '<span class="num">' + spent(gw.usd) + '</span><span class="us-sub num">' + appReq(gw) + (num(gw.peak) ? ", busiest minute " + num(gw.peak) : "") + "</span>";
    } },
    { head: "Status", html: function (r) { var st = status(r); return '<span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span>"; } },
    { head: "Model key", html: function (r) { return keyWord(known("endkey", r.id)); } },
    { head: "Flags", num: true, html: function (r, data) { var f = flagCount(r, data); return f ? '<span class="wst" data-s="late">' + plural(f, "injection try", "injection tries") + "</span>" : "0"; } }
  ];
  function openersOf(r) { return [r.paused ? "unpause" : "limit"].concat(known("endkey", r.id).data.active ? ["endkey"] : []); }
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
    if (t.node.contains(active()) || (S.question && S.question.at === "table")) return;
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
  function drawMore(id) {
    var t = S.table && S.table.rows[id], a = S.question, mine = a && a.at === "table" && a.id === id, said = S.said[id];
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

  function lineHTML(v) {
    var pair = function (label, value) { return "<div><dt>" + label + '</dt><dd class="num">' + value + "</dd></div>"; };
    var bone = '<span class="bone" data-n="s"></span>', heads = ["Lessons today", "Their apps today", "Paused", "Near their limit"];
    var day = "<h2>" + dayWord(dayNow(S.data), { weekday: "long", month: "short", day: "numeric" }) + "</h2>";
    if (v.is === "wait") return day + '<p class="vh">Loading AI use</p><dl aria-hidden="true">' + heads.map(function (h) { return pair(h, bone); }).join("") + "</dl>";
    // A cohort with nothing in it yet keeps the line and reads zero; a failed or unread cohort has no numbers to show.
    if (v.is !== "ok" && v.is !== "empty") return "";
    var sum = function (of) { return v.rows.reduce(function (a, r) { return a + num(of(r.today || {})); }, 0); };
    var count = function (is) { return v.rows.filter(function (r) { return status(r).is === is; }).length; };
    var got = [spent(sum(function (t) { return t.usd; })), spent(sum(function (t) { return t.byFeature && t.byFeature[GW_FEATURE] && t.byFeature[GW_FEATURE].usd; })), count("paused"), count("near")];
    return day + "<dl>" + heads.map(function (h, i) { return pair(h, got[i]); }).join("") + "</dl>";
  }
  function failHTML(words) { return "<p>" + esc(words) + '</p><button type="button" class="btn btn-quiet" data-us-again>Try again</button>'; }
  function put(at, html) { if (at && at.usHtml !== html) { at.usHtml = html; at.innerHTML = html; } }
  /* The whole site's three meters, in their own strip. They are the same for every cohort, so the pick never changes them. */
  function drawSite(v) {
    var at = S.site;
    if (!at) return;
    var bars = v.is === "wait" ? (S.opts.owner && S.opts.owner() ? siteWaitHTML() : "") : siteHTML(S.data && S.data.site);
    put(at, bars ? '<div class="ai-site-head"><h2 class="sub-h" id="ai-site-h">Whole site today</h2><p>Every cohort together</p></div><div class="ai-site">' + bars + "</div>" : "");
    at.hidden = !bars;
  }
  function drawTop(v) {
    var top = S.top;
    if (!top) return;
    if (!top.querySelector(".us-line")) {
      top.innerHTML = '<div class="us-line"></div><div class="us-fail" role="status"></div><p class="us-said" role="status"></p>';
      top.addEventListener("click", again);
    }
    put(top.querySelector(".us-line"), lineHTML(v));
    put(top.querySelector(".us-fail"), v.old ? failHTML(S.err + " These numbers were read " + when(S.readAt) + ".") : "");
    tell(top.querySelector(".us-said"), S.said[""]);
  }
  async function again(e) {
    if (!e.target.closest("[data-us-again]") || S.loading) return;
    await load(true);
    var h = C.el && C.el.querySelector("#aic-h");
    if (h && lost()) h.focus({ preventScroll: true });
  }

  function keyDue(r) { return Date.now() - known("endkey", r.id).at > 60000; }
  /* Active, its end date, or ended by a trainer; never the key itself. Marked first, so a second draw while a read is out doesn't read it again. */
  async function readKey(id) {
    var k = known("endkey", id), from = turn(), res;
    k.at = Date.now();
    try { res = await S.api("/trainer/gateway?id=" + encodeURIComponent(id)); } catch (e) { res = { ok: false }; }
    var b = res && res.ok && res.data, row = rowFor(id);
    if (b) learn("endkey", id, from, { active: !!b.active, expiresAt: b.expiresAt || "", endedByTrainer: !!b.endedByTrainer });
    else if (from > k.from) { k.fail = true; k.at = Date.now(); }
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
  function covers(c) { return !!S.data && (S.dataCohort === "__all" || S.dataCohort === c); }
  async function load(force) {
    if (!S.api) return null;
    var c = cohortNow();
    if (!force && covers(c) && !S.readAgain && Date.now() - S.readAt < 60000) return S.data;
    if (S.loading) {
      if (!force) return S.loading;
      if (!S.next) S.next = S.loading.then(function () { S.next = null; return load(true); });
      return S.next;
    }
    if (S.triedCohort !== c && !covers(c)) S.err = "";
    S.triedCohort = c;
    S.loading = (async function () {
      var r, from = turn();
      try { r = await S.api("/trainer/burn" + (everyone(c) ? "" : "?cohort=" + encodeURIComponent(c))); } catch (e) { r = { ok: false, status: 0 }; }
      if (r.ok && r.data) {
        S.data = r.data; S.dataCohort = r.data.cohort || "__all"; S.err = ""; S.readAt = Date.now(); S.readAgain = false;
        (r.data.learners || []).forEach(function (l) { if (l) learnMeter(l, from); });
      } else S.err = r.status === 403 ? "Your trainer session has expired. Sign in again to see AI use." : "AI use can’t be read right now.";
      S.loading = null;
      if (typeof root.dispatchEvent === "function" && typeof root.CustomEvent === "function") root.dispatchEvent(new root.CustomEvent("fde:burn"));
      renderRoster();
      if (S.open && S.open.refresh && panelHas(S.open.l.id)) S.open.refresh();
      return S.data;
    })();
    lock();
    return S.loading;
  }

  function cohortNow() { return S.opts && S.opts.cohort ? S.opts.cohort() : "__all"; }
  function renderRoster() {
    if (!S.el) return;
    var c = cohortNow();
    if (S.shownCohort !== c) {
      S.shownCohort = c; S.table = null; S.said = {};
      if (S.question && S.question.at === "table") shut(S.question);
    }
    // A cohort whose read just failed waits for Try again, or this would loop.
    if (S.live && S.api && !covers(c) && !S.loading && S.triedCohort !== c) load(false);
    var v = viewOf(c);
    settle();
    drawTop(v);
    drawSite(v);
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
    var row = rowFor(l.id), kinds = known("try", l.id).data.kinds;
    if (l.role === "practice") kinds = kinds || [];
    if (anyUse(row) || anyUse(ai) || injectionEvents(S.data, l.id).length || (row && flagCount(row, S.data)) || (kinds || []).some(function (k) { return num(k.used) > 0; })) return "yes";
    return ai && ai.metered && readFor(l.cohort) === "ok" && Array.isArray(kinds) ? "no" : "unknown";
  }
  function rowFor(id) { var row = ((S.data && S.data.learners) || []).find(function (r) { return r && r.id === id; }); return row ? latest(row) : null; }

  /* An action (a) has what: a key of ACTS, and at: "table" or "panel". Only a 4xx proves that nothing changed. After any
     other failure the page reads again and says what the read shows; where a repeat could do harm, the next question names it. */
  function kindOf(a) { return (known("try", a.id).data.kinds || []).find(function (k) { return k.kind === a.kind; }) || {}; }
  function triesWord(k) { return num(k.used) + " of " + num(k.allowed) + " used" + (num(k.extra) ? " (" + num(k.extra) + " added)" : "") + ", " + num(k.left) + " left"; }
  function readMeter() { return load(true); }
  // told: what the service's yes proves, in the shape that known() keeps.
  var ACTS = {
    limit: {
      attr: "data-ai-limit", path: "/trainer/burn/limit", opener: "Set limit", go: "Save", busy: "Saving…", no: "The limit didn’t save.", look: "their limit", safe: " Saving the same limit twice does no harm.",
      ask: function (a) { return "Daily AI limit for " + a.name + ", in dollars. 0 turns their AI off."; },
      told: function (r) { var now = r.data && r.data.limit; return typeof now === "number" ? { limit: now, uncapped: false } : { limit: undefined, uncapped: undefined }; },
      done: function (a) {
        var now = known("limit", a.id).data.limit;
        return "Saved. " + (now !== undefined ? a.name + "’s limit is " + usd(now) + " a day." : a.sent === null ? a.name + " is back on the default limit." : "The limit sent for " + a.name + " was " + usd(a.sent) + " a day.");
      },
      open: function () { return true; },
      read: readMeter,
      was: function (a) { return known("limit", a.id).data.limit; },
      shows: function (a) {
        var now = known("limit", a.id).data.limit;
        return { yes: a.sent === null ? now !== a.was : now === a.sent, t: now == null ? "They have no limit now." : "Their limit reads " + usd(now) + " a day now." };
      }
    },
    unpause: {
      attr: "data-ai-unpause", path: "/trainer/burn/unpause", opener: "Unpause", go: "Unpause", again: "Unpause again anyway", busy: "Saving…", no: "They weren’t unpaused.", look: "whether they’re paused",
      ask: function (a) { return "Unpause " + a.name + "’s AI? Over their daily limit, this gives them one more day’s allowance today."; },
      risk: function (a) { return "Unpause " + a.name + "’s AI again? If the first one went through, this can give them a second extra day’s allowance today."; },
      told: function () { return { paused: null }; },
      done: function () { return "Unpaused. Their AI tools work again."; },
      open: function (a) { return !!known("unpause", a.id).data.paused; },
      read: readMeter,
      shows: function (a) { var on = this.open(a); return { yes: !on, t: a.name + (on ? " still shows as paused." : " isn’t paused now.") }; }
    },
    endkey: {
      attr: "data-ai-endkey", path: "/trainer/gateway/revoke", opener: "End key", go: "End key", again: "End their key again anyway", busy: "Ending…", no: "The key didn’t end.", look: "their key",
      ask: function (a) { return "End " + a.name + "’s model key now? Their apps stop working until they make a new key, which doesn’t count as a rotation."; },
      risk: function (a) { return "End " + a.name + "’s model key again? If the first one went through, this ends any new key they’ve made since."; },
      told: function () { return { active: false, endedByTrainer: true }; },
      done: function (a) { return "Ended. " + a.name + " can make a new key from their Model key page."; },
      open: function (a) { return !!known("endkey", a.id).data.active; },
      read: function (a) { return readKey(a.id); },
      shows: function (a) { var on = this.open(a); return { yes: !on, t: on ? "Their key still works." : a.name + " has no working key now." }; }
    },
    try: {
      attr: "data-try-add", path: "/trainer/attempts/grant", go: "Add a try", again: "Add another anyway", busy: "Adding…", no: "The try wasn’t added.", look: "their tries",
      risk: function (a) { return "Add another " + TRY_LOW[a.kind] + " try for " + a.name + "? If the first one went through, this adds a second."; },
      told: function (r) { return r.data && Array.isArray(r.data.kinds) ? { kinds: r.data.kinds } : null; },
      done: function (a, told) {
        var k = kindOf(a);
        return told && k.kind ? "Added. " + a.name + " has " + plural(num(k.left), TRY_LOW[a.kind] + " try", TRY_LOW[a.kind] + " tries") + " left today." : "Added.";
      },
      open: function (a) { return !!S.unconfirmed[doubtOf(a)] && !!kindOf(a).canAdd; },
      read: function (a) { return loadTries(a.id, true); },
      was: function (a) { return num(kindOf(a).extra); },
      shows: function (a) { var k = kindOf(a); return { yes: num(k.extra) > a.was, t: k.kind ? TRY_WORD[a.kind] + " reads " + triesWord(k) + " now." : "" }; }
    }
  };
  // Each answer about tries replaces both counts, so they go one at a time.
  function lockOf(a) { return a.what + " " + a.id; }
  function doubtOf(a) { return lockOf(a) + (a.kind ? " " + a.kind : ""); }
  function readSince(a) { return known(a.what, a.id).from > a.turn; }

  function parseLimit(v) {
    var s = String(v == null ? "" : v).trim().replace(/^\$/, "");
    if (!s) return { ok: true, usd: null };
    var n = Number(s), cents = Math.round(n * 100) / 100;
    return isFinite(n) && n >= 0 && (cents > 0 || n === 0) ? { ok: true, usd: cents } : { ok: false };
  }
  function whyNot(a, r) {
    var act = ACTS[a.what], err = r.data && r.data.error, still = S.unconfirmed[doubtOf(a)] ? " This second try changed nothing." : " Nothing changed.";
    return (err === "owner_only_over_limit" ? "They’re over their daily limit, so only the program owner can unpause them." :
      err === "grant_limit" ? "That’s the most extra tries for one day." :
      r.status === 401 ? "Your trainer session has expired. Sign in again." :
      r.status === 403 ? "You can only change learners in cohorts you train." : act.no + " The service refused it (error " + r.status + ").") + still;
  }
  function say(a, t, bad) {
    var said = { t: t, bad: !!bad, what: a.what, id: a.id };
    if (a.at === "panel" && panelHas(a.id)) { S.open.said[a.what === "try" ? "tries" : "ai"] = said; show(); return; }
    var on = S.table && S.table.rows[a.id];
    if (!on) said.t = a.name + ". " + t;
    S.said[on ? a.id : ""] = said;
    drawSaid(a.id);
  }
  function drawSaid(id) { drawMore(id); if (S.top) drawTop(viewOf(cohortNow())); }
  /* What came of a write goes when a later read changes what it was about. */
  function unsay(what, id) {
    var about = function (w) { return w === "unpause" ? "limit" : w; };
    [S.said, S.open ? S.open.said : {}].forEach(function (at) {
      Object.keys(at).forEach(function (k) { if (at[k].id === id && about(at[k].what) === about(what) && !S.inFlight[lockOf(at[k])]) delete at[k]; });
    });
    drawSaid(id);
    show();
  }
  async function post(path, body) {
    var none = { ok: false, status: 0, data: null };
    try { return (await S.api(path, { method: "POST", body: JSON.stringify(body) })) || none; } catch (e) { return none; }
  }
  async function send(a, body) {
    var act = ACTS[a.what], doubt = doubtOf(a), o = S.open;
    S.inFlight[lockOf(a)] = true;
    a.was = act.was ? act.was(a) : null;
    a.sent = body.usd;
    if (o && a.at === "panel" && !a.node) o.spot = spotOf(active());
    lock();
    say(a, act.busy);
    var r = await post(act.path, Object.assign({ id: a.id }, body)), refused = !r.ok && r.status >= 400 && r.status < 500, done = r.ok;
    if (refused) say(a, whyNot(a, r), true);
    else a.turn = known(a.what, a.id).from = turn();
    if (r.ok) {
      var told = act.told(r), words;
      delete S.unconfirmed[doubt];
      if (told) learn(a.what, a.id, a.turn, told);
      words = act.done(a, told);
      say(a, words);
      if (a.kind && told) drawTries(a.id); else await act.read(a);
      if (act.again && readSince(a) && !act.shows(a).yes) {
        S.unconfirmed[doubt] = a;
        say(a, words + " But the read after it disagrees. " + act.shows(a).t + " Check it before you try again.", true);
      }
    } else if (!refused) {
      say(a, "This couldn’t be confirmed. Reading " + act.look + " again…", true);
      await act.read(a);
      var got = readSince(a), now = act.shows(a);
      done = got && now.yes;
      if (done) delete S.unconfirmed[doubt]; else { if (act.again) S.unconfirmed[doubt] = a; S.readAgain = true; if (a.kind) known("try", a.id).at = 0; }
      say(a, done ? "This couldn’t be confirmed at first. " + now.t : (got ? "This couldn’t be confirmed. " + now.t : "This couldn’t be confirmed, and " + act.look + " couldn’t be read.") + " Check it before you try again." + (act.safe || ""), true);
    }
    delete S.inFlight[lockOf(a)];
    if (S.question === a && (done || !act.open(a))) shut(a, true);
    else if (S.question === a && S.unconfirmed[doubt]) fill(a);
    lock();
  }
  /* A later read can answer what a write could not, or leave nothing to ask. */
  function settle() {
    Object.keys(S.unconfirmed).forEach(function (k) {
      var a = S.unconfirmed[k];
      if (!S.inFlight[lockOf(a)] && readSince(a) && ACTS[a.what].shows(a).yes) delete S.unconfirmed[k];
    });
    var a = S.question;
    if (a && !S.inFlight[lockOf(a)] && !ACTS[a.what].open(a)) { shut(a, true); say(a, ACTS[a.what].shows(a).t); }
  }

  /* The question itself is one node that is only ever moved, so a redraw keeps what is typed in it. */
  function openAsk(a) {
    if (S.question) shut(S.question);
    if (a.at === "table") { var was = S.said; S.said = {}; Object.keys(was).forEach(drawSaid); }
    else { delete S.open.said[a.what === "try" ? "tries" : "ai"]; show(); }
    a.node = (S.el || S.open.box).ownerDocument.createElement("div");
    a.node.className = "us-ask";
    a.node.setAttribute("role", "group");
    a.node.setAttribute("aria-labelledby", "us-q");
    a.node.addEventListener("click", answered);
    a.node.addEventListener("keydown", typed);
    S.question = a;
    place();
    fill(a, true);
    lock();
    if (S.unconfirmed[doubtOf(a)] && a.what === "unpause") load(true);
  }
  function fill(a, fresh) {
    var act = ACTS[a.what], risk = !!S.unconfirmed[doubtOf(a)], had = fresh || a.node.contains(active()) || lost();
    var b = function (does, word) { return '<button type="button" class="btn btn-quiet" data-us="' + does + '">' + word + "</button>"; };
    a.go = risk ? act.again : act.go;
    a.node.innerHTML = (a.what === "limit" ? '<label for="us-lim" id="us-q">' + esc(act.ask(a)) + '</label><div class="us-field"><span aria-hidden="true">$</span><input id="us-lim" type="text" inputmode="decimal" autocomplete="off"></div>' :
      '<p id="us-q">' + esc(risk ? act.risk(a) : act.ask(a)) + "</p>") +
      '<div class="us-btns">' + b("no", "Cancel") + (a.what === "limit" ? b("default", "Use the default") : "") + b("go", a.go) + "</div>";
    var box = a.node.querySelector("input"), now = known("limit", a.id).data;
    if (box) box.value = now.limit == null || now.uncapped ? "" : num(now.limit).toFixed(2);
    if (!had) return;
    (box || a.node.querySelector('[data-us="no"]')).focus({ preventScroll: true });
    if (box) box.setSelectionRange(0, box.value.length);
    if (a.node.scrollIntoView) a.node.scrollIntoView({ block: "nearest" });
  }
  function place() {
    var a = S.question;
    if (!a || !a.node) return;
    if (a.at === "table") { drawMore(a.id); return; }
    var slot = S.open && S.open.l.id === a.id && S.open.box.querySelector(a.what === "try" ? "#dk-tries-ask" : "#dk-ai-ask");
    if (slot && a.node.parentNode !== slot) slot.appendChild(a.node);
  }
  function shut(a, back) {
    var had = a.node.contains(active());
    if (S.question === a) S.question = null;
    a.node.remove();
    if (a.at === "table") drawMore(a.id);
    lock();
    if (back && (had || lost())) home(a);
  }
  function home(a) {
    var t = S.table && S.table.rows[a.id], spot = "[" + ACTS[a.what].attr + '="' + (a.kind || a.id) + '"]';
    if (a.at === "panel") { if (S.open) { S.open.spot = spot; refocus(); } return; }
    if (!t) return;
    var b = t.acts.querySelector(spot);
    (b && !b.disabled ? b : t.acts.children[0]).focus({ preventScroll: true });
  }
  function answered(e) {
    var a = S.question, b = e.target.closest("[data-us]");
    if (!a || !b || e.detail > 1 || S.inFlight[lockOf(a)]) return;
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
    var a = S.question;
    if (!a || e.repeat) return;
    if (e.key === "Enter" && e.target === a.node.querySelector("input")) { e.preventDefault(); a.node.querySelector('[data-us="go"]').click(); }
    // In the panel, Escape would otherwise close the whole dialog.
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!S.inFlight[lockOf(a)]) shut(a, true); }
  }
  function pressed(e) {
    var b = e.target.closest("button"), what = actionOf(b);
    if (!b || e.detail > 1) return;
    if (b.hasAttribute("data-open")) { if (S.opts && S.opts.open) S.opts.open(b.getAttribute("data-open"), b); return; }
    if (what) press(what, b.getAttribute(ACTS[what].attr), "table", (rowFor(b.getAttribute(ACTS[what].attr)) || {}).name);
  }
  function press(what, id, at, name) {
    var a = S.question, key = what + " " + id;
    if (S.inFlight[key]) return;
    if (a && lockOf(a) === key && a.at === at) { shut(a, true); return; }
    openAsk({ what: what, id: id, at: at, name: String(name || "this learner") });
  }

  function actionOf(b) { return Object.keys(ACTS).find(function (k) { return b && b.hasAttribute && b.hasAttribute(ACTS[k].attr); }); }
  function spotOf(b) { var by = b && b.getAttribute && b.getAttribute("data-d7"); if (by) return '[data-d7="' + by + '"]'; var k = actionOf(b); return k ? "[" + ACTS[k].attr + '="' + b.getAttribute(ACTS[k].attr) + '"]' : ""; }
  function lock() {
    var a = S.question;
    [S.el, S.open && S.open.box].forEach(function (at) {
      if (!at) return;
      Object.keys(ACTS).forEach(function (k) {
        at.querySelectorAll("[" + ACTS[k].attr + "]").forEach(function (b) {
          var id = k === "try" ? S.open.l.id : b.getAttribute(ACTS[k].attr);
          b.disabled = !!S.inFlight[k + " " + id];
          if (k !== "try") b.setAttribute("aria-expanded", String(!!a && a.what === k && a.id === id && at.contains(a.node)));
        });
      });
    });
    if (a && a.node) {
      var on = !!S.inFlight[lockOf(a)], box = a.node.querySelector("input"), go = a.node.querySelector('[data-us="go"]');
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
    (b || o.box.querySelector("[data-ai-limit]") || o.box).focus({ preventScroll: true });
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
  /* Seven calendar days ending today. split: the read says which spend was their own app's. */
  function days7(ai, l) {
    var row = rowFor(l.id), src = row && (row.trend || []).length ? row : ai, today = dayNow(S.data);
    var list = (src.trend || []).filter(function (d) { return d && d.date; });
    if (!list.length && ai.today) list = [Object.assign({}, ai.today, { date: today })];
    return { split: list.some(function (d) { return d.byFeature; }), pts: lastDays(today).map(function (d) { return Object.assign({ date: d }, dayOf({ trend: list }, d)); }) };
  }
  function barsHTML(week, by) {
    var n = by === "n", val = function (p) { return n ? [p.appN, p.lessonN] : [p.appUsd, p.lessonUsd]; }, word = function (v) { return n ? v.toLocaleString("en-US") : spent(v); };
    var all = function (p) { return val(p)[0] + val(p)[1]; }, top = Math.max.apply(null, week.pts.map(all)), sum = function (k) { return word(week.pts.reduce(function (a, p) { return a + val(p)[k]; }, 0)); };
    var part = function (v, s) { return v ? '<i style="height:' + pct(v, top) + "%;--tone:var(--ai-s" + s + ')"></i>' : ""; };
    return (week.split ? '<ul class="d7-key"><li style="--tone:var(--ai-s1)">Their own app <b class="num">' + sum(0) + '</b></li><li style="--tone:var(--ai-s2)">Lessons <b class="num">' + sum(1) + "</b></li></ul>" : "") +
      '<ol class="d7">' + week.pts.map(function (p, i) {
        var v = val(p), parts = week.split ? "Their own app " + word(v[0]) + ", lessons " + word(v[1]) : "", now = i === 6;
        return "<li" + (now ? ' class="now"' : "") + (parts ? ' title="' + parts + '"' : "") + '><span class="d7-bar"><span class="vh">' + esc(dayWord(p.date)) + ": </span><b" + (all(p) ? "" : ' class="muted"') + ">" + word(all(p)) + '</b><span class="vh">' + (n ? " requests" : "") + (parts ? ". " + parts : "") + ".</span>" + part(v[1], 2) + part(v[0], 1) + "</span>" +
          '<span aria-hidden="true">' + (now ? "Today" : esc(shortDay(p.date))) + ' <span class="muted">' + Number(p.date.slice(8)) + "</span></span></li>";
      }).join("") + "</ol>" + (week.split ? "" : '<p class="dk-muted">Lessons only. Their own app isn’t split out here.</p>');
  }
  function weekHTML(ai, l) {
    var week = days7(ai, l), by = (S.open && S.open.by) || "usd";
    if (!week.pts.some(function (p) { return p.lessonN || p.appN || p.lessonUsd || p.appUsd; })) return '<section class="ld-blk"><h3>Last 7 days</h3><p class="dk-muted">No AI use in the last 7 days.</p></section>';
    return '<section class="ld-blk ai-viz d7-card"><div class="wl-top"><h3>Last 7 days</h3><div class="switcher" role="group" aria-label="Show">' + [["usd", "Spend"], ["n", "Requests"]].map(function (x) {
      return '<button type="button" data-d7="' + x[0] + '" aria-pressed="' + (by === x[0]) + '">' + x[1] + "</button>";
    }).join("") + '</div></div><div id="dk-d7">' + barsHTML(week, by) + "</div></section>";
  }
  function aiTabHTML(ai, l) {
    var side = '<div class="ai-side">' + (ai && !ai.fail && !ai.metered ? "" : aiFlagsHTML(l)) + TRIES_SLOT + "</div>", low = function (first) { return '<div class="ai-low">' + first + side + "</div>"; };
    var said = function (title, why, wait) { return '<section class="ld-blk' + (wait ? " ai-wait" : "") + '"><h3>' + title + '</h3><p class="dk-muted">' + why + "</p></section>"; };
    var head = '<div class="ai-top"><h3>AI today</h3><p class="dk-muted">Both reset at midnight Eastern.</p></div>';
    if (!ai) return head + '<div class="ai-two">' + said("Lessons", "Loading their AI use…", true) + said("Their own app", "Loading…", true) + "</div>" + low(said("Last 7 days", "Loading…", true));
    if (ai.fail) return low(said("AI today", esc(ai.fail)));
    if (!ai.metered) return low(said("AI today", "The AI meter isn’t switched on, so there’s no AI use to show."));
    var t = ai.today || {}, u = num(t.usd), lim = ai.limit == null || ai.uncapped ? null : num(ai.limit), st = status(ai), by = t.byFeature || {}, gw = by[GW_FEATURE] || {};
    var card = function (title, chip, money, of, bar, rows, acts) {
      return '<section class="ld-blk ai-c"><div class="wl-top"><h3>' + title + "</h3>" + chip + '</div><p class="meter"><b class="num">' + spent(money) + '</b> <span class="muted">' + of + "today</span></p>" + bar +
        "<dl>" + rows.map(function (r) { return "<div><dt>" + r[0] + '</dt><dd class="num">' + num(r[1]).toLocaleString("en-US") + "</dd></div>"; }).join("") + "</dl>" + acts + "</section>";
    };
    return head + '<div class="ai-two">' +
      card("Lessons", '<span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span>", u, lim == null ? "" : "of " + usd(lim) + " ", lim == null ? "" : barHTML(pct(u, lim), st), [["Requests", t.n], ["Of those, Ask", (by[ASK_FEATURE] || {}).n]],
        '<div class="row-acts">' + (ai.paused ? '<button type="button" class="btn btn-quiet btn-sm" data-ai-unpause="' + esc(l.id) + '">Unpause</button>' : "") +
        '<button type="button" class="btn btn-quiet btn-sm" data-ai-limit="' + esc(l.id) + '">Set limit</button></div>' +
        '<div id="dk-ai-ask"></div><p class="us-said" id="dk-ai-msg" role="status" aria-live="polite"></p>') +
      card("Their own app", "", gw.usd, "", "", [["Requests", gw.req], ["Answered", gw.n], ["Busiest minute", gw.peak]], "") + "</div>" + low(weekHTML(ai, l));
  }

  /* Adding a try only raises today's allowance: past attempts, scores and reports stay as they are. The block has
     its own slot, so the meter's redraws keep it. */
  var TRIES_SLOT = '<div class="ld-blk" id="dk-tries" aria-labelledby="dk-tries-h"></div>';
  var TRY_WORD = { iv: "AI interview", sd: "System design" }, TRY_LOW = { iv: "AI interview", sd: "system design" };
  function clock(iso) { var d = new Date(String(iso || "")); return isNaN(d) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
  function triesHTML(t, l) {
    var h = '<h3 id="dk-tries-h">Practice tries today</h3>';
    var kinds = t.data.kinds;
    if (t.fail) return h + '<p class="dk-muted">' + esc(t.fail) + "</p>";
    if (t.data.practice) return h + '<p class="dk-muted">Practice logins have no daily limit.</p>';
    if (!kinds) return h + '<p class="dk-muted">Loading their tries…</p>';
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
    var k = known("try", id), from, landed, r;
    if (!force && (k.wait || Date.now() - k.at < 30000)) return k.wait;
    var wait = k.wait = new Promise(function (ok) { landed = ok; });
    from = turn();
    try { r = await S.api("/trainer/attempts?id=" + encodeURIComponent(id)); } catch (e) { r = { ok: false, status: 0 }; }
    if (k.wait === wait) k.wait = null;
    if (r && r.ok && r.data && (r.data.practice || Array.isArray(r.data.kinds))) learn("try", id, from, { practice: !!r.data.practice, kinds: r.data.kinds });
    else if (from > k.from && force && k.data.kinds) k.at = 0;
    else if (from > k.from) {
      k.at = Date.now(); k.data = {};
      k.fail = r && r.status === 403 ? "You can only see tries for learners in cohorts you train." : "Their tries didn’t load. Reopen this learner to try again.";
    }
    landed();
    settle();
    drawTries(id);
  }
  function drawTries(id) { if (S.open && S.open.l.id === id) paint(fillTries); }
  function fillTries() {
    var l = S.open.l, slot = S.open.box.querySelector("#dk-tries");
    if (!slot) return;
    if (l.role === "practice") { slot.hidden = true; return; }    // practice logins have no daily cap
    slot.innerHTML = triesHTML(known("try", l.id), l);
    slot.querySelectorAll("[data-try-add]").forEach(function (b) {
      b.addEventListener("keydown", held);
      b.addEventListener("click", function (e) { if (!(e.detail > 1)) addTry(l, b.getAttribute("data-try-add")); });
    });
  }
  /* Every redraw of the panel. The focus goes back once, after the last part is drawn: sooner, the page is still short and the panel's scroll moves. */
  function paint(draw) {
    var o = S.open, a = active(), mine = S.question && S.question.at === "panel" && S.question.node.contains(a) ? a : null;
    if (a && !mine && o.box.contains(a)) o.spot = spotOf(a) || o.spot;
    draw();
    place();
    if (mine) mine.focus({ preventScroll: true });
    show();
    lock();
  }
  function panelHas(id) { var o = S.open, d = o && o.box.closest("dialog"); return !!o && o.l.id === id && o.box.isConnected !== false && (!d || d.open); }
  function show() {
    var o = S.open;
    [["ai", "#dk-ai-msg"], ["tries", "#dk-tries-msg"]].forEach(function (x) { var m = o && o.box.querySelector(x[1]); if (m) tell(m, o.said[x[0]]); });
  }
  function addTry(l, kind) {
    var a = { what: "try", id: l.id, kind: kind, at: "panel", name: l.name };
    if (S.unconfirmed[doubtOf(a)]) openAsk(a); else return send(a, { kind: kind });
  }
  function renderPanel(box, ai, l, refresh, onTries) {
    if (!box) return;
    if (!S.open || S.open.box !== box) {
      if (S.question && S.question.at === "panel") shut(S.question);
      // The desk draws the panel first and then asks for the learner's own meter (ai), so that read is no older than this.
      S.open = { box: box, spot: "", said: {}, from: turn() };
    }
    S.open.l = l; S.open.refresh = refresh;
    if (ai && ai.metered) {
      ai = Object.assign({}, ai, { id: l.id });
      learnMeter(ai, S.open.from);
      ai = latest(ai);
    }
    settle();
    if (S.el) { var c = cohortNow(), v = viewOf(c); drawTop(v); drawTable(v, c); }
    paint(function () {
      box.innerHTML = aiTabHTML(ai, l);
      fillTries();
      box.querySelectorAll("[data-d7]").forEach(function (b, i, both) {
        b.addEventListener("click", function () {
          S.open.by = b.getAttribute("data-d7");
          both.forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
          box.querySelector("#dk-d7").innerHTML = barsHTML(days7(ai, l), S.open.by);
        });
      });
      ["limit", "unpause"].forEach(function (what) {
        var b = box.querySelector("[" + ACTS[what].attr + "]");
        if (!b) return;
        b.addEventListener("keydown", held);
        b.addEventListener("click", function (e) { if (!(e.detail > 1)) press(what, l.id, "panel", l.name); });
      });
    });
    var tries = known("try", l.id);
    if (S.api && l.role !== "practice" && (tries.wait || Date.now() - tries.at >= 30000)) loadTries(l.id, false).then(onTries || function () {});
  }

  /* Lesson spend (today.usd) and app spend (byFeature["learner-gateway"]) are separate budgets, added here. */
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
      '<div class="tbl-wrap" id="aic-tbl" hidden></div></div>';
  }
  /* site is null for trainers who aren't owners. */
  var METERS = ["Lessons", "Learner apps", "Trainer keys"];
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
  function tableHTML() {
    var heads = C.days.map(function (d, i) { return endWord(i) || dayWord(d); });
    return '<table class="rt us-days"><caption class="vh">' + (C.metric === "usd" ? "Spend" : "Requests") + ', lessons and apps together, by day</caption><thead><tr><th scope="col">Learner</th>' +
      heads.map(function (h) { return '<th scope="col" class="num-r">' + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      C.all.map(function (l) { return '<tr><th scope="row">' + esc(l.name) + "</th>" + l.pts.map(function (p, i) { return '<td class="num-r" data-l="' + heads[i] + '">' + fmtV(val(p)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  }
  /* A cohort with no use yet says so under its own name. A read that failed or hasn't landed keeps its own words. */
  function stateWord(is) {
    if (is === "off") return "The AI meter isn’t switched on, so there’s no AI use to show.";
    if (is !== "empty") return "";
    var c = cohortNow(), name = everyone(c) || !(S.opts && S.opts.label) ? "" : String(S.opts.label(c) || "");
    return "No AI use in " + (name || "any cohort") + " yet. " + (name ? "Its" : "The") + " chart and table show here after the first learner uses it.";
  }
  function renderChart() {
    var el = C.el, v = viewOf(cohortNow()), $ = function (q) { return el.querySelector(q); };
    if (!el) return;
    var said = stateWord(v.is);
    if (!$("#aic-box")) { el.innerHTML = chartShell(); wireChart(); }
    put($("#aic-note"), v.is === "failed" ? failHTML(S.err) : said ? "<p>" + esc(said) + "</p>" : "");
    var ok = v.is === "ok", cd = ok ? chartLines(S.data, cohortNow()) : { days: [], lines: [], all: [] };
    C.days = cd.days; C.lines = cd.lines; C.all = cd.all; C.focus = Math.max(0, Math.min(C.focus, 6));
    $("#aic-draw").hidden = $(".seg").hidden = !ok && v.is !== "wait";
    $("#aic-wait").hidden = ok;
    $("#aic-box").hidden = $("#aic-more").hidden = !ok;
    $("#aic-sub").textContent = "Lessons and their own apps together." + (C.lines.some(function (l) { return l.other; }) ? " The three highest, and everyone else." : "");
    $("#aic-tbl").innerHTML = ok ? tableHTML() : "";
    if (!ok) $("#aic-ends").innerHTML = "";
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
      S.el = el; S.opts = opts || {}; S.top = S.opts.top || null; S.site = S.opts.site || null; S.api = S.api || S.opts.api; S.live = !S.opts.wait;
      renderRoster();
      return S.live ? load(false) : Promise.resolve(null);
    },
    mountChart: function (el) { C.el = el; renderChart(); return S.live ? load(false) : Promise.resolve(null); },
    drawChart: drawChart,
    use: function (api) { S.api = api; },
    load: load,
    renderRoster: renderRoster,
    renderPanel: renderPanel,
    used: used,
    spent: spent,
    lastAlert: lastAlert,
    alertsRead: function () { return !!(S.data && Array.isArray(S.data.events)); },
    _test: { state: S, triesHTML: triesHTML, chartLines: chartLines, siteHTML: siteHTML, rosterHTML: rosterHTML, aiTabHTML: aiTabHTML, parseLimit: parseLimit, lastAlert: lastAlert, ASK_FEATURE: ASK_FEATURE }
  };
})(typeof window !== "undefined" ? window : globalThis);
