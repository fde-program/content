/* Ask searches every week's briefs on this page, cites the stories it used and says so when they don't cover the
   question. No network calls. A headline links out only when the brief has an https address for it. */
(function () {
  "use strict";
  /* The learner's own clock, so "Coming up" and "passed" move with the calendar. */
  var now = new Date(), N = window.NEWS || [],
    TODAY = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  var root = document.getElementById("nw");
  if (!root || !N.length) return;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function md(d) { var p = d.split("-"); return MON[+p[1] - 1] + " " + (+p[2]); }
  function span(w) { var a = w.from.split("-"), b = w.to.split("-"); return md(w.from) + (a[1] === b[1] ? " to " + (+b[2]) : " to " + md(w.to)); }
  function daysTo(d) { return Math.round((Date.parse(d) - Date.parse(TODAY)) / 864e5); }
  function passed(k) { return daysTo(k.date) < 0; }
  function inDays(n) { return n === 0 ? "today" : n === 1 ? "tomorrow" : "in " + n + " days"; }
  var BADGE = { act_now: "Act now", plan: "Plan", fyi: "FYI", background: "Background" };
  var SECT = { dev: "Dev tools", practice: "Practice", compliance: "Compliance" };
  var BUILT = {}; (window.PAGES || []).forEach(function (p) { BUILT[p.file] = true; });
  var lessonHref = function (l) {
    var f = "w" + String(l.w).padStart(2, "0") + "d" + l.d + ".html";
    return BUILT[f] ? f : "index.html#week-" + l.w;
  };
  var ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var SPARK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5l1.3 3.2 3.2 1.3-3.2 1.3L8 11.5 6.7 8.3 3.5 7l3.2-1.3z" fill="currentColor"/></svg>';
  var GLYPH = {
    dev: '<path d="M38 30L22 50l16 20M62 30l16 20-16 20" />',
    practice: '<circle cx="50" cy="50" r="26"/><path d="M50 24v8M50 68v8M24 50h8M68 50h8M44 56l4-12 12-4-4 12z"/>',
    compliance: '<path d="M50 22l24 9v17c0 15-10 26-24 31-14-5-24-16-24-31V31z"/><path d="M40 50l7 7 13-14"/>'
  };

  /* where the learner is in the course: their first unfinished day, or the week they pick */
  var cur = window.FDE && window.FDE.currentDay ? window.FDE.currentDay() : null;
  var state = { week: 0, section: "all", course: "all", cw: cur ? cur.w : 1 };
  var $ = function (s) { return root.querySelector(s); };
  var list = $("#nw-list"), older = $("#nw-older"), count = $("#nw-count"), lead = $("#nw-lead");

  // a story's place against the learner's week: now (touches a lesson this week), done (only earlier lessons),
  // later (a lesson still ahead) or none (touches no lesson)
  function place(it) {
    if (!it.links.length) return "none";
    var ws = it.links.map(function (l) { return l.w; });
    if (ws.indexOf(state.cw) >= 0) return "now";
    if (ws.every(function (w) { return w < state.cw; })) return "done";
    return "later";
  }
  var COURSE = [
    { v: "all", t: "Everything" },
    { v: "now", t: "For this week" },
    { v: "later", t: "Can wait" },
    { v: "done", t: "Already covered" }
  ];

  var tabs = $("#nw-weeks");
  tabs.innerHTML = N.map(function (w, i) {
    return '<button type="button" role="tab" id="nw-t' + i + '" aria-controls="nw-feed" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '" data-i="' + i + '">' +
      esc(i === 0 ? "This week" : span(w)) + "</button>";
  }).join("");
  tabs.addEventListener("click", function (e) { var b = e.target.closest("[data-i]"); if (b) pickWeek(+b.getAttribute("data-i"), false); });
  tabs.addEventListener("keydown", function (e) {
    var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault(); pickWeek((state.week + d + N.length) % N.length, true);
  });
  function pickWeek(i, focus) {
    state.week = i;
    tabs.querySelectorAll("[role=tab]").forEach(function (b, j) { b.setAttribute("aria-selected", String(j === i)); b.tabIndex = j === i ? 0 : -1; if (j === i && focus) b.focus(); });
    $("#nw-feed").setAttribute("aria-labelledby", "nw-t" + i);
    render();
  }

  var sel = $("#nw-cw");
  sel.innerHTML = (window.WEEKS || [{ w: 1 }]).map(function (w) { return '<option value="' + w.w + '">Week ' + w.w + "</option>"; }).join("");
  sel.value = String(state.cw);
  sel.addEventListener("change", function () { state.cw = +sel.value; render(); });

  root.addEventListener("click", function (e) {
    var c = e.target.closest("[data-f]");
    if (c) { state[c.getAttribute("data-f")] = c.getAttribute("data-v"); render(); return; }
  });
  function syncChips() {
    root.querySelectorAll("[data-f]").forEach(function (c) {
      c.setAttribute("aria-pressed", String(state[c.getAttribute("data-f")] === c.getAttribute("data-v")));
    });
  }

  function hash(t) { var h = 7; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h; }
  function thumb(it, big) {
    var org = it.sources[0] ? it.sources[0].org : "", h = hash(it.id);
    // each drawn tile places and turns its mark a little differently, so a row of one source doesn't repeat
    var vars = "--gx:" + (h % 21 - 10) + "%;--gy:" + ((h >> 5) % 13 - 6) + "%;--gr:" + ((h >> 9) % 25 - 12) + "deg;--gs:" + (0.9 + ((h >> 13) % 25) / 100) + ";--ga:" + (120 + (h >> 17) % 90) + "deg";
    return '<div class="nw-th" data-sec="' + it.section + '" style="' + vars + '" aria-hidden="true">' +
      '<svg class="nw-th-g" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + (GLYPH[it.section] || "") + "</svg>" +
      '<span class="nw-th-org' + (org.length > 14 ? " is-long" : "") + '">' + esc(org) + "</span></div>";
  }
  function dek(it) {
    var s = it.summary.split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
    return s;
  }
  function nextDate(it) {
    var up = it.dates.filter(function (k) { return !passed(k); });
    return up[0] || null;
  }
  function placeTag(it) {
    var p = place(it);
    if (p === "none") return "";
    var l = it.links.slice().sort(function (a, b) { return (b.strength === "strong") - (a.strength === "strong") || Math.abs(a.w - state.cw) - Math.abs(b.w - state.cw); })[0];
    var word = p === "now" ? "This week" : p === "done" ? "Covered" : "Later";
    var more = it.links.length > 1 ? ' <span class="nw-lmore">+' + (it.links.length - 1) + "</span>" : "";
    return '<a class="nw-lesson" data-p="' + p + '" href="' + lessonHref(l) + '" title="' + esc(l.why) + '">' +
      '<span class="nw-lp">' + word + "</span>" + esc(l.label) + " " + esc(l.t) +
      (l.strength === "strong" ? '<span class="nw-chg" title="The lesson states something this story changes">changes a fact</span>' : "") + more + "</a>";
  }
  function meta(it, withOrg) {
    var org = it.sources[0] ? it.sources[0].org : "";
    return '<p class="nw-meta">' + (it.badge === "act_now" ? '<span class="nw-badge" data-b="' + it.badge + '">' + BADGE[it.badge] + "</span>" : "") +
      (withOrg ? "<span>" + esc(org) + '</span><span aria-hidden="true">·</span>' : "") + "<span>" + SECT[it.section] + "</span>" + (it.published ? '<span aria-hidden="true">·</span><time datetime="' + it.published + '">' + md(it.published) + "</time>" : "") +
      (it.flags.length ? '<span class="nw-flag" title="' + esc(it.flags.join("; ")) + '">' + esc(it.flags[0]) + "</span>" : "") + "</p>";
  }
  function dateLine(it) {
    var k = nextDate(it);
    return k ? '<p class="nw-due"><time datetime="' + k.date + '">' + md(k.date) + "</time> " + esc(k.label) + ' <span>' + inDays(daysTo(k.date)) + "</span></p>" : "";
  }
  // The article's own address, used only when it is https with no user name or password; otherwise no link.
  function srcUrl(it) {
    var u = it.sources[0] && it.sources[0].url;
    if (!u) return "";
    try { var x = new URL(u); return x.protocol === "https:" && !x.username && !x.password ? x.href : ""; } catch (e) { return ""; }
  }
  function outLink(href, cls, label, body) {
    return '<a' + (cls ? ' class="' + cls + '"' : "") + ' href="' + esc(href) + '" target="_blank" rel="noopener"' + (label ? ' aria-label="' + label + '"' : "") + ">" + body + "</a>";
  }
  function actions(it, big) {
    var org = it.sources[0] ? it.sources[0].org : "the source", u = srcUrl(it);
    return '<div class="nw-acts">' +
      (u ? outLink(u, "nw-read" + (big ? " btn btn-primary" : ""), big ? "" : "Read the article on " + esc(org) + " (opens in a new tab)", (big ? "Read on " + esc(org) : "Read article") + ARROW) : "") +
      '<button type="button" class="nw-ask' + (big ? " btn btn-quiet" : "") + '" data-ask-open data-ask-q="' + esc("What does this mean for me: " + it.headline) + '">' + SPARK + "Ask about this</button></div>";
  }
  function card(it) {
    return '<li class="nw-item" data-badge="' + it.badge + '">' + thumb(it) +
      '<div class="nw-body">' + meta(it) +
      '<h3 class="nw-h">' + (srcUrl(it) ? outLink(srcUrl(it), "", "", esc(it.headline)) : '<span class="nw-ht">' + esc(it.headline) + "</span>") + "</h3>" +
      '<p class="nw-sum">' + esc(dek(it)) + "</p>" + dateLine(it) +
      '<div class="nw-tail">' + placeTag(it) + actions(it, false) + "</div></div></li>";
  }
  function leadCard(it) {
    return '<article class="nw-leadc" data-badge="' + it.badge + '" aria-labelledby="nw-lh">' + thumb(it, true) +
      '<div class="nw-body"><p class="nw-lk">Top story</p>' + meta(it, true) +
      '<h2 class="nw-h" id="nw-lh">' + esc(it.headline) + "</h2>" +
      '<p class="nw-sum">' + esc(dek(it)) + "</p>" + dateLine(it) +
      (placeTag(it) ? '<div class="nw-tail">' + placeTag(it) + "</div>" : "") + actions(it, true) + "</div></article>";
  }

  var ORDER = { act_now: 0, plan: 1, fyi: 2, background: 3 };
  function render() {
    var w = N[state.week];
    var live = w.items.filter(function (it) { return !it.superseded && (state.section === "all" || it.section === state.section); });
    var n = { all: live.length, now: 0, later: 0, done: 0 };
    live.forEach(function (it) { var p = place(it); if (n[p] !== undefined) n[p]++; });
    $("#nw-course").innerHTML = COURSE.map(function (c) {
      return '<button type="button" class="nw-sb" data-f="course" data-v="' + c.v + '">' + c.t + ' <span class="nw-sn">' + n[c.v] + "</span></button>";
    }).join("");
    syncChips();
    var shown = live.filter(function (it) { return state.course === "all" || place(it) === state.course; });
    shown.sort(function (a, b) { return ORDER[a.badge] - ORDER[b.badge] || (a.published < b.published ? 1 : -1); });
    var top = shown[0];
    lead.innerHTML = top ? leadCard(top) : "";
    var rest = shown.slice(1);
    list.innerHTML = rest.map(card).join("") ||
      (shown.length ? "" : '<li class="nw-empty">Nothing here for Week ' + state.cw + '. <button type="button" class="linkish" data-f="course" data-v="all">Show everything</button></li>');
    count.textContent = state.course === "all" && state.section === "all" ? "" :
      shown.length + (shown.length === 1 ? " story" : " stories") + " shown of " + w.items.filter(function (it) { return !it.superseded; }).length;
    var sup = w.items.filter(function (it) { return it.superseded; });
    older.hidden = !sup.length;
    if (sup.length) {
      older.querySelector("summary").textContent = sup.length + (sup.length === 1 ? " story has" : " stories have") + " a newer update in a later week";
      older.querySelector("ul").innerHTML = sup.map(function (it) { return "<li>" + esc(it.headline) + "</li>"; }).join("");
    }
    var all = w.items.filter(function (it) { return !it.superseded; });
    var act = all.filter(function (it) { return it.badge === "act_now"; }).length;
    var mine = all.filter(function (it) { return place(it) === "now"; }).length;
    $("#nw-kick").textContent = "AI news brief · " + span(w);
    $("#nw-glance").innerHTML = "<b>" + all.length + "</b> stories · <b>" + act + "</b> to act on now · <b>" + mine + "</b> for your week";
  }

  (function () {
    var seen = {}, all = [];
    N.forEach(function (w) { w.items.forEach(function (it) { if (!it.superseded) it.dates.forEach(function (k) {
      var key = k.date + k.label; if (!passed(k) && !seen[key]) { seen[key] = 1; all.push({ k: k, it: it }); }
    }); }); });
    all.sort(function (a, b) { return a.k.date < b.k.date ? -1 : 1; });
    $("#nw-dates").innerHTML = all.slice(0, 8).map(function (x) {
      var p = x.k.date.split("-"), d = daysTo(x.k.date);
      return '<li class="nw-dt" data-sec="' + x.it.section + '"><time datetime="' + x.k.date + '"><span class="nw-dm">' + MON[+p[1] - 1] + '</span><span class="nw-dd">' + (+p[2]) + "</span></time>" +
        '<span class="nw-dn">' + (d <= 60 ? inDays(d) : p[0]) + '</span><span class="nw-dl">' + esc(x.k.label) + "</span></li>";
    }).join("");
  })();

  function lessonsOf(w) {
    var m = {};
    w.items.forEach(function (it) {
      if (it.superseded) return;
      it.links.forEach(function (l) {
        var x = m[l.id] || (m[l.id] = { id: l.id, w: l.w, d: l.d, label: l.label, t: l.t, strong: 0, n: 0 });
        x.n++; if (l.strength === "strong") x.strong++;
      });
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return (b.strong - a.strong) || (a.id < b.id ? -1 : 1); });
  }

  var STOP = "what does this mean that with from have will which about there their them they your into when where does should would could make need".split(" ");
  function terms(s) { return (String(s).toLowerCase().match(/[a-z0-9.]{3,}/g) || []).filter(function (w) { return STOP.indexOf(w) < 0; }); }
  var DOCS = [];
  N.forEach(function (w) { w.items.forEach(function (it) { if (!it.superseded) DOCS.push({ it: it, w: w, t: terms(it.headline + " " + it.headline + " " + it.summary + " " + it.tags.join(" ") + " " + it.links.map(function (l) { return l.t; }).join(" ")) }); }); });
  function search(q, k) {
    var qt = terms(q);
    return DOCS.map(function (d) {
      var s = 0; qt.forEach(function (x) { var n = d.t.filter(function (y) { return y === x; }).length; if (n) s += 1 + Math.log(n); });
      return { d: d, s: s };
    }).filter(function (r) { return r.s >= 2; }).sort(function (a, b) { return b.s - a.s || (a.d.it.published < b.d.it.published ? 1 : -1); }).slice(0, k);
  }
  function cite(r, i) {
    var it = r.d.it;
    var first = it.summary.split(/(?<=\.)\s/)[0];
    return '<li><strong>[' + (i + 1) + "] " + esc(it.headline) + "</strong> <span class=\"nw-ac-m\">" + esc(it.sources[0] ? it.sources[0].org : "") + (it.published ? ", " + md(it.published) : "") + "</span><br>" + esc(first) +
      (it.flags.length ? ' <em>' + esc(it.flags.join("; ")) + ".</em>" : "") +
      (it.links.length ? '<br><span class="nw-ac-m">Touches ' + it.links.map(function (l) { return esc(l.label + " " + l.t); }).join(", ") + "</span>" : "") + "</li>";
  }
  window.FDE_ASK_HOOK = function (q) {
    var lq = q.toLowerCase();
    if (/deadline|date|due|coming/.test(lq)) {
      var ds = [];
      DOCS.forEach(function (d) { d.it.dates.forEach(function (k) { if (!passed(k) && (!/complian|law|legal|regulat/.test(lq) || d.it.section === "compliance")) ds.push({ k: k, it: d.it }); }); });
      ds.sort(function (a, b) { return a.k.date < b.k.date ? -1 : 1; });
      if (ds.length) return "<p>From the brief, the next dates" + (/complian|law|legal|regulat/.test(lq) ? " for compliance" : "") + ":</p><ul>" + ds.slice(0, 5).map(function (x) {
        return "<li><strong>" + md(x.k.date) + ":</strong> " + esc(x.k.label) + (x.it.flags.length ? " <em>(" + esc(x.it.flags[0]) + ")</em>" : "") + "</li>";
      }).join("") + "</ul><p class=\"ask-mock\">Draft reply built from this page's brief data.</p>";
    }
    if (/act on|act now|urgent|right away/.test(lq)) {
      var an = N[state.week].items.filter(function (it) { return !it.superseded && it.badge === "act_now"; });
      if (an.length) return "<p>In the " + esc(span(N[state.week])) + " brief, " + (an.length === 1 ? "one story needs" : an.length + " stories need") + " action now:</p><ol class=\"nw-ac\">" +
        an.map(function (it, i) { return cite({ d: { it: it } }, i); }).join("") + "</ol><p class=\"ask-mock\">Draft reply built from this page's brief data.</p>";
    }
    var wk = /week (\d+)/.exec(lq), mine = /my lesson|my course|affect|touch|change/.test(lq);
    if (mine) {
      var w = N[state.week], ls = lessonsOf(w).filter(function (l) { return !wk || l.w === +wk[1]; });
      if (ls.length) return "<p>In the " + esc(span(w)) + " brief, these lessons are touched" + (wk ? " in Week " + esc(wk[1]) : "") + ":</p><ul>" + ls.map(function (l) {
        return "<li><strong>" + esc(l.label + " " + l.t) + ":</strong> " + (l.strong ? l.strong + " stated fact changes" : "related, no stated fact changes") + "</li>";
      }).join("") + "</ul><p>Lessons marked as changing a fact are being updated; until then, trust the brief's date over the lesson's.</p><p class=\"ask-mock\">Draft reply built from this page's brief data.</p>";
    }
    var r = search(q, 3);
    if (!r.length) return "<p>The brief archive doesn&rsquo;t cover that yet. It covers " + esc(md(N[N.length - 1].from)) + " to " + esc(md(N[0].to)) + ", " + N.length + " weekly issues.</p><p class=\"ask-mock\">Draft reply built from this page's brief data.</p>";
    return "<p>Here&rsquo;s what the brief has, newest and closest first:</p><ol class=\"nw-ac\">" + r.map(cite).join("") + "</ol>" +
      "<p>Live, the assistant writes one answer from these stories and cites them as [1], [2]. It never answers past what they say.</p><p class=\"ask-mock\">Draft reply built from this page's brief data.</p>";
  };

  render();
})();
