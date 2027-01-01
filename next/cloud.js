/* cloud.js: Cloud and certifications (next/certifications.html). The address says what shows: a tab, an exam part or
   a practice step, so every link lands, Back works and nothing here is saved or sent. The cloud switch and the
   Week 6 checklist are reading.js's.
   This week opens on the week's own cloud lessons and offers its practice under them. Saved progress is read, never
   written: a week nobody has named, and a visitor who isn't signed in, get no day rows rather than a wrong "Not
   started". */
(function () {
  "use strict";
  var D = document, root = D.documentElement, F = window.FDE || {};
  var HOME = "this-week", SITE = " | FDE program";
  var h1, title, plainLead, shown = false;

  function all(sel, from) { return Array.prototype.slice.call((from || D).querySelectorAll(sel)); }
  function el(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function mark(n, name, on) { if (on) n.setAttribute(name, ""); else n.removeAttribute(name); }
  function cloud() { return root.getAttribute("data-cloud") || "both"; }
  function fits(n) { var col = n.getAttribute("data-col"); return !col || cloud() === "both" || cloud() === col; }
  function opened(w) { return !window.FDE_weekOpen || window.FDE_weekOpen(w); }
  function isOpen(w) { return opened(w) || !!(window.FDE_canPreview && window.FDE_canPreview()); }
  // As the menu's practiceWeek: a week that hasn't opened is nobody's "now", a previewing trainer's included.
  function myWeek() { var w = Number(window.FDE_WORK && window.FDE_WORK.week) || 0; return opened(w) ? w : 0; }

  function reveal(n) {
    var top = n.getBoundingClientRect().top;
    if (top < 60 || top > window.innerHeight * 0.6) n.scrollIntoView({ block: "start" });
  }
  function land(n) { reveal(n); n.focus({ preventScroll: true }); }
  function toTop() { if (window.scrollTo) window.scrollTo(0, 0); }

  // A damaged address, such as #%, is no address.
  function address() { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ""; } }

  // how: "load", "move" (the address changed) or "stay" (redraw in place).
  function route(how) {
    var id = address(), at = id ? D.getElementById(id) : null, onPage = at && at.closest(".cc-view");
    if (id && shown && !onPage) return;     // the skip link, not a tab
    if (!onPage) at = D.getElementById(HOME);
    shown = true;
    var view = at.closest(".cc-view");
    var practice = at.closest(".cc-practice") || (view.id === "practices" ? view.firstElementChild : null);
    showView(view, practice);
    if (practice) { openPractice(practice, at, how === "move"); return; }
    showParts(at.closest(".rd-dom"));
    if (at !== view.firstElementChild) {
      if (how === "move") land(at); else if (how === "load") reveal(at);
    } else if (how === "move") {
      toTop();
      if (!D.activeElement || !D.activeElement.closest(".cc-tabs")) at.focus({ preventScroll: true });
    }
  }
  function showView(view, practice) {
    all(".cc-view").forEach(function (v) { mark(v, "data-on", v === view); });
    all(".cc-tabs a").forEach(function (a) {
      if (view.contains(D.getElementById(a.getAttribute("href").slice(1)))) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    mark(D.body, "data-practice", !!practice);
    h1.textContent = practice ? practice.getAttribute("data-title") : title;
    D.title = h1.textContent + SITE;
  }
  function showParts(part) {
    all(".rd-cert").forEach(function (cert) { choosePart(cert, part && cert.contains(part) ? part : cert.querySelector(".rd-dom[data-on]") || cert.querySelector(".rd-dom")); });
  }
  function choosePart(cert, part) {
    all(".rd-dom", cert).forEach(function (d) { mark(d, "data-on", d === part); });
    all(".cc-map nav a", cert).forEach(function (a) {
      if (a.getAttribute("href") === "#" + part.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  }

  function openPractice(p, at, moved) {
    var week = +p.getAttribute("data-week"), closed = !isOpen(week);
    all(".cc-practice").forEach(function (x) { mark(x, "data-on", x === p); });
    mark(p, "data-closed", closed);
    if (closed) {
      if (!p.querySelector(".cc-closed")) {
        var card = el("section", "card cc-closed"), back = el("a", "btn cc-go", "See all five weeks");
        back.href = "#" + HOME;
        card.append(el("h2", null, "Opens with the week"), el("p", null, "This practice goes with Week " + week + ", so it opens when that week does."), back);
        p.appendChild(card);
      }
      if (moved) { toTop(); h1.focus({ preventScroll: true }); }
      return;
    }
    var side = at.closest(".cc-side") || p.querySelector(".cc-side");
    // The other cloud's question isn't on this path, so its address opens this cloud's question.
    if (!fits(side)) side = all(".cc-side[data-col]", p).filter(fits)[0];
    var key = side.getAttribute("data-step");
    all(".cc-side", p).forEach(function (s) { mark(s, "data-on", s === side); });
    all(".cc-main", p).forEach(function (m) { mark(m, "data-on", m.getAttribute("data-for").split(" ").indexOf(key) >= 0); });
    var steps = all(".cc-steps a", p).filter(function (a) { return fits(a.parentNode); }), i;
    for (i = 0; steps[i].getAttribute("data-to") !== key; i += 1);
    all(".cc-steps a", p).forEach(function (a) {
      if (a === steps[i]) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current");
      mark(a, "data-peek", a === steps[i + 1]);
    });
    var next = side.querySelector("[data-next]"), to = steps[i + 1];
    if (next && to) {
      next.setAttribute("href", to.getAttribute("href"));
      next.textContent = "Next: " + to.querySelector("[data-next-name]").textContent;
    }
    if (moved) { toTop(); side.focus({ preventScroll: true }); }
  }

  function check(form) {
    var picked = all("input", form).filter(function (r) { return r.checked; })[0];
    if (!picked || form.hasAttribute("data-checked")) return;
    var right = form.getAttribute("data-answer"), p = form.closest(".cc-practice"), step = form.closest(".cc-side").getAttribute("data-step");
    form.setAttribute("data-checked", "");
    all("input", form).forEach(function (r) { r.disabled = true; });
    if (picked.value !== right) {
      mark(picked.closest("label"), "data-wrong", true);
      var why = form.querySelector('[data-why="' + picked.value + '"]'), said = form.querySelector(".cc-picked");
      said.textContent = why ? "You picked " + why.textContent : "You picked " + picked.value + ".";
      said.hidden = false;
    }
    mark(p.querySelector('.cc-steps a[data-to="' + step + '"]'), "data-checked", true);
    if (step === "ask") mark(p, "data-asked", true);
    form.querySelector(".cc-ans").open = true;
    land(form.querySelector(".cc-ans > div"));
  }

  function signedIn() { return !!(window.FDE_LEARNER && window.FDE_LEARNER.signedIn()); }
  // The days with a cloud part, as the Lessons tab lists them, so This week and that tab can never disagree.
  function cloudDays(w) {
    return all("#provider-pages [data-day]").filter(function (a) { return +a.getAttribute("data-day").slice(1, 3) === w; });
  }
  function dayState(a) { var id = a.getAttribute("data-day"); return F.dayState(id) === "done" ? "done" : lessonStarted(id) ? "in-progress" : "not-started"; }
  function brand() { return { aws: "AWS", gcp: "Google Cloud" }[cloud()] || ""; }   // "" while both are on
  var SAID = { done: "Done", "in-progress": "Started", "not-started": "Not started" };
  var COUNT = ["no", "One", "Two", "Three", "Four", "Five"];

  function drawWeeks() {
    var now = myWeek(), know = signedIn();
    all(".cc-weeks li").forEach(function (li) {
      var w = +li.getAttribute("data-week"), a = li.querySelector("a"), open = isOpen(w);
      // Signed out, or a week with no cloud lesson of its own: the card counts nothing and claims nothing.
      var days = opened(w) && know ? cloudDays(w) : [], done = days.filter(function (d) { return dayState(d) === "done"; }).length;
      mark(li, "data-now", w === now);
      li.querySelector(".cc-wk").textContent = "Week " + w + (w === now ? ", now" : "");
      li.querySelector(".cc-state").textContent = !opened(w) ? "Opens with the week" : !days.length ? "About 15 minutes"
        : (done === days.length ? "All " + done : done + " of " + days.length) + " " + (brand() || "cloud") + " lessons done";
      bars(li, days);
      if (open) { a.setAttribute("href", "#practice-w" + w); a.removeAttribute("aria-disabled"); }
      else { a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); a.setAttribute("role", "link"); }
    });
    var p = D.getElementById("practice-w" + now), lead = D.getElementById("cc-lead");
    if (!p) { lead.removeAttribute("data-key"); lead.replaceChildren.apply(lead, plainLead); return; }
    var days = know ? cloudDays(now) : [];
    var key = now + cloud() + days.map(dayState).join(" ");
    if (lead.getAttribute("data-key") === key) return;
    lead.setAttribute("data-key", key);
    if (days.length) weekLead(lead, now, p, days); else practiceLead(lead, now, p);
    names();
  }
  function bars(li, days) {
    var bar = li.querySelector(".cc-bar"), state = li.querySelector(".cc-state");
    if (!days.length) { if (bar) bar.remove(); return; }
    if (!bar) { bar = el("span", "cc-bar"); bar.setAttribute("aria-hidden", "true"); state.parentNode.insertBefore(bar, state); }
    bar.replaceChildren.apply(bar, days.map(function (d) { var i = el("i"); mark(i, "data-done", dayState(d) === "done"); return i; }));
  }
  // This week: the week's own cloud lessons, then its practice. The first lesson not done holds the one solid button.
  function weekLead(lead, w, p, days) {
    var list = el("ol", "cc-days"), next = null, kids;
    days.forEach(function (a) {
      var state = dayState(a), day = a.getAttribute("data-day").slice(4), row = el("span", "cc-dayr");
      var name = el("span", "cc-dayt", a.textContent.replace(/^Day \d+:\s*/, "")), word = el("span", "state", SAID[state]);
      word.setAttribute("data-state", state);
      if (!next && state !== "done") { next = { a: a, state: state, day: day }; name.setAttribute("data-next", ""); }
      row.append(name, word);
      list.appendChild(el("li")).append(el("span", "cc-dayn", "Day " + day), row);
    });
    kids = [el("h3", null, "Week " + w + " on " + (brand() || "both clouds")),
      el("p", null, brand() ? "Each lesson opens at its " + brand() + " part." : "Each lesson opens at both clouds’ parts."), list];
    if (next) {
      var go = el("a", "btn cc-go", (next.state === "in-progress" ? "Continue Day " : "Start Day ") + next.day);
      go.href = next.a.getAttribute("href") + "#cloud";
      var row = el("p", "cc-row");
      row.appendChild(go);
      kids.push(row);
    }
    kids.push(thenPractice(w, p, !next));
    lead.replaceChildren.apply(lead, kids);
  }
  // Once every lesson is done the practice is the only thing left, so its button is the solid one.
  function thenPractice(w, p, solid) {
    var box = el("div", "cc-then"), title = p.getAttribute("data-title"), n = all(".cc-steps li", p).filter(fits).length;
    var go = el("a", "btn " + (solid ? "cc-go" : "btn-outline"), "Practice questions");
    go.href = "#practice-w" + w;
    box.append(el("h4", null, "Then practice: " + title.charAt(0).toLowerCase() + title.slice(1)),
      el("p", "cc-quiet", (COUNT[n] || n) + " questions, about 15 minutes. No cloud account needed."), go);
    return box;
  }
  function practiceLead(lead, now, p) {
    var list = el("ol", "cc-qs"), row = el("p", "cc-row"), start = el("a", "btn cc-go", "Start practice");
    all(".cc-steps li", p).forEach(function (step) {
      var li = el("li"), col = step.getAttribute("data-col");
      if (col) li.setAttribute("data-col", col);
      li.appendChild(step.querySelector(".cc-name").cloneNode(true));
      list.appendChild(li);
    });
    start.href = "#practice-w" + now;
    row.append(start, el("span", "cc-quiet", "Week " + now + ". About 15 minutes. No cloud account needed."));
    lead.replaceChildren(el("h3", null, p.getAttribute("data-title")), p.querySelector(".cc-said").cloneNode(true), list, row);
  }
  function names() {
    var word = { aws: "AWS", gcp: "Google Cloud" }[cloud()] || "each cloud";
    all("[data-cloud-word]").forEach(function (s) { s.textContent = word; });
  }

  // F.dayState calls Week 1, Day 1 started before anything is saved, so the saved states are read here. A saved
  // "not-started" beats a percentage a different learner left in this browser, until the day counts as done.
  function lessonStarted(id) {
    var saved = (F.get("days", null) || {})[id];
    return saved === "in-progress" || F.dayState(id) === "done" || (!saved && F.dayPct(id) > 0);
  }
  function drawStarted() {
    var know = signedIn(), rows = all(".rd-objs [data-lessons]"), on = {};
    rows.forEach(function (r) { on[r.getAttribute("data-objective")] = know && r.getAttribute("data-lessons").split(" ").some(lessonStarted); });
    var any = Object.keys(on).some(function (k) { return on[k]; });
    mark(D.body, "data-progress", any);
    D.querySelector(".cc-legend").hidden = !any;
    D.querySelector(".cc-signin").hidden = know;
    all(".cc-doms .cc-bar i").forEach(function (i) { mark(i, "data-started", on[i.getAttribute("data-objective")]); });
    rows.forEach(function (r) {
      var yes = on[r.getAttribute("data-objective")];
      mark(r, "data-started", yes);
      r.textContent = !any ? "" : yes ? "Started" : "Not started";
    });
    all(".cc-map nav a").forEach(function (a) {
      var part = all("[data-lessons]", D.getElementById(a.getAttribute("href").slice(1)));
      var left = part.filter(function (r) { return !r.hasAttribute("data-started"); }).length;
      a.querySelector("[data-left]").textContent = !any ? "" : left ? left + " not started" : "All started";
    });
  }

  function onCloud() { names(); drawWeeks(); route("stay"); }
  function onProgress() { drawWeeks(); drawStarted(); }

  function boot() {
    h1 = D.getElementById("cc-title");
    if (!h1) return;
    title = h1.textContent;
    plainLead = Array.prototype.slice.call(D.getElementById("cc-lead").childNodes);
    D.addEventListener("change", function (e) {
      var form = e.target.closest && e.target.closest(".cc-q");
      if (form) form.querySelector("button[type=submit]").disabled = false;
      else if (e.target.name === "cloud") onCloud();
    });
    D.addEventListener("submit", function (e) {
      if (!e.target.classList || !e.target.classList.contains("cc-q")) return;
      e.preventDefault();
      check(e.target);
    });
    D.addEventListener("click", function (e) {
      // Beside each other, the list stays put while the part changes. Stacked on a phone, the link goes to the part.
      var part = e.target.closest && e.target.closest(".cc-map nav a");
      if (part && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) && window.matchMedia && window.matchMedia("(min-width: 760px)").matches) {
        e.preventDefault();
        if (part.getAttribute("href") !== location.hash) history.pushState(null, "", part.getAttribute("href"));
        route("stay");
        return;
      }
      var b = e.target.closest && e.target.closest("[data-compare]");
      if (!b) return;
      var side = b.closest(".cc-side");
      mark(side, "data-compared", true);
      land(side.querySelector(".cc-reply"));
    });
    D.addEventListener("fde-cloud-path-change", onCloud);
    window.addEventListener("fde-cloud-path-change", onCloud);
    D.addEventListener("fde-work-known", drawWeeks);
    D.addEventListener("fde-learner-progress", onProgress);
    window.addEventListener("hashchange", function () { route("move"); });
    names();
    drawWeeks();
    drawStarted();
    route("load");
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
