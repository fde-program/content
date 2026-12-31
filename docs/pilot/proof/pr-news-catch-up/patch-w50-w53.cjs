"use strict";
// Fills in the page-only short labels, and repairs two roads whose steps reopen a closed way.
// Facts (dates, labels, sources, summaries) are untouched.
const fs = require("fs");
const SHORT = {
  "2026-w53-dev-51|2027-09-22": "Opus 5.5 retires no earlier",
  "2026-w53-dev-51|2027-09-28": "Sonnet 5.5 retires no earlier",
  "2026-w53-dev-57|2026-12-31": "K2 models planned to retire",
  "2026-w53-compliance-51|2027-01-01": "First training-data summaries due",
  "2026-w53-compliance-51|2027-06-17": "AI content marking law takes effect",
  "2026-w52-dev-04|2027-01-05": "Paid plans move to /v1/messages/",
  "2026-w52-dev-05|2027-01-04": "Cloud drops DSA-only servers",
  "2026-w52-dev-05|2027-01-06": "No moving back before 2.1.353",
  "2026-w52-dev-05|2027-01-08": "Opus 4.1 ends on Bedrock, 3 regions",
  "2026-w52-compliance-01|2026-12-30": "Company responses to the motion due",
  "2026-w52-compliance-03|2027-01-01": "Colorado AI laws take effect",
  "2026-w52-compliance-03|2027-01-14": "Colorado's detailed rules start",
  "2026-w52-compliance-03|2027-04-14": "Colorado enforcement pause ends",
  "2026-w51-dev-51|2027-06-10": "AWS plans to drop the toolkit",
  "2026-w51-compliance-01|2027-02-08": "Comments on the draft due",
  "2026-w51-compliance-03|2027-01-03": "This Congress ends, bills lapse",
  "2026-w50-dev-02|2027-01-08": "Bedrock: Sonnet 4.5 price may rise",
  "2026-w50-dev-02|2027-04-08": "Bedrock: Sonnet 4.5 end of life",
  "2026-w50-compliance-01|2027-03-15": "Chrome drops P-256 CA keys",
  "2026-w50-compliance-01|2027-06-30": "The labs' own migration target",
  "2026-w50-compliance-02|2027-01-08": "Consultation closes, 22:00 CET",
  "2026-w50-compliance-51|2027-12-02": "Stand-alone high-risk duties apply",
  "2026-w50-compliance-51|2028-08-02": "High-risk duties in products apply",
};
// Once the old way shuts it stays shut, so every later step says so too.
const SHUT_FROM = { "2026-w53-compliance-51": 1, "2026-w50-dev-02": 0 };
// The road's words are too long to read at any size the picture allows; the still swap picture stays.
const STILL = ["2026-w50-dev-51", "2026-w50-compliance-01"];
// The page keeps its words plain, so the version is said in words instead of with a comparison sign.
const ACT = { "2026-w53-dev-53": "Upgrade FastMCP to 4.2.11 or later." };

const weeks = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
let shorts = 0, shuts = 0, stills = 0, unused = new Set(Object.keys(SHORT));
for (const w of weeks) for (const s of w.items) {
  for (const d of s.dates || []) {
    const key = s.id + "|" + d.date;
    if (!(key in SHORT)) continue;
    if (d.short) throw new Error(key + " already has a short label: " + d.short);
    if (d.short === undefined) { d.short = SHORT[key]; shorts++; unused.delete(key); }
  }
  if (s.id in SHUT_FROM) { s.lines.steps.forEach((st, i) => { if (i >= SHUT_FROM[s.id]) { st.shut = true; shuts++; } }); }
  if (STILL.includes(s.id)) { delete s.lines.road; delete s.lines.steps; stills++; }
  if (s.id in ACT) s.lines.act = ACT[s.id];
}
if (unused.size) throw new Error("short labels that matched no date: " + [...unused].join(", "));
fs.writeFileSync(process.argv[3], JSON.stringify(weeks, null, 1) + "\n");
console.log("short labels added:", shorts, "| steps marked shut:", shuts, "| roads dropped for a still picture:", stills);
