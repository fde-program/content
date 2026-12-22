/* Brownfield setup popup (Charles, Dec 7: "a modal that pops up on the platform on just like, hey, first time ...
   viewing the brown field"). The first time a learner opens the Juniper Vale starter repository from the site, this
   popup shows the fork setup steps before GitHub opens. The steps are Week 1 Day 1's launch-sequence words, copied as
   they stand there (tests/next-brownfield-setup.test.cjs keeps the two the same).
   - Catches clicks on any link to the Juniper Vale starter repository. Shown once per learner in this browser
     (localStorage, keyed by a short hash of the signed-in identity, never the code itself). After that the link
     opens GitHub straight away.
   - Week 1 Day 1 gets a "Show the setup steps" button under its fork steps, which opens the popup again any time.
   - A native <dialog> opened with showModal(): focus stays inside, Esc closes, focus returns where it was.
     Without showModal or storage the link just opens GitHub, so nothing is ever blocked. */
(function () {
  "use strict";
  var REPO = "https://github.com/fde-program/fde-pc-insurance-modernization";
  var INTRO = "Fork it into the fde-program organization with your initials in front of its name (for example AB-fde-pc-insurance-modernization), clone your fork, and follow its README to run it locally.";
  var LEAD = "A fork does not copy the starter repository's branch rules, so add them once before you start work.";
  var STEPS = [
    "In your fork, create a <code>dev</code> branch from <code>main</code>.",
    "Open <strong>Settings</strong> › <strong>Rules</strong> › <strong>Rulesets</strong> › <strong>New ruleset</strong> › <strong>New branch ruleset</strong>. Name it <code>main</code>, set Enforcement to <strong>Active</strong>, and under target branches choose <strong>Include default branch</strong>.",
    "Turn on <strong>Restrict deletions</strong>, <strong>Block force pushes</strong> and <strong>Require a pull request before merging</strong> with 0 required approvals. Leave status checks and code-owner review off until the course adds CI. Press <strong>Create</strong>.",
    "Make a second ruleset the same way, named <code>dev</code>, targeting <strong>Include by pattern</strong> <code>dev</code>."
  ];
  window.FDE_BF_SETUP = { repo: REPO, intro: INTRO, lead: LEAD, steps: STEPS };

  function who() {
    var i = null;
    try { i = window.FDE_getIdentity ? window.FDE_getIdentity() : JSON.parse(localStorage.getItem("fde_identity") || "null"); } catch (e) { i = null; }
    var s = i ? String(i.code || i.email || i.name || "") : "";
    if (!s) return "guest";
    var h = 5381;
    for (var k = 0; k < s.length; k++) h = ((h << 5) + h + s.charCodeAt(k)) >>> 0;
    return h.toString(36);
  }
  function key() { return "fde-d:bf-setup:juniper-vale:" + who(); }
  function seen() { try { return localStorage.getItem(key()) === "1"; } catch (e) { return true; } }
  function markSeen() { try { localStorage.setItem(key(), "1"); } catch (e) { /* private window: the link still works */ } }

  function make(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }

  var dlg = null;
  function build() {
    dlg = make("dialog", "bf");
    dlg.id = "bf-setup";
    dlg.setAttribute("aria-labelledby", "bf-setup-h");
    var head = make("div", "bf-head");
    var ttl = make("div");
    ttl.appendChild(make("p", "bf-kick", "Juniper Vale starter repository"));
    var h = make("h2", null, "Set up your fork first");
    h.id = "bf-setup-h";
    ttl.appendChild(h);
    head.appendChild(ttl);
    var x = make("button", "icon-btn bf-x");
    x.type = "button";
    x.setAttribute("aria-label", "Close");
    x.setAttribute("data-bf-close", "");
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    head.appendChild(x);
    dlg.appendChild(head);

    var body = make("div", "bf-body");
    body.appendChild(make("p", null, INTRO));
    body.appendChild(make("p", null, LEAD));
    var ol = make("ol", "bf-steps");
    STEPS.forEach(function (s) { var li = make("li"); li.innerHTML = s; ol.appendChild(li); });
    body.appendChild(ol);
    var again = make("p", "bf-note");
    if (window.FDE_versionOf && window.FDE_versionOf(1)) {   // that batch's Day 1 doesn't list the steps (open-weeks.js)
      again.appendChild(document.createTextNode("The starter repository's README has these steps too."));
    } else {
      again.appendChild(document.createTextNode("These steps stay in "));
      var d1 = make("a", null, "Week 1 Day 1's launch sequence");
      d1.href = "w01d1.html#start";
      again.appendChild(d1);
      again.appendChild(document.createTextNode("."));
    }
    body.appendChild(again);
    dlg.appendChild(body);

    var foot = make("div", "bf-foot");
    var go = make("a", "btn btn-primary", "Open the starter repository");
    go.href = REPO;
    go.target = "_blank";
    go.rel = "noopener";
    go.setAttribute("data-bf-go", "");
    foot.appendChild(go);
    var cl = make("button", "btn btn-outline", "Close");
    cl.type = "button";
    cl.setAttribute("data-bf-close", "");
    foot.appendChild(cl);
    dlg.appendChild(foot);

    dlg.addEventListener("click", function (e) {
      if (e.target === dlg || e.target.closest("[data-bf-close]")) dlg.close();
      else if (e.target.closest("[data-bf-go]")) setTimeout(function () { dlg.close(); }, 0);
    });
    document.body.appendChild(dlg);
  }
  function open() {
    if (!dlg) build();
    if (dlg.open || !dlg.showModal) return false;
    dlg.showModal();
    markSeen();
    return true;
  }

  function isRepo(a) {
    var h = (a.getAttribute("href") || "").replace(/\/+$/, "");
    return h === REPO || h.indexOf(REPO + "/") === 0 || h.indexOf(REPO + "#") === 0 || h.indexOf(REPO + "?") === 0;
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-bf-open]")) { e.preventDefault(); open(); return; }
    var a = e.target.closest("a[href]");
    if (!a || a.hasAttribute("data-bf-go") || !isRepo(a)) return;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (seen() || typeof HTMLDialogElement === "undefined") return;
    e.preventDefault();
    open();
  });

  // Week 1 Day 1: a way back to the popup, under the fork steps it repeats
  function addAgain() {
    var start = document.getElementById("start");
    if (!start || document.querySelector("[data-bf-open]")) return;
    var ps = start.querySelectorAll("p");
    for (var k = 0; k < ps.length; k++) {
      var b = ps[k].querySelector("strong");
      if (!b || b.textContent.trim() !== "Set up your fork.") continue;
      var ol = ps[k].nextElementSibling;
      if (!ol || ol.tagName !== "OL") return;
      var row = make("p", "bf-again");
      var btn = make("button", "btn btn-outline", "Show the setup steps");
      btn.type = "button";
      btn.setAttribute("data-bf-open", "");
      btn.setAttribute("aria-haspopup", "dialog");
      row.appendChild(btn);
      ol.parentNode.insertBefore(row, ol.nextSibling);
      return;
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addAgain); else addAgain();
})();
