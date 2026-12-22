/* Week 1’s flow for one day, on the made-up practice client, Pellingbrook Catering. */
export default {
 "id": "w01d1-flow",
 "title": "Day 1: what the model was sent",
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
   "label": "What people see",
   "z": 5.2
  }
 ],
 "nodes": [
  {
   "id": "ask",
   "col": 0,
   "kind": "person",
   "name": "Rosalind asks",
   "lane": "run",
   "size": "s",
   "does": "Runs bookings at Pellingbrook Catering, a made-up company. The running example is PB-E-118, the library supper.",
   "fails": "She has a client on the phone. A slow or vague answer sends her back to the emails.",
   "scenarios": [
    "happy",
    "gone"
   ]
  },
  {
   "id": "mail",
   "col": 1.2,
   "kind": "doc",
   "name": "The emails",
   "lane": "memory",
   "parts": [
    "Tuesday",
    "Wednesday",
    "Thursday"
   ],
   "does": "Everything the client wrote about this event, in order.",
   "fails": "Leave one out and the model can't know what it said.",
   "scenarios": [
    "happy",
    "gone"
   ]
  },
  {
   "id": "window",
   "col": 1.2,
   "kind": "ledger",
   "name": "Context window",
   "lane": "run",
   "parts": [
    "Your rules",
    "The emails",
    "The question"
   ],
   "does": "All the text sent on this one call. The model sees this and nothing else.",
   "fails": "What isn't here doesn't exist for the model.",
   "scenarios": [
    "happy",
    "gone"
   ]
  },
  {
   "id": "model",
   "col": 2.6,
   "kind": "llm",
   "name": "Model",
   "lane": "run",
   "does": "Reads what it was sent and writes an answer.",
   "fails": "With a fact missing, it can still write something that sounds right.",
   "scenarios": [
    "happy",
    "gone"
   ]
  },
  {
   "id": "answer",
   "col": 3.8,
   "kind": "doc",
   "name": "Answer",
   "lane": "act",
   "parts": [
    "The answer",
    "The words behind it"
   ],
   "does": "What Rosalind sees, with the client's own words beside it.",
   "fails": "Without the words, she has to trust it or start again.",
   "scenarios": [
    "happy",
    "gone"
   ]
  }
 ],
 "edges": [
  {
   "from": "ask",
   "to": "window"
  },
  {
   "from": "mail",
   "to": "window"
  },
  {
   "from": "window",
   "to": "model"
  },
  {
   "from": "model",
   "to": "answer"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: the emails go with the question",
   "blurb": "The model can answer because the answer is in front of it.",
   "variants": [
    {
     "id": "happy",
     "name": "All three emails",
     "steps": [
      {
       "run": "ask",
       "note": "how many guests?",
       "log": "How many guests are coming to PB-E-118, the library supper?"
      },
      {
       "go": "ask>window"
      },
      {
       "pass": "mail",
       "note": "3 emails",
       "log": "95 on Tuesday, a nut allergy on Wednesday, then a final count of 88 on Thursday",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "mail>window"
      },
      {
       "pass": "window",
       "note": "everything it needs",
       "log": "The rules, the three emails and the question",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "window>model"
      },
      {
       "pass": "model",
       "note": "reads it once",
       "log": "Reads all of it and picks the final count"
      },
      {
       "go": "model>answer"
      },
      {
       "pass": "answer",
       "note": "88",
       "log": "88, with Thursday's words beside it",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "She can call the client back",
       "text": "Nothing special about the model. It had the right text."
      }
     ]
    }
   ]
  },
  {
   "id": "gone",
   "name": "Advanced, optional: the newest email is missing",
   "blurb": "The answer is wrong and sounds just as sure.",
   "variants": [
    {
     "id": "gone",
     "name": "Thursday left out",
     "steps": [
      {
       "run": "ask",
       "note": "how many guests?",
       "log": "The same question about PB-E-118, the library supper"
      },
      {
       "go": "ask>window"
      },
      {
       "fail": "mail",
       "note": "2 emails",
       "log": "Thursday's email came in after the emails were collected",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "fail"
       ]
      },
      {
       "go": "mail>window"
      },
      {
       "fail": "window",
       "note": "no Thursday",
       "log": ""
      },
      {
       "go": "window>model"
      },
      {
       "pass": "model",
       "note": "reads the two",
       "log": ""
      },
      {
       "go": "model>answer"
      },
      {
       "fail": "answer",
       "note": "95",
       "log": "95, with Tuesday's words beside it",
       "open": true,
       "parts": [
        "fail",
        "pass"
       ]
      },
      {
       "decide": "answer",
       "question": "What do you check first?",
       "options": [
        "Try a bigger model",
        "Look at what was sent"
       ],
       "pick": 1,
       "log": "Two emails went in. The one that mattered didn't"
      },
      {
       "recover": "mail",
       "note": "all 3",
       "log": "Collect the emails at the moment she asks",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "mail>window"
      },
      {
       "go": "window>model"
      },
      {
       "go": "model>answer"
      },
      {
       "recover": "answer",
       "note": "88",
       "log": "The same model now says 88, with Thursday's words",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "warn",
       "title": "The model wasn't the problem",
       "text": "It answered well from the text it was given."
      }
     ]
    }
   ]
  }
 ]
};
