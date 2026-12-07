/* to-next.js: sends learners from a current-site page to its redesigned page under next/.
   Usage, first thing in <head>: <script src=".../to-next.js" data-to="next/w01d1.html"></script>
   Stays on the current page when:
   - the address has ?classic (anyone can keep using the current page),
   - the visitor came from a new page (next/ links to live widgets that only the current lessons have),
   - the visitor is signed in as a trainer (trainers keep the current site and can open next/ from its links). */
(function () {
  "use strict";
  var me = document.currentScript;
  var to = me && me.getAttribute("data-to");
  if (!to || !/^[a-z0-9./_-]+\.html$/i.test(to) || /^\/|:/.test(to)) return;   // relative page paths only
  try {
    if (/[?&]classic\b/.test(location.search)) return;
    if (/\/next\//.test(document.referrer || "")) return;
    var idt = JSON.parse(localStorage.getItem("fde_identity") || "null");
    if (idt && idt.role === "trainer") return;
  } catch (e) { return; }
  location.replace(to + (location.hash || ""));
})();
