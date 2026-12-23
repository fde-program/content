/* w03d1-flow.js: Week 3 Day 1’s flow on the made-up practice client, Lakeside County Permit Office (from the approved draft v18). */
export default {
 "id": "w03d1-flow",
 "title": "Day 1: one agent, two read tools",
 "lanes": [
  {
   "id": "run",
   "label": "The run",
   "z": 0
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
   "does": "What a permit clerk types, in plain words. The agent has to work out which lookups it needs.",
   "fails": "A vague question can send the agent to the wrong tool. The answer should say what it looked up.",
   "scenarios": [
    "happy",
    "wrong-tool"
   ]
  },
  {
   "id": "model",
   "col": 1,
   "kind": "llm",
   "name": "Model (ChatAnthropic)",
   "lane": "run",
   "size": "l",
   "parts": [
    "Thought",
    "Tool request",
    "Final answer"
   ],
   "does": "Reads the conversation and either asks for a tool by name with arguments, or answers. It never runs anything itself.",
   "fails": "It picks tools by their names and descriptions. Vague descriptions lead to the wrong tool.",
   "scenarios": [
    "happy",
    "wrong-tool"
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
   "does": "The code that create_agent runs for you. If the model asks for a tool, run it and hand back the result. If the model answers, stop. If it reaches the step limit, stop.",
   "fails": "Without a step limit, a model that keeps asking for the same tool runs until you stop it.",
   "scenarios": [
    "happy",
    "wrong-tool"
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
    "happy",
    "wrong-tool"
   ]
  },
  {
   "id": "answer",
   "col": 4,
   "kind": "doc",
   "name": "Answer",
   "lane": "run",
   "size": "s",
   "does": "The reply the clerk reads, based on what the tools returned.",
   "fails": "An answer the tools don't support is a guess. Day 4 adds a draft that names its gaps.",
   "scenarios": [
    "happy",
    "wrong-tool"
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
   "from": "tools",
   "to": "model",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: two lookups, then an answer",
   "blurb": "The model picks each tool from what the last one returned.",
   "variants": [
    {
     "id": "happy",
     "name": "Two lookups",
     "steps": [
      {
       "run": "request",
       "note": "what's left before LK-P-2042 can close?",
       "log": "A clerk asks about LK-P-2042, the deck permit: what's left before it can close?"
      },
      {
       "go": "request>model"
      },
      {
       "pass": "model",
       "note": "asks for get_permit",
       "log": "The model reads the tool descriptions and asks for get_permit first. It only asks. Your code runs the tool",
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
       "log": "get_permit(\"LK-P-2042\") returns: in review, deck. That doesn't say what's left, so the loop goes round again",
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
       "note": "tool request",
       "log": "",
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
       "note": "list_inspections",
       "log": "This time the model asks for list_inspections(\"LK-P-2042\"). It returns: footing passed, framing failed, final not scheduled",
       "open": true,
       "parts": [
        "idle",
        "pass"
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
       "log": "Now the model answers instead of asking for a tool, so the loop stops",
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
       "log": "Framing failed. It needs a re-inspection, then the final inspection"
      },
      {
       "end": "ok",
       "title": "A loop with limits",
       "text": "The model picks each lookup. Your code runs it, and stops when the model answers or the step limit is reached."
      }
     ]
    }
   ]
  },
  {
   "id": "wrong-tool",
   "name": "Advanced, optional: vague descriptions pick the wrong tool",
   "blurb": "Names and descriptions are the model's only guide to which tool fits.",
   "variants": [
    {
     "id": "wrong-tool",
     "name": "Wrong tool, then fixed",
     "steps": [
      {
       "run": "request",
       "note": "did LK-P-2042 pass framing?",
       "log": "A clerk asks about LK-P-2042, the deck permit: did it pass framing?"
      },
      {
       "go": "request>model"
      },
      {
       "fail": "model",
       "note": "wrong tool",
       "log": "get_permit is described as \"Look up a permit\" and list_inspections as \"Get permit info\". They sound alike, so the model asks for get_permit",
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
       "note": "no inspections",
       "log": "",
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
       "fail": "model",
       "note": "guess",
       "log": "With no inspection data, it answers \"in review with fees paid, so it's on track\"",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "fail"
       ]
      },
      {
       "decide": "tools",
       "question": "What fixes it?",
       "options": [
        "Say what each tool returns and when to use it",
        "Tell the model to try harder"
       ],
       "pick": 0,
       "log": "Rewrite them. list_inspections becomes \"Inspections for one permit, each with its date and result. Use this when asked what has passed or failed\""
      },
      {
       "pass": "model",
       "note": "tool request",
       "log": "",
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
       "note": "list_inspections",
       "log": "list_inspections(\"LK-P-2042\") returns: framing failed",
       "open": true,
       "parts": [
        "idle",
        "pass"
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
       "log": "Framing failed. It needs a re-inspection"
      },
      {
       "end": "warn",
       "title": "Fixed by words, not code",
       "text": "The tools were fine. The descriptions decided which one ran."
      }
     ]
    }
   ]
  }
 ]
};
