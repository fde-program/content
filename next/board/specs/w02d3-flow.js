/* Week 2’s flow for one day, on the made-up practice client, Thistlemere Nursery. */
export default {
 "id": "w02d3-flow",
 "title": "Day 3: a code read out loud",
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
    "made"
   ]
  },
  {
   "id": "word",
   "col": 1.2,
   "kind": "service",
   "name": "Search by word",
   "lane": "run",
   "does": "Finds pieces with the same words. A rare word counts for more.",
   "fails": "It misses everything the caller calls by another name.",
   "scenarios": [
    "happy"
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
   "id": "join",
   "col": 2.4,
   "kind": "router",
   "name": "Joined list",
   "lane": "run",
   "does": "Scores each piece by its place in both lists.",
   "fails": "Add the raw scores and one list drowns the other.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "model",
   "col": 3.4,
   "kind": "llm",
   "name": "Model",
   "lane": "run",
   "does": "Answers from the pieces it was sent, and quotes the line it used.",
   "fails": "It can add things the page doesn't say.",
   "scenarios": [
    "happy",
    "made"
   ]
  },
  {
   "id": "check",
   "col": 3.4,
   "kind": "check",
   "name": "Words in the piece?",
   "lane": "guard",
   "parts": [
    "Piece was sent",
    "Words are in it"
   ],
   "does": "Plain code opens the piece and looks for the quoted words.",
   "fails": "It can't tell whether the page itself is right.",
   "scenarios": [
    "happy",
    "made"
   ]
  },
  {
   "id": "answer",
   "col": 4.6,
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
    "made"
   ]
  }
 ],
 "edges": [
  {
   "from": "ask",
   "to": "word"
  },
  {
   "from": "ask",
   "to": "meaning"
  },
  {
   "from": "word",
   "to": "join"
  },
  {
   "from": "meaning",
   "to": "join"
  },
  {
   "from": "join",
   "to": "model"
  },
  {
   "from": "model",
   "to": "check"
  },
  {
   "from": "check",
   "to": "answer"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: both searches run",
   "blurb": "Words find the code. Meaning covers the rest.",
   "variants": [
    {
     "id": "happy",
     "name": "A product code",
     "steps": [
      {
       "run": "ask",
       "note": "is it ready?",
       "log": "Is TM-P-2218, the Annabelle pot, ready yet?"
      },
      {
       "go": "ask>word"
      },
      {
       "go": "ask>meaning"
      },
      {
       "pass": "word",
       "note": "exact match first",
       "log": "Puts the entry with that code at the top"
      },
      {
       "go": "word>join"
      },
      {
       "fail": "meaning",
       "note": "wrong plant first",
       "log": "Puts TM-P-2281, a different plant with a similar code, above it"
      },
      {
       "go": "meaning>join"
      },
      {
       "pass": "join",
       "note": "right one on top",
       "log": "First in one list and high in the other, so it wins"
      },
      {
       "go": "join>model"
      },
      {
       "pass": "model",
       "note": "quotes the line",
       "log": ""
      },
      {
       "go": "model>check"
      },
      {
       "pass": "check",
       "note": "really there",
       "log": "The model quotes a line. Code finds those words in TM-S-60, the stock list",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "check>answer"
      },
      {
       "pass": "answer",
       "note": "from March",
       "log": "140 ready from March, with the line it came from",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "The right plant",
       "text": "Swap two digits and it's another plant."
      }
     ]
    }
   ]
  },
  {
   "id": "made",
   "name": "Advanced, optional: words that aren't on the page",
   "blurb": "A tidy answer with nothing under it.",
   "variants": [
    {
     "id": "made",
     "name": "An invented line",
     "steps": [
      {
       "run": "ask",
       "note": "yellow leaves",
       "log": "What do I tell the caller to use?"
      },
      {
       "go": "ask>meaning"
      },
      {
       "go": "meaning>join"
      },
      {
       "go": "join>model"
      },
      {
       "fail": "model",
       "note": "invents a line",
       "log": "The searches found the right sheet. The model quotes words that aren't in TM-S-44, the iron sheet"
      },
      {
       "go": "model>check"
      },
      {
       "fail": "check",
       "note": "not in the piece",
       "log": "The piece was sent. The words aren't in it",
       "open": true,
       "parts": [
        "pass",
        "fail"
       ]
      },
      {
       "decide": "check",
       "question": "What does Imelda see?",
       "options": [
        "The answer, marked “unsure”",
        "The closest sheets, and no answer"
       ],
       "pick": 1,
       "log": "The proof failed, so there's nothing to show"
      },
      {
       "go": "check>answer"
      },
      {
       "pass": "answer",
       "note": "3 sheets to read",
       "log": "She opens the first one and has it in ten seconds",
       "open": true,
       "parts": [
        "idle",
        "pass"
       ]
      },
      {
       "end": "warn",
       "title": "No answer is fine",
       "text": "A wrong one, read out to a caller, isn't."
      }
     ]
    }
   ]
  }
 ]
};
