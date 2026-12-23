/* Week 1’s flow for one day, on the made-up practice client, Pellingbrook Catering. */
export default {
 "id": "w01d5-flow",
 "title": "Day 5: from tests to Monday",
 "lanes": [
  {
   "id": "evidence",
   "label": "Proof it works",
   "z": -5.4
  },
  {
   "id": "act",
   "label": "What people see",
   "z": 5.2
  }
 ],
 "nodes": [
  {
   "id": "fake",
   "col": 0,
   "kind": "service",
   "name": "Stand-in model",
   "lane": "evidence",
   "size": "s",
   "does": "Gives the exact answer the test asks for. No key and no cost.",
   "fails": "It says nothing about whether the real prompt is any good.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "tests",
   "col": 1.2,
   "kind": "check",
   "name": "Tests",
   "lane": "evidence",
   "parts": [
    "Good answer",
    "Bad answers",
    "Allergy"
   ],
   "does": "Checks what your code does with each kind of answer.",
   "fails": "Test only the good answer and the first bad one is a surprise.",
   "scenarios": [
    "happy",
    "gap"
   ]
  },
  {
   "id": "pr",
   "col": 2.6,
   "kind": "pr",
   "name": "Pull request",
   "lane": "evidence",
   "size": "s",
   "does": "To your fork's main by noon, saying what isn't done.",
   "fails": "Leave a known gap out and the reviewer finds it first.",
   "scenarios": [
    "happy",
    "gap"
   ]
  },
  {
   "id": "review",
   "col": 2.6,
   "kind": "check",
   "name": "Codex review",
   "lane": "evidence",
   "size": "s",
   "does": "Codex, an AI reviewer, reads the change after noon and leaves comments.",
   "fails": "A comment with no answer looks like one you missed.",
   "scenarios": [
    "happy",
    "gap"
   ]
  },
  {
   "id": "demo",
   "col": 3.9,
   "kind": "person",
   "name": "Monday's demo",
   "lane": "act",
   "size": "s",
   "does": "Five minutes with the client: one job from start to finish.",
   "fails": "Show the parts instead of the job and they lose the thread.",
   "scenarios": [
    "happy"
   ]
  }
 ],
 "edges": [
  {
   "from": "fake",
   "to": "tests"
  },
  {
   "from": "tests",
   "to": "pr"
  },
  {
   "from": "pr",
   "to": "review"
  },
  {
   "from": "review",
   "to": "demo"
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: tests, pull request, demo",
   "blurb": "Friday from start to finish.",
   "variants": [
    {
     "id": "happy",
     "name": "By noon",
     "steps": [
      {
       "run": "fake",
       "note": "5 cases",
       "log": "A good answer, invented words, a dropped digit, an allergy, and no answer"
      },
      {
       "go": "fake>tests"
      },
      {
       "pass": "tests",
       "note": "5 of 5",
       "log": "Only the good one is shown as checked. The rest go to a person or say so",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "tests>pr"
      },
      {
       "pass": "pr",
       "note": "noon",
       "log": "Says what it does, what was measured and what isn't done"
      },
      {
       "go": "pr>review"
      },
      {
       "pass": "review",
       "note": "comments",
       "log": "Each one fixed or answered by about 2 PM"
      },
      {
       "go": "review>demo"
      },
      {
       "pass": "demo",
       "note": "Monday",
       "log": "One job, shown from start to finish"
      },
      {
       "end": "ok",
       "title": "Ready to show",
       "text": "No key and no cost to run the tests."
      }
     ]
    }
   ]
  },
  {
   "id": "gap",
   "name": "Advanced, optional: a gap you knew about",
   "blurb": "What you leave out comes back.",
   "variants": [
    {
     "id": "gap",
     "name": "Photos",
     "steps": [
      {
       "run": "tests",
       "note": "5 of 5",
       "log": "Everything passes. You also know it can't read an email that's only a photo",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "tests>pr"
      },
      {
       "fail": "pr",
       "note": "doesn't say",
       "log": "The description leaves the photo problem out"
      },
      {
       "go": "pr>review"
      },
      {
       "fail": "review",
       "note": "finds it",
       "log": "The first comment asks what happens with a photo"
      },
      {
       "decide": "pr",
       "question": "What do you write?",
       "options": [
        "That photos are rare",
        "What happens today, and when you'd fix it"
       ],
       "pick": 1,
       "log": "One line under what isn't done, with an example"
      },
      {
       "recover": "review",
       "note": "answered",
       "log": "The gap is known, so it can be planned"
      },
      {
       "end": "warn",
       "title": "Say it first",
       "text": "A gap you name is a plan. A gap they find is a doubt."
      }
     ]
    }
   ]
  }
 ]
};
