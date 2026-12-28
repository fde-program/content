/* Week 5’s flow for one day, on the made-up practice client, Harrowmere Valley Rail. */
export default {
 "id": "w05d5-flow",
 "title": "Day 5: prove it and close it out",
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
   "id": "act",
   "label": "Repair shop",
   "z": 5.2
  }
 ],
 "nodes": [
  {
   "id": "cases",
   "col": 0,
   "kind": "check",
   "name": "Known answers",
   "lane": "evidence",
   "parts": [
    "Found",
    "Empty",
    "Not on record",
    "Off"
   ],
   "does": "Answers worked out by hand from the records, including the empty one and the outage.",
   "fails": "A test that only looks for the right part misses the extra one.",
   "scenarios": [
    "happy",
    "extra"
   ]
  },
  {
   "id": "graph",
   "col": 1.2,
   "kind": "db",
   "name": "Neo4j",
   "lane": "run",
   "parts": [
    "Things",
    "Links"
   ],
   "does": "The graph database. Parts, pages, builds, rules and repairs, with links that have a type and a direction. A second copy, loaded from the source.",
   "fails": "It answers from what was loaded. A part nobody listed isn't there.",
   "scenarios": [
    "happy",
    "extra"
   ]
  },
  {
   "id": "compare",
   "col": 2,
   "kind": "ledger",
   "name": "Confirm it a second way",
   "lane": "evidence",
   "parts": [
    "One-step SQL",
    "Recursive SQL",
    "Graph"
   ],
   "does": "The same cases through SQL written separately. A single join got 1 of 4. Recursive SQL and the graph agree on 4 of 4.",
   "fails": "With only one method, a mistake in your expected answers can pass too.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "pr",
   "col": 3.2,
   "kind": "pr",
   "name": "Pull request",
   "lane": "evidence",
   "size": "s",
   "does": "To your fork's main by noon, saying what isn't done.",
   "fails": "Leave out what isn't done and the reviewer finds it first.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "close",
   "col": 3.6,
   "kind": "doc",
   "name": "Short close-out",
   "lane": "act",
   "parts": [
    "Built",
    "Measured",
    "Still open"
   ],
   "does": "One page the client can forward, with no client records in it.",
   "fails": "An empty 'still open' part means nobody looked.",
   "scenarios": [
    "happy"
   ]
  }
 ],
 "edges": [
  {
   "from": "cases",
   "to": "graph"
  },
  {
   "from": "graph",
   "to": "compare"
  },
  {
   "from": "compare",
   "to": "pr"
  },
  {
   "from": "pr",
   "to": "close"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: exact answers, an honest score, one page",
   "blurb": "The order of the last day.",
   "variants": [
    {
     "id": "happy",
     "name": "Close-out",
     "steps": [
      {
       "run": "cases",
       "note": "5 cases, 1 outage",
       "log": "Five answers worked out by hand, and one run with the graph switched off",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "cases>graph"
      },
      {
       "pass": "graph",
       "note": "all exact",
       "log": "Every answer matches, with nothing missing and nothing extra",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "graph>compare"
      },
      {
       "pass": "compare",
       "note": "same as SQL",
       "log": "On the 4 cases with a known part, one-step SQL gets 1. Recursive SQL, which keeps climbing, and the graph get all 4",
       "open": true,
       "parts": [
        "fail",
        "pass",
        "pass"
       ]
      },
      {
       "go": "compare>pr"
      },
      {
       "pass": "pr",
       "note": "by noon",
       "log": "Says what isn't done"
      },
      {
       "go": "pr>close"
      },
      {
       "pass": "close",
       "note": "one page",
       "log": "Built, measured, still open. No client records",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "It stands without you",
       "text": "Monday is a demo, not a rescue."
      }
     ]
    }
   ]
  },
  {
   "id": "extra",
   "name": "Advanced, optional: a banned board slips past the tests",
   "blurb": "The test looked for the right part and found it.",
   "variants": [
    {
     "id": "extra",
     "name": "Too many",
     "steps": [
      {
       "run": "cases",
       "note": "loose test",
       "log": "Checks only that HV-P-210, the door operator, is in the answer",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle",
        "idle"
       ]
      },
      {
       "go": "cases>graph"
      },
      {
       "fail": "graph",
       "note": "2 parts",
       "log": "After an edit, the buzzer rule no longer looks inside parts, so HV-P-335, the older control board, gets in too",
       "open": true,
       "parts": [
        "pass",
        "fail"
       ]
      },
      {
       "decide": "cases",
       "question": "What should the test compare?",
       "options": [
        "That the right part is there",
        "The whole answer, exactly"
       ],
       "pick": 1,
       "log": "Compare the full set and the status"
      },
      {
       "recover": "cases",
       "note": "fails now",
       "log": "The exact test catches the extra part",
       "open": true,
       "parts": [
        "fail",
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "end": "warn",
       "title": "Graph mistakes often add things",
       "text": "Only an exact test sees an extra."
      }
     ]
    }
   ]
  }
 ]
};
