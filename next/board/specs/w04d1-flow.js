/* w04d1-flow.js: Week 4 Day 1’s flow on the made-up practice client, Bramblewick Press. */
export default {
 "id": "w04d1-flow",
 "title": "Day 1: code routes, the model reads",
 "lanes": [
  {
   "id": "run",
   "label": "The run",
   "z": 0
  },
  {
   "id": "act",
   "label": "Outside the graph",
   "z": 5.2
  }
 ],
 "nodes": [
  {
   "id": "app",
   "col": 0,
   "kind": "person",
   "name": "Submission",
   "lane": "run",
   "size": "s",
   "does": "One manuscript submission in the year-end rush. The running example is BW-S-3107, the band memoir: a retired rock bassist's memoir, 22 chapters. Chapter 5 quotes lyrics from three songs, and chapter 9 tells a story about a real former manager. Quote log entry Q-118 covers the lyrics. Made up, like all of Bramblewick.",
   "fails": "About 300 arrive before the open window closes on December 31. Anything slow or unbounded shows up here first.",
   "scenarios": [
    "happy",
    "missing"
   ]
  },
  {
   "id": "docs",
   "col": 1,
   "kind": "check",
   "name": "File check",
   "lane": "run",
   "parts": [
    "Sample chapters",
    "Signed form"
   ],
   "does": "Plain code: are the required files attached? No model call.",
   "fails": "Ask a model to check a fixed list and you pay for a guess on a rule.",
   "scenarios": [
    "happy",
    "missing"
   ]
  },
  {
   "id": "route",
   "col": 2,
   "kind": "router",
   "name": "Route",
   "lane": "run",
   "parts": [
    "Back to author",
    "Reads",
    "Odette"
   ],
   "does": "Code decides where the submission goes next, from the record.",
   "fails": "A route the model picks can't be drawn, tested or signed by the client.",
   "scenarios": [
    "happy",
    "missing"
   ]
  },
  {
   "id": "pick",
   "col": 3,
   "kind": "llm",
   "name": "Model picks readers",
   "lane": "run",
   "parts": [
    "Reads the pitch",
    "Typed list back"
   ],
   "does": "The one judgment step: read the author's pitch and return which specialist reads it needs, as a typed list.",
   "fails": "Free text instead of a typed list means parsing guesses downstream.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "reviewers",
   "col": 4,
   "kind": "service",
   "name": "Specialist readers",
   "lane": "act",
   "parts": [
    "Rights",
    "Legal",
    "Fact check"
   ],
   "does": "The specialist readers' queues. Only an acquiring editor makes an offer on a book.",
   "fails": "An agent that makes an offer on its own breaks the client's first rule.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "back",
   "col": 3,
   "kind": "doc",
   "name": "Back to author",
   "lane": "act",
   "size": "s",
   "does": "A notice listing what's missing.",
   "fails": "A vague notice brings the submission back still incomplete.",
   "scenarios": [
    "missing"
   ]
  }
 ],
 "edges": [
  {
   "from": "app",
   "to": "docs"
  },
  {
   "from": "docs",
   "to": "route"
  },
  {
   "from": "route",
   "to": "pick"
  },
  {
   "from": "pick",
   "to": "reviewers"
  },
  {
   "from": "route",
   "to": "back"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: complete, so the model picks readers",
   "blurb": "Code checks the files; the model makes the one judgment call.",
   "variants": [
    {
     "id": "happy",
     "name": "Complete",
     "steps": [
      {
       "run": "app",
       "note": "the band memoir",
       "log": "BW-S-3107, the band memoir, arrives with sample chapters and a signed form"
      },
      {
       "go": "app>docs"
      },
      {
       "pass": "docs",
       "note": "complete",
       "log": "Both required files are there. No model call",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "docs>route"
      },
      {
       "pass": "route",
       "note": "on to readers",
       "log": "Code sends a complete submission on to be read",
       "open": true,
       "parts": [
        "idle",
        "pass",
        "idle"
       ]
      },
      {
       "go": "route>pick"
      },
      {
       "pass": "pick",
       "note": "rights, legal",
       "log": "The model reads about the song lyrics and the real manager, and returns [\"rights\", \"legal\"]",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "pick>reviewers"
      },
      {
       "pass": "reviewers",
       "note": "queued",
       "log": "Rights and legal each get it. An editor decides",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "idle"
       ]
      },
      {
       "end": "ok",
       "title": "One model call, where judgment is needed",
       "text": "The file check and the route are code. One agent doing every step made five model calls."
      }
     ]
    }
   ]
  },
  {
   "id": "missing",
   "name": "Advanced, optional: a missing form never reaches a model",
   "blurb": "A fixed rule is code, so the model isn't asked.",
   "variants": [
    {
     "id": "missing",
     "name": "Returned",
     "steps": [
      {
       "run": "app",
       "note": "the band memoir",
       "log": "This copy of BW-S-3107, the band memoir, has sample chapters but no signed form"
      },
      {
       "go": "app>docs"
      },
      {
       "fail": "docs",
       "note": "missing",
       "log": "signed_form is missing",
       "open": true,
       "parts": [
        "pass",
        "fail"
       ]
      },
      {
       "go": "docs>route"
      },
      {
       "pass": "route",
       "note": "back to author",
       "log": "The route is return_to_author",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "route>back"
      },
      {
       "pass": "back",
       "note": "notice",
       "log": "The author is told the signed form is missing"
      },
      {
       "end": "ok",
       "title": "No model call",
       "text": "A missing form is a fixed rule, so nobody pays for a guess."
      }
     ]
    }
   ]
  }
 ]
};
