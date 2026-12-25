/* AI news pictures: FDE_NEWS_PICS. Each returns SVG markup; every word is escaped.
     pic(story, today)          the story's own picture, else its next date as a calendar leaf, else its source's name
     own(story)                 only the story's own picture, or ""
     road(road, step)           the two-way picture at one step, drawn wide and tall (news.css shows one of them)
   story.lines.pic is { kind, words }. What words holds, by kind:
     swap  [old, new]                          send   [from, what, to]
     steps [2 to 4 words]                      path   the same, numbered
     route [[from, to], [from, to]]            bars   [[label, number, shown, open], [...]] (open: the bar has no end yet)
     word  [big, small]                        date   [month, day, note]
   A kind that isn't here, words of the wrong shape, or words too long to read fall back to the plain picture. */
(function (root) {
  "use strict";
  var N = root.FDE_NEWS, esc = N.esc, SMALLEST = 11;

  function wrap(s, n) {
    return s.split(/\s+/).reduce(function (lines, word) {
      var last = lines[lines.length - 1];
      if (last === undefined || (last + " " + word).length > n) lines.push(word); else lines[lines.length - 1] = last + " " + word;
      return lines;
    }, []);
  }
  // The biggest size at which the words fit the box, then the fewest lines.
  function fit(s, w, h, max) {
    var best = null;
    for (var n = 1; n <= s.length; n++) {
      var lines = wrap(s, n), long = Math.max.apply(null, lines.map(function (l) { return l.length; }));
      var size = Math.min(max, w / (0.6 * long), h / (1.18 * lines.length));
      if (!best || size > best.size || (size === best.size && lines.length < best.lines.length)) best = { size: size, lines: lines };
    }
    return best;
  }
  // A pen writes words into boxes centred on x, y and remembers its smallest size.
  function pen() {
    var p = { least: Infinity };
    p.write = function (s, x, y, w, h, max, cls, anchor) {
      var f = fit(s, w, h, max);
      p.least = Math.min(p.least, f.size);
      return f.lines.map(function (line, i) {
        return '<text class="' + (cls || "np-ink") + '" x="' + x + '" y="' + (y + (i - (f.lines.length - 1) / 2) * f.size * 1.18 + f.size * 0.35).toFixed(1) +
          '" font-size="' + f.size.toFixed(1) + '" text-anchor="' + (anchor || "middle") + '">' + esc(line) + "</text>";
      }).join("");
    };
    return p;
  }
  function box(x, y, w, h) { return '<rect class="np-box" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12"/>'; }
  function enter(cls, n, body) { return '<g class="' + cls + '" style="--n:' + n + '">' + body + "</g>"; }
  function arrow(x1, y, x2, n) {
    return enter("np-in", n, '<path class="np-line np-new" d="M' + x1 + " " + y + "H" + x2 + "M" + (x2 - 9) + " " + (y - 9) + "l9 9l-9 9" + '"/>');
  }

  function text(v) { return typeof v === "string" && !!v.trim(); }
  function texts(a, min, max) { return Array.isArray(a) && a.length >= min && a.length <= max && a.every(text); }
  function isRow(r) { return Array.isArray(r) && text(r[0]) && typeof r[1] === "number" && isFinite(r[1]) && r[1] > 0 && (r[2] == null || typeof r[2] === "string"); }

  function stepRow(words, p, mark) {
    var gap = 320 / words.length;
    return '<path class="np-line np-new" d="M' + gap / 2 + " 54H" + (320 - gap / 2) + '"/>' + words.map(function (w, i) {
      var x = gap * (i + 0.5);
      return enter("np-in", i * 2, '<circle class="np-fill" cx="' + x + '" cy="54" r="21"/>' + mark(x, i)) + p.write(w, x, 112, gap - 8, 56, 15);
    }).join("");
  }
  var KINDS = {
    swap: { ok: function (w) { return texts(w, 2, 2); }, draw: function (w, p) {
      var size = Math.min(fit(w[0], 122, 46, 46).size, fit(w[1], 122, 46, 46).size), first = fit(w[0], 122, 46, size);
      var half = Math.min(64, Math.max.apply(null, first.lines.map(function (l) { return l.length; })) * size * 0.3 + 4);
      return p.write(w[0], 68, 75, 122, 46, size, "np-old") + '<path class="np-line np-gone" d="M' + (68 - half) + " 75H" + (68 + half) + '"/>' +
        arrow(141, 75, 179, 1) + enter("np-in", 2, p.write(w[1], 252, 75, 122, 46, size, "np-mark"));
    } },
    send: { ok: function (w) { return texts(w, 3, 3); }, draw: function (w, p) {
      return box(6, 38, 94, 74) + p.write(w[0], 53, 75, 84, 62, 15) + box(220, 38, 94, 74) + p.write(w[2], 267, 75, 84, 62, 15) +
        '<path class="np-line np-gone" d="M100 75H220"/>' + enter("np-go", 0, '<rect class="np-fill" x="118" y="58" width="84" height="34" rx="12"/>' + p.write(w[1], 160, 75, 74, 28, 15, "np-on"));
    } },
    steps: { ok: function (w) { return texts(w, 2, 4); }, draw: function (w, p) {
      return stepRow(w, p, function (x) { return '<path class="np-line np-tick" d="M' + (x - 8) + ' 55l6 6l11-12"/>'; });
    } },
    path: { ok: function (w) { return texts(w, 2, 4); }, draw: function (w, p) {
      return stepRow(w, p, function (x, i) { return p.write(String(i + 1), x, 54, 30, 30, 20, "np-on"); });
    } },
    route: { ok: function (w) { return Array.isArray(w) && w.length === 2 && w.every(function (r) { return texts(r, 2, 2); }); }, draw: function (w, p) {
      return w.map(function (r, i) {
        var y = 40 + i * 70;
        return box(6, y - 24, 118, 48) + p.write(r[0], 65, y, 106, 40, 15) + box(196, y - 24, 118, 48) + p.write(r[1], 255, y, 106, 40, 15) + arrow(130, y, 188, i * 2);
      }).join("");
    } },
    bars: { ok: function (w) { return Array.isArray(w) && w.length === 2 && w.every(isRow); }, draw: function (w, p) {
      var most = Math.max(w[0][1], w[1][1]);
      return w.map(function (r, i) {
        var y = 34 + i * 66, open = r[3] === true || r[3] === 1, len = Math.max(16, r[1] / most * (open ? 150 : 206)), end = len + 16 + (open ? 54 : 0);
        return p.write(r[0], 8, y - 13, 304, 18, 15, "np-ink", "start") +
          '<rect class="' + (i ? "np-fill" : "np-dull") + ' np-grow" style="--n:' + i * 2 + '" x="8" y="' + y + '" width="' + len.toFixed(1) + '" height="26" rx="6"/>' +
          (open ? '<path class="np-line np-new" stroke-dasharray="2 9" d="M' + (len + 16) + " " + (y + 13) + 'h46"/>' : "") +
          (r[2] && r[2].trim() ? p.write(r[2], end, y + 13, 316 - end, 24, 16, "np-ink", "start") : "");
      }).join("");
    } },
    word: { ok: function (w) { return texts(w, 1, 2); }, draw: function (w, p) {
      return enter("np-in", 0, p.write(w[0], 160, w[1] ? 56 : 75, 290, 76, 76, "np-mark")) + (w[1] ? p.write(w[1], 160, 118, 290, 40, 15) : "");
    } },
    date: { ok: function (w) { return texts(w, 3, 3); }, draw: leaf }
  };
  function leaf(w, p) {
    return enter("np-in", 0, box(18, 22, 96, 106) + '<path class="np-fill" d="M18 34a12 12 0 0112-12h72a12 12 0 0112 12v16H18z"/>' +
      p.write(w[0], 66, 36, 80, 24, 16, "np-on") + p.write(w[1], 66, 89, 80, 60, 48)) + p.write(w[2], 132, 75, 180, 90, 20, "np-ink", "start");
  }

  function svg(cls, label, body) {
    return '<svg class="np ' + cls + '" viewBox="0 0 320 150" role="img" aria-label="' + esc(label) + '">' + body + "</svg>";
  }
  function own(story) {
    var pic = story.lines && story.lines.pic, kind = pic && Object.prototype.hasOwnProperty.call(KINDS, pic.kind) ? KINDS[pic.kind] : null;
    if (!kind || !kind.ok(pic.words)) return "";
    var p = pen(), body = kind.draw(pic.words, p), label = pic.words.map(function (w) { return Array.isArray(w) ? w[0] + ": " + (typeof w[1] === "number" ? w[2] || w[1] : w[1]) : w; });
    return p.least < SMALLEST ? "" : svg("np-own", label.join(", "), body);
  }
  function pic(story, today) {
    var drawn = own(story);
    if (drawn) return drawn;
    var next = N.nextDate(story, today);
    if (next) return svg("np-plain", N.full(next.date) + ", " + N.daysLeft(next.date, today).toLowerCase(), leaf([N.month(next.date) + (N.daysTo(next.date, today) > 180 ? " " + next.date.slice(0, 4) : ""), String(+next.date.slice(8, 10)), N.daysLeft(next.date, today)], pen()));
    var org = (story.sources[0] && story.sources[0].org || "").replace(/\s*\([^)]*\)/g, "").trim() || "AI news";
    return svg("np-plain", org, pen().write(org, 160, 75, 280, 116, 52, "np-ink"));
  }

  /* ---------- the two-way picture ---------- */
  // Something reaches its goal by an old way and a new way; the step decides whether the old one is shut.
  var WIDE = { cls: "is-wide", w: 900, h: 350, old: "M196 175C270 175 250 84 330 84H580C660 84 640 175 706 175", now: "M196 175C270 175 250 266 330 266H580C660 266 640 175 706 175",
    from: [20, 125, 176, 100], pill: [260, 56, 22], oldAt: [455, 84], nowAt: [455, 266], gate: [312, 84], r: 22, shut: [312, 42, 220, 24, 19], tag: [455, 322, 320, 28, 20],
    to: function (j, n) { return [708, 175 - n * 46 + j * 92 + 5, 172, 82]; }, group: function (n) { return [698, 175 - n * 46 - 7, 192, n * 92 + 14]; } };
  var TALL = { cls: "is-tall", w: 340, h: 430, old: "M170 92C170 130 80 120 80 160V275C80 320 170 310 170 344", now: "M170 92C170 130 260 120 260 160V275C260 320 170 310 170 344",
    from: [95, 28, 150, 66], pill: [124, 72, 18], oldAt: [80, 222], nowAt: [260, 222], gate: [80, 150], r: 17, shut: [68, 113, 132, 34, 14], tag: [260, 288, 130, 40, 15],
    to: function (j, n) { return [170 - n * 54 + j * 108 + 3, 346, 102, 54]; }, group: function (n) { return [170 - n * 54 - 5, 336, n * 108 + 10, 74]; } };
  function rect(cls, r, round) { return '<rect class="' + cls + '" x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" rx="' + round + '"/>'; }
  function drawRoad(g, road, step) {
    var p = pen(), s = road.steps[step], first = road.steps.filter(function (x) { return x.shut; })[0], n = road.to.length;
    function place(r, words, max) { return rect("nr-box", r, 12) + p.write(words, r[0] + r[2] / 2, r[1] + r[3] / 2, r[2] - 16, r[3] - 12, max); }
    function pill(at, words, cls, ink) {
      var f = fit(words, g.pill[0] - 24, g.pill[1] - 10, g.pill[2]), long = Math.max.apply(null, f.lines.map(function (l) { return l.length; }));
      var w = Math.min(g.pill[0], Math.max(g.pill[0] / 2, long * f.size * 0.6 + 40));
      return rect(cls, [at[0] - w / 2, at[1] - g.pill[1] / 2, w, g.pill[1]], 12) + p.write(words, at[0], at[1], g.pill[0] - 24, g.pill[1] - 10, g.pill[2], ink);
    }
    return '<svg class="nr ' + g.cls + '" viewBox="0 0 ' + g.w + " " + g.h + '" role="img" aria-label="' + esc(s.say) + '">' +
      '<path class="nr-road' + (s.shut ? " is-shut" : "") + '" d="' + g.old + '"/><path class="nr-road is-new" d="' + g.now + '"/>' +
      '<path class="nr-lane" data-lane="old" d="' + g.old + '"/><path class="nr-lane" data-lane="new" d="' + g.now + '"/><g class="nr-dots"></g>' +
      (n > 1 ? rect("nr-group", g.group(n), 12) : "") + place(g.from, road.from, 24) + road.to.map(function (t, j) { return place(g.to(j, n), t, 22); }).join("") +
      pill(g.oldAt, road.old, "nr-box", s.shut ? "np-old nr-cut" : "np-ink") + pill(g.nowAt, road.now, "nr-box is-new", "nr-on") +
      (s.shut ? '<g transform="translate(' + g.gate + ')"><circle class="nr-stop" r="' + g.r + '"/><path class="nr-x" d="M-7-7L7 7M7-7L-7 7"/></g>' +
        p.write("Closed from " + N.md(first.date), g.shut[0], g.shut[1], g.shut[2], g.shut[3], g.shut[4], "nr-bad") : "") +
      (s.tag ? p.write(s.tag, g.tag[0], g.tag[1], g.tag[2], g.tag[3], g.tag[4]) : "") + "</svg>";
  }
  function road(r, step) { return drawRoad(WIDE, r, step) + drawRoad(TALL, r, step); }

  root.FDE_NEWS_PICS = { pic: pic, own: own, road: road };
})(typeof window === "undefined" ? globalThis : window);
