/* w04d5-flow.js: Week 4 Day 5’s flow on the made-up practice client, Bramblewick Press. */
export default {
 "id": "w04d5-flow",
 "title": "Day 5: proof and a defense",
 "lanes": [
  {
   "id": "evidence",
   "label": "Proof it works",
   "z": -5.4
  },
  {
   "id": "run",
   "label": "The run",
   "z": 0
  },
  {
   "id": "guard",
   "label": "Checks and people",
   "z": 2.8
  }
 ],
 "nodes": [
  {
   "id": "tests",
   "col": 0,
   "kind": "check",
   "name": "Route tests",
   "lane": "evidence",
   "parts": [
    "Nodes that ran",
    "Final answer"
   ],
   "does": "Stream with stream_mode=\"updates\" and assert on the nodes that ran.",
   "fails": "A test of the final answer passes while the route was wrong.",
   "scenarios": [
    "happy",
    "bug"
   ]
  },
  {
   "id": "graph",
   "col": 1,
   "kind": "router",
   "name": "Your graph",
   "lane": "run",
   "parts": [
    "Returned",
    "Held",
    "Reads",
    "Odette"
   ],
   "does": "The week's graph, with a no-model path in each model step.",
   "fails": "One wrong edge sends held submissions on to be read.",
   "scenarios": [
    "happy",
    "bug"
   ]
  },
  {
   "id": "nomodel",
   "col": 2,
   "kind": "flag",
   "name": "No-model path",
   "lane": "guard",
   "size": "s",
   "does": "NO_MODEL=1 returns the same shape with no provider call: queued for a person.",
   "fails": "Without it, tests call the model and an outage stops the whole graph.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "pr",
   "col": 3,
   "kind": "pr",
   "name": "Pull request",
   "lane": "evidence",
   "parts": [
    "Design",
    "Tests",
    "Not done"
   ],
   "does": "To your fork's main, with a Design part: one defense line per choice.",
   "fails": "A design with no client fact behind a choice is hard to defend.",
   "scenarios": [
    "happy"
   ]
  }
 ],
 "edges": [
  {
   "from": "tests",
   "to": "graph"
  },
  {
   "from": "graph",
   "to": "nomodel"
  },
  {
   "from": "graph",
   "to": "pr"
  },
  {
   "from": "graph",
   "to": "tests",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: route tests and a no-model run pass",
   "blurb": "Test the nodes that ran, with no model.",
   "variants": [
    {
     "id": "happy",
     "name": "Green",
     "steps": [
      {
       "run": "tests",
       "note": "3 promises",
       "log": "No form: goes back. Held: never read. Four reads, over the cap of three: to a person",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "tests>graph"
      },
      {
       "pass": "graph",
       "note": "3 submissions",
       "log": "One submission for each promise runs through it",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "idle",
        "pass"
       ]
      },
      {
       "go": "graph>tests"
      },
      {
       "pass": "tests",
       "note": "3 pass",
       "log": "Each test lists the nodes that ran, and all three pass",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "tests>graph"
      },
      {
       "go": "graph>nomodel"
      },
      {
       "pass": "nomodel",
       "note": "queued",
       "log": "NO_MODEL=1 switches the model off. Each finding comes back queued for a person"
      },
      {
       "go": "graph>pr"
      },
      {
       "pass": "pr",
       "note": "Design part",
       "log": "One defense line per choice",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "idle"
       ]
      },
      {
       "end": "ok",
       "title": "Evidence for the defense",
       "text": "Routes proven, the no-model path works, each choice tied to a client fact."
      }
     ]
    }
   ]
  },
  {
   "id": "bug",
   "name": "Advanced, optional: a wrong edge the final answer hides",
   "blurb": "Held submissions go on to be read, and only the route test sees it.",
   "variants": [
    {
     "id": "bug",
     "name": "Caught",
     "steps": [
      {
       "run": "graph",
       "note": "edit",
       "log": "An edit adds an arrow from the hold step to the reading steps",
       "open": true,
       "parts": [
        "idle",
        "fail",
        "idle",
        "idle"
       ]
      },
      {
       "go": "graph>tests"
      },
      {
       "fail": "tests",
       "note": "final answer: green",
       "log": "The final route still says held, so that test passes",
       "open": true,
       "parts": [
        "idle",
        "fail"
       ]
      },
      {
       "pass": "tests",
       "note": "route: red",
       "log": "The list of steps that ran includes a read, so the route test fails",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "decide": "graph",
       "question": "What now?",
       "options": [
        "Remove the arrow and keep the route test",
        "Delete the failing test"
       ],
       "pick": 0,
       "log": "The arrow is wrong, not the test"
      },
      {
       "end": "warn",
       "title": "Test the route",
       "text": "In a multi-agent system, who saw the item is the promise."
      }
     ]
    }
   ]
  }
 ]
};
