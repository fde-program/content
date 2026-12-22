/* w03d3-flow.js: Week 3 Day 3’s flow on the made-up practice client, Lakeside County Permit Office (from the approved draft v18). */
export default {
 "id": "w03d3-flow",
 "title": "Day 3: a person approves the write",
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
   "id": "memory",
   "label": "What it keeps",
   "z": -2.8
  },
  {
   "id": "act",
   "label": "Changing records",
   "z": 5.2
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
   "does": "What a permit clerk types, in plain words. Today it asks for a change, not only a lookup.",
   "fails": "Asking is not permission. Nothing is booked until a person approves.",
   "scenarios": [
    "happy",
    "restart"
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
    "restart"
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
    "happy",
    "restart"
   ]
  },
  {
   "id": "approve",
   "col": 3,
   "kind": "person",
   "name": "A reviewer approves",
   "lane": "guard",
   "size": "s",
   "parts": [
    "Approve",
    "Edit",
    "Reject with reason"
   ],
   "does": "Middleware is code that runs around every tool call. LangChain's HumanInTheLoopMiddleware stops the run before schedule_inspection, once for each booking. The client decides who may approve: at Lakeside, clerk-12 reviews bookings, other districts' included.",
   "fails": "A rejection without a reason leaves the next reviewer guessing. Keep the reason yourself.",
   "scenarios": [
    "happy",
    "restart"
   ]
  },
  {
   "id": "checkpoint",
   "col": 3,
   "kind": "flag",
   "name": "Checkpointer",
   "lane": "memory",
   "parts": [
    "Thread id",
    "Saved pause"
   ],
   "does": "Saves the paused run under its thread_id (the conversation's id), so the reviewer can answer later and the run picks up where it stopped.",
   "fails": "An in-memory checkpointer forgets everything on restart. A database checkpointer survives the night.",
   "scenarios": [
    "happy",
    "restart"
   ]
  },
  {
   "id": "booking",
   "col": 4.4,
   "kind": "service",
   "name": "schedule_inspection",
   "lane": "act",
   "does": "The tool that writes. It books an inspection slot, and first checks again that the permit is in the asking clerk's district.",
   "fails": "A resumed run can call it twice. Without a request key that means two bookings.",
   "scenarios": [
    "happy",
    "restart"
   ]
  },
  {
   "id": "dedupe",
   "col": 5.6,
   "kind": "dedupe",
   "name": "Request key",
   "lane": "act",
   "size": "s",
   "does": "A key built from the request id, which your server issues once when the clerk asks: req-8c1d:LK-P-2041:footing. A second call with the same key gets the first booking back instead of making another.",
   "fails": "A random key made inside the tool changes on every retry, so it stops nothing.",
   "scenarios": [
    "happy",
    "restart"
   ]
  },
  {
   "id": "answer",
   "col": 6,
   "kind": "doc",
   "name": "Answer",
   "lane": "run",
   "size": "s",
   "does": "The reply the clerk reads, based on what the tools returned.",
   "fails": "Saying “booked” before the tool confirms it is a promise nobody kept.",
   "scenarios": [
    "happy",
    "restart"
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
   "to": "approve"
  },
  {
   "from": "approve",
   "to": "checkpoint"
  },
  {
   "from": "approve",
   "to": "booking"
  },
  {
   "from": "booking",
   "to": "dedupe"
  },
  {
   "from": "loop",
   "to": "answer"
  },
  {
   "from": "booking",
   "to": "model",
   "hidden": true
  },
  {
   "from": "checkpoint",
   "to": "approve",
   "hidden": true
  },
  {
   "from": "approve",
   "to": "model",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: approved, booked once",
   "blurb": "Pause, approve, book.",
   "variants": [
    {
     "id": "happy",
     "name": "Approved",
     "steps": [
      {
       "run": "request",
       "note": "book footing on LK-P-2041, Monday at 9",
       "log": "clerk-07 asks: book the footing inspection on LK-P-2041, the home-addition permit, for Monday at 9"
      },
      {
       "go": "request>model"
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
       "note": "gated",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "loop>approve"
      },
      {
       "wait": "approve",
       "note": "waiting",
       "log": "The model asks for schedule_inspection. The run stops before the tool runs and waits for a person",
       "open": true,
       "parts": [
        "idle",
        "idle",
        "idle"
       ]
      },
      {
       "go": "approve>checkpoint"
      },
      {
       "pass": "checkpoint",
       "note": "saved",
       "log": "The stopped run is saved in a database, so the reviewer can answer hours later, even after a restart",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "checkpoint>approve"
      },
      {
       "pass": "approve",
       "note": "approved",
       "log": "clerk-12, who reviews bookings, approves, and the run picks up from the saved pause. (In the lesson, a framing request is rejected, because footing hasn't passed yet)",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "approve>booking"
      },
      {
       "pass": "booking",
       "note": "booked",
       "log": "The tool checks clerk-07's district again, then books the slot under a request key, so a repeat of this request can't book twice"
      },
      {
       "go": "booking>dedupe"
      },
      {
       "pass": "dedupe",
       "note": "new key",
       "log": ""
      },
      {
       "go": "booking>model"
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
       "log": "Booked: footing, Monday at 9"
      },
      {
       "end": "ok",
       "title": "Nothing changes without a person",
       "text": "The run stops, the pause is saved, a person decides, then the tool writes. You can test each part."
      }
     ]
    }
   ]
  },
  {
   "id": "restart",
   "name": "Advanced, optional: the server restarts mid-booking",
   "blurb": "Resuming can run the tool again. A request key stops a second booking.",
   "variants": [
    {
     "id": "restart",
     "name": "Resume and retry",
     "steps": [
      {
       "run": "request",
       "note": "book footing on LK-P-2041, Monday at 9",
       "log": "clerk-07 asks: book the footing inspection on LK-P-2041, the home-addition permit, for Monday at 9"
      },
      {
       "go": "request>model"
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
       "note": "gated",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "loop>approve"
      },
      {
       "wait": "approve",
       "note": "waiting",
       "log": "The model asks for schedule_inspection. The run stops before the tool runs and waits for a person",
       "open": true,
       "parts": [
        "idle",
        "idle",
        "idle"
       ]
      },
      {
       "go": "approve>checkpoint"
      },
      {
       "pass": "checkpoint",
       "note": "saved",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "checkpoint>approve"
      },
      {
       "pass": "approve",
       "note": "approved",
       "log": "clerk-12 approves",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "approve>booking"
      },
      {
       "pass": "booking",
       "note": "booked",
       "log": "The booking is made under its request key, a value that names this one request"
      },
      {
       "go": "booking>dedupe"
      },
      {
       "pass": "dedupe",
       "note": "key saved",
       "log": ""
      },
      {
       "fail": "checkpoint",
       "note": "crash",
       "log": "The server dies before the run saves that step. When it comes back, the saved run is still at the pause, as if nothing had been booked",
       "open": true,
       "parts": [
        "pass",
        "fail"
       ]
      },
      {
       "go": "checkpoint>approve"
      },
      {
       "go": "approve>booking"
      },
      {
       "recover": "booking",
       "note": "runs again",
       "log": ""
      },
      {
       "go": "booking>dedupe"
      },
      {
       "recover": "dedupe",
       "note": "same key",
       "log": "Your server resumes the run with the approval it already recorded, so the tool runs again with the same key, req-8c1d:LK-P-2041:footing. The permit system knows that key and hands back the first booking"
      },
      {
       "go": "booking>model"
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
       "log": "Booked once: footing, Monday at 9"
      },
      {
       "end": "warn",
       "title": "Assume every write can run twice",
       "text": "Build the key from a request id your server issues once, never a random one, so a retry carries the same key."
      }
     ]
    }
   ]
  }
 ]
};
