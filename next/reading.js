/* reading.js: the reading-guide template for the resource pages (see viz/registry.json): guides you step through,
   tabs, example carousels, local forms, checklists, drills, the cloud path switch and the atlas map.
   Everything here enhances static HTML in each page, so every page reads in full
   without JavaScript. State lives in the shell's store (FDE.get/FDE.set, already wrapped in try/catch)
   under "rd:" keys. No network calls. */
(function () {
  "use strict";
  var F = window.FDE || { get: function (k, fb) { return fb; }, set: function () {}, isTyping: function () { return false; }, reducedMotion: function () { return false; } };
  var live = document.getElementById("rd-live");
  var say = function (msg) { if (!live) return; live.textContent = ""; setTimeout(function () { live.textContent = msg; }, 30); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var get = function (k, fb) { var v = F.get("rd:" + k, fb); return v == null ? fb : v; };
  var set = function (k, v) { F.set("rd:" + k, v); };
  var page = (location.pathname.split("/").pop() || "page").replace(/\.html$/, "");
  var reduced = function () { return F.reducedMotion(); };
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function enter(el, dir) {
    if (reduced() || !el.animate) return;
    el.animate([{ opacity: 0, transform: "translateX(" + (dir * 24) + "px)" }, { opacity: 1, transform: "none" }],
      { duration: 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }

  /* ---------------------------------------------------------------- guides */
  function initGuide(root) {
    var name = root.getAttribute("data-guide");
    var steps = $$(".rd-step", root);
    var links = $$("[data-step-link]", root);
    var rail = root.querySelector(".rd-rail");
    var list = rail.querySelector("ol");
    var pager = root.querySelector(".rd-pager");
    var progT = root.querySelector(".rd-progress-t");
    var meter = root.querySelector(".rd-meter i");
    var seen = get(name + ":seen", {});
    var cur = -1;

    // Below 1024px the rail folds into one button that says where you are.
    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "rd-rail-toggle";
    toggle.setAttribute("aria-expanded", "false");
    list.id = list.id || "rd-rail-" + name;
    toggle.setAttribute("aria-controls", list.id);
    rail.insertBefore(toggle, list);
    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      rail.classList.toggle("is-open", open);
    });

    var prev = document.createElement("button");
    var next = document.createElement("button");
    prev.type = next.type = "button";
    prev.className = "btn btn-quiet rd-prev";
    next.className = "btn btn-primary rd-next";
    pager.appendChild(prev);
    pager.appendChild(next);
    prev.addEventListener("click", function () { go(cur - 1, true); });
    next.addEventListener("click", function () { go(cur + 1, true); });

    function indexOfId(id) {
      if (!id) return -1;
      var el = document.getElementById(id);
      if (!el) return -1;
      var s = el.closest(".rd-step");
      return s ? steps.indexOf(s) : -1;
    }

    function show(i, opts) {
      opts = opts || {};
      i = Math.max(0, Math.min(steps.length - 1, i));
      var dir = i >= cur ? 1 : -1;
      var changed = i !== cur;
      cur = i;
      steps.forEach(function (s, j) { s.hidden = j !== i; });
      links.forEach(function (a, j) {
        if (j === i) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current");
        a.classList.toggle("is-seen", !!seen[steps[j].id]);
      });
      seen[steps[i].id] = 1;
      set(name + ":seen", seen);
      set(name + ":step", steps[i].id);
      var t = steps[i].getAttribute("data-title");
      toggle.textContent = "";
      var tn = document.createElement("span"); tn.className = "num"; tn.textContent = (i + 1) + " of " + steps.length;
      var tt = document.createElement("span"); tt.textContent = t;
      toggle.appendChild(tn); toggle.appendChild(tt);
      var nSeen = steps.filter(function (s) { return seen[s.id]; }).length;
      if (progT) progT.textContent = nSeen + " of " + steps.length + " sections opened";
      if (meter) meter.style.transform = "scaleX(" + (nSeen / steps.length) + ")";
      prev.hidden = i === 0;
      next.hidden = i === steps.length - 1;
      if (i > 0) prev.textContent = "Previous: " + steps[i - 1].getAttribute("data-title");
      if (i < steps.length - 1) next.textContent = "Next: " + steps[i + 1].getAttribute("data-title");
      pager.classList.toggle("is-first", i === 0);
      if (changed && opts.animate) enter(steps[i], dir);
      if (opts.push) {
        try { history.pushState({ rd: steps[i].id }, "", "#" + steps[i].id); } catch (e) { /* file:// */ }
      }
      if (opts.focus) {
        var top = root.getBoundingClientRect().top;
        if (top < 0) root.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
        steps[i].focus({ preventScroll: true });
      }
      toggle.setAttribute("aria-expanded", "false");
      rail.classList.remove("is-open");
      document.dispatchEvent(new CustomEvent("rd:step", { detail: { guide: name, step: steps[i] } }));
    }
    function go(i, user) { show(i, { animate: true, push: user, focus: user }); }

    links.forEach(function (a, j) {
      a.addEventListener("click", function (e) { e.preventDefault(); go(j, true); });
    });

    function fromHash(initial) {
      var id = decodeURIComponent((location.hash || "").slice(1));
      var i = indexOfId(id);
      if (i >= 0) {
        show(i, { animate: !initial });
        if (id !== steps[i].id) {
          var el = document.getElementById(id);
          var p = el.parentElement;
          while (p) { if (p.tagName === "DETAILS") p.open = true; p = p.parentElement; }
          requestAnimationFrame(function () { el.scrollIntoView({ block: "start" }); });
        }
        return true;
      }
      return false;
    }
    window.addEventListener("hashchange", function () { fromHash(false); });
    window.addEventListener("popstate", function () { fromHash(false) || show(0, {}); });
    if (!fromHash(true)) show(Math.max(0, indexOfId(get(name + ":step", ""))), {});
    root.classList.add("is-ready");

    // Links inside the page that point at another step, e.g. #blocker
    root.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || a.hasAttribute("data-step-link") || a.hasAttribute("data-tab-link") || a.hasAttribute("data-week-stop")) return;
      var i = indexOfId(a.getAttribute("href").slice(1));
      if (i >= 0 && i !== cur) { e.preventDefault(); go(i, true); }
    });

    document.addEventListener("keydown", function (e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || F.isTyping(e)) return;
      var t = e.target;
      if (t.closest && t.closest('[role="tablist"], [role="radiogroup"], .rd-eg-track, input, select, textarea, details > summary')) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(cur + 1, true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1, true); }
    });

    return { show: function (id) { var i = indexOfId(id); if (i >= 0) go(i, true); } };
  }

  /* ---------------------------------------------------------------- tabs */
  var tabApis = {};
  function initTabs(root) {
    var name = root.getAttribute("data-tabs");
    var ul = root.querySelector(".rd-tablist");
    var panels = $$(":scope > .rd-panel", root);
    var bar = document.createElement("div");
    bar.className = "rd-tablist";
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", ul.getAttribute("aria-label") || "");
    var btns = $$("[data-tab-link]", ul).map(function (a, j) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "tab");
      b.id = panels[j].id + "-tab";
      b.setAttribute("aria-controls", panels[j].id);
      b.innerHTML = '<span class="rd-tab-l">' + a.innerHTML + '</span><span class="rd-tab-ok" aria-hidden="true">' + CHECK + "</span>";
      panels[j].setAttribute("role", "tabpanel");
      panels[j].setAttribute("aria-labelledby", b.id);
      panels[j].setAttribute("tabindex", "0");
      bar.appendChild(b);
      return b;
    });
    ul.parentNode.replaceChild(bar, ul);
    var cur = -1;
    function select(i, opts) {
      opts = opts || {};
      i = (i + btns.length) % btns.length;
      var dir = i >= cur ? 1 : -1;
      cur = i;
      btns.forEach(function (b, j) {
        b.setAttribute("aria-selected", String(j === i));
        b.tabIndex = j === i ? 0 : -1;
        panels[j].hidden = j !== i;
      });
      if (opts.focus) btns[i].focus();
      if (opts.animate) enter(panels[i], dir);
      set("tab:" + page + ":" + name, panels[i].id);
      root.dispatchEvent(new CustomEvent("rd:tab", { bubbles: true, detail: { name: name, index: i, panel: panels[i] } }));
    }
    btns.forEach(function (b, j) { b.addEventListener("click", function () { select(j, { animate: true }); }); });
    bar.addEventListener("keydown", function (e) {
      var k = e.key, i = cur;
      if (k === "ArrowRight" || k === "ArrowDown") i = cur + 1;
      else if (k === "ArrowLeft" || k === "ArrowUp") i = cur - 1;
      else if (k === "Home") i = 0;
      else if (k === "End") i = btns.length - 1;
      else return;
      e.preventDefault();
      select(i, { focus: true, animate: true });
    });
    var saved = get("tab:" + page + ":" + name, "");
    var start = Math.max(0, panels.map(function (p) { return p.id; }).indexOf(saved));
    select(start, {});
    var api = {
      select: function (id) { var i = panels.map(function (p) { return p.id; }).indexOf(id); if (i >= 0) select(i, { animate: true }); },
      mark: function (id, ok) { var i = panels.map(function (p) { return p.id; }).indexOf(id); if (i >= 0) btns[i].classList.toggle("is-done", ok); },
      buttons: btns, panels: panels, current: function () { return cur; }, root: root
    };
    tabApis[name] = api;
    return api;
  }

  /* ---------------------------------------------------------------- example carousels */
  function initCarousel(det) {
    var track = det.querySelector(".rd-eg-track");
    var slides = $$(".rd-slide", track);
    if (slides.length < 2) return;
    var head = document.createElement("div");
    head.className = "rd-eg-head";
    head.innerHTML = '<span class="rd-eg-pos num" aria-live="polite"></span>' +
      '<button type="button" class="icon-btn" data-d="-1" aria-label="Previous example"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>' +
      '<button type="button" class="icon-btn" data-d="1" aria-label="Next example"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
    det.insertBefore(head, track);
    var pos = head.querySelector(".rd-eg-pos");
    var idx = 0;
    function paint() {
      pos.textContent = (idx + 1) + " of " + slides.length;
      head.querySelector('[data-d="-1"]').disabled = idx === 0;
      head.querySelector('[data-d="1"]').disabled = idx === slides.length - 1;
    }
    function goTo(i) {
      idx = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: slides[idx].offsetLeft - slides[0].offsetLeft, behavior: reduced() ? "auto" : "smooth" });
      paint();
    }
    head.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-d]");
      if (b) goTo(idx + Number(b.getAttribute("data-d")));
    });
    track.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); goTo(idx + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); goTo(idx - 1); }
    });
    var raf = 0;
    track.addEventListener("scroll", function () {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        var w = track.clientWidth || 1;
        var i = Math.round(track.scrollLeft / w);
        if (i !== idx) { idx = Math.max(0, Math.min(slides.length - 1, i)); paint(); }
      });
    }, { passive: true });
    paint();
  }

  /* ---------------------------------------------------------------- local forms (pre-mortem, blocker card) */
  var FORM_WEEKS = [7, 8, 9, 10];
  function initForm(sec) {
    var grp = sec.getAttribute("data-form");
    var bar = sec.querySelector("[data-formbar]");
    var fields = $$("[data-f]", sec).filter(function (f) { return !f.closest(".rd-slide"); });
    if (!bar || !fields.length) return;
    var week = get("dt:week", 7);
    var title = (sec.querySelector("h2") || {}).textContent || "Form";
    bar.innerHTML =
      '<label class="rd-fb-week"><span>Week</span><select>' + FORM_WEEKS.map(function (w) { return '<option value="' + w + '">Week ' + w + "</option>"; }).join("") + "</select></label>" +
      '<span class="rd-fb-count num"><span class="rd-meter" aria-hidden="true"><i></i></span><span class="rd-fb-n" aria-live="polite"></span></span>' +
      '<span class="rd-fb-acts"><button type="button" class="btn btn-outline" data-act="copy">Copy as Markdown</button>' +
      '<button type="button" class="btn btn-quiet" data-act="clear">Clear this week</button></span>' +
      '<span class="rd-fb-note">Saved on this device only. Nothing is sent.</span>';
    var sel = bar.querySelector("select");
    var count = bar.querySelector(".rd-fb-n");
    var meterI = bar.querySelector(".rd-meter i");
    sel.value = String(week);
    function key() { return "dt:" + grp + ":" + week; }
    function labelFor(f) {
      if (f.id) { var l = sec.querySelector('label[for="' + f.id + '"]'); if (l) return l.textContent.trim(); }
      return f.getAttribute("aria-label") || f.getAttribute("placeholder") || f.getAttribute("data-f");
    }
    function val(f) { return f.type === "checkbox" ? f.checked : f.value; }
    function load() {
      var d = get(key(), {});
      fields.forEach(function (f) {
        var v = d[f.getAttribute("data-f")];
        if (f.type === "checkbox") f.checked = !!v; else f.value = v || "";
      });
      paint();
    }
    function paint() {
      var text = fields.filter(function (f) { return f.type !== "checkbox"; });
      var filled = text.filter(function (f) { return String(f.value).trim(); }).length;
      count.textContent = filled + " of " + text.length + " filled";
      meterI.style.transform = "scaleX(" + (filled / Math.max(1, text.length)) + ")";
    }
    var t = 0;
    sec.addEventListener("input", function (e) {
      if (!e.target.hasAttribute || !e.target.hasAttribute("data-f")) return;
      paint();
      clearTimeout(t);
      t = setTimeout(function () {
        var d = {};
        fields.forEach(function (f) { var v = val(f); if (v) d[f.getAttribute("data-f")] = v; });
        set(key(), d);
      }, 250);
    });
    sec.addEventListener("change", function (e) { if (e.target.hasAttribute && e.target.hasAttribute("data-f")) sec.dispatchEvent(new Event("input", { bubbles: true })); });
    sel.addEventListener("change", function () { week = Number(sel.value); set("dt:week", week); load(); say("Showing your Week " + week + " " + title.toLowerCase()); });
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-act]");
      if (!b) return;
      if (b.getAttribute("data-act") === "clear") {
        if (!window.confirm("Clear your Week " + week + " " + title.toLowerCase() + "? This cannot be undone.")) return;
        set(key(), {});
        load();
        say("Cleared");
        return;
      }
      var md = "# " + title + ", Week " + week + "\n\n" + fields.map(function (f) {
        var v = val(f);
        if (f.type === "checkbox") v = v ? "yes" : "no";
        return "- **" + labelFor(f) + ":** " + (String(v).trim() || "(empty)");
      }).join("\n") + "\n";
      copyText(md, function (ok) { say(ok ? "Copied as Markdown" : "Copy failed. Select the fields and copy by hand."); });
    });
    load();
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      done(ok);
    }
  }

  function initPrompts() {
    $$(".rx-prompt").forEach(function (box) {
      var pre = box.querySelector("pre");
      var head = box.querySelector(".rx-ph");
      if (!pre || !head) return;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-outline rd-copy";
      b.textContent = "Copy prompt";
      b.addEventListener("click", function () { copyText(pre.textContent, function (ok) { say(ok ? "Prompt copied" : "Copy failed"); }); });
      head.appendChild(b);
    });
  }

  /* ---------------------------------------------------------------- checklists */
  function initChecks() {
    var store = get("dig:" + page, {});
    $$("[data-checks]").forEach(function (ul) {
      var name = ul.getAttribute("data-checks");
      var boxes = $$("input[data-dig]", ul);
      var out = document.querySelector('[data-count="' + name + '"]');
      function paint() {
        var n = boxes.filter(function (b) { return b.checked; }).length;
        if (out) out.textContent = n + " of " + boxes.length + " done";
      }
      boxes.forEach(function (b) {
        b.checked = !!store[b.getAttribute("data-dig")];
        b.addEventListener("change", function () {
          store[b.getAttribute("data-dig")] = b.checked ? 1 : 0;
          set("dig:" + page, store);
          paint();
        });
      });
      paint();
    });
  }

  /* ---------------------------------------------------------------- "this one is mine" (research) */
  function initMine() {
    var mine = get("mine", {});
    function paint() {
      $$("[data-mine]").forEach(function (b) {
        var parts = b.getAttribute("data-mine").split(":");
        var on = String(mine[parts[0]]) === parts[1];
        b.setAttribute("aria-pressed", String(on));
        b.textContent = on ? "Mine" : "This one is mine";
        var api = tabApis["alts" + parts[0]];
        var panel = b.closest(".rd-panel");
        if (api && panel) api.mark(panel.id, on);
      });
    }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-mine]");
      if (!b) return;
      var parts = b.getAttribute("data-mine").split(":");
      if (String(mine[parts[0]]) === parts[1]) delete mine[parts[0]]; else mine[parts[0]] = parts[1];
      set("mine", mine);
      paint();
      say(mine[parts[0]] != null ? "Marked as your Week " + parts[0] + " alternative" : "Unmarked");
    });
    paint();
  }

  /* ---------------------------------------------------------------- drills (blueprint) */
  function initDrills() {
    var solved = get("drills", {});
    function score() {
      ["drills", "calls"].forEach(function (name) {
        var api = tabApis[name];
        var out = document.querySelector('[data-score="' + name + '"]');
        if (!api || !out) return;
        var n = 0;
        api.panels.forEach(function (p) { var ok = !!solved[p.id]; api.mark(p.id, ok); if (ok) n++; });
        out.textContent = n + " of " + api.panels.length + " worked through";
      });
    }
    $$("fieldset[data-drill]").forEach(function (fs) {
      var panel = fs.closest(".rd-panel");
      var status = fs.querySelector(".rd-status");
      var btn = fs.querySelector("[data-check]");
      if (panel && solved[panel.id]) { status.textContent = "Worked through earlier."; status.className = "rd-status is-correct"; }
      btn.addEventListener("click", function () {
        var picked = fs.querySelector("input[type=radio]:checked");
        if (!picked) { status.textContent = "Pick an option first."; status.className = "rd-status"; return; }
        if (picked.getAttribute("data-correct") === "1") {
          status.textContent = "Correct: " + (fs.getAttribute("data-feedback") || "");
          status.className = "rd-status is-correct";
          fs.querySelector("details").open = true;
          if (panel) { solved[panel.id] = 1; set("drills", solved); }
          score();
        } else {
          status.textContent = "Not the first look: " + (picked.getAttribute("data-why") || "that is not where the evidence points first.");
          status.className = "rd-status is-wrong";
        }
      });
    });
    score();
  }

  /* ---------------------------------------------------------------- blueprint week strip */
  function initWeekStops(guides) {
    $$("[data-week-stop]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var id = a.getAttribute("data-week-stop");
        if (tabApis.bpweek) tabApis.bpweek.select(id);
        if (guides.blueprint) guides.blueprint.show("step-weeks");
      });
    });
  }

  /* ---------------------------------------------------------------- cloud path switch */
  // The learner's cloud pick is shared with the lessons' switch (viz/cloudpath.js) and the "Your cloud" choice:
  // localStorage "fde_cloud_path". It decides which certification shows; ?cloud= picks for one visit.
  var CLOUD_KEY = "fde_cloud_path", CLOUDS = ["aws", "gcp", "both"];
  function cloudPick() {
    try { var v = localStorage.getItem(CLOUD_KEY); if (CLOUDS.indexOf(v) >= 0) return v; } catch (e) { /* storage off */ }
    var old = get("cloud", "");
    return CLOUDS.indexOf(old) >= 0 ? old : "aws";
  }
  function initCloud() {
    var sw = document.querySelector("[data-cloud-switch]");
    if (!sw) return;
    var q = (new URLSearchParams(location.search).get("cloud") || "").toLowerCase();
    var path = CLOUDS.indexOf(q) >= 0 ? q : cloudPick();
    function apply(p, announce) {
      document.documentElement.setAttribute("data-cloud", p);
      $$("input[name=cloud]", sw).forEach(function (r) { r.checked = r.value === p; });
      if (announce) say(p === "both" ? "Showing both clouds" : "Showing the " + (p === "gcp" ? "Google Cloud" : "AWS") + " path");
    }
    sw.addEventListener("change", function (e) {
      if (e.target.name !== "cloud") return;
      if (!q) {
        set("cloud", e.target.value);
        try { localStorage.setItem(CLOUD_KEY, e.target.value); } catch (er) { /* storage off */ }
        document.dispatchEvent(new CustomEvent("fde-cloud-path-change", { detail: { path: e.target.value, from: "reading" } }));
      }
      apply(e.target.value, true);
    });
    // A pick made elsewhere on the page (the avatar menu's "Your cloud") follows here too.
    function follow(e) {
      var d = (e && e.detail) || {};
      var p = d.path || d.cloud;
      if (q || d.from === "reading" || CLOUDS.indexOf(p) < 0) return;
      apply(p, false);
    }
    document.addEventListener("fde-cloud-path-change", follow);
    window.addEventListener("fde-cloud-path-change", follow);
    apply(path, false);
  }

  /* ---------------------------------------------------------------- atlas map */
  function initAtlas() {
    var root = document.querySelector("[data-atlas]");
    var api = tabApis.atlas;
    if (!root || !api) return;
    var svg = root.querySelector(".rd-map-svg");
    var NS = "http://www.w3.org/2000/svg";
    var W = 800, H = 560, cx = W / 2, cy = H / 2, R = 190;
    var mk = function (tag, attrs, parent) {
      var el = document.createElementNS(NS, tag);
      for (var k in attrs) el.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(el);
      return el;
    };
    function words(t, max) {
      var out = [], line = "";
      t.split(/\s+/).forEach(function (w) {
        if ((line + " " + w).trim().length > max && line) { out.push(line); line = w; } else line = (line + " " + w).trim();
      });
      if (line) out.push(line);
      return out.slice(0, 3);
    }
    var gLinks = mk("g", { "class": "rd-map-links" });
    var gKids = mk("g", { "class": "rd-map-kids" });
    var gNodes = mk("g", { "class": "rd-map-nodes" });
    var center = mk("g", { "class": "rd-map-c" }, gNodes);
    mk("circle", { cx: cx, cy: cy, r: 54 }, center);
    words("The FDE mindset", 9).forEach(function (l, i, a) {
      var t = mk("text", { x: cx, y: cy + (i - (a.length - 1) / 2) * 18 + 5, "text-anchor": "middle" }, center);
      t.textContent = l;
    });
    var n = api.panels.length;
    var pos = api.panels.map(function (p, i) {
      var a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      return { x: cx + Math.cos(a) * R * 1.25, y: cy + Math.sin(a) * R, a: a };
    });
    var groups = api.panels.map(function (p, i) {
      var color = (p.querySelector("h2") || p).style.getPropertyValue("--pc") || "var(--accent)";
      mk("line", { x1: cx, y1: cy, x2: pos[i].x, y2: pos[i].y, "class": "rd-map-spoke", style: "--pc:" + color }, gLinks);
      var g = mk("g", { "class": "rd-map-b", style: "--pc:" + color, transform: "translate(" + pos[i].x + " " + pos[i].y + ")" }, gNodes);
      mk("circle", { r: 30 }, g);
      var label = (p.querySelector("h2") || {}).textContent || "";
      words(label, 13).forEach(function (l, k, arr) {
        var t = mk("text", { x: 0, y: 46 + k * 17, "text-anchor": "middle" }, g);
        t.textContent = l;
      });
      var cnt = mk("text", { x: 0, y: 6, "text-anchor": "middle", "class": "rd-map-n" }, g);
      cnt.textContent = p.querySelectorAll("[data-node]").length;
      g.addEventListener("click", function () { api.select(p.id); });
      return g;
    });
    function drawKids(i) {
      while (gKids.firstChild) gKids.removeChild(gKids.firstChild);
      var p = api.panels[i];
      var nodes = $$("[data-node]", p);
      var base = pos[i];
      var spread = Math.min(Math.PI * 0.9, nodes.length * 0.32);
      nodes.forEach(function (li, k) {
        var a = base.a + (nodes.length > 1 ? (k / (nodes.length - 1) - 0.5) * spread : 0);
        var x = base.x + Math.cos(a) * 92, y = base.y + Math.sin(a) * 74;
        x = Math.max(14, Math.min(W - 14, x)); y = Math.max(14, Math.min(H - 14, y));
        mk("line", { x1: base.x, y1: base.y, x2: x, y2: y, "class": "rd-map-twig" }, gKids);
        var c = mk("circle", { cx: x, cy: y, r: 9, "class": "rd-map-k" }, gKids);
        var title = mk("title", {}, c);
        title.textContent = li.querySelector(".rd-node").textContent;
        c.addEventListener("click", function () { openNode(li, true); });
        if (!reduced() && c.animate) c.animate([{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: k * 25, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" });
      });
      groups.forEach(function (g, j) { g.classList.toggle("is-on", j === i); });
    }
    function openNode(li, scroll) {
      var b = li.querySelector(".rd-node");
      var body = li.querySelector(".rd-node-b");
      b.setAttribute("aria-expanded", "true");
      body.hidden = false;
      if (scroll) { li.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" }); b.focus({ preventScroll: true }); }
    }
    $$("[data-node]", root).forEach(function (li, k) {
      var b = li.querySelector(".rd-node");
      var body = li.querySelector(".rd-node-b");
      body.id = body.id || "rd-node-" + k;
      b.setAttribute("aria-controls", body.id);
      body.hidden = true;
      b.addEventListener("click", function () {
        var open = b.getAttribute("aria-expanded") !== "true";
        b.setAttribute("aria-expanded", String(open));
        body.hidden = !open;
      });
    });
    root.addEventListener("rd:tab", function (e) { if (e.detail.name === "atlas") drawKids(e.detail.index); });
    drawKids(api.current());
  }

  /* ---------------------------------------------------------------- boot */
  function boot() {
    $$("[data-tabs]").forEach(initTabs);
    var guides = {};
    $$("[data-guide]").forEach(function (g) { guides[g.getAttribute("data-guide")] = initGuide(g); });
    $$("details[data-eg]").forEach(initCarousel);
    $$("[data-form]").forEach(initForm);
    initPrompts();
    initChecks();
    initMine();
    initDrills();
    initWeekStops(guides);
    initCloud();
    initAtlas();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
