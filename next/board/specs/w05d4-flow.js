/* Week 5’s flow for one day, on the made-up practice client, Harrowmere Valley Rail. */
export default {
 "id": "w05d4-flow",
 "title": "Day 4: an agent with new places to look",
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
   "id": "guard",
   "label": "Checks and people",
   "z": 2.8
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
    "down"
   ]
  },
  {
   "id": "agent",
   "col": 1.2,
   "kind": "llm",
   "name": "Parts desk agent",
   "lane": "run",
   "parts": [
    "Picks a tool",
    "Writes the answer"
   ],
   "does": "Chooses which lookup to call and explains the result. It never writes the query and never approves a swap.",
   "fails": "Give it an open query tool and the query changes every time.",
   "scenarios": [
    "happy",
    "down"
   ]
  },
  {
   "id": "tool",
   "col": 2.6,
   "kind": "service",
   "name": "swap_options",
   "lane": "run",
   "parts": [
    "Fixed query",
    "Status"
   ],
   "does": "A read-only tool with a two-second limit. It returns checked, not on record, or not checked.",
   "fails": "Return an empty list on an error and the agent says nothing fits.",
   "scenarios": [
    "happy",
    "down"
   ]
  },
  {
   "id": "past",
   "col": 2.6,
   "kind": "service",
   "name": "past_repairs",
   "lane": "memory",
   "parts": [
    "Repair",
    "Rule in force?"
   ],
   "does": "Earlier repairs of this part or anything it sits in, each with its rule.",
   "fails": "Sort by date alone and a repair under a replaced rule comes back first.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "graph",
   "col": 3.9,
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
    "down"
   ]
  },
  {
   "id": "person",
   "col": 1.4,
   "kind": "person",
   "name": "Shop lead decides",
   "lane": "guard",
   "size": "s",
   "does": "Approves a swap, orders a part or holds the train. Only a person makes this call.",
   "fails": "A past repair isn't permission to repeat it.",
   "scenarios": [
    "happy"
   ]
  }
 ],
 "edges": [
  {
   "from": "ask",
   "to": "agent"
  },
  {
   "from": "agent",
   "to": "tool"
  },
  {
   "from": "agent",
   "to": "past"
  },
  {
   "from": "tool",
   "to": "graph"
  },
  {
   "from": "past",
   "to": "graph"
  },
  {
   "from": "agent",
   "to": "person"
  },
  {
   "from": "tool",
   "to": "agent",
   "hidden": true
  },
  {
   "from": "past",
   "to": "agent",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: two lookups, one answer, a person decides",
   "blurb": "What fits, and what was done last time.",
   "variants": [
    {
     "id": "happy",
     "name": "Checked",
     "steps": [
      {
       "run": "ask",
       "note": "what fits?",
       "log": "HV-P-410, the door-closed switch, failed on HV-T-14, Saltway 14. What can we fit, and what did we do before?"
      },
      {
       "go": "ask>agent"
      },
      {
       "pass": "agent",
       "note": "two lookups",
       "log": "Picks two lookups: what fits, and past repairs",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "agent>tool"
      },
      {
       "go": "tool>graph"
      },
      {
       "pass": "graph",
       "note": "both lookups",
       "log": ""
      },
      {
       "pass": "tool",
       "note": "checked",
       "log": "HV-P-210, the door operator, fits. HV-P-335, the older control board, has a buzzer inside, and this train's brand bans buzzers",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "tool>agent"
      },
      {
       "go": "agent>past"
      },
      {
       "pass": "past",
       "note": "2 found",
       "log": "HV-D-0316, the October repair, follows today's rule. HV-D-0192, the August repair, used a rule since replaced",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "past>agent"
      },
      {
       "pass": "agent",
       "note": "answer",
       "log": "Gives the part, the route and both repairs, and marks the old one",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "agent>person"
      },
      {
       "pass": "person",
       "note": "approves it",
       "log": "The shop lead approves the swap"
      },
      {
       "end": "ok",
       "title": "The agent looked, a person chose",
       "text": "The model picked the tools and never wrote a query. The boarding step isn't on this train."
      }
     ]
    }
   ]
  },
  {
   "id": "down",
   "name": "Advanced, optional: Neo4j is switched off",
   "blurb": "Couldn't look isn't the same as nothing found.",
   "variants": [
    {
     "id": "down",
     "name": "Not checked",
     "steps": [
      {
       "run": "ask",
       "note": "what fits?",
       "log": "Same question, with the graph down for an update"
      },
      {
       "go": "ask>agent"
      },
      {
       "go": "agent>tool"
      },
      {
       "go": "tool>graph"
      },
      {
       "fail": "graph",
       "note": "switched off",
       "log": "swap_options asks Neo4j, the graph database, and gets no answer back"
      },
      {
       "decide": "tool",
       "question": "What should the tool return?",
       "options": [
        "An empty list",
        "A status that says not checked"
       ],
       "pick": 1,
       "log": "not checked: the graph is unavailable"
      },
      {
       "go": "tool>agent"
      },
      {
       "recover": "agent",
       "note": "says so",
       "log": "I couldn't check what fits. Use the paper list for now",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "agent>person"
      },
      {
       "end": "warn",
       "title": "An honest gap",
       "text": "With an empty list, the agent could have said nothing fits."
      }
     ]
    }
   ]
  }
 ]
};
