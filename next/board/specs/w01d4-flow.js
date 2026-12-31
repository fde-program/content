/* Week 1’s flow for one day, on the made-up practice client, Pellingbrook Catering. */
export default {
 "id": "w01d4-flow",
 "title": "Day 4: who catches a mistake",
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
   "id": "mail",
   "col": 0,
   "kind": "doc",
   "name": "An email",
   "lane": "memory",
   "parts": [
    "What the client wrote"
   ],
   "does": "One email from the client.",
   "fails": "It can say two things at once, and not in the order you need.",
   "size": "s",
   "scenarios": [
    "happy",
    "nuts"
   ]
  },
  {
   "id": "model",
   "col": 1.2,
   "kind": "llm",
   "name": "Model",
   "lane": "run",
   "does": "Reads what it was sent and writes an answer.",
   "fails": "With a fact missing, it can still write something that sounds right.",
   "scenarios": [
    "happy",
    "nuts"
   ]
  },
  {
   "id": "check",
   "col": 2.5,
   "kind": "check",
   "name": "Check in code",
   "lane": "guard",
   "parts": [
    "Words in the email",
    "Value in the words"
   ],
   "does": "Looks up the quoted words in the email, and the value in the words.",
   "fails": "It can't see a change the model left out.",
   "scenarios": [
    "happy",
    "nuts"
   ]
  },
  {
   "id": "person",
   "col": 2.5,
   "kind": "person",
   "name": "A person reads it",
   "lane": "guard",
   "size": "s",
   "does": "Gets every allergy, and any email the tool couldn't read twice.",
   "fails": "Send too many here and nobody saves any time.",
   "scenarios": [
    "nuts"
   ]
  },
  {
   "id": "answer",
   "col": 3.9,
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
    "happy"
   ]
  }
 ],
 "edges": [
  {
   "from": "mail",
   "to": "model"
  },
  {
   "from": "model",
   "to": "check"
  },
  {
   "from": "check",
   "to": "answer"
  },
  {
   "from": "check",
   "to": "person"
  },
  {
   "from": "check",
   "to": "model",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: a slip, caught and fixed",
   "blurb": "Code finds it. One more try mends it.",
   "variants": [
    {
     "id": "happy",
     "name": "Invented words",
     "steps": [
      {
       "run": "mail",
       "note": "arrives",
       "log": "PB-M-204, the final count, for PB-E-118, the library supper"
      },
      {
       "go": "mail>model"
      },
      {
       "fail": "model",
       "note": "120",
       "log": "Says 120 guests, and quotes words that aren't there"
      },
      {
       "go": "model>check"
      },
      {
       "fail": "check",
       "note": "not in the email",
       "log": "Looks up the quoted words and doesn't find them",
       "open": true,
       "parts": [
        "fail",
        "idle"
       ]
      },
      {
       "go": "check>model"
      },
      {
       "recover": "model",
       "note": "88",
       "log": "Tries once more, told what was wrong"
      },
      {
       "go": "model>check"
      },
      {
       "pass": "check",
       "note": "both hold",
       "log": "The words are in the email, and 88 is in the words",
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
       "title": "She only saw the right one",
       "text": "The check is plain code, so it costs nothing to run."
      }
     ]
    }
   ]
  },
  {
   "id": "nuts",
   "name": "Advanced, optional: right, and still not enough",
   "blurb": "Some answers go to a person every time.",
   "variants": [
    {
     "id": "nuts",
     "name": "An allergy",
     "steps": [
      {
       "run": "mail",
       "note": "arrives",
       "log": "PB-M-198, the nut email: two donors coming to the supper can't have nuts, not even traces"
      },
      {
       "go": "mail>model"
      },
      {
       "pass": "model",
       "note": "allergy: nuts",
       "log": "Reads it correctly"
      },
      {
       "go": "model>check"
      },
      {
       "pass": "check",
       "note": "both hold",
       "log": "The words are there, and so is the value",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "decide": "check",
       "question": "Show it like any other change?",
       "options": [
        "Yes, it passed",
        "No, a person reads this one"
       ],
       "pick": 1,
       "log": "Allergy is a field, so an if statement can act on it"
      },
      {
       "go": "check>person"
      },
      {
       "pass": "person",
       "note": "reads the email",
       "log": "Rosalind sees that PB-D-17, the squash dish, has almonds in its sauce"
      },
      {
       "end": "warn",
       "title": "The rule is in the code",
       "text": "A prompt only asks for the check. An if statement makes it happen."
      }
     ]
    }
   ]
  }
 ]
};
