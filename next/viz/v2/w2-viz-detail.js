/* w2-viz-detail.js: what moves at each step of a Week 2 chapter, for the visualizer's two views (Live trace and Sequence
   lanes, next/viz/w3/), on the pages for a batch on version v2 (next/tools/build-v2.cjs). It adds the days to Week 3's
   detail (viz-opt-detail.js, window.W3VIZ_DETAIL) under the keys w2d1 to w2d5, which the day maps name
   (w02dN-viz.js, window.W3VIZ_DAY), and the week's record ids to the shared GLOSS. Loaded after viz-opt-detail.js and
   before viz-opt-core.js.

   Same shape as viz-opt-detail.js: per day, lanes (the map's node ids, in lane order) and one chapter per scene of the day
   map, each with beats (one per stop of the scene's path) and focus lines. Every line comes from that day's reading
   (next/tools/v2/w02dN.html), shortened; nothing is new. Thistlemere Nursery and everyone in it are made up.
   tests/next-v2-lessons.test.cjs checks that the lines match the maps. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else if (root.W3VIZ_DETAIL) api.addTo(root.W3VIZ_DETAIL);
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // From the record table at the top of each day, and Wednesday's note on the second product code.
  var GLOSS = {
    "TM-S-31": "the hydrangea sheet: the care sheet for snowball bush, issue 4, in use",
    "TM-S-12": "the old hydrangea sheet: replaced by TM-S-31, and says to prune in autumn",
    "TM-S-44": "the iron sheet: a plant short of iron; its word for yellow leaves is “chlorosis”",
    "TM-S-60": "the stock list: what’s ready to sell in three-liter pots, by product code",
    "TM-P-2218": "the Annabelle pot: a three-liter hydrangea called ‘Annabelle’",
    "TM-P-2281": "a different plant, one swapped digit away",
    "TM-A-07": "Fernleigh’s prices: what one customer, Fernleigh Gardens, has agreed to pay"
  };

  var DAYS = {
    w2d1: {
      lanes: ["docs", "cut", "store", "ask", "found", "answer"],
      chapters: [
        { // The week's tech, on one practice client
          focus: [{ id: "found", t: "Your code finds the right page first, and the model answers from it." }],
          beats: [
            { k: "Imelda asks", note: "“My snowball bush is going yellow,” in the caller’s words." },
            { k: "Pieces found", note: "The few pieces that fit, out of 900 care sheets.", ids: ["TM-S-44"] },
            { k: "What she sees", note: "The answer, with the line it came from.", tone: "ok" }
          ]
        },
        { // Same tech, different client: what changes
          focus: [
            { id: "docs", t: "Old issues stay in the folder, so every piece says whether it’s in use." },
            { id: "store", t: "Prices are agreed with each customer. A search for one never touches another’s." }
          ],
          beats: []
        },
        { // Tickets for a search
          focus: [
            { id: "ask", t: "A question someone really asks, in the caller’s own words." },
            { id: "answer", t: "The sheet, the section and the exact line it rests on, or “nothing on it”." }
          ],
          beats: []
        },
        { // Cut the documents into pieces
          focus: [{ id: "cut", t: "Cut at the headings first, then cut only what’s still too long." }],
          beats: [
            { k: "Care sheets", note: "Start with the shape the author gave them." },
            { k: "Pieces", code: "too_long.split_documents(by_heading.split_text(…))", note: "The plant’s name goes in each piece’s text." },
            { k: "Store", note: "7 sheets became 11 pieces, each with its sheet, issue and customer.", tone: "ok" }
          ]
        },
        { // Now on your project
          focus: [{ id: "docs", t: "Whose words are your client’s documents written in?" }],
          beats: []
        }
      ]
    },
    w2d2: {
      lanes: ["cut", "ask", "embed", "store", "label", "near"],
      chapters: [
        { // Turn meaning into numbers
          focus: [{ id: "embed", t: "Texts that mean similar things get similar lists, even with no word in common." }],
          beats: [
            { k: "Imelda asks", code: "\"Snowball bush leaves going yellow\"" },
            { k: "Embedding model", code: "embeddings.embed_documents([a, b])", note: "Closer to “foliage shows chlorosis” than to a price list.", tone: "ok" }
          ]
        },
        { // Save it once, load it twice
          focus: [{ id: "store", t: "Chroma runs inside your app and saves to a folder." }],
          beats: [
            { k: "Pieces", note: "The cut pieces from Monday, each with a fixed id." },
            { k: "Embedding model", note: "One piece is one request, so load slowly when there are hundreds." },
            { k: "Store", code: "store.add_documents(pieces, ids=[…])", note: "Loaded twice, still 11 pieces.", tone: "ok" }
          ]
        },
        { // Look at what comes back
          focus: [
            { id: "label", t: "Every piece says whether it’s in use." },
            { id: "near", t: "A search always returns something, so read it." }
          ],
          beats: [
            { k: "Store", note: "The old hydrangea sheet is just as close as the right one.", ids: ["TM-S-12", "TM-S-31"] },
            { k: "In use?", note: "The search reads only pieces marked in use." },
            { k: "Closest pieces", note: "The sheet in use answers about pruning.", ids: ["TM-S-31"], tone: "ok" }
          ]
        },
        { // Which embedding model, and which store
          focus: [
            { id: "embed", t: "Does it find our pages, and where does the text go? Run your own questions." },
            { id: "store", t: "Often the best store is the one the client already knows how to look after." }
          ],
          beats: []
        },
        { // Now on your project
          focus: [{ id: "near", t: "Was the right page in the first three? Write it down for each question." }],
          beats: []
        }
      ]
    },
    w2d3: {
      lanes: ["ask", "word", "mean", "join", "reread", "model", "check", "none"],
      chapters: [
        { // Exact words still matter
          focus: [{ id: "word", t: "A rare word counts for more, so a product code counts for a lot." }],
          beats: [
            { k: "Imelda asks", note: "A caller reads a product code out loud.", ids: ["TM-P-2218"] },
            { k: "By word", code: "by_word(question)", note: "Finds the stock list, not the code one swapped digit away.", ids: ["TM-S-60", "TM-P-2281"], tone: "ok" }
          ]
        },
        { // Join the two lists
          focus: [{ id: "join", t: "Forget the scores and use the places." }],
          beats: [
            { k: "By word", note: "Its list goes 20 deep, and so does the list by meaning." },
            { k: "Joined list", code: "1 / (60 + place)", note: "A piece near the top of both lists wins. The best 3 come back.", tone: "ok" }
          ]
        },
        { // Give the short list a second read
          focus: [{ id: "reread", t: "Add it when the right page is found and sits too low." }],
          beats: [
            { k: "Joined list", code: "search(question, k=20)", note: "Twenty in." },
            { k: "Second read", code: "reread(question, wide)[:3]", note: "Three out, and any id it made up is dropped.", tone: "ok" }
          ]
        },
        { // Answer from the page, or say it isn't there
          focus: [
            { id: "check", t: "Your code opens the piece it named and looks for the quoted words." },
            { id: "none", t: "“Nothing in our sheets covers that,” with the three closest." }
          ],
          beats: [
            { k: "Joined list", note: "The found pieces, with the question and the rules." },
            { k: "Model", code: "Reply(answer, piece, words)", note: "An answer, the piece it came from, and the exact words." },
            { k: "Words there?", code: "quoted in squash(source)", note: "If they aren’t in that piece, nobody sees the answer.", ids: ["TM-S-44"], tone: "ok" }
          ]
        },
        { // Now on your project
          focus: [
            { id: "word", t: "The codes your client’s people type or read out." },
            { id: "check", t: "A source for each answer that opens the right place." }
          ],
          beats: []
        }
      ]
    },
    w2d4: {
      lanes: ["cases", "find", "miss", "ans", "back", "change"],
      chapters: [
        { // Questions people really ask
          focus: [{ id: "cases", t: "The caller’s words, the page that should answer, and some with no answer at all." }],
          beats: []
        },
        { // List what it missed
          focus: [{ id: "miss", t: "One miss on the question every caller asks is worse than five on questions nobody does." }],
          beats: [
            { k: "Real questions", code: "CASES", note: "Five of Imelda’s, each with the page that should come back." },
            { k: "Finding", note: "By word found 3 of 4. By meaning and both found 4 of 4." },
            { k: "List of misses", note: "The yellow leaves question wanted the iron sheet and got the watering section.", ids: ["TM-S-44", "TM-S-31"], tone: "bad" }
          ]
        },
        { // Check that the answer sticks to the page
          focus: [{ id: "back", t: "Mark twenty answers yourself first, then compare." }],
          beats: [
            { k: "Finding", note: "The two pieces of the iron sheet.", ids: ["TM-S-44"] },
            { k: "Answering", code: "\"It's short of iron. Feed it every week.\"" },
            { k: "Statements backed?", code: "unbacked(…)", note: "Not in the sheets: “Feed it every week.”", tone: "bad" }
          ]
        },
        { // Prove a change before you keep it
          focus: [{ id: "change", t: "Change one thing: how you cut, how many you send, which search." }],
          beats: [
            { k: "List of misses", note: "Save today’s results before you touch anything." },
            { k: "One change", code: "compare(before, after)", note: "Fixed, broken, still missed. Read what broke first." }
          ]
        },
        { // Now on your project
          focus: [
            { id: "cases", t: "A few of each kind, in your client’s words." },
            { id: "miss", t: "Show your client the list, then the number." }
          ],
          beats: []
        }
      ]
    },
    w2d5: {
      lanes: ["who", "rule", "store", "new", "pr", "demo"],
      chapters: [
        { // One customer's pages stay theirs
          focus: [{ id: "rule", t: "The rule sits in the search, so a piece that isn’t allowed is never found." }],
          beats: [
            { k: "Who’s signed in", code: "customer=\"marlpit\"", note: "Never from what they typed." },
            { k: "Access rule", code: "{\"customer\": {\"$in\": [\"everyone\", customer]}}", note: "The same rule goes into every search." },
            { k: "Store", note: "Asked for everything it can return, none of Fernleigh’s prices come back.", ids: ["TM-A-07"], tone: "ok" }
          ]
        },
        { // When a page changes
          focus: [{ id: "new", t: "Delete first and a failed load leaves nothing. So add the new, then remove the old." }],
          beats: [
            { k: "New issue", code: "replace_sheet(sheet)", note: "A new issue of the iron sheet.", ids: ["TM-S-44"] },
            { k: "Store", note: "2 pieces added, 2 removed, every other sheet left alone.", tone: "ok" }
          ]
        },
        { // The pull request, by noon
          focus: [{ id: "pr", t: "This week, what you measured is the heart of it." }],
          beats: [
            { k: "Store", note: "Keep its folder out of git." },
            { k: "Pull request", note: "Before, after, and what it still misses. Due at noon." }
          ]
        },
        { // Two audiences, one demo
          focus: [{ id: "demo", t: "Imelda wants an easier Monday. Her IT manager wants to know what it touches." }],
          beats: [
            { k: "Pull request", note: "Handed in on Friday." },
            { k: "Monday’s demo", note: "A real call, a code, a question with no answer, and a miss.", tone: "ok" }
          ]
        },
        { // Now on your project
          focus: [
            { id: "rule", t: "Write the test that would catch you." },
            { id: "pr", t: "Your pull request by noon, with what it still misses." }
          ],
          beats: []
        }
      ]
    }
  };

  // Adds these days and ids to Week 3's detail object.
  function addTo(api) {
    Object.keys(DAYS).forEach(function (k) { api.DAYS[k] = DAYS[k]; });
    Object.keys(GLOSS).forEach(function (k) { api.GLOSS[k] = GLOSS[k]; });
    return api;
  }
  return { DAYS: DAYS, GLOSS: GLOSS, addTo: addTo };
});
