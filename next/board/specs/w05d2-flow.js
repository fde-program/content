/* Week 5’s flow for one day, on the made-up practice client, Harrowmere Valley Rail. */
export default {
 "id": "w05d2-flow",
 "title": "Day 2: load it twice, keep the gaps honest",
 "lanes": [
  {
   "id": "act",
   "label": "Repair shop",
   "z": 5.2
  },
  {
   "id": "guard",
   "label": "Checks and people",
   "z": 2.8
  },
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
   "id": "evidence",
   "label": "Proof it works",
   "z": -5.4
  }
 ],
 "nodes": [
  {
   "id": "list",
   "col": 0,
   "kind": "doc",
   "name": "Parts list",
   "lane": "act",
   "size": "s",
   "does": "The maker's own list. A row says what each part sits in, TBD when nobody knew, or nothing for a top unit.",
   "fails": "TBD looks like an ordinary value.",
   "scenarios": [
    "happy",
    "hub"
   ]
  },
  {
   "id": "gate",
   "col": 1.2,
   "kind": "check",
   "name": "Check the rows",
   "lane": "guard",
   "parts": [
    "Placeholders",
    "Missing units"
   ],
   "does": "Finds placeholder values and units that aren't on the list, before anything loads.",
   "fails": "Skip it and a placeholder becomes a hub that links strangers.",
   "scenarios": [
    "happy",
    "hub"
   ]
  },
  {
   "id": "rule",
   "col": 2.6,
   "kind": "lock",
   "name": "Uniqueness rule",
   "lane": "guard",
   "size": "s",
   "does": "One id, one node. A second copy is refused.",
   "fails": "Without it, a MERGE on a changing stock count quietly makes a copy.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "load",
   "col": 2,
   "kind": "router",
   "name": "Load",
   "lane": "run",
   "parts": [
    "Nodes",
    "Links"
   ],
   "does": "MERGE on the id, SET the rest, draw a link only when both ends are known.",
   "fails": "Put a changing value inside MERGE and every run can add copies.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "graph",
   "col": 3.4,
   "kind": "db",
   "name": "Neo4j",
   "lane": "memory",
   "parts": [
    "Things",
    "Links"
   ],
   "does": "The graph database. Parts, pages, builds, rules and repairs, with links that have a type and a direction. A second copy, loaded from the source.",
   "fails": "It answers from what was loaded. A part nobody listed isn't there.",
   "scenarios": [
    "happy",
    "hub"
   ]
  },
  {
   "id": "count",
   "col": 3.4,
   "kind": "check",
   "name": "Load again, compare",
   "lane": "evidence",
   "size": "s",
   "does": "Runs the same load twice. The counts must match.",
   "fails": "A growing count means copies.",
   "scenarios": [
    "happy"
   ]
  }
 ],
 "edges": [
  {
   "from": "list",
   "to": "gate"
  },
  {
   "from": "gate",
   "to": "load"
  },
  {
   "from": "load",
   "to": "graph"
  },
  {
   "from": "graph",
   "to": "count"
  },
  {
   "from": "rule",
   "to": "load"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: a load that can run every night",
   "blurb": "Check the rows, load, load again.",
   "variants": [
    {
     "id": "happy",
     "name": "Twice",
     "steps": [
      {
       "run": "list",
       "note": "7 rows",
       "log": "Seven parts. Three say TBD, and the side door's place is blank"
      },
      {
       "go": "list>gate"
      },
      {
       "pass": "gate",
       "note": "3 gaps",
       "log": "TBD means nobody knew, so it's kept as a gap. Blank means a top unit",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "gate>load"
      },
      {
       "pass": "rule",
       "note": "one id, one node",
       "log": "Set before the load, so a second copy of a part is refused"
      },
      {
       "go": "rule>load"
      },
      {
       "pass": "load",
       "note": "MERGE on id",
       "log": "MERGE updates what's there and adds what isn't: 7 nodes, 3 real links",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "load>graph"
      },
      {
       "pass": "graph",
       "note": "7 and 3",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "graph>count"
      },
      {
       "pass": "count",
       "note": "same again",
       "log": "The second load leaves 7 nodes and 3 links"
      },
      {
       "end": "ok",
       "title": "Safe to run again",
       "text": "HV-P-601, the cab heater, says its place isn't on record and links to nothing."
      }
     ]
    }
   ]
  },
  {
   "id": "hub",
   "name": "Advanced, optional: a placeholder becomes a hub",
   "blurb": "One odd value links three strangers.",
   "variants": [
    {
     "id": "hub",
     "name": "TBD",
     "steps": [
      {
       "run": "list",
       "note": "7 rows",
       "log": "The same list, loaded without checking the rows"
      },
      {
       "go": "list>gate"
      },
      {
       "fail": "gate",
       "note": "skipped",
       "log": "Nobody looked for placeholders",
       "open": true,
       "parts": [
        "fail",
        "idle"
       ]
      },
      {
       "go": "gate>load"
      },
      {
       "go": "load>graph"
      },
      {
       "fail": "graph",
       "note": "TBD",
       "log": "TBD is now a part that contains three others",
       "open": true,
       "parts": [
        "fail",
        "fail"
       ]
      },
      {
       "decide": "gate",
       "question": "What fixes it?",
       "options": [
        "Delete the TBD node after each load",
        "Keep the gap as a property and draw no link"
       ],
       "pick": 1,
       "log": "Skip the link, set place_known to false"
      },
      {
       "recover": "graph",
       "note": "no false link",
       "log": "Loaded fresh, there's no TBD part. HV-P-601, the cab heater, links to nothing",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "warn",
       "title": "A gap is an answer too",
       "text": "'We don't know where it sits' is true. 'They sit together' wasn't."
      }
     ]
    }
   ]
  }
 ]
};
