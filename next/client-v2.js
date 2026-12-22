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
  function on() { return !!window.FDE_versionOf && window.FDE_versionOf(1) === "v2"; }
  function words(t) {
    if (typeof t !== "string" || !on()) return t;
    SWAPS.forEach(function (s) { t = t.split(s[0]).join(s[1]); });
    return t;
  }
  window.FDE_clientWords = words;
  if (!on()) return;

  var weeks = (window.CLIENT && window.CLIENT.insurance && window.CLIENT.insurance.weeks) || {};
  [1, 2].forEach(function (w) {
    var wk = weeks[w];
    if (!wk) return;
    if (Array.isArray(wk.handover)) wk.handover = wk.handover.map(words);
    if (wk.quota) wk.quota = words(wk.quota);
  });
  // the page's own copy: whole text nodes, so no markup is touched
  var walk = document.createTreeWalker(document.body, 4), n;   // 4: text nodes
  while ((n = walk.nextNode())) { var t = words(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
})();
