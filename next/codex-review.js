/* codex-review.js: the "Code review" block on Your progress (next/progress.html #pg-codex). It follows the D draft's
   Code review block (site-redesign-d/d/learner-progress-draft.html: ld-blk, wl-top with a wst state pill).
   Charles, Dec 9: a Codex review button, one a day per learner, and a final one a week on the dev-to-main PR.
   GET /me/codex-review (fde-backend draft PR 73) lists the open PRs in the learner's own fork and what's used; the
   button sends POST /me/codex-review {pr}. The backend posts the request on the PR; Codex answers there, so this
   block only links to the PR. The branch decides (Charles, Dec 24): into dev, the daily review; dev into
   main, the week's final one; any other branch into main gets no button and a notice to open it from dev. Hidden when the backend has no route yet, no review token, or no linked fork.
   Everything is built with text nodes.
   The client workspace marks its #pg-codex with data-picker and gets two buttons instead of a row per pull request:
   Codex opens the list to pick one from, Final Codex asks on its second press. */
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
  // Into main, but not from dev.
  function sideMain(p) { return p.base === "main" && !p.final; }
  // Which button a PR row gets: null when that kind is used.
  function canAsk(s, p) { return sideMain(p) ? false : p.final ? !s.finalUsed : !s.usedToday; }
  function rowNote(p) { return sideMain(p) ? (p.head || "Another branch") + " into main" : p.final ? "Final: dev into main" : "Into " + (p.base || "dev"); }
  function onDay(at) {
    var t = new Date(at);
    return !at || isNaN(t) ? "" : " on " + t.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
  }
  // Asked on another dev-into-main PR this week.
  function usedNote(f) { return "This week's final review was asked for on #" + f.pr + onDay(f.at) + "."; }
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
      if (sideMain(p)) t.appendChild(el("span", "muted cx-b", SIDE));
      else if (p.final && s.finalUsed && s.final && s.final.pr && s.final.pr !== p.number) t.appendChild(el("span", "muted cx-b", usedNote(s.final)));
      li.appendChild(t);
      var done = (p.final ? s.final : s.today);
      if (sideMain(p)) { var w = el("span", "wst", "Not from dev"); w.setAttribute("data-on", "watch"); li.appendChild(w); }
      else if (done && done.pr === p.number) li.appendChild(el("span", "wst", done.byTrainer ? "Asked by your trainer" : "Asked"));
      else if (canAsk(s, p)) {
        var b = el("button", "btn btn-quiet btn-sm", p.final ? "Final review" : "Ask Codex");
        b.type = "button"; b.setAttribute("data-pr", String(p.number));
        b.setAttribute("aria-label", (p.final ? "Final review of pull request " : "Ask Codex to review pull request ") + p.number);
        li.appendChild(b);
      }
      list.appendChild(li);
    });
    if (!(s.pulls || []).length) list.appendChild(el("li", "muted", "No open pull requests in your fork yet. Opened one just now? It shows here within 15 minutes."));
    note.textContent = msg || (s.finalFreed && s.finalFreed.pr ? "Codex hit its usage limit on #" + s.finalFreed.pr + ", so you still have this week's final review. " : "") + "Codex comments on your pull request in about 4 minutes. It points out problems; you make the fixes.";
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
  async function ask(box, pr, btn) {
    btn.disabled = true;
    btn.textContent = "Asking…";
    var r = await call("POST", { pr: pr });
    var live = D.getElementById("live");
    var s = await load(box);
    var msg = answer(r, pr);
    if (s && !s.reason) draw(box, s, msg); else D.getElementById("pg-codex-note").textContent = msg;
    if (live) live.textContent = msg;
  }

  /* ---------- the client workspace: two buttons and a picker ---------- */
  var ARM_WAIT = 450, ARM_MS = 6000;   // a double-click can't confirm, and a forgotten confirm puts itself back
  var NONE = "No open pull requests in your fork yet. Opened one just now? It shows here within 15 minutes.";
  var ABOUT = "Codex comments on it in about 4 minutes. It points out problems; you make the fixes.";
  var ui = null;   // { box, s, daily, final, note, live, dlg, pick, busy, arm: { pr, at, timer } }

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
  /* Draws the buttons in their waiting state, before any answer; boot() asks the service. */
  function mount(box) {
    if (ui && ui.box === box) return;
    var list = box.querySelector("#pg-codex-list");
    ui = { box: box, s: null, daily: control("pg-codex-ask", "Codex"), final: control("pg-codex-final", "Final Codex"), note: box.querySelector("#pg-codex-note"), live: el("span", "vh"), dlg: null, pick: 0, busy: false, arm: null };
    ui.live.setAttribute("role", "status");
    ui.daily.setAttribute("aria-haspopup", "dialog");
    [ui.daily, ui.final, ui.live].forEach(function (n) { list.appendChild(n); });
    caption(ui.daily, "Any pull request, one a day", true);
    caption(ui.final, "Dev into main, one a week", true);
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
    caption(ui.daily, s.usedToday ? askedOn(s.today, " today") : "Any pull request, one a day", !pulls.length);
    caption(ui.final, s.finalUsed ? askedOn(s.final, s.final ? onDay(s.final.at) : "") : f ? "#" + f.number + ", dev into main, one a week" : "Dev into main, one a week", s.finalUsed || !f);
    if (msg) parts.push(msg + " ");
    else if (!pulls.length) parts.push(NONE + " ");
    if (s.finalFreed && s.finalFreed.pr) parts.push("Codex hit its usage limit on #" + s.finalFreed.pr + ", so you still have this week's final review. ");
    if (s.usedToday) parts = parts.concat(readOn(s.today));
    if (s.finalUsed) parts = parts.concat(readOn(s.final));
    say(parts);
  }
  function offPicker(text, again) {
    ui.s = null;
    caption(ui.daily, "Any pull request, one a day", true); caption(ui.final, "Dev into main, one a week", true);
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
      ui.live.textContent = "Press again to ask for the final review of #" + f.number + ". You get one a week.";
      ui.final.focus();
      ui.arm = { pr: f.number, at: Date.now(), timer: root.setTimeout(disarm, ARM_MS) };
      return;
    }
    if (Date.now() - ui.arm.at < ARM_WAIT) return;
    var pr = ui.arm.pr;
    disarm();
    send(pr, ui.final);
  }

  function optionNote(p) { return sideMain(p) ? SIDE : p.final ? "Dev into main. Ask with Final Codex." : rowNote(p); }
  function option(p, on) {
    var li = el("li", "cx-o"), lab = el("label"), i = el("input"), t = el("span", "cx-ot"), a = link(p.url, "Open");
    i.type = "radio"; i.name = "cx-pr"; i.value = String(p.number); i.checked = ui.pick === p.number; i.disabled = !on;
    t.appendChild(el("b", null, numbered(p))); t.appendChild(el("span", "cx-b", optionNote(p)));
    lab.appendChild(i); lab.appendChild(t); li.appendChild(lab);
    if (a.tagName === "A") { a.className = "cx-open"; a.setAttribute("aria-label", "Open pull request " + p.number + " on GitHub"); li.appendChild(a); }
    return li;
  }
  function openPicker() {
    if (ui.busy || !ui.s || !(ui.s.pulls || []).length) return;
    var s = ui.s, can = s.pulls.filter(function (p) { return !p.final && canAsk(s, p); });
    ui.pick = can.length ? can[0].number : 0;
    var d = ui.dlg || D.createElement("dialog"), h = el("h2", null, s.usedToday ? FAIL.used_today : can.length ? "Which one should Codex read? One a day." : "No pull request into dev is open."), ul = el("ul", "cx-os"), acts = el("div", "cx-acts");
    if (!ui.dlg) {
      ui.dlg = d; d.id = "cx-pick"; d.className = "cx-pick"; d.setAttribute("aria-labelledby", "cx-pick-h");
      d.addEventListener("click", function (e) {
        if (e.target === d || (e.target.closest && e.target.closest("[data-no]"))) { d.close(); return; }
        if (e.target.closest && e.target.closest("[data-go]") && ui.pick) { var pr = ui.pick; d.close(); send(pr, ui.daily); }
      });
      d.addEventListener("change", function (e) {
        if (e.target.name !== "cx-pr") return;
        ui.pick = Number(e.target.value);
        d.querySelector("[data-go]").textContent = "Ask Codex about #" + ui.pick;
      });
      D.body.appendChild(d);
    }
    h.id = "cx-pick-h";
    s.pulls.forEach(function (p) { ul.appendChild(option(p, can.indexOf(p) >= 0)); });
    var no = el("button", "btn btn-quiet", can.length ? "Cancel" : "Close"); no.type = "button"; no.setAttribute("data-no", ""); acts.appendChild(no);
    if (can.length) { var go = el("button", "btn cx-go", "Ask Codex about #" + ui.pick); go.type = "button"; go.setAttribute("data-go", ""); acts.appendChild(go); }
    d.replaceChildren.apply(d, [h, ul].concat(can.length ? [el("p", "cx-b", ABOUT)] : [], [acts]));
    d.showModal();
    // Beside the button that opened it where there is room; phones get a sheet at the bottom edge (client-lead.css).
    d.style.top = root.matchMedia && root.matchMedia("(min-width: 768px)").matches ? Math.max(16, Math.min(ui.daily.getBoundingClientRect().bottom + 8, root.innerHeight - d.getBoundingClientRect().height - 16)) + "px" : "";
    var first = d.querySelector("input:not([disabled])"); if (first) first.focus();
  }

  function boot() {
    var box = D.getElementById("pg-codex");
    if (!box) return;
    if (box.hasAttribute("data-picker")) { mount(box); loadPicker(); return; }
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-pr]");
      if (b && !b.disabled) ask(box, Number(b.getAttribute("data-pr")), b);
    });
    load(box);
  }

  root.FDE_CODEX_REVIEW = { boot: boot, mount: mount, _test: { pill: pill, canAsk: canAsk, rowNote: rowNote, sideMain: sideMain, usedNote: usedNote, REASON: REASON, FAIL: FAIL, GH: GH } };
  if (D && D.getElementById && D.getElementById("pg-codex")) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof window !== "undefined" ? window : this);
