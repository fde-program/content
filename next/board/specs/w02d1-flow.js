/* Week 2’s flow for one day, on the made-up practice client, Thistlemere Nursery. */
export default {
 "id": "w02d1-flow",
 "title": "Day 1: from a sheet to an answer",
 "lanes": [
  {
   "id": "memory",
   "label": "Records",
   "z": -2.8
  },
  {
   "id": "run",
   "label": "The run",
   "z": 0
  },
  {
   "id": "act",
   "label": "What people see",
   "z": 5.2
  }
 ],
 "nodes": [
  {
   "id": "docs",
   "col": 0,
   "kind": "doc",
   "name": "Care sheets",
   "lane": "memory",
   "parts": [
    "In use",
    "Old issues"
   ],
   "does": "What the nursery has written down, under Latin names.",
   "fails": "Old issues sit beside new ones, and both look right.",
   "scenarios": [
    "happy",
    "cut"
   ]
  },
  {
   "id": "cut",
   "col": 1.2,
   "kind": "service",
   "name": "Cut into pieces",
   "lane": "memory",
   "parts": [
    "Whole sections",
    "Title added"
   ],
   "does": "Cuts at the headings and labels each piece.",
   "fails": "Cut in the wrong place and a warning gets left behind.",
   "scenarios": [
    "happy",
    "cut"
   ]
  },
  {
   "id": "store",
   "col": 2.5,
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
    "happy"
   ]
  },
  {
   "id": "ask",
   "col": 1.2,
   "kind": "person",
   "name": "Imelda asks",
   "lane": "run",
   "size": "s",
   "does": "Runs the advice desk at Thistlemere Nursery, a made-up grower. She types what the caller says.",
   "fails": "She has someone on the phone. A wrong page costs more than no page.",
   "scenarios": [
    "happy",
    "cut"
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
    "cut"
   ]
  }
 ],
 "edges": [
  {
   "from": "docs",
   "to": "cut"
  },
  {
   "from": "cut",
   "to": "store"
  },
  {
   "from": "ask",
   "to": "store"
  },
  {
   "from": "store",
   "to": "answer"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: whole sections go in",
   "blurb": "The treatment and its warning travel together.",
   "variants": [
    {
     "id": "happy",
     "name": "Cut at the headings",
     "steps": [
      {
       "run": "docs",
       "note": "7 sheets",
       "log": "TM-S-44, the iron sheet, is one of them",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "docs>cut"
      },
      {
       "pass": "cut",
       "note": "11 pieces",
       "log": "One section to a piece, each with its title",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "cut>store"
      },
      {
       "pass": "store",
       "note": "saved with labels",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "run": "ask",
       "note": "how do I treat it?",
       "log": "How do I treat a plant that's short of iron?"
      },
      {
       "go": "ask>store"
      },
      {
       "pass": "store",
       "note": "Treatment",
       "log": "Returns the whole Treatment section",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "store>answer"
      },
      {
       "pass": "answer",
       "note": "with the warning",
       "log": "Water in iron, and never on dry roots",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "She can read it out",
       "text": "The answer has both halves, because the piece did."
      }
     ]
    }
   ]
  },
  {
   "id": "cut",
   "name": "Advanced, optional: cut in the wrong place",
   "blurb": "The answer is true and still does harm.",
   "variants": [
    {
     "id": "cut",
     "name": "Every 220 characters",
     "steps": [
      {
       "run": "docs",
       "note": "same sheet",
       "log": "TM-S-44, the iron sheet"
      },
      {
       "go": "docs>cut"
      },
      {
       "fail": "cut",
       "note": "mid-sentence",
       "log": "The cut falls in the middle of the treatment line",
       "open": true,
       "parts": [
        "fail",
        "idle"
       ]
      },
      {
       "go": "cut>store"
      },
      {
       "run": "ask",
       "note": "how do I treat it?",
       "log": "The same question"
      },
      {
       "go": "ask>store"
      },
      {
       "go": "store>answer"
      },
      {
       "fail": "answer",
       "note": "no warning",
       "log": "Gives the treatment and leaves out the warning about dry roots",
       "open": true,
       "parts": [
        "fail",
        "pass"
       ]
      },
      {
       "decide": "cut",
       "question": "What do you change?",
       "options": [
        "The prompt",
        "Where you cut"
       ],
       "pick": 1,
       "log": "The warning was left behind in the next piece"
      },
      {
       "recover": "cut",
       "note": "at the headings",
       "log": "The section stays in one piece, so the warning comes with it",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "warn",
       "title": "Read your pieces",
       "text": "A bad cut looks fine until someone acts on it."
      }
     ]
    }
   ]
  }
 ]
};
