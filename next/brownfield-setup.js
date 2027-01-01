/* "Set up your fork first": the first time a learner opens the Juniper Vale starter repository from the site, this
   pop-up names the four setup steps before GitHub opens. The steps themselves are on the client page (client-lead.js).
   - Catches clicks on any link to the starter repository. Shown once per learner in this browser (localStorage, keyed
     by a short hash of the signed-in identity, never the code itself). After that the link opens GitHub straight away.
   - Week 1 Day 1 gets a "Show the setup steps" button under its fork steps, which opens the pop-up again any time.
   - A native <dialog> opened with showModal(): focus stays inside, Esc closes, focus returns where it was.
     Without showModal or storage the link just opens GitHub, so nothing is ever blocked. */
(function () {
  "use strict";
  var REPO = "https://github.com/fde-program/fde-pc-insurance-modernization";
  var STEPS = [
    ["Fork the starter repository", "Put your initials in front of its name"],
    ["Run it on your laptop", "Its README has the steps"],
    ["Add a dev branch and the branch rules", "A fork doesn’t copy the rules"],
    ["Link your fork", "So the site knows which one is yours"]
  ];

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
    var h = make("h2", null, "Set up your fork first");
    h.id = "bf-setup-h";
    head.appendChild(h);
    var x = make("button", "icon-btn bf-x");
    x.type = "button";
    x.setAttribute("aria-label", "Close");
    x.setAttribute("data-bf-close", "");
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    head.appendChild(x);
    dlg.appendChild(head);

    var body = make("div", "bf-body");
    body.appendChild(make("p", null, "Four short steps. In Week 1 the client page walks you through them one at a time."));
    var ol = make("ol", "bf-steps");
    STEPS.forEach(function (s) {
      var li = make("li"), t = make("span");
      t.appendChild(make("b", null, s[0]));
      t.appendChild(make("span", null, s[1]));
      li.appendChild(t); ol.appendChild(li);
    });
    body.appendChild(ol);
    var rules = make("p", "bf-note");
    if (window.FDE_versionOf && window.FDE_versionOf(1)) {   // that batch's Day 1 doesn't list the steps (open-weeks.js)
      rules.appendChild(document.createTextNode("The starter repository's README has these steps too."));
    } else {
      rules.appendChild(document.createTextNode("Past Week 1, or not signed in? The branch rules are in "));
      var d1 = make("a", null, "Week 1 Day 1’s launch sequence");
      d1.href = "w01d1.html#start";
      d1.setAttribute("data-bf-close", "");
      rules.appendChild(d1);
      rules.appendChild(document.createTextNode("."));
    }
    body.appendChild(rules);
    dlg.appendChild(body);

    var foot = make("div", "bf-foot");
    var later = make("button", "btn btn-quiet bf-later", "Later");
    later.type = "button";
    later.setAttribute("data-bf-close", "");
    foot.appendChild(later);
    var go = make("a", "btn btn-quiet", "Just open the repository");
    go.href = REPO;
    go.target = "_blank";
    go.rel = "noopener";
    go.setAttribute("data-bf-go", "");
    foot.appendChild(go);
    var set = make("a", "btn btn-primary", "Set it up");
    set.href = "client-lead.html?w=1#requirements";
    foot.appendChild(set);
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

  function addReopenButton() {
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
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addReopenButton); else addReopenButton();
})();
