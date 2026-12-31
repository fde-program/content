#!/usr/bin/env node
/* build-cloud.cjs: writes the week cards, exams, exam map, lesson list and the five practices of
   next/certifications.html as static HTML, between the page's build markers. The facts live in
   docs/research/certifications/cloud-practices.json; change them there, with a source and the date it was read.
   Run: node next/tools/build-cloud.cjs          (writes)
        node next/tools/build-cloud.cjs --check  (exits 1 if the page is out of date; the tests run this) */
"use strict";
const fs = require("fs");
const path = require("path");

const NEXT = path.join(__dirname, "..");
const PAGE = path.join(NEXT, "certifications.html");
const data = JSON.parse(fs.readFileSync(path.join(NEXT, "../docs/research/certifications/cloud-practices.json"), "utf8"));

const curly = (s) => String(s).replace(/(\w)'/g, "$1’").replace(/(^|[\s(>])'/g, "$1‘").replace(/'/g, "’").replace(/(^|[\s(>])"/g, "$1“").replace(/"/g, "”");
const safe = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const esc = (s) => safe(curly(s));
// {cloud} follows the learner's cloud (cloud.js); `code` keeps its straight quotes.
const rich = (s) => String(s).split(/(`[^`]+`)/).map((part) => part[0] === "`" ? "<code>" + safe(part.slice(1, -1)) + "</code>"
  : esc(part).replace(/\{cloud\}/g, "<span data-cloud-word>each cloud</span>")).join("");
const day = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
const out = (url, text) => '<a href="' + safe(url) + '" target="_blank" rel="noopener">' + esc(text) + "</a>";
const LETTERS = "ABCD";
const CLOUD = { aws: "AWS", gcp: "Google Cloud" };

const OK = '<svg class="cc-ok" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>';
const OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5H5v14h14v-6M14 4h6v6M20 4l-9 9"/></svg>';

const when = (id) => ({ week: +id.slice(1, 3), day: +id.slice(4) });
const lessonHref = (id) => fs.existsSync(path.join(NEXT, id + ".html")) ? id + ".html" : "index.html#week-" + when(id).week;
const lesson = (id) => '<a href="' + lessonHref(id) + '">Week ' + when(id).week + ", Day " + when(id).day + "</a>";
const lessons = (ids) => ids.map(lesson).join(", ");
const checked = (keys) => '<p class="cc-src">Read ' + day(data.read) + ": " + keys.map((k) => out(data.sources[k][1], data.sources[k][0])).join(", ") + "</p>";

const domainId = (cloud, objective) => cloud + "-" + objective.split(".")[0];
const domainOf = (exam, objective) => exam.domains[+objective.split(".")[0] - 1];
const examOf = (cloud) => data.exams.find((e) => e.cloud === cloud);

const said = (p) => '<div class="cc-said"><p>“' + esc(p.quote) + "”</p><p>" + esc(data.client) + "</p></div>";

function picture(p) {
  const pic = p.picture;
  if (pic.kind === "timeline") {
    return '<figure class="cc-time"><figcaption>' + esc(pic.title) + '</figcaption><span class="cc-total" aria-hidden="true"></span><ol>' +
      pic.rows.map(([name, took, at], i) => "<li" + (i === pic.hotRow ? " data-hot" : "") + "><span>" + (i + 1) + ". " + esc(name) +
        '</span><span class="cc-track" data-at="' + at + '" aria-hidden="true"><i></i></span><span class="num">' + esc(took) + "</span></li>").join("") +
      '</ol><p class="cc-axis" aria-hidden="true">' + pic.axis.map((t) => "<span>" + esc(t) + "</span>").join("") + "</p></figure>";
  }
  const hot = (r, c) => r === pic.hotRow || c === pic.hotCol ? " data-hot" : "";
  return '<div class="rd-table-wrap"><table class="cc-table cc-pic"><caption>' + esc(pic.title) + "</caption><thead><tr>" +
    pic.head.map((h, c) => '<th scope="col"' + (c === pic.hotCol ? " data-hot" : "") + ">" + esc(h) + "</th>").join("") + "</tr></thead><tbody>" +
    pic.rows.map((row, r) => "<tr>" + row.map((cell, c) => (c ? "<td" : '<th scope="row"') + hot(r, c) + ">" + rich(cell) + (c ? "</td>" : "</th>")).join("") + "</tr>").join("") +
    "</tbody></table></div>";
}

// On a phone each row stacks, so every cell carries its cloud's name, and the roles keep it a table for screen readers.
function cloudTable(p) {
  const mine = (c) => '<span class="cc-mine" data-col="' + c + '">, your cloud</span>';
  return '<div class="rd-table-wrap"><table class="cc-table cc-clouds" role="table"><caption>' + esc(p.cloud.table) + '</caption><thead role="rowgroup"><tr role="row"><td role="cell"></td>' +
    Object.keys(CLOUD).map((c) => '<th scope="col" role="columnheader">' + CLOUD[c] + mine(c) + "</th>").join("") + '</tr></thead><tbody role="rowgroup">' +
    p.cloud.rows.map(([name, aws, gcp]) => '<tr role="row"><th scope="row" role="rowheader">' + esc(name) + "</th>" +
      [["AWS", aws], ["Google Cloud", gcp]].map(([c, text]) => '<td role="cell"><span class="cc-cell" aria-hidden="true">' + c + "</span>" + rich(text) + "</td>").join("") + "</tr>").join("") +
    "</tbody></table></div>";
}

function question(p, step, q, counts) {
  const id = "practice-w" + p.week + "-" + step, name = "w" + p.week + "-" + step, right = LETTERS.indexOf(q.answer);
  const others = q.others ? '<details class="cc-why"><summary>Why not the others</summary><ul>' +
    Object.keys(q.others).map((l) => '<li data-why="' + l + '"><b>' + l + ".</b> " + rich(q.others[l]) + "</li>").join("") + "</ul></details>" : "";
  return (q.stem ? "<p>" + rich(q.stem) + "</p>" : "") + (q.aside ? '<p class="cc-quiet">' + rich(q.aside) + "</p>" : "") +
    '<form class="cc-q" data-answer="' + q.answer + '"><fieldset><legend class="vh">' + rich(q.title) + "</legend>" +
    q.options.map((text, i) => '<label class="cc-opt"' + (i === right ? " data-right" : "") + '><input type="radio" name="' + name + '" value="' + LETTERS[i] + '"><b>' + LETTERS[i] +
      "</b><span>" + rich(text) + "</span>" + (i === right ? OK : "") + "</label>").join("") + "</fieldset>" +
    '<button type="submit" class="btn cc-go js-only" disabled>Check my answer</button>' +
    '<details class="cc-ans"><summary>Show the answer</summary><div id="' + id + '-answer" tabindex="-1"><p class="cc-picked" hidden></p><p><b class="cc-good">' + q.answer + " is right.</b> " + rich(q.right) + "</p>" +
    (q.after ? "<p>" + rich(q.after) + "</p>" : "") + others + counts + "</div></details></form>";
}

function examStep(p, cloud) {
  const q = p[cloud], exam = examOf(cloud), domain = domainOf(exam, q.objective);
  const counts = '<p class="cc-counts">Counts toward <a href="#' + domainId(cloud, q.objective) + '">' + CLOUD[cloud] + " exam objective " + q.objective + "</a>, " + esc(q.about) + ". " +
    esc(domain.plain) + " is " + (exam.about ? "about " : "") + domain.weight + "% of that exam. Goes with " + lessons(p.lessons) + '.</p>' +
    '<p class="cc-quiet">An exam-style question written for this program. It isn’t from a real exam.</p>' + checked(q.sources);
  return question(p, cloud === "gcp" ? "google" : "aws", q, counts);
}

function tell(p) {
  const id = "tell-w" + p.week;
  return '<label for="' + id + '">' + esc(p.tell.prompt) + '</label><textarea id="' + id + '" rows="5" aria-describedby="' + id + '-note" autocomplete="off"></textarea>' +
    '<p class="cc-quiet" id="' + id + '-note">Nothing you type here is saved or sent.</p>' +
    '<button type="button" class="btn cc-go js-only" data-compare>Compare with a good reply</button>' +
    '<div class="cc-reply" tabindex="-1"><h4>A good reply</h4><ul>' + p.tell.good.map((g) => "<li>" + esc(g) + "</li>").join("") + '</ul><h4>One way to say it</h4><blockquote>“' + esc(p.tell.example) + "”</blockquote>" +
    '<p class="cc-row"><a class="btn cc-go js-only" href="#this-week">Back to this week</a><a href="#step-certs">See your exam map</a></p></div>';
}

function practice(p) {
  const TELL = "What do you tell Dana?";
  const steps = [["ask", null, p.ask.title, p.ask.title], ["cloud", null, p.cloud.title, p.cloud.next], ["aws", "aws", p.aws.title], ["google", "gcp", p.gcp.title], ["tell", null, TELL]];
  const col = (c) => (c ? ' data-col="' + c + '"' : "");
  const lower = (t) => t[0].toLowerCase() + t.slice(1);
  const body = {
    ask: question(p, "ask", p.ask, ""),
    cloud: p.cloud.say.map((s) => "<p>" + rich(s) + "</p>").join(""),
    aws: examStep(p, "aws"), google: examStep(p, "gcp"), tell: tell(p),
  };
  const panel = ([key, cloud, title]) => '<section class="card cc-side" id="practice-w' + p.week + "-" + key + '" data-step="' + key + '"' + col(cloud) + ' tabindex="-1"><h3>' + rich(title) + "</h3>" + body[key] +
    (key === "tell" ? "" : '<a class="btn cc-go cc-next js-only" href="#practice-w' + p.week + '-tell" data-next>Next</a>') + "</section>";
  return '<article class="cc-practice" id="practice-w' + p.week + '" data-week="' + p.week + '" data-title="' + esc(p.title) + '"><h2>Week ' + p.week + ": " + esc(p.title) + "</h2>\n" +
    '<ol class="cc-steps js-only">' + steps.map(([key, cloud, title, next]) => "<li" + col(cloud) + '><a href="#practice-w' + p.week + "-" + key + '" data-to="' + key + '"><span class="cc-n"></span><span class="cc-name">' + rich(title) + "</span>" +
      '<span class="vh" data-next-name>' + rich(lower(next || title)) + "</span></a></li>").join("") + "</ol>\n" +
    '<section class="card cc-main" data-for="ask tell">' + said(p) + picture(p) + '<p class="cc-quiet cc-note">' + rich(p.picture.note) + "</p></section>\n" + panel(steps[0]) + "\n" +
    '<section class="card cc-main" data-for="cloud aws google">' + cloudTable(p) + (p.cloud.key ? "<p>" + rich(p.cloud.key) + "</p>" : "") + checked(p.cloud.sources) + "</section>\n" +
    steps.slice(1).map(panel).join("\n") + "\n</article>";
}

const weeks = '<ol class="cc-weeks" id="five-weeks">' + data.practices.map((p) => '<li data-week="' + p.week + '"><a href="#practice-w' + p.week + '"><h3><span class="cc-wk">Week ' + p.week + '</span><span class="vh">: </span>' + esc(p.title) + "</h3><p>" +
  esc(p.line) + '</p><span class="cc-state">About 15 minutes</span></a></li>').join("") + "</ol>";

const weight = (exam, d) => (exam.about ? "About " : "") + d.weight + "% of the exam";
const bar = (exam, n) => '<span class="cc-bar" aria-hidden="true">' + exam.domains[n].objectives.map((o) => '<i data-objective="' + exam.cloud + "-" + o.id + '"></i>').join("") + "</span>";
const exams = data.exams.map((exam) => '<div data-col="' + exam.cloud + '"><h3>' + esc(exam.short) + '</h3><p class="cc-quiet">' + esc(exam.facts) + ". Read " + day(data.read) + '.</p><ul class="cc-doms">' +
  exam.domains.map((d, n) => '<li><a href="#' + exam.cloud + "-" + (n + 1) + '"><span>' + esc(d.plain) + '</span><span class="cc-quiet num">' + weight(exam, d) + "</span>" + bar(exam, n) + "</a></li>").join("") + "</ul></div>").join("\n");

const practised = (cloud, id) => data.practices.filter((p) => p[cloud].objective === id)
  .map((p) => '<a href="#practice-w' + p.week + "-" + (cloud === "gcp" ? "google" : "aws") + '">Week ' + p.week + "</a>").join(", ");
function domain(exam, d, n) {
  const id = exam.cloud + "-" + (n + 1), all = d.objectives.length;
  return '<section class="rd-dom" id="' + id + '" tabindex="-1"><h4>' + esc(d.plain) + '</h4><p class="cc-quiet"><span class="rd-dom-t">' + esc(d.official) + '</span>. <span class="rd-dom-m"><span class="num">' + weight(exam, d) + '</span>, <span class="num">' +
    all + " of " + all + " " + (exam.about ? "with a lesson" : "taught") + '</span></span></p><div class="cc-objs-h" aria-hidden="true"><span>What the exam asks</span><span>Taught in</span><span class="cc-you">You</span></div><ol class="rd-objs">' +
    d.objectives.map((o) => {
      const at = practised(exam.cloud, o.id);
      return '<li><div><b><span class="rd-obj-id num">' + o.id + "</span> " + esc(o.plain) + "</b><p>" + esc(o.official) + '</p></div><div><p class="rd-obj-l"><span class="vh">Taught in </span>' + lessons(o.lessons) + "</p>" +
        (o.gap ? '<p class="rd-obj-gap">' + esc(o.gap) + "</p>" : "") + (at ? '<p class="cc-quiet">Practice: ' + at + "</p>" : "") +
        '</div><p class="cc-you" data-objective="' + exam.cloud + "-" + o.id + '" data-lessons="' + o.lessons.join(" ") + '"></p></li>';
    }).join("") + "</ol></section>";
}
const map = data.exams.map((exam) => '<article class="rd-cert" data-col="' + exam.cloud + '"' + (exam.cloud === "gcp" ? ' data-cert="pca"' : "") + "><h3>" + esc(exam.name) + '</h3><p class="cc-lede">' + esc(exam.lede) + "</p>" +
  exam.format.map(([text, read]) => '<p class="cc-quiet">' + esc(text) + " Read " + day(read) + ".</p>").join("") +
  '<div class="cc-map"><nav class="card" aria-label="' + CLOUD[exam.cloud] + ' exam parts"><ul>' + exam.domains.map((d, n) => '<li><a href="#' + exam.cloud + "-" + (n + 1) + '"><span><b>' + esc(d.plain) +
    '</b><span class="cc-quiet num">' + weight(exam, d) + '</span></span><span class="cc-quiet" data-left></span></a></li>').join("") + '</ul></nav><div class="card">' +
  exam.domains.map((d, n) => domain(exam, d, n)).join("\n") +
  '<p class="cc-quiet">Parts and weights read ' + day(data.read) + '.</p><p class="cc-row"><a class="btn cc-out" href="' + exam.guide + '" target="_blank" rel="noopener">Official exam guide' + OUT + '</a><a class="btn cc-out" href="' + exam.page + '" target="_blank" rel="noopener">Certification page' + OUT + "</a></p></div></div></article>").join("\n");

const byWeek = {};
// data-day: This week reads its own day list from here, so the card and this tab can never disagree.
data.lessons.forEach(([id, title]) => { (byWeek[when(id).week] = byWeek[when(id).week] || []).push('<li><a href="' + lessonHref(id) + '" data-day="' + id + '">Day ' + when(id).day + ": " + esc(title) + "</a></li>"); });
const list = Object.keys(byWeek).map((w) => '<section class="card"><h3>Week ' + w + "</h3><ul>" + byWeek[w].join("") + "</ul></section>").join("\n");

let page = fs.readFileSync(PAGE, "utf8");
const before = page;
Object.entries({ weeks, exams, map, lessons: list, practices: data.practices.map(practice).join("\n") }).forEach(([name, html]) => {
  const start = "<!-- build-cloud:" + name + " -->", end = "<!-- /build-cloud:" + name + " -->";
  const from = page.indexOf(start), to = page.indexOf(end);
  if (from < 0 || to < from) throw new Error("next/certifications.html lost its marker: " + name);
  page = page.slice(0, from + start.length) + "\n" + html + "\n" + page.slice(to);
});
if (process.argv.includes("--check")) {
  if (page !== before) { console.error("next/certifications.html is out of date. Run: node next/tools/build-cloud.cjs"); process.exit(1); }
} else fs.writeFileSync(PAGE, page);
