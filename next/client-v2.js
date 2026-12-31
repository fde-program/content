/* client-v2.js: the client pages' words on model access, for a batch on version v2 of Week 1 (next/open-weeks.js).
   Cohort 2480 had no key on Day 1, then a Bedrock key from the trainer, and the client pages say so. A batch on v2 makes
   its own gateway key from Day 1. For that batch alone, this swaps the sentences below: in the week data
   (client-delivery-data.js), on the page, and on the system board (client-arch.js asks FDE_clientWords).
   Everyone else keeps every word. tests/next-client-v2.test.cjs fails if a sentence here is no longer on the pages. */
(function () {
  "use strict";
  var SWAPS = [
    ["Model access: Day 1 runs on your Claude Team seat and the local rules provider, with no model key. Tuesday to Friday your trainer hands you a short-lived Amazon Bedrock key. Keep it in an environment variable on your laptop, never",
      "Model access: from Day 1 your code reaches Claude through the FDE gateway, with one key that you make under Model key in your account menu. Keep it in your .env, never"],
    ["From Week 2 your code reaches Claude and Titan embeddings with one FDE gateway key, which you make under Model key in your account menu.",
      "The FDE gateway key you have used since Week 1 reaches Titan embeddings too. Make a new one under Model key in your account menu when it runs out."],
    ["Week 1: no key on Day 1, then a short-lived Amazon Bedrock key from the trainer Tuesday to Friday. From Week 2, one FDE gateway key that each learner makes under Model key. Either way it stays",
      "One FDE gateway key that each learner makes under Model key, from Week 1 on. It stays"],
    ["Model access: in Week 1, no key on Day 1, then a short-lived Amazon Bedrock key from the trainer Tuesday to Friday; from Week 2, one FDE gateway key from Model key, kept",
      "Model access: one FDE gateway key from Model key, kept"],
    ["Week 1 key, then gateway", "FDE gateway key"]
  ];
  /* What that batch is meant to find for itself: these questions and this note name the find, so its pages leave them out.
     Matched by their first words, for Weeks 1 and 2 only. The client answers the same questions when a learner asks. */
  var FINDS = ["Open JVM-CL-250902", "Open <code>JVM-CL-250902", "Records manager's note:", "The contractor's questions pass.", "Pick a claim and list every document on file"];
  function on() { return !!window.FDE_versionOf && window.FDE_versionOf(1) === "v2"; }
  function words(t) {
    if (typeof t !== "string" || !on()) return t;
    SWAPS.forEach(function (s) { t = t.split(s[0]).join(s[1]); });
    return t;
  }
  function isKept(t) { t = t.replace(/’/g, "'"); return !FINDS.some(function (f) { return t.indexOf(f) === 0; }); }
  /* The system board tells the same find: a walk-through of that claim, the note as a block, and what the snapshot shows. */
  function board(spec) {
    if (!on()) return spec;
    spec.scenarios = spec.scenarios.filter(function (s) { return s.id !== "gen1"; });
    spec.nodes = spec.nodes.filter(function (n) { return n.id !== "note"; });
    spec.edges = spec.edges.filter(function (e) { return e.from !== "note" && e.to !== "note"; });
    spec.nodes.forEach(function (n) {
      if (n.scenarios) n.scenarios = n.scenarios.filter(function (s) { return s !== "gen1"; });
      if (n.id === "coverage") n.does = "The coverage a claim was decided against.";
    });
    return spec;
  }
  window.FDE_clientWords = words;
  window.FDE_clientBoard = board;
  if (!on()) return;

  var weeks = (window.CLIENT && window.CLIENT.insurance && window.CLIENT.insurance.weeks) || {};
  [1, 2].forEach(function (w) {
    var wk = weeks[w];
    if (!wk) return;
    if (Array.isArray(wk.dig)) wk.dig = wk.dig.filter(isKept);
    if (Array.isArray(wk.handover)) wk.handover = wk.handover.filter(isKept).map(words);
    if (wk.quota) wk.quota = words(wk.quota);
  });
  // the page's own copy of those questions and notes, with the count beside "What they handed over"
  Array.prototype.forEach.call(document.querySelectorAll("#cl-w1 .cl-dig > li, #cl-w1 .cl-files > li, #cl-w2 .cl-dig > li, #cl-w2 .cl-files > li"), function (li) {
    var said = li.querySelector("p, .cl-digq") || li;
    if (isKept(said.textContent)) return;
    var part = li.closest(".cl-arts"), count = part && part.querySelector(".cl-count");
    li.remove();
    if (count) count.textContent = part.querySelectorAll(".cl-files > li").length;
  });
  // the page's own copy: whole text nodes, so no markup is touched
  var walk = document.createTreeWalker(document.body, 4), n;   // 4: text nodes
  while ((n = walk.nextNode())) { var t = words(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
})();
