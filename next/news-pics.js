/* AI news pictures: FDE_NEWS_PICS. Each returns SVG markup; every word is escaped.
     pic(story, today)          the story's own picture, else its next date as a calendar leaf, else its source's name
     own(story)                 only the story's own picture, or ""
     play(story)                { steps, dated, draw(step) }, what the story's page plays, or null. draw gives the picture at one step,
                                complete in itself and named by what it draws, wide and tall (news.css shows one of them)
   story.lines.pic is { kind, words }. What words holds, by kind, and the steps that make it play:
     send  [from, what, to]                    2 to 4 steps, each one trip. A step may name its own what, back: true sends it the other way,
                                               and stay: true keeps it where it starts. pic.gate names something every trip passes through
     steps [2 to 4 words]                      one step per word. pic.thing is what moves from one to the next
     path  the same, numbered                  the same
     route [[from, to], [from, to]]            one step per row. pic.thing travels it; shut: true stops it, and its tag must say why. Two ends with the same words are one box
     bars  [[label, number, shown, open], [...]]   one step per bar, and a third to mark the gap, which its tag must name. number is the bar's length and shown the
                                               words beside it: the two must agree. open: true when the bar has no end yet, so no third step
     word  [big], [big, small], or             one step: a plain number with its sentence and nothing to press
           [big, small, big, small]            two steps: the second shows what the first is compared with
     swap  [old, new]                          stands still: use a road for a change with dates
     date  [month, day, note]                  stands still
   A kind that isn't here, words of the wrong shape, or words too long to read fall back to the plain picture. Steps that don't fit leave the picture still. */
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
  // Each letter's width as a share of the size, from the widest of the page's fonts, and never under 0.6 on average. Non-Latin letters count as a full square.
  function widthOf(line) {
    var sum = line.split("").reduce(function (n, c) {
      return n + (/[ .,:;'’!|Iijl]/.test(c) ? 0.33 : /[ftr/()-]/.test(c) ? 0.42 : /[MWm%@…—]/.test(c) ? 0.98 : /[A-ZÀ-Þw&]/.test(c) ? 0.78 : /[!-~ß-ÿ]/.test(c) ? 0.61 : 1);
    }, 0);
    return Math.max(0.6 * line.length, sum);
  }
  function fit(s, w, h, max) {
    var best = null;
    for (var n = 1; n <= s.length; n++) {
      var lines = wrap(s, n), long = Math.max.apply(null, lines.map(widthOf));
      var size = Math.min(max, w / long, h / (1.18 * lines.length));
      if (!best || size > best.size || (size === best.size && lines.length < best.lines.length)) best = { size: size, lines: lines, width: long * size };
    }
    return best;
  }
  // write: x, y is the box's centre; with anchor "start", x is its left edge.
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
  function isRow(r) { return Array.isArray(r) && text(r[0]) && typeof r[1] === "number" && isFinite(r[1]) && r[1] > 0 && text(r[2]) && (r[3] === undefined || typeof r[3] === "boolean"); }

  function stepRow(words, p, mark) {
    var gap = 320 / words.length;
    return '<path class="np-line np-new" d="M' + gap / 2 + " 54H" + (320 - gap / 2) + '"/>' + words.map(function (w, i) {
      var x = gap * (i + 0.5);
      return enter("np-in", i * 2, '<circle class="np-fill" cx="' + x + '" cy="54" r="21"/>' + mark(x, i)) + p.write(w, x, 112, gap - 8, 56, 15);
    }).join("");
  }
  var KINDS = {
    swap: { ok: function (w) { return texts(w, 2, 2); }, draw: function (w, p) {
      var size = Math.min(fit(w[0], 122, 46, 46).size, fit(w[1], 122, 46, 46).size), half = Math.min(64, fit(w[0], 122, 46, size).width / 2 + 4);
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
        var y = 34 + i * 66, open = r[3], len = Math.max(16, r[1] / most * (open ? 150 : 206)), end = len + 16 + (open ? 54 : 0);
        return p.write(r[0], 8, y - 13, 304, 18, 15, "np-ink", "start") +
          '<rect class="' + (i ? "np-fill" : "np-dull") + ' np-grow" style="--n:' + i * 2 + '" x="8" y="' + y + '" width="' + len.toFixed(1) + '" height="26" rx="6"/>' +
          (open ? '<path class="np-line np-new" stroke-dasharray="2 9" d="M' + (len + 16) + " " + (y + 13) + 'h46"/>' : "") +
          p.write(r[2], end, y + 13, 316 - end, 24, 16, "np-ink", "start");
      }).join("");
    } },
    word: { ok: function (w) { return texts(w, 1, 2) || texts(w, 4, 4); }, draw: function (w, p) {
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
  function picOf(story) {
    var pic = story.lines && story.lines.pic, kind = pic && Object.prototype.hasOwnProperty.call(KINDS, pic.kind) ? KINDS[pic.kind] : null;
    return kind && kind.ok(pic.words) ? pic : null;
  }
  function own(story) {
    var pic = picOf(story), kind = pic && KINDS[pic.kind];
    if (!pic) return "";
    var p = pen(), body = kind.draw(pic.words, p), label = pic.words.map(function (w) { return Array.isArray(w) ? w[0] + ": " + (typeof w[1] === "number" ? w[2] : w[1]) : w; });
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

  /* ---------- the pictures that play ---------- */
  // Each is drawn twice, 900 by 350 (wide) and 340 by 430 (tall). A way runs across the wide one and down the tall one: "along" is a place on it, "side" is where it lies.
  // news-story.js moves what is marked: data-go="dx dy" slides in from there ("in" also fades it in), data-grow grows along x or y, from its far end with "-",
  // data-pop shows on arrival, or at once with "now", and dots run along each .nr-lane.
  function rect(cls, r, round) { return '<rect class="' + cls + '" x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" rx="' + round + '"/>'; }
  function place(r, words, max, p) { return rect("nr-box", r, 12) + p.write(words, r[0] + r[2] / 2, r[1] + r[3] / 2, r[2] - 16, r[3] - 12, max); }
  function stop(at, r) { return '<g transform="translate(' + at + ')"><circle class="nr-stop" r="' + r + '"/><path class="nr-x" d="M-7-7L7 7M7-7L-7 7"/></g>'; }
  // How wide the box round some words is: what they need and some to spare, from half of most up to most.
  function snug(words, most, high, max, spare) { return Math.min(most, Math.max(most / 2, fit(words, most - 24, high - 10, max).width + spare)); }
  function point(tall, along, side) { return tall ? [side, along] : [along, side]; }
  function slide(tall, by) { return tall ? "0 " + by.toFixed(1) : by.toFixed(1) + " 0"; }
  function way(tall, side, from, to, cls) { return '<path class="nr-road' + (cls || "") + '" d="' + (tall ? "M" + side + " " + from + "V" + to : "M" + from + " " + side + "H" + to) + '"/>'; }
  function grow(tall, back, body) { return '<g data-grow="' + (tall ? "y" : "x") + (back ? "-" : "") + '">' + body + "</g>"; }
  function thing(words, at, width, high, max, go, p, stem) {
    return "<g" + (go ? ' data-go="' + go + '"' : "") + ">" + (stem || "") + rect("nr-thing", [at[0] - width / 2, at[1] - high / 2, width, high], 12) + p.write(words, at[0], at[1], width - 20, high - 10, max, "nr-thing-ink") + "</g>";
  }

  // bend and then old is the old way; once it is shut, the dots take bend up to the gate.
  var ROAD = {
    wide: { bend: "M196 175C270 175 250 84 ", old: "330 84H580C660 84 640 175 706 175", now: "M196 175C270 175 250 266 330 266H580C660 266 640 175 706 175", gate: [312, 84], stop: 22,
      from: [20, 125, 176, 100], sign: [260, 56, 22], oldAt: [455, 84], nowAt: [455, 266], shut: [312, 42, 220, 24, 19], tag: [455, 322, 320, 28, 20],
      to: function (j, n) { return [708, 175 - n * 46 + j * 92 + 5, 172, 82]; }, group: function (n) { return [698, 175 - n * 46 - 7, 192, n * 92 + 14]; } },
    tall: { bend: "M170 92C170 130 80 120 ", old: "80 160V275C80 320 170 310 170 344", now: "M170 92C170 130 260 120 260 160V275C260 320 170 310 170 344", gate: [80, 150], stop: 17,
      from: [95, 28, 150, 66], sign: [124, 72, 18], oldAt: [80, 222], nowAt: [260, 222], shut: [68, 113, 132, 34, 14], tag: [260, 288, 130, 40, 15],
      to: function (j, n) { return [170 - n * 54 + j * 108 + 3, 346, 102, 54]; }, group: function (n) { return [170 - n * 54 - 5, 336, n * 108 + 10, 74]; } }
  };
  function closedFrom(steps) { return "Closed from " + N.md(steps.filter(function (s) { return s.shut; })[0].date); }
  function road(v, p) {
    var g = v.tall ? ROAD.tall : ROAD.wide, r = v.words, s = v.steps[v.i], n = r.to.length;
    function sign(at, words, cls, ink) {
      var most = g.sign[0], high = g.sign[1], width = snug(words, most, high, g.sign[2], 40);
      return rect(cls, [at[0] - width / 2, at[1] - high / 2, width, high], 12) + p.write(words, at[0], at[1], most - 24, high - 10, g.sign[2], ink);
    }
    return '<path class="nr-road' + (s.shut ? " is-shut" : "") + '" d="' + g.bend + g.old + '"/><path class="nr-road is-new" d="' + g.now + '"/>' +
      '<path class="nr-lane" d="' + g.bend + (s.shut ? g.gate.join(" ") : g.old) + '"/><path class="nr-lane" d="' + g.now + '"/><g class="nr-dots"></g>' +
      (n > 1 ? rect("nr-group", g.group(n), 12) : "") + place(g.from, r.from, 24, p) + r.to.map(function (words, j) { return place(g.to(j, n), words, 22, p); }).join("") +
      sign(g.oldAt, r.old, "nr-box", s.shut ? "np-old nr-cut" : "np-ink") + sign(g.nowAt, r.now, "nr-box is-new", "nr-on") +
      (s.shut ? stop(g.gate, g.stop) + p.write(closedFrom(v.steps), g.shut[0], g.shut[1], g.shut[2], g.shut[3], g.shut[4], "nr-bad") : "") +
      (s.tag ? p.write(s.tag, g.tag[0], g.tag[1], g.tag[2], g.tag[3], g.tag[4]) : "");
  }

  // One trip on a straight way from lo to hi, lit from where the thing left up to the thing. It rests by its goal, short of a stop, or (stay) where it began.
  // o: { side, lo, hi, most, stopAt, moves }. step: its back and stay.
  function trip(v, o, step, words, p) {
    var tall = v.tall, high = tall ? 46 : 56, max = tall ? 17 : 22, width = snug(words, o.most, high, max, 32), half = (tall ? high : width) / 2, space = (tall ? 10 : 18) + half;
    var near = o.lo + space, far = (o.stopAt ? o.stopAt - (tall ? 17 : 22) : o.hi) - space;
    var start = step.back ? far : near, goal = step.back ? near : far, rest = step.stay ? start : goal;
    var box = function (go) { return thing(words, point(tall, rest, o.side), width, high, max, o.moves && go, p); };
    if (step.stay) return box("0 0 in");
    var left = step.back ? o.hi : o.lo, lit = way(tall, o.side, left, rest, " is-new"), middle = (left + rest + (step.back ? half : -half)) / 2;
    return (o.moves ? grow(tall, step.back, lit) : lit) +
      '<path class="nr-way"' + (o.moves ? " data-pop" : "") + ' transform="translate(' + point(tall, middle, o.side) + ") rotate(" + ((tall ? 90 : 0) + (step.back ? 180 : 0)) + ')" d="M-4-8L4 0L-4 8"/>' +
      box(slide(tall, start - rest) + " in");
  }
  function send(v, p) {
    var tall = v.tall, w = v.words, s = v.steps[v.i], gate = v.pic.gate, lo = tall ? 116 : 220, hi = tall ? 320 : 680, side = tall ? 170 : 175, middle = (lo + hi) / 2;
    var posts = !text(gate) ? "" : tall ?
      rect("nr-post", [127, middle - 5, 24, 10], 4) + rect("nr-post", [189, middle - 5, 24, 10], 4) + p.write(gate, 276, middle, 120, 60, 17) :
      rect("nr-post", [middle - 5, 134, 10, 24], 4) + rect("nr-post", [middle - 5, 192, 10, 24], 4) + p.write(gate, middle, 100, 240, 44, 22);
    return way(tall, side, lo, hi) + trip(v, { side: side, lo: lo, hi: hi, most: 200, moves: true }, s, s.what || w[1], p) +
      place(tall ? [70, 30, 200, 86] : [20, 115, 200, 120], w[0], tall ? 20 : 24, p) + place(tall ? [70, 320, 200, 86] : [680, 115, 200, 120], w[2], tall ? 20 : 24, p) + posts;
  }
  function route(v, p) {
    var tall = v.tall, lo = tall ? 122 : 250, hi = tall ? 336 : 650, stopAt = hi - 70;
    // The boxes at one end: a box per row, or one long one when both rows share it.
    function ends(col, at) {
      var one = v.words[0][col] === v.words[1][col], deep = tall ? 68 : 230;
      return (one ? [0] : [0, 1]).map(function (j) {
        return place(tall ? (one ? [10, at, 320, deep] : [10 + j * 164, at, 156, deep]) : (one ? [at, 45, deep, 260] : [at, 45 + j * 160, deep, 100]), v.words[j][col], tall ? 18 : 24, p);
      }).join("");
    }
    function row(s, j) {
      var side = tall ? 88 + j * 164 : 95 + j * 160;
      return (s.shut ? way(tall, side, lo, stopAt) + way(tall, side, stopAt, hi, " is-shut") : way(tall, side, lo, hi)) +
        (j <= v.i ? trip(v, { side: side, lo: lo, hi: hi, most: tall ? 150 : 200, stopAt: s.shut && stopAt, moves: j === v.i }, {}, s.what || v.pic.thing, p) : "") +
        (!s.shut ? "" : stop(point(tall, stopAt, side), tall ? 17 : 22) + (tall ?
          rect("nr-plate", [side - 76, stopAt + 20, 152, 46], 8) + p.write(s.tag, side, stopAt + 43, 148, 42, 16, "nr-bad") :
          p.write(s.tag, 515, side - 50, 250, 26, 19, "nr-bad")));
    }
    return v.steps.map(row).join("") + ends(0, tall ? 54 : 20) + ends(1, hi);
  }

  // Stops in a row. The thing goes from one to the next, and the stops it has reached are lit.
  function stations(v, p) {
    var tall = v.tall, w = v.words, i = v.i, gap = (tall ? 380 : 900) / w.length, side = tall ? 164 : 190, r = tall ? 24 : 36, max = tall ? 17 : 22;
    function along(j) { return (tall ? 50 : 0) + gap * (j + 0.5); }
    function mark(at, j, lit) {
      if (v.pic.kind === "path") return p.write(String(j + 1), at[0], at[1], 50, 50, tall ? 22 : 30, lit ? "nr-on" : "np-ink");
      return lit ? '<path class="np-line np-tick" transform="translate(' + at + ") scale(" + (tall ? 1.1 : 1.5) + ')" d="M-8 1l6 6l11-12"/>' : "";
    }
    function station(words, j) {
      var at = point(tall, along(j), side), lit = j <= i, ink = lit ? "np-ink" : "np-old";
      var disc = function (cls) { return '<circle class="' + cls + '" cx="' + at[0] + '" cy="' + at[1] + '" r="' + r + '"/>'; }, body = disc(lit ? "nr-box is-new" : "nr-box") + mark(at, j, lit);
      return (j === i ? disc("nr-box") + "<g data-pop>" + body + "</g>" : body) +
        (tall ? p.write(words, 200, at[1], 134, 66, 18, ink, "start") : p.write(words, at[0], 278, gap - 20, 76, 24, ink));
    }
    var here = along(i), width = snug(v.pic.thing, tall ? 118 : Math.min(230, gap - 10), 52, max, 32), before = i ? -gap : tall ? -30 : -60;
    var stem = '<path class="nr-way" d="' + (tall ? "M" + (62 + width / 2) + " " + here + "H138" : "M" + here + " 114V152") + '"/>';
    return way(tall, side, along(0), along(w.length - 1)) + (i > 1 ? way(tall, side, along(0), along(i - 1), " is-new") : "") + (i ? grow(tall, false, way(tall, side, along(i - 1), here, " is-new")) : "") +
      w.map(station).join("") + thing(v.pic.thing, tall ? [62, here] : [here, 88], width, 52, max, slide(tall, before) + (i ? "" : " in"), p, stem);
  }

  function bars(v, p) {
    var tall = v.tall, rows = v.words, left = tall ? 16 : 30, room = (tall ? 340 : 900) - 2 * left, high = tall ? 48 : 60, size = tall ? 19 : 26;
    // The longest bar leaves space after it for an open bar's dots, or on the wide picture for the gap's words.
    var full = rows[0][3] || rows[1][3] ? (tall ? 240 : 520) : tall ? room : 600, most = Math.max(rows[0][1], rows[1][1]);
    var long = rows.map(function (r) { return Math.max(16, r[1] / most * full); }), shorter = rows[0][1] < rows[1][1] ? 0 : 1;
    function shown(r, j, y) {
      var words = r[2].trim(), end = left + long[j] + (r[3] ? 84 : 14);
      return long[j] >= widthOf(words) * size + 28 ? p.write(words, left + long[j] - 14, y + high / 2, long[j] - 24, high - 8, size, "np-on", "end") :
        p.write(words, end, y + high / 2, left + room - end, high, size, "np-ink", "start");
    }
    function gap(y) {
      var from = left + long[shorter], tag = v.steps[2].tag;
      return grow(false, false, rect("nr-gap", [from + 4, y + 2, Math.max(4, long[1 - shorter] - long[shorter] - 6), high - 4], 6)) + "<g data-pop>" +
        (tall ? p.write(tag, left + room, y + high + 24, room, 28, 18, "np-ink", "end") : p.write(tag, left + full + 18, y + high / 2, room - full - 18, high, 24, "np-ink", "start")) + "</g>";
    }
    return rows.map(function (r, j) {
      var y = (tall ? 96 : 82) + j * (tall ? 170 : 150), name = p.write(r[0], left, y - (tall ? 24 : 26), room, tall ? 26 : 32, tall ? 18 : 24, j <= v.i ? "np-ink" : "np-old", "start");
      if (j > v.i) return name;
      var bar = rect(j ? "np-fill" : "np-dull", [left, y, long[j].toFixed(1), high], 8), now = j === v.i;
      return name + (now ? grow(false, false, bar) : "<g>" + bar + "</g>") + "<g" + (now ? " data-pop" : "") + ">" +
        (r[3] ? '<path class="np-line ' + (j ? "np-new" : "np-gone") + '" stroke-dasharray="2 12" d="M' + (left + long[j] + 14) + " " + (y + high / 2) + 'h56"/>' : "") + shown(r, j, y) + "</g>" +
        (v.i === 2 && j === shorter ? gap(y) : "");
    }).join("");
  }

  function word(v, p) {
    var tall = v.tall, two = v.words.length === 4;
    return (v.i ? [0, 1] : [0]).map(function (j) {
      var big = v.words[j * 2], small = v.words[j * 2 + 1], width = tall ? 308 : two ? 400 : 840;
      var x = tall ? 170 : two ? 235 + j * 430 : 450, y = !tall ? 140 : two ? 110 + j * 180 : 180, below = !tall ? 125 : two ? 62 : 90;
      return "<g" + (j ? ' data-pop="now"' : "") + ">" + p.write(big, x, y, width, tall ? 100 : 160, tall ? (two ? 64 : 100) : two ? 120 : 170, j ? "np-ink" : "np-mark") +
        (small ? p.write(small, x, y + below, width, 56, tall ? 19 : 26) : "") + "</g>";
    }).join("");
  }

  function oneEach(v) { return v.steps.length === v.words.length && text(v.pic.thing); }
  function twoToFour(v) { return v.steps.length >= 2 && v.steps.length <= 4; }
  // takes: do the steps fit the picture. draw: its markup at step v.i. name: everything drawn, in words, for a screen reader; the sentence is read from the page.
  // v: { tall, pic, words, steps, i }
  var PLAYS = {
    road: { takes: twoToFour, draw: road, name: function (v) {
      var r = v.words, s = v.steps[v.i];
      return r.from + " to " + r.to.join(", ") + ". " + r.old + ": " + (s.shut ? closedFrom(v.steps) : "open") + ". " + r.now + ": open." + (s.tag ? " " + s.tag + "." : "");
    } },
    send: { takes: twoToFour, draw: send, name: function (v) {
      var s = v.steps[v.i], ends = s.back ? [v.words[2], v.words[0]] : [v.words[0], v.words[2]], what = s.what || v.words[1];
      return (s.stay ? what + " at " + ends[0] + ", not sent to " + ends[1] : what + " from " + ends[0] + " to " + ends[1]) + (text(v.pic.gate) ? ", through " + v.pic.gate : "");
    } },
    route: { takes: function (v) { return oneEach(v) && v.steps.every(function (s) { return !s.shut || s.tag; }); }, draw: route, name: function (v) {
      return v.words.map(function (r, j) { var s = v.steps[j]; return r[0] + " to " + r[1] + (j <= v.i ? ": " + (s.what || v.pic.thing) : "") + (s.shut ? ", stopped: " + s.tag : ""); }).join(". ");
    } },
    steps: { takes: oneEach, draw: stations, name: function (v) { return v.pic.thing + " at " + v.words[v.i] + ". All stops: " + v.words.join(", "); } },
    path: { takes: oneEach, draw: stations, name: function (v) { return v.pic.thing + " at " + (v.i + 1) + ". All stops: " + v.words.map(function (w, j) { return (j + 1) + " " + w; }).join(", "); } },
    bars: { takes: function (v) {
      var a = v.words[0], b = v.words[1], s = v.steps;
      return s.length === 2 || (s.length === 3 && !!s[2].tag && !a[3] && !b[3] && a[1] !== b[1]);
    }, draw: bars, name: function (v) {
      return v.words.map(function (r, j) { return r[0] + (j <= v.i ? ": " + r[2] + (r[3] ? ", with no end shown" : "") : ""); }).join(". ") + (v.i === 2 ? ". The gap: " + v.steps[2].tag : "");
    } },
    word: { takes: function (v) { return v.steps.length === (v.words.length === 4 ? 2 : 1); }, draw: word, name: function (v) { return v.words.slice(0, v.i ? 4 : 2).join(" ").trim(); } }
  };

  var LEAST = { wide: 16, tall: 14 };
  function play(story) {
    var l = N.lines(story), pic = l.road ? { kind: "road", words: l.road } : l.steps && picOf(story), kind = pic && Object.prototype.hasOwnProperty.call(PLAYS, pic.kind) ? PLAYS[pic.kind] : null;
    function view(tall, i) { return { tall: tall, pic: pic, words: pic.words, steps: l.steps, i: i }; }
    if (!kind || !kind.takes(view(false, 0))) return null;
    function one(tall, i, p) {
      var v = view(tall, i);
      return '<svg class="nr ' + (tall ? "is-tall" : "is-wide") + '" viewBox="0 0 ' + (tall ? "340 430" : "900 350") + '" role="img" aria-label="' + esc(kind.name(v)) + '">' + kind.draw(v, p) + "</svg>";
    }
    var readable = l.steps.every(function (s, i) {
      return [false, true].every(function (tall) { var p = pen(); one(tall, i, p); return p.least >= LEAST[tall ? "tall" : "wide"]; });
    });
    return readable ? { steps: l.steps, dated: !!l.road, draw: function (i) { return one(false, i, pen()) + one(true, i, pen()); } } : null;
  }

  root.FDE_NEWS_PICS = { pic: pic, own: own, play: play };
})(typeof window === "undefined" ? globalThis : window);
