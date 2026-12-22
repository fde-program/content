/* Week 1’s flow for one day, on the made-up practice client, Pellingbrook Catering. */
export default {
 "id": "w01d2-flow",
 "title": "Day 2: one question on a busy Friday",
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
   "name": "Rosalind asks",
   "lane": "run",
   "size": "s",
   "does": "Runs bookings at Pellingbrook Catering, a made-up company. The running example is PB-E-118, the library supper.",
   "fails": "She has a client on the phone. A slow or vague answer sends her back to the emails.",
   "scenarios": [
    "happy",
    "ours"
   ]
  },
  {
   "id": "seam",
   "col": 1.2,
   "kind": "router",
   "name": "make_model",
   "lane": "run",
   "parts": [
    "Which model",
    "How long to wait",
    "How many tries"
   ],
   "does": "The one function every model call goes through.",
   "fails": "Spread these settings over ten files and one of them will be wrong.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "service",
   "col": 2.6,
   "kind": "service",
   "name": "Model service",
   "lane": "run",
   "does": "A shared service on the internet. It's busy or down some days.",
   "fails": "It says so with a number: 429, 503, 400 and so on.",
   "scenarios": [
    "happy",
    "ours"
   ]
  },
  {
   "id": "retry",
   "col": 2.6,
   "kind": "check",
   "name": "Worth another try?",
   "lane": "guard",
   "parts": [
    "Busy or down",
    "Our mistake"
   ],
   "does": "Tries again after a 429, a 503 or no answer in time. Stops at once after a 400 or a 401.",
   "fails": "Try again after a 400 and it fails the same way, slower.",
   "scenarios": [
    "happy",
    "ours"
   ]
  },
  {
   "id": "notice",
   "col": 3.8,
   "kind": "doc",
   "name": "What she sees",
   "lane": "act",
   "does": "The answer, or a plain message with the emails, so the work goes on.",
   "fails": "An empty screen reads as good news.",
   "scenarios": [
    "happy",
    "ours"
   ]
  }
 ],
 "edges": [
  {
   "from": "ask",
   "to": "seam"
  },
  {
   "from": "seam",
   "to": "service"
  },
  {
   "from": "service",
   "to": "retry"
  },
  {
   "from": "retry",
   "to": "notice"
  },
  {
   "from": "retry",
   "to": "service",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: busy once, then fine",
   "blurb": "One more try is enough.",
   "variants": [
    {
     "id": "happy",
     "name": "503, then an answer",
     "steps": [
      {
       "run": "ask",
       "note": "how many guests?",
       "log": "How many guests are coming to PB-E-118, the library supper?"
      },
      {
       "go": "ask>seam"
      },
      {
       "pass": "seam",
       "note": "20-second limit, 3 tries",
       "log": "One function sets the model, the time limit and the tries",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "seam>service"
      },
      {
       "fail": "service",
       "note": "503",
       "log": "503 means too busy right now"
      },
      {
       "go": "service>retry"
      },
      {
       "pass": "retry",
       "note": "yes, wait a little",
       "log": "The service is struggling, so another try may work",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "retry>service"
      },
      {
       "recover": "service",
       "note": "answered",
       "log": "The second try gets through"
      },
      {
       "go": "service>retry"
      },
      {
       "go": "retry>notice"
      },
      {
       "pass": "notice",
       "note": "88",
       "log": "The answer, about half a second late"
      },
      {
       "end": "ok",
       "title": "She never knew",
       "text": "Two requests were sent for one question."
      }
     ]
    }
   ]
  },
  {
   "id": "ours",
   "name": "Advanced, optional: it's our own mistake",
   "blurb": "Trying again would only hide it.",
   "variants": [
    {
     "id": "ours",
     "name": "400",
     "steps": [
      {
       "run": "ask",
       "note": "how many guests?",
       "log": "The same question, just after a new release"
      },
      {
       "go": "ask>seam"
      },
      {
       "go": "seam>service"
      },
      {
       "fail": "service",
       "note": "400",
       "log": "400 means the request itself is wrong. It asks for too long an answer"
      },
      {
       "go": "service>retry"
      },
      {
       "decide": "retry",
       "question": "What now?",
       "options": [
        "Try again twice",
        "Stop and tell the team"
       ],
       "pick": 1,
       "log": "A 400 fails the same way every time"
      },
      {
       "fail": "retry",
       "note": "our mistake",
       "log": "",
       "open": true,
       "parts": [
        "idle",
        "fail"
       ]
      },
      {
       "go": "retry>notice"
      },
      {
       "pass": "notice",
       "note": "can't check",
       "log": "She sees that it can't check, and the three emails"
      },
      {
       "end": "warn",
       "title": "One request, one alert",
       "text": "Rosalind can't fix it, so the alert goes to you."
      }
     ]
    }
   ]
  }
 ]
};
