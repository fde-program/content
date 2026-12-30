/* Week 5’s flow for one day, on the made-up practice client, Harrowmere Valley Rail. */
export default {
 "id": "w05d1-flow",
 "title": "Day 1: sort the question, then answer it",
 "lanes": [
  {
   "id": "run",
   "label": "The run",
   "z": 0
  },
  {
   "id": "memory",
   "label": "Records",
   "z": -2.8
  },
  {
   "id": "act",
   "label": "Repair shop",
   "z": 5.2
  }
 ],
 "nodes": [
  {
   "id": "ask",
   "col": 0,
   "kind": "person",
   "name": "Mechanic asks",
   "lane": "run",
   "size": "s",
   "does": "Someone beside a train with a fault. The running example is HV-T-14, Saltway 14, with HV-F-08, the door light stays on. Made up, like all of Harrowmere.",
   "fails": "They say what they see. They rarely know the part number, and never how many steps away the answer is.",
   "scenarios": [
    "happy",
    "short"
   ]
  },
  {
   "id": "sort",
   "col": 1.2,
   "kind": "router",
   "name": "Sort the question",
   "lane": "run",
   "parts": [
    "SQL",
    "Search",
    "Graph"
   ],
   "does": "Picks the simplest thing that answers the question: a filter or count is SQL, a passage is search, a route over many kinds of link is a graph.",
   "fails": "Send everything to the graph and you use a second database to count rows.",
   "scenarios": [
    "happy",
    "short"
   ]
  },
  {
   "id": "sql",
   "col": 2.6,
   "kind": "db",
   "name": "Main database",
   "lane": "memory",
   "does": "Parts, stock and trains. The source everything else is copied from.",
   "fails": "A fixed join looks exactly as far as you wrote it.",
   "scenarios": [
    "short"
   ]
  },
  {
   "id": "graph",
   "col": 2.6,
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
    "happy"
   ]
  },
  {
   "id": "trail",
   "col": 4,
   "kind": "doc",
   "name": "Answer with its route",
   "lane": "act",
   "parts": [
    "Parts",
    "Every step between"
   ],
   "does": "What was found and each step on the way, so a person can check it.",
   "fails": "A bare list gives the mechanic nothing to check.",
   "scenarios": [
    "happy",
    "short"
   ]
  }
 ],
 "edges": [
  {
   "from": "ask",
   "to": "sort"
  },
  {
   "from": "sort",
   "to": "sql"
  },
  {
   "from": "sort",
   "to": "graph"
  },
  {
   "from": "graph",
   "to": "trail"
  },
  {
   "from": "sql",
   "to": "trail"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: an unknown number of steps",
   "blurb": "The mechanic needs the route, so the graph answers.",
   "variants": [
    {
     "id": "happy",
     "name": "Path",
     "steps": [
      {
       "run": "ask",
       "note": "what has it inside?",
       "log": "None left of HV-P-410, the door-closed switch. What on the shelf has one inside it?"
      },
      {
       "go": "ask>sort"
      },
      {
       "pass": "sort",
       "note": "graph",
       "log": "Nobody can say how many steps up to look, and the steps are the answer",
       "open": true,
       "parts": [
        "idle",
        "idle",
        "pass"
       ]
      },
      {
       "go": "sort>graph"
      },
      {
       "pass": "graph",
       "note": "up to 8 steps",
       "log": "Two ways up. Switch, control board, door operator. And switch, boarding step",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "graph>trail"
      },
      {
       "pass": "trail",
       "note": "2 units",
       "log": "HV-P-210, the door operator, and HV-P-510, the boarding step. The control board is out of stock too",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "Both units, with the route",
       "text": "Whether they fit this train is Thursday's question."
      }
     ]
    }
   ]
  },
  {
   "id": "short",
   "name": "Advanced, optional: a join that stops one step early",
   "blurb": "The answer looks complete and isn't.",
   "variants": [
    {
     "id": "short",
     "name": "Fixed join",
     "steps": [
      {
       "run": "ask",
       "note": "what has it inside?",
       "log": "The same question about HV-P-410, the door-closed switch"
      },
      {
       "go": "ask>sort"
      },
      {
       "pass": "sort",
       "note": "SQL",
       "log": "Sent to a query with one join, so it looks one step up",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "sort>sql"
      },
      {
       "fail": "sql",
       "note": "1 unit",
       "log": "Finds HV-P-510, the boarding step. HV-P-210, the door operator, is two steps up and never shows"
      },
      {
       "go": "sql>trail"
      },
      {
       "fail": "trail",
       "note": "short by one",
       "log": "",
       "open": true,
       "parts": [
        "fail",
        "fail"
       ]
      },
      {
       "decide": "trail",
       "question": "What do you try next?",
       "options": [
        "Add one more join",
        "Keep going up, to a limit"
       ],
       "pick": 1,
       "log": "Follow up to eight steps, and show the route"
      },
      {
       "end": "warn",
       "title": "Nothing said it was incomplete",
       "text": "A fixed number of joins is a guess when the depth isn't known."
      }
     ]
    }
   ]
  }
 ]
};
