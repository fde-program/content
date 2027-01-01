/* w5-viz-detail.js: what moves at each step of a Week 5 chapter, for the visualizer's two views (Live trace and
   Sequence lanes, next/viz/w3/). It adds Week 5's days to Week 3's detail (viz-opt-detail.js, window.W3VIZ_DETAIL),
   under the keys w5d1 to w5d5, which the Week 5 day maps name (next/viz/w5/w05dN-viz.js, window.W3VIZ_DAY), and adds
   the Harrowmere ids to the shared GLOSS. Load it after viz-opt-detail.js and before viz-opt-core.js.

   Same shape as Week 4's (next/viz/w4/w4-viz-detail.js). Chapters whose scene opens one hop at a time are drawn by
   w5-hops.js; their lines here are what the plain map would say. Every line is taken from that day's reading
   (weeks/w05/w05dN.html), shortened; nothing is new. Harrowmere Valley Rail and its records are made up.
   tests/w05-visualizer.test.cjs checks the beats line up with the maps. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else if (root.W3VIZ_DETAIL) api.addTo(root.W3VIZ_DETAIL);
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // From each day's record table (Start here).
  var GLOSS = {
    "HV-P-410": "the door-closed switch, which sits on the control board",
    "HV-P-330": "the door control board, which holds the switch",
    "HV-P-210": "the door operator, the whole unit that moves the door",
    "HV-P-335": "the older control board, with a loud buzzer inside",
    "HV-P-811": "a part number nobody listed"
  };

  var DAYS = {
    w5d1: {
      lanes: ["sw", "board", "oper", "door", "step", "dbl"],
      chapters: [
        { focus: [{ id: "sw", t: "One request: every part it could be, what to check first, the page, and what may be fitted." }], beats: [] },
        { // Same tech, different client
          focus: [{ id: "sw", t: "A part can sit inside a part that sits inside another." },
            { id: "board", t: "Nobody knows how deep it goes, so paths get a limit, not a fixed number of joins." },
            { id: "oper", t: "Saltway bans a part that can be buried inside another, so a rule is checked all the way in." }],
          beats: []
        },
        { // Which questions need a graph
          focus: [{ id: "sw", t: "Parts down to zero is one table and one filter, so it stays in SQL." },
            { id: "board", t: "A door light that stays on crosses parts, covers, pages, builds and rules." },
            { id: "oper", t: "The route is the answer, and new kinds of link arrive every year." }],
          beats: []
        },
        { // Tickets
          focus: [{ id: "oper", t: "The ticket asks for what fits and each part between, and for a plain word when nothing does." }],
          beats: [
            { k: "Failed part", code: "HV-P-410", note: "Given the switch failed on this train." },
            { k: "Part between", code: "HV-P-330", note: "The route goes through the control board." },
            { k: "What fits", code: "HV-P-210", note: "The door operator, with the route to it.", tone: "ok" }
          ]
        },
        { focus: [{ id: "sw", t: "Neo4j runs in a container on your machine, and your code reads the password from its settings." }], beats: [] },
        { // Your first graph
          focus: [{ id: "sw", t: "Two nodes and one link, however many times you run it." },
            { id: "board", t: "A rule first: no two parts share an id." }],
          beats: [
            { k: "Control board", code: "MERGE", note: "HV-P-330: find it, or create it." },
            { k: "Switch", code: "MERGE", note: "HV-P-410, linked to the board. Run it twice and nothing doubles.", tone: "ok" }
          ]
        },
        { focus: [{ id: "sw", t: "Which of your client's questions has a number of steps nobody can name?" }], beats: [] }
      ]
    },
    w5d2: {
      lanes: ["list", "main", "check", "gap", "rule", "load", "graph", "again", "bulletin", "lead"],
      chapters: [
        { focus: [{ id: "graph", t: "Things you pass through become nodes. Verbs become links with a direction." }], beats: [] },
        { // One id, one node
          focus: [{ id: "rule", t: "A uniqueness constraint refuses a second node with the same id." }],
          beats: [
            { k: "Parts list", note: "The same board can arrive with a new stock count." },
            { k: "Check rows", note: "Use ids your client already uses." },
            { k: "Load", code: "MERGE on the id", note: "Match on the id alone, then set the rest." },
            { k: "Graph", note: "One board, with all its links.", tone: "ok" }
          ]
        },
        { focus: [{ id: "check", t: "Find the placeholders first, and ask what each one means." },
            { id: "gap", t: "TBD means we don't know. Blank here means there isn't one." }], beats: [] },
        { // What gets in, and who says so
          focus: [{ id: "lead", t: "Passing the checks means a link is worth reading, not that it's true." },
            { id: "main", t: "The main database stays the source. Approved links are saved there too, so you can wipe the graph and load it again." }],
          beats: [
            { k: "Maker's bulletin", note: "Says HV-P-335 may stand in for HV-P-330. A model proposes the link." },
            { k: "Shop lead", note: "Reads what passed the checks.", tone: "wait", hold: { who: "the shop lead", why: "A person decides whether a proposed link goes in." } },
            { k: "Graph", note: "Only an approved link is added.", tone: "ok" }
          ]
        },
        { focus: [{ id: "check", t: "Search your client's data for placeholders and empty fields." },
            { id: "rule", t: "Create the constraints, then load twice and compare the counts." }], beats: [] }
      ]
    },
    w5d3: {
      lanes: ["words", "search", "build", "parts", "covers", "order", "cost"],
      chapters: [
        { focus: [{ id: "search", t: "Search is good with words. It picks the starting point." },
            { id: "build", t: "Links keep only the pages for this build." }], beats: [] },
        { focus: [{ id: "parts", t: "Follow every cause, and be as clear about the ones that stop." }], beats: [] },
        { focus: [{ id: "order", t: "What's likely, what's quick, and what else to check while the door is open." }], beats: [] },
        { // What a query costs
          focus: [{ id: "cost", t: "One missing arrow turned 18 database hits into 24,088, and the answer was wrong too." }],
          beats: [
            { k: "Mechanic's words", note: "Profile the exact query with the values that were slow." },
            { k: "Search", note: "Look at the first step. Reading every node means an index is missing." },
            { k: "Right build", note: "Find the step where the rows jump." },
            { k: "Query cost", code: "PROFILE", note: "Fix one thing, and check the answer didn't change.", tone: "ok" }
          ]
        },
        { focus: [{ id: "parts", t: "In Neo4j, a new kind of link is new rows and one more name in the query." },
            { id: "covers", t: "Someone still has to decide which queries follow it, and a test has to prove it." }], beats: [] },
        { // Now on your project
          focus: [{ id: "parts", t: "Return the route with each result, and a plain reason for each branch that ends." },
            { id: "order", t: "Work out the right answers by hand for a few cases." }],
          beats: [
            { k: "Someone's words", note: "Start from what people type." },
            { k: "Search", note: "Finds the start." },
            { k: "The right records", note: "Links cut the matches down." },
            { k: "Every branch", note: "A direction, link types and an upper limit." },
            { k: "Your answer", note: "Checked by hand, and a second way.", tone: "ok" }
          ]
        }
      ]
    },
    w5d4: {
      lanes: ["ask", "agent", "lead", "order", "swap", "past", "graph", "rule"],
      chapters: [
        { focus: [{ id: "swap", t: "A bigger unit on the shelf, or an approved stand-in for this build." },
            { id: "rule", t: "The brand rule is checked all the way in." }], beats: [] },
        { focus: [{ id: "past", t: "What was done, the reason given, the rule it used, and how it turned out." },
            { id: "rule", t: "The August repair is marked, because its rule was replaced." }], beats: [] },
        { // The graph as tools for an agent
          focus: [{ id: "swap", t: "One of three narrow, read-only tools. You write the query." },
            { id: "agent", t: "The model picks the tool and the ids, nothing more." }],
          beats: [
            { k: "Mechanic", note: "Asks what to check and what fits." },
            { k: "Agent", note: "Picks a tool and gives it the ids." },
            { k: "swap_options", note: "A fixed query with a two-second limit." },
            { k: "Graph", note: "Answers with a status. For HV-P-811 it's \u201cnot on record\u201d, not \u201cnothing fits\u201d.", tone: "ok" }
          ]
        },
        { focus: [{ id: "graph", t: "Can the query change anything, can it run away, and is it right?" }], beats: [] },
        { focus: [{ id: "agent", t: "Give the tool to the agent that needs it, and to no other." },
            { id: "swap", t: "A fixed query, a time limit and a status for each kind of answer." }], beats: [] }
      ]
    },
    w5d5: {
      lanes: ["cases", "sql1", "sql2", "graph", "score", "pr", "close"],
      chapters: [
        { // Test the whole answer
          focus: [{ id: "cases", t: "Answers worked out by hand from the source records." },
            { id: "score", t: "The graph and a separate SQL query both got 4 of 4 exactly right." }],
          beats: [
            { k: "Known answers", note: "Including one that's empty, and one outage." },
            { k: "Graph", note: "Gives its whole list." },
            { k: "Score", note: "Compared exactly, so an extra part fails too.", tone: "ok" }
          ]
        },
        { focus: [{ id: "score", t: "The facts stay the same for both audiences, and the order changes." }], beats: [] },
        { // A short close-out
          focus: [{ id: "close", t: "One page: what was built, what was measured, what's still open." }],
          beats: [
            { k: "Score", note: "The numbers, on which cases, and what they don't cover." },
            { k: "Close-out", note: "No client records. A script lists any id that slipped in.", tone: "ok" }
          ]
        },
        { focus: [{ id: "cases", t: "Each part does one job and says when it can't." }], beats: [] },
        { // Now on your project
          focus: [{ id: "pr", t: "Open it by noon, and say what isn't done." },
            { id: "close", t: "Then the one-page close-out." }],
          beats: [
            { k: "Score", note: "Exact on how many cases, confirmed how." },
            { k: "Pull request", note: "To main, by noon." },
            { k: "Close-out", note: "Then Monday's demo.", tone: "ok" }
          ]
        }
      ]
    }
  };

  function addTo(D) {
    Object.keys(GLOSS).forEach(function (k) { D.GLOSS[k] = GLOSS[k]; });
    Object.keys(DAYS).forEach(function (k) { D.DAYS[k] = DAYS[k]; });
    return D;
  }
  return { GLOSS: GLOSS, DAYS: DAYS, addTo: addTo };
});
