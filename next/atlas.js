/* The Mindset atlas page. The words are all in atlas.html: this file shows one part or note at a time at its own address,
   and hands the outline and the "Joined to" links to the 3D map. No map (no WebGL, less motion, large text, an error) means the list.
   It stores and sends nothing. */
(function () {
  "use strict";
  var D = document, H = window.history, L = window.location;
  var all = function (sel, root) { return Array.prototype.slice.call((root || D).querySelectorAll(sel)); };
  var root = D.querySelector("[data-atlas]");
  if (!root) return;
  var stage = root.querySelector(".at-stage"), flat = D.getElementById("at-flat"), toggle = D.getElementById("at-switch");
  var secs = all(".at-sec"), start = D.getElementById("at-start"), title = D.title;
  var SAME = ", so here is the same atlas as a list.", AGAIN = " “Show the map” tries again.";
  var NO_3D = "The 3D map can’t load on this device" + SAME, FAILED = "The 3D map didn’t load" + SAME + AGAIN, TOO_SLOW = "The 3D map is taking too long" + SAME + AGAIN, STOPPED = "The 3D map stopped" + SAME + AGAIN;
  var MAP_WAIT_MS = 10000, LARGE_TEXT_PX = 20;   // the names don't fit on the map from 125% text
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var large = parseFloat(getComputedStyle(D.documentElement).fontSize) >= LARGE_TEXT_PX;
  var at = "", view = "", space = null, waiting = 0, attempt = 0, pageIsQuiet;
  var quiet = new Promise(function (ok) { pageIsQuiet = ok; });

  var slug = function (a) { return a.getAttribute("href").replace("#at-", ""); };
  var section = function (id) { return D.getElementById("at-" + (id || "start")); };
  var name = function (id) { return section(id).querySelector("h2").textContent; };
  var inList = function (id) { return all(".at-outline a").filter(function (a) { return slug(a) === id; })[0]; };
  // An address is a part, a note, or a source inside a note.
  function find(hash) {
    var el = /^#at-[\w-]+$/.test(hash || "") && D.getElementById(hash.slice(1)), sec = el && el.closest(".at-sec");
    return sec && sec !== start ? { id: sec.id.replace("at-", ""), el: el === sec ? null : el } : null;
  }

  /* the outline and the joins are the map */
  var world = { parts: [], notes: {}, lines: [] }, order = [];
  function read(li, part, up) {
    var a = li.children[0], id = slug(a), kids = li.children[1] ? li.children[1].children : [];
    order.push(id);
    var note = world.notes[id] = { t: a.textContent, b: part, up: up, deep: [], far: [] };
    note.deep = all("a", li).slice(1).map(slug);
    Array.prototype.forEach.call(kids, function (k) { read(k, part, id); });
    note.far = joined(id).filter(function (x) { return x !== up && note.deep.indexOf(x) < 0; });
    return id;
  }
  function joined(id) { return all(".at-joined a", section(id)).map(slug); }
  all(".at-part").forEach(function (box) {
    var a = box.querySelector("h2 a"), id = slug(a);
    order.push(id);
    world.parts.push({ id: id, t: a.textContent, notes: Array.prototype.map.call(box.children[1].children, function (li) { return read(li, id, ""); }) });
    joined(id).forEach(function (to) {
      if (!world.lines.some(function (l) { return l[0] === to && l[1] === id; })) world.lines.push([id, to]);
    });
  });
  var parent = function (id) { var n = world.notes[id]; return n ? n.up || n.b : ""; };

  /* what a page that shows one note at a time needs, made from the same outline */
  function link(id) { var a = D.createElement("a"); a.setAttribute("href", "#at-" + id); a.textContent = name(id); return a; }
  function list(ids, heading, sec, before) {
    var box = D.createElement("div"), ul = D.createElement("ul"), h = D.createElement("h3");
    box.className = "at-extra"; ul.className = "at-list"; h.textContent = heading;
    ids.forEach(function (id) { var li = D.createElement("li"); li.appendChild(link(id)); ul.appendChild(li); });
    if (heading) box.appendChild(h);
    box.appendChild(ul);
    sec.insertBefore(box, before || null);
  }
  list(world.parts.map(function (p) { return p.id; }), "", start);
  world.parts.forEach(function (p) {
    var sec = section(p.id);
    list(p.notes, "Notes in this part", sec, all("h3", sec)[0]);
  });
  order.forEach(function (id, i) {
    if (!order[i + 1]) return;
    var p = D.createElement("p"), a = link(order[i + 1]);
    p.className = "at-extra at-next"; a.className = "btn btn-quiet"; a.textContent = "Next, " + a.textContent;
    p.appendChild(a); section(id).appendChild(p);
  });
  // a wide table scrolls sideways on a phone, so the keyboard has to reach it
  all(".rd-table-wrap", root).forEach(function (box) {
    box.setAttribute("tabindex", "0");
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Table, " + box.closest(".at-sec").querySelector("h2").textContent);
  });
  var up = root.querySelector(".at-back"), upList = D.createElement("button");
  upList.type = "button";
  upList.className = "btn btn-quiet at-up";
  root.querySelector(".at-panel").insertBefore(upList, start);

  /* one open part or note, or none */
  function show(to, how) {
    var id = to ? to.id : "", was = at, moved = id !== at, sec = section(id);
    at = id;
    secs.forEach(function (s) { s.hidden = s !== sec; });
    all(".at-outline a").forEach(function (a) { if (slug(a) === id) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
    up.hidden = upList.hidden = !id;
    up.textContent = parent(id) ? "Back to " + name(parent(id)) : "Whole map";
    upList.textContent = parent(id) ? up.textContent : "Whole list";
    root.setAttribute("data-open", id ? "yes" : "no");
    D.title = id ? name(id) + " | " + title : title;
    if (space && moved) space.show(id, { animate: !!how.animate });
    if (how.focus) land(to, was);
  }
  var target = function (to) { return (to && to.el) || section(at).querySelector("h2"); };
  function bringIntoView(to) { target(to).scrollIntoView({ block: to && to.el ? "center" : "nearest" }); }
  // Focus goes to what opened, so the next Tab is inside it.
  function land(to, was) {
    var el = target(to);
    el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
    bringIntoView(to);
    if (D.activeElement !== el && was) inList(was).focus();   // on a phone the whole list has no heading of its own
  }
  function open(id, animate) {
    var to = id ? { id: id } : null;
    if (id !== at) H.pushState(null, "", id ? "#at-" + id : L.pathname + (L.search || ""));
    show(to, { focus: true, animate: animate });   // no animation for the keyboard or for Back
  }
  root.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#at-"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    open(slug(a), e.detail > 0);
  });
  [up, upList].forEach(function (b) { b.addEventListener("click", function (e) { open(parent(at), e.detail > 0); }); });
  root.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !at || view !== "map" || e.defaultPrevented) return;
    e.preventDefault();
    open(parent(at), false);
  });
  function follow() {
    var to = find(L.hash);
    if (to || !L.hash) show(to, { focus: (to ? to.id : "") !== at || !!(to && to.el) });
  }
  H.scrollRestoration = "manual";   // on Back the browser would scroll away from the heading after land()
  window.addEventListener("popstate", follow);
  window.addEventListener("hashchange", follow);

  /* the map or the list */
  function setView(v) {
    var held = stage.contains(D.activeElement) ? D.activeElement : null;
    view = v;
    root.setAttribute("data-view", v);
    stage.hidden = v !== "map";
    toggle.textContent = v === "map" ? "Show as a list" : "Show the map";
    if (v === "map") {
      flat.textContent = "";
      if (!space && !waiting) load();
    } else if (held) (held.matches("a") ? inList(slug(held)) : toggle).focus();
  }
  // The map didn't come, or it stopped. The next press of "Show the map" is a fresh attempt.
  function giveUp(why) {
    attempt++;
    clearTimeout(waiting);
    waiting = 0;
    if (view === "map") { setView("list"); flat.textContent = why; }
    if (space) space.stop();
    space = null;
    stage.classList.remove("is-drawn");
  }
  function canDraw() {
    try {
      var gl = D.createElement("canvas").getContext("webgl2"), end = gl && gl.getExtension("WEBGL_lose_context");
      if (end) end.loseContext();
      return !!gl;
    } catch (e) { return false; }
  }
  function load() {
    var mine = ++attempt, current = function () { return mine === attempt; };
    waiting = setTimeout(function () { giveUp(TOO_SLOW); }, MAP_WAIT_MS);
    quiet.then(function () {
      // A browser may keep a failed or stuck module under its address, so a later attempt asks under a new one.
      return current() ? import("./board/atlas-map.js" + (mine > 1 ? "?try=" + mine : "")) : null;
    }).then(function (m) {
      if (!current()) return;
      space = m.createAtlasMap(stage, world, { open: function (id) { open(id, true); }, lost: function () { giveUp(STOPPED); } });
      clearTimeout(waiting);
      waiting = 0;
      stage.classList.add("is-drawn");
      space.show(at, { animate: false });
    }).catch(function () { if (current()) giveUp(FAILED); });
  }
  toggle.addEventListener("click", function () { pageIsQuiet(); setView(view === "map" ? "list" : "map"); });
  calm.addEventListener("change", function (e) { if (e.matches && view === "map") setView("list"); });

  // The place for the map is kept from the start; the 3D itself waits until the page has loaded and can be read.
  if (canDraw()) {
    toggle.hidden = false;
    setView(calm.matches || large ? "list" : "map");
    var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 50); };
    var begin = function () { idle(pageIsQuiet); };
    if (D.readyState === "complete") begin(); else window.addEventListener("load", begin);
  } else { setView("list"); flat.textContent = NO_3D; }
  var first = find(L.hash);
  show(first, { focus: !!(first && first.el) });
  // The browser scrolls to the address by itself, but it can do so before the header has its full height.
  window.addEventListener("load", function () { if (first && first.id === at) bringIntoView(first); });
})();
