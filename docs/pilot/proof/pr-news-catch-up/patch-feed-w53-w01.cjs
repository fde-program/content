"use strict";
/* What the source check changed, story by story, before these went on the page.
   Every source url of all 19 candidates was opened. Facts nobody's source backs are taken out here, not
   softened: two stories go altogether, two lose the one claim that failed, two dates get a shorter label.

     node docs/pilot/proof/pr-news-catch-up/patch-feed-w53-w01.cjs <in.json> <out.json>

   The run and its reasons are in news-add-feed.json beside this file. */
const fs = require("fs");

// Left out whole: the claim that fails is the story's own point.
const DROP = {
  "2027-w01-dev-04": "Its headline says npm has no fixed version of @agent-infra/mcp-server-commands. Its own npm source now " +
    "serves 1.2.30, published after the feed read it, and no source says whether 1.2.30 fixes the host binding.",
  "2027-w01-compliance-01": "All three of its sources refuse an automated read (HTTP 403), so not one claim in it could be checked.",
};
// The one claim that failed, cut from an otherwise checked story.
const CUT_SUMMARY = {
  "2027-w01-dev-02": {
    sentence: " Critics call it spyware because users weren't told.",
    why: "No reachable source says this. The named researcher at The Next Web declines the word, and the only source that " +
      "might carry it, Axios, refuses an automated read.",
  },
};
const SET_ACT = {
  "2027-w01-compliance-02": {
    to: "Nothing to do now. This is a hearing, not a bill.",
    why: "The line told readers to follow state laws starting January 1. No source of this story mentions those laws, and " +
      "its own dates are January 3 and February 9. The replacement says only what the summary already says.",
  },
};
// A label the page's Coming up line can hold, saying which hearing and whose law.
const SET_SHORT = {
  "2027-w01-compliance-02|2027-02-09": "House hearing with the AI CEOs",
  "2027-w01-compliance-03|2027-01-01": "New York's RAISE Act takes effect",
};

const weeks = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const done = { dropped: [], cut: [], act: [], short: [] };
for (const w of weeks) {
  w.items = w.items.filter((s) => {
    if (!(s.id in DROP)) return true;
    done.dropped.push(s.id);
    return false;
  });
  for (const s of w.items) {
    const cut = CUT_SUMMARY[s.id];
    if (cut) {
      if (!s.summary.endsWith(cut.sentence)) throw new Error(s.id + " no longer ends with the sentence to cut");
      s.summary = s.summary.slice(0, -cut.sentence.length);
      done.cut.push(s.id);
    }
    if (s.id in SET_ACT) { s.lines.act = SET_ACT[s.id].to; done.act.push(s.id); }
    for (const d of s.dates) {
      const key = s.id + "|" + d.date;
      if (key in SET_SHORT) { d.short = SET_SHORT[key]; done.short.push(key); }
    }
  }
}
const missing = [...Object.keys(CUT_SUMMARY), ...Object.keys(SET_ACT)].filter((id) => !done.cut.concat(done.act).includes(id))
  .concat(Object.keys(DROP).filter((id) => !done.dropped.includes(id)))
  .concat(Object.keys(SET_SHORT).filter((k) => !done.short.includes(k)));
if (missing.length) throw new Error("nothing matched: " + missing.join(", "));
fs.writeFileSync(process.argv[3], JSON.stringify(weeks, null, 1) + "\n");
console.log("left out:", done.dropped.join(", "));
console.log("claim cut:", done.cut.join(", "), "| do-now line rewritten:", done.act.join(", "), "| short labels set:", done.short.length);
