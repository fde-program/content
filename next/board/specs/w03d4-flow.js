/* w03d4-flow.js: Week 3 Day 4’s flow on the made-up practice client, Lakeside County Permit Office (from the approved draft v18). */
export default {
 "id": "w03d4-flow",
 "title": "Day 4: memory and honest drafts",
 "lanes": [
  {
   "id": "run",
   "label": "The run",
   "z": 0
  },
  {
   "id": "memory",
   "label": "What it keeps",
   "z": -2.8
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
   "does": "What a permit clerk types, in plain words, in a new conversation.",
   "fails": "The record may not hold the answer. The reply has to say so.",
   "scenarios": [
    "happy",
    "not-migrated"
   ]
  },
  {
   "id": "store",
   "col": 1,
   "kind": "db",
   "name": "Memory store",
   "lane": "memory",
   "parts": [
    "One folder per clerk",
    "Approved preferences only"
   ],
   "does": "Keeps a few preferences for each clerk across conversations. A namespace is the folder they're filed under, here (\"lakeside\", \"clerk-07\", \"prefs\"), and your server picks it. The client signs off which preferences may be kept.",
   "fails": "Let the model pick the folder, or save free text, and memory starts keeping things nobody approved.",
   "scenarios": [
    "happy",
    "not-migrated"
   ]
  },
  {
   "id": "model",
   "col": 1.4,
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
    "not-migrated"
   ]
  },
  {
   "id": "loop",
   "col": 2.6,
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
    "not-migrated"
   ]
  },
  {
   "id": "tools",
   "col": 3.8,
   "kind": "service",
   "name": "Read tools",
   "lane": "run",
   "parts": [
    "get_permit",
    "list_inspections"
   ],
   "does": "Your code. get_permit returns status, address, permit type, applicant id and fees paid. list_inspections returns each inspection with its date and result, or says why it has none.",
   "fails": "A tool that raises an exception ends the run. Return a readable error the model can act on instead.",
   "scenarios": [
    "happy",
    "not-migrated"
   ]
  },
  {
   "id": "draft",
   "col": 5,
   "kind": "schema",
   "name": "Draft with gaps",
   "lane": "run",
   "parts": [
    "Summary",
    "Next step",
    "Known gaps"
   ],
   "does": "The reply fills in named fields (LangChain's response_format): a summary, a next step, and known_gaps, where each gap says what's missing, why, and where a person could check.",
   "fails": "A draft without a gaps field fills holes with plausible guesses.",
   "scenarios": [
    "happy",
    "not-migrated"
   ]
  },
  {
   "id": "answer",
   "col": 6.2,
   "kind": "doc",
   "name": "Answer",
   "lane": "run",
   "size": "s",
   "does": "The reply the clerk reads, based on what the tools returned.",
   "fails": "An answer the tools don't support is a guess. That is what known_gaps is for.",
   "scenarios": [
    "happy",
    "not-migrated"
   ]
  }
 ],
 "edges": [
  {
   "from": "request",
   "to": "model"
  },
  {
   "from": "store",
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
   "to": "draft"
  },
  {
   "from": "draft",
   "to": "answer"
  },
  {
   "from": "tools",
   "to": "model",
   "hidden": true
  },
  {
   "from": "model",
   "to": "store",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: a remembered layout",
   "blurb": "Memory shapes how it answers. The facts still come from the tools.",
   "variants": [
    {
     "id": "happy",
     "name": "Remembered",
     "steps": [
      {
       "run": "request",
       "note": "next steps for LK-P-2042?",
       "log": "clerk-07 said in an earlier conversation that they like checklists, and the agent saved that. Now they start a new one about LK-P-2042, the deck permit"
      },
      {
       "go": "request>model"
      },
      {
       "pass": "store",
       "note": "layout: checklist",
       "log": "Before the model runs, your server looks in clerk-07's folder and finds the saved layout: checklist",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "store>model"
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
       "log": "list_inspections(\"LK-P-2042\") returns: footing passed, framing failed, final not scheduled",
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
       "note": "draft",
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
       "go": "loop>draft"
      },
      {
       "pass": "draft",
       "note": "no gaps",
       "log": "The draft has a summary, a next step and known_gaps. Nothing was missing, so known_gaps is empty",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "pass"
       ]
      },
      {
       "go": "draft>answer"
      },
      {
       "pass": "answer",
       "note": "checklist",
       "log": "The next steps for LK-P-2042, laid out as a checklist"
      },
      {
       "end": "ok",
       "title": "Memory changes how, not what",
       "text": "Memory chose the layout. Every fact came from the tools."
      }
     ]
    }
   ]
  },
  {
   "id": "not-migrated",
   "name": "Advanced, optional: the same checklist, with a gap in the record",
   "blurb": "A gap is stated, never filled with a guess.",
   "variants": [
    {
     "id": "not-migrated",
     "name": "Not migrated",
     "steps": [
      {
       "run": "request",
       "note": "has LK-P-2043 had its footing inspection?",
       "log": "clerk-07 asks about LK-P-2043, the garage permit filed on paper before the current system"
      },
      {
       "go": "request>model"
      },
      {
       "pass": "store",
       "note": "layout: checklist",
       "log": "Same clerk, so the same checklist layout loads",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "store>model"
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
       "log": "list_inspections(\"LK-P-2043\") returns an empty list marked not_migrated. The tool says why it's empty, so the model doesn't have to guess",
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
       "note": "draft",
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
       "go": "loop>draft"
      },
      {
       "recover": "draft",
       "note": "gap named",
       "log": "known_gaps: inspection history, not migrated, check the old paper records",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "warn"
       ]
      },
      {
       "go": "draft>answer"
      },
      {
       "pass": "answer",
       "note": "says so",
       "log": "A checklist again, with one line that says: footing inspection, not migrated, check the old paper records"
      },
      {
       "end": "warn",
       "title": "\"Not migrated\" is an answer",
       "text": "Not migrated is different from not done. Memory still chose the layout, and it never hides a gap."
      }
     ]
    }
   ]
  }
 ]
};
