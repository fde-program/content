/* w04d4-flow.js: Week 4 Day 4’s flow on the made-up practice client, Bramblewick Press. */
export default {
 "id": "w04d4-flow",
 "title": "Day 4: a lead, a helper, and holds that last",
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
  },
  {
   "id": "guard",
   "label": "Checks and people",
   "z": 2.8
  }
 ],
 "nodes": [
  {
   "id": "lead",
   "col": 0,
   "kind": "llm",
   "name": "Deep Agent lead",
   "lane": "run",
   "parts": [
    "task",
    "write_file",
    "send_report"
   ],
   "does": "Plans the rush report, hands reading to a subagent, writes the file.",
   "fails": "Reading every note itself fills its context.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "helper",
   "col": 0.6,
   "kind": "llm",
   "name": "notes-reader",
   "lane": "memory",
   "size": "s",
   "does": "A subagent with its own context and get_review_notes. Reads the long notes and returns one line per submission.",
   "fails": "A vague description and the lead won't know when to use it.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "file",
   "col": 1.4,
   "kind": "doc",
   "name": "/rush_report.md",
   "lane": "memory",
   "size": "s",
   "does": "The report file in the agent's file system.",
   "fails": "Raw notes pasted in here would reach whoever reads it.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "approve",
   "col": 2,
   "kind": "person",
   "name": "Approval",
   "lane": "guard",
   "size": "s",
   "parts": [
    "Approve",
    "Edit",
    "Reject"
   ],
   "does": "interrupt_on pauses before send_report runs, showing the exact recipient and text.",
   "fails": "Approving a summary instead of the arguments lets a different message go out.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "trace",
   "col": 2.5,
   "kind": "chart",
   "name": "LangSmith trace",
   "lane": "run",
   "parts": [
    "Which agent failed",
    "What each cost"
   ],
   "does": "LangSmith is LangChain's tracing tool. A trace records one run while it happens: every agent, model call and tool call, each inside the one that called it. Settings in .env turn it on, not code.",
   "fails": "If you send real client text, it ends up on LangSmith's servers. Use made-up data only.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "hold",
   "col": 3.2,
   "kind": "lock",
   "name": "Hold table",
   "lane": "guard",
   "parts": [
    "Who set it",
    "Why"
   ],
   "does": "Your own table. check_hold pauses while a hold exists, every time the run wakes.",
   "fails": "A flag in graph state lifts on anyone's resume.",
   "scenarios": [
    "hold"
   ]
  },
  {
   "id": "ckpt",
   "col": 3.6,
   "kind": "flag",
   "name": "Checkpointer",
   "lane": "memory",
   "parts": [
    "Saved branches",
    "Saved pause"
   ],
   "does": "SqliteSaver keeps the pause and every finished branch across a restart.",
   "fails": "In memory only, a restart forgets the pause and the finished work.",
   "scenarios": [
    "happy",
    "hold"
   ]
  },
  {
   "id": "odette",
   "col": 4.4,
   "kind": "person",
   "name": "Odette, managing editor",
   "lane": "guard",
   "size": "s",
   "does": "Takes anything unusual: over the cap, over budget, past the step limit, or held.",
   "fails": "If odd cases go nowhere, they loop or vanish.",
   "scenarios": [
    "hold"
   ]
  }
 ],
 "edges": [
  {
   "from": "lead",
   "to": "helper"
  },
  {
   "from": "lead",
   "to": "file"
  },
  {
   "from": "lead",
   "to": "approve"
  },
  {
   "from": "lead",
   "to": "trace"
  },
  {
   "from": "hold",
   "to": "odette"
  },
  {
   "from": "hold",
   "to": "ckpt"
  },
  {
   "from": "helper",
   "to": "lead",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: the report, read by a helper, sent on approval",
   "blurb": "Long reader notes stay with the helper; the send waits for a person.",
   "variants": [
    {
     "id": "happy",
     "name": "Report",
     "steps": [
      {
       "run": "lead",
       "note": "rush report",
       "log": "The lead plans the evening rush report. LangSmith starts recording the run",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "lead>helper"
      },
      {
       "pass": "helper",
       "note": "two lines",
       "log": "notes-reader reads two submissions' notes and returns one line each"
      },
      {
       "go": "helper>lead"
      },
      {
       "pass": "lead",
       "note": "write",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "pass",
        "idle"
       ]
      },
      {
       "go": "lead>file"
      },
      {
       "pass": "file",
       "note": "written",
       "log": "/rush_report.md, with no raw note text in the lead's messages"
      },
      {
       "go": "lead>approve"
      },
      {
       "wait": "approve",
       "note": "waiting",
       "log": "send_report pauses, saved, and shows the exact text going to Odette",
       "open": true,
       "parts": [
        "idle",
        "idle",
        "idle"
       ]
      },
      {
       "pass": "ckpt",
       "note": "pause saved",
       "log": ""
      },
      {
       "pass": "approve",
       "note": "approved",
       "log": "The editorial assistant on duty approves, and Odette gets the report once",
       "open": true,
       "parts": [
        "pass",
        "idle",
        "idle"
       ]
      },
      {
       "go": "lead>trace"
      },
      {
       "pass": "trace",
       "note": "opened later",
       "log": "If a line in the report looks wrong at 2 AM, open the trace. LangSmith has recorded every agent, model call and tool call since the start, so it shows which agent got it wrong and what each one cost",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "A helper reads, a person approves",
       "text": "The lead planned, delegated and wrote. Only the send had to wait for a person. The trace is how you find what went wrong afterward."
      }
     ]
    }
   ]
  },
  {
   "id": "hold",
   "name": "Advanced, optional: a resume that doesn't lift a hold",
   "blurb": "The hold has an owner, outside the run.",
   "variants": [
    {
     "id": "hold",
     "name": "Held",
     "steps": [
      {
       "run": "hold",
       "note": "the band memoir",
       "log": "A new run reaches BW-S-3107, the band memoir. Odette has it on hold while the author revises",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "hold>ckpt"
      },
      {
       "pass": "ckpt",
       "note": "paused, saved",
       "log": "The run pauses and the pause is saved",
       "open": true,
       "parts": [
        "idle",
        "pass"
       ]
      },
      {
       "fail": "hold",
       "note": "still held",
       "log": "After a restart an editorial assistant resumes it. The hold is still in the table, so it pauses again",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "hold>odette"
      },
      {
       "pass": "odette",
       "note": "released",
       "log": "Only Odette can release it. She does, and the memoir goes on to be read, once"
      },
      {
       "end": "ok",
       "title": "A restart isn't a release",
       "text": "The hold sits in your own table. Kept inside the run, it would have been lifted when the assistant resumed."
      }
     ]
    }
   ]
  }
 ]
};
