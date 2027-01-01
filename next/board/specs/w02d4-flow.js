/* Week 2’s flow for one day, on the made-up practice client, Thistlemere Nursery. */
export default {
 "id": "w02d4-flow",
 "title": "Day 4: did the change help?",
 "lanes": [
  {
   "id": "evidence",
   "label": "Proof it works",
   "z": -5.4
  },
  {
   "id": "run",
   "label": "The run",
   "z": 0
  }
 ],
 "nodes": [
  {
   "id": "cases",
   "col": 0,
   "kind": "doc",
   "name": "Real questions",
   "lane": "evidence",
   "parts": [
    "Caller's words",
    "Page expected"
   ],
   "does": "What callers asked, and the page that answers it.",
   "fails": "Written from the pages, they pass and prove nothing.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "meaning",
   "col": 1.3,
   "kind": "service",
   "name": "Search",
   "lane": "run",
   "does": "The search, run on every question.",
   "fails": "It always finds something, even when it's the wrong plant.",
   "scenarios": [
    "happy",
    "same"
   ]
  },
  {
   "id": "misses",
   "col": 2.6,
   "kind": "ledger",
   "name": "List of misses",
   "lane": "evidence",
   "does": "Each question that didn't find its page, and what it found.",
   "fails": "A single score hides which question failed.",
   "scenarios": [
    "happy",
    "same"
   ]
  },
  {
   "id": "change",
   "col": 1.3,
   "kind": "service",
   "name": "One change",
   "lane": "run",
   "size": "s",
   "does": "One edit to how you cut, search or answer.",
   "fails": "Change two things and you won't know which one helped.",
   "scenarios": [
    "happy",
    "same"
   ]
  }
 ],
 "edges": [
  {
   "from": "cases",
   "to": "meaning"
  },
  {
   "from": "meaning",
   "to": "misses"
  },
  {
   "from": "misses",
   "to": "change"
  },
  {
   "from": "change",
   "to": "meaning",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: one miss, one change",
   "blurb": "Does the title line on each piece help? Take it out, then put it back.",
   "variants": [
    {
     "id": "happy",
     "name": "Add the title",
     "steps": [
      {
       "run": "cases",
       "note": "real questions",
       "log": "“When do I trim a snowball bush?” should find TM-S-31, the hydrangea sheet",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "cases>meaning"
      },
      {
       "fail": "meaning",
       "note": "wrong plant",
       "log": "With the title line taken out, finds TM-S-60, the stock list, then TM-S-38, the lavender sheet"
      },
      {
       "go": "meaning>misses"
      },
      {
       "fail": "misses",
       "note": "this one missed",
       "log": "Without its title, the right piece never says which plant it's about"
      },
      {
       "go": "misses>change"
      },
      {
       "pass": "change",
       "note": "title back in",
       "log": "Each piece starts with its sheet's name again"
      },
      {
       "go": "change>meaning"
      },
      {
       "recover": "meaning",
       "note": "found",
       "log": "The hydrangea's pruning section comes first"
      },
      {
       "go": "meaning>misses"
      },
      {
       "pass": "misses",
       "note": "1 fixed, 0 broken",
       "log": "Every question was run again, not just this one"
      },
      {
       "end": "ok",
       "title": "Keep the line",
       "text": "You can show which question needs it."
      }
     ]
    }
   ]
  },
  {
   "id": "same",
   "name": "Advanced, optional: same score, different people",
   "blurb": "The average hides a swap.",
   "variants": [
    {
     "id": "same",
     "name": "A tie",
     "steps": [
      {
       "run": "change",
       "note": "smaller pieces",
       "log": "You try one other change: smaller pieces"
      },
      {
       "go": "change>meaning"
      },
      {
       "pass": "meaning",
       "note": "every question",
       "log": "All ten questions run again"
      },
      {
       "go": "meaning>misses"
      },
      {
       "fail": "misses",
       "note": "2 missed, as before",
       "log": "One rare question fixed. The one every caller asks, broken"
      },
      {
       "decide": "misses",
       "question": "Keep the change?",
       "options": [
        "Yes, the score held",
        "No, look at which question broke"
       ],
       "pick": 1,
       "log": "Ask which miss costs the client more"
      },
      {
       "go": "misses>change"
      },
      {
       "recover": "change",
       "note": "undone",
       "log": "Go back, and try one other thing"
      },
      {
       "end": "warn",
       "title": "Read the names, not the number",
       "text": "The example is made up. The habit isn't."
      }
     ]
    }
   ]
  }
 ]
};
