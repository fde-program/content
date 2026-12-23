/* w04d3-flow.js: Week 4 Day 3’s flow on the made-up practice client, Bramblewick Press. */
export default {
 "id": "w04d3-flow",
 "title": "Day 3: reads side by side, with limits",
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
    "retry"
   ]
  },
  {
   "id": "budget",
   "col": 1,
   "kind": "ledger",
   "name": "Budget and cap",
   "lane": "guard",
   "parts": [
    "Tokens so far",
    "Reads per item"
   ],
   "does": "Checks tokens spent and how many reads the submission needs before anything fans out.",
   "fails": "No cap: one odd submission starts a pile of model calls.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "odette",
   "col": 1,
   "kind": "person",
   "name": "Odette, managing editor",
   "lane": "guard",
   "size": "s",
   "does": "Takes anything unusual: over the cap, over budget, past the step limit, or held.",
   "fails": "If odd cases go nowhere, they loop or vanish.",
   "scenarios": []
  },
  {
   "id": "fan",
   "col": 2,
   "kind": "router",
   "name": "Fan-out (Send)",
   "lane": "run",
   "parts": [
    "One Send per reader"
   ],
   "does": "Starts one read per specialist, each with only its envelope, never the whole manuscript.",
   "fails": "Fanning out steps that depend on each other gives answers in the wrong order.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "reviews",
   "col": 3,
   "kind": "llm",
   "name": "Reads side by side",
   "lane": "run",
   "parts": [
    "Rights",
    "Fact check",
    "Legal"
   ],
   "does": "Run in the same step. A reducer gathers the findings.",
   "fails": "Each branch is a model call. max_concurrency keeps a busy night under the provider's limits.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "merge",
   "col": 4,
   "kind": "doc",
   "name": "Merge",
   "lane": "run",
   "size": "s",
   "does": "Runs once after every branch has returned.",
   "fails": "Merging early drops the branches still running.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "perm",
   "col": 2,
   "kind": "service",
   "name": "Permission check",
   "lane": "act",
   "parts": [
    "Read",
    "Retry on timeout"
   ],
   "does": "Reads whether permission is on file for a quoted passage, from the rights clearinghouse. Safe to retry.",
   "fails": "The clearinghouse times out on busy nights.",
   "scenarios": [
    "retry"
   ]
  },
  {
   "id": "notify",
   "col": 3,
   "kind": "bell",
   "name": "Email author",
   "lane": "act",
   "size": "s",
   "does": "Its own step after the read, so a retry of the read can't send it again.",
   "fails": "Send the email first, in the same step as the read, and three tries send three emails.",
   "scenarios": [
    "retry"
   ]
  }
 ],
 "edges": [
  {
   "from": "app",
   "to": "budget"
  },
  {
   "from": "budget",
   "to": "fan"
  },
  {
   "from": "budget",
   "to": "odette"
  },
  {
   "from": "fan",
   "to": "reviews"
  },
  {
   "from": "reviews",
   "to": "merge"
  },
  {
   "from": "app",
   "to": "perm"
  },
  {
   "from": "perm",
   "to": "notify"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: three reads at once, merged once",
   "blurb": "One envelope per reader, then a reducer gathers the findings.",
   "variants": [
    {
     "id": "happy",
     "name": "Fan-out",
     "steps": [
      {
       "run": "app",
       "note": "the band memoir",
       "log": "BW-S-3107, the band memoir, needs rights and legal reads, and a fact-check on the story about the manager"
      },
      {
       "go": "app>budget"
      },
      {
       "pass": "budget",
       "note": "within limits",
       "log": "3 reads is within the cap of 3, and the budget isn't spent",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "budget>fan"
      },
      {
       "pass": "fan",
       "note": "3 envelopes",
       "log": "Each reader gets its own envelope, all at once",
       "open": true,
       "parts": [
        "pass"
       ]
      },
      {
       "go": "fan>reviews"
      },
      {
       "pass": "reviews",
       "note": "same step",
       "log": "All three run in the same step",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "reviews>merge"
      },
      {
       "pass": "merge",
       "note": "once",
       "log": "Merge runs once, with three findings"
      },
      {
       "end": "ok",
       "title": "Side by side, then gathered",
       "text": "The three reads used about 4,330 input and 155 output tokens."
      }
     ]
    }
   ]
  },
  {
   "id": "retry",
   "name": "Advanced, optional: a retry that doesn't repeat the email",
   "blurb": "Retry the read; the email is its own step.",
   "variants": [
    {
     "id": "retry",
     "name": "Timeouts",
     "steps": [
      {
       "run": "app",
       "note": "the band memoir",
       "log": "BW-S-3107, the band memoir: its rights read asks the clearinghouse about the lyrics, and it's slow tonight"
      },
      {
       "go": "app>perm"
      },
      {
       "fail": "perm",
       "note": "timeout",
       "log": "First try times out",
       "open": true,
       "parts": [
        "fail",
        "idle"
       ]
      },
      {
       "recover": "perm",
       "note": "retry",
       "log": "RetryPolicy tries again by itself. The second try times out, the third gets an answer",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "perm>notify"
      },
      {
       "pass": "notify",
       "note": "sent once",
       "log": "The email step runs once, after the read"
      },
      {
       "end": "ok",
       "title": "One email, three tries",
       "text": "When one step sent the email and then did the read, every try sent it again."
      }
     ]
    }
   ]
  }
 ]
};
