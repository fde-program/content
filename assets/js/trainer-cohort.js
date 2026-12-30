/* Cohort setup on the trainer desk: one pop-up for a cohort's first class day, Zoom link and days off, and for adding
   a cohort. trainer-desk.js opens it and passes in its own schedule, due-day and save rules. */
(function (root) {
  "use strict";

  /* What a day can be marked. Pressing the mark a day already has clears it, so there is no "class day" mark.
     The three timed ones are drawn only for a cohort record that carries an events list. */
  var OFF = { k: "off", w: "No class", i: "x" };
  var TIMED = [{ k: "qc", w: "QC", i: "eye" }, { k: "portfolio", w: "Portfolio", i: "tree" }, { k: "meeting", w: "Meeting", i: "cal" }];
  var ZONE = "America/New_York"; // every time typed here is US Eastern, and the panel says so
  function kindsOf(marks) { return marks ? [OFF].concat(TIMED) : [OFF]; }
  var P = {
    ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
    eye: '<path d="M2.5 12S6 6.2 12 6.2 21.5 12 21.5 12 18 17.8 12 17.8 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/>',
    tree: '<rect x="3.5" y="3.5" width="5" height="5" rx="1"/><rect x="15.5" y="3.5" width="5" height="5" rx="1"/><rect x="9.5" y="15.5" width="5" height="5" rx="1"/><path d="M6 8.5v3.5h12V8.5M12 12v3.5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.500l-11 11"/>',
    miss: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.2 2.2"/>',
    bad: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    fix: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.2v.3"/>',
    due: '<path d="M6 21V4h12l-3 4.5 3 4.500H6"/>',
    two: '<rect x="4" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M8.5 5.5a1.5 1.5 0 0 1 1.5-1.500h8.500a1.5 1.5 0 0 1 1.500 1.500V14a1.5 1.5 0 0 1-1.500 1.500"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.500v4M15.5 3.500v4"/>'
  };
  function ic(n) { return '<svg class="dk-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + P[n] + "</svg>"; }
  var MONTHS = "January February March April May June July August September October November December".split(" ");
  var WEEKDAYS = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" ");
  var ADD = "/trainer/cohort/add", SAVE = "/trainer/cohort/schedule";
  /* What was sent and never confirmed, until the page closes: new cohorts by number (as typed), and dates by cohort. */
  var adds = new Map(), saves = new Map();

  function copy(o) { var out = {}; Object.keys(o).forEach(function (k) { out[k] = o[k]; }); return out; }
  /* "14:30" as the trainer reads it back. */
  function clock(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return m ? (Number(m[1]) % 12 || 12) + ":" + m[2] + " " + (Number(m[1]) < 12 ? "AM" : "PM") : ""; }
  function hasTime(e) { return /^\d{1,2}:\d{2}$/.test(e.time || ""); }
  function and(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function plain(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function same(a, b) { return !!plain(a) && plain(a) === plain(b); }
  function numberOf(s) { return plain(s).replace(/^(cohort(?=.)|c(?=\d))/, ""); }
  function called(c) { var w = typeof c === "string" ? c.trim() : c.label || c.slug; return /^cohort\b/i.test(w) ? w : "Cohort " + w; }
  function named(cohorts, text) { return cohorts.find(function (c) { return same(c.slug, text) || same(c.label, text) || same(c.label, "cohort" + text); }) || null; }
  /* Only a 4xx answer proves that nothing was saved. */
  function refused(res) { return res.status >= 400 && res.status < 500; }
  /* Says which new cohorts were never confirmed and still aren't in the list, or "". */
  function unconfirmed(cohorts) {
    var list = Array.from(adds.values()).filter(function (n) { return !named(cohorts, n); }).map(called);
    return list.length ? "Adding " + and(list) + " couldn’t be confirmed. To check, enter " + (list.length === 1 ? "it" : "each") + " again as a new cohort: the list is read before anything is sent." : "";
  }

  var MAKE_UP = '<div class="dk-cf-mu" role="group" aria-labelledby="dk-cf-mu-h" hidden><h4 id="dk-cf-mu-h">Make up the day</h4>' +
    '<div class="dk-cf-mu-sw"><button type="button" data-mk="crunch" aria-pressed="false">Crunch</button><button type="button" data-mk="shift" aria-pressed="false" aria-describedby="dk-cf-mu-by">Shift</button></div>' +
    '<p class="dk-cf-mu-say" role="status"></p><div class="dk-cf-mu-t"></div><p class="dk-cf-h" id="dk-cf-mu-by"></p></div>';

  var MAX_TIMES = 4;
  /* When class starts, each class day. Drawn only for a cohort record that carries a classTimes list. */
  var TIMES = '<section class="dk-cf-times" aria-labelledby="dk-ct-h"><h3 id="dk-ct-h">Class times</h3><div class="dk-cf-tl"></div><button type="button" class="btn btn-sm" data-ct-add>Add a time</button>' +
    '<span class="tz">Eastern time</span><p>Learners see their own time zone.</p></section>';

  /* The classes of the one picked day, each with its own start for that day. Filled by drawClasses. */
  var CLASSES = '<div class="dk-cf-mv" role="group" aria-labelledby="dk-mv-h" hidden><h5 id="dk-mv-h">Classes this day, US Eastern</h5><div></div></div>';

  function skeleton(kit, rec, start, zoom, keeps, marks, timed) {
    var esc = kit.esc, st = function (k) { return '<span class="dk-cf-st" data-st="' + k + '"></span>'; };
    var entry = function (k, name, id, field, help) {
      return '<div class="dk-cf-e" data-e="' + k + '"><div class="dk-cf-l">' + (field ? '<label for="' + id + '">' + name + "</label>" : "<span>" + name + "</span>") + st(k) + "</div>" +
        (field || "") + '<p class="dk-cf-h" id="' + id + '-h">' + help + '</p><p class="dk-cf-x" id="' + id + '-x" role="status" aria-live="polite" aria-atomic="true"></p></div>';
    };
    var number = rec ? '<div class="dk-cf-e" data-e="num">' + fixedNumber(esc, rec) + "</div>" :
      entry("num", "Cohort number", "dk-num", '<input id="dk-num" type="text" placeholder="Like 2491" autocomplete="off" spellcheck="false" aria-describedby="dk-num-h">', "Check it. It can’t be changed here later.");
    return '<form class="dk-cf" id="dk-s-form" novalidate>' +
      '<div class="dk-cf-top"><h2 id="dk-s-h" tabindex="-1">Configure cohort</h2><p id="dk-s-sub"></p>' +
        '<button type="button" class="icon-btn" data-x aria-label="Close">' + ic("x") + "</button></div>" +
      '<div class="dk-cf-b"><div class="dk-cf-en">' + number +
        entry("start", "First class day", "dk-start", '<input id="dk-start" type="date" value="' + esc(start) + '" aria-describedby="dk-start-h">', "") +
        entry("zoom", "Class Zoom link", "dk-zoom", '<input id="dk-zoom" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://…zoom.us/j/…" value="' + esc(zoom) + '" aria-describedby="dk-zoom-h">', "Adds a Join class button. Empty hides it.") +
      "</div>" + (timed ? TIMES : "") +
      '<section class="dk-cf-off" data-e="dates" aria-labelledby="dk-off-h"><div class="dk-cf-oh"><div><h3 id="dk-off-h" tabindex="-1">' + (marks ? "Special dates" : "Days off") + "</h3>" +
        '<p class="dk-cf-h" id="dk-off-help">' + (marks ? "Days off, plus the QC, portfolio and meeting days learners see on Home." : "Holidays and other weekdays with no class.") +
        '</p><p class="dk-cf-x" id="dk-off-x" role="status" aria-live="polite" aria-atomic="true"></p></div>' +
        '<label class="chk" hidden><input type="checkbox" id="dk-none" aria-describedby="dk-off-x"> No days off</label>' + st("dates") + "</div>" +
        '<div class="dk-cf-left" id="dk-left" hidden></div>' +
        '<p class="dk-cf-first">' + ic("cal") + "<span><b>Pick the first class day first.</b> The calendar opens here once it’s in.</span></p>" +
        '<div class="dk-cf-cols" hidden><div class="dk-cf-cal"></div><div class="dk-cf-day" role="group" aria-label="Picked days">' +
          '<div class="dk-cf-now" role="status"></div>' + (timed ? CLASSES : "") + '<div class="dk-cf-k" role="group" aria-label="How this day is marked">' +
          kindsOf(marks).map(function (k) { return '<button type="button" data-t="' + k.k + '" aria-pressed="false">' + ic(k.i) + k.w + "</button>"; }).join("") + "</div>" +
          (marks ? '<div class="dk-cf-tm" hidden><label for="dk-time">Time, US Eastern</label><input id="dk-time" type="time" aria-describedby="dk-cf-tm-x"><p class="dk-cf-x" id="dk-cf-tm-x" role="status"></p></div>' : "") +
          '<p class="dk-cf-r" role="status"></p>' + (keeps ? MAKE_UP : "") +
          '<div class="dk-cf-ty"><label for="dk-type">Or type dates</label><input id="dk-type" type="text" placeholder="Jan 18, Feb 2 to Feb 4" autocomplete="off" spellcheck="false" aria-describedby="dk-type-x"><button type="button" class="btn" data-pick>Pick</button></div>' +
          '<p class="dk-cf-x" id="dk-type-x" role="status"></p></div></div></section></div>' +
      '<div class="dk-cf-f"><p class="dk-cf-line" id="dk-s-line" role="status"></p><p class="tr-err" id="dk-s-err" role="status" aria-live="polite" aria-atomic="true"></p>' +
        '<div class="dk-cf-acts"><button type="button" class="btn" data-again hidden>Add it again</button><button type="button" class="btn" data-x>Cancel</button><button type="submit" class="btn go">Save</button></div>' +
        '<div class="dk-cf-ask" hidden><p id="dk-ask"><b>Close without saving?</b> What you changed here will be lost.</p><div class="dk-cf-acts"><button type="button" class="btn go" data-keep aria-describedby="dk-ask">Keep editing</button><button type="button" class="btn" data-drop>Close without saving</button></div></div>' +
      "</div></form>";
  }
  function fixedNumber(esc, rec) {
    return '<div class="dk-cf-l"><span>Cohort number</span><span class="dk-cf-st" data-st="num"></span></div><p class="dk-cf-no" id="dk-num">' + esc(rec.label || rec.slug) + '</p><p class="dk-cf-h">Set when the cohort was added.</p>';
  }

  /* o.c: the cohort to change, or null for a new one. o.added(slug) runs as soon as a new one exists. */
  function open(kit, o) {
    var rec = o.c || null, fresh = !rec, today = kit.today;
    var num = "", start = (rec && rec.start) || "", zoom = (rec && rec.zoom) || "", off = rec && Array.isArray(rec.holidays) ? rec.holidays.slice() : [], none = false;
    /* A record with a shiftedDays list can keep how each day off is made up. Without one, everything below works as if there were no choice. */
    var MU = root.FDEMakeUp, keeps = !!(MU && rec && Array.isArray(rec.shiftedDays)), shifted = keeps ? rec.shiftedDays.slice() : [];
    /* The same for events: a record that carries the list can mark QC, portfolio and meeting days. Entries this
       trainer doesn't touch go back exactly as they came, extra fields and all. */
    var marks = !!(rec && Array.isArray(rec.events)), events = marks ? rec.events.map(copy) : [];
    /* And for class times: { time, zone }, one for each session of a class day. */
    var timed = !!(rec && Array.isArray(rec.classTimes)), times = timed ? rec.classTimes.map(copy) : [];
    /* And for one class on one day: { date, time, to, zone }. time is its usual start, to the new one, or "" when it's cancelled. */
    var moves = timed && Array.isArray(rec.classChanges), changes = moves ? rec.classChanges.map(copy) : [];
    var cal = null, picked = [], over = true, focus = "", anchor = "", view = "", several = false, from = "", dragged = false;
    var tried = false, busy = false, asked = "", back = null, held = [];
    var typedDays = ""; // days picked by typing with no kind yet: "new", then "told" once Save has stopped for them
    var was = plan(), had = choices(was), hadEvents = eventsJSON(), hadTimes = timesJSON(), hadChanges = changesJSON(), last = rec && saves.get(rec.slug);
    if (last) { start = last.start; zoom = last.zoom; off = last.off.slice(); if (keeps) shifted = last.shifted; if (marks && last.events) events = last.events.map(copy); if (timed && last.times) times = last.times.map(copy); if (moves && last.changes) changes = last.changes.map(copy); }

    var d = kit.dialog("dk-sched-dlg", "dk-s-h dk-s-sub");
    d.classList.add("dk-setup");
    d.innerHTML = skeleton(kit, rec, start, zoom, keeps, marks, timed);
    var form = d.querySelector("#dk-s-form"), $ = function (q) { return form.querySelector(q); };
    drawTimes();
    var first = now();

    function real(s) { return kit.ISO.test(s) && kit.iso(kit.parse(s)) === s; } // a year still being typed reads as 0002
    function add(s, n) { var x = kit.parse(s); x.setDate(x.getDate() + n); return kit.iso(x); }
    function nth(s) { return (kit.parse(s).getDay() + 6) % 7; }
    function weekend(s) { return nth(s) > 4; }
    function short(s) { return MONTHS[Number(s.slice(5, 7)) - 1].slice(0, 3) + " " + Number(s.slice(8)); }
    /* Every class day worked out once. at(date) is all the calendar, the side column and the labels read about a day:
       its words, the week that starts there (or 0), whether a pull request is due, whether it has two lessons, and
       whether lessons already taught in its week leave open which one it has. A week that can't hold its lessons shows none. */
    function plan() {
      var p = real(start) ? keeps ? madeUp(upPlan(shifted)) : counted(kit.schedule(start, off)) : null, a = start;
      if (!p || !p.first) return null;
      while (weekend(a)) a = add(a, 1);
      p.from = a; p.start = start;
      return p;
    }
    function counted(sch) {
      var no = {}, p = { first: sch[0], last: sch[sch.length - 1] };
      sch.forEach(function (s, i) { no[s] = i + 1; });
      p.at = function (s) {
        var n = no[s];
        /* The calendar weeks class runs in: each has a pull request day, whether or not that day is off. */
        return { words: n ? kit.dayName(n) : "No class", week: n % 5 === 1 ? Math.ceil(n / 5) : 0, due: due(s) === s && add(s, 6 - nth(s)) >= p.first && add(s, -nth(s)) <= p.last };
      };
      p.dues = function () { var out = {}; sch.forEach(function (s) { var at = due(s); out[at] = Math.ceil(sch.filter(function (x) { return x <= at; }).length / 5); }); return JSON.stringify(out); };
      return p;
    }
    /* A cohort with more time for a week has its pull request on its own date, not the week's last class day. */
    function byWhen(s) { return nth(s) === 0 && due(add(s, -7)) === s ? "by the end of the day" : "at noon"; }
    function prOn(week) { var d = week.pr && due(week.pr); return d && nth(d) !== 4 ? d : week.pr; }
    function madeUp(up) {
      var prs = weeksOf(up).filter(function (w) { return !up.weeks[w].left; }).map(function (w) { return prOn(up.weeks[w]); });
      return { first: up.first, last: up.last, up: up,
        at: function (s) {
          if (!up.on[s]) return { words: "No class", week: 0 };
          /* A passed day keeps what the saved plan had: marking a day off now can't have doubled it. */
          var kept = was && was.up && was.start === start ? was.up : up, src = s <= today && kept.on[s] ? kept : up, w = up.weekOf[s], week = up.weeks[w], n = src.on[s];
          var taught = s > today && week.days.some(function (x) { return x <= today && String(kept.on[x]) !== String(up.on[x]); });
          var full = src.weeks[w].left > 0;
          return { words: !n.length ? weekName(w) + ", " + (s === up.last ? "final delivery" : "spare day") : full || taught ? weekName(w) : kit.dayName(n[0]) + (n[1] ? " and Day " + ((n[1] - 1) % 5 + 1) : ""),
            week: week.days[0] === s ? w : 0, due: prs.indexOf(s) > -1, two: n.length === 2 && !full, taught: taught };
        },
        dues: function () { return JSON.stringify(weeksOf(up).map(function (w) { return up.weeks[w].pr; })); } };
    }
    function weeksOf(up) { return Object.keys(up.weeks).map(Number); }
    function upPlan(list, days) { return MU.plan(start, days || off, list, MU.RULES.ltm); }
    function shiftedOff() { return shifted.filter(function (s, i) { return off.indexOf(s) > -1 && shifted.indexOf(s) === i; }).sort(); }
    /* The shifts to save, without those the plan p can't give. */
    function standing(p) { return shiftedOff().filter(function (s) { return !p || !p.up.how[s] || p.up.how[s] === "shift"; }); }
    function choices(p) { return keeps ? JSON.stringify([off.slice().sort(), standing(p)]) : ""; }
    function typing() { return $("#dk-type").value.trim(); }
    function now() { return JSON.stringify([num.trim(), start, zoom.trim(), off.slice().sort(), none, typing(), !!typedDays, shiftedOff(), eventsJSON(), timesJSON(), changesJSON()]); }
    function inside(s) { return !!cal && !weekend(s) && s >= cal.from && s <= cal.last; }
    function can(s) { return inside(s) && s > today; }
    function eventAt(s) { return events.filter(function (e) { return e.date === s; })[0] || null; }
    function byDate(list) { return list.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); }
    /* A mark still without its time never goes: Save stops for one on a class day, and one on any other day means nothing. */
    function eventsOut() { return byDate(events.filter(hasTime)); }
    function eventsJSON() { return marks ? JSON.stringify(eventsOut()) : ""; }
    /* A change counts while its day has class and that class is still one of the class times. */
    function changesOut() {
      var usual = timesOut().map(function (t) { return t.time; });
      return byDate(changes.filter(function (c) { return c.date <= today || (off.indexOf(c.date) < 0 && usual.indexOf(c.time) > -1); }));
    }
    function changesJSON() { return moves ? JSON.stringify(changesOut()) : ""; }
    function changesAt(s) { return changesOut().filter(function (c) { return c.date === s; }); }
    /* An empty box is no time, and the same time twice is one. */
    function timesOut() {
      return times.filter(function (t, i) { return t.time && times.findIndex(function (x) { return x.time === t.time; }) === i; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    }
    function timesJSON() { return timed ? JSON.stringify(timesOut()) : ""; }
    function drawTimes() {
      if (!timed) return;
      $(".dk-cf-tl").innerHTML = times.map(function (t, i) {
        return '<span><input type="time" data-ct="' + i + '" value="' + kit.esc(t.time || "") + '" aria-label="Class time ' + (i + 1) + ', Eastern"><button type="button" class="icon-btn" data-ct-no="' + i + '" aria-label="Remove class time ' + (i + 1) + '">' + ic("x") + "</button></span>";
      }).join("");
      $("[data-ct-add]").hidden = times.length >= MAX_TIMES;
    }
    /* The one mark a day carries: a day off, one timed event, or nothing. */
    function kindOf(s) { return off.indexOf(s) > -1 ? "off" : (eventAt(s) || {}).kind || ""; }
    function kindAt(s) { var k = kindOf(s); return kindsOf(marks).filter(function (x) { return x.k === k; })[0] || null; }
    /* Every marked weekday inside the class days: the days off and the timed events together. */
    function marked() { var all = off.concat(events.concat(changesOut()).map(function (e) { return e.date; })); return all.filter(function (s, i) { return inside(s) && all.indexOf(s) === i; }); }
    /* A timed event inside the class days still waiting for its time. */
    function timeless() { return events.filter(function (e) { return inside(e.date) && !hasTime(e); }).map(function (e) { return e.date; }).sort(); }
    function outside() { return off.filter(function (s, i) { return real(s) && !inside(s) && off.indexOf(s) === i; }).sort(); }
    function range(a, b) { var out = []; if (a > b) { var c = a; a = b; b = c; } for (var s = a; s <= b; s = add(s, 1)) if (can(s)) out.push(s); return out; }
    function due(s) { return kit.dueOn(rec ? (rec.label || rec.slug) + " " + rec.slug : num, s); }

    function missing() {
      var out = [];
      if (!rec && (!num.trim() || taken())) out.push("num");
      if (start ? !real(start) : fresh || rec.start || typing() || typedDays) out.push("start");
      if (zoom.trim() && !kit.zoomOk(zoom.trim())) out.push("zoom");
      if (timeless().length || (fresh && !marked().length && !none)) out.push("dates");
      return out;
    }
    function taken() { return adds.has(numberOf(num)) ? null : named(kit.cohorts(), num); }
    var NAMES = { num: "cohort number", start: "first class day", zoom: "Zoom link", dates: "days off" };
    function datesName() { return timeless().length ? "a time" : "days off"; }
    function trouble(k) {
      if (k === "num") return num.trim() ? called(num) + " is already here. Change it with Configure in Edit cohorts." : "Enter a cohort number.";
      if (k === "start") return start ? "Pick a valid first class day." : "Pick the first class day.";
      if (k === "zoom") return "Paste the class link from Zoom. It starts with https:// and is on zoom.us.";
      if (timeless().length) return "Set a time for " + and(timeless().map(short)) + ".";
      return cal ? "Mark at least one day, or tick “No days off”." : "";
    }
    function state(k, miss) {
      var n = marked().length;
      if (k === "dates" && timeless().length) return ["bad", "Needs a time"];
      if (k === "dates") return n ? ["ok", n + " marked"] : miss ? ["miss", "Needs an entry"] : fresh ? ["ok", "None this time"] : cal ? ["ok", "None marked"] : null;
      if (k === "zoom") return !zoom.trim() ? ["opt", "Optional"] : miss ? ["bad", "Check the link"] : ["ok", "Filled in"];
      if (k === "num" && miss && num.trim()) return ["bad", "Already here"];
      return miss || (k === "start" && !start) ? ["miss", "Needs an entry"] : ["ok", "Filled in"];
    }
    function paint() {
      var miss = missing();
      Object.keys(NAMES).forEach(function (k) {
        var is = miss.indexOf(k) > -1, st = state(k, is), at = $('[data-st="' + k + '"]'), box = $('[data-e="' + k + '"]'), words = st ? st[1] : "";
        if (at.textContent !== words) at.innerHTML = st ? (st[0] === "opt" ? "" : ic(st[0])) + "<span>" + words + "</span>" : "";
        at.setAttribute("data-is", st ? st[0] : "");
        if (k === "num" && rec) return;
        var input = box.querySelector("input"), x = $({ num: "#dk-num-x", start: "#dk-start-x", zoom: "#dk-zoom-x", dates: "#dk-off-x" }[k]), bad = tried && is ? trouble(k) : "";
        if (x.textContent !== bad) root.FDETrainerUI.setFieldError(input, x, bad, false);
        box.toggleAttribute("data-bad", !!bad);
        box.toggleAttribute("data-miss", !!st && st[0] === "miss");
      });
      $("#dk-start-h").textContent = cal && cal.first !== start ? "No class that day, so class starts " + kit.fmt(cal.first) + "." : "Every lesson and due date counts from here.";
      $(".dk-cf-oh .chk").hidden = !fresh || !cal || !!marked().length;
      $("#dk-s-sub").textContent = rec ? kit.about(rec) : "New cohort";
      var line = miss.length ? "Before you save: " + and(miss.map(function (k) { return k === "dates" ? datesName() : NAMES[k]; })) + "." : (cal && keeps ? undone() : "") + effect();
      if ($("#dk-s-line").textContent !== line) $("#dk-s-line").textContent = line;
      $("#dk-s-line").toggleAttribute("data-miss", !!miss.length);
      if (asked && asked !== now()) ask(false);
    }
    /* Every day off this plan makes up in another way than the trainer was told, with the reason. */
    function undone() {
      var up = cal.up, plain = upPlan([]), asked = function (s) { return shifted.indexOf(s) > -1; }, say = function (why, how, of) {
        var list = marked().sort().filter(function (s) { return up.how[s] === how && of(s); });
        return list.length ? and(list.map(short)) + (list.length === 1 ? " is now " : " are now ") + why + ". " : "";
      };
      return say("crunched, because Shift opens after " + kit.fmt(up.opens), "crunch", function (s) { return asked(s) && s <= up.opens; }) +
        say("crunched, because Week 10 has no spare days left", "crunch", function (s) { return asked(s) && s > up.opens; }) +
        say("covered by Week 10’s spare days, because no lesson falls then", "spare", asked) +
        say("crunched, because a Week 9 lesson falls then", "crunch", function (s) { return !asked(s) && plain.how[s] === "spare" && (!was || was.up.how[s] !== "crunch"); });
    }
    function effect() {
      if (!cal) return "The first class day is still missing. You can save the rest without it.";
      if (keeps && !cal.up.final) return "The end date stays " + kit.fmt(cal.last) + ", but that final delivery day is marked off.";
      var full = keeps ? stuck(cal.up) : [];
      if (full.length) return and(full.map(weekName)) + " can’t hold all " + (full.length === 1 ? "its" : "their") + " lessons. The last class day stays " + kit.fmt(cal.last) + ".";
      if (!was) return "The last class day will be " + kit.fmt(cal.last) + ".";
      var last = was.last === cal.last ? "the last class day stays " + kit.fmt(cal.last) : "the last class day moves from " + kit.fmt(was.last) + " to " + kit.fmt(cal.last);
      if (was.first === cal.first) return last.charAt(0).toUpperCase() + last.slice(1) + ".";
      return (was.first <= today ? "This cohort has started, so saving moves its lessons" + (was.dues() !== cal.dues() ? " and pull request dates" : "") + ". " : "") +
        "The first class day moves from " + kit.fmt(was.first) + " to " + kit.fmt(cal.first) + ", and " + last + ".";
    }
    function tell(words) { $("#dk-s-err").textContent = words; $("#dk-s-line").classList.toggle("vh", !!words); }

    function restart() {
      cal = plan();
      if (cal) {
        var s = cal.from > today ? cal.from : add(today, 1);
        while (s <= cal.last && !can(s)) s = add(s, 1);
        var kept = typedDays ? picked.filter(can) : [];
        focus = anchor = kept[0] || (can(s) ? s : cal.last);
        picked = kept.length ? kept : [focus]; over = !kept.length; view = focus.slice(0, 7);
        if (over) typedDays = "";
      }
      drawDates();
    }
    function drawDates() {
      $(".dk-cf-first").hidden = !!cal;
      $(".dk-cf-cols").hidden = !cal;
      if (cal) { drawMonth(); drawDay(); }
      drawOutside(); paint();
    }
    function months() { var out = [], m = cal.from.slice(0, 7), end = cal.last.slice(0, 7); for (; m <= end; m = add(m + "-28", 7).slice(0, 7)) out.push(m); return out; }
    /* The timed mark a day carries. A day off already says "No class" in its own words. */
    function markWords(s) {
      var k = kindAt(s), ev = k && k.k !== "off" ? eventAt(s) : null;
      return (ev ? ", " + k.w + (clock(ev.time) ? " at " + clock(ev.time) + " US Eastern" : "") : "") + changesAt(s).map(function (c) {
        return ", " + clock(c.time) + " class " + (c.to ? "moved to " + clock(c.to) : "cancelled") + ", US Eastern";
      }).join("");
    }
    function label(s, at) {
      return kit.fmt(s, true) + ". " + at.words + markWords(s) + (at.two ? ", two lessons" : "") + (at.due ? ", pull request due " + byWhen(s) : "") + (s === today ? ", today" : s < today ? ", passed" : "");
    }
    /* What the calendar says about a day's changed classes. The time shows only while there's one thing to say. */
    function changeMark(s, alone) {
      var list = changesAt(s), n = list.length, moved = list.filter(function (c) { return c.to; }).length;
      if (!n) return "";
      var word = moved === n ? "moved" : moved ? "changed" : "cancelled";
      return '<span class="dk-cf-kd">' + ic("clock") + "<span>" + (n > 1 ? n + " " + word : word.charAt(0).toUpperCase() + word.slice(1)) + "</span>" +
        (alone && n === 1 ? '<span class="dk-cf-tt">' + clock(list[0].to || list[0].time) + "</span>" : "") + "</span>";
    }
    function dayHTML(s) {
      var i = Number(s.slice(8)), at = cal.at(s), flag = at.due ? '<span class="dk-cf-pr">' + ic("due") + "<span>PR due</span></span>" : "";
      if (!inside(s)) return "<td><span>" + i + "</span>" + (flag && '<span class="vh">, pull request due ' + byWhen(s) + "</span>" + flag.replace("<span>PR", '<span aria-hidden="true">PR')) + "</td>";
      var k = kindAt(s), ev = k && k.k !== "off" ? eventAt(s) : null, wk = at.week ? '<span class="dk-cf-w">W<span>eek </span>' + at.week + "</span>" : "", two = at.two ? '<span class="dk-cf-kd dk-cf-two">' + ic("two") + "<span>2 lessons</span></span>" : "";
      var change = changeMark(s, !k), mark = k ? '<span class="dk-cf-kd">' + ic(k.i) + "<span>" + k.w + "</span>" + (ev && !change && clock(ev.time) ? '<span class="dk-cf-tt">' + clock(ev.time) + "</span>" : "") + "</span>" : two;
      return '<td role="gridcell" aria-selected="' + (picked.indexOf(s) > -1) + '"><button type="button" data-d="' + s + '" tabindex="' + (s === focus ? 0 : -1) + '" aria-label="' + label(s, at) + '"' + (k ? ' data-k="' + k.k + '"' : "") +
        (s <= today ? " data-past" : "") + (s === today ? " data-today" : "") + "><b>" + i + "</b>" + wk + mark + change + flag + "</button></td>";
    }
    function drawMonth() {
      var ms = months();
      if (ms.indexOf(view) < 0) view = view < ms[0] ? ms[0] : ms[ms.length - 1];
      if (!inside(focus) || focus.slice(0, 7) !== view) {
        focus = picked.find(function (s) { return inside(s) && s.slice(0, 7) === view; }) || "";
        for (var f = view + "-01"; !focus && f.slice(0, 7) === view; f = add(f, 1)) if (inside(f)) focus = f;
      }
      var lead = nth(view + "-01"), s = view + "-01", cells = new Array(lead).fill("<td></td>"), rows = [], on = marked(), late = "", title = MONTHS[Number(view.slice(5)) - 1] + " " + view.slice(0, 4);
      for (; s.slice(0, 7) === view; s = add(s, 1)) { cells.push(dayHTML(s)); if (cal.at(s).due && byWhen(s) !== "at noon") late = s; }
      while (cells.length) rows.push("<tr>" + cells.splice(0, 7).join("") + "</tr>");
      $(".dk-cf-cal").innerHTML = '<div class="dk-cf-ms"><div role="group" aria-label="Month">' + ms.map(function (m) {
        var n = on.filter(function (x) { return x.slice(0, 7) === m; }).length;
        return '<button type="button" data-m="' + m + '" aria-pressed="' + (m === view) + '"><b>' + MONTHS[Number(m.slice(5)) - 1] + "</b><span>" + (n ? n + " marked" : "None marked") + "</span></button>";
      }).join("") + '</div><button type="button" data-several aria-pressed="' + several + '">Pick several</button></div>' +
        '<table role="grid" aria-label="' + title + '" aria-multiselectable="true" aria-describedby="dk-keys"><thead><tr>' + WEEKDAYS.map(function (w, i) { return '<th scope="col" abbr="' + w + (i > 4 ? '" class="dk-cf-we' : "") + '">' + w.slice(0, 3) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table>" +
        '<p class="dk-cf-key"><span>' + ic("due") + "Pull request due at noon" + (late ? ", " + short(late) + " by the end of the day" : "") + "</span><span>" + (keeps ? ic("two") + "Two lessons</span><span>" : "") + ic("x") + 'No class</span><span class="dk-cf-tip" id="dk-keys">Drag, or hold Shift, to pick days in a row.</span></p>';
    }
    function paintPicked() {
      form.querySelectorAll("[data-d]").forEach(function (b) {
        var s = b.getAttribute("data-d");
        b.parentNode.setAttribute("aria-selected", String(picked.indexOf(s) > -1));
        b.tabIndex = s === focus ? 0 : -1;
      });
    }
    function runs(list) {
      var out = [];
      list.forEach(function (s) {
        var r = out[out.length - 1], next = r && add(r[1], 1);
        while (next && weekend(next)) next = add(next, 1);
        if (r && next === s) r[1] = s; else out.push([s, s]);
      });
      return out.map(function (r) { return r[0] === r[1] ? short(r[0]) : short(r[0]) + " to " + short(r[1]); }).join(", ");
    }
    function drawDay() {
      var list = picked.slice().sort(), one = list.length === 1, s = list[0], locked = !list.some(can);
      var kinds = list.map(kindOf), k = kinds.length && kinds.every(function (x) { return x === kinds[0]; }) ? kinds[0] : null;
      var title = one ? kit.fmt(s, true) : list.length ? list.length + " days picked" : "No days picked";
      var sub = one ? cal.at(s).words + (s === today ? ", today" : "") : list.length ? runs(list) : "Pick them in the calendar.";
      var html = "<h4>" + title + "</h4><p>" + sub + "</p>", now = $(".dk-cf-now");
      if (now._was !== html) { now.innerHTML = html; now._was = html; }
      form.querySelectorAll("[data-t]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-t") === k)); b.disabled = locked; });
      var dues = k === "off" ? list.filter(function (x) { return cal.at(x).due; }) : [];
      var timed = TIMED.some(function (x) { return x.k === k; }), moved = one && !locked ? changesAt(s) : [];
      var rule = !list.length ? "" : locked ? (s === today ? "Only days after today can change." : "This day has passed, so it can’t change.") :
        k === "off" ? keeps ? "" : "Lessons after " + (one ? "it move one class day later." : "these move " + list.length + " class days later.") + (dues.length ? " The pull request is still due " + (one ? "that day" : and(dues.map(function (x) { return kit.fmt(x); }))) + " at noon." : "") :
        moved.length ? (moved.some(function (c) { return c.to; }) ? "Learners see the new time in their own time zone." : "Learners see that " + (moved.length > 1 ? "these classes are off." : "this class is off.")) :
        timed ? (k === "meeting" ? "An extra meeting outside the daily class link. " : "") + "Still a class day, so lessons and due dates stay where they are." :
        k === "" ? (one ? "A normal class day." : "Normal class days.") + (list.some(function (x) { return cal.at(x).taught; }) ? " The days already taught this week don’t change." : "") : "These days are marked differently. Pick one mark to set them all.";
      if ($(".dk-cf-r").textContent !== rule) $(".dk-cf-r").textContent = rule;
      drawTime(timed && !locked ? list : []);
      drawClasses(one && !locked && k !== "off" ? s : "");
      if (keeps) drawMakeUp(k === "off" ? list : []);
    }
    /* The rows are built once for a day and then only updated, so a time can be typed digit by digit. */
    function drawClasses(s) {
      var box = $(".dk-cf-mv"), usual = moves && s ? timesOut() : [], key = JSON.stringify([s, usual]);
      if (!box) return;
      box.hidden = !usual.length;
      if (box._was !== key) {
        box._was = key;
        box.querySelector("div").innerHTML = usual.map(function (t, i) {
          return '<div class="dk-cf-mv-r"><input type="time" data-mv="' + kit.esc(t.time) + '" aria-label="' + clock(t.time) + ' class, US Eastern" aria-describedby="dk-mv-' + i + '"><s>' + clock(t.time) + '</s><button type="button" data-mv-x="' + kit.esc(t.time) + '"></button><p id="dk-mv-' + i + '"></p></div>';
        }).join("");
      }
      box.querySelectorAll(".dk-cf-mv-r").forEach(function (row) {
        var input = row.querySelector("input"), b = row.querySelector("button"), usual = input.getAttribute("data-mv"), c = changeOf(s, usual), gone = !!c && !c.to;
        if (input.value !== (c && c.to || usual)) input.value = c && c.to || usual;
        input.hidden = gone;
        row.querySelector("s").hidden = !gone;
        b.className = c ? "linkish" : "icon-btn";
        b.innerHTML = c ? "Undo" : ic("x");
        b.setAttribute("aria-label", c ? "Undo, " + clock(usual) + " class" : "Cancel the " + clock(usual) + " class");
        row.querySelector("p").textContent = !c ? "" : gone ? "Cancelled for this day" : "Moved from " + clock(usual);
      });
    }
    function changeOf(s, usual) { return changes.filter(function (c) { return c.date === s && c.time === usual; })[0] || null; }
    /* to: a new start for that class on the picked day, "" to cancel it, or its usual start to change nothing. */
    function setClass(usual, to) {
      var s = picked[0], c = changeOf(s, usual);
      if (to === usual) changes = changes.filter(function (x) { return x !== c; });
      else if (c) c.to = to;
      else changes.push({ date: s, time: usual, to: to, zone: ZONE });
      drawDates();
    }
    /* The time box belongs to the picked days while they all carry the same timed mark. */
    function drawTime(list) {
      var box = $(".dk-cf-tm");
      if (!box) return;
      box.hidden = !list.length;
      if (!list.length) return;
      var times = list.map(function (x) { return (eventAt(x) || {}).time || ""; }), one = times.every(function (t) { return t === times[0]; });
      if ($("#dk-time").value !== (one ? times[0] : "")) $("#dk-time").value = one ? times[0] : "";
      var bad = tried && times.some(function (t) { return !t; }) ? "Set a time." : "";
      root.FDETrainerUI.setFieldError($("#dk-time"), $("#dk-cf-tm-x"), bad, false);
    }
    /* Save stops for a mark with no time: it picks the first one and goes to the box. */
    function goTime() {
      var s = timeless()[0];
      picked = [s]; anchor = focus = s; over = false; typedDays = "";
      if (s.slice(0, 7) !== view) view = s.slice(0, 7);
      drawDates();
      $("#dk-time").focus();
    }
    function setTime(t) {
      picked.filter(can).forEach(function (s) { var e = eventAt(s); if (e) e.time = t; });
      drawDates();
    }

    function weekName(w) { return "Week " + w; }
    function stuck(up) { return weeksOf(up).filter(function (w) { return up.weeks[w].left; }); }
    /* Past noon on that Thursday. Day and hour are both this browser's, read each time, so a page left open doesn't miss it. */
    function closed(s) { var at = cal.up.closes[s], t = new Date(), day = kit.iso(t); return day > at || (day === at && t.getHours() >= 12); }
    function closedWords(list) {
      return each(list, function (s) { return cal.up.closes[s]; }).map(function (at) {
        return "The choice for " + and(list.filter(function (s) { return cal.up.closes[s] === at; }).map(short)) + " closed at noon on " + kit.fmt(at) + ".";
      }).join(" ");
    }
    /* A choice changed here but not sent by its noon goes back to the last one sent. Returns what to say about it, or "". */
    function catchUp() {
      if (!keeps || !cal || !real(start)) return "";
      var sent = (saves.get(rec.slug) || {}).shifted || rec.shiftedDays, how = cal.up.how, back = [], s;
      var late = function (x) { return closed(x) && (sent.indexOf(x) > -1) !== (shifted.indexOf(x) > -1); };
      while ((s = off.find(late))) {
        shifted = shifted.filter(function (x) { return x !== s; }).concat(sent.indexOf(s) > -1 ? s : []);
        back.push(s);
        cal = plan();
      }
      back = back.filter(function (x) { return cal.up.how[x] !== how[x]; }).sort();
      if (back.length) drawDates(); else drawDay();
      return back.length ? closedWords(back) + " " + each(back, function (x) { return makeUp([x]).say; }).join(" ") : "";
    }
    /* The same at a press, which also says when the switch on screen has closed. */
    function pressedLate() {
      var open = keeps && !$(".dk-cf-mu").hidden && !$(".dk-cf-mu-sw").hidden;
      return catchUp() || (open ? closedWords(picked.filter(closed).sort()) : "");
    }
    function each(list, of) { return list.map(of).filter(function (x, i, all) { return all.indexOf(x) === i; }); }
    function spares(n) { return n ? plural(n, "spare day", "spare days") : "no spare days"; }
    function noRoom(up, w) {
      var n = up.weeks[w].days.length, over = up.weeks[w].left;
      return weekName(w) + (n ? " has " + plural(n, "class day", "class days") + " left. At two lessons a day, " + over + " of its 5 lessons " + (over === 1 ? "doesn’t" : "don’t") + " fit." : " has no class days left, so its 5 lessons don’t fit.");
    }
    /* What to say and show for the days off that are open: { say, pick, cols, weeks, before, by, choose, noShift }. */
    function makeUp(list) {
      var up = cal.up, kindAt = function (s) { return !up.closes[s] ? up.how[s] : closed(s) ? "closed" : "open"; }, kinds = each(list, kindAt);
      if (kinds.length > 1) return { say: "These days can’t share one choice: " + and(kinds.map(function (k) {
        var its = and(list.filter(function (s) { return kindAt(s) === k; }).map(short));
        return its + { final: " is the final delivery", spare: " takes from Week 10’s spare days", closed: " is past its deadline", open: " can still change" }[k];
      })) + ". Pick them separately." };
      if (kinds[0] === "final") return { say: kit.fmt(list[0]) + " is the final delivery day, and this page can’t pick another. Agree one with the client, or keep it a class day." };
      if (kinds[0] === "spare") return { say: "Week 10 gives up " + (list.length === 1 ? "a day" : list.length + " days") + ", with " + spares(up.spare) + " left. There are no lessons to make up." + movedBy(list) };

      var others = shifted.filter(function (s) { return list.indexOf(s) < 0; }), crunch = upPlan(others), shift = upPlan(others.concat(list));
      var early = list.some(function (s) { return s <= crunch.opens; }), fits = crunch.spare >= list.length;
      var hows = each(list, function (s) { return up.how[s]; }), pick = hows.length === 1 ? hows[0] : "", shut = kinds[0] === "closed";
      var weeks = each(list, function (s) { return crunch.weekOf[s]; }), late = [];
      weeks.forEach(function (w) { late = late.concat(up.weeks[w].two.filter(function (s) { return s <= today && !cal.at(s).two; })); });
      var works = function (p) { return !weeks.some(function (w) { return p.weeks[w].left; }); }, can = !early && fits;
      var cols = [];
      if (works(crunch) && !(late.length && pick === "crunch") && (!shut || pick === "crunch")) cols.push({ k: "crunch", w: "Crunch", up: crunch });
      if (works(shift) && (shut ? pick === "shift" : can)) cols.push({ k: "shift", w: "Shift", up: shift });

      var by = early ? "Shift opens for days after " + kit.fmt(crunch.opens) + ", when " + MU.RULES.ltm.delivers + " is delivered. A shift before then would push work past that date." :
        shut ? "This choice closed at noon on " + kit.fmt(each(list, function (s) { return up.closes[s]; }).sort()[0]) + (pick === "crunch" ? ", so " + and(weeks.map(weekName)) + (weeks.length === 1 ? " is" : " are") + " crunched." : ".") :
        !crunch.spare ? "Week 10 has no spare days left, so a shift would move the end date." :
        !fits ? "Shift needs " + spares(list.length) + " and Week 10 has " + crunch.spare + ". Pick fewer days to shift them." :
        "You can change this until noon on " + kit.fmt(list.map(function (s) { return up.closes[s]; }).sort()[0]) + ".";
      return { say: pick ? sayOf(up, pick, list, weeks, late, !shut && can && stuck(shift).every(function (w) { return weeks.indexOf(w) < 0 && crunch.weeks[w].left; })) : "These days are made up in different ways. " + (shut ? "Pick one to see it." : "Pick one way to set them all."),
        pick: pick, cols: !pick && shut ? [] : cols, weeks: weeks, before: without(list), by: by, choose: !shut, noShift: !can };
    }
    function sayOf(up, pick, list, weeks, late, roomInShift) {
      var full = weeks.filter(function (w) { return up.weeks[w].left; }), fit = weeks.filter(function (w) { return !up.weeks[w].left; }), out = [], two = [], n = list.length;
      fit.forEach(function (w) { two = two.concat(up.weeks[w].two); });
      if (pick === "shift") {
        out.push("Everything after " + (n === 1 ? short(list[0]) : "these days") + " moves " + (n === 1 ? "one class day" : n + " class days") + ". Week 10 gives up " + (n === 1 ? "a day" : n + " days") + ", with " + spares(up.spare) + " left.");
        if (two.length) out.push("Another day off still puts two lessons on " + and(two.map(function (s) { return kit.fmt(s); })) + ".");
      } else if (fit.length && !late.length) out.push("Two lessons on " + and(two.map(function (s) { return kit.fmt(s); })) + ". The rest of " + and(fit.map(weekName)) + (fit.length === 1 ? " keeps its days." : " keep their days."));
      if (full.length) out.push(full.map(function (w) { return noRoom(up, w); }).join(" ") + (pick === "crunch" && roomInShift ? " Shift makes room." : " You have to decide what to drop or move."));
      else if (late.length) out.push(and(late.map(function (s) { return kit.fmt(s); })) + (late.length === 1 ? " would take two lessons, but it’s too late to change that day." : " would take two lessons each, but it’s too late to change those days.") + " You have to decide where the extra " + (late.length === 1 ? "lesson goes." : "lessons go."));
      return out.join(" ");
    }
    /* A day off with no lesson on it can still move the demo of the week before. */
    function movedBy(list) {
      var before = without(list);
      return weeksOf(before).map(function (w) { var at = cal.up.weeks[w].demo; return at && at !== before.weeks[w].demo ? " " + weekName(w) + "’s demo moves to " + kit.fmt(at) + "." : ""; }).join("");
    }
    function without(list) { return upPlan(shifted, off.filter(function (s) { return list.indexOf(s) < 0; })); }
    function dateTable(v) {
      if (!v.cols || !v.cols.length) return "";
      var one = v.weeks.length === 1, rows = [], at = function (up, w, k) { return up.weeks[w].left ? "" : up.weeks[w][k]; };
      v.weeks.forEach(function (w) { rows.push([one ? "Tickets due" : weekName(w) + " tickets", w, "tickets"], [one ? "Pull request due" : weekName(w) + " pull request", w, "pr"], [weekName(w) + " demo", w, "demo"]); });
      weeksOf(v.before).forEach(function (w) {
        if (w === v.weeks[0] - 1 || (!one && v.weeks.indexOf(w) < 0 && v.cols.some(function (c) { return at(c.up, w, "demo") !== at(v.before, w, "demo"); }))) rows.push([weekName(w) + " demo", w, "demo"]);
      });
      return '<table aria-label="Dates for each choice"><thead><tr><th scope="col">Dates</th>' + v.cols.map(function (c) { return '<th scope="col"' + (c.k === v.pick ? ' data-on aria-label="' + c.w + ', picked"' : "") + ">" + c.w + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.map(function (r) {
        return '<tr><th scope="row">' + r[0] + "</th>" + v.cols.map(function (c) { var day = at(c.up, r[1], r[2]); return "<td" + (c.k === v.pick ? " data-on" : "") + ">" + (day ? kit.fmt(day) : "Not set") + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table>";
    }
    function drawMakeUp(list) {
      var box = $(".dk-cf-mu"), v = list.length ? makeUp(list) : null;
      $(".dk-cf-day").toggleAttribute("data-mk-on", !!v);
      box.hidden = !v;
      stepAside();
      if (!v) return;
      $(".dk-cf-mu-sw").hidden = !v.choose;
      form.querySelectorAll("[data-mk]").forEach(function (b) {
        var k = b.getAttribute("data-mk");
        b.setAttribute("aria-pressed", String(k === v.pick));
        if (k === "shift" && v.noShift) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled");
      });
      if ($(".dk-cf-mu-say").textContent !== v.say) $(".dk-cf-mu-say").textContent = v.say;
      $(".dk-cf-mu-t").innerHTML = dateTable(v);
      $("#dk-cf-mu-by").textContent = v.by || "";
    }
    function setMakeUp(how) {
      var days = picked.filter(can);
      if (days.some(closed)) { $('[data-t="off"]').focus(); return; }
      shifted = shifted.filter(function (s) { return days.indexOf(s) < 0; }).concat(how === "shift" ? days : []);
      over = true;
      cal = plan();
      drawDates();
    }
    /* "Or type dates" gives its place to an open day off, unless something is still typed in it. True when it's away. */
    function stepAside() {
      var away = keeps && !$(".dk-cf-mu").hidden && !typing();
      $(".dk-cf-ty").hidden = away;
      return away;
    }
    function drawOutside() {
      var out = outside(), box = $("#dk-left"), old = out.filter(function (s) { return s <= today; }), later = out.filter(function (s) { return s > today; });
      box.hidden = !out.length;
      if (!cal) { box.innerHTML = out.length ? "<p>" + plural(out.length, "day off is", "days off are") + " marked: " + out.map(short).join(", ") + ".</p>" : ""; return; }
      box.innerHTML = (later.length ? "<p><b>" + plural(later.length, "day off isn’t", "days off aren’t") + " on a class weekday between the first and last class day:</b> " + later.map(short).join(", ") + ". Saving keeps " + (later.length === 1 ? "it" : "them") + '.</p><button type="button" class="btn" data-clear>Remove ' + (later.length === 1 ? "it" : "them") + "</button>" : "") +
        (old.length ? "<p>" + plural(old.length, "earlier day off", "earlier days off") + " outside the class days " + (old.length === 1 ? "stays" : "stay") + " marked: " + old.map(short).join(", ") + ".</p>" : "");
    }
    function go(s) {
      focus = s;
      if (s.slice(0, 7) !== view) { view = s.slice(0, 7); drawMonth(); } else paintPicked();
      $('[data-d="' + s + '"]').focus();
    }
    function extend(s, more) {
      var r = range(anchor, s);
      picked = more && !over ? picked.concat(r.filter(function (x) { return picked.indexOf(x) < 0; })) : r;
      over = false;
      if (!more) typedDays = "";
    }
    /* After a kind is set the picked days stay in view, and the next pick starts over. */
    function pick(s, how) {
      var more = how.more || several;
      typed("");
      if (more && !can(s)) typed("Only days after today can change.");
      else if (how.shift && can(s)) extend(s, more);
      else if (more) { var kept = over ? [] : picked.filter(can), at = kept.indexOf(s); if (at > -1) kept.splice(at, 1); else kept.push(s); picked = kept; anchor = s; over = false; }
      else { picked = [s]; anchor = s; over = false; }
      if (!more || !picked.length) typedDays = "";
      go(s); drawDay();
    }
    /* Charles, Dec 28: there is no "class day" mark. Pressing the mark every picked day already has clears it. */
    function setKind(k) {
      var days = picked.filter(can);
      if (days.length && days.every(function (s) { return kindOf(s) === k; })) k = "";
      off = off.filter(function (s) { return days.indexOf(s) < 0; });
      if (k === "off") off = off.concat(days);
      // A day that keeps its entry keeps every field the service sent with it.
      if (k && k !== "off") days.forEach(function (s) { var e = eventAt(s); if (e) e.kind = k; else events.push({ date: s, kind: k, time: "", zone: ZONE }); });
      else events = events.filter(function (e) { return days.indexOf(e.date) < 0; });
      if (k !== "off" && keeps) shifted = shifted.filter(function (s) { return days.indexOf(s) < 0 || rec.shiftedDays.indexOf(s) > -1; });
      if (off.length && none) { $("#dk-none").checked = false; setNone(false); }
      over = true; typedDays = ""; typed("");
      cal = plan();
      picked = picked.filter(inside);
      drawDates();
      if (keeps && k === "off") $(".dk-cf-mu").scrollIntoView({ block: "nearest" });
    }
    /* Days off left outside the class days go when "No days off" is ticked, and come back when it isn't. */
    function setNone(on) {
      none = on;
      if (on) { held = off; off = []; } else { off = off.concat(held.filter(function (s) { return off.indexOf(s) < 0; })); held = []; }
    }
    function typed(words) { root.FDETrainerUI.setFieldError($("#dk-type"), $("#dk-type-x"), words, false); }
    /* "Jan 18" is the one inside the class days, whichever year that falls in. */
    function dateOf(text, month) {
      var m = /^(?:([a-z]{3})[a-z]*\.?\s+)?(\d{1,2})$/i.exec(text), i = !m ? -1 : m[1] ? MONTHS.findIndex(function (x) { return x.slice(0, 3).toLowerCase() === m[1].toLowerCase(); }) : month;
      if (i == null || i < 0) return null;
      for (var y = Number(cal.from.slice(0, 4)); y <= Number(cal.last.slice(0, 4)); y++) {
        var s = y + "-" + String(i + 1).padStart(2, "0") + "-" + m[2].padStart(2, "0");
        if (real(s) && s >= cal.from && s <= cal.last) return s;
      }
      return null;
    }
    /* Returns true when every date in the box was picked. */
    function pickTyped(saving) {
      var input = $("#dk-type"), good = [], bad = [];
      input.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (part) {
        var ends = part.split(/\s+to\s+|\s*[–-]\s*/i), a = dateOf(ends[0]), b = ends.length === 2 ? dateOf(ends[1], a ? Number(a.slice(5, 7)) - 1 : null) : a;
        var days = a && b && ends.length < 3 ? range(a, b) : [];
        if (days.length) good = good.concat(days.filter(function (s) { return good.indexOf(s) < 0; })); else bad.push(part);
      });
      if (good.length) { picked = good; typedDays = "new"; anchor = focus = good[0]; view = focus.slice(0, 7); over = false; drawMonth(); drawDay(); }
      if (!bad.length && good.length) input.value = "";
      typed(bad.length ? "Couldn’t use " + bad.join(", ") + ". Type weekdays after today, up to " + short(cal.last) + ", like Jan 18." + (saving ? " Or clear the box." : "") : good.length ? "" : "Type a date first, like Jan 18.");
      (stepAside() ? $('[data-t="off"]') : input).focus(); $("#dk-type-x").scrollIntoView({ block: "nearest" }); paint();
      return !!good.length && !bad.length;
    }
    /* Typed dates would be lost by a save, so it stops for them. True when it stopped. */
    function stopForTyped() {
      if (!cal || (!typing() && typedDays !== "new")) return false;
      if (typing() && !pickTyped(true)) return true;
      typedDays = "told";
      $("#dk-type-x").textContent = "Pick a mark for " + runs(picked.slice().sort()) + ", then save.";
      $('[data-t="off"]').focus(); $("#dk-type-x").scrollIntoView({ block: "nearest" });
      return true;
    }

    function lock(on) {
      busy = on;
      $(".dk-cf-b").toggleAttribute("inert", on);
      form.querySelectorAll('[type="submit"], [data-x], [data-again]').forEach(function (b) { if (on) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); });
    }
    function reason(res) { var e = res.data && res.data.error; return e || res.status ? " (" + (e || res.status) + ")" : ""; }
    /* The new cohort is on the desk from here on, so no later Save can add it again. */
    function gotIt(c, isListed) {
      rec = c; saves.delete(rec.slug);
      $("[data-again]").hidden = true;
      $('[data-e="num"]').innerHTML = fixedNumber(kit.esc, rec);
      if (!isListed) kit.added(rec);
      if (o.added) o.added(rec.slug);
    }
    function hasDates(c) { return !!(c.start || c.zoom || (Array.isArray(c.holidays) && c.holidays.length)); }
    /* Returns why it stopped, or "" once the cohort exists. */
    async function addIt(again) {
      var text = num.trim(), key = numberOf(text), sent = adds.get(key);
      if (sent && !again) {
        if (!await kit.recheck()) return "The list of cohorts couldn’t be loaded, so nothing was sent. Try again in a moment.";
        var there = named(kit.cohorts(), text) || named(kit.cohorts(), sent);
        if (there) { adds.delete(key); $("[data-again]").hidden = true; }
        if (there && hasDates(there)) return called(text) + " is already here with its own dates. Nothing was changed.";
        if (there) { gotIt(there, true); return ""; }
        $("[data-again]").hidden = false;
        return called(text) + " isn’t in the list yet, and a new one can take a minute to show. Press Save to check once more. Press “Add it again” only if you’re sure it’s missing.";
      }
      adds.set(key, text);
      var res = await kit.api(ADD, { method: "POST", body: JSON.stringify({ cohort: text }) }), c = res.ok && res.data && res.data.cohort;
      if (c && c.slug) {
        adds.delete(key);
        if (hasDates(c) || kit.cohorts().some(function (x) { return x.slug === c.slug; })) return called(c) + " was already here. Its dates weren’t changed. Change them with Configure in Edit cohorts.";
        gotIt(c, false);
        return "";
      }
      if (!refused(res)) return "This couldn’t be confirmed, so " + called(text) + " may have been added. Its dates weren’t saved. Press Save to check before anything is sent again.";
      $("[data-again]").hidden = true;
      if (!sent) adds.delete(key);
      return (res.status === 403 ? "Trainer session required." : "Could not add cohort" + reason(res) + ".") + (sent ? " The first try still couldn’t be confirmed. Press Save to check." : " Nothing changed.");
    }
    async function save(again) {
      if (busy) return;
      if (asked) ask(false);
      tell("");
      if (stopForTyped()) return;
      var miss = missing();
      if (miss.length) {
        tried = true;
        if (miss[0] === "dates" && timeless().length) { goTime(); return; }
        paint();
        ({ num: $("#dk-num"), start: $("#dk-start"), zoom: $("#dk-zoom"), dates: $("#dk-none") }[miss[0]]).focus();
        return;
      }
      var late = catchUp();
      if (late) { tell(late + " Press Save again to send that."); return; }
      lock(true); tell("Saving…");
      $('[type="submit"]').focus(); // a field that had focus is inert now
      var why = rec ? "" : await addIt(again);
      if (why) { lock(false); paint(); tell(why); return; }
      var before = saves.get(rec.slug), body = kit.body(rec, start, off.slice().sort(), zoom, !!before && before.sentZoom);
      if (choices(cal) !== had || (before && before.sentChoices)) body.shiftedDays = standing(cal);
      if (marks && (eventsJSON() !== hadEvents || (before && before.sentEvents))) body.events = eventsOut();
      if (timed && (timesJSON() !== hadTimes || (before && before.sentTimes))) body.classTimes = timesOut();
      if (moves && (changesJSON() !== hadChanges || (before && before.sentChanges))) body.classChanges = changesOut();
      saves.set(rec.slug, { start: start, off: body.holidays, zoom: zoom, sentZoom: "zoom" in body, shifted: keeps ? standing(cal) : null, sentChoices: "shiftedDays" in body,
        events: marks ? eventsOut() : null, sentEvents: "events" in body,
        times: timed ? timesOut() : null, sentTimes: "classTimes" in body,
        changes: moves ? changesOut() : null, sentChanges: "classChanges" in body });
      var res = await kit.api(SAVE, { method: "POST", body: JSON.stringify(body) }), unsure = !res.ok && !refused(res);
      if (unsure) first = now(); // it opens again with these, so closing loses nothing
      else if (!res.ok && before) saves.set(rec.slug, before);
      else saves.delete(rec.slug);
      if (!res.ok) {
        var e = res.data && res.data.error;
        why = res.status === 403 ? "You can only change cohorts you train." : e === "bad_zoom" ? "That Zoom link wasn't accepted." : "";
        if (fresh) why = called(rec) + " was added, but its dates " + (unsure ? "couldn’t be confirmed. Save sends only the dates again." : "were not saved" + (why ? ". " + why : reason(res) + ".") + " Save sends only the dates again.");
        else why = unsure ? kit.UNSURE : why ? why + " Nothing changed." : "Could not save the dates. Nothing changed." + (e ? " The answer was " + e + "." : "");
        lock(false); paint(); tell(why);
        return;
      }
      if (form.isConnected) kit.hide(d); // the browser can close a pop-up mid-save, and the next one uses the same dialog
      kit.saved(rec, body, res.data && res.data.cohort);
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); save(false); });
    form.addEventListener("input", function (e) {
      if (e.target.id === "dk-num") {
        num = e.target.value;
        $("[data-again]").hidden = true;
        if (cal) drawMonth();
      }
      else if (e.target.id === "dk-zoom") zoom = e.target.value;
      else if (e.target.hasAttribute("data-ct")) { var t = times[Number(e.target.getAttribute("data-ct"))]; t.time = e.target.value; t.zone = ZONE; }
      else if (e.target.id !== "dk-type") return;
      tell(""); paint();
    });
    form.addEventListener("change", function (e) {
      if (e.target.id === "dk-none") { setNone(!!e.target.checked); cal = plan(); tell(""); drawDates(); }
      if (e.target.hasAttribute("data-ct") && cal) drawDates();
      // An emptied box is a time still being typed, not a cancelled class.
      if (e.target.hasAttribute("data-mv") && e.target.value) { tell(""); setClass(e.target.getAttribute("data-mv"), e.target.value); }
      if (e.target.id === "dk-time") { tell(""); setTime(e.target.value); }
      if (e.target.id !== "dk-start") return;
      start = e.target.value; tell("");
      // The date box reports each digit of the year, so an unfinished date only closes the calendar once focus leaves.
      if (real(start) || !cal) restart(); else paint();
      tell(catchUp());
    });
    form.addEventListener("focusout", function (e) { if (e.target.hasAttribute("data-mv") && !e.target.value) drawDay(); if (e.target.id === "dk-start" && cal && !real(start)) restart(); });
    form.addEventListener("click", function (e) {
      var late = e.target.closest(".dk-cf-b") ? pressedLate() : "", hit = function (q) { var b = e.target.closest(q); return b && b.getAttribute("aria-disabled") !== "true" ? b : null; }, b;
      if ((b = hit("[data-d]"))) { var swallow = dragged && e.detail; dragged = false; if (!swallow) pick(b.getAttribute("data-d"), { shift: e.shiftKey, more: e.metaKey || e.ctrlKey }); }
      else if ((b = hit("[data-m]"))) { view = b.getAttribute("data-m"); drawMonth(); $('[data-m="' + view + '"]').focus(); }
      else if ((b = hit("[data-several]"))) { several = !several; b = $("[data-several]"); b.setAttribute("aria-pressed", String(several)); if (late) b.focus(); }
      else if ((b = hit("[data-t]"))) { if (!b.disabled) { tell(""); setKind(b.getAttribute("data-t")); } }
      else if ((b = hit("[data-mk]"))) { tell(""); setMakeUp(b.getAttribute("data-mk")); }
      else if (hit("[data-pick]")) pickTyped();
      else if (hit("[data-ct-add]")) { tell(""); times.push({ time: "", zone: ZONE }); drawTimes(); paint(); $('[data-ct="' + (times.length - 1) + '"]').focus(); }
      else if ((b = hit("[data-ct-no]"))) { tell(""); times.splice(Number(b.getAttribute("data-ct-no")), 1); drawTimes(); if (cal) drawDates(); else paint(); $("[data-ct-add]").focus(); }
      else if ((b = hit("[data-mv-x]"))) { tell(""); var usual = b.getAttribute("data-mv-x"); setClass(usual, changeOf(picked[0], usual) ? usual : ""); }
      else if (hit("[data-clear]")) { off = off.filter(function (s) { return !real(s) || inside(s) || s <= today; }); tell(""); drawDates(); $("#dk-off-h").focus(); }
      else if (hit("[data-again]")) save(true);
      else if (hit("[data-keep]")) { ask(false); (form.contains(back) ? back : $("#dk-s-h")).focus(); }
      else if (hit("[data-x], [data-drop]") && !(e.detail > 1) && mayClose()) kit.hide(d);
      if (late) tell(late);
    });
    form.addEventListener("pointerdown", function (e) {
      var b = e.target.closest("[data-d]");
      dragged = false;
      from = b && e.pointerType === "mouse" && !e.shiftKey && !several ? b.getAttribute("data-d") : "";
    });
    form.addEventListener("pointerover", function (e) {
      var b = e.target.closest("[data-d]"), s = b && b.getAttribute("data-d");
      if (!s || !from || !(e.buttons & 1) || (s === from && !dragged)) return;
      var r = range(from, s);
      if (!r.length) return;
      dragged = true; over = false; typedDays = ""; picked = r; anchor = from; focus = s;
      typed(""); paintPicked(); drawDay();
    });
    form.addEventListener("keydown", function (e) {
      // A browser may let a second Escape past a blocked "cancel", so the key itself is held here too.
      if (e.key === "Escape") { d._cancel(e); return; }
      if (e.target.id === "dk-type" && e.key === "Enter") { e.preventDefault(); pickTyped(); return; }
      var b = e.target.closest("[data-d]"), s = b && b.getAttribute("data-d"), to;
      if (!s || e.altKey || e.ctrlKey || e.metaKey) return;
      var step = function (n) { var x = add(s, n); while (weekend(x)) x = add(x, n); return x; };
      var month = function (n) { var x = add(s, 28 * n); return x.slice(0, 7) === s.slice(0, 7) ? add(x, 7 * n) : x; };
      switch (e.key) {
        case "ArrowRight": to = step(1); break;
        case "ArrowLeft": to = step(-1); break;
        case "ArrowDown": to = add(s, 7); break;
        case "ArrowUp": to = add(s, -7); break;
        case "Home": to = add(s, -nth(s)); break;
        case "End": to = add(s, 4 - nth(s)); break;
        case "PageDown": to = month(1); break;
        case "PageUp": to = month(-1); break;
        default: return;
      }
      e.preventDefault();
      to = to < cal.from ? cal.from : to > cal.last ? cal.last : to;
      if (e.shiftKey && can(to)) { extend(to, several); typed(""); go(to); drawDay(); } else { anchor = to; go(to); }
    });
    function ask(on) {
      asked = on ? now() : "";
      $(".dk-cf-ask").hidden = !on;
      $(".dk-cf-f > .dk-cf-acts").hidden = on;
    }
    /* Asks once when something here was changed; a second try closes. */
    function mayClose() {
      if (busy) return false;
      if (asked || now() === first) return true;
      back = document.activeElement;
      ask(true); $("[data-keep]").focus();
      return false;
    }
    d._cancel = function (e) { if (!mayClose()) e.preventDefault(); };
    if (!d._bound) { d._bound = true; d.addEventListener("cancel", function (e) { if (e.target === d) d._cancel(e); }); }

    restart();
    kit.show(d);
    if (last) tell("The last save couldn’t be confirmed. What was sent is filled in here, and Save sends it again.");
    $(fresh ? "#dk-num" : "#dk-s-h").focus();
  }

  root.FDETrainerCohort = { open: open, unconfirmed: unconfirmed, called: called, ic: ic };
})(typeof window !== "undefined" ? window : globalThis);
