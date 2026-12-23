/* w4-viz-detail.js: what moves at each step of a Week 4 chapter, for the visualizer's two views (Live trace and
   Sequence lanes, next/viz/w3/). It adds Week 4's days to Week 3's detail (viz-opt-detail.js, window.W3VIZ_DETAIL),
   under the keys w4d1 to w4d5, which the Week 4 day maps name (next/viz/w4/w04dN-viz.js, window.W3VIZ_DAY), and adds
   the Bramblewick ids to the shared GLOSS. Load it after viz-opt-detail.js and before viz-opt-core.js.

   Same shape as viz-opt-detail.js: per day, lanes (the map's node ids, in lane order) and one chapter per scene of the
   day map, each with beats (one per stop of the scene's path) and focus lines (one per highlighted part).
   Every line is taken from that day's reading (weeks/w04/w04dN.html), shortened; nothing is new. Bramblewick Press
   and everyone in it are made up. tests/w04-visualizer.test.cjs checks the beats line up with the maps. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else if (root.W3VIZ_DETAIL) api.addTo(root.W3VIZ_DETAIL);
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // From each day's submission table (Start here).
  var GLOSS = {
    "BW-S-3107": "the band memoir: a retired rock bassist's memoir, with song lyrics in chapter 5",
    "BW-S-3120": "the family cookbook, which Odette is holding while the author revises the recipes",
    "Q-118": "the quote log entry for the band memoir's chapter 5 lyrics"
  };

  var DAYS = {
    w4d1: {
      lanes: ["apps", "intake", "route", "model", "reviewers", "records", "odette", "back"],
      chapters: [
        { // The week's tech, on one practice client
          focus: [{ id: "route", t: "Which steps need a model at all? Code decides the order; the model reads the pitch." }],
          beats: [
            { k: "Submissions", note: "About 300 manuscripts arrive before the window closes on December 31." },
            { k: "File check", note: "Are the required files attached? Plain code, no model call." },
            { k: "Route", note: "Code decides the order; a model reads the pitch to pick the readers." },
            { k: "Specialist reads", note: "Rights, fact-check or legal, whichever the manuscript touches." },
            { k: "Acquiring editor", note: "Only an acquiring editor makes an offer on a book.", tone: "ok" }
          ]
        },
        { // Same tech, different client: what changes
          focus: [
            { id: "intake", t: "The parts stay the same from client to client." },
            { id: "route", t: "What each part must do comes from the client's work: Bramblewick's reads run side by side." }
          ],
          beats: []
        },
        { // When a second agent earns its place
          focus: [{ id: "reviewers", t: "The specialist readers pass three of the four reasons; the file check and the route pass none." }],
          beats: []
        },
        { // Tickets: what to sign, backlog, and keep
          focus: [
            { id: "odette", t: "Holds that stay held, and a record of who lifted each one, can't wait in the backlog." },
            { id: "back", t: "Returns to the author are in the first build too." }
          ],
          beats: []
        },
        { // Your first graph, and where the model goes
          focus: [{ id: "intake", t: "The rule is known, so code is cheaper, faster and testable." }],
          beats: [
            { k: "Submission", code: "\"documents\": [\"sample_chapters\"]", note: "BW-S-3107, the band memoir, without its signed form.", ids: ["BW-S-3107"] },
            { k: "check_documents", code: "{\"missing\": [\"signed_form\"]}", note: "A node returns only the keys it changes." },
            { k: "choose_route", code: "\"return_to_author\"", note: "No model call: the rule is known." },
            { k: "Back to author", note: "Sent back for the signed form.", tone: "ok" }
          ]
        },
        { // Now on your project
          focus: [{ id: "route", t: "Mark each of your client's steps plain code, a model call or an agent." }],
          beats: []
        }
      ]
    },
    w4d2: {
      lanes: ["apps", "state", "supervisor", "model", "struct", "legal", "envelope", "back"],
      chapters: [
        { beats: [] }, // Sign-off today, and what the steps share
        { // One shared record, typed
          focus: [{ id: "state", t: "Keep the state to facts the steps need; a manuscript's text is stored elsewhere, by its id." }],
          beats: [
            { k: "Rights read", code: "{\"notes\": [\"rights: chapter 5 quotes song lyrics with no permission on file\"]}" },
            { k: "Shared record", code: "notes: Annotated[list[str], operator.add]", note: "The reducer adds the note." },
            { k: "Legal read", code: "{\"notes\": [\"legal: chapter 9 names a real former manager\"]}" },
            { k: "Shared record", note: "Both readers' notes are kept. Without the reducer, the second replaces the first.", tone: "ok" }
          ]
        },
        { // Send an envelope, not the transcript
          focus: [{ id: "envelope", t: "A typed request and a typed result, not the whole conversation." }],
          beats: [
            { k: "Supervisor", code: "ask_rights", note: "An agent whose tools are other agents." },
            { k: "Request", code: "ReviewRequest(sub_id, reader, question, facts)", note: "Only what this reader needs." },
            { k: "Rights worker", note: "Its own agent and tools: the quote log, then the rights clearinghouse." },
            { k: "Result", code: "ReviewResult(..., needs_person=True)", note: "The clearinghouse granted two songs; the third is pending." },
            { k: "Supervisor", note: "Held for an editor. No step makes an offer: no tool can.", tone: "ok" }
          ]
        },
        { // Handoffs the graph can see
          focus: [{ id: "supervisor", t: "The return type lists every place the route can go, so the graph draws each edge." }],
          beats: [
            { k: "Submission", note: "Missing its sample chapters." },
            { k: "route", code: "Command(goto=\"return_to_author\", update={\"reason\": ...})", note: "Decides and updates the state in one step." },
            { k: "Back to author", code: "\"missing sample_chapters\"", tone: "ok" }
          ]
        },
        { // Now on your project
          focus: [
            { id: "state", t: "One typed record for your client's item." },
            { id: "envelope", t: "An envelope for each handoff between agents." }
          ],
          beats: []
        }
      ]
    },
    w4d3: {
      lanes: ["apps", "budget", "fan", "struct", "elec", "legal", "merge", "odette"],
      chapters: [
        { // Reads side by side, gathered
          focus: [{ id: "fan", t: "Fan out only work that doesn't depend on each other." }],
          beats: [
            { k: "Submission", note: "It needs three specialist reads." },
            { k: "Budget and cap", note: "Runs before the fan-out starts more reads." },
            { k: "fan_out", code: "[Send(\"review\", {...}) for d in state[\"readers\"]]", note: "One copy of the read per specialist." },
            { k: "One read", code: "{\"sub_id\": ..., \"reader\": d}", note: "The id and its reader, never the whole manuscript." },
            { k: "merge", note: "Runs once after all three; the reducer already gathered every finding.", tone: "ok" }
          ]
        },
        { // Limits you set, not the model
          focus: [
            { id: "budget", t: "A cap per item, a step limit and at most four reads at a time." },
            { id: "odette", t: "Each limit sends the odd case to a person." }
          ],
          beats: [
            { k: "Submission", note: "A picture book that also wants an art read." },
            { k: "Cap", code: "MAX_REVIEWS = 3", note: "More than three specialist reads is unusual." },
            { k: "Waits for Odette", note: "Unusual work goes to a person, not to more workers.", tone: "wait",
              hold: { who: "Odette, managing editor", why: "More than three specialist reads goes to Odette." } }
          ]
        },
        { // Retries that don't repeat what already happened
          focus: [{ id: "elec", t: "A retry reruns the whole step: retry the read, and give the email its own step so it goes once." }],
          beats: []
        },
        { // What one submission costs, and a budget
          focus: [{ id: "budget", t: "Tokens per submission add up in the state. Over budget, the item goes to Odette." }],
          beats: []
        },
        { // Now on your project
          focus: [
            { id: "fan", t: "Fan out what can run side by side." },
            { id: "budget", t: "With limits your client sets." }
          ],
          beats: []
        }
      ]
    },
    w4d4: {
      lanes: ["lead", "helper", "files", "approve", "hold", "odette", "ckpt", "reviews", "trace"],
      chapters: [
        { // Deep Agents: a lead that hands reading to a helper
          focus: [{ id: "helper", t: "A nested agent: it decides which notes to read. A tool that makes one model call is not one." }],
          beats: [
            { k: "Deep Agent lead", note: "Odette wants a rush report every evening, in one file." },
            { k: "notes-reader", code: "task", note: "Reads the notes in its own context." },
            { k: "Two lines back", note: "None of the raw note text reaches the lead's messages." },
            { k: "write_file", code: "/rush_report.md", tone: "ok" }
          ]
        },
        { // A graph, a Deep Agent, or both
          focus: [
            { id: "lead", t: "A Deep Agent where the client signs the outcome." },
            { id: "hold", t: "A graph where the client signs the rules." }
          ],
          beats: []
        },
        { // A hold that stays a hold
          focus: [{ id: "hold", t: "The hold lives in your own table, with who set it and why." }],
          beats: [
            { k: "Hold table", note: "BW-S-3107, the band memoir: Odette holds it while the author revises chapters.", ids: ["BW-S-3107"] },
            { k: "Waits for Odette", note: "A resume from anyone else pauses again.", tone: "wait",
              hold: { who: "Odette, managing editor", why: "Only the person who set the hold can release it." } },
            { k: "release", note: "Checks the person, removes the hold, resumes with the same thread_id." },
            { k: "Reads start", note: "Nothing was read until Odette released it.", tone: "ok" }
          ]
        },
        { // Pick up where a crash left off
          focus: [{ id: "ckpt", t: "After a crash, the finished branches are saved." }],
          beats: [
            { k: "Checkpointer", code: "fan.get_state(c3)", note: "Owed: one task, the fact-check read." },
            { k: "Resume", code: "fan.invoke(None, c3)", note: "Only fact-check runs again; no second email.", tone: "ok" }
          ]
        },
        { // See the whole run in LangSmith
          focus: [{ id: "trace", t: "One trace per run: every agent, model call and tool call, nested in order." }],
          beats: [
            { k: "Three readers", note: "Each agent has a name, and every run carries BW-S-3107, the band memoir.", ids: ["BW-S-3107"] },
            { k: "LangSmith trace", code: "rush-review", note: "Follow the errors down to the lowest one; compare the readers' tokens." },
            { k: "Odette approves", note: "A second, short trace on the same thread_id. The Threads tab shows both as one submission.", tone: "ok" }
          ]
        },
        { // Now on your project
          focus: [
            { id: "lead", t: "Pick a graph or a Deep Agent for each job." },
            { id: "hold", t: "Give every hold an owner." },
            { id: "ckpt", t: "Crash one branch on purpose, and resume." },
            { id: "trace", t: "Connect LangSmith and find two things in one trace." }
          ],
          beats: []
        }
      ]
    },
    w4d5: {
      lanes: ["tests", "graph", "nomodel", "person", "design", "pr", "codex", "readout"],
      chapters: [
        { // Test the route, not just the answer
          focus: [{ id: "tests", t: "Name each test after the promise, so Odette can read the list." }],
          beats: [
            { k: "Route test", code: "nodes_run(app)", note: "stream_mode=\"updates\" lists the nodes that ran." },
            { k: "Your graph", note: "BW-S-3120, the family cookbook, is held.", ids: ["BW-S-3120"] },
            { k: "Assert", code: "assert \"review\" not in nodes_run(app)", note: "A held submission is never read.", tone: "ok" }
          ]
        },
        { // A run with no model
          focus: [{ id: "nomodel", t: "The fallback is a client decision: queue it for a person, not guess." }],
          beats: [
            { k: "Your graph", code: "NO_MODEL=1", note: "The whole graph runs." },
            { k: "No-model path", code: "return \"queued for a person\"", note: "Same shape, no provider call." },
            { k: "Queued for a person", note: "Routes, caps and holds still work, because they're code.", tone: "wait",
              hold: { who: "a person", why: "With no model, the judgment queues for a person." } }
          ]
        },
        { // Defend the design
          focus: [{ id: "design", t: "Each choice: the client fact behind it, what you ruled out, what it costs, and the guard." }],
          beats: []
        },
        { // Hand it in, and what's next
          focus: [
            { id: "pr", t: "Answer every comment with a fix and its commit, or a reason." },
            { id: "codex", t: "Codex runs a final adversarial review, and your trainer reviews it too." }
          ],
          beats: [
            { k: "Design part", note: "Your defense lines, one per choice." },
            { k: "Pull request", note: "To your fork's main branch." },
            { k: "Review", note: "Codex and your trainer review it.", tone: "ok" }
          ]
        },
        { // Now on your project
          focus: [
            { id: "tests", t: "Route tests and a run with no model." },
            { id: "design", t: "A defense line for each choice." }
          ],
          beats: []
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
