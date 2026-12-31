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
    var was = known("limit", r.id).data;
    // The panel's own read is not the meter's, and it carries no limits. What was read stays until a read brings new ones.
    learn("limit", r.id, from, { limit: r.limit == null ? null : r.limit, uncapped: r.uncapped != null ? !!r.uncapped : r.limit == null && !!was.uncapped,
      limits: r.limits !== undefined ? r.limits : was.limits });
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
    { head: "Platform", html: function (r) {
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
  /* A learner stopped by their daily limit is raised past it, where the service takes a dollar amount and this trainer
     may raise one. A loop or a cool-down is still an unpause, and so is every pause on today's service. */
  function raises(r) { var L = limitsOf(r); return !!(L && L.canRaise && r.paused && r.paused.reason === "daily_cap"); }
  function openersOf(r) { return [r.paused && !raises(r) ? "unpause" : "limit"].concat(known("endkey", r.id).data.active ? ["endkey"] : []); }
  function openerWord(what, r) { return what === "limit" && raises(r) ? "Raise limit" : ACTS[what].opener; }
  function openerHTML(what, r) {
    var act = ACTS[what], word = openerWord(what, r);
    return '<button type="button" class="btn btn-quiet btn-sm" aria-label="' + word + " for " + esc(r.name) + '" ' + act.attr + '="' + esc(r.id) + '">' + word + "</button>";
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
  /* The list is read a page at a time, never all at once. A row someone is working in stays on the page they are on. */
  var PAGE = 8;
  function busyRow(id) {
    var a = S.question;
    return !!(S.said[id] || (a && a.at === "table" && a.id === id) ||
      Object.keys(S.inFlight).some(function (k) { return k.slice(k.indexOf(" ") + 1).indexOf(id) === 0; }) ||
      Object.keys(S.unconfirmed).some(function (k) { return S.unconfirmed[k].id === id; }));
  }
  function pageOf(rows) {
    var all = sorted(rows), pages = Math.max(1, Math.ceil(all.length / PAGE));
    CH.page = Math.max(0, Math.min(num(CH.page), pages - 1));
    var from = CH.page * PAGE, list = all.slice(from, from + PAGE);
    all.forEach(function (r) { if (list.indexOf(r) < 0 && busyRow(r.id)) list.push(r); });
    return { list: list, all: all, pages: pages, from: from };
  }
  function pageArrow(dir, on) {
    return '<button type="button" class="icon-btn" data-us-page="' + dir + '" aria-label="' + (dir < 0 ? "Previous" : "Next") + ' learners"' + (on ? "" : " disabled") + '>' +
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="' + (dir < 0 ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6") + '"/></svg></button>';
  }
  function cardHeadHTML(p) {
    return '<h2 class="sub-h" id="us-list-h">Learners</h2><p>Today. Paused first, then near their limit, then the rest by name</p>' +
      '<span class="mk-pg"><span role="status">' + (p.from + 1) + " to " + Math.min(p.from + PAGE, p.all.length) + " of " + p.all.length + "</span>" +
      pageArrow(-1, CH.page > 0) + pageArrow(1, CH.page < p.pages - 1) + "</span>";
  }
  function rosterHTML(data, cohort, p) {
    var many = everyone(cohort);
    return '<div class="mk-hd">' + cardHeadHTML(p) + '</div><table class="rt us-tbl"><caption class="vh">AI use today, by learner</caption>' + headHTML() +
      p.list.map(function (r) { return rowHTML(r, data, many); }).join("") + "</table>";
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
    var many = everyone(c), live = S.table && S.many === many, p = pageOf(v.rows);
    if (!live) {
      S.many = many;
      el.innerHTML = rosterHTML(S.data, c, p);
      var table = el.querySelector("table");
      if (!table) return;
      S.table = { node: table, rows: {}, head: el.querySelector(".mk-hd") };
      table.querySelectorAll("[data-us-row]").forEach(keep);
      table.addEventListener("click", pressed);
      table.addEventListener("keydown", held);
      el.addEventListener("click", paged);
    }
    var t = S.table, shown = {};
    put(t.head, cardHeadHTML(p));
    p.list.forEach(function (r) {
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
    var now = Array.from(t.node.querySelectorAll("[data-us-row]")), want = sorted(p.list).map(function (r) { return t.rows[r.id].node; });
    if (want.some(function (n, i) { return n !== now[i]; })) want.forEach(function (n) { t.node.appendChild(n); });
  }
  function paged(e) {
    var b = e.target.closest("[data-us-page]");
    if (!b || b.disabled) return;
    CH.page = num(CH.page) + Number(b.getAttribute("data-us-page"));
    renderRoster();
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
      var had2 = t.acts.querySelector("[" + ACTS[what].attr + "]");
      if (had2) { var w = openerWord(what, r); if (had2.textContent !== w) { had2.textContent = w; had2.setAttribute("aria-label", w + " for " + r.name); } return; }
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

  /* The bar above the cards: the day, week or month on show, who is paused or near their limit, and the pick. */
  function countsHTML(v) {
    var count = function (is) { return v.rows.filter(function (r) { return status(r).is === is; }).length; };
    if (v.is === "wait") return '<span class="mk-now"><span class="bone" data-n="s"></span></span>';
    if (v.is !== "ok" && v.is !== "empty") return "";
    return '<span class="mk-now"><b>' + count("paused") + '</b> paused now</span><span class="mk-now"><b>' + count("near") + "</b> near their daily limit</span>";
  }
  function failHTML(words) { return "<p>" + esc(words) + '</p><button type="button" class="btn btn-quiet" data-us-again>Try again</button>'; }
  function put(at, html) { if (at && at.usHtml !== html) { at.usHtml = html; at.innerHTML = html; } }
  function drawTop(v) {
    var top = S.top;
    if (!top) return;
    if (!top.querySelector(".us-line")) {
      top.innerHTML = '<div class="us-line"></div><div class="us-fail" role="status"></div><p class="us-said" role="status"></p>';
      top.addEventListener("click", again);
      top.addEventListener("click", costPressed);
    }
    var line = top.querySelector(".us-line");
    if (!line.querySelector(".mk-bar")) line.innerHTML = spanBarHTML("aic-h", "h2");
    syncBar(line, countsHTML(v));
    put(top.querySelector(".us-fail"), v.old ? failHTML(S.err + " These numbers were read " + when(S.readAt) + ".") : "");
    tell(top.querySelector(".us-said"), S.said[""]);
  }
  async function again(e) {
    if (!e.target.closest("[data-us-again]") || S.loading) return;
    await load(true);
    var h = S.top && S.top.querySelector("#aic-h");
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
      S.shownCohort = c; S.table = null; S.said = {}; CH.page = 0;
      if (S.question && S.question.at === "table") shut(S.question);
    }
    // A cohort whose read just failed waits for Try again, or this would loop.
    if (S.live && S.api && !covers(c) && !S.loading && S.triedCohort !== c) load(false);
    dayShown();
    var v = viewOf(c);
    settle();
    drawTop(v);
    drawTable(v, c);
    deskCost(v);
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
      told: function (r) {
        var d = r.data || {}, now = d.limit;
        // stopped says whether each budget still holds them after the save, which a raise too small does not change.
        if (d.limits !== undefined) return { limits: d.limits, stopped: d.stopped || null };
        return typeof now === "number" ? { limit: now, uncapped: false } : { limit: undefined, uncapped: undefined };
      },
      done: function (a) {
        var d = known("limit", a.id).data, L;
        if (a.lims) {
          L = limitsOf({ limits: d.limits });
          return L ? "Saved. " + a.name + "’s limits read " + money0(L.platform.typed) + " for Platform and " + money0(L.apps.typed) + " for Their apps" + forWord(L.platform.when) + "." + stoppedWord(d.stopped) : "Saved.";
        }
        return "Saved. " + (d.limit !== undefined ? a.name + "’s limit is " + usd(d.limit) + " a day." : a.sent === null ? a.name + " is back on the default limit." : "The limit sent for " + a.name + " was " + usd(a.sent) + " a day.");
      },
      open: function () { return true; },
      read: readMeter,
      was: function (a) { return known("limit", a.id).data.limit; },
      shows: function (a) {
        var d = known("limit", a.id).data, now = d.limit, L;
        if (!a.lims) return { yes: a.sent === null ? now !== a.was : now === a.sent, t: now == null ? "They have no limit now." : "Their limit reads " + usd(now) + " a day now." };
        L = limitsOf({ limits: d.limits });
        if (!L) return { yes: false, t: "Their limits couldn’t be read." };
        var yes = true;
        ["platform", "apps"].forEach(function (k) {
          var want = a.send[k], at = L[k];
          if (want === undefined) return;
          if (want === null) { if (at.typed != null && at.base != null && Math.abs(at.typed - at.base) > 0.004) yes = false; }
          else if (at.typed == null || Math.abs(num(at.typed) - want) > 0.004 || at.when !== a.send.when) yes = false;
        });
        return { yes: yes, t: "Platform reads " + money0(L.platform.typed) + " and Their apps " + money0(L.apps.typed) + " now," + (forWord(L.platform.when) || " until someone changes them") + "." };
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
    var d = r.data || {}, bound = d.max != null ? d.max : d.base;
    return (err === "owner_only_over_limit" ? "They’re over their daily limit, so only the program owner can unpause them." :
      err === "owner_only_raise" ? "Only the program owner can raise a limit above the default" + (bound == null ? "" : ", which is " + usd(bound) + " a day") + "." :
      err === "above_site_limit" ? "That’s more than the whole site allows in a day" + (bound == null ? "" : ", which is " + money0(bound)) + "." :
      err === "bad_limit" ? "That isn’t a dollar amount the service will take." :
      err === "bad_scope" ? "That isn’t a length of time the service will take." :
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
    a.node.addEventListener("input", function () { if (S.question === a && a.lims) noteForm(a); });
    S.question = a;
    place();
    fill(a, true);
    lock();
    if (S.unconfirmed[doubtOf(a)] && a.what === "unpause") load(true);
  }
  function limsOf(id) { return limitsOf({ limits: known("limit", id).data.limits }); }
  function fill(a, fresh) {
    var act = ACTS[a.what], risk = !!S.unconfirmed[doubtOf(a)], had = fresh || a.node.contains(active()) || lost();
    var b = function (does, word) { return '<button type="button" class="btn btn-quiet" data-us="' + does + '">' + word + "</button>"; };
    a.go = risk ? act.again : act.go;
    if (a.what === "limit") { a.lims = limsOf(a.id); a.send = a.send || { when: "today" }; }
    a.node.classList.toggle("mk-lim", !!a.lims);
    a.node.innerHTML = (a.what !== "limit" ? '<p id="us-q">' + esc(risk ? act.risk(a) : act.ask(a)) + "</p>" :
      a.lims ? limitFormHTML(a) :
      '<label for="us-lim" id="us-q">' + esc(act.ask(a)) + '</label><div class="us-field"><span aria-hidden="true">$</span><input id="us-lim" type="text" inputmode="decimal" autocomplete="off"></div>') +
      '<div class="us-btns">' + b("no", "Cancel") + (a.what === "limit" ? b("default", "Use the default") : "") + b("go", a.go) + "</div>";
    var box = a.node.querySelector("input"), now = known("limit", a.id).data;
    if (a.lims) limitFields(a).forEach(function (f) {
      var at = a.node.querySelector('[data-us-lim="' + f.k + '"]');
      if (at) at.value = f.lim.typed == null ? "" : num(f.lim.typed).toFixed(2);
    });
    else if (box) box.value = now.limit == null || now.uncapped ? "" : num(now.limit).toFixed(2);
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
    var a = S.question, how = e.target.closest("[data-us-for]"), b = e.target.closest("[data-us]");
    if (!a || e.detail > 1 || S.inFlight[lockOf(a)]) return;
    if (how && a.lims) { pickHow(a, how); return; }
    if (!b) return;
    var does = b.getAttribute("data-us");
    if (does === "no") { shut(a, true); return; }
    if (a.what !== "limit") { send(a, a.kind ? { kind: a.kind } : {}); return; }
    if (a.lims) { saveLimits(a, does); return; }
    var box = a.node.querySelector("input"), p = does === "default" ? { ok: true, usd: null } : parseLimit(box.value);
    var bad = !p.ok || (does === "go" && p.usd === null);
    if (bad) box.setAttribute("aria-invalid", "true"); else box.removeAttribute("aria-invalid");
    if (bad) { say(a, "Enter a dollar amount like 0.50, or press Use the default.", true); box.focus(); return; }
    send(a, { usd: p.usd });
  }
  function pickHow(a, how) {
    var when = how.getAttribute("data-us-for"), back = a.node.querySelector("[data-us-back]");
    a.send.when = when;
    a.node.querySelectorAll("[data-us-for]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === how)); });
    if (back) back.textContent = backWord(a);
  }
  function saveLimits(a, does) {
    if (does === "default") { a.send = { platform: null, apps: null, when: "changed" }; send(a, limitBody(a)); return; }
    var got = readForm(a), bad;
    if (got.bad) { say(a, got.bad, true); bad = a.node.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); return; }
    if (got.send.platform === undefined && got.send.apps === undefined) {
      if (got.send.when === (a.lims.platform.when || "changed")) { say(a, "Change an amount or how long first, or press Cancel.", true); return; }
      ["platform", "apps"].forEach(function (k) { if (a.lims[k].typed != null) got.send[k] = a.lims[k].typed; });
      if (got.send.platform === undefined && got.send.apps === undefined) { say(a, "Set an amount first: there is no limit to hold for " + forWord(got.send.when).trim() + ".", true); return; }
    }
    a.send = got.send;
    send(a, limitBody(a));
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
  var COST_SPOT = ["data-cost-go", "data-cost-span", "data-cost-metric", "data-cost-tbl"];
  function spotOf(b) {
    var k = actionOf(b), was = b && b.getAttribute && COST_SPOT.filter(function (a) { return b.hasAttribute(a); })[0];
    if (was) return "[" + was + '="' + b.getAttribute(was) + '"]';
    return k ? "[" + ACTS[k].attr + '="' + b.getAttribute(ACTS[k].attr) + '"]' : "";
  }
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
    [S.top, CH.el].forEach(function (at) {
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
  // What the openers read: the learner's row from the meter where there is one, else the panel's own read.
  /* A learner opened without the Usage tab has no meter read, so their limits and who may raise are unknown and the
     panel would fall back to today's one amount. The read is asked for once, and the panel is drawn again when it lands. */
  function askMeter(l) {
    var c = cohortNow();
    if (!S.api || S.loading || covers(c) || S.triedCohort === c) return;
    load(false).then(function () { if (S.open && S.open.refresh && panelHas(l.id)) S.open.refresh(); });
  }
  function panelRow(ai, l) {
    var row = rowFor(l.id);
    return row || { id: l.id, name: l.name, paused: ai && ai.paused, limits: ai && ai.limits };
  }
  function aiTabHTML(ai, l) {
    var side = '<div class="ai-side ai-side-2">' + (ai && !ai.fail && !ai.metered ? "" : aiFlagsHTML(l)) + TRIES_SLOT + "</div>", low = function (first) { return (first || "") + side; };
    var said = function (title, why, wait) { return '<section class="ld-blk' + (wait ? " ai-wait" : "") + '"><h3>' + title + '</h3><p class="dk-muted">' + why + "</p></section>"; };
    var head = '<div class="ai-top"><h3>AI today</h3><p class="dk-muted">Both reset at midnight Eastern.</p></div>';
    if (!ai) return head + '<div class="ai-two">' + said("Platform", "Loading their AI use…", true) + said("Their apps", "Loading…", true) + "</div>" + low();
    if (ai.fail) return low(said("AI today", esc(ai.fail)));
    if (!ai.metered) return low(said("AI today", "The AI meter isn’t switched on, so there’s no AI use to show."));
    var t = ai.today || {}, u = num(t.usd), lim = ai.limit == null || ai.uncapped ? null : num(ai.limit), st = status(ai), by = t.byFeature || {}, gw = by[GW_FEATURE] || {};
    var card = function (title, chip, money, of, bar, rows, acts) {
      return '<section class="ld-blk ai-c"><div class="wl-top"><h3>' + title + "</h3>" + chip + '</div><p class="meter"><b class="num">' + spent(money) + '</b> <span class="muted">' + of + "today</span></p>" + bar +
        "<dl>" + rows.map(function (r) { return "<div><dt>" + r[0] + '</dt><dd class="num">' + num(r[1]).toLocaleString("en-US") + "</dd></div>"; }).join("") + "</dl>" + acts + "</section>";
    };
    return panelCostHTML(ai, l) + head + '<div class="ai-two">' +
      card("Platform", '<span class="wst" data-on="' + st.on + '">' + esc(st.w) + "</span>", u, lim == null ? "" : "of " + usd(lim) + " ", lim == null ? "" : barHTML(pct(u, lim), st), [["Requests", t.n], ["Of those, Ask", (by[ASK_FEATURE] || {}).n]],
        '<div class="row-acts">' + (ai.paused && !raises(panelRow(ai, l)) ? '<button type="button" class="btn btn-quiet btn-sm" data-ai-unpause="' + esc(l.id) + '">Unpause</button>' : "") +
        openerHTML("limit", panelRow(ai, l)) + "</div>" +
        '<div id="dk-ai-ask"></div><p class="us-said" id="dk-ai-msg" role="status" aria-live="polite"></p>') +
      card("Their apps", "", gw.usd, "", "", [["Requests", gw.req], ["Answered", gw.n], ["Busiest minute", gw.peak]], "") + "</div>" + low();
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
    S.open.l = l; S.open.refresh = refresh; S.open.ai = ai;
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
      var cost = box.querySelector("#dk-cost");
      if (cost) { cost.addEventListener("click", costPressed); syncBar(cost, ""); }
      panelCostDraw(ai, l);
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

  /* ---------- Cost over time ----------
     Platform (the site's own AI) and Their apps (the apps learners build) are two budgets. They are drawn apart and
     never added together. Days are the meter's own Eastern days, as "YYYY-MM-DD" strings, so no clock here turns one
     day into another. */
  var KINDS = [
    { k: "platform", head: "Platform", src: "The site’s own AI, on the Anthropic key", tone: 2 },
    { k: "apps", head: "Their apps", src: "The apps learners build, on the Bedrock key", tone: 1 }
  ];
  var MONTH_WORD = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function dnum(iso) { var p = String(iso || "").split("-"); return p.length === 3 ? Date.UTC(+p[0], +p[1] - 1, +p[2]) : NaN; }
  function diso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function shift(iso, days) { return diso(dnum(iso) + days * 864e5); }
  function monday(iso) { var w = new Date(dnum(iso)).getUTCDay(); return shift(iso, w === 0 ? -6 : 1 - w); }
  function monthFirst(iso) { return String(iso).slice(0, 8) + "01"; }
  function monthLast(iso) { var p = String(iso).split("-"); return diso(Date.UTC(+p[0], +p[1], 1) - 864e5); }
  function within(d, a, z) { return dnum(d) >= dnum(a) && dnum(d) <= dnum(z); }
  function dayLabel(iso) { return dayWord(iso, { month: "short", day: "numeric" }); }
  function lastDays(at) { var out = [], i; for (i = 6; i >= 0; i--) out.push(shift(at, -i)); return out; }

  function weekBuckets(at, today) {
    var z = monthLast(at), out = [], from = monthFirst(at), to;
    while (dnum(from) <= dnum(z)) {
      to = shift(monday(from), 6);
      if (dnum(to) > dnum(z)) to = z;
      out.push({ from: from, to: to, label: within(today, from, to) ? "This week" : dayLabel(from) });
      from = shift(to, 1);
    }
    return out;
  }
  function monthBuckets(at) {
    var z = monthLast(at), out = [], d = monthFirst(at);
    while (dnum(d) <= dnum(z)) { out.push({ from: d, to: d, label: dayLabel(d) }); d = shift(d, 1); }
    return out;
  }
  function everyTick(b) { return b.map(function (x, i) { return [i, x.label]; }); }
  /* Daily: the seven days ending on the day shown. Weekly: that month's weeks, Monday to Sunday, cut at the month's
     edges. Monthly: that month's days, each one the month's running total. */
  var SPANS = {
    day: {
      word: "Daily", unit: "today", by: "day",
      title: function (at) { return dayWord(at, { weekday: "long", month: "short", day: "numeric" }); },
      period: function (at) { return { from: at, to: at }; },
      buckets: function (at, today) { return lastDays(at).map(function (d) { return { from: d, to: d, label: d === today ? "Today" : shortDay(d) }; }); },
      ticks: everyTick,
      step: function (at, n) { return shift(at, n); }
    },
    week: {
      word: "Weekly", unit: "this week", by: "week",
      title: function (at) { return "Week of " + dayLabel(monday(at)); },
      period: function (at, today) {
        var b = weekBuckets(at, today).filter(function (x) { return within(at, x.from, x.to); })[0];
        return { from: b.from, to: b.to };
      },
      buckets: weekBuckets,
      ticks: everyTick,
      step: function (at, n) { return shift(monday(at), 7 * n); }
    },
    month: {
      word: "Monthly", unit: "this month", by: "week", run: true,
      title: function (at) { return MONTH_WORD[+String(at).slice(5, 7) - 1]; },
      period: function (at) { return { from: monthFirst(at), to: at }; },
      buckets: monthBuckets,
      ticks: function (b, at, today) {
        var last = b.length - 1, here = b.length, i;
        for (i = 0; i < b.length; i++) if (b[i].from === at) here = i;
        var out = [[0, dayLabel(b[0].from)], [7, "8"], [14, "15"], [last, String(last + 1)]];
        if (here > 15 && here < last - 2) out.splice(3, 0, [here, at === today ? "Today" : String(here + 1)]);
        return out;
      },
      step: function (at, n) { return n < 0 ? monthLast(shift(monthFirst(at), -1)) : monthFirst(shift(monthLast(at), 1)); }
    }
  };
  // The day shown never runs past the meter's own day, and a step into the week or month holding it lands on it.
  function normAt(mode, at, today) {
    if (!at || isNaN(dnum(at)) || dnum(at) >= dnum(today)) return today;
    if (mode === "week" && monday(at) === monday(today)) return today;
    if (mode === "month" && String(at).slice(0, 7) === today.slice(0, 7)) return today;
    return at;
  }

  /* ---------- What the burn service says ----------
     Every name the service uses for limits and history is read here and nowhere else, so a change to one of them is a
     change to this block. A learner with no limits is on today's service: one dollar amount, and no history route. */
  // A kind the record has no row for is a gap. Only a row of its own is a number, and a zero in one is a real zero.
  function pairOf(x) { return x == null ? null : { usd: num(x.usd), n: num(x.n) }; }
  /* usd is the figure in force and takes in an unpause's extra allowance for the day; typed is the figure a trainer
     set, which is what the form shows and what a save is measured against. Who may raise is said once, for the whole
     read, not per learner. */
  function limitsOf(r) {
    var l = r && r.limits;
    if (!l || typeof l !== "object" || (!l.platform && !l.apps)) return null;
    var one = function (k) {
      var x = l[k] || {}, now = x.usd == null ? null : num(x.usd), allow = num(x.allowance);
      var typed = now == null ? null : now - allow;
      return { usd: now, typed: typed, allow: allow, base: x.base == null ? null : num(x.base), when: x["for"] == null ? null : String(x["for"]) };
    };
    return { platform: one("platform"), apps: one("apps"), canRaise: !!(S.data && S.data.canRaise) };
  }
  // Absent leaves a limit alone, so only what the trainer changed is sent. null is the default.
  function limitBody(a) {
    var b = { id: a.id };
    if (a.send.platform !== undefined) b.platform = a.send.platform;
    if (a.send.apps !== undefined) b.apps = a.send.apps;
    b["for"] = a.send.when;
    return b;
  }
  /* The meter's own `today` is the live number. The record may not hold today's row yet, and never holds the part of
     today still being spent, so today is always taken from the meter and put in the record's place. */
  function todayPair(t) {
    var gw = ((t && t.byFeature) || {})[GW_FEATURE] || {};
    return { platform: { usd: num(t && t.usd), n: num(t && t.n) }, apps: { usd: num(gw.usd), n: num(gw.n) } };
  }
  function siteTodayPair(s) {
    var k = s && s.kinds;
    if (k && (k.platform || k.apps)) return { platform: pairOf(k.platform) || { usd: 0, n: 0 }, apps: pairOf(k.apps) || { usd: 0, n: 0 } };
    return todayPair(s);
  }
  function sumToday(rows) {
    var out = { platform: { usd: 0, n: 0 }, apps: { usd: 0, n: 0 } };
    (rows || []).forEach(function (r) {
      var one = todayPair(r && r.today);
      ["platform", "apps"].forEach(function (k) { out[k].usd += one[k].usd; out[k].n += one[k].n; });
    });
    return out;
  }
  function withToday(h, rows) {
    if (h.is !== "ok" || !CH.today) return h;
    h.days[CH.today] = sumToday(rows);
    if (h.site && S.data && S.data.site) h.site[CH.today] = siteTodayPair(S.data.site);
    if (!h.since || dnum(CH.today) < dnum(h.since)) h.since = CH.today;
    return h;
  }
  function historyPath(q) {
    return "/trainer/burn/history?from=" + q.from + "&to=" + q.to +
      (q.cohort ? "&cohort=" + encodeURIComponent(q.cohort) : "") + (q.id ? "&id=" + encodeURIComponent(q.id) : "");
  }
  /* none: this service has no history route. failed: it has one and it didn't answer. Days with no row are absent, so
     a day before "since" is a gap in the record and a day after it is a real zero. */
  function historyOf(res) {
    var d = res && res.data, days = {}, site = {};
    if (res && (res.status === 404 || res.status === 501)) return { is: "none" };
    if (!res || !res.ok || !d || !Array.isArray(d.days)) return { is: "failed" };
    var first = "";
    var put = function (at, row) {
      if (!row || !row.date) return;
      at[row.date] = { platform: pairOf(row.platform), apps: pairOf(row.apps) };
      if (at === days && (!first || dnum(row.date) < dnum(first))) first = row.date;
    };
    d.days.forEach(function (row) { put(days, row); });
    (Array.isArray(d.site) ? d.site : []).forEach(function (row) { put(site, row); });
    // since is not written until the first nightly rollup, so until then the record starts at its own first day.
    return { is: "ok", since: d.since || first, days: days, site: Array.isArray(d.site) ? site : null, limits: d.limits || null };
  }
  // Today's service keeps seven days of each learner's own trend. Lesson spend is Platform; the gateway is Their apps.
  function daysFromRows(rows) {
    var days = {}, since = "";
    rows.forEach(function (r) {
      (r.trend || []).forEach(function (t) {
        if (!t || !t.date) return;
        var at = days[t.date] || (days[t.date] = { platform: { usd: 0, n: 0 }, apps: { usd: 0, n: 0 } });
        var gw = (t.byFeature && t.byFeature[GW_FEATURE]) || {};
        at.platform.usd += num(t.usd); at.platform.n += num(t.n);
        at.apps.usd += num(gw.usd); at.apps.n += num(gw.n);
        if (!since || dnum(t.date) < dnum(since)) since = t.date;
      });
    });
    return { is: "ok", since: since, days: days, site: null, limits: null, short: true };
  }

  /* ---------- The reads ----------
     One answer for each window asked for, kept under its own key, so an answer that lands late can never paint over a
     newer one. A 404 is remembered: a service without the route is never asked twice. */
  var CH = { mode: "day", at: "", today: "", metric: "usd", tbl: false, page: 0, none: false, hist: {}, charts: {}, focus: 6, el: null };
  function histKey(q) { return [q.cohort || "", q.id || "", q.from, q.to].join("|"); }
  function readHistory(q, redraw) {
    var key = histKey(q), got = CH.hist[key];
    if (CH.none) return { is: "none" };
    if (got) return got;
    if (!S.api) return { is: "wait" };
    CH.hist[key] = { is: "wait" };
    S.api(historyPath(q)).then(function (res) { return res; }, function () { return { ok: false, status: 0 }; }).then(function (res) {
      var h = historyOf(res);
      if (h.is === "none") CH.none = true;
      CH.hist[key] = h;
      if (redraw) redraw();
    });
    return CH.hist[key];
  }
  function historyFor(q, rows, redraw) {
    var h = readHistory(q, redraw);
    // Daily still reads from the seven-day trend where the service keeps no history.
    if (h.is === "none" && CH.mode === "day" && rows) h = daysFromRows(rows);
    return withToday(h, rows);
  }

  /* ---------- One chart ----------
     spec: { xs, lines: [{ name, stroke, pts: [number|null] }], mark: { v, t }|null, ticks, money }. A point is null
     where the record does not reach, so a line starts where the record does instead of reading as a zero. */
  var GAP = 18;
  function stepOf(max, money) {
    var step = money ? 0.01 : 1, up = [2, 2.5, 2], i = 0;
    max = max || (money ? 0.04 : 4);
    while (max / step > 4) step = +(step * up[i++ % 3]).toPrecision(1);
    return step;
  }
  function tickWord(v, step, money) {
    if (!money) return String(Math.round(v));
    return "$" + (v ? v.toFixed(step >= 1 ? 0 : step >= 0.01 ? 2 : 3) : "0");
  }
  function drawOne(c) {
    var el = c.el, svg = el && el.querySelector("svg"), spec = c.spec;
    if (!svg || !spec || !spec.lines.length) return;
    var W = el.clientWidth, H = svg.clientHeight || 240;
    if (!W) return;                                  // the tab is hidden; the ResizeObserver draws it when it shows
    var seen = [], named = spec.lines.some(function (l) { return !!l.name; });
    spec.lines.forEach(function (l) { l.pts.forEach(function (v) { if (v != null) seen.push(v); }); });
    var most = Math.max.apply(null, seen.concat([0])), high = Math.max(most, spec.mark ? spec.mark.v : 0);
    var step = stepOf(high, spec.money), top = Math.ceil((high || step) / step - 0.0001) * step;
    if (spec.mark && top - spec.mark.v < step / 2) top += step;   // the limit keeps a step of room above it for its words
    var ticks = [], v;
    for (v = 0; v <= top + step / 1000; v += step) ticks.push(v);
    var padL = 14 + 8 * Math.max.apply(null, ticks.map(function (t) { return tickWord(t, step, spec.money).length; }));
    var room = widest(svg, spec.lines.map(function (l) { return l.name; })) + 22, fits = named && room <= W * 0.4;
    var padR = fits ? room : 14, padT = 22, padB = 26;
    var x = function (i) { return padL + i * (W - padL - padR) / Math.max(1, spec.xs - 1); };
    var y = function (val) { return padT + (H - padT - padB) * (1 - val / (top || 1)); };
    c.geo = { x: x, y: y, W: W };
    var h = "";
    ticks.forEach(function (t) {
      h += '<line class="grid" x1="' + padL + '" x2="' + (W - padR + 8) + '" y1="' + y(t) + '" y2="' + y(t) + '"/>' +
        '<text class="ax" x="' + (padL - 8) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + tickWord(t, step, spec.money) + "</text>";
    });
    spec.ticks.forEach(function (t) {
      if (t[0] >= spec.xs) return;
      h += '<text class="ax" x="' + x(t[0]) + '" y="' + (H - 6) + '" text-anchor="' + (!fits && t[0] === spec.xs - 1 ? "end" : "middle") + '">' + esc(t[1]) + "</text>";
    });
    if (spec.mark) h += '<line class="lim" x1="' + padL + '" x2="' + (W - padR + 8) + '" y1="' + y(spec.mark.v) + '" y2="' + y(spec.mark.v) + '"/>' +
      '<text class="limt" x="' + (padL + 4) + '" y="' + (y(spec.mark.v) - 7) + '">' + esc(spec.mark.t) + "</text>";
    h += '<line class="xh" x1="0" x2="0" y1="' + padT + '" y2="' + (H - padB) + '" visibility="hidden"/>';
    spec.lines.slice().reverse().forEach(function (l) {
      var runs = [], now = [];
      l.pts.forEach(function (val, i) { if (val == null) { if (now.length) runs.push(now); now = []; } else now.push(x(i) + "," + y(val)); });
      if (now.length) runs.push(now);
      runs.forEach(function (r) { h += '<polyline class="ln" points="' + r.join(" ") + '" stroke="' + l.stroke + '"/>'; });
    });
    var ends = spec.lines.map(function (l) {
      var i = l.pts.length - 1;
      while (i >= 0 && l.pts[i] == null) i -= 1;
      return i < 0 ? null : { l: l, i: i, y: y(l.pts[i]) };
    }).filter(Boolean).sort(function (a, b) { return a.y - b.y; });
    ends.forEach(function (e, k) { e.ly = k ? Math.max(e.y, ends[k - 1].ly + GAP) : e.y; });
    ends.forEach(function (e, k) { e.ly = Math.min(e.ly, H - padB - 4 - (ends.length - 1 - k) * GAP); });
    ends.slice().reverse().forEach(function (e) {
      h += '<circle class="dot" cx="' + x(e.i) + '" cy="' + e.y + '" r="4" fill="' + e.l.stroke + '"/>';
      if (fits && e.l.name) h += '<text class="lbl" x="' + (x(e.i) + 12) + '" y="' + (e.ly + 4) + '">' + esc(e.l.name) + "</text>";
    });
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.innerHTML = h + '<g class="hov"></g>';
    c.fits = fits;
    var key = el.parentNode && el.parentNode.querySelector(".ai-ends");
    if (key) key.innerHTML = fits || !named ? "" : spec.lines.map(function (l) {
      return '<li><span class="sw" style="--tone:' + l.stroke + '"></span><span>' + esc(l.name) + "</span></li>";
    }).join("");
    if (el.classList.contains("hot")) showAt(c, CH.focus);
  }
  function widest(svg, names) {
    svg.innerHTML = names.map(function (n) { return '<text class="lbl">' + esc(n) + "</text>"; }).join("");
    return Math.max.apply(null, Array.from(svg.querySelectorAll(".lbl")).map(function (t) {
      return t.getComputedTextLength ? t.getComputedTextLength() : t.textContent.length * 7.5;
    }).concat([0]));
  }
  function fmtAt(v, money) { return v == null ? "no record" : money ? spent(v) : String(Math.round(v)); }
  function showAt(c, i, aloud) {
    var el = c.el, g = c.geo, spec = c.spec;
    if (!el || !g || !spec) return;
    CH.focus = i = Math.max(0, Math.min(i, spec.xs - 1));
    var svg = el.querySelector("svg"), xh = svg && svg.querySelector(".xh"), hov = svg && svg.querySelector(".hov"), tip = el.querySelector(".ai-tip");
    var said = el.parentNode && el.parentNode.querySelector(".ai-say");
    if (!xh || !hov || !tip) return;
    var xx = g.x(i);
    xh.setAttribute("x1", xx); xh.setAttribute("x2", xx); xh.setAttribute("visibility", "visible");
    hov.innerHTML = spec.lines.map(function (l) {
      return l.pts[i] == null ? "" : '<circle class="dot" cx="' + xx + '" cy="' + g.y(l.pts[i]) + '" r="4.5" fill="' + l.stroke + '"/>';
    }).join("");
    var when = spec.ticks.length === spec.xs ? spec.ticks[i][1] : spec.when[i];
    tip.innerHTML = "<b>" + esc(spec.head + ", " + when) + "</b><ul>" + spec.lines.map(function (l) {
      return '<li><span class="sw" style="--tone:' + l.stroke + '"></span><span>' + esc(l.name || spec.head) + '</span><span class="num">' + fmtAt(l.pts[i], spec.money) + "</span></li>";
    }).join("") + "</ul>";
    if (aloud && said) said.textContent = spec.head + ", " + when + ". " + spec.lines.map(function (l) { return (l.name ? l.name + ", " : "") + fmtAt(l.pts[i], spec.money); }).join(". ") + ".";
    var tw = tip.offsetWidth || 0, left = xx + 14;
    if (left + tw > g.W) left = xx - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.classList.add("on");
  }
  function hideAt(c) {
    var el = c.el, svg = el && el.querySelector("svg");
    if (!el || !svg) return;
    el.classList.remove("hot");
    var tip = el.querySelector(".ai-tip"), xh = svg.querySelector(".xh"), hov = svg.querySelector(".hov");
    if (tip) tip.classList.remove("on");
    if (xh) xh.setAttribute("visibility", "hidden");
    if (hov) hov.innerHTML = "";
  }
  function chartHTML(id, head) {
    return '<div class="ai-chart" id="' + id + '" tabindex="0" role="img" aria-labelledby="' + id + '-h" aria-describedby="' + id + '-hint">' +
      '<svg aria-hidden="true"></svg><div class="ai-tip" aria-hidden="true"></div></div>' +
      '<p class="vh" id="' + id + '-hint">Use the left and right arrow keys to read each ' + esc(head) + ".</p>" +
      '<p class="vh ai-say" role="status"></p><ol class="ai-ends"></ol>';
  }
  function wireOne(c) {
    var el = c.el;
    var nearest = function (clientX) {
      var r = el.getBoundingClientRect(), px = clientX - r.left, best = 0, bd = 1e9, i;
      for (i = 0; i < c.spec.xs; i++) { var d = Math.abs(c.geo.x(i) - px); if (d < bd) { bd = d; best = i; } }
      return best;
    };
    var point = function (e) { if (!c.geo) return; el.classList.add("hot"); showAt(c, nearest(e.clientX)); };
    el.addEventListener("pointermove", point);
    el.addEventListener("pointerdown", point);
    el.addEventListener("pointerleave", function () { hideAt(c); });
    el.addEventListener("focus", function () { el.classList.add("hot"); showAt(c, CH.focus); });
    el.addEventListener("blur", function () { hideAt(c); });
    el.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); showAt(c, CH.focus - 1, true); }
      else if (e.key === "ArrowRight") { e.preventDefault(); showAt(c, CH.focus + 1, true); }
      else if (e.key === "Escape") hideAt(c);
    });
    if (typeof root.ResizeObserver === "function") { c.ro = new root.ResizeObserver(function () { drawOne(c); }); c.ro.observe(el); }
    else if (typeof root.addEventListener === "function") root.addEventListener("resize", function () { drawOne(c); });
  }
  function chartAt(el, spec) {
    if (!el) return;
    var c = CH.charts[el.id];
    if (!c || c.el !== el) { c = CH.charts[el.id] = { el: el, spec: spec }; wireOne(c); }
    c.spec = spec;
    drawOne(c);
  }
  function drawCharts() {
    Object.keys(CH.charts).forEach(function (k) {
      var c = CH.charts[k];
      if (c.el.isConnected === false) delete CH.charts[k]; else drawOne(c);
    });
  }

  /* ---------- From the record to one line ----------
     A day the record does not reach is null, so the line starts where the record starts instead of reading as a zero.
     A day inside the record with no row is a real zero. */
  function costAt(h, kind, metric, from, to, which) {
    var at = which === "site" ? h.site : h.days, got = null, d = from, row, one;
    if (!at) return null;
    while (dnum(d) <= dnum(to)) {
      if (!h.since || dnum(d) >= dnum(h.since)) {
        row = at[d];
        one = row ? row[kind] : null;
        /* Inside the record a day with no row is a real zero. A day whose own kind the service could not finish leaves
           a gap: a total that quietly left it out would read as the truth. */
        if (row && !one) return null;
        got = (got || 0) + (one ? num(one[metric === "n" ? "n" : "usd"]) : 0);
      }
      d = shift(d, 1);
    }
    return got;
  }
  function lineOf(h, kind, metric, bs, run, which, stop) {
    return bs.map(function (b) {
      if (dnum(b.from) > dnum(stop)) return null;
      return costAt(h, kind, metric, run ? bs[0].from : b.from, dnum(b.to) > dnum(stop) ? stop : b.to, which);
    });
  }
  function money0(v) { var n = num(v); return "$" + (Math.round(n * 100) % 100 ? n.toFixed(2) : String(Math.round(n))); }
  // There is no weekly limit. The weekly line is a month's limit spread over its weeks, and is worded as a guide.
  function markOf(mode, kind, metric, lims, own) {
    if (metric === "n" || !lims) return null;
    var day = lims.day ? lims.day[kind] : null, month = lims.month ? lims.month[kind] : null;
    if (mode === "day") return day == null ? null : { v: num(day), t: (own ? "Their limit, " : "Limit ") + money0(day) + " a day" };
    if (mode === "month") return month == null ? null : { v: num(month), t: (own ? "Their limit, " : "Limit ") + money0(month) + " a month" };
    if (month == null) return null;
    var w = Math.round(num(month) * 7 / 30.44);
    return { v: w, t: money0(w) + ", a week of " + money0(month) };
  }
  /* The whole site's own daily limit, which is what a cohort's line is read against. The record's day limits are a
     learner's default, never the site's, so they are only ever used in one learner's own panel. */
  function siteLimits(data, h) {
    var s = data && data.site, b = (s && s.budgets) || {}, k = (s && s.kinds) || {};
    var month = (h && h.limits && h.limits.month) || null;
    // The month limits are the record's and every trainer sees them. The day limit is the site's, which only owners read.
    if (!s) return month ? { day: null, month: month } : null;
    var one = function (kind, old) { var x = k[kind]; return x && x.limit != null ? num(x.limit) : old == null ? null : num(old); };
    return { day: { platform: one("platform", s.ceiling), apps: one("apps", b.learnerApps) }, month: month };
  }
  function ownLimits(row, h) {
    var L = limitsOf(row), was = (h && h.limits && h.limits.day) || null, pick = function (v, k) { return v != null ? v : was && was[k] != null ? num(was[k]) : null; };
    if (L) return { day: { platform: pick(L.platform.usd, "platform"), apps: pick(L.apps.usd, "apps") }, month: null };
    if (!row || row.uncapped || row.limit == null) return was ? { day: { platform: pick(null, "platform"), apps: pick(null, "apps") }, month: null } : null;
    return { day: { platform: num(row.limit), apps: pick(null, "apps") }, month: null };
  }
  function siteToday(data, kind) {
    var s = data && data.site, k = s && s.kinds && s.kinds[kind];
    if (!s) return null;
    if (k && k.usd != null) return num(k.usd);
    if (kind === "platform") return num(s.usd);
    var gw = (s.byFeature || {})[GW_FEATURE];
    return gw ? num(gw.usd) : null;
  }

  /* ---------- The bar above the cards ---------- */
  function arrowHTML(dir, on, word) {
    return '<button type="button" class="icon-btn" data-cost-go="' + dir + '" aria-label="' + word + '"' + (on ? "" : " disabled") + '>' +
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="' + (dir < 0 ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6") + '"/></svg></button>';
  }
  function switcherHTML(mode) {
    return '<div class="switcher seg" role="group" aria-label="Show">' + ["day", "week", "month"].map(function (m) {
      return '<button type="button" data-cost-span="' + m + '" aria-pressed="' + (m === mode) + '">' + SPANS[m].word + "</button>";
    }).join("") + "</div>";
  }
  function spanBarHTML(hid, head) {
    return '<div class="mk-bar">' + arrowHTML(-1, false, "Earlier") +
      "<" + head + ' class="mk-ttl" id="' + hid + '" tabindex="-1"></' + head + ">" +
      arrowHTML(1, false, "Later") + '<span class="mk-counts"></span>' + switcherHTML(CH.mode) + "</div>";
  }
  function syncBar(box, counts) {
    var bar = box.querySelector(".mk-bar"), ttl = bar.querySelector(".mk-ttl"), title = SPANS[CH.mode].title(CH.at);
    if (ttl.textContent !== title) ttl.textContent = title;
    bar.querySelector('[data-cost-go="-1"]').disabled = !!CH.none;
    bar.querySelector('[data-cost-go="1"]').disabled = CH.at === CH.today;
    bar.querySelectorAll("[data-cost-span]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-cost-span") === CH.mode)); });
    put(bar.querySelector(".mk-counts"), counts || "");
  }

  /* ---------- The two cards ----------
     who: the cohort's line, or one learner's. The gray line is the whole site, which only owners are told about. */
  // "today", or "that day" once the arrows have gone back past it.
  function unitWord() {
    var sp = SPANS[CH.mode], p = sp.period(CH.at, CH.today);
    return within(CH.today, p.from, p.to) ? sp.unit : "that " + CH.mode;
  }
  function cardsHTML(c) {
    var unit = unitWord();
    return '<div class="mk-two ai-viz">' + KINDS.map(function (K) {
      var id = c.idbase + "-" + K.k, spec = c.spec(K);
      return '<section class="' + c.cls + '"><div class="wl-top"><div><h3 id="' + id + '-h">' + K.head + '</h3>' +
        '<p class="mk-src">' + K.src + "</p></div>" +
        '<p class="mk-big">' + (spec.total == null ? "<small>No full record for " + unit + "</small>" :
          esc(fmtAt(spec.total, spec.money)) + " <small>" + unit + "</small>") + "</p></div>" +
        chartHTML(id, c.by) + (c.cap ? c.cap(K.k) : "") + "</section>";
    }).join("") + "</div>";
  }
  function specFor(h, K, bs, lims, own, name, siteToo) {
    var sp = SPANS[CH.mode], p = sp.period(CH.at, CH.today);
    var pTo = dnum(p.to) > dnum(CH.today) ? CH.today : p.to;
    var mine = lineOf(h, K.k, CH.metric, bs, sp.run, "days", CH.today);
    var lines = [{ name: siteToo ? name : "", stroke: "var(--ai-s" + K.tone + ")", pts: mine }];
    if (siteToo) lines.push({ name: "Whole site", stroke: "var(--text-muted)", pts: lineOf(h, K.k, CH.metric, bs, sp.run, "site", CH.today) });
    return {
      xs: bs.length, lines: lines, money: CH.metric !== "n", head: K.head,
      mark: markOf(CH.mode, K.k, CH.metric, lims, own),
      ticks: sp.ticks(bs, CH.at, CH.today), when: bs.map(function (b) { return b.label; }),
      total: costAt(h, K.k, CH.metric, p.from, pTo, "days")
    };
  }
  function capHTML(kind, h, lims, data) {
    if (CH.metric === "n") return "";
    var sp = SPANS[CH.mode], p = sp.period(CH.at, CH.today), stop = dnum(p.to) > dnum(CH.today) ? CH.today : p.to;
    var v = h.site ? costAt(h, kind, "usd", p.from, stop, "site") : (CH.mode === "day" && CH.at === CH.today ? siteToday(data, kind) : null);
    if (v == null) return "";
    var pot = lims && (CH.mode === "month" ? lims.month : CH.mode === "day" ? lims.day : null), cap = pot ? pot[kind] : null;
    var words = "Whole site: <b>" + spent(v) + "</b>" + (cap == null ? "" : " of " + money0(cap)) + ".";
    if (CH.mode === "month" && stop === CH.today && stop !== monthLast(CH.at)) {
      var done = Number(stop.slice(8)), all = Number(monthLast(CH.at).slice(8));
      words += " About " + money0(Math.round(v / done * all)) + " by " + dayLabel(monthLast(CH.at)) + " at this pace.";
    }
    var tk = kind === "apps" ? trainerKeysWord(data) : "";
    return '<p class="mk-cap">' + words + (tk ? " " + tk : "") + "</p>";
  }
  // Trainers' own keys are a budget of their own, never part of the learners' apps, so they are said apart.
  function trainerKeysWord(data) {
    var s = data && data.site;
    if (!s || CH.mode !== "day" || CH.at !== CH.today) return "";
    var tk = (s.byFeature || {})[TK_FEATURE], cap = (s.budgets || {}).trainerKeys;
    if (!tk) return "";
    return "Trainers’ own keys: <b>" + spent(tk.usd) + "</b>" + (cap == null ? "" : " of " + money0(cap)) + ", their own budget.";
  }

  /* ---------- The numbers behind the cards ---------- */
  function numbersHTML(specs, bs) {
    var heads = bs.map(function (b) { return b.label; });
    return '<table class="rt us-days"><caption class="vh">' + (CH.metric === "n" ? "Requests" : "Spend") + " by " + SPANS[CH.mode].by +
      ', Platform and Their apps apart</caption><thead><tr><th scope="col">Line</th>' +
      heads.map(function (h) { return '<th scope="col" class="num-r">' + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      specs.map(function (s) {
        return s.lines.map(function (l) {
          return '<tr><th scope="row">' + esc(s.head + (l.name ? ", " + l.name : "")) + "</th>" +
            l.pts.map(function (v, i) { return '<td class="num-r" data-l="' + esc(heads[i]) + '">' + esc(fmtAt(v, s.money)) + "</td>"; }).join("") + "</tr>";
        }).join("");
      }).join("") + "</tbody></table>";
  }

  /* ---------- The Usage tab ---------- */
  var NO_HISTORY = "Full weeks and months aren’t saved yet, so only the daily view has numbers.";
  /* A cohort with no use yet says so under its own name. A read that failed or hasn't landed keeps its own words. */
  function stateWord(is) {
    if (is === "off") return "The AI meter isn’t switched on, so there’s no AI use to show.";
    if (is !== "empty") return "";
    var c = cohortNow(), name = everyone(c) || !(S.opts && S.opts.label) ? "" : String(S.opts.label(c) || "");
    return "No AI use in " + (name || "any cohort") + " yet. " + (name ? "Its" : "The") + " cost and table show here after the first learner uses it.";
  }
  function costShell() {
    return '<div class="us-fail" id="aic-note" role="status"></div><div id="aic-draw"></div>';
  }
  function deskCost(v) {
    var el = CH.el, data = S.data;
    if (!el) return;
    if (!el.querySelector("#aic-draw")) { el.innerHTML = costShell(); el.addEventListener("click", costPressed); el.addEventListener("click", again); }
    var said = stateWord(v.is), draw = el.querySelector("#aic-draw");
    put(el.querySelector("#aic-note"), v.is === "failed" ? failHTML(S.err) : said ? "<p>" + esc(said) + "</p>" : "");
    if (v.is !== "ok") { draw.hidden = true; putCost(draw, ""); return; }
    draw.hidden = false;
    var sp = SPANS[CH.mode], bs = sp.buckets(CH.at, CH.today);
    var q = { from: bs[0].from, to: bs[bs.length - 1].to, cohort: everyone(cohortNow()) ? "" : cohortNow() };
    var h = historyFor(q, v.rows, renderRoster);
    if (h.is === "wait") { putCost(draw, '<p class="dk-muted">Reading the record…</p>'); return; }
    if (h.is === "failed") { putCost(draw, failHTML("The record of past days couldn’t be read right now.")); return; }
    if (h.is === "none") { putCost(draw, "<p>" + NO_HISTORY + "</p>"); return; }
    var lims = siteLimits(data, h), name = cohortWord();
    var specs = KINDS.map(function (K) { return specFor(h, K, bs, lims, false, name, !!h.site); });
    putCost(draw, cardsHTML({
      idbase: "aic", cls: "mk-card", by: sp.by,
      spec: function (K) { return specs[KINDS.indexOf(K)]; },
      cap: function (k) { return capHTML(k, h, lims, data); }
    }) + '<p class="mk-links"><button type="button" class="linkish" data-cost-metric>' + (CH.metric === "n" ? "Show spend instead" : "Show requests instead") +
      '</button><button type="button" class="linkish" data-cost-tbl aria-expanded="' + CH.tbl + '" aria-controls="aic-tbl">' +
      (CH.tbl ? "Hide" : "See") + " the numbers by " + sp.by + '</button></p><div class="tbl-wrap" id="aic-tbl"' + (CH.tbl ? "" : " hidden") + "></div>");
    draw.querySelector("#aic-tbl").innerHTML = CH.tbl ? numbersHTML(specs, bs) : "";
    KINDS.forEach(function (K, i) { chartAt(draw.querySelector("#aic-" + K.k), specs[i]); });
  }
  function putCost(draw, html) { if (draw.costHtml !== html) { draw.costHtml = html; draw.innerHTML = html; } }
  // The day on show. It follows the meter's own day, and never runs past it.
  function dayShown() {
    CH.today = dayNow(S.data);
    CH.at = normAt(CH.mode, CH.at, CH.today);
  }
  function cohortWord() {
    var c = cohortNow();
    if (everyone(c)) return "Every cohort";
    return (S.opts && S.opts.label && String(S.opts.label(c) || "")) || "This cohort";
  }
  function costPressed(e) {
    var b = e.target.closest("[data-cost-go], [data-cost-span], [data-cost-metric], [data-cost-tbl]");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-cost-go")) CH.at = normAt(CH.mode, SPANS[CH.mode].step(CH.at, Number(b.getAttribute("data-cost-go"))), CH.today);
    else if (b.hasAttribute("data-cost-span")) { CH.mode = b.getAttribute("data-cost-span"); CH.at = normAt(CH.mode, CH.at, CH.today); CH.focus = 6; }
    else if (b.hasAttribute("data-cost-metric")) CH.metric = CH.metric === "n" ? "usd" : "n";
    else CH.tbl = !CH.tbl;
    renderRoster();
    if (S.open && S.open.refresh) S.open.refresh();
  }

  /* ---------- One learner's own cost, in their panel ----------
     Their own limit is the mark, never the whole site's, and the whole site is not drawn here at all. */
  function panelCostHTML(ai, l) {
    dayShown();
    askMeter(l);
    var sp = SPANS[CH.mode], bs = sp.buckets(CH.at, CH.today), row = rowFor(l.id) || ai;
    var q = { from: bs[0].from, to: bs[bs.length - 1].to, id: l.id };
    // The panel's own read is what the cards under the graphs say, so the graphs read it too and the two agree.
    var h = historyFor(q, [ai], function () { if (S.open && S.open.refresh) S.open.refresh(); });
    var bar = spanBarHTML("dk-cost-h", "h3"), body;
    if (h.is === "wait") body = '<p class="dk-muted">Reading the record…</p>';
    else if (h.is === "failed") body = '<p class="dk-muted">The record of past days couldn’t be read right now.</p>';
    else if (h.is === "none") body = "<p class=\"dk-muted\">" + NO_HISTORY + "</p>";
    else {
      var lims = ownLimits(row || ai, h);
      body = cardsHTML({
        idbase: "dkc", cls: "ld-blk", by: sp.by,
        spec: function (K) { return specFor(h, K, bs, lims, true, "", false); }
      });
    }
    return '<section class="mk-lr" id="dk-cost">' + bar + body + "</section>";
  }
  function panelCostDraw(ai, l) {
    var box = S.open && S.open.box, at = box && box.querySelector("#dk-cost");
    if (!at || !at.querySelector("#dkc-platform")) return;
    dayShown();
    var sp = SPANS[CH.mode], bs = sp.buckets(CH.at, CH.today), row = rowFor(l.id) || ai;
    var h = historyFor({ from: bs[0].from, to: bs[bs.length - 1].to, id: l.id }, [ai]);
    if (h.is !== "ok") return;
    var lims = ownLimits(row || ai, h);
    KINDS.forEach(function (K) { chartAt(at.querySelector("#dkc-" + K.k), specFor(h, K, bs, lims, true, "", false)); });
  }

  /* ---------- Raising a limit, in dollars ----------
     One form for both budgets. Absent leaves a limit alone, so only a field the trainer changed is sent. */
  function limitFields(a) {
    /* What they have used today comes from the same read as the numbers beside the question: the panel's own where the
       question is asked there, the meter's on the desk. Two reads of one day would otherwise disagree in one card. */
    var pan = a.at === "panel" && S.open && panelHas(a.id) ? S.open.ai : null;
    var row = pan || rowFor(a.id) || {}, t = row.today || {}, gw = (t.byFeature && t.byFeature[GW_FEATURE]) || {};
    return [
      { k: "platform", head: "Platform", used: num(t.usd), lim: a.lims.platform },
      { k: "apps", head: "Their apps", used: num(gw.usd), lim: a.lims.apps }
    ];
  }
  function leftWord(f, typed) {
    var want = typed == null ? f.lim.usd : typed + f.lim.allow;   // an unpause's extra day stands whatever is typed
    if (want == null) return "<b>" + spent(f.used) + "</b> used today";
    return "<b>" + spent(f.used) + "</b> used today, <b>" + usd(Math.max(0, want - f.used)) + "</b> left at this limit";
  }
  function siteLeftWord() {
    var s = S.data && S.data.site;
    if (!s) return "";
    var p = s.ceiling == null ? null : num(s.ceiling) - num(s.usd), gw = (s.byFeature || {})[GW_FEATURE];
    var cap = (s.budgets || {}).learnerApps, a = cap == null || !gw ? null : num(cap) - num(gw.usd);
    if (p == null && a == null) return "";
    return " The whole site still stops at " + money0(s.ceiling) + " a day for Platform and " + money0(cap) + " for apps." +
      (p == null || a == null ? "" : " It has " + usd(p) + " and " + usd(a) + " left today.");
  }
  function limitFormHTML(a) {
    var fs = limitFields(a), base = a.lims;
    var field = function (f) {
      return '<div><label for="us-lim-' + f.k + '">' + f.head + '</label><div class="us-field"><span aria-hidden="true">$</span>' +
        '<input id="us-lim-' + f.k + '" data-us-lim="' + f.k + '" type="text" inputmode="decimal" autocomplete="off"></div>' +
        '<span class="n" data-us-note="' + f.k + '">' + leftWord(f, undefined) + "</span></div>";
    };
    var when = a.send.when || "today";
    return '<h4 id="us-q">' + esc(a.name) + "’s daily limits</h4><div class=\"f\">" + fs.map(field).join("") +
      '<div><span class="us-lbl" id="us-how">How long</span><div class="switcher" role="group" aria-labelledby="us-how">' +
      [["today", "Today only"], ["changed", "Until I change it"]].map(function (x) {
        return '<button type="button" data-us-for="' + x[0] + '" aria-pressed="' + (x[0] === when) + '">' + x[1] + "</button>";
      }).join("") + '</div><span class="n" data-us-back>' + esc(backWord(a)) + "</span></div></div>" +
      '<p class="k">What they’ve used stays counted.' + siteLeftWord() + "</p>" +
      (base.canRaise ? "" : '<p class="k">You can lower a limit. Only the program owner can raise one above the default.</p>');
  }
  function backWord(a) {
    if ((a.send.when || "today") !== "today") return "Until someone changes it again";
    var back = ["platform", "apps"].map(function (k) { return a.lims[k].base == null ? "no limit" : usd(a.lims[k].base); });
    return "Back to " + back[0] + " and " + back[1] + " at midnight Eastern";
  }
  function readForm(a) {
    var out = { when: a.send.when || "today" }, bad = null;
    limitFields(a).forEach(function (f) {
      var box = a.node.querySelector('[data-us-lim="' + f.k + '"]'), was = f.lim.typed;
      if (!box) return;
      var p = parseLimit(box.value);
      if (!p.ok) { bad = bad || "Enter a dollar amount for " + f.head + ", like 0.50."; box.setAttribute("aria-invalid", "true"); return; }
      box.removeAttribute("aria-invalid");
      if (p.usd === null) return;                   // left blank: this one is left alone
      if (was != null && Math.abs(p.usd - was) <= 0.004) return;   // left as it was: nothing to send, nothing to check
      if (!a.lims.canRaise && f.lim.base != null && p.usd > f.lim.base) {
        bad = bad || "Only the program owner can take " + f.head + " above " + usd(f.lim.base) + " a day.";
        box.setAttribute("aria-invalid", "true"); return;
      }
      out[f.k] = p.usd;
    });
    return bad ? { bad: bad } : { send: out };
  }
  function noteForm(a) {
    limitFields(a).forEach(function (f) {
      var box = a.node.querySelector('[data-us-lim="' + f.k + '"]'), note = a.node.querySelector('[data-us-note="' + f.k + '"]');
      if (!box || !note) return;
      var p = parseLimit(box.value);
      note.innerHTML = leftWord(f, p.ok && p.usd !== null ? p.usd : null);
    });
  }
  /* A raise that does not clear what already stopped them leaves them stopped, and the trainer is told so rather than
     left to read it off the row. */
  function stoppedWord(st) {
    if (!st) return "";
    var on = KINDS.filter(function (k) { return st[k.k]; }).map(function (k) { return k.head; });
    return on.length ? " They’re still stopped on " + on.join(" and ") + "." : "";
  }
  function forWord(when) { return when === "today" ? " today only" : " until someone changes them"; }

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
    mountChart: function (el) { CH.el = el; dayShown(); deskCost(viewOf(cohortNow())); return S.live ? load(false) : Promise.resolve(null); },
    drawChart: drawCharts,
    use: function (api) { S.api = api; },
    load: load,
    renderRoster: renderRoster,
    renderPanel: renderPanel,
    used: used,
    spent: spent,
    lastAlert: lastAlert,
    alertsRead: function () { return !!(S.data && Array.isArray(S.data.events)); },
    _test: { state: S, cost: CH, triesHTML: triesHTML, rosterHTML: rosterHTML, pageOf: pageOf, aiTabHTML: aiTabHTML, parseLimit: parseLimit, lastAlert: lastAlert, ASK_FEATURE: ASK_FEATURE,
      SPANS: SPANS, normAt: normAt, weekBuckets: weekBuckets, monthBuckets: monthBuckets, monday: monday, shift: shift,
      historyOf: historyOf, limitsOf: limitsOf, limitBody: limitBody, historyPath: historyPath, daysFromRows: daysFromRows,
      costAt: costAt, lineOf: lineOf, markOf: markOf, siteLimits: siteLimits, ownLimits: ownLimits, stepOf: stepOf, cardsHTML: cardsHTML, capHTML: capHTML }
  };
})(typeof window !== "undefined" ? window : globalThis);
