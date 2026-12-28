/* to-next.js: sends anyone who opens an old page to the page under next/ that replaced it.
   Usage, first thing in <head>: <script src=".../to-next.js" data-to="next/w01d1.html"></script>
   The old pages stay in the repo because next/tools/ builds lessons from them, and because Weeks 6 to 10 exist
   nowhere else yet. A week with no page under next/ goes to its place on the home page: data-to="next/index.html#week-6".
   To see an old page itself, add ?classic to its address or open the file from disk. */
(function () {
  "use strict";
  var me = document.currentScript;
  var to = me && me.getAttribute("data-to");
  if (!to || !/^[a-z0-9./_-]+\.html(#[a-z0-9-]+)?$/i.test(to) || /^\//.test(to)) return;   // relative page paths only
  if (location.protocol === "file:" || /[?&]classic\b/.test(location.search)) return;
  var at = to.split("#");
  location.replace(at[0] + location.search + (at[1] ? "#" + at[1] : location.hash));
})();
