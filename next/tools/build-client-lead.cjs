#!/usr/bin/env node
/* build-client-lead.cjs: writes the Requirements view of next/client-lead.html as static HTML, one article per week,
   in the markup of the locked direction D mockup (site-redesign/d/client.html, lines 72-500).
   Reads window.CLIENT (next/client-delivery-data.js, the full client text) and window.CLIENT_LEAD
   (next/client-lead-data.js, the mockup's short labels, one-line asks, checklist splits and file labels), checks
   that every line of the second is still in the first, and replaces what sits between the two build markers.
   Run: node next/tools/build-client-lead.cjs          (writes)
        node next/tools/build-client-lead.cjs --check  (exits 1 if the page is out of date; the tests run this) */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const NEXT = path.join(__dirname, "..");
const PAGE = path.join(NEXT, "client-lead.html");
const START = "<!-- build-client-lead:req -->";
const END = "<!-- /build-client-lead:req -->";

function load(file) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(NEXT, file), "utf8"), sandbox, { filename: file });
  return sandbox.window;
}

/* text from window.CLIENT may hold <code>…</code> and nothing else: escape the rest, keep that one tag */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
function curly(s) { return String(s).replace(/(\w)'(\w)/g, "$1’$2"); }
function rich(s) { return esc(curly(s)).replace(/&lt;(\/?)code&gt;/g, "<$1code>"); }
function plain(s) { return curly(String(s).replace(/<\/?code>/g, "")).replace(/\s+/g, " ").trim(); }
function low(s) { return s.charAt(0).toLowerCase() + s.slice(1); }

const ICO = {
  deliver: '<path d="M8 5.5h8.5M8 10h8.5M8 14.5h8.5" /><path d="M3.5 5.5l1 1 2-2M3.5 10l1 1 2-2M3.5 14.5l1 1 2-2" />',
  said: '<path d="M5 8.5h3v3.5H4.5V9.5C4.5 7 6 5.5 8 5.5M12 8.5h3v3.5h-3.5V9.5c0-2.5 1.5-4 3.5-4" />',
  must: '<circle cx="10" cy="10" r="6.5" /><path d="M7 10.2l2 2 4-4.2" />',
  watch: '<path d="M3.5 13.5a6.5 6.5 0 0 1 13 0" /><path d="M10 13.5l3-4" />',
  dig: '<path d="M5 4.5h10v8H10l-3.5 3v-3H5z" /><path d="M8.5 7.5a1.5 1.5 0 1 1 2 1.4c-.4.2-.5.5-.5.9M10 11.2v.1" />',
  arts: '<path d="M3.5 6.5L10 3.5l6.5 3v7L10 16.5l-6.5-3z" /><path d="M3.5 6.5L10 9.5l6.5-3M10 9.5v7" />',
  doc: '<path d="M6 3h6l3 3v11H6z" /><path d="M12 3v3h3M8.5 10h4M8.5 13h4" />',
  log: '<path d="M4 15.5h12M6 12.5V9M9.5 12.5V5M13 12.5V8" />',
  table: '<rect x="3.5" y="4.5" width="13" height="11" rx="1.5" /><path d="M3.5 8.5h13M8.5 8.5v7" />',
  ticket: '<path d="M3.5 6.5h13v2a1.5 1.5 0 0 0 0 3v2h-13v-2a1.5 1.5 0 0 0 0-3z" /><path d="M8 6.5v7" />',
  code: '<path d="M7.5 6L3.5 10l4 4M12.5 6l4 4-4 4" />'
};
function ico(k) { return '<svg class="cl-ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false">' + ICO[k] + "</svg>"; }

/* Week 1's "Get started" block (Charles, Dec 7: learners could not find the repository link or the steps to start and
   submit). The repository, forking it into the fde-program organization, linking the fork, and the week's rhythm with
   what to submit by when. Week 1 is light: tickets to the lead by email by Tuesday, the lead gives a first pass. */
function getStarted(repo, name) {
  if (!/^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+$/.test(repo)) return "";
  const short = name.split("/").pop();
  const a = [];
  a.push('  <section class="cl-blk cl-start" aria-labelledby="cl-start-h">');
  a.push('    <h4 id="cl-start-h">' + ico("code") + "Get started</h4>");
  a.push('    <p class="cl-sub">Do these once, before Tuesday.</p>');
  a.push('    <ol class="cl-steps">');
  a.push('      <li><b>Fork the starter repository.</b> Open <a href="' + esc(repo) + '" target="_blank" rel="noopener">' + esc(name) + "</a> and press <b>Fork</b>. Choose <b>fde-program</b> as the owner and put your initials in front of the name, for example <code>AB-" + esc(short) + "</code>.</li>");
  a.push('      <li><b>Run it and add branch rules.</b> Clone your fork and follow its README to run it locally. Then add the <code>dev</code> branch and the branch rules from <a href="w01d1.html#start">Week 1 Day 1’s launch sequence</a>.</li>');
  a.push("      <li><b>Link your fork.</b> Open your avatar menu, choose <b>Your fork</b>, and paste your fork’s link.</li>");
  a.push("    </ol>");
  a.push('    <h4 class="cl-h-quiet">What to submit, and when</h4>');
  a.push('    <ul class="cl-when">');
  a.push("      <li><b>Tuesday:</b> email your user stories and tickets to your client lead from the Workspace tab. Your lead gives them a first pass.</li>");
  a.push("      <li><b>Wednesday and Thursday:</b> build on a branch in your fork.</li>");
  a.push("      <li><b>Friday by noon:</b> open a pull request into your fork’s <code>main</code> with everything under Deliver by Friday noon. Codex reviews it then. Week 1 Day 5 shows how.</li>");
  a.push("      <li><b>Friday by about 2 PM:</b> push your fixes for what Codex found.</li>");
  a.push("      <li><b>Monday at 10:30 AM:</b> demo that pull request to your client.</li>");
  a.push("    </ul>");
  a.push("  </section>");
  return a.join("\n");
}

function build() {
  const C = load("client-delivery-data.js").CLIENT;
  const L = load("client-lead-data.js").CLIENT_LEAD;
  if (!C || !L) throw new Error("client-delivery-data.js or client-lead-data.js did not load");
  const problems = [];
  function mustHold(where, text, part) {
    const norm = (x) => plain(x).replace(/[‘’]/g, "'").toLowerCase();
    if (norm(text).indexOf(norm(part)) < 0) problems.push(where + ": “" + part + "” is no longer in client-delivery-data.js");
  }
  const out = [];
  Object.keys(L.weeks).map(Number).sort((a, b) => a - b).forEach((w) => {
    const x = L.weeks[w], p = L.projects[x.e], cp = C[p.client], cw = cp && cp.weeks[w];
    if (!cw) { problems.push("Week " + w + ": no window.CLIENT." + p.client + ".weeks[" + w + "]"); return; }
    mustHold("Week " + w + " askLine", cw.ask, x.askLine);
    x.deliverParts.concat(x.deliverHead ? [x.deliverHead] : [], x.deliverNote ? [x.deliverNote] : []).forEach((d) => mustHold("Week " + w + " deliverable", cw.deliverable, d));
    if (x.files.length !== cw.handover.length) problems.push("Week " + w + ": " + x.files.length + " file labels for " + cw.handover.length + " handover items");
    x.files.forEach((f, i) => mustHold("Week " + w + " file " + (i + 1), cw.handover[i] || "", f.name));
    const id = "cl-w" + w, starter = /<code>([^<]+)<\/code>/.exec(cp.starter);
    const a = [];
    a.push('<article class="cl-week" id="' + id + '" data-week="' + w + '" data-project="' + x.e + '" aria-labelledby="' + id + '-h">');
    a.push('  <header class="cl-hero">');
    a.push('    <p class="cl-kicker"><span>' + esc(p.label) + "</span><span>" + esc(p.team) + "</span><span>Curriculum: " + esc(cw.title) + "</span></p>");
    a.push('    <h3 id="' + id + '-h"><span class="vh">Week ' + w + ": </span>" + esc(x.askLine) + "</h3>");
    a.push('    <details class="cl-fullask"><summary>The full ask, from the ' + esc(low(p.sponsor)) + "</summary><blockquote><p>" + rich(cw.ask) + "</p></blockquote></details>");
    a.push('    <ol class="cl-time" aria-label="This week’s rhythm">');
    // The week's rhythm (Charles, Dec 7): Monday plan and break the ask down, tickets by email by Tuesday
    // (Week 1 to the lead; stakeholders from Week 2), Wednesday and Thursday build, Friday the PR to main
    // (due at noon, Codex fixes by about 2 PM, demo Monday at 10:30 AM: Charles, Dec 10).
    a.push('      <li data-step="ask"><span class="cl-time-d" data-date="ask">Monday</span><b>The ask arrives: plan and break it down</b></li>');
    a.push('      <li data-step="check"><span class="cl-time-d" data-date="check">Tuesday</span><b>' + (w === 1 ? "Tickets to your lead by email" : "Tickets to your stakeholders by email") + "</b></li>");
    a.push('      <li data-step="due"><span class="cl-time-d" data-date="due">Friday</span><b>Delivery: PR to your fork’s main</b></li>');
    a.push("    </ol>");
    a.push("  </header>");
    if (w === 1 && cp.repo) a.push(getStarted(cp.repo, starter ? starter[1] : ""));
    a.push('  <div class="cl-wait-slot" data-wait="' + w + '"></div>');
    a.push('  <div class="cl-cols">');
    a.push('    <section class="cl-blk" aria-labelledby="' + id + '-del">');
    a.push('      <h4 id="' + id + '-del">' + ico("deliver") + "Deliver by Friday noon</h4>");
    if (x.deliverHead) a.push('      <p class="cl-sub">' + esc(x.deliverHead) + "</p>");
    a.push('      <ul class="cl-check" data-check="' + w + '">' + x.deliverParts.map((d, i) => '<li data-i="' + i + '"><span class="cl-check-t">' + esc(d) + "</span></li>").join("") + "</ul>");
    if (x.deliverNote) a.push('      <p class="cl-sub">' + esc(x.deliverNote) + "</p>");
    a.push('      <h4 class="cl-h-quiet">' + ico("said") + "What they told you</h4>");
    a.push('      <ul class="cl-said">' + cw.stated.map((s) => "<li>" + rich(s) + "</li>").join("") + "</ul>");
    a.push("    </section>");
    a.push('    <section class="cl-blk" aria-labelledby="' + id + '-stip">');
    a.push('      <h4 id="' + id + '-stip">' + ico("must") + "Stipulations</h4>");
    a.push('      <ul class="cl-rules" data-rules="' + w + '">');
    a.push('        <li data-k="must">' + ico("must") + "<span><b>Must</b> Work in your fork of the public starter repository <code>" + esc(starter ? starter[1] : "") + "</code>.</span></li>");
    if (cw.tickets) a.push('        <li data-k="must">' + ico("must") + "<span><b>Tickets</b> " + rich(cw.tickets) + "</span></li>");
    if (cw.quota) a.push('        <li data-k="watch">' + ico("watch") + "<span><b>Watch</b> " + rich(cw.quota) + "</span></li>");
    a.push("      </ul>");
    a.push("    </section>");
    a.push('    <section class="cl-blk" aria-labelledby="' + id + '-dig">');
    a.push('      <h4 id="' + id + '-dig">' + ico("dig") + "Questions to dig into</h4>");
    a.push('      <p class="cl-sub cl-js-only">Tap one to drop it into the chat.</p>');
    a.push('      <ol class="cl-dig">' + cw.dig.map((q) => '<li><button type="button" class="cl-digq" data-dig="' + w + '">' + rich(q) + "</button></li>").join("") + "</ol>");
    a.push("    </section>");
    a.push("  </div>");
    a.push('  <section class="cl-blk cl-arts" aria-labelledby="' + id + '-art">');
    a.push('    <h4 id="' + id + '-art">' + ico("arts") + 'What they handed over <span class="num cl-count">' + cw.handover.length + "</span></h4>");
    a.push('    <ul class="cl-files">' + x.files.map((f, i) => '<li><details class="cl-file" data-kind="' + f.kind + '"><summary>' + ico(ICO[f.kind] ? f.kind : "doc") +
      '<span class="cl-file-t"><b>' + esc(f.name) + "</b><span>" + esc(f.sub) + "</span></span></summary><p>" + rich(cw.handover[i]) + "</p></details></li>").join("") + "</ul>");
    a.push("  </section>");
    a.push("</article>");
    out.push(a.join("\n"));
  });
  if (problems.length) throw new Error("client-lead-data.js has drifted from client-delivery-data.js:\n  " + problems.join("\n  "));
  return out.join("\n");
}

function main() {
  const html = fs.readFileSync(PAGE, "utf8");
  const s = html.indexOf(START), e = html.indexOf(END);
  if (s < 0 || e < s) throw new Error("client-lead.html is missing the build markers");
  const next = html.slice(0, s + START.length) + "\n" + build() + "\n" + html.slice(e);
  if (process.argv.includes("--check")) {
    if (next !== html) { console.error("next/client-lead.html is out of date: run node next/tools/build-client-lead.cjs"); process.exit(1); }
    console.log("client-lead.html requirements are up to date");
    return;
  }
  fs.writeFileSync(PAGE, next);
  console.log("wrote the requirements for " + Object.keys(load("client-lead-data.js").CLIENT_LEAD.weeks).length + " weeks into next/client-lead.html");
}

if (require.main === module) {
  try { main(); } catch (err) { console.error(err.message); process.exit(1); }
}
module.exports = { build };
