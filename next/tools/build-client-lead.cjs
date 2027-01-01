#!/usr/bin/env node
/* build-client-lead.cjs: writes the Requirements view of next/client-lead.html as static HTML, one article per week.
   Reads window.CLIENT (next/client-delivery-data.js, the full client text) and window.CLIENT_LEAD
   (next/client-lead-data.js, the short labels, one-line asks, checklist splits and file labels), checks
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
/* The whole ask, with its question as a paragraph of its own in bold. */
function askHTML(ask, line) {
  const all = curly(ask), q = curly(line), i = all.indexOf(q);
  if (i < 0) throw new Error("the ask no longer holds its question word for word: " + line);
  return [all.slice(0, i), q, all.slice(i + q.length)].map((s) => s.trim()).map((s, k) => (s ? "<p>" + (k === 1 ? "<strong>" + rich(s) + "</strong>" : rich(s)) + "</p>" : "")).filter(Boolean).join(" ");
}
function plain(s) { return curly(String(s).replace(/<\/?code>/g, "")).replace(/\s+/g, " ").trim(); }
function low(s) { return s.charAt(0).toLowerCase() + s.slice(1); }

const ICO = {
  deliver: '<path d="M8 5.5h8.5M8 10h8.5M8 14.5h8.5" /><path d="M3.5 5.5l1 1 2-2M3.5 10l1 1 2-2M3.5 14.5l1 1 2-2" />',
  shut: '<path d="M5 5l10 10M15 5L5 15" />',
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

/* client-lead.js fills in the cohort's own days; without it each row keeps its usual weekday. */
function datesList(w) {
  const rows = [
    ["ask", "Monday", "Read the ask"],
    ["check", "Tuesday", "Email your tickets"],
    w === 1 && ["build", "Wednesday and Thursday", "Build on a branch"],
    ["due", "Friday, noon", "Open your pull request into <code>main</code>"],
    w === 1 && ["fix", "Friday, about 2 PM", "Push fixes for what Codex found"],
    w === 1 && ["demo", "Monday, 10:30 AM", "Demo it to your client"],
  ].filter(Boolean);
  return '<ol class="cl-dates">' + rows.map(([k, day, what, more]) =>
    '<li data-step="' + k + '"><span class="cl-dates-d num">' + day + "</span><span><b>" + what + "</b>" + (more ? "<span>" + more + "</span>" : "") + "</span></li>").join("") + "</ol>";
}

/* Day 1's launch sequence is the home of the branch rules, so the setup step takes its sentences from the lesson page. */
function branchRules(problems) {
  const day1 = fs.readFileSync(path.join(NEXT, "w01d1.html"), "utf8");
  const m = /<p><strong>Set up your fork\.<\/strong> ([^<]+)<\/p>\s*<ol>([\s\S]*?)<\/ol>/.exec(day1);
  const steps = m ? [...m[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => curly(x[1])) : [];
  if (steps.length !== 4) problems.push("Week 1 Day 1: expected 4 branch rules under “Set up your fork.”, found " + steps.length);
  return { lead: m ? curly(m[1]) : "", steps };
}

/* Written to read top to bottom without the script; client-lead.js shows them one at a time. */
function setup(repo, name, problems) {
  if (!/^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+$/.test(repo)) { problems.push("Week 1: no starter repository address"); return ""; }
  const mine = "AB-" + name.split("/").pop(), rules = branchRules(problems), [branch, protect, turnOn, dev] = rules.steps;
  const said = (k, label, solid) => '<p class="cs-acts"><button type="button" class="btn ' + (solid ? "btn-primary" : "btn-quiet") + '" data-said="' + k + '">' + label + "</button></p>";
  const step = (k, title, body) => '      <section class="cs-step" data-setup-step="' + k + '" aria-labelledby="cs-' + k + '-h">\n        <h4 id="cs-' + k + '-h" tabindex="-1">' + title + "</h4>\n        " + body.join("\n        ") + "\n      </section>";
  const box = (x, words) => '<rect x="' + x + '" y="1" width="140" height="46" rx="8" /><text x="' + (x + 70) + '" y="29">' + words + "</text>";
  const arrow = (x) => '<path d="M' + x + " 24h80m-12-7l12 7-12 7" + '" />';
  return [
    '  <details class="cl-setup" id="cl-setup" data-starter="' + esc(name.split("/").pop()) + '">',
    "    <summary>" + ico("code") + "How to set up your fork</summary>",
    '    <header class="cs-head">',
    '      <h3 id="cs-h" tabindex="-1">Week 1’s requirements open once your fork is linked</h3>',
    '      <p>Four steps, once, before <span data-cs-day>Tuesday</span>. You can read the client’s messages in Workspace meanwhile.</p>',
    "    </header>",
    '    <ol class="cs-nav" aria-label="Setup steps"></ol>',
    '    <div class="cs-steps">',
    step("fork", "Fork the starter repository", [
      "<p>Open the starter repository on GitHub and press <b>Fork</b>.</p>",
      '<dl class="cs-dl"><div><dt>Owner</dt><dd><code>fde-program</code></dd></div><div><dt>Name</dt><dd><code>' + esc(mine) + "</code><span>Swap AB for your own initials.</span></dd></div></dl>",
      '<p><a class="btn btn-primary" href="' + esc(repo) + '" target="_blank" rel="noopener">Open the starter repository<svg class="cl-ico" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M11 4h5v5M16 4l-7 7M8 5H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3" /></svg><span class="vh"> (opens in a new tab)</span></a></p>',
      said("fork", "I made my fork")
    ]),
    step("run", "Run it on your laptop", [
      "<p>Clone your fork, then follow its README to run it locally.</p>",
      '<pre class="cs-code cl-js-only"><code data-clone="' + esc(mine) + '"></code></pre>',
      '<p class="cl-sub">Use your own fork’s name. You add the branch rules next.</p>',
      said("run", "It runs", true)
    ]),
    step("rules", "Set the branch rules", [
      "<p>" + rules.lead + "</p>",
      '<svg class="cs-flow" viewBox="0 0 600 48" role="img" aria-label="Your work goes from your branch into dev, then from dev into main.">' + box(1, "Your branch") + arrow(145) + box(230, "dev") + arrow(374) + box(459, "main") + "</svg>",
      '<ol class="cs-rules">',
      "  <li><b>Make a <code>dev</code> branch.</b> " + branch + "</li>",
      "  <li><b>Protect <code>main</code>.</b> " + protect + '<span class="cs-on">' + turnOn + "</span></li>",
      "  <li><b>Protect <code>dev</code>.</b> " + dev + "</li>",
      "</ol>",
      said("rules", "Rules are on", true)
    ]),
    step("link", "Link your fork", [
      '<p class="cs-link-words">Open your avatar menu, choose <b>Your fork</b>, and paste your fork’s link.</p>',
      '<div class="cs-link"><p>Paste your fork’s link. This opens the week’s requirements.</p></div>'
    ]),
    "    </div>",
    '    <p class="cs-out"><span>Linking won’t work? Ask your trainer.</span><button type="button" class="btn btn-quiet" data-read-anyway>Read the requirements anyway</button></p>',
    "  </details>"
  ].join("\n");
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
    a.push('    <h3 id="' + id + '-h"><span class="vh">Week ' + w + ": </span>The full ask, from the " + esc(low(p.sponsor)) + "</h3>");
    a.push('    <blockquote class="cl-ask">' + askHTML(cw.ask, x.askLine) + "</blockquote>");
    a.push("  </header>");
    a.push('  <div class="cl-brief">');
    a.push('  <div class="cl-cols">');
    a.push('    <section class="cl-blk" aria-labelledby="' + id + '-del">');
    a.push('      <h4 id="' + id + '-del">' + ico("deliver") + "Deliver by Friday noon</h4>");
    if (x.deliverHead) a.push('      <p class="cl-sub">' + esc(x.deliverHead) + "</p>");
    a.push('      <ul class="cl-check" data-check="' + w + '">' + x.deliverParts.map((d, i) => '<li data-i="' + i + '"><span class="cl-check-t">' + esc(d) + "</span></li>").join("") + "</ul>");
    if (x.deliverNote) a.push('      <p class="cl-sub">' + esc(x.deliverNote) + "</p>");
    a.push('      <button type="button" class="linkish cl-told-b" popovertarget="' + id + '-told">What they told you<span>, ' + cw.stated.length + " points</span></button>");
    a.push('      <div class="cl-told" id="' + id + '-told" popover="manual" role="dialog" aria-labelledby="' + id + '-told-h"><header><div><h4 id="' + id + '-told-h" tabindex="-1" autofocus>What they told you</h4><p class="cl-sub">Week ' + w + ", " + cw.stated.length + ' points</p></div><button type="button" class="icon-btn" popovertarget="' + id + '-told" popovertargetaction="hide" aria-label="Close">' + ico("shut") + "</button></header>");
    a.push('      <ul class="cl-said">' + cw.stated.map((s) => "<li>" + rich(s) + "</li>").join("") + "</ul></div>");
    a.push("    </section>");
    a.push('    <section class="cl-blk cl-datebox" aria-labelledby="' + id + '-dates">');
    a.push('      <h4 id="' + id + '-dates">Dates</h4>');
    a.push("      " + datesList(w));
    a.push('      <h4 id="' + id + '-stip">' + ico("must") + "Stipulations</h4>");
    a.push('      <ul class="cl-rules" data-rules="' + w + '">');
    a.push('        <li data-k="must">' + ico("must") + "<span><b>Must</b> Work in your fork of the public starter repository <code>" + esc(starter ? starter[1] : "") + "</code>.</span></li>");
    if (cw.tickets) a.push('        <li data-k="must">' + ico("must") + "<span><b>Tickets</b> " + rich(cw.tickets) + "</span></li>");
    if (cw.quota) a.push('        <li data-k="watch">' + ico("watch") + "<span><b>Watch</b> " + rich(cw.quota) + "</span></li>");
    a.push("      </ul>");
    a.push("    </section>");
    a.push('    <section class="cl-blk cl-digs" aria-labelledby="' + id + '-dig">');
    a.push('      <h4 id="' + id + '-dig">' + ico("dig") + "Questions to dig into</h4>");
    a.push('      <p class="cl-sub cl-js-only">Tap one to drop it into the chat.</p>');
    a.push('      <ol class="cl-dig">' + cw.dig.map((q) => '<li><button type="button" class="cl-digq" data-dig="' + w + '">' + rich(q) + "</button></li>").join("") + "</ol>");
    a.push("    </section>");
    a.push("  </div>");
    a.push('  <div class="cl-wait-slot" data-wait="' + w + '"></div>');
    a.push('  <section class="cl-blk cl-arts" aria-labelledby="' + id + '-art">');
    a.push('    <h4 id="' + id + '-art">' + ico("arts") + 'What they handed over <span class="num cl-count">' + cw.handover.length + "</span></h4>");
    a.push('    <ul class="cl-files">' + x.files.map((f, i) => '<li><details class="cl-file" data-kind="' + f.kind + '"><summary>' + ico(ICO[f.kind] ? f.kind : "doc") +
      '<span class="cl-file-t"><b>' + esc(f.name) + "</b><span>" + esc(f.sub) + "</span></span></summary><p>" + rich(cw.handover[i]) + "</p></details></li>").join("") + "</ul>");
    a.push("  </section>");
    a.push("  </div>");
    if (w === 1) a.push(setup(cp.repo || "", starter ? starter[1] : "", problems));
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
