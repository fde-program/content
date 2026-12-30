/* The Delivery page. Each dialog.dv-panel has its own address, and history.state.dv keeps the open ones in order, so Back
   closes one at a time and a reload opens the same ones. The calculator stores and sends nothing.
   reading.js saves the two forms; this file never touches them. */
(function () {
  "use strict";
  var D = document, H = window.history, L = window.location;
  var all = function (sel, root) { return Array.prototype.slice.call((root || D).querySelectorAll(sel)); };

  // Names that links to the two pages before this one used, where the part has a new name here.
  var MOVED = { week: "monday", loop: "claude", habits: "rhythm" };
  var live = D.getElementById("rd-live");
  var openers = {}, up = [], moving = false;

  function find(hash) {
    var id = String(hash || "").replace(/^#(step-)?/, "");
    var el = id && D.getElementById(MOVED[id] || id);
    var panel = el && el.closest("dialog.dv-panel");
    return panel ? { panel: panel, el: el } : null;
  }
  function wanted() {
    var list = H.state && H.state.dv, one = find(L.hash);
    if (list) return list.map(function (id) { return D.getElementById(id); }).filter(Boolean);
    return one ? [one.panel] : [];
  }
  // A screen reader skips text outside an open dialog, so "Copied" goes along with the top panel.
  function moveLive() { if (live) (up[up.length - 1] || D.body).appendChild(live); }
  // A panel with data-parts shows one section at a time: the one that holds el, else the learner's own week, else the first.
  function showPart(panel, el) {
    if (!panel.hasAttribute("data-parts")) return;
    var parts = all("section", panel), week = String(window.FDE_WORK && window.FDE_WORK.week);
    var part = parts.filter(function (s) { return s.contains(el); })[0] || parts.filter(function (s) { return s.getAttribute("data-week") === week; })[0] || parts[0];
    parts.forEach(function (s) { s.hidden = s !== part; });
    all("nav a", panel).forEach(function (a) {
      if (a.getAttribute("href") === "#" + part.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  }
  function reveal(to) {
    if (!to) return;
    showPart(to.panel, to.el);
    if (to.el === to.panel) return;
    to.el.setAttribute("tabindex", "-1");
    to.el.scrollIntoView({ block: "start" });
    to.el.focus({ preventScroll: true });
  }
  function goBackTo(panel) {
    var from = openers[panel.id] || all('a[href="#' + panel.id + '"]').filter(function (a) { return !a.closest("dialog"); })[0];
    if (from) from.focus();
  }
  function sync() {
    var want = wanted(), to = find(L.hash), opened = false;
    up.slice().reverse().forEach(function (panel) {
      if (want.indexOf(panel) >= 0) return;
      up.splice(up.indexOf(panel), 1);
      panel.close();
      goBackTo(panel);
    });
    want.forEach(function (panel) {
      if (up.indexOf(panel) >= 0) return;
      showPart(panel, to && to.el);
      panel.classList.toggle("is-still", !moving);
      panel.showModal();
      panel.scrollTop = 0;
      panel.querySelector(".bf-x").focus();   // left alone, Chrome puts the focus ring round the whole panel
      up.push(panel);
      opened = true;
    });
    moveLive();
    if (opened) reveal(to);
    else if (to) showPart(to.panel, to.el);
  }

  D.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var href = a.getAttribute("href"), to = find(href);
    if (!to) return;
    e.preventDefault();
    if (up.indexOf(to.panel) >= 0) { H.replaceState(H.state, "", href); reveal(to); return; }
    openers[to.panel.id] = a;
    moving = e.detail > 0;   // a press moves the panel in; the keyboard, Back and a reload show it at once
    H.pushState({ dv: up.concat(to.panel).map(function (p) { return p.id; }) }, "", href);
    sync();
    moving = false;
  });
  // Chrome closes every panel a reload put back with one Escape, so Escape closes the top one here. With another dialog
  // open, such as search, the browser closes that one instead.
  D.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || !up.length || D.querySelector("dialog[open]:not(.dv-panel)")) return;
    e.preventDefault();
    up[up.length - 1].close();
  });
  all("dialog.dv-panel").forEach(function (panel) {
    panel.querySelector(".bf-x").addEventListener("click", function () { panel.close(); });
    // sync() takes a panel out of `up` before it closes it, so only a person's close goes past the first line.
    panel.addEventListener("close", function () {
      if (up.indexOf(panel) < 0) return;
      up.splice(up.indexOf(panel), 1);
      moveLive();
      goBackTo(panel);
      if (H.state && H.state.dv) H.back();
      else H.replaceState(null, "", L.pathname + (L.search || ""));
    });
  });
  window.addEventListener("popstate", sync);
  window.addEventListener("hashchange", sync);
  D.addEventListener("fde-work-known", function () {
    var to = find(L.hash);
    if (to) showPart(to.panel, to.el);
  });
  if (live && window.MutationObserver) {
    var fade = 0;
    new MutationObserver(function () {
      clearTimeout(fade);
      if (live.textContent) fade = setTimeout(function () { live.textContent = ""; }, 4000);
    }).observe(live, { childList: true });
  }

  var body = D.getElementById("calc-rows"), guess = D.getElementById("calc-new");
  var big = D.getElementById("calc-big"), why = D.getElementById("calc-why"), note = D.getElementById("calc-note");
  var clear = D.getElementById("calc-clear"), mark = D.getElementById("calc-eg");
  var COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  var SHARE = [[1 / 4, "a quarter of"], [1 / 3, "a third of"], [1 / 2, "half of"], [2 / 3, "two thirds of"], [3 / 4, "three quarters of"], [1, "all of"], [2, "twice"]];
  var HOW = "Type days as a number, like 3 or 2.5. It can go up to 9999, with two decimals at most.";

  var count = function (n) { return COUNT[n] || String(n); };
  var tidy = function (n) { return Number(n.toFixed(2)); };
  var same = function (a, b) { return Math.abs(a - b) < 1e-9; };
  function days(n) { return n === 0.5 ? "half a day" : tidy(n) + (tidy(n) === 1 ? " day" : " days"); }
  function share(r) {
    var known = SHARE.filter(function (s) { return same(s[0], r); })[0], pct = Math.round(r * 100), times = Number(r.toFixed(1));
    return (known ? known[1]
      : r < 0.01 ? "less than 1% of"
      : pct < 100 ? (same(pct, r * 100) ? "" : "about ") + pct + "% of"
      : r < 1 ? "almost all of"
      : times === 1 ? "a little over"
      : (same(times, r) ? "" : "about ") + times + " times");
  }
  // "" is nothing typed; NaN is something that isn't a number of days.
  function read(box) {
    var text = String(box.value).trim();
    if (!text) return "";
    var m = /^(\d{1,4}(?:[.,]\d{1,2})?|[.,]\d{1,2})\s*(?:d|days?)?$/i.exec(text);
    return m ? Number(m[1].replace(",", ".")) : NaN;
  }
  function wrong(box, bad) { if (bad) box.setAttribute("aria-invalid", "true"); else box.removeAttribute("aria-invalid"); return bad; }

  // The likely number is Claude's guess times what your tickets took over what it guessed for them. The promise uses
  // the ticket that ran worst instead, and always rounds up, so it is never under the likely number.
  function work(rows, g) {
    var took = 0, said = 0, worst = rows[0];
    rows.forEach(function (r) { took += r.took; said += r.said; if (r.took * worst.said > worst.took * r.said) worst = r; });
    var likely = g * took / said, bad = g * worst.took / worst.said;
    var unit = likely < 3 ? 0.5 : 1;
    return { took: took, said: said, worst: worst.took / worst.said, average: took / said,
      likely: Math.max(unit, Math.round(likely / unit) * unit), promise: Math.max(unit, Math.ceil(bad / unit - 1e-9) * unit) };
  }

  // A row is the learner's own once both its numbers have been typed over.
  function example(tr) { return !!tr.querySelector(".dv-n[data-example]"); }
  function halfTyped(tr) { return example(tr) && all(".dv-n[data-example]", tr).length < 2; }

  function answer() {
    var rows = [], skipped = "";
    all("tr", body).forEach(function (tr, i) {
      var said = tr.querySelector('[data-c="g"]'), took = tr.querySelector('[data-c="k"]'), name = tr.querySelector('[data-c="t"]');
      var a = read(said), b = read(took), badA = wrong(said, a !== a), badB = wrong(took, b !== b);
      if (a === "" && b === "" && !String(name.value).trim()) return;
      if (a > 0 && b > 0) { rows.push({ said: a, took: b, example: example(tr), half: halfTyped(tr) }); return; }
      skipped = skipped || " Row " + (i + 1) + " isn't counted. " +
        (badA || badB ? HOW : a === 0 || b === 0 ? "Zero days can't be compared, so use 0.5 for half a day." : "It needs Claude's guess and what it took.");
    });
    var g = read(guess);
    wrong(guess, g !== g);
    if (g !== g || g === 0) return [g === 0 ? "A guess of 0 days leaves nothing to plan." : "That guess can't be used.", HOW + skipped.replace(" " + HOW, "")];
    if (!rows.length) return ["Add a finished ticket first.", "The answer comes from your own record. Type what Claude guessed for a ticket and what it took." + skipped];
    if (g === "") return ["Type Claude's guess for the new work.", skipped];
    var r = work(rows, g), n = rows.length, examples = rows.filter(function (x) { return x.example; }).length;
    var who = count(n) + (n === 1 ? " ticket" : " tickets");
    var text = (!examples ? "Your " + who
      : examples < n ? "These " + who + ", " + count(examples) + " of them " + (examples === 1 ? "an example" : "examples") + ","
      : !rows.some(function (x) { return x.half; }) ? "The " + who.replace(" ", " example ")
      : n === 1 ? "This ticket, still an example," : "These " + who + ", all still examples,") +
      " took " + days(r.took) + " against a guess of " + tidy(r.said) + ". ";
    if (r.average > 1.005) text += "Claude guessed too low for " + (n === 1 ? "it" : "them") + (r.likely > g ? ", so the numbers go up. " : ". ");
    var tail = (examples < n && guess.hasAttribute("data-example") ? " The " + tidy(g) + " is still an example." : "") + skipped;
    if (n === 1) return ["Likely " + days(r.likely) + ".", text + "One ticket can't show you a bad case, so add another before you promise a date." + tail];
    if (same(r.worst, r.average)) return ["Likely " + days(r.likely) + ".", text + "Every one took " + share(r.worst) + " its guess, so they don't show a bad case yet. Name what could go wrong before you promise a date." + tail];
    text += "The one " + (r.worst > 1 ? "furthest over" : "closest to") + " its guess took " + share(r.worst) + (r.worst > 1 ? " its guess" : " it") +
      (r.promise > r.likely ? ", so " + (r.promise > 1 ? tidy(r.promise) : days(r.promise)) + " covers a bad one."
        : ". " + (r.likely < 3 ? "On a job this small that" : "That") + " rounds to the same " + days(r.promise) + ", so the promise has no extra room.");
    return ["Likely " + days(r.likely) + ". Promise " + (r.promise > 1 && r.likely > 1 ? tidy(r.promise) : days(r.promise)) + ".", text + tail];
  }
  function put(node, text) { if (node.textContent !== text) node.textContent = text; }
  function paint() {
    var out = answer(), rows = all("tr", body), left = rows.filter(example).length, half = rows.some(halfTyped), many = count(left);
    put(big, out[0]);
    put(why, out[1].trim());
    note.innerHTML = "<b></b> <span></span>";
    note.querySelector("b").textContent = !left ? "Your own tickets." : left === rows.length ? "These " + many + (half ? " are still examples." : " are examples.")
      : many.charAt(0).toUpperCase() + many.slice(1) + (left === 1 ? " row is still an example." : " rows are still examples.");
    note.querySelector("span").textContent = (!left ? "" : half ? "A row is yours once you change both its numbers. " : "Type over them with your own. ") + "Count the days from start to merged, waiting included.";
    mark.hidden = !guess.hasAttribute("data-example");
    clear.hidden = !left && mark.hidden;
  }

  // Plain rows to begin with: one button turns them into fields, and only then can anything be typed.
  function edit() {
    var calc = D.getElementById("calc");
    if (calc.hasAttribute("data-edit")) return;
    calc.setAttribute("data-edit", "");
    all("input", calc).forEach(function (box) { box.removeAttribute("readonly"); box.removeAttribute("tabindex"); });
    paint();
  }
  if (body) {
    all("input", D.getElementById("calc")).forEach(function (box) { box.setAttribute("tabindex", "-1"); });
    D.getElementById("calc-edit").addEventListener("click", function () {
      edit();
      body.querySelector("input").focus();
    });
    D.getElementById("calc").addEventListener("input", function (e) {
      var tr = e.target.closest("tr");
      e.target.removeAttribute("data-example");
      if (tr && !example(tr)) all("input", tr).forEach(function (box) { box.removeAttribute("data-example"); });
      paint();
    });
    var empty = function (box) { box.removeAttribute("data-example"); box.value = ""; };
    D.getElementById("calc-add").addEventListener("click", function () {
      edit();
      var rows = all("tr", body), tr = D.createElement("tr");
      tr.innerHTML = rows[0].innerHTML;
      all("input", tr).forEach(function (box) {
        empty(box);
        box.removeAttribute("readonly");
        box.removeAttribute("tabindex");
        box.removeAttribute("value");
        box.removeAttribute("aria-invalid");
        box.setAttribute("aria-label", box.getAttribute("aria-label").replace(/\d+$/, String(rows.length + 1)));
      });
      body.appendChild(tr);
      paint();
      tr.querySelector("input").focus();
    });
    clear.addEventListener("click", function () {
      edit();
      var gone = all("[data-example]", D.getElementById("calc"));
      gone.forEach(empty);
      paint();
      gone[0].focus();
    });
    paint();
  }
  sync();
})();
