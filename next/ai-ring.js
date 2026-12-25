/* One GET /me/progress per five minutes in a tab, for three readers: the ring (its ai part), learner.js (the saved cloud)
   and hub.js (this week's tickets and pull request, as window.FDE_WORK and "fde-work-known").
   The ai part: { metered, today: { usd, n, byFeature }, limit, paused, trend }. The limit
   is dollars per Eastern day. Draws nothing when AI isn't metered or the service can't be reached. */
(function (root) {
  "use strict";
  var D = root.document, SVGNS = "http://www.w3.org/2000/svg";
  var NEAR = 0.8;                       // fde-backend wrangler.toml:72 AI_NEAR_PCT
  var KEY = "fde_ai_today", TTL = 5 * 60 * 1000;
  var R = 20, C = 2 * Math.PI * R;      // just outside the 32px picture in the 44px button
  var PAUSE = {
    daily_cap: "Paused: you've reached today's limit. It resets at midnight Eastern, and your trainer can lift it.",
    burst: "Paused for a couple of minutes: a burst of requests. It starts again on its own.",
    loop: "One tool is paused for a few minutes: the same message was sent a few times in a row."
  };

  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function money(x) { return "$" + num(x).toFixed(2); }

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
    var sub = s.paused ? (PAUSE[s.paused.reason] || "Paused for now. Your trainer can see this.")
      : money(s.usd) + " of " + money(s.limit) + ", back at midnight ET";
    return { sub: sub, label: "AI use today " + s.pct + "% of your daily limit" + (s.paused ? ", paused" : "") };
  }

  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function cached() {
    try { var c = JSON.parse(root.sessionStorage.getItem(KEY) || "null"); return c && "work" in c && Date.now() - c.at < TTL ? c : undefined; }
    catch (e) { return undefined; }
  }
  // work left undefined stays out of the entry, so the next page asks again.
  function keep(ai, cloud, work) { try { root.sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), ai: ai || null, cloud: cloud || "", work: work })); } catch (e) { /* private mode */ } }
  function tellCloud(v) { try { D.dispatchEvent(new CustomEvent("fde-cloud-known", { detail: { cloud: v || "" } })); } catch (e) { } }

  // This week's work in that answer, or null when it can't be read. Inside it, null means "can't tell": no pull request
  // counts as "none" only when the service says it read that client's fork.
  function count(v) { return typeof v === "number" && isFinite(v) && v >= 0 ? v : null; }
  function work(body) {
    var week = Number(body && body.week);
    if (!body || !Array.isArray(body.weeks) || !(week >= 1 && week <= 10)) return null;
    var x = body.weeks.filter(function (w) { return w && Number(w.week) === week; })[0];
    if (!x) return null;
    var t = x.tickets || {}, total = count(t.total), done = count(t.done), client = x.client && x.client.key;
    var read = !!client && (Array.isArray(body.forks) ? body.forks : []).some(function (f) { return f && f.client === client && f.read === true; });
    var state = x.pr && x.pr.state;
    return {
      week: week,
      tickets: total === null || done === null ? null : { total: total, done: done },
      pr: state === "merged" || state === "open" || state === "closed" ? state : !x.pr && read ? "none" : null
    };
  }
  // On window too, because the event can fire before hub.js listens. An answer without it never erases a known one.
  function tellWork(w) {
    if (!w) return;
    root.FDE_WORK = w;
    try { D.dispatchEvent(new CustomEvent("fde-work-known", { detail: w })); } catch (e) { }
  }
  async function token(force) {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(!!force);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  async function load(force, retried) {
    var c = force ? undefined : cached();
    if (c !== undefined) { tellCloud(c.cloud); tellWork(c.work); return c.ai; }
    if (!run() || typeof root.fetch !== "function") return null;
    var t = await token(retried);
    if (!t) return null;
    var res, body = null;
    try { res = await root.fetch(run() + "/me/progress", { headers: { authorization: "Bearer " + t } }); } catch (e) { return null; }
    if (res.status === 401 && !retried) return load(true, true);
    try { body = await res.json(); } catch (e) { return null; }
    var ai = res.ok && body && body.ok ? body.ai || null : null;
    if (res.ok) { var w = work(body && body.ok ? body : null); keep(ai, body && body.cloud, w); tellCloud(body && body.cloud); tellWork(w); }
    return ai;
  }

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
    row.setAttribute("data-tone", s.tone);
    row.querySelectorAll(".av-ai-pct, .d").forEach(function (n) { n.remove(); });
    var pct = D.createElement("span"); pct.className = "av-ai-pct"; pct.textContent = s.pct + "%";
    var of = D.createElement("span"); of.className = "sr-only"; of.textContent = " of your daily limit. "; pct.appendChild(of);
    var d = D.createElement("span"); d.className = "d"; d.textContent = w.sub;
    row.appendChild(pct); row.appendChild(d);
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
    D.addEventListener("fde-ai-today", function (e) { if (e && e.detail) { keep(e.detail.ai || null, e.detail.cloud, e.detail.work || root.FDE_WORK || e.detail.work); tellCloud(e.detail.cloud); tellWork(e.detail.work); apply(e.detail.ai || null); } });
    D.addEventListener("fde-cloud-saved", function () { try { root.sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ } });
  }

  root.FDE_AI_RING = { mount: mount, refresh: refresh, work: work, _test: { state: state, words: words, apply: apply, C: C } };
  try { D.dispatchEvent(new CustomEvent("fde-ai-ring-ready")); } catch (e) { /* old browser */ }
})(typeof window !== "undefined" ? window : this);
