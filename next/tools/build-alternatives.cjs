#!/usr/bin/env node
/* build-alternatives.cjs: writes the technologies, needs and weekly tasks of next/alternatives.html as static HTML,
   between the page's build markers. The facts live in docs/research/alternatives/ (alternatives.json, weeks.json);
   change them there, with a source and a date. The page reads the scores back from data-fit, so it has no copy of its own.
   Run: node next/tools/build-alternatives.cjs          (writes)
        node next/tools/build-alternatives.cjs --check  (exits 1 if the page is out of date; the tests run this) */
"use strict";
const fs = require("fs");
const path = require("path");

const PAGE = path.join(__dirname, "../alternatives.html");
const DATA = path.join(__dirname, "../../docs/research/alternatives");
const read = (file) => JSON.parse(fs.readFileSync(path.join(DATA, file), "utf8"));
const { slots, requirements } = read("alternatives.json");
const { how, weeks, deliverable } = read("weeks.json");

const curly = (s) => String(s).replace(/(\w)'/g, "$1’").replace(/(^|[\s(>])"/g, "$1“").replace(/"/g, "”");
const esc = (s) => curly(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Weekly text may hold these three tags and nothing else.
const rich = (s) => esc(s).replace(/&lt;(\/?(?:b|i|code))&gt;/g, "<$1>");
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const day = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
const readOn = (iso) => iso ? "Read " + day(iso) : "Date not recorded";
const out = (url, text) => '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(text) + "</a>";
const site = (url) => out(url, new URL(url).hostname.replace(/^www\./, ""));
// A line read on another day than its block is { text, url, read }, and shows its own link and date.
const lines = (list) => list.map((t) => "<p>" + (typeof t === "string" ? rich(t)
  : rich(t.text) + " " + site(t.url) + ' <span class="al-date">' + readOn(t.read) + "</span>") + "</p>").join("");
const blockDate = (iso, list) => '<p class="al-date">' + readOn(iso) + ". Not checked again since" + (list.every((t) => typeof t === "string") ? "" : ", unless a line says so") + ".</p>";

const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
const CLOUD = '<path d="M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 8.5a4.8 4.8 0 0 1-.5 9.5z"/>';
const TICK = '<path d="M5 12.5l4.5 4.5L19 7"/>';
const NEEDS = {
  own_account: ["Data stays in their account", '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'],
  aws_run: ["AWS runs it", CLOUD + '<path d="M12 10.5v4M10 12.5h4"/>'],
  gcp_run: ["Google Cloud runs it", CLOUD + '<path d="M9.5 13l2 2 3.5-4"/>'],
  no_servers: ["No servers to look after", '<rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/><path d="M8 7h.1M8 17h.1M3 21L21 3"/>'],
  open_licence: ["Open source only", '<path d="M9 8l-5 4 5 4M15 8l5 4-5 4"/>'],
  offline: ["Works offline", '<path d="M3 9a13 13 0 0 1 18 0M6.5 12.8a8 8 0 0 1 11 0M10 16.5a3 3 0 0 1 4 0M12 20h.1M4 3l16 18"/>'],
  can_switch: ["Free to switch later", '<path d="M4 8h14l-3-3M20 16H6l3 3"/>'],
};
const MARK = {
  2: ["ok", "Meets it", TICK], 1: ["part", "Partly", '<path d="M6 12h12"/>'],
  0: ["no", "Doesn't", '<path d="M7 7l10 10M17 7L7 17"/>'], "-": ["un", "Not checked yet", '<path d="M12 7v6M12 17v.1"/>'],
};
const score = (p, need) => (p.fit[need.id].score == null ? "-" : p.fit[need.id].score);

const home = {};
slots.forEach((s) => s.products.forEach((p) => { home[p.name] = "p-" + slug(p.name); }));

function letters(name) {
  const all = name.replace(/^(Apache|Arize) /, "").split(" "), caps = all[0].match(/[A-Z]/g) || [];
  const two = all.length > 1 ? all[0][0] + all[1].replace("(", "")[0] : caps.length > 1 ? caps[0] + caps[1] : all[0].slice(0, 2);
  return two.charAt(0).toUpperCase() + two.slice(1);
}

function product(s, p, i) {
  const why = requirements.map((need, n) => {
    const [kind, word, icon] = MARK[score(p, need)];
    return '<li data-need="' + n + '" data-k="' + kind + '"><span class="al-mark">' + svg(icon) + "</span><p><b>" + NEEDS[need.id][0] + ":</b> <span>" + esc(word) + ".</span> " + esc(p.fit[need.id].why) + "</p></li>";
  }).join("");
  const facts = p.facts.map((f) => "<li>" + esc(f.text) + " " + site(f.url) +
    ' <span class="al-date">' + (f.unchecked ? "Not checked yet" : readOn(f.read)) + "</span></li>").join("");
  const from = (p.from_weeks || []).map((n) => "<h4>From Week " + n.week + "</h4>" + lines(n.text) + blockDate(n.read, n.text)).join("");
  return '<li id="' + home[p.name] + '" data-fit="' + requirements.map((need) => score(p, need)).join("") + '"' + (p.name === s.course_choice ? " data-course" : "") + ">" +
    '<details><summary><b class="al-n">' + (i + 1) + '</b><span class="al-sq" data-c="' + (i % 5 + 1) + '" aria-hidden="true">' + letters(p.name) + "</span>" +
    '<h3><span class="al-name">' + esc(p.name) + '</span> ' + (p.name === s.course_choice ? '<span class="al-course">Used in this course</span> ' : "") + '<span class="al-line"></span></h3>' +
    '<span class="al-moved"></span><span class="al-marks"></span></summary><div class="al-more"><p>' + esc(p.what) + "</p>" +
    '<div class="al-when"><p><b>Use it when</b> ' + esc(p.use_when) + "</p><p><b>Skip it when</b> " + esc(p.skip_when) + "</p></div>" +
    "<h4>How it meets each need</h4><ul class=\"al-why\">" + why + "</ul><h4>What we read</h4><ul class=\"al-facts\">" + facts + "</ul>" + from + "</div></details></li>";
}

slots.forEach((s) => {
  // A tie goes to the earlier product, so the course's own choice has to come first.
  if (s.products[0].name !== s.course_choice) throw new Error(s.name + ": put the course's choice first");
  if (new Set(s.products.map((p) => letters(p.name))).size < s.products.length) throw new Error(s.name + ": two squares have the same letters");
});
// What stands under a ranking. The dates are the ones its facts carry.
function foot(s) {
  const dates = [...new Set(s.products.flatMap((p) => p.facts.map((f) => f.read || "")))].sort();
  const when = dates.includes("") ? "Some facts here have no date recorded." :
    "Facts checked " + (dates.length > 1 ? day(dates[0]) + " to " + day(dates[dates.length - 1]) : day(dates[0])) + ", unless a line has its own date.";
  return '<p class="al-date al-foot">' + when + " Check them again before you present. In a tie, the course’s tool is listed first.</p>";
}

const tabs = slots.map((s) => '<a href="#' + s.id + '" data-tech="' + s.id + '">' + esc(s.name) + "</a>").join("\n");
const needs = requirements.map((need) => '<label class="al-need"><input type="checkbox" value="' + need.id + '">' + svg(NEEDS[need.id][1]) +
  "<b>" + NEEDS[need.id][0] + '</b><span class="al-said">“' + esc(need.words) + '”</span><span class="al-on">' + svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16 9.5"/>') + "</span></label>").join("\n");
const ranks = slots.map((s) => '<section class="al-slot" id="' + s.id + '" tabindex="-1" aria-labelledby="' + s.id + '-h">\n' +
  '<div class="al-top"><h2 id="' + s.id + '-h">' + esc(s.name) + '</h2><button type="button" class="btn btn-quiet al-clear" hidden>Clear</button></div>\n<p class="al-job">' + esc(s.job) + "</p>\n" +
  '<div class="al-status js-only" role="status"><p>Pick what they need and the order changes.</p><p class="al-setup"></p></div>\n<ol>\n' +
  s.products.map((p, i) => product(s, p, i)).join("\n") + "\n</ol>\n" + foot(s) + "\n</section>").join("\n");

function choice(w, a, i) {
  const seen = (a.products || []).map((name) => {
    if (!home[name]) throw new Error("Week " + w.w + " names a product the page doesn't have: " + name);
    return '<a href="#' + home[name] + '">' + esc(name) + "</a>";
  });
  return '<div class="al-choice" id="ar' + w.w + "-" + i + '"><h4>' + esc(a.name) + "</h4>" +
    (seen.length ? '<p class="al-see">Compare it: ' + seen.join(", ") + "</p>" : "") + lines(a.text || []) +
    (w.group ? "" : '<p class="js-only"><button type="button" class="chip" aria-pressed="false" data-mine="' + w.w + ":" + i + '">This one is mine</button></p>') + "</div>";
}
const weekly = '<nav class="al-weeks js-only" aria-label="Weeks"><a href="#how">How it works</a>' +
  weeks.map((w) => '<a href="#w' + w.w + '" aria-label="Week ' + w.w + '">' + w.w + "</a>").join("") + "</nav>\n" +
  '<section id="how" tabindex="-1"><h3>How it works</h3>' + lines(how) + "</section>\n" +
  weeks.map((w) => '<section id="w' + w.w + '" data-week="' + w.w + '" data-for="' + w.tech + '" tabindex="-1"><h3>Week ' + w.w + ": " + esc(w.title) + "</h3>" +
    "<h4>" + esc(w.taskTitle || "Your task this Wednesday") + "</h4><p>" + rich(w.task) + '</p><p class="callout">' + rich(w.deliverable || deliverable) + "</p>" +
    "<h4>What you choose between</h4><p>" + rich(w.about) + "</p>" + w.alts.map((a, i) => choice(w, a, i)).join("") +
    blockDate(w.read, w.alts.flatMap((a) => a.text || [])) +
    '<details class="rd-sources"><summary>Sources</summary><ul>' + w.sources.map(([name, url]) => "<li>" + out(url, name) + "</li>").join("") + "</ul></details></section>").join("\n");

let page = fs.readFileSync(PAGE, "utf8");
const before = page;
Object.entries({ tabs, needs, ranks, weekly }).forEach(([name, html]) => {
  const start = "<!-- build-alternatives:" + name + " -->", end = "<!-- /build-alternatives:" + name + " -->";
  const from = page.indexOf(start), to = page.indexOf(end);
  if (from < 0 || to < from) throw new Error("next/alternatives.html lost its marker: " + name);
  page = page.slice(0, from + start.length) + "\n" + html + "\n" + page.slice(to);
});
if (process.argv.includes("--check")) {
  if (page !== before) { console.error("next/alternatives.html is out of date. Run: node next/tools/build-alternatives.cjs"); process.exit(1); }
} else fs.writeFileSync(PAGE, page);
