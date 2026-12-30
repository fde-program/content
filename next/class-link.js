/* GET /me/class-link answers { ok, cohort, link: { url, cohort } | null } for the learner's own cohort. Signed out,
   nothing is fetched or drawn. The link is checked again here (https, zoom.us). This repository is public: never
   write a class link in it.
   The same answer may carry the cohort's calendar, each part left out until the service has it:
     classTimes: [{ time: "10:30", zone: "America/New_York" }]   when class starts, each class day
     start: "2026-12-07", holidays: ["2026-12-25"]               no class before it, on these days, or on a weekend
     events: [{ date: "2026-12-30", kind: "qc", time: "11:00", zone: "America/New_York" }]
     classChanges: [{ date: "2026-12-30", time: "13:30", to: "15:00", zone: "America/New_York" }]
                                                                  one class on one day: moved, or cancelled when to is ""
   A zone is a name, never an offset, so a clock change is worked out for the day itself. Everyone reads the times in
   their own browser's time zone. FDE_CLASS keeps them for Home. */
(function (root) {
  "use strict";
  var D = root.document;

  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function signedIn() {
    try { return !!(root.localStorage.getItem("fde_identity") || root.localStorage.getItem("fde_session")); } catch (e) { return false; }
  }
  async function token() {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(false);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  function zoomOk(v) {
    var s = String(v == null ? "" : v);
    if (!s || s.length > 500) return false;
    var u;
    try { u = new URL(s); } catch (e) { return false; }
    var h = u.hostname.toLowerCase();
    return u.protocol === "https:" && !u.username && !u.password && !u.port && (h === "zoom.us" || /\.zoom\.us$/.test(h));
  }

  function pick(body) {
    var l = body && body.ok && body.link;
    if (!l || !zoomOk(l.url)) return null;
    return { url: String(l.url), cohort: String(l.cohort || "").slice(0, 40) };
  }

  // One fetch, no retry: a forced refresh would sign an email learner out (ensureSession).
  async function load() {
    if (!run() || !signedIn() || typeof root.fetch !== "function") return null;
    var t = await token();
    if (!t) return null;
    var res, body = null, K = root.FDE_KEEP, had = K && K.get("/me/class-link");
    if (had) tellCohort(had.body);
    try { res = await root.fetch(run() + "/me/class-link", { headers: { authorization: "Bearer " + t }, cache: "no-store" }); } catch (e) { return null; }
    if (!res.ok) return null;
    try { body = await res.json(); } catch (e) { return null; }
    if (K && body && body.ok) K.put("/me/class-link", Object.assign({}, body, { link: body.link && { cohort: body.link.cohort } }));   // not the meeting link
    if (!had || JSON.stringify(calendar(had.body)) !== JSON.stringify(calendar(body)) || root.FDE_COHORT !== String(body.cohort || (body.link && body.link.cohort) || "").slice(0, 40)) tellCohort(body);
    return pick(body);
  }
  var MIN = 60000, SOON = 10, JUST_ON = 15;   // minutes: orange before class, and how long it says Join now
  var KIND = { qc: "QC meeting", portfolio: "Portfolio meeting", meeting: "Meeting" };
  function clockIn(zone, ms) {
    var out = {};
    new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(ms)).forEach(function (p) { out[p.type] = p.value; });
    return out;
  }
  function dayIn(zone, ms) { var p = clockIn(zone, ms); return p.year + "-" + p.month + "-" + p.day; }
  /* The moment a clock in that zone reads date and time, or NaN. */
  function moment(date, time, zone) {
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ""), t = /^(\d{1,2}):(\d{2})$/.exec(time || "");
    if (!d || !t || !zone || Number(t[1]) > 23 || Number(t[2]) > 59) return NaN;
    var want = Date.UTC(d[1], d[2] - 1, d[3], t[1], t[2]);
    function ahead(ms) { var p = clockIn(zone, ms); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms; }
    try { return want - ahead(want - ahead(want)); } catch (e) { return NaN; }   // a zone this browser doesn't know
  }
  function rows(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === "object"; }).slice(0, 200) : []; }
  function classOn(c, day) { return new Date(day + "T12:00:00Z").getUTCDay() % 6 !== 0 && day >= c.start && c.off.indexOf(day) < 0; }
  function calendar(body) {
    var c = {
      times: rows(body.classTimes).filter(function (t) { return !isNaN(moment("2026-01-05", t.time, t.zone)); }),
      start: String(body.start || ""), off: Array.isArray(body.holidays) ? body.holidays : []
    };
    c.changes = rows(body.classChanges).filter(function (x) {
      return classOn(c, x.date) && c.times.some(function (t) { return t.time === x.time && t.zone === x.zone; }) && (x.to === "" || !isNaN(moment(x.date, x.to, x.zone)));
    });
    c.events = rows(body.events).map(function (e) { return { title: KIND[e.kind] || "", at: moment(e.date, e.time, e.zone) }; })
      .concat(c.changes.map(function (x) {
        var was = moment(x.date, x.time, x.zone);
        return x.to ? { title: "Class moved", at: moment(x.date, x.to, x.zone), was: was } : { title: "Class cancelled", at: was };
      }))
      .filter(function (e) { return e.title && !isNaN(e.at); }).sort(function (a, b) { return a.at - b.at; });
    return c;
  }
  /* The class on now or the next one near today, as a moment, or 0. The day before and after are looked at too: a
     class can fall on another date where the reader is. */
  function nextClass(c, now) {
    var best = 0;
    c.times.forEach(function (t) {
      [-1, 0, 1].forEach(function (n) {
        var day = dayIn(t.zone, now + n * 1440 * MIN);
        if (!classOn(c, day)) return;
        var x = c.changes.filter(function (y) { return y.date === day && y.time === t.time && y.zone === t.zone; })[0];
        if (x && !x.to) return;
        var at = moment(day, x ? x.to : t.time, t.zone);
        if (at + JUST_ON * MIN > now && (!best || at < best)) best = at;
      });
    });
    return best;
  }
  function clock(at) { return new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
  /* What the button says: { lead, main, tail, soon }. Narrow screens drop the lead and the tail. */
  function words(c, now) {
    var at = c && c.times.length ? nextClass(c, now) : 0, left = Math.ceil((at - now) / MIN);
    if (at && left <= 0) return { lead: "", main: "Join", tail: " now", soon: true };
    if (at && left <= SOON) return { lead: "Class in ", main: left + " min", tail: "", soon: true };
    return { lead: "", main: "Join class", tail: at && new Date(at).toDateString() === new Date(now).toDateString() ? ", " + clock(at) : "", soon: false };
  }

  function tellCohort(body) {
    var c = body && body.ok && (body.cohort || (body.link && body.link.cohort));
    if (!c) return;
    root.FDE_COHORT = String(c).slice(0, 40);
    root.FDE_CLASS = calendar(body);
    try { D.dispatchEvent(new root.CustomEvent("fde-cohort")); } catch (e) {}
  }

  var ZOOM = '<svg class="zoom-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle class="zm-bg" cx="12" cy="12" r="12"/><path class="zm-fg" d="M5.5 9c0-.6.5-1.1 1.1-1.1h6.6c1 0 1.9.9 1.9 1.9v5.1c0 .6-.5 1.1-1.1 1.1H7.4c-1 0-1.9-.9-1.9-1.9V9zm10.3 1.8 2.8-2c.3-.2.7 0 .7.4v6.3c0 .4-.4.6-.7.4l-2.8-2v-3.1z"/></svg>';

  function draw(link) {
    var bar = link && D.querySelector(".topbar-in"), brand = bar && bar.querySelector(".brand");
    if (!brand || bar.querySelector(".class-link")) return null;
    var a = D.createElement("a");
    a.className = "class-link";
    a.href = link.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.title = "Class on Zoom" + (link.cohort ? ", " + link.cohort : "");
    write(a, link);
    bar.insertBefore(a, bar.children[Array.prototype.indexOf.call(bar.children, brand) + 1] || null);
    bar.classList.add("has-class");
    keepTime(a, link);
    return a;
  }
  function write(a, link) {
    var w = words(root.FDE_CLASS, Date.now()), said = w.lead + w.main + w.tail, who = link.cohort ? ", " + link.cohort : "";
    if (a._said === said) return;
    a._said = said;
    a.className = "class-link" + (w.soon ? " is-soon" : "");
    a.setAttribute("aria-label", (said === "Join class" ? "Join class on Zoom" : said + ", on Zoom") + who + " (opens a new tab)");
    a.innerHTML = ZOOM + '<span class="lbl"><span class="lbl-x">' + w.lead + "</span>" + w.main + '<span class="lbl-x">' + w.tail + "</span></span>";
  }
  /* Reads the clock again each minute, and when a page left in the background comes back. */
  function keepTime(a, link) {
    if (!root.FDE_CLASS || !root.FDE_CLASS.times.length) return;
    (function next() { root.setTimeout(function () { write(a, link); next(); }, MIN - Date.now() % MIN); })();
    D.addEventListener("visibilitychange", function () { if (!D.hidden) write(a, link); });
  }

  async function start() { draw(await load()); }

  root.FDE_CLASS_LINK = { calendar: calendar, _test: { zoomOk: zoomOk, pick: pick, draw: draw, load: load, signedIn: signedIn, moment: moment, calendar: calendar, words: words } };
  if (D && !root.FDE_CLASS_LINK_NO_AUTO) {
    try { D.dispatchEvent(new root.CustomEvent("fde-class-kit")); } catch (e) {}   // a trainer's Home may have drawn its dates already
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
