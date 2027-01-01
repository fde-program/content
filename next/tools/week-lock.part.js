/* week-lock.part.js: what a page does when open-weeks.js failed to load twice. next/tools/week-lock.cjs puts it in the
   pages themselves, on one line, because a file could fail the same way.
   A login's open weeks are the ones this browser last saw (fde_batch, written by open-weeks.js). With none remembered (a
   first visit, signed out, a QC login) a lesson says it couldn't load, and keeps asking until the file arrives. */
(function (W, D) {
  if (W.FDE_softenLockedLinks) return;
  var me = {}, b = null, h = 5381, tries = 0, shut = false, lost = false;
  try {
    me = JSON.parse(localStorage.getItem("fde_identity") || "null") || {};
    var c = String(me.code || "");
    // the same hash as open-weeks.js loginHash
    for (var i = 0; i < c.length; i++) h = ((h * 33) ^ c.charCodeAt(i)) >>> 0;
    b = JSON.parse(localStorage.getItem("fde_batch") || "null");
    if (!c || !b || b.k !== h.toString(36) || !Array.isArray(b.o)) b = null;
  } catch (e) { b = null; }
  var day = D.querySelector('meta[name="fde-day"]'), w = day ? +day.getAttribute("content").slice(1, 3) : 0;
  if (b && me.role !== "trainer") {
    W.FDE_OPEN_WEEKS = b.o;
    W.FDE_weekOpen = function (n) { return b.o.indexOf(n) !== -1; };
    W.FDE_versionOf = function (n) { return (b.v && b.v[n]) || ""; };
    W.FDE_LEAD_PAGE = true;
    shut = !!w && !W.FDE_weekOpen(w);
  }
  lost = !!w && !b && me.role !== "trainer";
  if (shut || lost) {
    var main = D.getElementById("lesson") || D.querySelector("main"), box = D.createElement("section");
    ["dv", "dv-fab"].forEach(function (id) { var n = D.getElementById(id); if (n) n.parentNode.removeChild(n); });
    D.documentElement.classList.add("week-locked");
    box.className = "lock-gate wrap";
    box.setAttribute("aria-labelledby", "lock-h");
    box.innerHTML = shut ? '<h1 id="lock-h">Week ' + w + ' opens soon</h1>' +
      '<p>This week is still being moved to the new site. You can see what it covers on the curriculum page.</p>' +
      '<a class="btn btn-primary" href="index.html#week-' + w + '">Back to the curriculum</a>' :
      '<h1 id="lock-h">Couldn’t load this lesson</h1>' +
      '<p>Part of the page didn’t arrive, so it can’t tell yet whether Week ' + w + ' is open for you. It keeps trying on its own, and your saved progress is safe.</p>' +
      '<button class="btn btn-primary" type="button">Try again</button>' +
      '<a class="linkish" href="index.html#week-' + w + '">Back to the curriculum</a>';
    if (lost) box.querySelector("button").addEventListener("click", function () { location.reload(); });
    main.hidden = true;
    main.parentNode.insertBefore(box, main);
  }
  // The file is here: it has shut a locked week itself. An open one comes back whole with a reload.
  function here() { if ((shut || lost) && W.FDE_weekOpen(w) && !W.FDE_LEAVING) location.reload(); }
  // Ask for about six minutes, or for as long as the page says it keeps trying. shell.js may have brought the file first.
  function again() {
    if (W.FDE_softenLockedLinks) { here(); return; }
    var s = D.createElement("script");
    s.src = "open-weeks.js";
    s.onload = here;
    s.onerror = function () { if (++tries < 10 || lost) setTimeout(again, Math.min(60, 2 << Math.min(tries, 5)) * 1000); };
    D.body.appendChild(s);
  }
  setTimeout(again, 2000);
})(window, document);
