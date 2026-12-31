/* next/tools/lesson-lib.cjs: reads a current lesson page (weeks/wNN/dN.html) and turns its reading content into
   clean markup for the new design. Used by build-lessons.cjs.

   Everything read from a lesson is treated as data, not markup to trust: the page is parsed into a tree, and only
   a short list of tags and attributes is written back out (no scripts, no event handlers, no inline styles, no
   outside links, which the staged site may not name). Old layout classes are mapped onto the new design's
   classes (see the MAP comments below), so one stylesheet covers every day. */
"use strict";
const path = require("path");
const vm = require("vm");

/* ---------- a small HTML parser: enough for our own lesson pages ---------- */
const VOID = new Set(["area", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW = new Set(["script", "style"]);
// Named entities the lesson sources use. A name missing here stays as text, gets escaped again where it is
// written, and the reader sees "&rsquo;" (Dec 17, Week 3 Day 1 title). entityLeaks below fails the build on that.
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0",
  rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201d", ldquo: "\u201c", mdash: "\u2014", ndash: "\u2013",
  hellip: "\u2026", middot: "\u00b7", times: "\u00d7", rarr: "\u2192", larr: "\u2190", deg: "\u00b0" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));
const escText = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => escText(s).replace(/"/g, "&quot;");

// Entity text a reader would see literally: "&amp;rsquo;" in text or in an attribute shown as text, or
// "&amp;amp;rsquo;" in data-q / data-a, which demos.js inserts as HTML. Scripts, styles and code samples
// (pre, code) are skipped, since a code sample may show an entity on purpose.
const ESCAPED_ENTITY = /&amp;(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi;
function entityLeaks(html) {
  const out = [];
  const body = String(html).replace(/<script\b[\s\S]*?<\/script\b[^>]*>|<style\b[\s\S]*?<\/style\b[^>]*>|<pre\b[\s\S]*?<\/pre\b[^>]*>|<code\b[\s\S]*?<\/code\b[^>]*>/gi, (m) => m.replace(/[^\n]/g, " "));
  const lines = body.split("\n");
  lines.forEach((line, i) => {
    const asHtml = [];
    const rest = line.replace(/\sdata-[qa]="[^"]*"/g, (m) => { asHtml.push(m); return ""; });
    for (const a of asHtml) for (const m of a.matchAll(/&amp;amp;(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi)) out.push({ line: i + 1, text: m[0] });
    for (const m of rest.matchAll(ESCAPED_ENTITY)) out.push({ line: i + 1, text: m[0] });
  });
  return out;
}

function parse(html) {
  const root = { tag: "#root", attrs: {}, children: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>][^\s>]*))?)*)\s*(\/?)>/gi;
  let last = 0, m;
  const text = (t) => { if (t) stack[stack.length - 1].children.push({ text: t }); };
  while ((m = re.exec(html))) {
    text(html.slice(last, m.index));
    last = re.lastIndex;
    if (m[1]) {
      const t = m[1].toLowerCase();
      const at = stack.map((n) => n.tag).lastIndexOf(t);
      if (at > 0) stack.length = at;
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const attrs = {};
      const ar = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
      let a;
      while ((a = ar.exec(m[3] || ""))) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? "");
      const node = { tag, attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (RAW.has(tag)) {
        const end = html.toLowerCase().indexOf("</" + tag, last);
        node.children.push({ text: html.slice(last, end < 0 ? html.length : end) });
        last = end < 0 ? html.length : html.indexOf(">", end) + 1;
        re.lastIndex = last;
      } else if (!VOID.has(tag) && !m[4]) stack.push(node);
    }
  }
  text(html.slice(last));
  return root;
}
const cls = (n) => (n.attrs && n.attrs.class ? n.attrs.class.split(/\s+/) : []);
const has = (n, c) => cls(n).includes(c);
function all(n, pred, out = []) {
  for (const c of n.children || []) { if (c.tag && pred(c)) out.push(c); all(c, pred, out); }
  return out;
}
const first = (n, pred) => all(n, pred)[0] || null;
const textOf = (n) => n.text !== undefined ? decode(n.text) : (n.children || []).map(textOf).join("");
/* The words of a piece of markup, entities left as written. A stray "<" comes back as &lt;, so the result is safe to
   put in a page; draw: true keeps it as is, for text that is drawn and never read as markup. */
function plain(html, { gap = "", draw = false } = {}) {
  const out = [], walk = (n) => { if (n.text !== undefined) out.push(draw ? n.text : n.text.replace(/</g, "&lt;")); else if (!RAW.has(n.tag)) n.children.forEach(walk); };
  walk(parse(String(html)));
  return out.join(gap);
}
const isBlank = (n) => n.text !== undefined && !n.text.trim();

/* ---------- the clean-markup writer ---------- */
const INLINE = new Set(["a", "b", "strong", "em", "i", "code", "kbd", "sub", "sup", "br", "span", "abbr", "s", "mark", "small"]);
const KEEP = new Set([...INLINE, "p", "ul", "ol", "li", "h3", "h4", "blockquote", "pre", "table", "caption", "thead", "tbody", "tfoot",
  "tr", "th", "td", "dl", "dt", "dd", "figure", "figcaption", "hr"]);
const KEEP_ATTR = { th: ["scope", "colspan", "rowspan"], td: ["colspan", "rowspan"], ol: ["start"], li: ["data-correct", "data-why"] };
const DROP_CLASS = ["tag", "ix-legend", "ix-k", "w1-source-anchor", "cloud-role", "w1-nojs", "modal-close", "cc-ico", "quiz-sub", "reading-sources", "side"];
const DEMOS = ["ix-predict", "ix-spot", "ix-cost", "ix-retry", "ix-temp"];
const DEMO_ATTR = ["data-q", "data-a", "data-snippet"];
/* ctx.full (build-v2.cjs, the lessons for a batch on version v2): also keeps the labels a table shows on a phone
   (td[data-th]), a sample's language and caption, "Change one thing" (div.w3-change) and "Ask your client" (div.w3-ask),
   which next/change.js draws. Off for every other page, so those stay as they were built. */
function changeSpec(raw, ctx) {
  const s = JSON.parse(raw), t = (x) => String(x == null ? "" : x), html = (x) => clean(parse(t(x)).children, ctx);
  const side = (v) => ({ lang: /^[a-z]+$/.test(t(v.lang)) ? v.lang : "python", code: t(v.code), hl: (v.hl || []).filter(Number.isInteger),
    trace: v.trace.map((r) => Object.assign({ k: t(r.k), t: t(r.t) }, typeof r.ok === "boolean" ? { ok: r.ok } : {})) });
  return { title: inlineClean(t(s.title), ctx), setup: inlineClean(t(s.setup), ctx), who: t(s.who), query: t(s.query),
    aLabel: t(s.aLabel) || "As written", bLabel: t(s.bLabel) || "With the change", a: side(s.a), b: side(s.b), why: html(s.why) };
}
// the Week 2 retrieval demos (next/viz/rag.js): their settings are short keywords, so anything else is dropped
const RAG_DEMOS = ["ix-chunk", "ix-sim", "ix-retrieve", "ix-dims", "ix-precision", "ix-faith", "ix-ragas"];
const RAG_ATTR = ["data-doc", "data-overlap", "data-strategy", "data-mode", "data-scenario"];
// Week 3 practice pieces the new design doesn't draw yet: each leaves a placeholder note on this page.
// Nothing under next/ links to the current site's pages, so a note names the piece and says it is coming.
const LATER_DEMOS = { "ix-agent": "The live agent you can run and steer here", "ix-mcp": "The tool inspector practice",
  "ix-transport": "The transport viewer practice", "ix-consent": "The consent gate practice", "ix-handoff": "The handoff practice",
  "ix-frameworks": "The framework picker practice", "ix-compress": "The compaction practice", "ix-paging": "The memory paging practice" };
const soon = (what) => '<p class="slot-note">' + what + " is coming to this page.</p>";

/* ctx: { from: "weeks/w01/d2.html", modals: {id: node}, inPre } */
/* A link inside the current site: only pages that have a next/ version keep their link; the rest become text, so
   nothing under next/ links back to the current site. */
function nextPage(abs) {
  let m;
  if ((m = /^weeks\/w01\/d([1-5])\.html$/.exec(abs))) return "w01d" + m[1] + ".html";
  if ((m = /^weeks\/w(\d\d)\/w\1d([1-5])\.html$/.exec(abs))) return "w" + m[1] + "d" + m[2] + ".html";
  return { "weeks/w01/survey.html": "survey.html", "market-brief.html": "news.html", "atlas/index.html": "atlas.html", "atlas": "atlas.html",
    "index.html": "index.html", "alt-research.html": "alternatives.html", "system-design.html": "system-design.html",
    "coding-prep.html": "coding-prep.html", "persona-communications.html": "persona-communications.html" }[abs] || null;
}
function rebase(href, ctx) {
  if (!href || /^(javascript|data|vbscript):/i.test(href.trim())) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) return null; // outside the staged site: text only
  if (href.startsWith("#")) return null; // an anchor on the old page: no target here
  const abs = path.posix.normalize(path.posix.join(path.posix.dirname(ctx.from), href.replace(/[?#].*$/, ""))).replace(/\/$/, "");
  if (abs.startsWith("next/")) return path.posix.relative("next", abs);
  return nextPage(abs);
}
/* the day's Sources section, as a list: outside https links open in a new tab, everything else is text */
function sources(html, from) {
  const root = parse(html);
  const sec = first(root, (x) => has(x, "reading-sources"));
  if (!sec) return [];
  const ctx = { from, modals: {} };
  return all(sec, (x) => x.tag === "li").map((li) => li.children.map((c) => {
    if (c.tag === "a") {
      let u = null;
      try { u = new URL(decode(c.attrs.href || "")); } catch (e) { /* not a full address */ }
      const text = kids(c, ctx).trim();
      return u && u.protocol === "https:" && !u.username && !u.password
        ? '<a href="' + escAttr(u.href) + '" target="_blank" rel="noopener">' + text + "</a>" : text;
    }
    return xf(c, ctx);
  }).join("").replace(/\s+/g, " ").trim()).filter(Boolean);
}

function kids(n, ctx) {
  let out = "", run = [];
  const flush = () => { if (run.length) { out += cloudRun(run, ctx); run = []; } };
  for (const c of n.children || []) {
    if (c.tag === "details" && has(c, "cloud-block")) { run.push(c); continue; }
    if (run.length && isBlank(c)) continue;
    flush();
    out += xf(c, ctx);
  }
  flush();
  return out;
}
// MAP: consecutive <details class="cloud-block" data-cloud> -> one div.cloudpath with a section.cloud-pane each
function cloudRun(blocks, ctx) {
  return '<div class="cloudpath">' + blocks.map((b) => {
    const sum = first(b, (x) => x.tag === "summary");
    const tag = sum && first(sum, (x) => has(x, "cloud-tag"));
    const rest = sum ? sum.children.filter((x) => x !== tag && !(x.tag && has(x, "cloud-role"))) : [];
    const cloud = /^(aws|gcp)$/.test(b.attrs["data-cloud"]) ? b.attrs["data-cloud"] : "aws";
    return '<section class="cloud-pane" data-cloud="' + cloud + '"><h3 class="cloud-h"><span class="cloud-tag">' +
      escText(tag ? textOf(tag).trim() : cloud.toUpperCase()) + "</span> " + rest.map((x) => xf(x, ctx)).join("").trim() + "</h3>" +
      kids({ children: b.children.filter((x) => x !== sum) }, ctx) + "</section>";
  }).join("") + "</div>";
}
const SUMMARY_TRIM = (s) => s.replace(/^\s*Deeper:\s*/i, "").replace(/\s*·\s*outside Core 30\s*$/i, "").trim();

function xf(n, ctx) {
  if (n.text !== undefined) return ctx.inPre ? n.text : n.text.replace(/\s+/g, " ");
  const tag = n.tag, c = cls(n);
  if (RAW.has(tag) || DROP_CLASS.some((k) => c.includes(k)) || tag === "button" && !has(n, "code-cta")) return "";
  if (["input", "textarea", "select", "form", "iframe", "object", "embed", "svg", "canvas", "img", "video", "audio"].includes(tag)) return "";
  // MAP: div.w1-optional-body -> its content
  if (has(n, "w1-optional-body")) return kids(n, ctx);
  // MAP: nested details.deep / any other details -> details.more with a clean summary
  if (tag === "details" && !has(n, "ix-cloud-answer")) {
    const sum = first(n, (x) => x.tag === "summary");
    const title = sum ? SUMMARY_TRIM(kids(sum, ctx)) : "More";
    return '<details class="more"><summary>' + title + '</summary><div class="more-body">' +
      kids({ children: n.children.filter((x) => x !== sum) }, ctx) + "</div></details>";
  }
  // MAP: button.code-cta -> details.more holding the code sample from its modal
  if (has(n, "code-cta")) {
    const modal = ctx.modals[n.attrs["data-modal"]];
    if (!modal) return "";
    const h = first(modal, (x) => x.tag === "h2");
    const file = first(n, (x) => has(x, "cc-meta"));
    const parts = [];
    for (const x of all(modal, (y) => has(y, "cv-cap") || has(y, "cv") || has(y, "cv-foot"))) {
      if (has(x, "cv-cap")) parts.push('<p class="code-cap">' + kids(x, ctx).trim() + "</p>");
      else if (has(x, "cv-foot")) parts.push('<p class="code-foot">' + kids(x, ctx).trim() + "</p>");
      else {
        const pre = first(x, (y) => y.tag === "pre");
        const lang = (x.attrs["data-lang"] || "").replace(/[^a-z0-9+-]/gi, "");
        parts.push('<pre><code' + (lang ? ' data-lang="' + lang + '"' : "") + ">" + escText(pre ? textOf(pre) : textOf(x)).replace(/\s+$/, "") + "</code></pre>");
      }
    }
    return '<details class="more code-more"><summary>' + escText(h ? textOf(h).trim() : "See the production code") +
      (file ? ' <span class="more-meta">' + escText(textOf(file).replace(/^[\s·]+/, "").trim()) + "</span>" : "") +
      '</summary><div class="more-body">' + parts.join("") + "</div></details>";
  }
  // MAP: div.callout.mindset > div.k -> aside.mindset > p.mindset-k
  if (has(n, "callout")) {
    const k = first(n, (x) => has(x, "k"));
    return '<aside class="mindset"><p class="mindset-k">' + escText(k ? textOf(k).trim() : "FDE mindset") + "</p>" +
      kids({ children: n.children.filter((x) => x !== k) }, ctx) + "</aside>";
  }
  // MAP: the interactive demos keep their data, cleaned (the demo script fills them)
  const demo = DEMOS.find((d) => c.includes(d));
  if (demo) {
    return '<div class="' + demo + '"' + DEMO_ATTR.filter((a) => n.attrs[a] !== undefined)
      .map((a) => " " + a + '="' + escAttr(a === "data-snippet" ? n.attrs[a] : inlineClean(n.attrs[a], ctx)) + '"').join("") + "></div>";
  }
  if (ctx.full && has(n, "w3-change")) return '<div class="w3-change" data-spec="' + escAttr(JSON.stringify(changeSpec(n.attrs["data-spec"], ctx))) + '"></div>';
  if (ctx.full && has(n, "w3-ask")) return '<div class="w3-ask" data-q="' + escAttr(inlineClean(n.attrs["data-q"], ctx)) + '" data-a="' + escAttr(clean(parse(n.attrs["data-a"]).children, ctx)) + '"></div>';
  const rag = RAG_DEMOS.find((d) => c.includes(d));
  if (rag) {
    return '<div class="' + rag + '"' + RAG_ATTR.filter((a) => /^[a-z0-9]{1,24}$/.test(n.attrs[a] || ""))
      .map((a) => " " + a + '="' + n.attrs[a] + '"').join("") + "></div>";
  }
  // MAP (Week 5): div.w5-lab, a one-pick decision whose answer and feedback live in the week's script (ctx.lab),
  // -> the shared single-choice practice, div.ix-cloud; without ctx.lab it leaves a placeholder note
  if (has(n, "w5-lab")) {
    const legend = first(n, (x) => x.tag === "legend");
    const opts = all(n, (x) => x.tag === "label").map((l) => ({ input: first(l, (x) => x.tag === "input"), text: textOf(l).replace(/\s+/g, " ").trim() }));
    const lab = ctx.lab;
    if (!lab || !legend || !opts.length || !opts.some((o) => o.input && o.input.attrs.value === lab.answer))
      return soon("This decision practice");
    const k = first(n, (x) => has(x, "ix-k"));
    const kick = k ? textOf(k).replace(/^.*·\s*/, "").trim() : "";
    return '<div class="ix-cloud">' + (kick ? '<p class="ix-cloud-k">' + escText(kick) + "</p>" : "") +
      '<p class="ix-cloud-q">' + kids(legend, ctx).replace(/\s+/g, " ").trim() + '</p><ol class="ix-cloud-options">' +
      opts.map((o) => "<li" + (o.input && o.input.attrs.value === lab.answer ? " data-correct" : "") + ' data-why="' + escAttr(lab.feedback) + '">' + escText(o.text) + "</li>").join("") +
      "</ol></div>";
  }
  // MAP (Week 5): figure.fde-diagram is a hand-drawn SVG, which is not carried over: its caption stays, with a pointer
  if (tag === "figure" && has(n, "fde-diagram")) {
    const cap = first(n, (x) => x.tag === "figcaption");
    return '<p class="slot-note">' + (cap ? kids(cap, ctx).trim() + " " : "") + "The drawn figure is coming to this page.</p>";
  }
  // MAP: div.core-practice (Week 4 on) is a static "pick, then reveal" check: its fieldset becomes the question and a
  // list of the choices (the inputs are dropped), and its details the reveal
  if (has(n, "core-practice")) {
    return n.children.filter((x) => x.tag).map((x) => {
      if (x.tag !== "fieldset") return xf(x, ctx);
      const lg = first(x, (y) => y.tag === "legend");
      const opts = all(x, (y) => y.tag === "label").map((l) => "<li>" + kids(l, ctx).trim() + "</li>").join("");
      return (lg ? "<p><b>" + kids(lg, ctx).trim() + "</b></p>" : "") + (opts ? "<ul>" + opts + "</ul>" : "");
    }).join("");
  }
  // MAP: div.lesson-activity-host (Week 4 on): the interactive activity needs the current site's script, so only its
  // static path (details.activity-fallback) comes over, as a details.more, with a pointer to the interactive version
  if (has(n, "lesson-activity-host")) {
    const fb = first(n, (x) => x.tag === "details" && has(x, "activity-fallback"));
    if (!fb) return "";
    const sum = first(fb, (x) => x.tag === "summary");
    const title = sum ? kids(sum, ctx).replace(/\s*·\s*static path\s*$/i, "").replace(/^\s*Required practice\s*·\s*/i, "Required practice: ").trim() : "Required practice";
    return '<details class="more"><summary>' + title + '</summary><div class="more-body">' +
      kids({ children: fb.children.filter((x) => x !== sum) }, ctx) +
      soon("The interactive version of this practice") + "</div></details>";
  }
  // MAP: div.ix-checkpoint (Week 4) is the crash-and-resume simulator, a script of the current site's own
  if (has(n, "ix-checkpoint")) return soon("The crash-and-resume simulator");
  const later = Object.keys(LATER_DEMOS).find((d) => c.includes(d));
  if (later) return soon(escText(LATER_DEMOS[later]));
  // MAP: div.ix-run is the live call, which needs the signed-in backend the new site doesn't have yet. It is left out
  // with no placeholder note (Charles, Dec 3: no "coming to this page" notes on weeks learners open), so the sentence
  // before it in the lesson must read on its own, not introduce the call with a colon.
  if (has(n, "ix-run")) return "";
  if (has(n, "ix-cloud")) {
    return '<div class="ix-cloud">' + kids(n, ctx) + "</div>";
  }
  if (tag === "details" && has(n, "ix-cloud-answer")) {
    const sum = first(n, (x) => x.tag === "summary");
    return '<details class="reveal ix-cloud-answer"><summary class="btn btn-outline">' + (sum ? kids(sum, ctx).trim() : "Show the answer") +
      '</summary><div class="reveal-body">' + kids({ children: n.children.filter((x) => x !== sum) }, ctx) + "</div></details>";
  }
  // MAP: div.w1-table-wrap -> div.table-wrap (keyboard-scrollable region)
  if (has(n, "w1-table-wrap")) {
    return '<div class="table-wrap" role="region" tabindex="0" aria-label="' + escAttr(n.attrs["aria-label"] || "Table; scroll sideways if needed") + '">' + kids(n, ctx) + "</div>";
  }
  if (has(n, "ma-k")) return "<h4>" + kids(n, ctx).trim() + "</h4>";
  if (tag === "h2" || tag === "h1") return "<h3>" + kids(n, ctx).trim() + "</h3>";
  if (tag === "h5" || tag === "h6") return "<h4>" + kids(n, ctx).trim() + "</h4>";
  if (tag === "a") {
    const href = rebase(n.attrs.href, ctx);
    return href ? '<a href="' + escAttr(href) + '"' + ("download" in n.attrs ? " download" : "") + ">" + kids(n, ctx) + "</a>" : kids(n, ctx);
  }
  if (tag === "span") {
    const keep = c.filter((k) => k === "src" || k === "nowrap");
    return keep.length ? '<span class="' + keep.join(" ") + '">' + kids(n, ctx) + "</span>" : kids(n, ctx);
  }
  if (tag === "p" && has(n, "ix-cloud-q")) return '<p class="ix-cloud-q">' + kids(n, ctx).trim() + "</p>";
  if (tag === "ol" && has(n, "ix-cloud-options")) return '<ol class="ix-cloud-options">' + kids(n, ctx) + "</ol>";
  if (tag === "p" && ctx.full && has(n, "code-cap")) return '<p class="code-cap">' + kids(n, ctx).trim() + "</p>";
  if (tag === "div" && ctx.full && has(n, "table-wrap")) return '<div class="table-wrap" role="region" tabindex="0" aria-label="Table; scroll sideways if needed">' + kids(n, ctx) + "</div>";
  if (tag === "pre" && ctx.full && /^[a-z]+$/.test(n.attrs["data-lang"] || "")) return '<pre data-lang="' + n.attrs["data-lang"] + '">' + escText(textOf(n)).replace(/\s+$/, "") + "</pre>";
  // MAP (Week 5): ol.w5-hops is the list that opens the branching view one hop at a time (next/viz/w5/w5-hops.js): each
  // item is a button with a title (b) and a sentence (span). Only the scene and hop numbers come over, as digits.
  if (tag === "ol" && has(n, "w5-hops")) {
    const num = (v) => /^\d{1,2}$/.test(v || "") ? v : "0";
    return '<ol class="w5-hops" data-scene="' + num(n.attrs["data-scene"]) + '">' + all(n, (x) => x.tag === "button").map((b) => {
      const t = first(b, (x) => x.tag === "b"), s = first(b, (x) => x.tag === "span");
      return '<li><button type="button" data-h="' + num(b.attrs["data-h"]) + '"><b>' + escText(t ? textOf(t).trim() : "") + "</b><span>" + escText(s ? textOf(s).trim() : "") + "</span></button></li>";
    }).join("") + "</ol>";
  }
  if (tag === "pre") return "<pre>" + escText(textOf(n)).replace(/\s+$/, "") + "</pre>";
  if (KEEP.has(tag)) {
    const at = (KEEP_ATTR[tag] || []).concat(ctx.full && tag === "td" ? ["data-th"] : []).filter((a) => n.attrs[a] !== undefined)
      .map((a) => " " + a + (n.attrs[a] === "" && a.startsWith("data-correct") ? "" : '="' + escAttr(n.attrs[a]) + '"')).join("");
    if (VOID.has(tag)) return "<" + tag + at + ">";
    return "<" + tag + at + ">" + kids(n, ctx) + "</" + tag + ">";
  }
  return kids(n, ctx); // any other wrapper (div, section, summary...): keep the content, drop the wrapper
}
// demo questions and answers are HTML the demo shows with innerHTML: let only inline tags through
function inlineClean(html, ctx) {
  const walk = (n) => {
    if (n.text !== undefined) return n.text.replace(/\s+/g, " ");
    if (INLINE.has(n.tag) && n.tag !== "a" && n.tag !== "span") return n.tag === "br" ? "<br>" : "<" + n.tag + ">" + n.children.map(walk).join("") + "</" + n.tag + ">";
    if (n.tag === "a") { const h = rebase(n.attrs.href, ctx); const t = n.children.map(walk).join(""); return h ? '<a href="' + escAttr(h) + '">' + t + "</a>" : t; }
    return RAW.has(n.tag) ? "" : n.children.map(walk).join("");
  };
  return parse(html).children.map(walk).join("").trim();
}
const clean = (nodes, ctx) => kids({ children: nodes }, ctx).replace(/\s+(<\/(p|li|h3|h4|td|th|dd|summary)>)/g, "$1").replace(/(<(p|li|h3|h4|td|th|dd)>)\s+/g, "$1").trim();

/* ---------- reading one lesson ---------- */
function runData(src, name, html) {
  // the data block either closes on a line of its own, or (Week 4 on) sits on one line
  const m = html.match(new RegExp("window\\." + name + "\\s*=\\s*[\\[{][\\s\\S]*?\\n[\\]}];")) ||
    html.match(new RegExp("window\\." + name + "\\s*=\\s*[\\[{].*[\\]}];[ \\t]*$", "m"));
  if (!m) return null;
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(m[0], ctx, { timeout: 1000 });
  return JSON.parse(JSON.stringify(ctx.window[name]));
}

/* opts (optional): data a week keeps in its own script rather than in the page, as Week 5 does
   (assets/js/curriculum-week5.js): { quiz, diagrams, lab: { answer, feedback } }, and depthSteps (see below) */
/* opts.optionalDepth: steps inside a <details class="deep" data-core="optional"> wrapper are optional depth, as the
   current lesson shows them (Week 3 on; Weeks 1 and 2 keep their pages as built). */
function readLesson(html, from, current, opts) {
  opts = opts || {};
  const root = parse(html);
  const modals = {};
  for (const m of all(root, (x) => has(x, "modal-overlay") && x.attrs.id)) modals[m.attrs.id] = m;
  const ctx = { from, modals, lab: opts.lab || null, full: !!opts.full };
  const main = first(root, (x) => x.tag === "main") || root;
  const lede = first(main, (x) => has(x, "lede"));
  const h1 = lede && first(lede, (x) => x.tag === "h1");
  const metaSpans = lede ? first(lede, (x) => has(x, "meta")).children.filter((x) => x.tag === "span") : [];
  const coreMeta = all(main, (x) => has(x, "core30-meta"));
  const summary = lede && first(lede, (x) => has(x, "summary"));

  // reading order: part briefs and steps, as they come
  const seq = [];
  let last = null;
  (function walk(n, inOpt) {
    for (const c of n.children || []) {
      if (!c.tag) continue;
      // Week 4 on: a required practice between steps belongs to the step before it
      if (has(c, "lesson-activity-host") && seq.length && seq[seq.length - 1].kind === "step") {
        seq[seq.length - 1].html += clean([c], ctx);
        continue;
      }
      // Week 3 on: a section.source-bridge is a short required brief between steps (a comparison, a lab, a milestone)
      // Week 3 on: the learner's own-project step (section.project-last) comes after the day's checks, as the last step
      if (c.tag === "section" && has(c, "project-last")) {
        const h = first(c, (x) => x.tag === "h2");
        last = { h: h ? clean(h.children, ctx) : "Now on your project", fig: (+(c.attrs["data-diagram"] || 0)) + "." + (+(c.attrs["data-step"] || 0)),
          html: clean(c.children.filter((x) => x !== h && !(x.tag && has(x, "tag"))), ctx) };
        continue;
      }
      if (c.tag === "section" && has(c, "source-bridge")) {
        const h = first(c, (x) => x.tag === "h2");
        const tagEl = first(c, (x) => has(x, "tag"));
        seq.push({ kind: "bridge", id: (c.attrs["aria-labelledby"] || "").replace(/[^a-z0-9-]/gi, ""), tag: tagEl ? textOf(tagEl).replace(/\s+/g, " ").trim() : "",
          h: h ? clean(h.children, ctx) : "", html: clean(c.children.filter((x) => x !== h), ctx) });
      } else if (has(c, "w1-core-brief")) {
        const h = first(c, (x) => x.tag === "h2");
        seq.push({ kind: "brief", h: h ? clean(h.children, ctx) : "", html: clean(c.children.filter((x) => x !== h), ctx) });
      } else if (has(c, "lesson-activity-host") || c.tag === "figure" && has(c, "fde-diagram")) {
        // a practice or figure between two steps belongs to the step before it
        const last = seq.filter((x) => x.kind === "step").pop();
        if (last) last.html += clean([c], ctx);
      } else if (opts.depthSteps && c.tag === "details" && has(c, "deep") && c.attrs["data-step"] === undefined && seq.some((x) => x.kind === "step")) {
        // opts.depthSteps (Week 5): optional depth blocks after the steps, outside any step, each become a "Go deeper"
        // step on the last part. Off by default, so earlier weeks' pages stay as they were built.
        const last = seq.filter((x) => x.kind === "step").pop();
        const sum = c.children.find((x) => x.tag === "summary");
        seq.push({ kind: "step", part: last.part, step: last.step, optional: true, extra: false, tag: "",
          h: sum ? SUMMARY_TRIM(clean(sum.children, ctx)).replace(/\s*·\s*optional depth\s*$/i, "") : "Go deeper",
          html: clean(c.children.filter((x) => x !== sum), ctx) });
      } else if (has(c, "step") && c.attrs["data-step"] !== undefined) {
        const sum = c.tag === "details" ? c.children.find((x) => x.tag === "summary") : null;
        const tagEl = first(c, (x) => has(x, "tag"));
        const h2 = first(c, (x) => x.tag === "h2");
        const body = (sum ? c.children.filter((x) => x !== sum) : c.children);
        const strip = (nodes) => nodes.map((x) => x.tag && has(x, "w1-optional-body") ? { tag: "div", attrs: {}, children: x.children.filter((y) => y !== h2) } : x).filter((x) => x !== h2);
        seq.push({
          kind: "step", node: c, part: +(c.attrs["data-diagram"] || 0), step: +c.attrs["data-step"],
          optional: has(c, "deep") || has(c, "w1-optional") || !!inOpt, extra: has(c, "extra"),
          tag: tagEl ? textOf(tagEl).trim() : "", h: h2 ? clean(h2.children, ctx) : (sum ? SUMMARY_TRIM(clean(sum.children, ctx)) : ""),
          html: clean(strip(body), ctx),
        });
      } else walk(c, inOpt || (opts.optionalDepth && c.tag === "details" && has(c, "deep") && c.attrs["data-core"] === "optional"));
    }
  })(main, false);

  const goals = modals["goals-modal"];
  const listItems = (sel) => goals ? all(goals, sel).flatMap((ul) => ul.children.filter((x) => x.tag === "li").map((li) => clean(li.children, ctx))) : [];
  const deepDives = Object.keys(modals).filter((k) => /^deep-modal/.test(k)).map((k) => {
    const m = modals[k], h = first(m, (x) => x.tag === "h2"), sub = first(m, (x) => has(x, "quiz-sub"));
    const card = first(m, (x) => has(x, "modal-card")) || m;
    return { title: h ? clean(h.children, ctx).replace(/^Deep dive:\s*/i, "") : "Deep dive", meta: sub ? textOf(sub).trim() : "",
      html: clean(card.children.filter((x) => x !== h && x !== sub), ctx) };
  });

  // Week 2 on: the project's step for the day (aside.project-progress) and the milestone close (section.project-closure)
  const prog = first(main, (x) => has(x, "project-progress"));
  const progB = prog && first(prog, (x) => x.tag === "b");
  let progress = prog ? { label: progB ? textOf(progB).replace(/\s+/g, " ").trim() : "Project progress",
    html: clean(prog.children.filter((x) => x !== progB), ctx) } : null;
  // Week 5: the project line is p.project-context in the lede, led by a <strong>
  const pctx = !prog && lede && first(lede, (x) => has(x, "project-context"));
  if (pctx) {
    const lead = first(pctx, (x) => x.tag === "strong" || x.tag === "b");
    progress = { label: lead ? textOf(lead).replace(/\s+/g, " ").replace(/\.\s*$/, "").trim() : "Project",
      html: "<p>" + clean(pctx.children.filter((x) => x !== lead), ctx) + "</p>" };
  }
  // A one-day note from the trainer (aside.day-note in the lede, led by a <b> label), shown on the start card above the project line
  const dn = first(main, (x) => has(x, "day-note"));
  const dnB = dn && first(dn, (x) => x.tag === "b");
  const dayNote = dn ? { label: dnB ? textOf(dnB).replace(/\s+/g, " ").trim() : "Today", html: clean(dn.children.filter((x) => x !== dnB), ctx) } : null;
  const closures = all(main, (x) => has(x, "project-closure")).map((c) => {
    const h = first(c, (x) => x.tag === "h2");
    return { h: h ? clean(h.children, ctx) : "Milestone", html: clean(c.children.filter((x) => x !== h), ctx) };
  });

  // Week 3 on: a note for one cohort only (aside.cohort-note[data-cohort-note], hidden until next/cohort-note.js shows it)
  const cn = first(main, (x) => x.tag === "aside" && has(x, "cohort-note") && /^[0-9A-Za-z-]{1,20}$/.test(x.attrs["data-cohort-note"] || ""));
  const cohortNote = cn ? '<aside class="cohort-note" data-cohort-note="' + escAttr(cn.attrs["data-cohort-note"]) + '" hidden>' + clean(cn.children, ctx) + "</aside>" : "";
  // Week 3 on: the day's cloud cert step (section.cert-step): a short intro, then one block per cloud
  // (div[data-cert-cloud]) naming the exam task, today's link to it, the exam-style check (data-q, a cloud question of
  // window.QUIZ) and what today didn't teach (p.cert-gap)
  const cs = first(main, (x) => x.tag === "section" && has(x, "cert-step"));
  let cert = null;
  if (cs) {
    const h = first(cs, (x) => x.tag === "h2");
    const panes = all(cs, (x) => /^(aws|gcp)$/.test(x.attrs["data-cert-cloud"] || ""));
    cert = { h: h ? clean(h.children, ctx) : "Your cloud cert",
      intro: clean(cs.children.filter((x) => x.tag === "p"), ctx),
      panes: panes.map((p) => {
        const ph = first(p, (x) => x.tag === "h3"), tg = ph && first(ph, (x) => has(x, "cloud-tag"));
        const gap = first(p, (x) => has(x, "cert-gap"));
        return { cloud: p.attrs["data-cert-cloud"], q: +p.attrs["data-q"], tag: tg ? textOf(tg).trim() : p.attrs["data-cert-cloud"].toUpperCase(),
          h: ph ? clean(ph.children.filter((x) => x !== tg), ctx) : "", intro: clean(p.children.filter((x) => x.tag === "p" && x !== gap), ctx),
          gap: gap ? "<p>" + clean(gap.children, ctx) + "</p>" : "" };
      }) };
  }
  let diagrams = runData(html, "DIAGRAMS", html);
  if (!diagrams) { const one = runData(html, "DIAGRAM", html); diagrams = one ? [one] : (opts.diagrams || []); }
  return {
    title: h1 ? textOf(h1).replace(/\s+/g, " ").trim() : "",
    subtitle: metaSpans[1] ? textOf(metaSpans[1]).trim() : "",
    summary: summary ? clean(summary.children, ctx) : "",
    coreMeta: coreMeta.map((s) => ({ cloud: s.attrs["data-cloud"] || "", words: +(s.attrs["data-core-words"] || 0), text: textOf(s).replace(/\s+/g, " ").trim() })),
    seq, article: first(main, (x) => has(x, "reading-col")),
    goals: listItems((x) => has(x, "goals-list")),
    deliverable: listItems((x) => has(x, "deliv-list")),
    deepDives, progress, dayNote, closures, last, cohortNote, cert,
    quiz: runData(html, "QUIZ", html) || opts.quiz || null,
    sources: sources(html, from),
    diagrams: diagrams.filter((d) => !/check your understanding/i.test(d.title || "")),
  };
}


/* A "Go deeper" block opens in place under the chapter it belongs to (Charles, Dec 3): it is written into the end of
   its parent chapter's section as a <details class="deep-dive">, never as a step of its own. html must end with the
   parent's </section>; the first deep dive opens a "Go deeper, optional" list, later ones join it. */
function addDeepDive(html, d) {
  const END = "</section>", LIST_END = "</div></section>";
  if (!html.endsWith(END)) throw new Error("a deep dive (" + d.id + ") has no chapter before it");
  const dd = '<details class="deep-dive" id="' + d.id + '" data-fig="' + d.fig + '"><summary><span class="dd-t">' + d.title +
    '</span><span class="dd-m">' + (d.kind || "Go deeper") + ', <span class="num">about ' + d.mins + " min</span></span></summary>" +
    '<div class="dd-body"><div class="prose">' + d.body + "</div>" + (d.extra || "") + "</div></details>";
  const last = html.slice(html.lastIndexOf("<section "));
  if (last.includes('<div class="deeper">')) return html.slice(0, -LIST_END.length) + dd + LIST_END;
  return html.slice(0, -END.length) + '<div class="deeper"><h3 class="deeper-h">Go deeper, optional</h3>' + dd + "</div>" + END;
}

/* ---------- one click to go deeper (Charles, Dec 3, 5:10 PM) ----------
   "If they want a deeper dive, it should be a single click and then it gives them the information to dive into."
   For a rewritten day, each chapter ends with at most ONE expander: a single "Go deeper" that opens in place and
   holds everything optional for that chapter. oneClick(html) rewrites the built steps to that shape:
   - the chapter's deep dives become topics of one details.deep-dive (a heading per topic, ids kept on the headings,
     so a link to a topic still lands and opens it);
   - a collapsed block inside the chapter's text (a Deeper practice, a production code sample) moves into that Go
     deeper as a topic of its own, shown open;
   - a block that was collapsed inside a deep dive is shown open there too (no expander inside an expander).
   Answer reveals (details.reveal, details.ix-cloud-answer) are part of an exercise, not a way to go deeper, and stay. */
function serialize(n) {
  if (n.text !== undefined) return n.text;
  if (n.tag === "#root") return n.children.map(serialize).join("");
  const at = Object.keys(n.attrs).map((k) => n.attrs[k] === "" && /^(data-path|hidden|open|controls|playsinline|autofocus|checked|disabled)$/.test(k) ? " " + k : " " + k + '="' + escAttr(n.attrs[k]) + '"').join("");
  if (VOID.has(n.tag)) return "<" + n.tag + at + ">";
  return "<" + n.tag + at + ">" + n.children.map(serialize).join("") + "</" + n.tag + ">";
}
const isReveal = (n) => has(n, "reveal") || has(n, "ix-cloud-answer");
const isExpander = (n) => n.tag === "details" && !isReveal(n);
function parentOf(root, node) {
  for (const c of root.children || []) { if (c === node) return root; const p = c.tag && parentOf(c, node); if (p) return p; }
  return null;
}
// a collapsed block shown open: its summary becomes a small heading
function opened(d, level) {
  const sum = d.children.find((x) => x.tag === "summary");
  const body = d.children.filter((x) => x !== sum);
  const inner = body.length === 1 && body[0].tag === "div" && (has(body[0], "more-body") || has(body[0], "dd-body")) ? body[0].children : body;
  return { tag: "div", attrs: { class: "dd-inset" + (has(d, "code-more") ? " dd-code" : "") }, children:
    (sum ? [{ tag: "h" + level, attrs: { class: "dd-inset-h" }, children: sum.children }] : []).concat(inner) };
}
function flattenInside(n) {
  for (let i = 0; i < (n.children || []).length; i++) {
    const c = n.children[i];
    if (!c.tag) continue;
    if (isExpander(c)) { n.children[i] = opened(c, 4); flattenInside(n.children[i]); } else flattenInside(c);
  }
}
const MINS = (t) => Math.max(1, Math.round(t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length / require("./core30-minutes.json").wordsPerMinute));
/* a day is rewritten for the new design when it has a note in next/tools/rewritten/ (see content-check.cjs) */
const isRewritten = (id) => require("fs").existsSync(path.join(__dirname, "rewritten", id + ".md"));
// Practice out of Go deeper (Charles, Dec 9): each interactive in a chapter's deep dive moves to its own step right after
// that chapter, so Next walks to it. The step is not a chapter: no core class, no data-core, so the stepper and the
// chapter count stay as they are. A topic that was only the practice moves whole; otherwise the interactive moves with
// the short line that sets it up, and the reading stays in Go deeper.
const IX = new Set([...DEMOS, ...RAG_DEMOS]);
const isIx = (n) => n.tag === "div" && IX.has(cls(n)[0]);
const IX_H = { "ix-predict": "Make the call", "ix-spot": "Spot the problem", "ix-cost": "Run the cost math", "ix-retry": "Run the retry simulator",
  "ix-temp": "Turn the temperature dial", "ix-chunk": "Try the chunk sizes", "ix-sim": "Compare the similarity scores", "ix-retrieve": "Run the retrieval",
  "ix-dims": "Drag the dimension dial", "ix-precision": "Check the ranking precision", "ix-faith": "Check the answer against its sources", "ix-ragas": "Score the answer" };
const words = (t) => t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
const LEAD = /\b(try|run|make your call|test yourself|yourself|simulator|feel how|drag|compare|inspect|read this)\b/i;
function takePractice(t) {
  const isPractice = /^\s*(deeper )?practice\b/i.test(textOf({ children: t.title })) || /^practice-/.test(t.id || "");
  const box = { children: t.body };
  const ix = all(box, isIx);
  if (!ix.length) return null;
  // the whole topic when it was only the practice
  const other = words(textOf(box)) - ix.reduce((a, d) => a + words(textOf(d)), 0);
  if (isPractice || other < 30) {
    return { whole: true, nodes: t.body, ix };
  }
  const moved = [];
  for (const d of ix) {
    const par = parentOf(box, d), kids = par.children, i = kids.indexOf(d);
    let j = i - 1; while (j >= 0 && isBlank(kids[j])) j--;
    const prev = j >= 0 ? kids[j] : null;
    let lead = prev && prev.tag === "p" && words(textOf(prev)) <= 35 && LEAD.test(textOf(prev)) ? prev : null;
    if (lead) kids.splice(kids.indexOf(lead), 1);
    else if (prev && prev.tag === "p" && /:\s*$/.test(textOf(prev))) {
      // a long paragraph that ends by introducing the practice: its last sentence goes with the practice
      const tail = prev.children[prev.children.length - 1];
      const m = tail && tail.text !== undefined && tail.text.match(/^([\s\S]*[.!?])\s+([^.!?]+:\s*)$/);
      if (m) { tail.text = m[1]; lead = { tag: "p", attrs: {}, children: [{ text: m[2].trim() }] }; }
      else if (tail && tail.text !== undefined) tail.text = tail.text.replace(/:\s*$/, ".");
    }
    kids.splice(kids.indexOf(d), 1);
    if (lead) moved.push(lead);
    moved.push(d);
  }
  return { whole: false, nodes: [{ tag: "div", attrs: { class: "prose" }, children: moved }], ix };
}
function practiceStep(sec, taken, fig) {
  const one = taken.length === 1 && taken[0].whole ? taken[0] : null;
  let h = one ? serialize({ tag: "#root", children: one.title }).trim().replace(/^\s*(deeper )?practice:\s*/i, "") : "";
  if (h) h = h.charAt(0).toUpperCase() + h.slice(1);
  else h = [...new Set(taken.flatMap((t) => t.ix.map((d) => IX_H[cls(d)[0]] || "Try it")))].map((x, k) => k ? x.charAt(0).toLowerCase() + x.slice(1) : x).join(", then ");
  const id = one && one.id ? one.id : sec.attrs.id + "-try";
  const own = !!one;
  const mins = Math.max(1, taken.reduce((a, t) => a + (t.whole ? t.mins || 1 : 1), 0));
  const body = taken.flatMap((t) => t.nodes).map(serialize).join("");
  const html = '<section class="step try" id="' + escAttr(id) + '" data-zone="' + escAttr(sec.attrs["data-zone"] || "") + '"' +
    (fig ? ' data-fig="' + escAttr(fig) + '"' : "") + ' data-path aria-labelledby="' + escAttr(id) + '-h">' +
    '<h2 id="' + escAttr(id) + '-h" class="step-h"' + (own ? "" : ' data-generic=""') + ">" + h + "</h2>" +
    '<p class="step-sub">Practice for this chapter, <span class="num">about ' + mins + " min</span>.</p>" + body + "</section>";
  return parse(html).children[0];
}
/* deeperFig: chapter id -> the drawing's step for that chapter's Go deeper and practice, for a chapter whose topics go past the
   first topic's step. Without it the Go deeper opens on its first topic's step and the practice keeps the chapter's. */
function oneClick(html, deeperFig = {}) {
  const root = parse(html), figured = new Set();
  for (const sec of all(root, (x) => x.tag === "section" && has(x, "step"))) {
    const deeper = sec.children.find((x) => x.tag === "div" && has(x, "deeper"));
    const dds = deeper ? deeper.children.filter((x) => x.tag === "details" && has(x, "deep-dive")) : [];
    // collapsed blocks in the chapter's own text, outside the Go deeper
    const lifted = has(sec, "core") ? all({ children: sec.children.filter((x) => x !== deeper) }, isExpander).filter((d) =>
      !all({ children: sec.children.filter((x) => x !== deeper) }, isExpander).some((o) => o !== d && all(o, (y) => y === d).length)) : [];
    if (!dds.length && !lifted.length) continue;
    const ownFig = deeperFig[sec.attrs.id];
    if (ownFig) figured.add(sec.attrs.id);
    const topics = dds.map((d) => {
      const sum = d.children.find((x) => x.tag === "summary");
      const t = sum && first(sum, (x) => has(x, "dd-t"));
      const m = sum && first(sum, (x) => has(x, "dd-m"));
      const body = d.children.find((x) => has(x, "dd-body"));
      return { id: d.attrs.id, fig: d.attrs["data-fig"], title: t ? t.children : [], kind: m && /^\s*Reference/.test(textOf(m)) ? "Reference" : "Go deeper",
        mins: m ? +(textOf(m).match(/about (\d+) min/) || [0, 1])[1] : 1, body: body ? body.children : [] };
    });
    for (const d of lifted) {
      const par = parentOf(sec, d);
      par.children.splice(par.children.indexOf(d), 1);
      const o = opened(d, 4);
      const head = o.children[0] && o.children[0].tag === "h4" ? o.children.shift() : null;
      topics.push({ id: "", fig: "", title: head ? head.children : [{ text: "More" }], kind: "Go deeper",
        mins: MINS(textOf(o)), body: [{ tag: "div", attrs: { class: "prose" + (has(d, "code-more") ? " dd-code" : "") }, children: o.children }] });
    }
    // practice out of Go deeper, into its own step after the chapter (core chapters only)
    const taken = [];
    if (has(sec, "core")) for (let k = 0; k < topics.length; k++) {
      const t = topics[k], got = takePractice(t);
      if (!got) continue;
      taken.push(Object.assign({ title: t.title, id: t.id, mins: t.mins }, got));
      if (got.whole) { topics.splice(k, 1); k--; }
    }
    if (taken.length) {
      const par = parentOf(root, sec);
      par.children.splice(par.children.indexOf(sec) + 1, 0, practiceStep(sec, taken, ownFig || sec.attrs["data-fig"]));
    }
    if (!topics.length) { if (deeper) sec.children.splice(sec.children.indexOf(deeper), 1); continue; }
    for (const t of topics) t.body.forEach((b) => b.tag && flattenInside(b));
    const many = topics.length > 1;
    const head = topics.map((t) => serialize({ tag: "#root", children: t.title }).trim()).join(' <span class="dd-sep" aria-hidden="true">·</span> ');
    const mins = topics.reduce((a, t) => a + (t.mins || 1), 0);
    const kind = topics.every((t) => t.kind === "Reference") ? "Reference" : "Go deeper";
    const firstWithId = topics.find((t) => t.id) || topics[0];
    const body = topics.map((t, k) => (many ? '<h3 class="dd-sub"' + (t.id && t !== firstWithId ? ' id="' + escAttr(t.id) + '"' : "") + ">" +
      serialize({ tag: "#root", children: t.title }).trim() + "</h3>" : "") + t.body.map(serialize).join("")).join("");
    const one = '<div class="deeper"><h3 class="deeper-h">Go deeper, optional</h3><details class="deep-dive" id="' +
      escAttr(firstWithId.id || sec.attrs.id + "-deeper") + '" data-fig="' + escAttr(ownFig || firstWithId.fig || sec.attrs["data-fig"] || "") + '"><summary><span class="dd-t">' + head +
      '</span><span class="dd-m">' + kind + (many ? ", " + topics.length + " topics" : "") + ', <span class="num">about ' + mins + " min</span></span></summary>" +
      '<div class="dd-body">' + body + "</div></details></div>";
    const node = parse(one).children[0];
    if (deeper) sec.children[sec.children.indexOf(deeper)] = node; else sec.children.push(node);
  }
  for (const id of Object.keys(deeperFig)) if (!figured.has(id)) throw new Error("deeperFig names chapter " + id + ", which has no Go deeper");
  // a generic practice heading ("Make the call") used twice in a day takes its chapter's title, so every heading stays its own
  const gen = all(root, (x) => x.tag === "h2" && x.attrs["data-generic"] !== undefined);
  const said = gen.map(textOf);
  for (const h of gen) {
    const same = said.filter((t) => t === said[gen.indexOf(h)]);
    const sec = parentOf(root, h), secs = parentOf(root, sec).children.filter((x) => x.tag === "section");
    const ch = secs[secs.indexOf(sec) - 1], chH = ch && first(ch, (x) => x.tag === "h2" && has(x, "step-h"));
    if (same.length > 1 && chH) h.children = h.children.concat([{ text: ": " }], chH.children);
  }
  for (const h of gen) delete h.attrs["data-generic"];
  return serialize(root);
}

/* A flow with two levels names them in its runs ("Simple: ", "Advanced, optional: "). The board shows a card for each and
   folds any other run under "More runs", so the sentence says which to start with and where the rest are. An advanced run
   where nothing goes wrong says what it shows instead (shows). isLevel is the pattern lesson-board.js draws its cards by. */
const isLevel = (s) => /^([^:,]+)(?:, ([^:]+))?: (.+)$/.test(s.name);
const advanced = (spec) => spec.scenarios.find((s) => /^Advanced, optional: /.test(s.name));
const hasLevels = (spec) => /^Simple: /.test((spec.scenarios[0] || {}).name || "") && !!advanced(spec);
const levelsHow = (spec) => "It has two levels. Start with <b>Simple</b>, the usual path. <b>Advanced</b> is optional and shows " +
  (advanced(spec).shows || "what happens when something goes wrong") + ". Pick one on the flow, then step through it." +
  (spec.scenarios.every(isLevel) ? "" : " <b>More runs</b> has the rest.");

module.exports = { isDemo: isIx, isLevel, hasLevels, levelsHow, entityLeaks, isRewritten, oneClick, serialize, addDeepDive, sources, parse, all, first, has, textOf, plain, decode, escText, escAttr, xf, clean, inlineClean, readLesson };
