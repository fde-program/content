/* codex-review.js: the "Code review" block on Your progress (next/progress.html #pg-codex). It follows the D draft's
   Code review block (site-redesign-d/d/learner-progress-draft.html: ld-blk, wl-top with a wst state pill).
   Charles, Dec 9: a Codex review button, one a day per learner, and on Friday a second one on the dev-to-main PR.
   GET /me/codex-review (fde-backend draft PR 73) lists the open PRs in the learner's own fork and what's used; the
   button sends POST /me/codex-review {pr}. The backend posts the request on the PR; Codex answers there, so this
   block only links to the PR. Hidden when the backend has no route yet, no review token, or no linked fork.
   Everything is built with text nodes. */
(function (root) {
  "use strict";
  var D = root.document;
  var REASON = {
    not_linked: "Link your fork on the Client page to ask for a review.",
    not_in_org: "Your fork needs to be in the fde-program org.",
    not_read: "Reviews aren't switched on yet.",
    rate_limited: "GitHub is busy. Try again in a few minutes."
  };
  var FAIL = {
    used_today: "You've used today's review. You get another tomorrow.",
    final_used: "You've used this week's final review.",
    pr_not_open: "That pull request isn't open any more.",
    not_your_pr: "Only pull requests inside your own fork can be reviewed.",
    pr_not_found: "GitHub couldn't find that pull request.",
    review_not_configured: "Reviews aren't switched on yet.",
    token_refused: "GitHub refused the request. Your trainer has been told.",
    rate_limited: "GitHub is busy. Try again in a few minutes."
  };
  var LOAD_FAIL = "Codex review couldn't load just now. Reload the page to try again.";
  var GH = /^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+\/pull\/\d+(#[A-Za-z0-9_-]+)?$/;

  function el(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  async function call(method, body, retried) {
    if (!run() || typeof root.fetch !== "function") return null;
    var t = await token(retried);
    if (!t) return null;
    var init = { method: method, headers: { authorization: "Bearer " + t } };
    if (body) { init.headers["content-type"] = "application/json"; init.body = JSON.stringify(body); }
    var res, out = null;
    try { res = await root.fetch(run() + "/me/codex-review", init); } catch (e) { return null; }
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
  // Which button a PR row gets: null when that kind is used.
  function canAsk(s, p) { return p.final ? !s.finalUsed : !s.usedToday; }
  function rowNote(p) { return p.final ? "Final: dev into main" : "Into " + (p.base || "dev"); }
  function link(url, text) {
    if (!GH.test(String(url || ""))) return el("span", null, text);
    var a = el("a", null, text); a.setAttribute("href", url); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener"); return a;
  }

  function draw(box, s, msg) {
    var pg = D.getElementById("pg-codex-state"), list = D.getElementById("pg-codex-list"), note = D.getElementById("pg-codex-note");
    var st = pill(s);
    pg.setAttribute("data-on", st.on); pg.textContent = st.text;
    list.textContent = "";
    (s.pulls || []).forEach(function (p) {
      var li = el("li", "cx-row");
      var t = el("span", "cx-t");
      t.appendChild(link(p.url, "#" + p.number + " " + (p.title || "")));
      t.appendChild(el("span", "muted cx-b", rowNote(p)));
      li.appendChild(t);
      var done = (p.final ? s.final : s.today);
      if (done && done.pr === p.number) li.appendChild(el("span", "wst", done.byTrainer ? "Asked by your trainer" : "Asked"));
      else if (canAsk(s, p)) {
        var b = el("button", "btn btn-quiet btn-sm", p.final ? "Final review" : "Ask Codex");
        b.type = "button"; b.setAttribute("data-pr", String(p.number));
        b.setAttribute("aria-label", (p.final ? "Final review of pull request " : "Ask Codex to review pull request ") + p.number);
        li.appendChild(b);
      }
      list.appendChild(li);
    });
    if (!(s.pulls || []).length) list.appendChild(el("li", "muted", "No open pull requests in your fork yet. Opened one just now? It shows here within 15 minutes."));
    note.textContent = msg || "Codex comments on your pull request in about 4 minutes. It points out problems; you make the fixes.";
    box.hidden = false;
  }

  // A message with no pull request rows (a reason from the backend, or a load that failed). data-cx="note" tells the
  // client page's notes column to show the card with this message instead of its one "Open a pull request" line,
  // which read as if nothing was open (Charles, Dec 18: Taj saw no button on the client tab).
  function noteOnly(box, text) {
    D.getElementById("pg-codex-state").textContent = "";
    D.getElementById("pg-codex-list").textContent = "";
    D.getElementById("pg-codex-note").textContent = text;
    box.setAttribute("data-cx", "note");
    box.hidden = false;
  }

  async function load(box) {
    var r = await call("GET");
    if (!r || r.status === 404 || r.status === 401) { box.hidden = true; return null; }
    if (!r.body || !r.body.ok) { noteOnly(box, LOAD_FAIL); return null; }
    var s = r.body;
    if (!s.configured || s.reason === "not_read") { box.hidden = true; return null; }
    if (s.reason) { noteOnly(box, REASON[s.reason] || "Your fork couldn't be read just now."); return s; }
    box.removeAttribute("data-cx");
    draw(box, s);
    return s;
  }

  async function ask(box, pr, btn) {
    btn.disabled = true;
    btn.textContent = "Asking…";
    var r = await call("POST", { pr: pr });
    var live = D.getElementById("live");
    var s = await load(box);
    var msg;
    if (r && r.body && r.body.ok) msg = "Asked. Codex comments on pull request #" + pr + " in about 4 minutes.";
    else msg = (r && r.body && FAIL[r.body.error]) || "That didn't go through. Try again in a minute.";
    if (s && !s.reason) draw(box, s, msg); else D.getElementById("pg-codex-note").textContent = msg;
    if (live) live.textContent = msg;
  }

  function boot() {
    var box = D.getElementById("pg-codex");
    if (!box) return;
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-pr]");
      if (b && !b.disabled) ask(box, Number(b.getAttribute("data-pr")), b);
    });
    load(box);
  }

  root.FDE_CODEX_REVIEW = { boot: boot, _test: { pill: pill, canAsk: canAsk, rowNote: rowNote, REASON: REASON, FAIL: FAIL, GH: GH, LOAD_FAIL: LOAD_FAIL } };
  if (D && D.getElementById && D.getElementById("pg-codex")) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof window !== "undefined" ? window : this);
