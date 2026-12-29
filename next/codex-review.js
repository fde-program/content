/* codex-review.js: the "Code review" block on Your progress (next/progress.html #pg-codex). It follows the D draft's
   Code review block (ld-blk, wl-top with a wst state pill).
   Charles, Dec 9: a Codex review button, one a day per learner, and a final one a week on the dev-to-main PR.
   GET /me/codex-review (fde-backend draft PR 73) lists the open PRs in the learner's own fork and what's used; the
   button sends POST /me/codex-review {pr}. The backend posts the request on the PR; Codex answers there, so this
   block only links to the PR. The branch decides (Charles, Dec 24): into dev, the daily review; dev into
   main, the week's final one; any other branch into main gets no button and a notice to open it from dev. Hidden when the backend has no route yet, no review token, or no linked fork.
   Everything is built with text nodes.
   On Your progress the final review has its own button and notice (#pg-final, #pg-final-box). The list keeps the
   daily review and only links the final pull request.
   With data-picker (the client workspace) it is two buttons and a picker, and it says why instead of hiding. */
(function (root) {
  "use strict";
  var D = root.document;
  var REASON = {
    not_linked: "Link your fork on the Client page to ask for a review.",
    not_in_org: "Your fork needs to be in the fde-program org.",
    not_read: "Reviews aren't switched on yet.",
    rate_limited: "GitHub is busy. Try again in a few minutes."
  };
  var SIDE = "This pull request isn't from dev, so it gets no Codex review. Open it from dev into main to get the final review.";
  var FAIL = {
    not_from_dev: SIDE,
    used_today: "You've used today's review. You get another tomorrow.",
    final_used: "You've used this week's final review.",
    pr_not_open: "That pull request isn't open any more.",
    not_your_pr: "Only pull requests inside your own fork can be reviewed.",
    pr_not_found: "GitHub couldn't find that pull request.",
    review_not_configured: "Reviews aren't switched on yet.",
    token_refused: "GitHub refused the request. Your trainer has been told.",
    rate_limited: "GitHub is busy. Try again in a few minutes."
  };
  var GH = /^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+\/pull\/\d+(#[A-Za-z0-9_-]+)?$/;

  function el(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  /* null when nothing was sent, as there is no session. A request that got no answer has status 0.
     held: refresh() reads the answer first, so an older one is dropped before load() can draw it. */
  var held = null;
  async function call(method, body, retried) {
    if (method === "GET" && held) { var ready = held; held = null; return ready; }
    if (!run() || typeof root.fetch !== "function") return null;
    var t = await token(retried);
    if (!t) return null;
    var init = { method: method, headers: { authorization: "Bearer " + t } };
    if (body) { init.headers["content-type"] = "application/json"; init.body = JSON.stringify(body); }
    var res, out = null;
    try { res = await root.fetch(run() + "/me/codex-review", init); } catch (e) { return { status: 0, body: null }; }
    if (res.status === 401 && !retried) return call(method, body, true);
    try { out = await res.json(); } catch (e) { out = null; }
    return { status: res.status, body: out };
  }

  // The state pill: how many reviews are left.
  function pill(s) {
    var finalOpen = (s.pulls || []).some(function (p) { return p.final; });
    if (!s.usedToday) return { on: "on", text: "1 left today" };
    if (finalOpen && !s.finalUsed) return { on: "on", text: "Final review left" };
    return { on: "watch", text: "Used today" };
  }
  function sideMain(p) { return p.base === "main" && !p.final; }
  // Which button a PR row gets: null when that kind is used.
  function canAsk(s, p) { return sideMain(p) ? false : p.final ? !s.finalUsed : !s.usedToday; }
  function rowNote(p) { return sideMain(p) ? (p.head || "Another branch") + " into main" : p.final ? "Final: dev into main" : "Into " + (p.base || "dev"); }
  function onDay(at) {
    var t = new Date(at);
    return !at || isNaN(t) ? "" : " on " + t.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
  }
  function usedNote(f) { return "This week's final review was asked for on #" + f.pr + onDay(f.at) + "."; }
  function link(url, text) {
    if (!GH.test(String(url || ""))) return el("span", null, text);
    var a = el("a", null, text); a.setAttribute("href", url); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener"); return a;
  }

  function draw(box, s) {
    var pg = D.getElementById("pg-codex-state"), list = D.getElementById("pg-codex-list"), note = D.getElementById("pg-codex-note");
    var st = pill(s);
    pg.setAttribute("data-on", st.on); pg.textContent = st.text;
    list.textContent = "";
    (s.pulls || []).forEach(function (p) {
      var li = el("li", "cx-row");
      var t = el("span", "cx-t");
      t.appendChild(link(p.url, "#" + p.number + " " + (p.title || "")));
      t.appendChild(el("span", "muted cx-b", rowNote(p)));
      if (sideMain(p)) t.appendChild(el("span", "muted cx-b", SIDE));
      else if (p.final && s.finalUsed && s.final && s.final.pr && s.final.pr !== p.number) t.appendChild(el("span", "muted cx-b", usedNote(s.final)));
      li.appendChild(t);
      var done = (p.final ? s.final : s.today);
      if (sideMain(p)) { var w = el("span", "wst", "Not from dev"); w.setAttribute("data-on", "watch"); li.appendChild(w); }
      else if (done && done.pr === p.number) li.appendChild(el("span", "wst", done.byTrainer ? "Asked by your trainer" : "Asked"));
      else if (!p.final && canAsk(s, p)) {
        var b = el("button", "btn btn-quiet btn-sm", "Ask Codex");
        b.type = "button"; b.setAttribute("data-pr", String(p.number));
        b.setAttribute("aria-label", "Ask Codex to review pull request " + p.number);
        b.disabled = out(sent.daily);
        if (b.disabled && sent.daily.pr === p.number) { b.textContent = "Asking…"; b.removeAttribute("aria-label"); }
        li.appendChild(b);
      }
      list.appendChild(li);
    });
    if (!(s.pulls || []).length) list.appendChild(el("li", "muted", "No open pull requests in your fork yet. Opened one just now? It shows here within 15 minutes."));
    note.textContent = said("daily") || (s.finalFreed && s.finalFreed.pr ? "Codex hit its usage limit on #" + s.finalFreed.pr + ", so you still have this week's final review. " : "") + "Codex comments on your pull request in about 4 minutes. It points out problems; you make the fixes.";
    box.hidden = false;
  }

  async function load(box) {
    var r = await call("GET");
    if (!r || r.status === 404 || !r.body || !r.body.ok) { box.hidden = true; return null; }
    var s = r.body;
    if (!s.configured || s.reason === "not_read") { box.hidden = true; return null; }
    if (s.reason) {
      D.getElementById("pg-codex-state").textContent = "";
      D.getElementById("pg-codex-list").textContent = "";
      D.getElementById("pg-codex-note").textContent = REASON[s.reason] || "Your fork couldn't be read just now.";
      box.hidden = false;
      return s;
    }
    draw(box, s);
    return s;
  }

  function answer(r, pr) {
    if (r && r.body && r.body.ok) return "Asked. Codex comments on pull request #" + pr + " in about 4 minutes.";
    if (r && r.body && r.body.error === "final_used" && r.body.final && r.body.final.pr && r.body.final.pr !== pr) return usedNote(r.body.final);
    return (r && r.body && FAIL[r.body.error]) || "That didn't go through. Try again in a minute.";
  }

  /* ---------- Your progress: what is known, and what was sent ----------
     Reads and sends share one counter. An answer that began before the newest thing known is dropped, so an older
     read can't undo a newer one or a send. A read that fails takes nothing away. */
  var WAIT = 1000, STALE = 30000;
  var turn = 0, known = { s: null, turn: 0, read: 0, at: 0, off: true };
  /* The last send of each kind, or null: { pr, turn, state, text, ended }. state is "out", then "asked", "refused" or
     "lost". Lost: no answer came, or a server error with no known reason, so it may still have been asked for. An ask
     after a lost one keeps it in before. */
  var sent = { daily: null, final: null };
  function out(rec) { return !!rec && rec.state === "out"; }
  function usedOn(kind) { var s = known.s || {}; return kind === "final" ? s.finalUsed && (s.final || {}) : s.usedToday && (s.today || {}); }
  function use(kind, on) {
    if (usedOn(kind)) return;
    var now = kind === "final" ? { finalUsed: true, final: on || known.s.final } : { usedToday: true, today: on || known.s.today };
    known.s = Object.assign({}, known.s, now);
  }

  // A good read answers a lost send of the same kind.
  function settle() {
    ["daily", "final"].forEach(function (kind) {
      var rec = sent[kind], on = usedOn(kind);
      if (!rec || rec.state !== "lost" || !on || known.read < rec.turn) return;
      if (on.pr === rec.pr && !on.byTrainer) { rec.state = "asked"; rec.text = answer({ body: { ok: true } }, rec.pr); }
      else sent[kind] = null;
    });
  }
  function said(kind) {
    var rec = sent[kind], pr = rec && rec.pr;
    if (!rec || rec.state !== "lost") return (rec && rec.text) || "";
    return known.read < rec.turn || known.s.reason || (kind === "final" && fin.unread)
      ? "No answer came back, so we can't tell if the review was asked for. Look at #" + pr + " on GitHub before you ask again."
      : "No answer came back, and #" + pr + " doesn't show as asked yet. The review might still have been asked for, so look at #" + pr + " on GitHub in a few minutes before you ask again.";
  }

  // true, false when it couldn't be read, or null when something newer is known.
  async function refresh(box) {
    var mine = ++turn, r = await call("GET"), b = r && r.body;
    if (mine < known.turn) { drawFinal(); return null; }
    var good = !!(b && b.ok && b.configured && b.reason !== "not_read"), had = known.s;
    known.at = Date.now();
    if (good) { known.turn = known.read = mine; known.s = b; fin.unread = false; settle(); }
    if (good || !had) {
      if (r) { held = r; await load(box); } else box.hidden = true;
      if (good && b.reason && said("daily")) D.getElementById("pg-codex-note").textContent = said("daily");
    }
    known.off = !known.s && (!r || r.status === 404 || r.status === 401 || !!(b && b.ok));
    drawFinal();
    return good;
  }
  // Sends once, then reads again. The record stays "out" until both are done.
  async function post(kind, pr, box) {
    var was = sent[kind], rec = sent[kind] = { pr: pr, turn: 0, state: "out", text: "", ended: 0, before: was && was.state === "lost" ? was : null };
    var r = await call("POST", { pr: pr }), b = (r && r.body) || {};
    rec.turn = known.turn = ++turn;
    function mark() {
      if (b.ok) use(kind, { pr: pr, at: new Date().toISOString() });
      else if (b.error === "final_used") use("final", b.final);
      else if (b.error === "used_today") use("daily");
    }
    mark();
    await refresh(box);
    mark();   // a read that hasn't caught up yet doesn't offer the button again
    rec.ended = Date.now();
    if (kind === "final" && b.error === "final_used") { sent.final = null; return; }
    rec.state = b.ok ? "asked" : r && !FAIL[b.error] && !(r.status >= 400 && r.status < 500) ? "lost" : "refused";
    rec.text = answer(r, pr);
    settle();
  }
  async function ask(box, pr) {
    if (out(sent.daily) || (sent.daily && Date.now() - sent.daily.ended < WAIT)) return;
    var going = post("daily", pr, box);
    draw(box, known.s);
    await going;
    if (known.s.reason) D.getElementById("pg-codex-note").textContent = said("daily"); else draw(box, known.s);
    tell(said("daily"));
  }

  /* ---------- Your progress: the week's final review ----------
     #pg-final opens a notice under its row and never sends. Only "Ask for the final review" sends.
     gone: the pull request that left the list while the notice was open. soon: the press began too early. */
  var fin = { open: false, pick: 0, gone: 0, unread: false, key: "", title: "", drawn: 0, soon: false };
  var ORDER = "Teams join their work on dev first, and only dev goes into main.";
  var UNUSED = "Your final review is still unused.";
  var FORK = "Set the base repository to your own fork";

  function pullsOf(s) {
    var all = (s && s.pulls) || [], high = function (a, b) { return b.number - a.number; };
    return { finals: all.filter(function (p) { return p.final; }).sort(high), sides: all.filter(sideMain).sort(high) };
  }
  function weekPull() { var row = D.getElementById("pg-pr"); return row.getAttribute("data-pr") === "merged" ? Number(row.getAttribute("data-n")) || 0 : 0; }
  // One of: unread, reason, used, ready, several, side, merged, none.
  function finalCase() {
    var s = known.s;
    if (!s || fin.unread) return "unread";
    if (s.reason) return "reason";
    if (s.finalUsed) return "used";
    var p = pullsOf(s);
    return p.finals.length > 1 ? "several" : p.finals.length ? "ready" : p.sides.length ? "side" : weekPull() ? "merged" : "none";
  }
  function names(list) {
    var n = list.map(function (p) { return "#" + p.number; });
    return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1];
  }
  function skips(list) { return names(list) + (list.length > 1 ? " go straight into main and skip dev" : " goes straight into main and skips dev"); }

  function svg(tag, attrs, text) {
    var n = D.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text) n.textContent = text;
    return n;
  }
  function diagram(side) {
    var v = svg("svg", { "class": "pg-flow", viewBox: "0 0 340 66", role: "img", "aria-label": side
      ? "Your branch goes straight into main and skips dev."
      : "Your branch goes into dev. The step from dev into main is missing." });
    [[1, 108, "Your branch"], [153, 62, "dev"], [259, 80, "main"]].forEach(function (b) {
      v.appendChild(svg("rect", { x: b[0], y: 25, width: b[1], height: 34, rx: 8 }));
      v.appendChild(svg("text", { x: b[0] + b[1] / 2, y: 47, "text-anchor": "middle" }, b[2]));
    });
    [[114, 148, side], [220, 254, true]].forEach(function (a) {
      var lost = a[2] ? { "data-lost": "" } : {};
      v.appendChild(svg("path", Object.assign({ d: "M" + a[0] + " 42H" + a[1] }, lost)));
      v.appendChild(svg("path", Object.assign({ d: "M" + (a[1] - 6) + " 37l6 5-6 5" }, lost, { "data-tip": "" })));
    });
    if (side) v.appendChild(svg("path", { d: "M55 21C75 5 299 5 299 20m-5-6l5 6 5-6", "data-now": "" }));
    return v;
  }
  function para(text, cls) { return el("p", cls, text); }
  function list(items) { var ol = el("ol"); items.forEach(function (t) { ol.appendChild(el("li", null, t)); }); return ol; }
  function button(text, attr, cls) { var b = el("button", cls || "btn", text); b.type = "button"; b.setAttribute(attr, ""); return b; }
  function gitHub(url, text) { var a = link(url, text); if (a.tagName !== "A") return null; a.className = "btn"; return a; }
  function openPull(n) { var p = ((known.s && known.s.pulls) || []).filter(function (x) { return x.number === n; })[0]; return p ? gitHub(p.url, "Open #" + n + " on GitHub") : null; }
  // The fork's own list of pull requests, from the address of one the service already sent. None yet, no button.
  function forkLink() {
    var row = D.getElementById("pg-pr"), any = ((known.s && known.s.pulls) || [])[0], url = String((any && any.url) || (row && row.getAttribute("data-pull")) || "");
    if (!GH.test(url)) return null;
    var a = el("a", "btn", "Open your pull requests");
    a.setAttribute("href", url.replace(/\/pull\/.*$/, "/pulls")); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener");
    return a;
  }
  function acts(items) { var d = el("div", "pg-acts"); items.forEach(function (n) { if (n) d.appendChild(n); }); return d.childNodes.length ? d : null; }

  function check() { return button("Check again", "data-check"); }
  function costs() { return "Codex comments on #" + fin.pick + " in about 4 minutes. It points out problems, and you make the fixes."; }

  // { title, parts } of the open notice.
  function notice() {
    var s = known.s, kind = finalCase(), p = pullsOf(s), rec = sent.final, busy = out(rec), lost = rec && (rec.state === "lost" ? rec : rec.before);
    var again = lost ? para("You asked for the final review of #" + lost.pr + " earlier and no answer came back. It might still have been asked for, so look at #" + lost.pr + " on GitHub before you ask again.") : null;
    if (rec && !busy && !(rec.checked && !fin.unread)) return { title: ended(rec), parts: [para(said("final")), rec.state === "refused" ? again : null, acts([openPull(rec.pr), rec.state === "lost" ? check() : null, button("Close", "data-no")])] };
    var freed = s && s.finalFreed && s.finalFreed.pr ? para("Codex hit its usage limit on #" + s.finalFreed.pr + ", so you still have this week's final review.") : null;
    var warn = again || (fin.gone ? para("#" + fin.gone + " is no longer in the list of open pull requests.") : null);
    if (busy) kind = p.finals.length > 1 && p.finals.some(function (x) { return x.number === rec.pr; }) ? "several" : "ready";
    if (kind === "unread") return { title: "Your pull requests couldn't be read just now", parts: [para("The final review needs an open pull request from dev into main."), acts([button("Try again", "data-check")])] };
    if (kind === "reason") {
      var client = s.reason === "not_linked" ? el("a", "btn", "Open the Client page") : null;
      if (client) client.setAttribute("href", "client-lead.html");
      return { title: "The final review isn't ready yet", parts: [para(REASON[s.reason] || "Your fork couldn't be read just now."), acts([client])] };
    }
    if (kind === "used") {
      var d = s.final || {};
      return { title: FAIL.final_used, parts: [para(!d.pr ? "You get one a week." : d.byTrainer ? "Your trainer asked for it on #" + d.pr + onDay(d.at) + "." : usedNote(d)), d.pr ? acts([openPull(d.pr)]) : null] };
    }
    if (kind === "merged") {
      return { title: "#" + weekPull() + " is already in main", parts: [warn,
        para("The final review reads a pull request from dev into main that is still open. If you have more to deliver, open a new one. " + FORK + "."),
        acts([forkLink(), check()]), freed, para((lost ? "" : UNUSED + " ") + "A new pull request can take 15 minutes to show here.", "muted")] };
    }
    if (kind === "none") {
      return { title: "You have no pull request from dev into main yet", parts: [warn, diagram(false),
        para("The final review reads what you're about to deliver. " + ORDER, "muted"),
        list(["On GitHub, open a pull request from your branch into dev. " + FORK + ", then merge it.", "Open another from dev into main, in your own fork again.", "Come back and press Final review again."]),
        acts([forkLink(), check()]), freed, para((lost ? "" : UNUSED + " ") + "A new pull request can take 15 minutes to show here.", "muted")] };
    }
    if (kind === "side") {
      var many = p.sides.length > 1, one = names(p.sides), last = "Open a pull request from dev into main. " + FORK + ", then press Final review again.";
      return { title: skips(p.sides), parts: [warn, diagram(true),
        para("The final review reads dev into main. " + ORDER, "muted"),
        list(many ? ["On each one, press Edit by the title and change the base from main to dev.", "Merge them into dev.", last]
          : ["On " + one + ", press Edit by the title and change the base from main to dev.", "Merge " + one + " into dev.", last]),
        acts(p.sides.map(function (x) { return openPull(x.number); }).concat(check())), freed, lost ? null : para(UNUSED, "muted")] };
    }
    var pick = null, cost = para(costs());
    cost.id = "pg-final-cost";
    if (kind === "several" || fin.gone) {
      pick = el("fieldset"); pick.disabled = busy;
      pick.appendChild(el("legend", "sr-only", "Pull requests from dev into main"));
      p.finals.forEach(function (x) {
        var lab = el("label"), i = el("input");
        i.type = "radio"; i.name = "pg-final-pr"; i.value = String(x.number); i.checked = x.number === fin.pick;
        lab.appendChild(i); lab.appendChild(el("span", null, numbered(x))); pick.appendChild(lab);
      });
    }
    var go = fin.pick ? button(busy ? "Asking…" : lost ? "Ask again" : "Ask for the final review", "data-go", "btn pg-go") : null;
    if (busy) go.setAttribute("aria-disabled", "true");
    return { title: pick ? "Which one should the final review read?" : lost ? "Ask again for the final review of #" + fin.pick + "?" : "Ask for the final review of #" + fin.pick + "?",
      parts: [warn, pick, fin.pick ? cost : null, freed, p.sides.length ? para(skips(p.sides) + ", so the final review can't read " + (p.sides.length > 1 ? "them." : "it."), "muted") : null,
        acts([go, button("Not yet", "data-no")])] };
  }
  function ended(rec) {
    return rec.state === "asked" ? "You asked for the final review of #" + rec.pr : rec.state === "lost" ? "We can't tell if #" + rec.pr + " got its final review" : (rec.before ? "This time the" : "The") + " final review of #" + rec.pr + " wasn't asked for";
  }
  function finalSub() {
    var s = known.s, p = pullsOf(s), rec = sent.final;
    if (rec && !fin.open && out(rec)) return "Asking for the final review of #" + rec.pr + "…";
    if (s && s.finalUsed) return s.final && s.final.pr ? (s.final.byTrainer ? "Final review asked by your trainer on #" : "Final review asked for on #") + s.final.pr + onDay(s.final.at) : FAIL.final_used;
    if (rec && !fin.open) return ended(rec);
    return p.finals.length ? names(p.finals) + ", dev into main" : "One final review a week, dev into main";
  }
  // The pick is the learner's while the notice is open: it is dropped when it leaves the list, never moved.
  function keepPick() {
    var p = pullsOf(known.s).finals, has = p.some(function (x) { return x.number === fin.pick; });
    if (out(sent.final) || has || !known.s || known.s.reason) return;
    if (fin.pick && fin.title) { fin.gone = fin.pick; fin.pick = 0; }
    else if (!fin.gone) fin.pick = p.length ? p[0].number : 0;
  }
  function drawFinal() {
    var btn = D.getElementById("pg-final"), box = D.getElementById("pg-final-box"), sub = D.getElementById("pg-final-s");
    if (!btn || !box || !sub) return;
    if (known.off) fin.open = false;
    btn.hidden = sub.hidden = known.off;
    sub.textContent = known.off ? "" : finalSub();
    btn.setAttribute("aria-expanded", String(fin.open));
    box.hidden = !fin.open;
    if (!fin.open) { box.textContent = ""; fin.key = fin.title = ""; fin.gone = 0; fin.unread = false; return; }
    keepPick();
    var s = known.s || {}, key = JSON.stringify([s.pulls, s.final, s.finalUsed, s.finalFreed, s.reason, sent.final, sent.final && said("final"), fin.gone, !fin.pick, fin.unread, weekPull()]);
    if (key === fin.key) return;   // nothing to change, so the learner's place in it stays
    var inside = box.contains(D.activeElement), n = notice(), h = el("h3", null, n.title);
    fin.key = key; fin.drawn = Date.now();
    h.id = "pg-final-h"; h.setAttribute("tabindex", "-1");
    box.textContent = "";
    [h].concat(n.parts).forEach(function (x) { if (x) box.appendChild(x); });
    if (inside) h.focus();
    if (n.title !== fin.title) tell(n.title);
    fin.title = n.title;
  }
  function tell(text) { var live = D.getElementById("live"); if (live) live.textContent = text; }
  function shut() {
    var rec = sent.final;
    fin.open = false;
    if (rec && (rec.state === "refused" || (rec.state === "asked" && known.s.finalUsed))) { sent.final = rec.before; settle(); }
    drawFinal();
    D.getElementById("pg-final").focus();
  }
  function toggle(e) {
    if (e.detail > 1) return;   // the rest of a double-click
    if (fin.open) { shut(); return; }
    fin.open = true;
    D.getElementById("pg-final-box").toggleAttribute("data-in", !!e.detail);   // a key press gets no motion
    drawFinal();
    if (known.s && !out(sent.final) && Date.now() - known.at > STALE) refresh(D.getElementById("pg-codex"));
  }
  // Safari doesn't focus a pressed button, so drawFinal() can't tell that focus was inside.
  function land() { var a = D.activeElement; if (fin.open && (!a || a === D.body)) D.getElementById("pg-final-h").focus(); }
  async function askFinal(box) {
    if (out(sent.final) || fin.soon || Date.now() - fin.drawn < WAIT) return;
    var going = post("final", fin.pick, D.getElementById("pg-codex"));
    drawFinal();
    if (box.contains(D.activeElement)) box.querySelector("[data-go]").focus();
    await going;
    drawFinal();
    tell(said("final") || FAIL.final_used);
    land();
  }
  async function checkAgain(btn) {
    if (btn.getAttribute("aria-disabled") === "true") return;
    btn.setAttribute("aria-disabled", "true"); btn.textContent = "Checking…";
    var good = await refresh(D.getElementById("pg-codex")), rec = sent.final;
    fin.unread = good === false;
    if (good && rec && rec.state === "lost") rec.checked = true;
    if (good && rec && rec.state === "asked") sent.final = null;
    fin.key = "";
    drawFinal();
    land();
  }
  function bootFinal() {
    var btn = D.getElementById("pg-final"), box = D.getElementById("pg-final-box"), row = D.getElementById("pg-pr");
    if (!btn || !box) return;
    // A held Enter is one press, and one that began too early never sends.
    function began(e) {
      if (e.repeat && e.key === "Enter") { e.preventDefault(); return; }
      fin.soon = Date.now() - fin.drawn < WAIT;
    }
    btn.addEventListener("click", toggle);
    btn.addEventListener("keydown", began);
    box.addEventListener("keydown", began);
    box.addEventListener("pointerdown", began);
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-go")) askFinal(box);
      else if (b.hasAttribute("data-no")) shut();
      else if (b.hasAttribute("data-check")) checkAgain(b);
    });
    box.addEventListener("change", function (e) {
      if (e.target.name !== "pg-final-pr") return;
      var first = !fin.pick;
      fin.pick = Number(e.target.value);
      if (!first) { D.getElementById("pg-final-cost").textContent = costs(); return; }
      drawFinal();
      var on = box.querySelector('input[value="' + fin.pick + '"]'); if (on) on.focus();
    });
    D.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !fin.open || e.defaultPrevented) return;
      if (e.target && e.target !== D.body && e.target !== D && !row.contains(e.target)) return;   // Escape belongs to what has focus
      e.preventDefault();
      shut();
    });
  }

  /* ---------- the client workspace: two buttons and a picker ---------- */
  var ARM_WAIT = 450, ARM_MS = 6000;   // a double-click can't confirm, and a forgotten confirm puts itself back
  var NONE = "No open pull requests in your fork yet. A new one can take 15 minutes; then reload this page.";
  var ui = null;

  function spark() {
    var NS = "http://www.w3.org/2000/svg", v = D.createElementNS(NS, "svg");
    v.setAttribute("class", "cx-ic"); v.setAttribute("viewBox", "0 0 24 24"); v.setAttribute("aria-hidden", "true"); v.setAttribute("focusable", "false");
    ["M11 4.5c.7 4.1 2.4 5.8 6.5 6.5-4.1.7-5.8 2.4-6.5 6.5-.7-4.1-2.4-5.8-6.5-6.5 4.1-.7 5.8-2.4 6.5-6.5z", "M18.5 3v3.5M16.75 4.75h3.5"].forEach(function (d) {
      var x = D.createElementNS(NS, "path"); x.setAttribute("d", d); v.appendChild(x);
    });
    return v;
  }
  function control(id, name) {
    var b = el("button", "cx-c"), t = el("span", "cx-ct");
    b.type = "button"; b.id = id; b.disabled = true;
    b.appendChild(spark());
    t.appendChild(el("b", null, name)); t.appendChild(el("span", "cx-b"));
    b.appendChild(t);
    return b;
  }
  function caption(b, text, off) { b.querySelector(".cx-b").textContent = text; b.disabled = !!off; }
  /* Draws the buttons disabled; boot() loads their state. */
  function mount(box) {
    if (ui && ui.box === box) return;
    var list = box.querySelector("#pg-codex-list");
    ui = { box: box, s: null, daily: control("pg-codex-ask", "Codex"), final: control("pg-codex-final", "Final Codex"), note: box.querySelector("#pg-codex-note"), live: el("span", "vh"), dlg: null, pick: 0, busy: false, arm: null };
    ui.live.setAttribute("role", "status");
    ui.daily.setAttribute("aria-haspopup", "dialog");
    [ui.daily, ui.final, ui.live].forEach(function (n) { list.appendChild(n); });
    caption(ui.daily, "Any pull request", true);
    caption(ui.final, "Dev into main", true);
    ui.daily.addEventListener("click", openPicker);
    ui.final.addEventListener("click", pressFinal);
    ui.final.addEventListener("focusout", disarm);
    ui.final.addEventListener("keydown", function (e) {
      if (!ui.arm) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); disarm(); }
      else if (e.repeat) e.preventDefault();   // a held Enter is one press
    });
    ui.note.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-again]")) { say(""); loadPicker(); } });
  }
  function numbered(p) { return "#" + p.number + " " + (p.title || ""); }
  function pullOf(n) { return ((ui.s && ui.s.pulls) || []).filter(function (p) { return p.number === n; })[0] || null; }
  function finalPull() { return ((ui.s && ui.s.pulls) || []).filter(function (p) { return p.final; })[0] || null; }
  function askedOn(d, when) { return (d && d.byTrainer ? "Asked by your trainer" : "Asked") + (d && d.pr ? " on #" + d.pr : "") + when; }
  function say(parts) {
    ui.note.textContent = "";
    [].concat(parts).forEach(function (x) { if (x) ui.note.appendChild(typeof x === "string" ? D.createTextNode(x) : x); });
  }
  function readOn(d) { var p = d && pullOf(d.pr); return p ? ["Read what Codex said on ", link(p.url, "#" + p.number), ". "] : []; }
  function drawPicker(msg) {
    var s = ui.s, pulls = s.pulls || [], f = finalPull(), parts = [];
    caption(ui.daily, s.usedToday ? askedOn(s.today, " today") : "Any pull request", !pulls.length);
    caption(ui.final, s.finalUsed ? askedOn(s.final, s.final ? onDay(s.final.at) : "") : f ? "#" + f.number + ", dev into main" : "Dev into main", s.finalUsed || !f);
    if (msg) parts.push(msg + " ");
    else if (!pulls.length) parts.push(NONE + " ");
    if (s.finalFreed && s.finalFreed.pr) parts.push("Codex hit its usage limit on #" + s.finalFreed.pr + ", so you still have this week's final review. ");
    if (s.usedToday) parts = parts.concat(readOn(s.today));
    if (s.finalUsed) parts = parts.concat(readOn(s.final));
    say(parts);
  }
  function offPicker(text, again) {
    ui.s = null;
    caption(ui.daily, "Any pull request", true); caption(ui.final, "Dev into main", true);
    var b = again ? el("button", "linkish", "Try again") : null;
    if (b) { b.type = "button"; b.setAttribute("data-again", ""); }
    say([text + " ", b]);
  }
  async function loadPicker(msg) {
    var r = await call("GET"), s = r && r.body;
    if (r && (r.status === 404 || (s && s.ok && (!s.configured || s.reason === "not_read")))) offPicker(REASON.not_read);
    else if (!s || !s.ok) offPicker((msg ? msg + " " : "") + "Your pull requests couldn't be read just now.", true);
    else if (s.reason) offPicker(s.reason === "not_linked" ? "Link your fork to ask for a review." : REASON[s.reason] || "Your fork couldn't be read just now.");
    else { ui.s = s; drawPicker(msg); }
  }
  async function send(pr, btn) {
    if (ui.busy) return;
    ui.busy = true;
    ui.daily.disabled = ui.final.disabled = true;
    btn.querySelector(".cx-b").textContent = "Asking…";
    var r = await call("POST", { pr: pr });
    await loadPicker(answer(r, pr));
    ui.busy = false;
    if (!D.activeElement || D.activeElement === D.body) { ui.note.setAttribute("tabindex", "-1"); ui.note.focus(); }
  }

  function disarm() {
    if (!ui.arm) return;
    root.clearTimeout(ui.arm.timer); ui.arm = null;
    ui.final.removeAttribute("data-arm");
    ui.final.querySelector("b").textContent = "Final Codex";
    ui.live.textContent = "";
  }
  function pressFinal() {
    var f = finalPull();
    if (ui.busy || !f || !canAsk(ui.s, f)) return;
    if (!ui.arm) {
      ui.final.setAttribute("data-arm", "");
      ui.final.querySelector("b").textContent = "Confirm final review";
      ui.live.textContent = "Press again to ask for the final review of #" + f.number + ".";
      ui.final.focus();
      ui.arm = { pr: f.number, at: Date.now(), timer: root.setTimeout(disarm, ARM_MS) };
      return;
    }
    if (Date.now() - ui.arm.at < ARM_WAIT) return;
    var pr = ui.arm.pr;
    disarm();
    send(pr, ui.final);
  }

  // "Ask Codex" before the first press, and how many are left after it.
  var ASK = "Ask Codex";
  function armGo(go) {
    go.setAttribute("data-arm", String(Date.now()));
    go.textContent = "Confirm, 1 of 1 today";
    tellPick("Press again to ask Codex to read #" + ui.pick + ".");
    go.focus();
  }
  function restGo() {
    var go = ui.dlg && ui.dlg.querySelector("[data-go]");
    if (!go || !go.hasAttribute("data-arm")) return;
    go.removeAttribute("data-arm");
    go.textContent = ASK;
    tellPick("");
  }
  function tellPick(text) { var say = ui.dlg && ui.dlg.querySelector(".cx-say"); if (say) say.textContent = text; }

  function optionNote(p) { return sideMain(p) ? SIDE : rowNote(p); }
  function option(p, on) {
    var li = el("li", "cx-o"), lab = el("label"), i = el("input"), t = el("span", "cx-ot");
    i.type = "radio"; i.name = "cx-pr"; i.value = String(p.number); i.checked = ui.pick === p.number; i.disabled = !on;
    t.appendChild(el("b", null, numbered(p))); t.appendChild(el("span", "cx-b", optionNote(p)));
    lab.appendChild(i); lab.appendChild(t); li.appendChild(lab);
    return li;
  }
  function openPicker() {
    if (ui.busy || !ui.s || !(ui.s.pulls || []).length) return;
    var s = ui.s, can = s.pulls.filter(function (p) { return !p.final && canAsk(s, p); });
    ui.pick = can.length ? can[0].number : 0;
    var d = ui.dlg || D.createElement("dialog"), h = el("h2", null, s.usedToday ? FAIL.used_today : can.length ? "Which one should Codex read? One a day." : "No pull request into dev is open."), ul = el("ul", "cx-os"), acts = el("div", "cx-acts");
    var say = el("p", "cx-say vh");
    say.setAttribute("role", "status");
    if (!ui.dlg) {
      ui.dlg = d; d.id = "cx-pick"; d.className = "cx-pick"; d.setAttribute("aria-labelledby", "cx-pick-h");
      /* Ask Codex takes two presses, as the final review does. The first names what is left; the second sends.
         The dialog shuts before the send, so the same press can never go twice, and picking another pull request,
         Cancel, Escape or closing puts the button back to Ask Codex. */
      d.addEventListener("click", function (e) {
        if (e.target === d || (e.target.closest && e.target.closest("[data-no]"))) { d.close(); return; }
        var go = e.target.closest && e.target.closest("[data-go]");
        if (!go || !ui.pick || ui.busy) return;
        if (!go.hasAttribute("data-arm")) { armGo(go); return; }
        if (Date.now() - Number(go.getAttribute("data-arm")) < ARM_WAIT) return;   // the rest of a double-click
        var pr = ui.pick;
        d.close();
        send(pr, ui.daily);
      });
      d.addEventListener("change", function (e) {
        if (e.target.name !== "cx-pr") return;
        ui.pick = Number(e.target.value);
        restGo();
      });
      d.addEventListener("close", restGo);
      D.body.appendChild(d);
    }
    h.id = "cx-pick-h";
    s.pulls.forEach(function (p) { if (!p.final || sideMain(p)) ul.appendChild(option(p, can.indexOf(p) >= 0)); });
    var no = el("button", "btn btn-quiet", can.length ? "Cancel" : "Close"); no.type = "button"; no.setAttribute("data-no", ""); acts.appendChild(no);
    if (can.length) { var go = el("button", "btn cx-go", ASK); go.type = "button"; go.setAttribute("data-go", ""); acts.appendChild(go); }
    d.replaceChildren.apply(d, [h, ul, say, acts]);
    d.showModal();
    d.style.setProperty("--cx-top", Math.max(16, Math.min(ui.daily.getBoundingClientRect().bottom + 8, root.innerHeight - d.getBoundingClientRect().height - 16)) + "px");
    var first = d.querySelector("input:not([disabled])"); if (first) first.focus();
  }

  function boot() {
    var box = D.getElementById("pg-codex");
    if (!box) return;
    if (box.hasAttribute("data-picker")) { mount(box); loadPicker(); return; }
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-pr]");
      if (b && !b.disabled) ask(box, Number(b.getAttribute("data-pr")));
    });
    bootFinal();
    refresh(box);
  }

  root.FDE_CODEX_REVIEW = { boot: boot, mount: mount, _test: { pill: pill, canAsk: canAsk, rowNote: rowNote, sideMain: sideMain, usedNote: usedNote, REASON: REASON, FAIL: FAIL, GH: GH } };
  if (D && D.getElementById && D.getElementById("pg-codex")) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof window !== "undefined" ? window : this);
