/* Same interface as stepdiagram.js: f.set(part, step), f.part, f.step. Templates: scorecard, ladder, budget. Spec
   strings may hold <code>, <b> and <i> only: we write them, never learners. */
(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function clean(s) { return String(s || "").replace(/\s*\(tap[^)]*\)\s*/gi, " ").replace(/\s+/g, " ").trim(); }
  function plain(s) { return String(s || "").split("<").map(function (p, i) { return i ? p.slice(p.indexOf(">") + 1) : p; }).join(""); }
  function mark(e, s) {
    var at = +e.getAttribute("data-at");
    e.toggleAttribute("data-on", s >= at);
    e.toggleAttribute("data-now", s === at);
    return at;
  }
  function keepInView(el) {
    requestAnimationFrame(function () {
      var panel = el.closest(".panel");
      if (!panel) return;
      var top = el.getBoundingClientRect().top - panel.getBoundingClientRect().top;
      if (top < 0 || top > panel.clientHeight - 120) panel.scrollTop += top - 80;
    });
  }
  var GLYPH = {
    y: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    m: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 9c1.6-2.2 3.2-2.2 5 0s3.4 2.2 5 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    n: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };

  function scorecard(root, P) {
    var f = h("div", "fk-score");
    f.appendChild(h("div", "fk-task", '<p class="fk-task-t">' + P.task.t + '</p><p class="fk-task-m">' + P.task.m + "</p>"));
    // each column's short name, for follow() to keep at the top of the board once the full names have scrolled away
    var names = P.cands[0].short && h("div", "fk-names", "<div>" + P.cands.map(function (c) { return '<span data-cand="' + c.id + '">' + c.short + "</span>"; }).join("") + "</div>");
    if (names) { f.insertBefore(names, f.firstChild); names.style.setProperty("--n", P.cands.length); }
    var grid = h("div", "fk-grid");
    grid.style.setProperty("--n", P.cands.length);
    grid.appendChild(h("div", "fk-corner", P.corner || "Scored for this task"));
    P.cands.forEach(function (c) {
      var hd = h("div", "fk-cand", '<span class="fk-cand-n">' + c.name + '</span><span class="fk-cand-s">' + c.sub + '</span><span class="fk-tag" aria-hidden="true"></span>');
      hd.setAttribute("data-cand", c.id); grid.appendChild(hd);
    });
    P.axes.forEach(function (a, r) {
      var lab = h("div", "fk-axis", '<span class="fk-axis-n num">' + (r + 1) + "</span>" + a.label);
      lab.setAttribute("data-at", a.at); grid.appendChild(lab);
      a.m.forEach(function (m, i) {
        var cell = h("div", "fk-cell", '<span class="fk-g" data-g="' + m[0] + '">' + GLYPH[m[0]] + "</span><span>" + m[1] + "</span>");
        cell.setAttribute("data-at", a.at); cell.setAttribute("data-cand", P.cands[i].id); grid.appendChild(cell);
      });
    });
    f.appendChild(grid);
    if (P.seam) {
      var seam = h("div", "fk-seam", '<p class="fk-seam-t">' + P.seam.t + '</p><p class="fk-seam-d">' + P.seam.d + "</p>");
      seam.setAttribute("data-at", P.seam.at); f.appendChild(seam);
    }
    root.appendChild(f);
    return {
      el: f,
      set: function (s) {
        f.querySelectorAll("[data-at]").forEach(function (e) { mark(e, s); });
        var left = 0, said = [];
        P.cands.forEach(function (c) {
          var o = P.out[c.id], out = o && s >= o.at, pick = P.pick && c.id === P.pick.id && s >= P.pick.at;
          f.querySelectorAll('[data-cand="' + c.id + '"]').forEach(function (e) { e.toggleAttribute("data-out", !!out); e.toggleAttribute("data-pick", !!pick); });
          f.querySelector('.fk-cand[data-cand="' + c.id + '"] .fk-tag').textContent = out ? o.why : pick ? "Pick" : "";
          if (names) names.querySelector('[data-cand="' + c.id + '"]').textContent = (pick ? "Pick: " : "") + c.short;
          if (!out) left++;
          said.push(plain(c.name) + (out ? ", out: " + o.why.toLowerCase() : pick ? ", the pick" : ""));
        });
        var scored = P.axes.filter(function (a) { return s >= a.at; }).map(function (a) { return plain(a.label).toLowerCase(); });
        return {
          meter: { n: P.cands.length, on: left, text: left === 1 && P.pick && s >= P.pick.at ? "One candidate left: the pick" : left + " of " + P.cands.length + " candidates still in the running" },
          label: (P.alt || "Scorecard") + ". Candidates: " + said.join("; ") + "." + (scored.length ? " Scored so far: " + scored.join(", ") + "." : " No axis scored yet.")
        };
      }
    };
  }

  function rungViz(r) {
    if (r.viz === "ttft") return '<div class="fk-ttft" aria-hidden="true"><span class="fk-ttft-row"><span class="fk-ttft-k">Streamed</span><span class="fk-ttft-bar"><i class="fk-tok"></i><i class="fk-tok"></i><i class="fk-tok"></i><i class="fk-tok"></i><i class="fk-tok"></i><i class="fk-tok"></i></span></span>' +
      '<span class="fk-ttft-row"><span class="fk-ttft-k">Not streamed</span><span class="fk-ttft-bar fk-ttft-wait"><i></i></span></span></div>';
    if (r.viz === "timeout") return '<svg class="fk-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="14" class="fk-ring-bg"/><circle cx="18" cy="18" r="14" class="fk-ring-fg"/></svg>';
    if (r.viz === "backoff") return '<div class="fk-back" aria-hidden="true"><span class="fk-try" data-k="1">1</span><span class="fk-gap" style="--w:1"></span><span class="fk-try" data-k="2">2</span><span class="fk-gap" style="--w:2"></span><span class="fk-try" data-k="3">3</span><span class="fk-gap" style="--w:4"></span><span class="fk-try" data-k="4">4</span></div>';
    if (r.ends) return '<div class="fk-ends"><p class="fk-end ok"><b>' + r.ends.ok[0] + "</b>" + r.ends.ok[1] + '</p><p class="fk-end fb"><b>' + r.ends.fb[0] + "</b>" + r.ends.fb[1] + "</p></div>" +
      (r.ends.never ? '<p class="fk-never">' + r.ends.never + "</p>" : "");
    return "";
  }
  function ladder(root, P) {
    var f = h("div", "fk-ladder");
    var rail = h("div", "fk-rail"); rail.setAttribute("aria-hidden", "true");
    rail.appendChild(h("span", "fk-packet"));
    f.appendChild(rail);
    var lines = [];
    if (P.card) {
      var card = h("div", "fk-card");
      if (P.card.k) card.appendChild(h("span", "fk-card-k", P.card.k));
      P.card.lines.forEach(function (l) {
        var e = h("span", "fk-line"); e.textContent = l.text;   // card lines are code, shown as text
        e.setAttribute("data-at", l.at); e.setAttribute("data-lit-at", l.lit == null ? l.at : l.lit);
        card.appendChild(e); lines.push(e);
      });
      f.appendChild(card);
    }
    if (P.frame) f.appendChild(h("p", "fk-frame", P.frame));
    var rungs = P.rungs.map(function (r) {
      var e = h("div", "fk-rung" + (r.cls ? " " + r.cls : "") + (r.ends ? " ends" : ""),
        '<p class="fk-rung-t">' + r.t + "</p>" + (r.d ? '<p class="fk-rung-d">' + r.d + "</p>" : "") + rungViz(r));
      e.setAttribute("data-at", r.at);
      f.appendChild(e);
      return e;
    });
    root.appendChild(f);
    return {
      el: f,
      set: function (s) {
        var now = null;
        rungs.forEach(function (e) { if (mark(e, s) === s && !now) now = e; });
        lines.forEach(function (e) {
          e.setAttribute("data-on", "");
          e.toggleAttribute("data-lit", s >= +e.getAttribute("data-lit-at"));
          e.toggleAttribute("data-now", s === +e.getAttribute("data-at") && s > 0);
        });
        var p = f.querySelector(".fk-packet");
        if (now && p) requestAnimationFrame(function () { p.style.transform = "translateY(" + (now.offsetTop + 8) + "px)"; });
        if (now) keepInView(now);
        var shown = P.rungs.filter(function (r) { return s >= r.at; }).map(function (r) { return plain(r.t).toLowerCase(); });
        return { meter: null, label: (P.alt || "Diagram") + ". " + (P.card && P.card.k ? plain(P.card.k) + " " : "") + (shown.length ? "Shown so far: " + shown.join(", ") + "." : "The parts follow as you read.") };
      }
    };
  }

  function budget(root, P) {
    var f = h("div", "fk-budget");
    if (P.key) f.appendChild(h("p", "fk-bkey", P.key));
    var rows = P.rows.map(function (r) {
      var e = h("div", "fk-brow", '<span class="fk-blabel">' + r.label + '</span><span class="fk-bwin"><span class="fk-bin" aria-hidden="true"></span>' +
        '<span class="fk-btext"><span class="in">' + r.inText + '</span><span class="room">' + (r.room || "") + "</span></span></span>");
      e.setAttribute("data-at", r.at);
      e.querySelector(".fk-bin").style.transform = "scaleX(" + Math.max(0.04, Math.min(1, r.tokens / P.max)) + ")";
      f.appendChild(e);
      return e;
    });
    var call = null;
    if (P.call) {
      call = h("div", "fk-bcall", '<p class="fk-bcall-t">' + P.call.t + '</p><p class="fk-bcall-d">' + P.call.d + "</p>");
      call.setAttribute("data-at", P.call.at); f.appendChild(call);
    }
    root.appendChild(f);
    return {
      el: f,
      set: function (s) {
        var cur = P.rows[0], now = null;
        rows.forEach(function (e, i) { if (mark(e, s) <= s) cur = P.rows[i]; if (s === P.rows[i].at) now = e; });
        if (call) { mark(call, s); if (s === P.call.at) now = call; }
        if (now) keepInView(now);
        return { meter: null, label: (P.alt || "Token budget") + ". Now: " + plain(cur.label) + ", " + plain(cur.inText) + "." };
      }
    };
  }

  var TEMPLATES = { scorecard: scorecard, ladder: ladder, budget: budget };

  /* opts.follow (the board layout). Only the parts reached so far are drawn there, so the lit one is near the end, below the
     screen when the board starts partway down the page. The panel is cut to end where the screen does and scrolled to show
     the lit part and the caption, or the lit part alone when both don't fit. That happens on each step, each chapter
     (place) and each new size, and as the page moves until the reader scrolls the panel by hand. A scorecard's short names
     stand over its columns while the full ones are out of sight, and the lit row stops under them; they give way
     on a board too short for the row and the caption with them. */
  function follow(host, stage, cap, api) {
    var panel = host.closest(".panel"), board = host.closest(".wb"), GAP = 8, EDGE = 16, placed = 0, width = 0, tight = false, draw = api.set;
    function strip() { return stage.querySelector("[data-on] .fk-names"); }
    function firstName(edge) { return Math.min.apply(null, [].map.call(stage.querySelectorAll("[data-on] .fk-cand-n"), function (n) { return n.getBoundingClientRect().top; })) - edge; }
    function names() {
      var bar = strip();
      if (bar) bar.toggleAttribute("data-show", !tight && firstName(panel.getBoundingClientRect().top) < 0);
    }
    function fit() {
      if (getComputedStyle(board).position !== "sticky") { panel.style.maxHeight = ""; return; }   // a phone's sheet has its own height
      var box = panel.getBoundingClientRect(), under = board.getBoundingClientRect().bottom - box.bottom;
      panel.style.maxHeight = Math.max(160, Math.floor(window.innerHeight - EDGE - under - box.top)) + "px";
    }
    function show() {
      if (!panel.clientWidth) return;
      fit();
      panel.scrollTop = 0;
      var box = panel.getBoundingClientRect(), lit = stage.querySelector("[data-on] [data-now]:not(.fk-line)") || stage.querySelector("[data-on] .fk-cand") || stage;
      var foot = panel.style.maxHeight ? Math.min(box.bottom, window.innerHeight) : box.bottom;   // a closed sheet lies below the screen
      var row = lit.getBoundingClientRect(), bar = strip(), hold = bar ? bar.firstChild.offsetHeight : 0;
      var end = cap.getBoundingClientRect().bottom + GAP - foot, top = row.top - GAP - box.top;
      tight = hold + GAP + row.height > foot - box.top || (end <= top && end > top - hold);
      if (!tight && firstName(box.top) < Math.min(end, top)) top -= hold;
      if (end > 0) panel.scrollTop = Math.max(0, Math.min(end, top));
      placed = panel.scrollTop;
      names();
    }
    function keep() {
      if (!panel.clientWidth) return;
      if (Math.abs(panel.scrollTop - placed) > 1) fit(); else show();
    }
    api.place = function () { requestAnimationFrame(show); };
    api.set = function (part, step) { draw(part, step); api.place(); };
    panel.addEventListener("scroll", names, { passive: true });
    window.addEventListener("scroll", keep, { passive: true });
    window.addEventListener("resize", show);
    if (!window.ResizeObserver) return;
    var sizes = new ResizeObserver(function () {
      var was = width;
      width = panel.clientWidth;
      if (width && width !== was && api.part > -1) api.set(api.part, api.step); else keep();   // the marker is placed by measuring
    });
    [panel, board, board.parentNode].forEach(function (el) { sizes.observe(el); });   // a name on two lines moves the board without resizing the panel
  }

  function figure(host, specs, FIG, opts) {
    host.innerHTML = "";
    var fig = h("figure", "fk");
    var stage = h("div", "fk-stage"); stage.setAttribute("role", "img");
    var parts = FIG.parts.map(function (P) { return TEMPLATES[P.template](stage, P); });
    var last = FIG.parts.map(function (P) {
      var ats = [].concat(P.rungs || [], P.axes || [], P.rows || [], P.call ? [P.call] : [], P.seam ? [P.seam] : [], P.pick ? [P.pick] : []).map(function (x) { return x.at; });
      return Math.max.apply(null, ats.concat([0]));
    });
    var meter = h("div", "fk-meter", '<span class="fk-meter-bar" aria-hidden="true"></span><span class="fk-meter-t"></span>');
    meter.hidden = true;
    var cap = h("figcaption", "fk-cap");
    var tabs = h("div", "fk-parts");
    tabs.setAttribute("role", "group"); tabs.setAttribute("aria-label", "Diagram parts");
    if (parts.length > 1) FIG.parts.forEach(function (P, i) {
      var b = h("button", "fk-part"); b.textContent = P.tab || ("Part " + (i + 1));
      b.type = "button"; b.setAttribute("data-part", i);
      b.addEventListener("click", function () { if (api.part !== i) api.set(i, last[i]); });  // a part you are not reading opens fully built
      tabs.appendChild(b);
    });
    else tabs.hidden = true;
    fig.appendChild(tabs); fig.appendChild(stage); fig.appendChild(meter); fig.appendChild(cap);
    host.appendChild(fig);
    var api = {
      part: -1, step: -1,
      set: function (part, step) {
        if (!parts[part]) return;
        step = Math.max(0, Math.min(+step || 0, last[part]));
        api.part = part; api.step = step;
        parts.forEach(function (p, i) { p.el.toggleAttribute("data-on", i === part); });
        tabs.querySelectorAll(".fk-part").forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === part)); });
        var r = parts[part].set(step);
        stage.setAttribute("aria-label", r.label);
        if (r.meter) {
          meter.hidden = false;
          var bar = meter.querySelector(".fk-meter-bar");
          if (bar.children.length !== r.meter.n) { bar.innerHTML = new Array(r.meter.n + 1).join("<i></i>"); bar.style.setProperty("--n", r.meter.n); }
          [].forEach.call(bar.children, function (x, i) { x.toggleAttribute("data-on", i < r.meter.on); });
          meter.querySelector(".fk-meter-t").textContent = r.meter.text;
        } else meter.hidden = true;
        var sp = specs && specs[part], c = sp && sp.captions ? sp.captions[Math.min(step, sp.captions.length - 1)] : "";
        var dec = document.createElement("textarea"); dec.innerHTML = clean(c); cap.textContent = dec.value;   // captions are text with entities, never markup
      }
    };
    if (reduce && reduce.matches) fig.setAttribute("data-reduce", "");
    if (opts && opts.follow) follow(host, stage, cap, api);
    return api;
  }
  window.FDEViz = window.FDEViz || {};
  window.FDEViz.figs = window.FDEViz.figs || {};
  window.FDEViz.figure = figure;
})();
