/* AI news, the rules both pages share: FDE_NEWS. No page access except ownWeek().
   weeks  window.NEWS, newest brief first. today  "YYYY-MM-DD" on the visitor's own calendar.
   A story may carry one optional object, story.lines, with short words written for the page:
     { head, why, act, pic: { kind, words }, steps: [{ date, title, say, shut, tag }], road: { from, old, now, to: [] } }
   Any part that is missing or malformed is ignored on its own (news-pics.js checks pic). */
(function (root) {
  "use strict";
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var SECTION = { dev: "Tools and models", practice: "How teams work", compliance: "Rules and risk" };
  var BADGE = { act_now: 0, plan: 1, fyi: 2, background: 3 };
  var PICKS = 6;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- dates ---------- */
  function today(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function isDate(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)); }
  function daysTo(date, now) { return Math.round((Date.parse(date) - Date.parse(now)) / 864e5); }
  function daysLeft(date, now) {
    var n = daysTo(date, now);
    return n < 0 ? "This date has passed" : n === 0 ? "Today" : n === 1 ? "Tomorrow" : n + " days left";
  }
  function month(date) { return MON[+date.slice(5, 7) - 1]; }
  function md(date) { return month(date) + " " + (+date.slice(8, 10)); }
  function full(date) { return md(date) + ", " + date.slice(0, 4); }
  // The year shows only when "Dec 11" alone could be read as the wrong one.
  function soon(date, now) { return Math.abs(daysTo(date, now)) > 180 ? full(date) : md(date); }
  function span(week) { return md(week.from) + " to " + (week.from.slice(0, 7) === week.to.slice(0, 7) ? +week.to.slice(8, 10) : md(week.to)); }
  function byDate(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }
  // A story's dates that can be read as dates.
  function dates(story) { return (story.dates || []).filter(function (k) { return isDate(k.date); }); }
  function nextDate(story, now) { return dates(story).filter(function (k) { return daysTo(k.date, now) >= 0; }).sort(byDate)[0] || null; }
  function lastDate(story) { return dates(story).sort(byDate).pop() || null; }

  /* ---------- order and picks ---------- */
  function touches(story, w) { return story.links.some(function (l) { return l.w === w; }); }
  // What to act on first, then the learner's own week, then the newest.
  function order(stories, own) {
    return stories.slice().sort(function (a, b) {
      return BADGE[a.badge] - BADGE[b.badge] || (own ? touches(b, own) - touches(a, own) : 0) ||
        (String(b.published || "") < String(a.published || "") ? -1 : String(b.published || "") > String(a.published || "") ? 1 : 0);
    });
  }
  // Every story, newest brief first: the order "Next" follows.
  function all(weeks) { return weeks.reduce(function (list, w) { return list.concat(order(w.items, 0)); }, []); }
  function lead(weeks) {
    var w = weeks[0];
    return (w && order(w.items.filter(function (s) { return !s.superseded; }), 0)[0]) || null;
  }
  function find(weeks, id) { return all(weeks).filter(function (s) { return s.id === id; })[0] || null; }
  function next(weeks, id) {
    var list = all(weeks), at = list.findIndex(function (s) { return s.id === id; });
    return list.length > 1 ? list[(at + 1) % list.length] : null;
  }
  function weekOf(weeks, id) { return weeks.filter(function (w) { return w.items.some(function (s) { return s.id === id; }); })[0] || null; }
  function updates(weeks, id) { return all(weeks).filter(function (s) { return s.superseded === id; }); }
  function inSection(weeks, section) { return all(weeks).filter(function (s) { return s.section === section; }); }
  function inWeek(weeks, w) { return all(weeks).filter(function (s) { return touches(s, w); }); }

  // Dates still ahead, soonest first: [{ date, label, story }], one entry per date and label.
  function upcoming(weeks, now) {
    var seen = {}, list = [];
    all(weeks).forEach(function (s) {
      dates(s).forEach(function (k) {
        var key = k.date + " " + k.label;
        if (daysTo(k.date, now) < 0 || seen[key]) return;
        seen[key] = true;
        list.push({ date: k.date, label: k.label, story: s });
      });
    });
    return list.sort(byDate);
  }

  // The front page before any filter: { lead, rest, shown, title }. rest is this week without the lead.
  // hasPicture(story) says whether a story has more to draw than its source's name.
  function home(weeks, now, own, hasPicture) {
    var top = lead(weeks), rest = weeks[0] ? order(weeks[0].items.filter(function (s) { return s !== top; }), own) : [];
    var shown = rest.filter(hasPicture), title = "More this week";
    if (shown.length < PICKS) {
      var ahead = upcoming(weeks, now).map(function (d) { return d.story; }).filter(function (s, i, list) {
        return list.indexOf(s) === i && s !== top && rest.indexOf(s) < 0;
      });
      if (ahead.length) title = "More this week, and dates still ahead";
      shown = shown.concat(ahead).slice(0, PICKS);
      shown = shown.concat(rest.filter(function (s) { return shown.indexOf(s) < 0; }));
    }
    return { lead: top, rest: rest, shown: shown.slice(0, PICKS), title: title };
  }

  /* ---------- words ---------- */
  // A stop ends a sentence only before a space, and not after an abbreviation or an initial.
  var SHORT = /^(?:(?:[a-z]\.)+[a-z]?|mr|mrs|ms|dr|prof|st|vs|etc|inc|ltd|corp|co|no|nos|approx|est|fig|sec|art|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)$/i;
  function firstSentence(text) {
    var s = String(text || "").trim(), stop = /([.!?])["'”’)\]]*\s+(?=\S)/g, m;
    while ((m = stop.exec(s))) {
      var word = s.slice(0, m.index).split(/\s/).pop().replace(/^["'“‘([]+/, "");
      if (m[1] !== "." || !(SHORT.test(word) || /^[A-Za-z]$/.test(word))) return s.slice(0, m.index + m[0].length).trim();
    }
    return s;
  }
  function str(v) { return typeof v === "string" ? v.trim() : ""; }
  function obj(v) { return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
  // The two-way picture needs both road and steps, whole; otherwise null.
  function roadOf(l) {
    var r = obj(l.road), steps = Array.isArray(l.steps) ? l.steps.map(obj) : [], to = Array.isArray(r.to) ? r.to.map(str) : [];
    var ok = str(r.from) && str(r.old) && str(r.now) && to.length >= 1 && to.length <= 3 && to.every(Boolean) &&
      steps.length >= 2 && steps.length <= 4 && steps.every(function (s) { return isDate(s.date) && str(s.title) && str(s.say); });
    return ok ? { from: str(r.from), old: str(r.old), now: str(r.now), to: to, steps: steps.map(function (s) {
      return { date: s.date, title: str(s.title), say: str(s.say), shut: s.shut === true, tag: str(s.tag) };
    }).sort(byDate) } : null;
  }
  function lines(story) {
    var l = obj(story.lines);
    return { head: str(l.head), why: str(l.why), act: str(l.act), road: roadOf(l) };
  }
  function headline(story) { return lines(story).head || story.headline; }
  // The step the picture rests on: the next change still ahead, or the last one.
  function restStep(steps, now) {
    var i = steps.findIndex(function (s) { return daysTo(s.date, now) >= 0; });
    return i < 0 ? steps.length - 1 : i;
  }

  /* ---------- lessons and links ---------- */
  function lessonName(link, own) { return (link.w === own ? "Your week" : "Week " + link.w) + ", Day " + link.d; }
  function linkFor(story, own, w) {
    var l = story.links;
    return l.filter(function (x) { return x.w === w; })[0] || l.filter(function (x) { return x.w === own; })[0] ||
      l.filter(function (x) { return x.strength === "strong"; })[0] || l[0] || null;
  }
  function safeUrl(url) {
    if (!url) return "";
    try { var x = new URL(url); return x.protocol === "https:" && !x.username && !x.password ? x.href : ""; } catch (e) { return ""; }
  }
  function isId(id) { return /^\d{4}-w\d{2}-[a-z]+-\d+$/.test(id); }
  function hrefOf(story) { return "news-story.html#" + encodeURIComponent(story.id); }

  // 0 when unknown. The shell answers "Week 1" for a browser that has never seen this learner's progress, so that
  // answer counts only once some day is on record here.
  function ownWeek(win) {
    var F = win.FDE, me;
    try { me = win.FDE_getIdentity ? win.FDE_getIdentity() : JSON.parse(win.localStorage.getItem("fde_identity") || "null"); } catch (e) { return 0; }
    if (!me || me.role !== "learner" || !F || !Object.keys(F.get("days", null) || {}).length) return 0;
    var day = F.currentDay();
    return day ? day.w : 0;
  }

  root.FDE_NEWS = {
    SECTION: SECTION, esc: esc, today: today, daysTo: daysTo, daysLeft: daysLeft, month: month, md: md, full: full, soon: soon, span: span,
    dates: dates, nextDate: nextDate, lastDate: lastDate, order: order, all: all, lead: lead, find: find, next: next, weekOf: weekOf, updates: updates,
    inSection: inSection, inWeek: inWeek, upcoming: upcoming, home: home, firstSentence: firstSentence, lines: lines, headline: headline,
    restStep: restStep, lessonName: lessonName, linkFor: linkFor, safeUrl: safeUrl, isId: isId, hrefOf: hrefOf, ownWeek: ownWeek
  };
})(typeof window === "undefined" ? globalThis : window);
