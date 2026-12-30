/* Week 5’s flow for one day, on the made-up practice client, Harrowmere Valley Rail. */
export default {
 "id": "w05d3-flow",
 "title": "Day 3: from a mechanic's words to a check list",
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
   "label": "Repair shop",
   "z": 5.2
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
    "one"
   ]
  },
  {
   "id": "search",
   "col": 1.2,
   "kind": "service",
   "name": "Search the pages",
   "lane": "run",
   "size": "s",
   "does": "Turns the mechanic's words into likely manual pages.",
   "fails": "It finds text that sounds alike. It can't tell which build a page is for.",
   "scenarios": [
    "happy",
    "one"
   ]
  },
  {
   "id": "build",
   "col": 1.2,
   "kind": "check",
   "name": "Right build only",
   "lane": "guard",
   "size": "s",
   "does": "Follows each page to its manual and the builds it covers, and keeps the ones for this train.",
   "fails": "Fetch one page and then filter, and nothing may be left.",
   "scenarios": [
    "happy",
    "one"
   ]
  },
  {
   "id": "branch",
   "col": 2.5,
   "kind": "router",
   "name": "Follow every branch",
   "lane": "run",
   "parts": [
    "Parts",
    "What's in the way",
    "Checks and pages"
   ],
   "does": "From the fault to each part it points to, what comes off first, and the checks with their pages.",
   "fails": "Drop a dead branch in silence and people wonder why it's missing.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "order",
   "col": 3.8,
   "kind": "ledger",
   "name": "Order to check",
   "lane": "run",
   "parts": [
    "Past causes",
    "Minutes",
    "Shared covers"
   ],
   "does": "Best causes per minute first, weighed again each time a cover comes off.",
   "fails": "Rank each part once and shared work is counted three times.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "steps",
   "col": 3.8,
   "kind": "doc",
   "name": "Check list",
   "lane": "act",
   "does": "Each step with its page, its tools and the reason it's there.",
   "fails": "A list with no reasons can't be argued with, so people ignore it.",
   "scenarios": [
    "happy",
    "one"
   ]
  }
 ],
 "edges": [
  {
   "from": "ask",
   "to": "search"
  },
  {
   "from": "search",
   "to": "build"
  },
  {
   "from": "build",
   "to": "branch"
  },
  {
   "from": "branch",
   "to": "order"
  },
  {
   "from": "order",
   "to": "steps"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: words, branches, an order",
   "blurb": "Search finds the page. Links do the rest.",
   "variants": [
    {
     "id": "happy",
     "name": "Whole route",
     "steps": [
      {
       "run": "ask",
       "note": "lamp stays lit",
       "log": "Door lamp stays lit, switch feels loose. The train is HV-T-14, Saltway 14"
      },
      {
       "go": "ask>search"
      },
      {
       "pass": "search",
       "note": "2 pages",
       "log": "Two revisions say nearly the same thing. The wrong one scores higher"
      },
      {
       "go": "search>build"
      },
      {
       "pass": "build",
       "note": "revision D",
       "log": "Revision C is for another build, so its page is dropped"
      },
      {
       "go": "build>branch"
      },
      {
       "pass": "branch",
       "note": "4 of 5",
       "log": "Five parts could cause it. The heavy-duty switch isn't on this train",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "branch>order"
      },
      {
       "pass": "order",
       "note": "43 minutes",
       "log": "Plug first. Covers off once, then control board, switch, motor. As separate jobs it's 73",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "order>steps"
      },
      {
       "pass": "steps",
       "note": "8 steps",
       "log": "Each one with its page, its tools and its reason"
      },
      {
       "end": "ok",
       "title": "A list with a reason on every step",
       "text": "How often each part failed came from past repairs. The minutes came from the manuals."
      }
     ]
    }
   ]
  },
  {
   "id": "one",
   "name": "Advanced, optional: one page, then filter",
   "blurb": "Fetching too little leaves nothing to keep.",
   "variants": [
    {
     "id": "one",
     "name": "Top 1",
     "steps": [
      {
       "run": "ask",
       "note": "lamp stays lit",
       "log": "The same words, with search set to return one page"
      },
      {
       "go": "ask>search"
      },
      {
       "pass": "search",
       "note": "1 page",
       "log": "HV-DOC-7C-41, page 41 of revision C"
      },
      {
       "go": "search>build"
      },
      {
       "fail": "build",
       "note": "0 left",
       "log": "Revision C isn't for this train's build, and it was the only page"
      },
      {
       "decide": "search",
       "question": "What do you change?",
       "options": [
        "Drop the build check",
        "Fetch more, then follow the links"
       ],
       "pick": 1,
       "log": "Fetch 20, keep the ones for this build"
      },
      {
       "recover": "build",
       "note": "revision D",
       "log": "HV-DOC-7D-41, page 41 of revision D, was further down the list"
      },
      {
       "end": "warn",
       "title": "Fetch more than you need",
       "text": "How much you fetch before you filter decides what you can find."
      }
     ]
    }
   ]
  }
 ]
};
