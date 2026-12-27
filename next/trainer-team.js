/* What the news changed in the lessons, for the course team: a closed line at the foot of the trainer desk's Roster.
   Typed by hand. To change it, edit LIST and both dates below. The desk loads this file; no learner page does. */
(function (root) {
  "use strict";

  const NEWS = "Nov 23 to 29, 2026";
  const TYPED = "Dec 3, 2026";
  // Each: the lessons, what changed, where it stands, the video, and the lessons to open.
  const LIST = [
    ["W1 Tue model table", "Gemini 4 Argon’s launch price ended, GPT-6.2 Astra and Sol arrived, Gemini 3.8 Flash leaves Copilot Dec 14.", "Partly merged", "Video unaffected: it names Anthropic prices only", [["W1 Tue", "w01d2.html"]]],
    ["W1 Mon, Tue, Thu, Fri code samples", "Samples pass temperature 0. The lesson moves to the 0 to 1 scale and notes that some providers use other ranges.", "Decided, fix to draft", "Day 1 video: script fix and re-render", [["W1 Mon", "w01d1.html"], ["W1 Tue", "w01d2.html"], ["W1 Thu", "w01d4.html"], ["W1 Fri", "w01d5.html"]]],
    ["W3 Wed, W4 Tue, Thu framework versions", "Newer LangGraph and CrewAI releases.", "Merged", "Videos not made yet", [["W3 Wed", "w03d3.html"], ["W4 Tue", "w04d2.html"], ["W4 Thu", "w04d4.html"]]],
    ["W3 Tue MCP", "Tasks and Elicitation are generally available; the spec’s newest revision changes the session model.", "Flagged", "Video not made yet", [["W3 Tue", "w03d2.html"]]],
    ["W9 Wed EU AI Act dates", "High-risk dates moved to Dec 2027 and Aug 2028.", "Flagged", "Video not made yet", [["W9 Wed", "../weeks/w09/w09d3.html"]]]
  ];

  function el(doc, tag, cls, text) { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function mount(box) {
    if (!box || box.firstChild) return;
    const doc = box.ownerDocument, sum = el(doc, "summary");
    sum.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6l6 6-6 6"/></svg>';
    sum.append(el(doc, "b", "", "For the course team"), el(doc, "span", "tm-from", "Lessons to update from the news of " + NEWS));
    const ul = el(doc, "ul");
    LIST.forEach(function (x) {
      const li = el(doc, "li"), what = el(doc, "div"), at = el(doc, "div"), go = el(doc, "div", "tm-go");
      x[4].forEach(function (l) { const a = el(doc, "a", "", l[0]); a.href = l[1]; a.setAttribute("aria-label", "Open the " + l[0] + " lesson"); go.appendChild(a); });
      what.append(el(doc, "b", "", x[0]), go);
      at.append(el(doc, "b", "", x[2]), el(doc, "small", "", x[3]));
      li.append(what, el(doc, "p", "", x[1]), at);
      ul.appendChild(li);
    });
    box.append(sum, el(doc, "p", "", "Typed by hand on " + TYPED + ", so check a lesson before you count on its status here."), ul);
    box.hidden = false;
  }

  root.FDETrainerTeam = { mount: mount, news: NEWS, typed: TYPED, list: LIST };
})(typeof window !== "undefined" ? window : globalThis);
