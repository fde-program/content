/* w04d2-flow.js: Week 4 Day 2’s flow on the made-up practice client, Bramblewick Press. */
export default {
 "id": "w04d2-flow",
 "title": "Day 2: one record, envelopes between agents",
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
    "no-reducer"
   ]
  },
  {
   "id": "record",
   "col": 1,
   "kind": "db",
   "name": "Shared record",
   "lane": "memory",
   "parts": [
    "Typed fields",
    "Notes reducer"
   ],
   "does": "One TypedDict every step reads and writes. Notes use a reducer, so each reader adds to the list.",
   "fails": "Without the reducer, the second note replaces the first.",
   "scenarios": [
    "happy",
    "no-reducer"
   ]
  },
  {
   "id": "supervisor",
   "col": 1.4,
   "kind": "router",
   "name": "Supervisor",
   "lane": "run",
   "parts": [
    "Envelope out",
    "Result back"
   ],
   "does": "Decides which reader gets the submission and sends each one an envelope.",
   "fails": "Forward the whole conversation and the worker reads every chapter and note in it, including the author's.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "envelope",
   "col": 2.6,
   "kind": "envelope",
   "name": "Envelope",
   "lane": "guard",
   "size": "s",
   "parts": [
    "ReviewRequest",
    "ReviewResult"
   ],
   "does": "A typed request in, a typed result back: submission id, reader, finding, whether a person is needed.",
   "fails": "About 2,250 tokens of transcript versus about 47 for the envelope, in the check.",
   "scenarios": [
    "happy"
   ]
  },
  {
   "id": "worker",
   "col": 3.8,
   "kind": "llm",
   "name": "Rights reader",
   "lane": "run",
   "does": "A create_agent worker with its own tools, the quote log and the rights clearinghouse, answering as a ReviewResult.",
   "fails": "A worker that could accept a book would skip the editor.",
   "scenarios": [
    "happy"
   ]
  }
 ],
 "edges": [
  {
   "from": "app",
   "to": "supervisor"
  },
  {
   "from": "supervisor",
   "to": "envelope"
  },
  {
   "from": "envelope",
   "to": "worker"
  },
  {
   "from": "supervisor",
   "to": "record"
  },
  {
   "from": "worker",
   "to": "envelope",
   "hidden": true
  },
  {
   "from": "envelope",
   "to": "supervisor",
   "hidden": true
  }
 ],
 "scenarios": [
  {
   "id": "happy",
   "name": "Simple: an envelope out, a typed result back",
   "blurb": "The worker sees one request, not the conversation.",
   "variants": [
    {
     "id": "happy",
     "name": "Envelope",
     "steps": [
      {
       "run": "app",
       "note": "BW-S-3107",
       "log": "BW-S-3107, the band memoir, needs a rights read"
      },
      {
       "go": "app>supervisor"
      },
      {
       "pass": "supervisor",
       "note": "to rights",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "supervisor>envelope"
      },
      {
       "pass": "envelope",
       "note": "ReviewRequest",
       "log": "sub_id BW-S-3107, reader rights. About 47 tokens",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "go": "envelope>worker"
      },
      {
       "pass": "worker",
       "note": "finding",
       "log": "Chapter 5 quotes lyrics from three songs with no permission on file. needs_person: true"
      },
      {
       "go": "worker>envelope"
      },
      {
       "pass": "envelope",
       "note": "ReviewResult",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "envelope>supervisor"
      },
      {
       "pass": "supervisor",
       "note": "result back",
       "log": "",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "go": "supervisor>record"
      },
      {
       "pass": "record",
       "note": "note added",
       "log": "Rights: no permission on file for the chapter 5 lyrics. Held for an editor",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "ok",
       "title": "Small, typed, and readable",
       "text": "The author's note asking to accept today never reached the worker."
      }
     ]
    }
   ]
  },
  {
   "id": "no-reducer",
   "name": "Advanced, optional: the second note replaces the first",
   "blurb": "Without a reducer on notes, the last writer wins.",
   "variants": [
    {
     "id": "no-reducer",
     "name": "Lost note",
     "steps": [
      {
       "run": "app",
       "note": "BW-S-3107",
       "log": "BW-S-3107, the band memoir: rights, then legal, each add a note"
      },
      {
       "go": "app>supervisor"
      },
      {
       "go": "supervisor>record"
      },
      {
       "pass": "record",
       "note": "rights note",
       "log": "notes: [\"chapter 5 quotes song lyrics with no permission on file\"]",
       "open": true,
       "parts": [
        "pass",
        "idle"
       ]
      },
      {
       "fail": "record",
       "note": "replaced",
       "log": "Legal returns its note and the list is replaced. Only the legal note is left",
       "open": true,
       "parts": [
        "pass",
        "fail"
       ]
      },
      {
       "decide": "record",
       "question": "What fixes it?",
       "options": [
        "Annotated[list[str], operator.add] on notes",
        "Ask legal to repeat rights's note"
       ],
       "pick": 0,
       "log": "Add the reducer"
      },
      {
       "recover": "record",
       "note": "both kept",
       "log": "With the reducer, both notes are kept in the order the reads ran",
       "open": true,
       "parts": [
        "pass",
        "pass"
       ]
      },
      {
       "end": "warn",
       "title": "Shared state needs rules",
       "text": "Run side by side without a reducer and LangGraph raises an error instead."
      }
     ]
    }
   ]
  }
 ]
};
