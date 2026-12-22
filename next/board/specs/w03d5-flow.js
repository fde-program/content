/* w03d5-flow.js: Week 3 Day 5’s flow on the made-up practice client, Lakeside County Permit Office (from the approved draft v18). */
export default {
 "id": "w03d5-flow",
 "title": "Day 5: proof it works",
 "lanes": [
  {
   "id": "run",
   "label": "The run",
   "z": 0
  },
  {
   "id": "evidence",
   "label": "Proof it works",
   "z": -5.4
  }
 ],
 "nodes": [
  {
   "id": "request",
   "col": 0,
   "kind": "person",
   "name": "Clerk's question",
   "lane": "run",
   "size": "s",
   "does": "The question a clerk would type. In a test it is scripted. In the evaluation it is one of a few realistic cases.",
   "fails": "One question that works proves little. Tests and an evaluation cover the ones that could go wrong.",
   "scenarios": [
    "happy",
    "regression"
   ]
  },
  {
   "id": "model",
   "col": 1,
   "kind": "llm",
   "name": "Model, fake then real",
   "lane": "run",
   "size": "l",
   "parts": [
    "Thought",
    "Tool request",
    "Final answer"
   ],
   "does": "In the tests, a fake model that replays scripted replies, so every run is the same. In the evaluation, the real one.",
   "fails": "It picks tools by their names and descriptions. Vague descriptions lead to the wrong tool.",
   "scenarios": [
    "happy",
    "regression"
   ]
  },
  {
   "id": "loop",
   "col": 2,
   "kind": "router",
   "name": "Agent loop",
   "lane": "run",
   "parts": [
    "Tool request: run it",
    "Final answer: stop",
    "Step limit: stop"
   ],
   "does": "The loop create_agent runs for you: run the requested tool, give the result back to the model, repeat until it answers or hits the step limit.",
   "fails": "Without a step limit, a model that keeps asking for the same tool runs until you stop it.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "tools",
   "col": 3,
   "kind": "service",
   "name": "Read tools",
   "lane": "run",
   "parts": [
    "get_permit",
    "list_inspections"
   ],
   "does": "Your code. get_permit returns status, address, permit type, applicant id and fees paid. list_inspections returns each inspection with its date and result.",
   "fails": "A tool that raises an exception ends the run. Return a readable error the model can act on instead.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "answer",
   "col": 4.2,
   "kind": "doc",
   "name": "Answer",
   "lane": "run",
   "size": "s",
   "does": "The reply the clerk reads, based on what the tools returned.",
   "fails": "The real model words the same answer differently each time, so a test never checks the wording.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "tests",
   "col": 2,
   "kind": "check",
   "name": "Tests (fake model)",
   "lane": "evidence",
   "parts": [
    "What the code did",
    "Not the wording"
   ],
   "does": "Runs your real agent code with a fake model. Checks which tools ran, with which inputs, and what was refused.",
   "fails": "A test on the reply's exact words breaks on a harmless rewording.",
   "scenarios": [
    "happy",
    "regression"
   ]
  },
  {
   "id": "evals",
   "col": 3.6,
   "kind": "chart",
   "name": "Small evaluation",
   "lane": "evidence",
   "parts": [
    "Called the right tools",
    "Listed each gap",
    "Booked nothing on its own",
    "Stayed in the clerk's district"
   ],
   "does": "A few realistic cases on the real model, each run several times, scored by checks your code computes. Run it before your pull request (your request to merge the work), and after any change to a prompt, tool or model.",
   "fails": "One passing demo proves little. A rate over the same cases shows when a change made things worse.",
   "scenarios": [
    "happy",
    "regression"
   ]
  }
 ],
 "edges": [
  {
   "from": "request",
   "to": "model"
  },
  {
   "from": "model",
   "to": "loop"
  },
  {
   "from": "loop",
   "to": "tools"
  },
  {
   "from": "loop",
   "to": "answer"
  },
  {
   "from": "answer",
   "to": "tests"
  },
  {
   "from": "tests",
   "to": "evals"
  },
  {
   "from": "tools",
   "to": "model",
   "hidden": true
  },
  {
   "from": "evals",
   "to": "model",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: a test, then a small evaluation",
   "blurb": "A test proves what your code did. An evaluation shows how often the real model gets it right.",
   "variants": [
    {
     "id": "happy",
     "name": "Green",
     "steps": [
      {
       "run": "request",
       "note": "scripted case",
       "log": "First, a test. It runs your real agent code with a fake model: a stand-in that replays scripted replies, so every run is the same"
      },
      {
       "go": "request>model"
      },
      {
       "pass": "model",
       "note": "scripted",
       "log": "The script asks for get_permit(\"LK-P-2041\"), the home-addition permit",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "idle"
       ]
      },
      {
       "go": "model>loop"
      },
      {
       "pass": "loop",
       "note": "run it",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "loop>tools"
      },
      {
       "pass": "tools",
       "note": "get_permit",
       "log": "Your own code takes over: it checks the clerk's district, then looks up the permit",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "tools>model"
      },
      {
       "pass": "model",
       "note": "final answer",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "pass"
       ]
      },
      {
       "go": "model>loop"
      },
      {
       "pass": "loop",
       "note": "stop",
       "log": "",
       "open": true,
       "parts": [
        "idle",
        "pass",
        "idle"
       ]
      },
      {
       "go": "loop>answer"
      },
      {
       "pass": "answer",
       "note": "answered",
       "log": ""
      },
      {
       "go": "answer>tests"
      },
      {
       "pass": "tests",
       "note": "behavior",
       "log": "The test checks what your code did: clerk-07 was allowed, and get_permit ran with LK-P-2041. It ignores the reply's wording",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "tests>evals"
      },
      {
       "pass": "evals",
       "note": "real model",
       "log": "Then the evaluation. The real model runs 5 practice cases, 3 times each, and four checks score every run. Listed each gap: 14 of 15. The miss goes in your pull request as a finding",
       "open": true,
       "parts": [
        "pass",
        "warn",
        "pass",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "Evidence for the pull request",
       "text": "Tests show what your code always does. The evaluation shows how often the real model gets it right. Report the rate and the miss."
      }
     ]
    }
   ]
  },
  {
   "id": "regression",
   "name": "Advanced, optional: a description change breaks tool choice",
   "blurb": "The evaluation catches what the tests can't see.",
   "variants": [
    {
     "id": "regression",
     "name": "Caught before main",
     "steps": [
      {
       "run": "request",
       "note": "evaluation set",
       "log": "Someone shortens a tool description, so you run the tests and the evaluation again"
      },
      {
       "go": "request>model"
      },
      {
       "fail": "model",
       "note": "wrong tool",
       "log": "In the evaluation, the real model is asked about inspections and now picks get_permit",
       "open": true,
       "parts": [
        "pass",
        "fail",
        "idle"
       ]
      },
      {
       "go": "model>loop"
      },
      {
       "go": "loop>answer"
      },
      {
       "go": "answer>tests"
      },
      {
       "pass": "tests",
       "note": "still green",
       "log": "The tests still pass. Their model is scripted, so it never reads the description",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "tests>evals"
      },
      {
       "fail": "evals",
       "note": "worse than before",
       "log": "“Called the right tools” drops from 15 of 15 to 9 of 15",
       "open": true,
       "parts": [
        "fail",
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "decide": "evals",
       "question": "What now?",
       "options": [
        "Fix the description and rerun before the pull request",
        "Accept the lower score"
       ],
       "pick": 0,
       "log": "Fix the description, then rerun the evaluation"
      },
      {
       "end": "warn",
       "title": "Tests and evaluations catch different things",
       "text": "Tests prove your code. The evaluation shows how the real model behaves."
      }
     ]
    }
   ]
  }
 ]
};
