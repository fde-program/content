/* code-colors.js: code on the site, colored the way VS Code colors it (Light+ and Dark+), with bracket pairs by depth.
   One scanner for both places that show code: the lessons (this file paints them) and the trainer desk's file viewer
   (assets/js/trainer-final-pr.js calls it). Charles, Dec 9: "colorization that matches... the bracket colorizer and how
   text is colorized in VS Code"; Dec 13, for the lessons: "like vscode as if it were on a monaco editor".
   A small line scanner, not a parser: keywords, strings, comments, numbers, function and type names, and brackets.
   Block comments, Python triple quotes and bracket depth carry from line to line in file order. The lessons use the
   fuller set (langOf, "full" below), which also colors variables, built-in types and the {parts} of an f-string.
   Output is a list of { c: class, t: text } drawn with textContent, never HTML, so a block's text never changes.
   Colors are the --code-* tokens in shell.css; the rules are under "code, as an editor shows it" in lesson.css.
   Without JavaScript a block stays plain text on its grey ground. */
(function (root) {
  "use strict";

  var KW = {
    py: "and as assert async await class def del False global import in is lambda None nonlocal not or pass True with from self cls",
    js: "class const let var function new this super typeof instanceof in of void delete async await import export from default extends static get set null undefined true false yield",
    java: "class interface enum extends implements new this super public private protected static final abstract void int long double float boolean char byte short null true false import package var record",
    go: "package import func var const type struct interface map chan go defer select nil true false",
    sh: "function local export readonly declare in true false",
    sql: "select from where join left right inner outer on as insert into values update set delete create table index primary key not null and or order group by having limit distinct alter drop references default"
  };
  // The lessons' fuller Python words, sorted the way VS Code sorts them, and the graph query language of Week 5.
  KW.pyfull = "and class def False global in is lambda None nonlocal not or True self cls";
  KW.cypher = "call constraint create csv delete detach distinct exists for foreach from headers if in index is load limit match merge not null on optional options or and order by remove require return rows search set skip transactions union unique unwind vector where with as of yield true false case when then else end";
  var CTL = {
    py: "if elif else for while break continue return try except finally raise yield",
    js: "if else for while do break continue return try catch finally throw switch case",
    java: "if else for while do break continue return try catch finally throw throws switch case",
    go: "if else for range break continue return switch case fallthrough goto",
    sh: "if then else elif fi for while do done case esac return exit",
    sql: "case when then else end"
  };
  CTL.pyfull = CTL.py + " as assert async await del from import pass with";
  var PY_TYPES = "bool bytes complex dict float frozenset int list object set str tuple type";
  var LANG = { py: "py", js: "js", mjs: "js", cjs: "js", jsx: "js", ts: "js", tsx: "js", json: "json", java: "java", kt: "java", go: "go", sh: "sh", bash: "sh", yml: "yaml", yaml: "yaml", toml: "yaml", sql: "sql", css: "css" };
  function setOf(str) { var m = {}; String(str || "").split(" ").forEach(function (w) { if (w) m[w] = 1; }); return m; }
  var SPEC = {};
  function specOf(path) {
    var ext = (String(path).split("/").pop().split(".").pop() || "").toLowerCase(), k = LANG[ext];
    if (!k) return null;
    if (!SPEC[k]) {
      var base = k === "json" || k === "yaml" || k === "css" ? "" : k;
      SPEC[k] = { k: k, kw: setOf(KW[base]), ctl: setOf(CTL[base]), ci: k === "sql",
        line: k === "py" || k === "sh" || k === "yaml" ? "#" : k === "sql" ? "--" : k === "json" ? "" : "//",
        block: k === "js" || k === "java" || k === "go" || k === "css" ? ["/*", "*/"] : null, triple: k === "py" };
    }
    return SPEC[k];
  }
  /* The lessons name a language ("python", "sql") instead of a file. */
  var FULL = {
    python: { k: "py", kw: setOf(KW.pyfull), ctl: setOf(CTL.pyfull), types: setOf(PY_TYPES), ci: false, line: "#", block: null, triple: true, full: true },
    cypher: { k: "cypher", kw: setOf(KW.cypher), ctl: {}, types: {}, ci: true, line: "//", block: ["/*", "*/"], triple: false, full: true }
  };
  function langSpec(lang) { return FULL[lang] || specOf("x." + lang); }
  /* A name in the fuller set: a type, a call, a constant (plain, as in VS Code's Python colors) or a variable. */
  function nameClass(w, after, sp) {
    if (sp.k === "cypher") return /^\s*\(/.test(after) ? "fn" : /^[A-Z]/.test(w) ? "ty" : "va";
    var call = /^\s*\(/.test(after);
    if (/^[A-Z]/.test(w) && (call || /^[A-Z][a-z]/.test(w))) return "ty";
    if (sp.types[w] && !/^=(?!=)/.test(after)) return "ty";   // str, but not list= as an argument's name
    return call ? "fn" : /^[A-Z0-9_]+$/.test(w) ? "" : "va";
  }
  /* The inside of a string in the fuller set: \n and the like, and in an f-string each {part} as code. */
  function strParts(t, sp, st, push) {
    var re = st.f ? /\\.|\{\{|\}\}|\{[^{}]*\}/g : /\\./g, at = 0, m;
    while ((m = re.exec(t))) {
      if (m[0] === "{{" || m[0] === "}}") continue;
      push("st", t.slice(at, m.index));
      if (m[0].charAt(0) === "\\") push(st.raw ? "st" : "es", m[0]);
      else scanLine(m[0], sp, { blk: "", d: st.d }).forEach(function (x) { push(x.c, x.t); });
      at = m.index + m[0].length;
    }
    push("st", t.slice(at));
  }
  var OPEN = "([{", CLOSE = ")]}", Q3 = ['"""', "'''"];
  /* One line into colored parts. st = { blk: end marker of an open comment or string, or "", d: bracket depth }. */
  function scanLine(t, sp, st) {
    var out = [], i = 0, n = t.length, buf = "";
    function push(c, x) { if (!x) return; if (sp.full && !c) { buf += x; return; } if (buf) { out.push({ c: "", t: buf }); buf = ""; } out.push({ c: c, t: x }); }
    function str(x) { if (sp.full) strParts(x, sp, st, push); else push("st", x); }
    var loop = false;   // a "for" earlier on this line makes its "in" part of the loop
    while (i < n) {
      if (st.blk) {
        var e = t.indexOf(st.blk, i), kind = st.blk === "*/" ? "cm" : "st";
        var part = t.slice(i, e < 0 ? n : e + st.blk.length);
        if (kind === "st") str(part); else push(kind, part);
        if (e < 0) break;
        i = e + st.blk.length; st.blk = ""; continue;
      }
      var ch = t.charAt(i), rest = t.slice(i);
      if (sp.line && rest.indexOf(sp.line) === 0 && !(sp.k === "sh" && i > 0 && /\S/.test(t.charAt(i - 1)))) { push("cm", rest); break; }
      if (sp.block && rest.indexOf(sp.block[0]) === 0) { st.blk = sp.block[1]; push("cm", sp.block[0]); i += 2; continue; }
      var pre = sp.full && sp.triple ? /^([rbfRBF]{1,2})(?=["'])/.exec(rest) : null;
      if (pre && !/[\w$]/.test(t.charAt(i - 1) || "")) {
        push("kw", pre[1]); st.f = /f/i.test(pre[1]); st.raw = /r/i.test(pre[1]); i += pre[1].length; continue;
      }
      if (sp.full && ch !== '"' && ch !== "'") { st.f = false; st.raw = false; }
      if (sp.triple && (rest.indexOf(Q3[0]) === 0 || rest.indexOf(Q3[1]) === 0)) { st.blk = rest.slice(0, 3); push("st", st.blk); i += 3; continue; }
      if (ch === '"' || ch === "'" || (ch === "`" && sp.k === "js")) {
        var j = i + 1;
        while (j < n && t.charAt(j) !== ch) j += t.charAt(j) === "\\" ? 2 : 1;
        var s = t.slice(i, Math.min(n, j + 1));
        // A JSON or YAML key reads as a name, like VS Code's property color.
        if ((sp.k === "json" || sp.k === "yaml") && /^\s*:/.test(t.slice(j + 1))) push("pr", s); else str(s);
        i += s.length; continue;
      }
      var num = /^\d[\w.]*/.exec(rest);
      if (num && !/[\w$]/.test(t.charAt(i - 1) || "")) { push("nu", num[0]); i += num[0].length; continue; }
      var id = /^[A-Za-z_$@][\w$]*/.exec(rest);
      if (id) {
        var w = id[0], lw = sp.ci ? w.toLowerCase() : w, after = t.slice(i + w.length);
        if (w === "for") loop = true;
        if (sp.full && w.charAt(0) === "@") { var deco = /^@[\w.]*/.exec(rest)[0]; push("fn", deco); i += deco.length; continue; }
        // After a dot (or, in a graph query, a colon) a word is a name, even one spelled like a keyword: item.type, :Case.
        var member = sp.full && t.charAt(i - 1) === (sp.k === "cypher" ? ":" : ".");
        var c = member ? nameClass(w, after, sp) : sp.full && w === "in" && loop ? "ct" : sp.ctl[lw] ? "ct" : sp.kw[lw] ? "kw" : w.charAt(0) === "@" ? "fn" : /^\s*\(/.test(after) ? "fn"
          : sp.k === "yaml" && /^\s*:/.test(after) && !/\S/.test(t.slice(0, i).replace(/-/g, "")) ? "pr" : /^[A-Z][a-z]/.test(w) && sp.k !== "sql" ? "ty" : "";
        if (sp.full && !member && !sp.ctl[lw] && !sp.kw[lw]) c = nameClass(w, after, sp);
        if (c) push(c, w); else buf += w;
        i += w.length; continue;
      }
      var o = OPEN.indexOf(ch), cl = CLOSE.indexOf(ch);
      if (o > -1) { push("b" + (st.d % 3), ch); st.d++; i++; continue; }
      if (cl > -1) { st.d = Math.max(0, st.d - 1); push("b" + (st.d % 3), ch); i++; continue; }
      buf += ch; i++;
    }
    if (buf) out.push({ c: "", t: buf });
    return out;
  }

  /* ---------- the lessons ---------- */
  /* What a block holds. A label wins; the rest go by shape. "" means it isn't code (acceptance criteria, a prompt to
     paste, a printed run), so it stays plain. */
  function langOf(text, label) {
    var t = String(text || ""), lines = t.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    var body = lines.filter(function (l) { return l.charAt(0) !== "#" && l.slice(0, 2) !== "--"; }), first = body[0] || "";
    function some(re) { return lines.some(function (l) { return re.test(l); }); }
    // Week 5 labels its graph queries "sql": they are Cypher.
    if ((!label || label === "sql") && some(/^(OPTIONAL MATCH|MATCH|MERGE|LOAD CSV|CREATE CONSTRAINT) /)) return "cypher";
    if (label) return label;
    if (some(/^\d+\. \S/)) return "";   // a numbered list is a prompt or a ticket, even when a wrapped line holds code
    if (/^[{[]/.test(first) && t.indexOf('":') > -1) { try { JSON.parse(t); return "json"; } catch (e) { /* not whole JSON */ } }
    if (/^(CREATE TABLE|SELECT|INSERT INTO|WITH RECURSIVE) /.test(first)) return "sql";
    if (/^(\$ \w|(uv|pip|npm|docker|git) \w+ [\w~"./-])/.test(first)) return "bash";
    if (body.length && body.every(function (l) { return /^[A-Z][A-Z0-9_]+=/.test(l); })) return "bash";   // a .env file
    if (body.length < lines.length && /^\{"\w+":/.test(first)) return "python";   // records with a comment over them
    return some(PY_LINE) ? "python" : "";
  }
  // One line that only Python would have: an import, a definition, a decorator, a value returned, set or checked, or a bare call.
  var PY_LINE = /^(from [\w.]+ import \w|import [\w.]+(, [\w.]+)*( #.*)?$|(async )?def \w+\(|class \w+\b.*:( *#.*)?$|@[A-Za-z][\w.]*(\(|$)|return [\w.]*[[{("']|[A-Za-z_][\w.]* ?= ?["'[{(\w]|assert [\w("']|>>> |[A-Za-z_][\w.]*\(.*\)( *#.*)?$)/;

  /* Paint one <pre>: one .ed-ln per line, each keeping its own line break, so textContent and copying stay as they were. */
  function paint(pre) {
    if (pre.classList.contains("ed")) return false;
    var code = pre.querySelector("code"), from = code || pre;
    if (from.children.length) return false;   // already marked up by someone else
    var text = from.textContent, lang = langOf(text, from.getAttribute("data-lang") || pre.getAttribute("data-lang")), sp = lang && langSpec(lang);
    if (!sp) return false;
    var doc = pre.ownerDocument, frag = doc.createDocumentFragment(), st = { blk: "", d: 0 }, lines = text.split("\n");
    lines.forEach(function (l, i) {
      var row = doc.createElement("span"); row.className = "ed-ln";
      scanLine(l, sp, st).forEach(function (x) {
        if (!x.c) { row.appendChild(doc.createTextNode(x.t)); return; }
        var part = doc.createElement("span"); part.className = "cc-" + x.c; part.textContent = x.t; row.appendChild(part);
      });
      if (i < lines.length - 1) row.appendChild(doc.createTextNode("\n"));
      frag.appendChild(row);
    });
    if (!code) { code = doc.createElement("code"); pre.textContent = ""; pre.appendChild(code); }
    code.textContent = ""; code.appendChild(frag);
    pre.classList.add("ed"); pre.setAttribute("data-lang", lang);
    // Long lines scroll sideways, so the block takes focus for the arrow keys, as the approved Week 3 draft's did
    // (lesson.js already leaves the arrows alone inside ".prose pre").
    pre.setAttribute("tabindex", "0");
    return true;
  }

  root.FDECodeColors = { specOf: specOf, scanLine: scanLine, langSpec: langSpec, langOf: langOf, paint: paint };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FDECodeColors;
  if (root.document && root.document.querySelectorAll) {
    Array.prototype.forEach.call(root.document.querySelectorAll(".prose pre, .more-body pre, .demo-snip"), paint);
  }
})(typeof window !== "undefined" ? window : globalThis);
