/* alternatives.js: next/alternatives.html. Pick what the client needs and the tools re-order beside it. Plain sums, no AI.
   The page holds every score (data-fit, one character per need) and every reason. The picks live in the address only,
   as ?tech=vector-store&needs=own_account.offline. delivery.js runs the panels, the weekly tasks included. */
(function () {
  "use strict";
  var D = document, L = location, H = history;
  function all(css, root) { return Array.prototype.slice.call((root || D).querySelectorAll(css)); }
  var boxes = all(".al-need input"), tabs = all(".al-tabs a"), slots = all(".al-slot"), sections = all("#weeks section");
  var NAME = boxes.map(function (box) { return box.closest(".al-need").querySelector("b").textContent; });
  var KIND = { 2: "ok", 1: "part", 0: "no", "-": "un" };
  var GAPS = [["0", "Misses: "], ["1", "Partly meets: "], ["-", "Not checked yet: "]];   // the worst first
  var moving = false;   // only a press moves the rows; the keyboard, Back and a reload place them at once
  var was = {};         // where each row stood on screen before the last change

  function lower(i) { return /^(AWS|Google)/.test(NAME[i]) ? NAME[i] : NAME[i].charAt(0).toLowerCase() + NAME[i].slice(1); }
  function weekSection(w) { return sections.filter(function (s) { return s.getAttribute("data-week") === String(w); })[0]; }
  function myWeek() { return weekSection(window.FDE_WORK && window.FDE_WORK.week); }
  function picksIn(address) {
    var ids = (new URLSearchParams(address).get("needs") || "").split(".");
    return boxes.map(function (box, i) { return i; }).filter(function (i) { return ids.indexOf(boxes[i].value) >= 0; });
  }
  function ticked() { return boxes.map(function (box, i) { return i; }).filter(function (i) { return boxes[i].checked; }); }

  // What the address names comes first: a tool or technology in the hash, then ?tech, then the technology of the week in
  // the hash. With none of those it is the learner's own week, then the first.
  function read() {
    var q = new URLSearchParams(L.search), id = L.hash.slice(1), at = D.getElementById(id.replace(/^step-/, ""));
    var named = function (name) { return slots.filter(function (s) { return s.id === name; })[0]; };
    var week = (at && at.closest("#weeks [data-for]")) || myWeek();
    var row = at && at.closest("li[data-fit]");
    return {
      row: row,
      slot: (row && row.closest(".al-slot")) || named(id) || named(q.get("tech")) || (week && named(week.getAttribute("data-for"))) || slots[0]
    };
  }
  function withPicks(q, picks) {
    if (picks.length) q.set("needs", picks.map(function (i) { return boxes[i].value; }).join("."));
    else q.delete("needs");
    return L.pathname + (q.toString() ? "?" + q.toString() : "");
  }
  function write(slot, picks) {
    var q = new URLSearchParams(L.search);
    q.set("tech", slot.id);
    H.replaceState(null, "", withPicks(q, picks));
  }

  function fewerMisses(a, b) { return a.misses - b.misses; }
  function higherScore(a, b) { return b.sum - a.sum; }
  function fewerUnchecked(a, b) { return a.unchecked - b.unchecked; }
  function compare(a, b) { return fewerMisses(a, b) || higherScore(a, b) || fewerUnchecked(a, b); }
  function pageOrder(a, b) { return a.at - b.at; }
  function rank(slot, picks) {
    return all("li[data-fit]", slot).map(function (li) {
      var fit = li.getAttribute("data-fit"), t = { li: li, fit: fit, at: Number(li.getAttribute("data-at")), sum: 0, misses: 0, unchecked: 0 };
      picks.forEach(function (i) {
        if (fit[i] === "-") t.unchecked += 1;
        else { t.sum += Number(fit[i]); if (fit[i] === "0") t.misses += 1; }
      });
      return t;
    }).sort(function (a, b) { return compare(a, b) || pageOrder(a, b); });
  }

  function having(t, picks, score) { return picks.filter(function (i) { return t.fit[i] === score; }); }
  function fits(t, picks) { return having(t, picks, "2").length === picks.length; }
  function listed(words) { return words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words[words.length - 1]; }
  function nameOf(t) { return t.li.querySelector(".al-name").textContent; }
  // Tools that tie for closest can fall short on different needs, so the counts they share are what is true of each.
  function shared(t, picks) {
    var counts = [["2", "meets "], ["1", "partly meets "], ["0", "misses "], ["-", "has not been checked for "]].map(function (kind) {
      var n = having(t, picks, kind[0]).length;
      return n ? kind[1] + (picks.length > 1 ? n : "it") : "";
    }).filter(Boolean);
    return picks.length > 1 ? " Of the " + picks.length + " needs you picked, each " + listed(counts) + "." : " Each " + counts[0] + ".";
  }
  function verdict(order, picks) {
    if (!picks.length) return "Pick what they need and the order changes.";
    var best = order[0], top = order.filter(function (t) { return !compare(t, best); }), full = fits(best, picks), names = listed(top.map(nameOf));
    var unmet = picks.filter(function (i) { return order.every(function (t) { return t.fit[i] !== "2"; }); }).map(lower);
    var next = NAME.map(function (n, i) { return i; }).filter(function (i) {
      var seen = top.map(function (t) { return t.fit[i]; }).filter(function (c) { return c !== "-"; });
      return picks.indexOf(i) < 0 && seen.some(function (c) { return c !== seen[0]; });
    })[0];
    return names + (top.length === 1 ? (full ? " fits best." : " comes closest.")
      : (full ? " tie for the best fit." : " tie for closest." + shared(best, picks)) +
        (next == null ? " Nothing else here splits them." : " Ask about this one next: " + lower(next) + ".")) +
      (unmet.length ? " We found nothing here that fully meets: " + listed(unmet) + "." : "") +
      (best.misses && picks.length > 1 ? " Ask which need matters most." : "");
  }
  // Each need is scored alone, so a tool can meet two of them in two set-ups that can't both be true.
  function setupNote(picks) {
    var has = function (ids) { return picks.some(function (i) { return ids.indexOf(boxes[i].value) >= 0; }); };
    return has(["offline", "own_account"]) && has(["aws_run", "gcp_run", "no_servers"])
      ? "A tool can meet these needs in different set-ups. Check that one set-up does them all." : "";
  }
  function summary(t, picks) {
    if (!picks.length) return "";
    if (fits(t, picks)) return picks.length > 1 ? "Meets each need, taken one at a time" : "Meets the need you picked";
    var worst = GAPS.filter(function (gap) { return having(t, picks, gap[0]).length; })[0];
    var found = having(t, picks, worst[0]);
    return worst[1] + lower(found[0]) + (found.length > 1 ? " and " + (found.length - 1) + " more" : "");
  }
  function put(node, text) { if (node.textContent !== text) node.textContent = text; }

  function paintRow(t, place, up, picks) {
    var li = t.li, moved = li.querySelector(".al-moved"), marks = li.querySelector(".al-marks"), why = all(".al-why > li", li);
    put(li.querySelector(".al-n"), String(place));
    put(li.querySelector(".al-line"), summary(t, picks));
    if (picks.length && place === 1) li.setAttribute("data-top", fits(t, picks) ? "fits" : "near"); else li.removeAttribute("data-top");
    moved.setAttribute("data-way", up > 0 ? "up" : up < 0 ? "down" : "");
    moved.innerHTML = up ? '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="' + (up > 0 ? "M6 2l4.5 7h-9z" : "M6 10L1.5 3h9z") + '"/></svg><span>' +
      (up > 0 ? "Up " : "Down ") + Math.abs(up) + '<span class="vh">' + (Math.abs(up) > 1 ? " places" : " place") + "</span></span>" : "";
    // The mark is the one in the row's own list of reasons, so the two can't disagree.
    marks.innerHTML = picks.map(function (i) {
      var reason = why.filter(function (one) { return one.getAttribute("data-need") === String(i); })[0], word = reason.querySelector("p span").textContent;
      return '<span class="al-mark" data-k="' + KIND[t.fit[i]] + '" title="' + NAME[i] + ": " + word + '">' + reason.querySelector(".al-mark").innerHTML + '<span class="vh">' + NAME[i] + ": " + word + " </span></span>";
    }).join("");
    var list = li.querySelector(".al-why");
    why.sort(function (a, b) {
      var x = Number(a.getAttribute("data-need")), y = Number(b.getAttribute("data-need"));
      return (picks.indexOf(y) >= 0) - (picks.indexOf(x) >= 0) || x - y;
    }).forEach(function (one) {
      one.toggleAttribute("data-picked", picks.indexOf(Number(one.getAttribute("data-need"))) >= 0);
      list.appendChild(one);
    });
  }

  var shown = null;
  function draw(slot, picks) {
    var order = rank(slot, picks), list = slot.querySelector("ol"), held = D.activeElement;
    if (slot !== shown) was = {};
    shown = slot;
    slots.forEach(function (s) { s.hidden = s !== slot; });
    tabs.forEach(function (a) {
      if (a.getAttribute("data-tech") !== slot.id) { a.removeAttribute("aria-current"); return; }
      a.setAttribute("aria-current", "true");
      a.parentNode.scrollLeft = a.offsetLeft - (a.parentNode.clientWidth - a.offsetWidth) / 2;
    });
    boxes.forEach(function (box, i) { box.checked = picks.indexOf(i) >= 0; });
    slot.querySelector(".al-clear").hidden = !picks.length;

    var from = order.map(function (t) { return t.li.getBoundingClientRect().top; }), now = {};
    order.forEach(function (t, i) {
      var place = picks.length ? order.map(function (o) { return compare(o, t); }).indexOf(0) + 1 : i + 1;
      now[t.li.id] = i;
      paintRow(t, place, t.li.id in was ? was[t.li.id] - i : 0, picks);
    });
    was = now;
    // Moving a row in the page takes the focus off it, so rows already in order stay put.
    if (order.some(function (t, i) { return list.children[i] !== t.li; })) {
      order.forEach(function (t) { list.appendChild(t.li); });
      if (held && list.contains(held)) held.focus({ preventScroll: true });
    }
    order.forEach(function (t, i) {
      var by = moving ? from[i] - t.li.getBoundingClientRect().top : 0;
      t.li.classList.remove("is-moving");
      if (!by) return;
      t.li.style.setProperty("--from", by + "px");
      void t.li.offsetWidth;   // starts the move again from here
      t.li.classList.add("is-moving");
    });
    put(slot.querySelector(".al-status p"), verdict(order, picks));
    put(slot.querySelector(".al-setup"), setupNote(picks));
  }

  function labelWeek() { put(D.getElementById("al-week"), myWeek() ? "This week’s task" : "Weekly tasks"); }
  function openRow(row) {
    row.querySelector("details").open = true;
    row.scrollIntoView({ block: "start" });
    row.querySelector("summary").focus({ preventScroll: true });
  }
  function show(picks) {
    var now = read();
    moving = false;
    draw(now.slot, picks);
    if (now.row) openRow(now.row);
  }
  // An entry further back can hold older picks. The ones on screen stay, and the entry takes them.
  function follow() {
    var picks = ticked();
    H.replaceState(H.state, "", withPicks(new URLSearchParams(L.search), picks) + L.hash);
    show(picks);
  }
  function act(slot, picks, pressed) {
    moving = pressed;
    write(slot, picks);
    draw(slot, picks);
    moving = false;
  }

  var old = new URLSearchParams(L.search).get("w");
  if (old !== null) {   // the page this one replaced opened a week with ?w=3
    var week = weekSection(old);
    H.replaceState(null, "", L.pathname + (week ? "?tech=" + week.getAttribute("data-for") : "") + (L.hash || (week ? "#" + week.id : "")));
    window.dispatchEvent(new Event("hashchange"));   // replaceState tells nobody, and delivery.js opens what the hash names
  }

  slots.forEach(function (s) {
    all("li[data-fit]", s).forEach(function (li, i) {
      li.setAttribute("data-at", String(i));
    });
    s.querySelector("ol").addEventListener("toggle", function (e) {
      if (!e.target.open) return;
      // Reading a tool settles the technology, so the learner's week can't change it when it arrives.
      if (!new URLSearchParams(L.search).get("tech") && !L.hash) write(s, ticked());
      all("details[open]", s).forEach(function (d) { if (d !== e.target) d.open = false; });
      // An open tool lets the ranking scroll with the page, which can leave the tool above the screen.
      e.target.querySelector("summary").scrollIntoView({ block: "nearest" });
    }, true);
    s.querySelector(".al-clear").addEventListener("click", function (e) {
      act(s, [], e.detail > 0);
      boxes[0].focus({ preventScroll: true });
    });
  });
  tabs.forEach(function (a, i) {
    a.addEventListener("click", function (e) {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      act(slots[i], ticked(), false);
    });
  });
  var pressed = false;
  boxes.forEach(function (box) {
    box.addEventListener("click", function (e) { pressed = e.detail > 0; });
    box.addEventListener("change", function () { act(shown, ticked(), pressed); });
  });
  window.addEventListener("popstate", follow);
  window.addEventListener("hashchange", follow);
  window.addEventListener("pageshow", function () {
    var now = read();
    draw(now.slot, picksIn(L.search));   // Firefox puts old ticks back on a reload
    // Going to the hash on load, Chrome drops the focus openRow gave.
    if (now.row && D.activeElement === D.body) now.row.querySelector("summary").focus({ preventScroll: true });
  });
  D.addEventListener("fde-work-known", function () { labelWeek(); draw(read().slot, ticked()); });
  labelWeek();
  show(picksIn(L.search));
  D.body.classList.add("is-ready");
})();
