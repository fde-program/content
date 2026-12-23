/* qc-export-core.js: turns a week's lesson pages into one Markdown file for a QC auditor (owner, Dec 18: "Let's make
   their week report to extract be a MD output too to ease with claude code on what happens. Also, given the content
   now include client briefs on the weekly reports, the work they do can be counted, but dont include client
   specifics. This may poison the context of their QC and ask about specific client details rather than come up
   with their own scenarios and focus on tech & impl").
   Used by next/qc-export.js in the browser and by tests/qc-export.test.cjs in node, so both run the same code.

   What goes in: each day's title, goals, the Core chapters and optional deeper reads (headings, prose, lists,
   code, cloud-cert notes) and the check questions with their options. What stays out:
   - which option is right, feedback, hints and model answers (nothing in data-* attributes is read);
   - interactive widgets, the visualizer board, videos, images, buttons and navigation;
   - the day's client project step, the client ask line, cohort notes and the "Serves your project" note;
   - client specifics anywhere else: any paragraph, list item, table or heading that names a client, a client's
     person or a record id is left out; inside code, names and ids are swapped for neutral stand-ins.
   Client and people names come from three places: the names already public on the site (BASE_TERMS), the
   client data files (window.CLIENT, window.CLIENT_LEAD), and proper names found in each day's own client
   blocks, so a new week's client and lead are caught without editing this file.
   A last pass checks the finished text and replaces anything that still matches. */
(function (root) {
  "use strict";

  // Names already public on the site's open weeks. Add a week's practice client here when it ships if its
  // lesson pages don't name it in the project step (the harvest below covers the usual case).
  var BASE_TERMS = ["Juniper Vale", "Juniper", "JVM", "Morrowfield", "Lakeside", "Dana",
    "Whitfield", "Marcus Ibarra", "Ibarra", "Kwame", "Luis"];
  // Record ids like LK-P-2041, JVM-HO-22118, BW-S-3102, INS-501.
  var ID_RE = /\b[A-Z]{2,5}(?:-[A-Z]{1,3})?-\d{2,6}\b/g;
  // Words that look like names but are tech, days or ordinary sentence starts; never treated as client terms.
  var STOP = ("A An And As At Before But By Claude Client Code Codex Core Day Each Email Every For From GitHub " +
    "Google Cloud AWS If In It LangChain LangGraph Monday Tuesday Wednesday Thursday Friday Saturday Sunday " +
    "Now On Once One Project Python Read Repo Repository Run So Ticket Tickets The Then This Today Use Week " +
    "Weeks When With Write You Your Pull Request PR Anthropic ChatAnthropic Bedrock Gemini Haiku Sonnet Opus " +
    "Fable Postgres Docker Langfuse Paste Bring Build Get Post Fix Record List Name Draft Send Open Ask Show " +
    "Lead Leads Client's Before After Using Over Under Into Out Up Done Wrap Next Starter Spec Stories " +
    "Acceptance Criteria Given Then Day's Week's Here What Which Who Why How Not No Yes Make Keep Add Check " +
    "Jan Feb Mar Apr Jun Jul Aug Sep Sept Oct Nov Dec December January February March April May June July August September October November Solo Team Mutual Desk Loss").split(" ");

  var VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, source: 1,
    track: 1, wbr: 1 };

  var ENT = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", rsquo: "\u2019", lsquo: "\u2018",
    rdquo: "\u201d", ldquo: "\u201c", mdash: "\u2014", ndash: "\u2013", hellip: "\u2026", bull: "\u2022",
    middot: "\u00b7", times: "\u00d7", rarr: "\u2192", larr: "\u2190", le: "\u2264", ge: "\u2265", copy: "\u00a9",
    eacute: "\u00e9", aacute: "\u00e1", iacute: "\u00ed", oacute: "\u00f3", uacute: "\u00fa", ntilde: "\u00f1",
    minus: "\u2212", deg: "\u00b0", hairsp: "\u200a", thinsp: "\u2009", zwj: "", shy: "" };
  function decode(s) {
    return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (m, e) {
      if (e[0] === "#") {
        var n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return isNaN(n) ? m : String.fromCodePoint(n);
      }
      var k = e.toLowerCase();
      return Object.prototype.hasOwnProperty.call(ENT, k) ? ENT[k] : m;
    });
  }

  // A small HTML parser: enough for the site's own generated lesson pages. Returns { tag, attrs, kids } nodes
  // and text strings.
  function parse(html) {
    var rootNode = { tag: "#root", attrs: {}, kids: [] }, stack = [rootNode], re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>\/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"'=]+))?)*)\s*(\/?)>|([^<]+)|</g, m;
    function top() { return stack[stack.length - 1]; }
    while ((m = re.exec(html))) {
      if (m[0].slice(0, 4) === "<!--") continue;
      if (m[5] !== undefined) { top().kids.push(decode(m[5])); continue; }
      if (!m[2]) { top().kids.push("<"); continue; }
      var tag = m[2].toLowerCase();
      if (m[1]) {
        for (var i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; }
        continue;
      }
      var attrs = {}, ar = /([^\s=>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g, a;
      while ((a = ar.exec(m[3] || ""))) attrs[a[1].toLowerCase()] = decode(a[2] != null ? a[2] : a[3] != null ? a[3] : a[4] != null ? a[4] : "");
      var node = { tag: tag, attrs: attrs, kids: [] };
      top().kids.push(node);
      if (tag === "script" || tag === "style") {
        var end = html.toLowerCase().indexOf("</" + tag, re.lastIndex);
        if (end < 0) end = html.length;
        re.lastIndex = html.indexOf(">", end) + 1 || html.length;
        continue;
      }
      if (!VOID[tag] && !m[4]) stack.push(node);
    }
    return rootNode;
  }

  function cls(n) { return " " + ((n && n.attrs && n.attrs["class"]) || "") + " "; }
  function has(n, c) { return cls(n).indexOf(" " + c + " ") >= 0; }
  function text(n) {
    if (typeof n === "string") return n;
    if (!n || n.tag === "script" || n.tag === "style" || n.tag === "svg") return "";
    if (n.tag === "br") return "\n";
    return n.kids.map(text).join("");
  }
  function find(n, pred, out) {
    out = out || [];
    if (typeof n === "string" || !n) return out;
    if (pred(n)) out.push(n);
    n.kids.forEach(function (k) { find(k, pred, out); });
    return out;
  }
  function squash(s) { return String(s).replace(/[ \t\r\n\u00a0]+/g, " ").trim(); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  // ---- client terms ----
  function dataTerms(w) {
    var out = [];
    w = w || {};
    function addName(s) {
      if (!s) return;
      String(s).split(/[\u00b7,\u2014\u2013]| - /).forEach(function (part) {
        part = squash(part.replace(/\(.*?\)/g, ""));
        if (part && /[A-Z]/.test(part[0])) out.push(part);
      });
    }
    var C = w.CLIENT || {};
    Object.keys(C).forEach(function (k) {
      var c = C[k] || {};
      addName(c.label);
      if (c.persona) {
        var who = String(c.persona).split(/[,\u2014\u2013]/)[0];
        addName(who);
        who.split(/\s+/).forEach(function (p) { if (/^[A-Z][a-z]{2,}$/.test(p)) out.push(p); });
        addName(String(c.persona).split(/\u2014|\u2013/)[1]);
      }
      if (c.repo) out.push(String(c.repo).split("/").pop());
    });
    var P = (w.CLIENT_LEAD && w.CLIENT_LEAD.projects) || {};
    Object.keys(P).forEach(function (k) { addName(P[k] && P[k].label); out.push(k); });
    return out;
  }
  // Proper names found in the day's own client blocks (the ask line and the project step).
  // A word counts only if the page never uses it in lower case, so ordinary words that start a phrase
  // ("Model", "Remember") are not taken for names.
  function harvest(blocks, pageText) {
    var out = [], lower = {};
    String(pageText || "").replace(/\b[a-z][a-z\u00e0-\u00ff]+\b/g, function (w) { lower[w] = 1; return w; });
    function name(x) { return x.length >= 3 && STOP.indexOf(x) < 0 && !lower[x.toLowerCase()]; }
    var BLOCK = /^(p|li|ul|ol|h[1-6]|td|th|tr|div|section|aside|legend|label|pre|blockquote|dt|dd)$/;
    function lines(n) {
      if (typeof n === "string") return n;
      if (!n || n.tag === "script" || n.tag === "style" || n.tag === "svg" || has(n, "next")) return "";
      var inner = n.kids.map(lines).join("");
      return BLOCK.test(n.tag) ? "\n" + inner + "\n" : inner;
    }
    var segs = [];
    blocks.forEach(function (b) { String(lines(b)).split("\n").forEach(function (l) { l = squash(l); if (l) segs.push(l); }); });
    segs.forEach(function (t) {
      var re = /(?:^|[^\w])([A-Z][a-z\u00e0-\u00ff]+(?:[ \u00a0][A-Z][a-z\u00e0-\u00ff]+)*)(?![\w\u00e0-\u00ff-])(?:['\u2019]s)?/g, m;
      while ((m = re.exec(t))) {
        var w = m[1], before = t.slice(0, m.index + m[0].indexOf(m[1])).replace(/\s+$/, "");
        var starts = !before || /[.!?:\u201c"(]$/.test(before);
        w.split(" ").forEach(function (x, i) {
          if (i === 0 && starts) return;
          if (name(x)) out.push(x);
        });
        if (!starts && w.indexOf(" ") > 0 && w.split(" ").every(name)) out.push(w);
      }
    });
    return out;
  }
  function termList(list) {
    var seen = {}, out = [];
    list.forEach(function (t) {
      t = squash(t);
      if (!t || t.length < 3 || STOP.indexOf(t) >= 0) return;
      var k = t.toLowerCase();
      if (!seen[k]) { seen[k] = 1; out.push(t); }
    });
    return out.sort(function (a, b) { return b.length - a.length; });
  }
  function termRe(terms) {
    if (!terms.length) return null;
    return new RegExp("(^|[^\\w])(" + terms.map(escRe).join("|") + ")(?=$|[^\\w])", "i");
  }
  // Id prefixes inside patterns, like ^LK-P-\d{4}$ in a validator.
  var PREFIX_RE = /\b[A-Z]{2,5}(?:-[A-Z]{1,3})?-(?=\\d|\[0-9)/g;
  function hasId(s) { ID_RE.lastIndex = 0; PREFIX_RE.lastIndex = 0; return ID_RE.test(s) || PREFIX_RE.test(s); }
  function names(s, re) { return !!(re && re.test(s)); }
  function mentions(s, re) { return names(s, re) || hasId(s); }
  function noIds(s) { return String(s).replace(ID_RE, "EXAMPLE-ID").replace(PREFIX_RE, "EXAMPLE-"); }

  // ---- Markdown ----
  var SKIP_CLASS = ["js-only", "hint", "fb", "why", "q-n", "board-step", "stepper", "mode-bar", "lede-ask",
    "lede-where", "cohort-note", "mindset", "intro", "plays-wrap", "next", "dd-pool", "dd-targets", "dd-chip",
    "dd-drop", "dd-slot", "dd-empty", "match-q", "reveal", "reveal-body", "model-a", "step-kicker", "dd-m",
    "code-foot", "sr-only", "icon-btn", "draft-note", "board-slot", "board-wait", "legend", "legend-fails",
    "more-meta", "step-m"];
  var SKIP_TAG = { svg: 1, button: 1, input: 1, img: 1, video: 1, audio: 1, iframe: 1, canvas: 1, script: 1,
    style: 1, nav: 1, form: 1, select: 1, textarea: 1, noscript: 1 };
  function skipNode(n) {
    if (SKIP_TAG[n.tag]) return true;
    if (n.attrs.hidden != null || n.attrs["aria-hidden"] === "true") return true;
    if (n.attrs.id === "project" || n.attrs.id === "draft-note") return true;
    if (n.tag === "figure") return true;
    for (var i = 0; i < SKIP_CLASS.length; i++) if (has(n, SKIP_CLASS[i])) return true;
    if (has(n, "ix-predict") || has(n, "ix-spot") || /(^| )ix-/.test(n.attrs["class"] || "")) return true;
    return false;
  }

  function inline(n) {
    if (typeof n === "string") return n.replace(/[ \t\r\n]+/g, " ");
    if (skipNode(n)) return "";
    var inner = n.kids.map(inline).join("");
    if (has(n, "cloud-tag")) return inner.trim() + ", ";
    switch (n.tag) {
      case "strong": case "b": return inner.trim() ? "**" + inner.trim() + "**" : "";
      case "em": case "i": return inner.trim() ? "*" + inner.trim() + "*" : "";
      case "code": return "`" + text(n).replace(/`/g, "'") + "`";
      case "br": return "  \n";
      case "a":
        var href = n.attrs.href || "";
        if (/^https?:\/\//.test(href) && inner.trim()) return "[" + inner.trim() + "](" + href + ")";
        return inner;
      default: return inner;
    }
  }

  function Ctx(re, stats) { this.re = re; this.stats = stats; }
  // Prose: left out if it names a client or a person; ids alone are swapped for EXAMPLE-ID. Tables of records
  // (anything with an id) are scenario data, so a table goes if it has either.
  Ctx.prototype.keep = function (s, kind) {
    var cut = kind === "tables" ? mentions(s, this.re) : names(s, this.re);
    if (cut) { this.stats[kind || "blocks"]++; return false; }
    if (hasId(s)) this.stats.ids++;
    return true;
  };
  Ctx.prototype.neutral = function (s, code) {
    var self = this;
    var out = noIds(s);
    if (self.re) {
      var g = new RegExp(self.re.source, "gi");
      out = out.replace(g, function (m, pre, name) {
        if (!code) return pre + "the client";
        return pre + (/^[A-Z]/.test(name) ? "Example" : "example");
      });
    }
    return out;
  };

  function blocks(n, ctx, out, depth) {
    if (typeof n === "string") { if (n.trim()) out.push({ p: squash(n) }); return; }
    if (skipNode(n)) return;
    var t = n.tag;
    if (/^h[1-6]$/.test(t)) {
      var h = squash(n.kids.map(inline).join(""));
      if (!h) return;
      if (mentions(h, ctx.re)) { ctx.stats.headings++; h = squash(ctx.neutral(h)); }
      out.push({ h: Math.min(6, Number(t[1]) + depth), t: h });
      return;
    }
    if (t === "p") {
      var p = squash(n.kids.map(inline).join(""));
      if (/^(Try it before you read on|Practice for this chapter)/.test(p)) return;
      if (p && ctx.keep(p)) out.push({ p: p });
      return;
    }
    if (t === "ul" || t === "ol") {
      var items = [];
      n.kids.forEach(function (li) {
        if (typeof li === "string" || li.tag !== "li" || skipNode(li)) return;
        var s = squash(li.kids.map(inline).join(""));
        if (s && ctx.keep(s)) items.push(s);
      });
      if (items.length) out.push({ list: items, ordered: t === "ol" });
      return;
    }
    if (t === "pre") {
      var code = text(n).replace(/^\n+|\s+$/g, "");
      var lang = (n.attrs["data-lang"] || "").replace(/[^\w-]/g, "");
      if (mentions(code, ctx.re)) { ctx.stats.code++; code = ctx.neutral(code, true); }
      out.push({ code: code, lang: lang });
      return;
    }
    if (t === "table") {
      var whole = squash(text(n));
      if (!ctx.keep(whole, "tables")) return;
      var rows = find(n, function (x) { return x.tag === "tr"; }).map(function (tr) {
        return tr.kids.filter(function (c) { return c.tag === "td" || c.tag === "th"; })
          .map(function (c) { return squash(c.kids.map(inline).join("")).replace(/\\/g, "\\\\").replace(/\|/g, "\\|"); });
      }).filter(function (r) { return r.length; });
      if (rows.length) out.push({ table: rows });
      return;
    }
    if (t === "fieldset" && has(n, "q")) {
      var leg = find(n, function (x) { return x.tag === "legend"; })[0];
      var stem = leg ? squash(leg.kids.map(inline).join("")) : "";
      var opts = find(n, function (x) { return has(x, "opt"); }).map(function (o) {
        var span = o.kids.filter(function (c) { return c.tag === "span" && !has(c, "why"); })[0];
        return squash(span ? span.kids.map(inline).join("") : inline(o));
      }).filter(Boolean);
      var all = stem + " " + opts.join(" ");
      if (stem && ctx.keep(all, "checks")) out.push({ check: stem, opts: opts });
      return;
    }
    if (t === "details") {
      var sum = n.kids.filter(function (c) { return c.tag === "summary"; })[0];
      var title = sum ? squash(find(sum, function (x) { return has(x, "dd-t"); }).map(text).join("") || text(sum)) : "";
      if (title) {
        if (mentions(title, ctx.re)) { ctx.stats.headings++; title = squash(ctx.neutral(title)); }
        out.push({ h: Math.min(6, 4 + depth), t: "Go deeper: " + title });
      }
      n.kids.forEach(function (k) { if (k.tag !== "summary") blocks(k, ctx, out, depth); });
      return;
    }
    if (t === "summary") return;
    n.kids.forEach(function (k) { blocks(k, ctx, out, depth); });
  }

  // A heading with nothing under it (its chapter was an interactive exercise, or all of it named a client) is
  // left out too.
  function prune(list) {
    return list.filter(function (b, i) {
      if (!b.h) return true;
      for (var j = i + 1; j < list.length; j++) {
        if (!list[j].h) return true;
        if (list[j].h <= b.h) return false;
      }
      return false;
    });
  }
  function render(list) {
    var prev;
    do { prev = list.length; list = prune(list); } while (list.length !== prev);
    return list.map(function (b) {
      if (b.h) return "#".repeat(b.h) + " " + b.t;
      if (b.p) return b.p;
      if (b.list) return b.list.map(function (s, i) { return (b.ordered ? (i + 1) + ". " : "- ") + s; }).join("\n");
      if (b.code != null) return "```" + b.lang + "\n" + b.code + "\n```";
      if (b.table) {
        var w = Math.max.apply(null, b.table.map(function (r) { return r.length; }));
        var pad = function (r) { while (r.length < w) r.push(""); return "| " + r.join(" | ") + " |"; };
        return [pad(b.table[0].slice()), "|" + new Array(w + 1).join(" --- |")].concat(b.table.slice(1).map(function (r) { return pad(r.slice()); })).join("\n");
      }
      if (b.check) return "**Check:** " + b.check + "\n" + b.opts.map(function (o) { return "- " + o; }).join("\n");
      return "";
    }).filter(Boolean).join("\n\n");
  }

  // One built lesson page (the whole HTML) to Markdown for its day.
  function dayToMarkdown(html, opts) {
    opts = opts || {};
    var doc = parse(String(html));
    var main = find(doc, function (n) { return n.tag === "main"; })[0] || doc;
    var titleNode = find(main, function (n) { return n.tag === "h1"; })[0];
    var where = find(main, function (n) { return has(n, "lede-where"); })[0];
    var clientBlocks = find(main, function (n) {
      return has(n, "lede-ask") || n.attrs.id === "project" || has(n, "mindset");
    });
    var facts = find(main, function (n) { return has(n, "facts"); });
    facts.forEach(function (f) {
      f.kids.forEach(function (li) { if (li.tag === "li" && /client project/i.test(text(li))) clientBlocks.push(li); });
    });
    var terms = termList((opts.terms || []).concat(BASE_TERMS, dataTerms(opts.data), harvest(clientBlocks, text(main))));
    var re = termRe(terms);
    var stats = { blocks: 0, tables: 0, checks: 0, headings: 0, code: 0, ids: 0 };
    var ctx = new Ctx(re, stats);
    var steps = find(main, function (n) { return n.attrs.id === "steps"; })[0] || main;
    var out = [];
    var hasClientWork = clientBlocks.some(function (b) { return b.attrs && b.attrs.id === "project"; }) ||
      find(main, function (n) { return has(n, "lede-ask"); }).length > 0;
    steps.kids.forEach(function (sec) {
      if (typeof sec === "string" || skipNode(sec)) return;
      if (sec.attrs.id === "start") {
        var sum = find(sec, function (n) { return has(n, "summary"); })[0];
        if (sum) { var s = squash(sum.kids.map(inline).join("")); if (ctx.keep(s)) out.push({ p: s }); }
        return;
      }
      blocks(sec, ctx, out, 1);
    });
    var title = titleNode ? squash(text(titleNode)) : "";
    if (re && mentions(title, re)) title = squash(ctx.neutral(title));
    var whereText = where ? squash(text(where)) : "";
    return { title: title, where: whereText, blocks: out, stats: stats, terms: terms, clientWork: hasClientWork };
  }

  function scrub(md, terms) {
    var re = termRe(termList(terms || []));
    var left = 0;
    var out = String(md).replace(ID_RE, function () { left++; return "EXAMPLE-ID"; }).replace(PREFIX_RE, function () { left++; return "EXAMPLE-"; });
    if (re) out = out.replace(new RegExp(re.source, "gi"), function (m, pre) { left++; return pre + "[client detail removed]"; });
    return { md: out, left: left };
  }

  function leaks(md, terms) {
    var found = [], re = termRe(termList(terms || []));
    String(md).split("\n").forEach(function (line, i) {
      ID_RE.lastIndex = 0;
      PREFIX_RE.lastIndex = 0;
      var a = re && line.match(new RegExp(re.source, "i")), b = line.match(ID_RE) || line.match(PREFIX_RE);
      if (a) found.push({ line: i + 1, term: a[2] });
      if (b) found.push({ line: i + 1, term: b[0] });
    });
    return found;
  }

  // A whole week. days: [{ day, html }]. Returns { md, stats, terms }.
  function weekToMarkdown(days, opts) {
    opts = opts || {};
    var allTerms = [], parts = [], totals = { blocks: 0, tables: 0, checks: 0, headings: 0, code: 0, ids: 0 }, clientDays = 0;
    var done = days.map(function (d) {
      var r = dayToMarkdown(d.html, opts);
      allTerms = allTerms.concat(r.terms);
      Object.keys(totals).forEach(function (k) { totals[k] += r.stats[k]; });
      if (r.clientWork) clientDays++;
      return { day: d.day, r: r };
    });
    var head = ["# FDE program, Week " + opts.week + (opts.weekTitle ? ": " + opts.weekTitle : ""), "",
      "Lesson content for quality review" + (opts.date ? ", exported " + opts.date : "") + ". " +
      "Each day has its goals, the lesson chapters, the optional deeper reads and the check questions with " +
      "their options. Which option is right is not included.", "",
      "**Client project work:** learners spend most of each day building on a client project" +
      (clientDays ? " (" + clientDays + " of " + days.length + " days this week have a client step)" : "") +
      ". Client names, people, ids and scenario details are left out on purpose, so questions can use " +
      "scenarios of your own. The technical work is in each day's chapters below."];
    done.forEach(function (x) {
      var r = x.r;
      parts.push("## Day " + x.day + ": " + r.title + (r.where ? "\n\n" + r.where : "") + "\n\n" + render(r.blocks));
    });
    var md = noIds(head.join("\n") + "\n\n" + parts.join("\n\n") + "\n");
    var sc = scrub(md, allTerms);
    md = sc.md;
    var cut = totals.blocks + totals.tables + totals.checks;
    md += "\n---\n\nLeft out because they named a client, a person or a record: " + totals.blocks +
      " paragraphs or list items, " + totals.tables + " tables and " + totals.checks + " checks. " +
      "Names were swapped for neutral words in " + totals.headings + " headings and " + totals.code +
      " code samples, and record ids for EXAMPLE-ID in " + totals.ids + " more places.\n";
    return { md: md, stats: totals, cut: cut, terms: termList(allTerms), lateFixes: sc.left };
  }

  var api = { parse: parse, decode: decode, dayToMarkdown: dayToMarkdown, weekToMarkdown: weekToMarkdown,
    leaks: leaks, scrub: scrub, termList: termList, BASE_TERMS: BASE_TERMS, ID_RE: ID_RE, harvest: harvest,
    dataTerms: dataTerms };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FDE_QC_EXPORT = api;
})(typeof window !== "undefined" ? window : this);
