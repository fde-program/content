/* change.js: three practice pieces on the lessons for a batch on version v2 (next/tools/build-v2.cjs loads it, no other page does).
   They sit on the shared demo shell (demos.css .demo, .demo-log, .demo-a) and are declared in the lesson markup:
     <div class="w3-change" data-spec></div>       "Change one thing": the same scripted run before and after one change to the code
     <div class="w3-ask" data-q data-a></div>      "Ask your client": a prompt, a place to draft a question, then examples to compare with
     <div class="ix-spot" ... data-hl></div>       demos.js draws it; this swaps in the build-time colored copy of its code
   The runs are written out by hand, so nothing here calls a model. A run is also sent to the day's visualizer (viz/w3/), which
   plays it on the map; a press on a row jumps the map to that row. Text and code are the lesson's own; code and trace text are
   shown as text. Without JavaScript the boxes stay empty and the reading around them still holds. */
(function () {
  "use strict";
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  // `code` in trace text becomes <code>, after escaping
  // trace and query text hold HTML entities such as &rsquo; from the lesson source: decode them, then escape
  var dec = function (s) { var t = document.createElement("textarea"); t.innerHTML = String(s); return t.value; };
  var tx = function (s) { return esc(dec(s)).replace(/`([^`]+)`/g, "<code>$1</code>"); };

  // v.lines is the build-time colored code (tools/color-code.mjs, one <span class="line"> per line); v.code is the plain fallback
  function codeHtml(v) {
    var hl = v.hl || [];
    var lines = v.lines || v.code.split("\n").map(function (l) { return '<span class="line">' + esc(l) + "</span>"; });
    return lines.map(function (l, i) { return hl.indexOf(i) >= 0 ? l.replace('<span class="line">', '<span class="line w3-hl">') : l; }).join("");
  }

  function change(el, n) {
    var s;
    try { s = JSON.parse(el.getAttribute("data-spec") || "{}"); } catch (e) { return; }
    var id = "w3-change-" + n;
    el.classList.add("demo");
    var pane = function (k) {
      var v = s[k];
      return '<div class="w3-pane" data-pane="' + k + '"' + (k === "b" ? " hidden" : "") + ">" +
        '<pre class="demo-snip w3-code" tabindex="0"><code>' + codeHtml(v) + "</code></pre>" +
        '<p class="w3-run-h">What happens</p>' +
        '<ol class="demo-log">' + v.trace.map(function (t, i) {
          return '<li data-ok="' + (t.ok === true ? "true" : t.ok === false ? "false" : "mid") + '"><button type="button" class="w3-row" data-i="' + i + '"><b>' + esc(t.k) + "</b> " + tx(t.t) + "</button></li>";
        }).join("") + "</ol></div>";
    };
    el.innerHTML =
      '<p class="demo-k">Change one thing <span>Scripted run: the model&rsquo;s choices are written out, no live model</span></p>' +
      '<p class="demo-q">' + s.title + "</p>" +
      (s.setup ? '<p class="w3-setup">' + s.setup + "</p>" : "") +
      '<p class="w3-query"><b>' + esc(s.who || "User") + " asks:</b> " + tx(s.query) + "</p>" +
      '<div class="w3-seg" role="group" aria-label="Which version of the code">' +
      '<button type="button" class="btn btn-outline" aria-pressed="true" data-show="a">' + esc(s.aLabel || "As written") + "</button>" +
      '<button type="button" class="btn btn-outline" aria-pressed="false" data-show="b" aria-controls="' + id + '">' + esc(s.bLabel || "With the change") + "</button></div>" +
      pane("a") + pane("b") +
      '<div class="demo-a" id="' + id + '" hidden>' + s.why + "</div>";
    var why = el.querySelector(".demo-a");
    el.querySelectorAll("[data-show]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var k = btn.getAttribute("data-show");
        el.querySelectorAll("[data-show]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
        el.querySelectorAll(".w3-pane").forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== k; });
        why.hidden = k !== "b";
        send(k, null);
      });
    });
    // the visualizer (viz/w3/w3-viz.js) plays the run on the map; a row click jumps the map to that row
    var label = function (k) { return k === "b" ? (s.bLabel || "With the change") : (s.aLabel || "As written"); };
    function send(k, i) { document.dispatchEvent(new CustomEvent("w3:trace", { detail: { el: el, key: k, label: label(k), trace: s[k].trace, at: i } })); }
    el.querySelectorAll(".w3-pane").forEach(function (p) {
      var k = p.getAttribute("data-pane");
      p.querySelectorAll(".w3-row").forEach(function (b) { b.addEventListener("click", function () { send(k, +b.getAttribute("data-i")); }); });
    });
    document.addEventListener("w3:tracestep", function (e) {
      if (e.detail.el !== el) return;
      el.querySelectorAll(".w3-pane").forEach(function (p) {
        var mine = p.getAttribute("data-pane") === e.detail.key;
        p.querySelectorAll("li").forEach(function (li, i) { li.toggleAttribute("data-now", mine && i === e.detail.i); });
      });
    });
  }

  function ask(el, n) {
    var id = "w3-ask-" + n;
    el.classList.add("demo");
    el.innerHTML =
      '<p class="demo-k">Ask your client <span>A minute or two, then compare</span></p>' +
      '<p class="demo-q">' + (el.getAttribute("data-q") || "") + "</p>" +
      '<label class="demo-lbl" for="' + id + '-in">Your question for your client lead</label>' +
      '<textarea class="field demo-field" id="' + id + '-in" rows="2" autocomplete="off"></textarea>' +
      '<button type="button" class="btn btn-outline" aria-expanded="false" aria-controls="' + id + '">See example questions</button>' +
      '<div class="demo-a" id="' + id + '" hidden>' + (el.getAttribute("data-a") || "") + "</div>";
    var btn = el.querySelector("button"), ans = el.querySelector(".demo-a");
    btn.addEventListener("click", function () {
      var open = ans.hidden;
      ans.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Hide the examples" : "See example questions";
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll(".w3-change"), change);
  Array.prototype.forEach.call(document.querySelectorAll(".w3-ask"), ask);
  // "Spot the problem" snippets (demos.js shows them as plain text): swap in the build-time colored copy
  Array.prototype.forEach.call(document.querySelectorAll(".ix-spot[data-hl]"), function (el) {
    var pre = el.querySelector(".demo-snip");
    if (!pre) return;
    pre.classList.add("w3-code");
    pre.setAttribute("tabindex", "0");
    pre.innerHTML = "<code>" + el.getAttribute("data-hl") + "</code>";
  });
})();
