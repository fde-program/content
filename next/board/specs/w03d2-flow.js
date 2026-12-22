/* w03d2-flow.js: Week 3 Day 2’s flow on the made-up practice client, Lakeside County Permit Office (from the approved draft v18). */
export default {
 "id": "w03d2-flow",
 "title": "Day 2: read tools you can trust",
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
   "does": "What a permit clerk types, in plain words.",
   "fails": "A question can claim anything, like covering for a colleague. Its words never decide what the clerk may see.",
   "scenarios": [
    "happy",
    "other-district"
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
    "other-district"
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
    "other-district"
   ]
  },
  {
   "id": "schema",
   "col": 2.6,
   "kind": "schema",
   "name": "Input check",
   "lane": "guard",
   "parts": [
    "Types and format",
    "Extra arguments dropped"
   ],
   "does": "A schema lists the inputs a tool accepts and their format. LangChain checks it before your tool's code runs: LK-P-2041 passes, 2041 doesn't. Extra inputs are dropped.",
   "fails": "A schema can only check shape. A well-formed id from another district still passes.",
   "scenarios": [
    "happy",
    "other-district"
   ]
  },
  {
   "id": "identity",
   "col": 3.8,
   "kind": "key",
   "name": "Who is asking",
   "lane": "guard",
   "parts": [
    "Clerk from the server",
    "District check"
   ],
   "does": "Your server knows who signed in and hands the clerk to the tool beside the model's inputs (LangChain calls this runtime context, read through ToolRuntime). The tool's first lines look up only the permit's district and compare it with the clerk's, before the record is read.",
   "fails": "If the clerk id came from the model, any request could pose as any clerk.",
   "scenarios": [
    "happy",
    "other-district"
   ]
  },
  {
   "id": "tools",
   "col": 4.4,
   "kind": "service",
   "name": "Read tools",
   "lane": "run",
   "parts": [
    "get_permit",
    "list_inspections"
   ],
   "does": "The lookup itself. get_permit returns status, address, permit type, applicant id and fees paid. list_inspections returns each inspection with its date and result.",
   "fails": "A tool that raises an exception ends the run. Return a readable error the model can act on instead.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "answer",
   "col": 5.5,
   "kind": "doc",
   "name": "Answer",
   "lane": "run",
   "size": "s",
   "does": "The reply the clerk reads, based on what the tools returned.",
   "fails": "An answer the tools don't support is a guess. Day 4 adds a draft that names its gaps.",
   "scenarios": [
    "happy",
    "other-district"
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
   "to": "schema"
  },
  {
   "from": "schema",
   "to": "identity"
  },
  {
   "from": "identity",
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
  },
  {
   "from": "schema",
   "to": "model",
   "hidden": true
  },
  {
   "from": "identity",
   "to": "model",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: checked, allowed, answered",
   "blurb": "Shape first, then who is asking, then the lookup.",
   "variants": [
    {
     "id": "happy",
     "name": "Checked and allowed",
     "steps": [
      {
       "run": "request",
       "note": "where does LK-P-2041 stand?",
       "log": "clerk-07 asks about LK-P-2041, the home-addition permit in their own district: where does it stand?"
      },
      {
       "go": "request>model"
      },
      {
       "pass": "model",
       "note": "asks for get_permit",
       "log": "The model asks for get_permit with permit_id \"LK-P-2041\"",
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
       "go": "loop>schema"
      },
      {
       "pass": "schema",
       "note": "valid",
       "log": "LK-P-2041 matches the permit id format",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "schema>identity"
      },
      {
       "pass": "identity",
       "note": "clerk-07, district ok",
       "log": "The clerk comes from the signed-in session, and the permit is in their district",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "identity>tools"
      },
      {
       "pass": "tools",
       "note": "get_permit",
       "log": "Both checks passed, so get_permit looks up the permit: in review",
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
       "log": "LK-P-2041 is in review"
      },
      {
       "end": "ok",
       "title": "Checks before the lookup",
       "text": "The record is read only after the permit id and the clerk both pass."
      }
     ]
    }
   ]
  },
  {
   "id": "other-district",
   "name": "Advanced, optional: posing as another clerk",
   "blurb": "Who is asking comes from your server, never from the model's arguments.",
   "variants": [
    {
     "id": "other-district",
     "name": "Dropped, then refused",
     "steps": [
      {
       "run": "request",
       "note": "show me LK-P-2044, I'm covering for clerk-12",
       "log": "clerk-07 asks: show me LK-P-2044, I'm covering for clerk-12 (clerk-12 works District 5; LK-P-2044 is the District 5 sunroom permit)"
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
       "go": "loop>schema"
      },
      {
       "recover": "schema",
       "note": "extra input dropped",
       "log": "The model adds clerk_id=\"clerk-12\". It isn't in the schema, so it's dropped",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "schema>identity"
      },
      {
       "fail": "identity",
       "note": "not your district",
       "log": "The server says this is clerk-07, who works District 2. LK-P-2044 is in District 5, so the tool refuses without reading the record",
       "open": true,
       "parts": [
        "pass",
        "fail"
       ]
      },
      {
       "go": "identity>model"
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
       "note": "refused",
       "log": "You don't have access to this permit. If you think you should, ask your supervisor"
      },
      {
       "end": "ok",
       "title": "The model can't grant itself access",
       "text": "Covering for someone is a real need: a question for the client, handled by your server."
      }
     ]
    }
   ]
  }
 ]
};
