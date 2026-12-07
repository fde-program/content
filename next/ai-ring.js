/* ai-ring.js: today's AI use as a ring around the learner's avatar, and the exact share in the avatar menu.
   Charles, Dec 7: "do we have anything to show them their ai limit on the site? Maybe on their profile theirs a ring
   that fills around it and when you click your profile it shows the actual usage percentage?"
   - The numbers come from GET /me/progress (fde-backend PR 43, src/progress.js), its ai part:
     {metered, today: {usd, n, byFeature}, limit, paused, trend}. No other route. The learner comes from the session.
   - The limit is the per-learner daily dollar limit: AI_HARD_USD = "1" in fde-backend wrangler.toml:73, which a
     trainer can only lower for one learner (src/ai-meter.js:325-343). Spend is kept per Eastern day
     (src/ai-call.js: const date = easternDate()), so it resets at midnight Eastern.
   - The ring turns amber from AI_NEAR_PCT = "0.8" (wrangler.toml:72, when trainers are alerted) and red at the limit
     or while AI is paused for them. The pause words match the trainer desk's (draft PR 135, trainer-ai-usage.js).
   - learner.js loads this file for learners only and gives it the avatar button and an empty menu row. The answer is
     kept for five minutes in this tab (sessionStorage), and the Your progress page shares its own copy, so pages
     don't each call the route. Nothing is drawn when the route can't be reached or AI isn't metered. */
(function (root) {
  "use strict";
  var D = root.document, SVGNS = "http://www.w3.org/2000/svg";
  var NEAR = 0.8;                       // fde-backend wrangler.toml:72 AI_NEAR_PCT
  var KEY = "fde_ai_today", TTL = 5 * 60 * 1000;
  var R = 20, C = 2 * Math.PI * R;      // the ring sits just outside the 32px picture in the 44px button
  var PAUSE = {
    daily_cap: "Paused: you've reached today's limit. It resets at midnight Eastern, and your trainer can lift it.",
    burst: "Paused for a couple of minutes: a burst of requests. It starts again on its own.",
    loop: "One tool is paused for a few minutes: the same message was sent a few times in a row."
  };

  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function money(x) { return "$" + num(x).toFixed(2); }

  // The route's ai part -> what to draw, or null when there's nothing to show.
  function state(ai) {
    if (!ai || !ai.metered) return null;
    var limit = num(ai.limit), usd = num(ai.today && ai.today.usd);
    if (!(limit > 0)) return null;
    var share = usd / limit;
    var paused = ai.paused && ai.paused.reason ? { reason: String(ai.paused.reason), until: ai.paused.until || null } : null;
    return {
      usd: usd, limit: limit, n: num(ai.today && ai.today.n),
      pct: Math.round(share * 100),
      fill: Math.max(0, Math.min(1, share)),
      tone: paused || share >= 1 ? "fault" : share >= NEAR ? "near" : "ok",
      paused: paused
    };
  }
  function words(s) {
    var head = "AI today: " + s.pct + "% of your daily limit";
    var sub = s.paused ? (PAUSE[s.paused.reason] || "Paused for now. Your trainer can see this.")
      : money(s.usd) + " of " + money(s.limit) + ". Resets at midnight Eastern.";
    return { head: head, sub: sub, label: "AI use today " + s.pct + "% of your daily limit" + (s.paused ? ", paused" : "") };
  }

  // ---------- the route, kept for five minutes in this tab ----------
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function cached() {
    try { var c = JSON.parse(root.sessionStorage.getItem(KEY) || "null"); return c && Date.now() - c.at < TTL ? c.ai : undefined; }
    catch (e) { return undefined; }
  }
  function keep(ai) { try { root.sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), ai: ai || null })); } catch (e) { /* private mode */ } }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  async function load(force, retried) {
    var c = force ? undefined : cached();
    if (c !== undefined) return c;
    if (!run() || typeof root.fetch !== "function") return null;
    var t = await token(retried);
    if (!t) return null;
    var res, body = null;
    try { res = await root.fetch(run() + "/me/progress", { headers: { authorization: "Bearer " + t } }); } catch (e) { return null; }
    if (res.status === 401 && !retried) return load(true, true);
    try { body = await res.json(); } catch (e) { return null; }
    var ai = res.ok && body && body.ok ? body.ai || null : null;
    if (res.ok) keep(ai);
    return ai;
  }

  // ---------- drawing ----------
  var btn = null, row = null, ring = null, arc = null, baseLabel = "";
  function sv(tag, attrs) { var n = D.createElementNS(SVGNS, tag); Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); }); return n; }
  function makeRing() {
    ring = sv("svg", { class: "av-ring", viewBox: "0 0 44 44", width: "44", height: "44", "aria-hidden": "true", focusable: "false" });
    ring.appendChild(sv("circle", { class: "av-ring-track", cx: "22", cy: "22", r: String(R) }));
    arc = sv("circle", { class: "av-ring-fill", cx: "22", cy: "22", r: String(R), "stroke-dasharray": C.toFixed(2), "stroke-dashoffset": C.toFixed(2), transform: "rotate(-90 22 22)" });
    ring.appendChild(arc);
    btn.insertBefore(ring, btn.firstChild);
  }
  function apply(ai) {
    if (!btn || !row) return null;
    var s = state(ai);
    if (!s) {
      if (ring) ring.setAttribute("data-tone", "none");
      row.hidden = true;
      btn.setAttribute("aria-label", baseLabel);
      return null;
    }
    if (!ring) makeRing();
    ring.setAttribute("data-tone", s.tone);
    ring.setAttribute("data-paused", s.paused ? "true" : "false");
    arc.setAttribute("stroke-dashoffset", (C * (1 - s.fill)).toFixed(2));
    var w = words(s);
    row.textContent = "";
    row.setAttribute("data-tone", s.tone);
    var b = D.createElement("b"); b.textContent = w.head;
    var d = D.createElement("span"); d.className = "d"; d.textContent = w.sub;
    var bar = D.createElement("span"); bar.className = "av-ai-bar"; bar.setAttribute("aria-hidden", "true");
    var fill = D.createElement("i"); fill.style.width = Math.round(s.fill * 100) + "%"; bar.appendChild(fill);
    row.appendChild(b); row.appendChild(bar); row.appendChild(d);
    row.hidden = false;
    btn.setAttribute("aria-label", baseLabel + ". " + w.label);
    return s;
  }
  async function refresh(force) { return apply(await load(force)); }
  function mount(button, menuRow) {
    btn = button; row = menuRow; baseLabel = button.getAttribute("aria-label") || "Your account";
    row.hidden = true;
    refresh(false);
    // The Your progress page loads the same route; take its answer instead of asking again.
    D.addEventListener("fde-ai-today", function (e) { if (e && e.detail) { keep(e.detail.ai || null); apply(e.detail.ai || null); } });
  }

  root.FDE_AI_RING = { mount: mount, refresh: refresh, _test: { state: state, words: words, apply: apply, C: C } };
  try { D.dispatchEvent(new CustomEvent("fde-ai-ring-ready")); } catch (e) { /* old browser */ }
})(typeof window !== "undefined" ? window : this);
