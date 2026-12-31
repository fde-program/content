/* Week 2’s flow for one day, on the made-up practice client, Thistlemere Nursery. */
export default {
 "id": "w02d2-flow",
 "title": "Day 2: the caller's words",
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
  },
  {
   "id": "act",
   "label": "What people see",
   "z": 5.2
  }
 ],
 "nodes": [
  {
   "id": "ask",
   "col": 0,
   "kind": "person",
   "name": "Imelda asks",
   "lane": "run",
   "size": "s",
   "does": "Runs the advice desk at Thistlemere Nursery, a made-up grower. She types what the caller says.",
   "fails": "She has someone on the phone. A wrong page costs more than no page.",
   "scenarios": [
    "happy",
    "old"
   ]
  },
  {
   "id": "meaning",
   "col": 1.2,
   "kind": "service",
   "name": "Search by meaning",
   "lane": "run",
   "does": "Finds pieces about the same thing, whatever words they use.",
   "fails": "Two product codes look alike to it.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "store",
   "col": 1.2,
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
    "old"
   ]
  },
  {
   "id": "label",
   "col": 2.6,
   "kind": "check",
   "name": "In use?",
   "lane": "guard",
   "parts": [
    "Current issue",
    "Old issue"
   ],
   "does": "A label on every piece. The search reads only pieces marked as in use.",
   "fails": "Leave it out and an old page wins on wording.",
   "scenarios": [
    "happy",
    "old"
   ]
  },
  {
   "id": "answer",
   "col": 3.8,
   "kind": "doc",
   "name": "What she sees",
   "lane": "act",
   "parts": [
    "The answer",
    "Sheet and line"
   ],
   "does": "An answer with the line it rests on, or a plain “nothing on that”.",
   "fails": "Without the line, she has to search again to be sure.",
   "scenarios": [
    "happy",
    "old"
   ]
  }
 ],
 "edges": [
  {
   "from": "ask",
   "to": "meaning"
  },
  {
   "from": "meaning",
   "to": "store"
  },
  {
   "from": "store",
   "to": "label"
  },
  {
   "from": "label",
   "to": "answer"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: no word in common",
   "blurb": "“Yellow leaves” finds “chlorosis”.",
   "variants": [
    {
     "id": "happy",
     "name": "Yellow leaves",
     "steps": [
      {
       "run": "ask",
       "note": "yellow leaves",
       "log": "“My snowball bush has yellow leaves with green veins”"
      },
      {
       "go": "ask>meaning"
      },
      {
       "pass": "meaning",
       "note": "turned into numbers",
       "log": "The question becomes numbers. Similar meanings get similar numbers"
      },
      {
       "go": "meaning>store"
      },
      {
       "pass": "store",
       "note": "3 closest",
       "log": "TM-S-44, the iron sheet, comes first",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "store>label"
      },
      {
       "pass": "label",
       "note": "in use",
       "log": "The search only looked at sheets in use",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "label>answer"
      },
      {
       "pass": "answer",
       "note": "the right sheet",
       "log": "The iron sheet. Its word for yellow leaves is chlorosis",
       "open": true,
       "parts": [
        "idle",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "She didn't need the Latin",
       "text": "The sheet never says yellow."
      }
     ]
    }
   ]
  },
  {
   "id": "old",
   "name": "Advanced, optional: the old issue is just as close",
   "blurb": "Two sheets, two opposite answers.",
   "variants": [
    {
     "id": "old",
     "name": "Autumn or winter",
     "steps": [
      {
       "run": "ask",
       "note": "when do I trim?",
       "log": "“When do I trim a snowball bush, autumn or winter?”"
      },
      {
       "go": "ask>meaning"
      },
      {
       "go": "meaning>store"
      },
      {
       "fail": "store",
       "note": "both issues",
       "log": "A snowball bush is a hydrangea. TM-S-31, the hydrangea sheet, says late winter. TM-S-12, the old hydrangea sheet, says autumn",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "idle"
       ]
      },
      {
       "go": "store>label"
      },
      {
       "decide": "label",
       "question": "How do you choose?",
       "options": [
        "Ask the model to prefer the newer one",
        "Keep old issues out of the search"
       ],
       "pick": 1,
       "log": "Whether a sheet is in use is a fact. Put it in a label"
      },
      {
       "recover": "label",
       "note": "old one skipped",
       "log": "The search itself now skips every sheet marked as old",
       "open": true,
       "parts": [
        "pass",
        "fail"
       ]
      },
      {
       "go": "label>answer"
      },
      {
       "pass": "answer",
       "note": "late winter",
       "log": "From the sheet in use, and nothing else",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "warn",
       "title": "Close isn't the same as current",
       "text": "Meaning can't see a date."
      }
     ]
    }
   ]
  }
 ]
};
