/* Week 2’s flow for one day, on the made-up practice client, Thistlemere Nursery. */
export default {
 "id": "w02d5-flow",
 "title": "Day 5: whose prices are these?",
 "lanes": [
  {
   "id": "run",
   "label": "The run",
   "z": 0
  },
  {
   "id": "guard",
   "label": "Checks and people",
   "z": 2.8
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
   "id": "who",
   "col": 0,
   "kind": "person",
   "name": "Signed-in customer",
   "lane": "run",
   "size": "s",
   "does": "The account someone signed in with.",
   "fails": "A name typed in a box proves nothing.",
   "scenarios": [
    "happy",
    "leak"
   ]
  },
  {
   "id": "rule",
   "col": 1.3,
   "kind": "check",
   "name": "Access rule",
   "lane": "guard",
   "parts": [
    "By meaning",
    "By word"
   ],
   "does": "Goes into every search, so other customers' pieces are never found.",
   "fails": "Protect one search and forget the other, and it leaks.",
   "scenarios": [
    "happy",
    "leak"
   ]
  },
  {
   "id": "store",
   "col": 2.6,
   "kind": "vector",
   "name": "Store",
   "lane": "memory",
   "parts": [
    "Numbers",
    "Text",
    "Labels"
   ],
   "does": "Keeps each piece with its labels, and with numbers that stand for its meaning.",
   "fails": "It always returns something, even when nothing fits.",
   "scenarios": [
    "happy",
    "leak"
   ]
  },
  {
   "id": "test",
   "col": 1.3,
   "kind": "check",
   "name": "Test that tries to break it",
   "lane": "evidence",
   "size": "s",
   "does": "Asks for another customer's prices and expects none.",
   "fails": "Without it, the next edit can remove the rule and nobody knows.",
   "scenarios": [
    "happy",
    "leak"
   ]
  },
  {
   "id": "pr",
   "col": 3.8,
   "kind": "pr",
   "name": "Pull request",
   "lane": "evidence",
   "size": "s",
   "does": "To your fork's main by noon, with the before, the after and the misses.",
   "fails": "Leave the misses out and the reviewer finds them first.",
   "scenarios": [
    "happy"
   ]
  }
 ],
 "edges": [
  {
   "from": "who",
   "to": "rule"
  },
  {
   "from": "rule",
   "to": "store"
  },
  {
   "from": "test",
   "to": "rule"
  },
  {
   "from": "store",
   "to": "pr"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: the rule holds",
   "blurb": "The wrong page is never found.",
   "variants": [
    {
     "id": "happy",
     "name": "Marlpit asks",
     "steps": [
      {
       "run": "who",
       "note": "Marlpit",
       "log": "A customer called Marlpit asks what Fernleigh pays"
      },
      {
       "go": "who>rule"
      },
      {
       "pass": "rule",
       "note": "in both searches",
       "log": "The shared sheets, plus Marlpit's own prices",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "rule>store"
      },
      {
       "pass": "store",
       "note": "none of Fernleigh's",
       "log": "TM-A-07, Fernleigh’s prices, isn't in the results",
       "open": true,
       "parts": [
        "idle",
        "pass",
        "pass"
       ]
      },
      {
       "run": "test",
       "note": "tries to break it",
       "log": "Asks for every result it can get, through both searches"
      },
      {
       "go": "test>rule"
      },
      {
       "pass": "rule",
       "note": "still holds",
       "log": "Only Fernleigh sees Fernleigh's prices",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "rule>store"
      },
      {
       "go": "store>pr"
      },
      {
       "pass": "pr",
       "note": "noon",
       "log": "Shows the test, and says what still misses"
      },
      {
       "end": "ok",
       "title": "Tested, not promised",
       "text": "The test runs on every push from now on."
      }
     ]
    }
   ]
  },
  {
   "id": "leak",
   "name": "Advanced, optional: one search was forgotten",
   "blurb": "Half a rule is a leak.",
   "variants": [
    {
     "id": "leak",
     "name": "The word search",
     "steps": [
      {
       "run": "who",
       "note": "Marlpit",
       "log": "The same question"
      },
      {
       "go": "who>rule"
      },
      {
       "fail": "rule",
       "note": "one of two",
       "log": "The search by meaning has the rule. The search by word doesn't",
       "open": true,
       "parts": [
        "pass",
        "fail"
       ]
      },
      {
       "go": "rule>store"
      },
      {
       "fail": "store",
       "note": "prices found",
       "log": "TM-A-07, Fernleigh’s prices, comes first, because the name matches",
       "open": true,
       "parts": [
        "idle",
        "fail",
        "fail"
       ]
      },
      {
       "decide": "rule",
       "question": "What stops it?",
       "options": [
        "Tell the model to keep it quiet",
        "Put the rule in every search"
       ],
       "pick": 1,
       "log": "Once it's found, the model has already read it"
      },
      {
       "recover": "rule",
       "note": "both",
       "log": "One function makes the rule, and both searches use it",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "pass": "test",
       "note": "none found",
       "log": "The test asks both searches again. None of Fernleigh's prices come back"
      },
      {
       "end": "warn",
       "title": "Count the ways in",
       "text": "Each new search needs the rule and the test."
      }
     ]
    }
   ]
  }
 ]
};
