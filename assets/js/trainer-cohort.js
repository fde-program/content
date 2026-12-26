/* Cohort setup on the trainer desk: one pop-up for a cohort's first class day, Zoom link and days off, and for adding
   a cohort. trainer-desk.js opens it and passes in its own schedule, due-day and save rules. */
(function (root) {
  "use strict";

  /* What a class day can be. */
  var KINDS = [{ k: "", w: "Class day", i: "ok" }, { k: "off", w: "No class", i: "x" }];
  var P = {
    ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.500l-11 11"/>',
    miss: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.2 2.2"/>',
    bad: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    fix: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.2v.3"/>',
    due: '<path d="M6 21V4h12l-3 4.5 3 4.500H6"/>',
    cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.500v4M15.5 3.500v4"/>'
  };
  function ic(n) { return '<svg class="dk-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + P[n] + "</svg>"; }
  var MONTHS = "January February March April May June July August September October November December".split(" ");
  var WEEKDAYS = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" ");
  var ADD = "/trainer/cohort/add", SAVE = "/trainer/cohort/schedule";
  /* What was sent and never confirmed, until the page closes: new cohorts by number (as typed), and dates by cohort. */
  var adds = new Map(), saves = new Map();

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

  function skeleton(kit, rec, start, zoom) {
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
      "</div>" +
      '<section class="dk-cf-off" data-e="dates" aria-labelledby="dk-off-h"><div class="dk-cf-oh"><div><h3 id="dk-off-h" tabindex="-1">Days off</h3>' +
        '<p class="dk-cf-h" id="dk-off-help">Holidays and other weekdays with no class.</p><p class="dk-cf-x" id="dk-off-x" role="status" aria-live="polite" aria-atomic="true"></p></div>' +
        '<label class="chk" hidden><input type="checkbox" id="dk-none" aria-describedby="dk-off-x"> No days off</label>' + st("dates") + "</div>" +
        '<div class="dk-cf-left" id="dk-left" hidden></div>' +
        '<p class="dk-cf-first">' + ic("cal") + "<span><b>Pick the first class day first.</b> The calendar opens here once it’s in.</span></p>" +
        '<div class="dk-cf-cols" hidden><div class="dk-cf-cal"></div><div class="dk-cf-day" role="group" aria-label="Picked days">' +
          '<div class="dk-cf-now" role="status"></div><div class="dk-cf-k" role="group" aria-label="What kind of day">' +
          KINDS.map(function (k) { return '<button type="button" data-t="' + k.k + '" aria-pressed="false">' + ic(k.i) + k.w + "</button>"; }).join("") + "</div>" +
          '<p class="dk-cf-r" role="status"></p>' +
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
    var cal = null, picked = [], over = true, focus = "", anchor = "", view = "", several = false, from = "", dragged = false;
    var tried = false, busy = false, asked = "", back = null, held = [];
    var typedDays = ""; // days picked by typing with no kind yet: "new", then "told" once Save has stopped for them
    var was = plan(), last = rec && saves.get(rec.slug);
    if (last) { start = last.start; zoom = last.zoom; off = last.off.slice(); }

    var d = kit.dialog("dk-sched-dlg", "dk-s-h dk-s-sub");
    d.classList.add("dk-setup");
    d.innerHTML = skeleton(kit, rec, start, zoom);
    var form = d.querySelector("#dk-s-form"), $ = function (q) { return form.querySelector(q); };
    var first = now();

    function real(s) { return kit.ISO.test(s) && kit.iso(kit.parse(s)) === s; } // a year still being typed reads as 0002
    function add(s, n) { var x = kit.parse(s); x.setDate(x.getDate() + n); return kit.iso(x); }
    function nth(s) { return (kit.parse(s).getDay() + 6) % 7; }
    function weekend(s) { return nth(s) > 4; }
    function short(s) { return MONTHS[Number(s.slice(5, 7)) - 1].slice(0, 3) + " " + Number(s.slice(8)); }
    function plan() {
      if (!real(start)) return null;
      var sch = kit.schedule(start, off), no = {}, a = start;
      if (!sch.length) return null;
      while (weekend(a)) a = add(a, 1);
      sch.forEach(function (s, i) { no[s] = i + 1; });
      return { sch: sch, no: no, from: a, first: sch[0], last: sch[sch.length - 1] };
    }
    function typing() { return $("#dk-type").value.trim(); }
    function now() { return JSON.stringify([num.trim(), start, zoom.trim(), off.slice().sort(), none, typing(), !!typedDays]); }
    function inside(s) { return !!cal && !weekend(s) && s >= cal.from && s <= cal.last; }
    function can(s) { return inside(s) && s > today; }
    function kindOf(s) { return off.indexOf(s) > -1 ? "off" : ""; }
    function marked() { return off.filter(function (s, i) { return inside(s) && off.indexOf(s) === i; }); }
    function outside() { return off.filter(function (s, i) { return real(s) && !inside(s) && off.indexOf(s) === i; }).sort(); }
    function range(a, b) { var out = []; if (a > b) { var c = a; a = b; b = c; } for (var s = a; s <= b; s = add(s, 1)) if (can(s)) out.push(s); return out; }
    function due(s) { return kit.dueOn(rec ? (rec.label || rec.slug) + " " + rec.slug : num, s); }
    /* The calendar weeks class runs in: each has a pull request day, whether or not that day is off. */
    function isDue(s) { return due(s) === s && add(s, 6 - nth(s)) >= cal.first && add(s, -nth(s)) <= cal.last; }
    function dueWeeks(p) { var out = {}; p.sch.forEach(function (s) { var at = due(s); out[at] = Math.ceil(p.sch.filter(function (x) { return x <= at; }).length / 5); }); return JSON.stringify(out); }

    function missing() {
      var out = [];
      if (!rec && (!num.trim() || taken())) out.push("num");
      if (start ? !real(start) : fresh || rec.start || typing() || typedDays) out.push("start");
      if (zoom.trim() && !kit.zoomOk(zoom.trim())) out.push("zoom");
      if (fresh && !marked().length && !none) out.push("dates");
      return out;
    }
    function taken() { return adds.has(numberOf(num)) ? null : named(kit.cohorts(), num); }
    var NAMES = { num: "cohort number", start: "first class day", zoom: "Zoom link", dates: "days off" };
    function trouble(k) {
      if (k === "num") return num.trim() ? called(num) + " is already here. Change it with Configure in Edit cohorts." : "Enter a cohort number.";
      if (k === "start") return start ? "Pick a valid first class day." : "Pick the first class day.";
      if (k === "zoom") return "Paste the class link from Zoom. It starts with https:// and is on zoom.us.";
      return cal ? "Mark at least one day, or tick “No days off”." : "";
    }
    function state(k, miss) {
      var n = marked().length;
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
      var line = miss.length ? "Before you save: " + and(miss.map(function (k) { return NAMES[k]; })) + "." : effect();
      if ($("#dk-s-line").textContent !== line) $("#dk-s-line").textContent = line;
      $("#dk-s-line").toggleAttribute("data-miss", !!miss.length);
      if (asked && asked !== now()) ask(false);
    }
    function effect() {
      if (!cal) return "The first class day is still missing. You can save the rest without it.";
      if (!was) return "The last class day will be " + kit.fmt(cal.last) + ".";
      var last = was.last === cal.last ? "the last class day stays " + kit.fmt(cal.last) : "the last class day moves from " + kit.fmt(was.last) + " to " + kit.fmt(cal.last);
      if (was.first === cal.first) return last.charAt(0).toUpperCase() + last.slice(1) + ".";
      return (was.first <= today ? "This cohort has started, so saving moves its lessons" + (dueWeeks(was) !== dueWeeks(cal) ? " and pull request dates" : "") + ". " : "") +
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
    function label(s) {
      var n = cal.no[s];
      return kit.fmt(s, true) + ". " + (n ? kit.dayName(n) : "No class") + (isDue(s) ? ", pull request due at noon" : "") + (s === today ? ", today" : s < today ? ", passed" : "");
    }
    function dayHTML(s) {
      var i = Number(s.slice(8)), flag = isDue(s) ? '<span class="dk-cf-pr">' + ic("due") + "<span>PR due</span></span>" : "";
      if (!inside(s)) return "<td><span>" + i + "</span>" + (flag && '<span class="vh">, pull request due at noon</span>' + flag.replace("<span>PR", '<span aria-hidden="true">PR')) + "</td>";
      var n = cal.no[s], k = KINDS.find(function (x) { return x.k === kindOf(s); }), wk = n && n % 5 === 1 ? '<span class="dk-cf-w">W<span>eek </span>' + Math.ceil(n / 5) + "</span>" : "";
      return '<td role="gridcell" aria-selected="' + (picked.indexOf(s) > -1) + '"><button type="button" data-d="' + s + '" tabindex="' + (s === focus ? 0 : -1) + '" aria-label="' + label(s) + '"' + (k.k ? ' data-k="' + k.k + '"' : "") +
        (s <= today ? " data-past" : "") + (s === today ? " data-today" : "") + "><b>" + i + "</b>" + wk + (k.k ? '<span class="dk-cf-kd">' + ic(k.i) + "<span>" + k.w + "</span></span>" : "") + flag + "</button></td>";
    }
    function drawMonth() {
      var ms = months();
      if (ms.indexOf(view) < 0) view = view < ms[0] ? ms[0] : ms[ms.length - 1];
      if (!inside(focus) || focus.slice(0, 7) !== view) {
        focus = picked.find(function (s) { return inside(s) && s.slice(0, 7) === view; }) || "";
        for (var f = view + "-01"; !focus && f.slice(0, 7) === view; f = add(f, 1)) if (inside(f)) focus = f;
      }
      var lead = nth(view + "-01"), s = view + "-01", cells = new Array(lead).fill("<td></td>"), rows = [], on = marked(), title = MONTHS[Number(view.slice(5)) - 1] + " " + view.slice(0, 4);
      for (; s.slice(0, 7) === view; s = add(s, 1)) cells.push(dayHTML(s));
      while (cells.length) rows.push("<tr>" + cells.splice(0, 7).join("") + "</tr>");
      $(".dk-cf-cal").innerHTML = '<div class="dk-cf-ms"><div role="group" aria-label="Month">' + ms.map(function (m) {
        var n = on.filter(function (x) { return x.slice(0, 7) === m; }).length;
        return '<button type="button" data-m="' + m + '" aria-pressed="' + (m === view) + '"><b>' + MONTHS[Number(m.slice(5)) - 1] + "</b><span>" + (n ? n + " marked" : "None marked") + "</span></button>";
      }).join("") + '</div><button type="button" data-several aria-pressed="' + several + '">Pick several</button></div>' +
        '<table role="grid" aria-label="' + title + '" aria-multiselectable="true" aria-describedby="dk-keys"><thead><tr>' + WEEKDAYS.map(function (w, i) { return '<th scope="col" abbr="' + w + (i > 4 ? '" class="dk-cf-we' : "") + '">' + w.slice(0, 3) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table>" +
        '<p class="dk-cf-key"><span>' + ic("due") + "Pull request due at noon</span><span>" + ic("x") + 'No class</span><span class="dk-cf-tip" id="dk-keys">Drag, or hold Shift, to pick days in a row.</span></p>';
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
      var list = picked.slice().sort(), one = list.length === 1, s = list[0], locked = !list.some(can), n = one && cal.no[s];
      var kinds = list.map(kindOf), k = kinds.length && kinds.every(function (x) { return x === kinds[0]; }) ? kinds[0] : null;
      var title = one ? kit.fmt(s, true) : list.length ? list.length + " days picked" : "No days picked";
      var sub = one ? (n ? kit.dayName(n) : "No class") + (s === today ? ", today" : "") : list.length ? runs(list) : "Pick them in the calendar.";
      var html = "<h4>" + title + "</h4><p>" + sub + "</p>", now = $(".dk-cf-now");
      if (now._was !== html) { now.innerHTML = html; now._was = html; }
      form.querySelectorAll("[data-t]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-t") === k)); b.disabled = locked; });
      var dues = k === "off" ? list.filter(isDue) : [];
      var rule = !list.length ? "" : locked ? (s === today ? "Only days after today can change." : "This day has passed, so it can’t change.") :
        k === "off" ? "Lessons after " + (one ? "it move one class day later." : "these move " + list.length + " class days later.") + (dues.length ? " The pull request is still due " + (one ? "that day" : and(dues.map(function (x) { return kit.fmt(x); }))) + " at noon." : "") :
        k === "" ? (one ? "A normal class day." : "Normal class days.") : "Some of these are days off. Pick one to set them all.";
      if ($(".dk-cf-r").textContent !== rule) $(".dk-cf-r").textContent = rule;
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
    function setKind(k) {
      var days = picked.filter(can);
      off = off.filter(function (s) { return days.indexOf(s) < 0; });
      if (k === "off") off = off.concat(days);
      if (off.length && none) { $("#dk-none").checked = false; setNone(false); }
      over = true; typedDays = ""; typed("");
      cal = plan();
      picked = picked.filter(inside);
      drawDates();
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
      input.focus(); $("#dk-type-x").scrollIntoView({ block: "nearest" }); paint();
      return !!good.length && !bad.length;
    }
    /* Typed dates would be lost by a save, so it stops for them. True when it stopped. */
    function stopForTyped() {
      if (!cal || (!typing() && typedDays !== "new")) return false;
      if (typing() && !pickTyped(true)) return true;
      typedDays = "told";
      $("#dk-type-x").textContent = "Choose Class day or No class for " + runs(picked.slice().sort()) + ", then save.";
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
        tried = true; paint();
        ({ num: $("#dk-num"), start: $("#dk-start"), zoom: $("#dk-zoom"), dates: $("#dk-none") }[miss[0]]).focus();
        return;
      }
      lock(true); tell("Saving…");
      $('[type="submit"]').focus(); // a field that had focus is inert now
      var why = rec ? "" : await addIt(again);
      if (why) { lock(false); paint(); tell(why); return; }
      var before = saves.get(rec.slug), body = kit.body(rec, start, off.slice().sort(), zoom, !!before && before.sentZoom);
      saves.set(rec.slug, { start: start, off: body.holidays, zoom: zoom, sentZoom: "zoom" in body });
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
      else if (e.target.id !== "dk-type") return;
      tell(""); paint();
    });
    form.addEventListener("change", function (e) {
      if (e.target.id === "dk-none") { setNone(!!e.target.checked); cal = plan(); tell(""); drawDates(); }
      if (e.target.id !== "dk-start") return;
      start = e.target.value; tell("");
      // The date box reports each digit of the year, so an unfinished date only closes the calendar once focus leaves.
      if (real(start) || !cal) restart(); else paint();
    });
    form.addEventListener("focusout", function (e) { if (e.target.id === "dk-start" && cal && !real(start)) restart(); });
    form.addEventListener("click", function (e) {
      var hit = function (q) { var b = e.target.closest(q); return b && b.getAttribute("aria-disabled") !== "true" ? b : null; }, b;
      if ((b = hit("[data-d]"))) { var swallow = dragged && e.detail; dragged = false; if (!swallow) pick(b.getAttribute("data-d"), { shift: e.shiftKey, more: e.metaKey || e.ctrlKey }); }
      else if ((b = hit("[data-m]"))) { view = b.getAttribute("data-m"); drawMonth(); $('[data-m="' + view + '"]').focus(); }
      else if ((b = hit("[data-several]"))) { several = !several; b.setAttribute("aria-pressed", String(several)); }
      else if ((b = hit("[data-t]"))) { if (!b.disabled) { tell(""); setKind(b.getAttribute("data-t")); } }
      else if (hit("[data-pick]")) pickTyped();
      else if (hit("[data-clear]")) { off = off.filter(function (s) { return !real(s) || inside(s) || s <= today; }); tell(""); drawDates(); $("#dk-off-h").focus(); }
      else if (hit("[data-again]")) save(true);
      else if (hit("[data-keep]")) { ask(false); (form.contains(back) ? back : $("#dk-s-h")).focus(); }
      else if (hit("[data-x], [data-drop]") && !(e.detail > 1) && mayClose()) kit.hide(d);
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
