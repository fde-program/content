/* client-lead-data.js: the editorial layer of the client lead workspace (next/client-lead.html), taken from the
   locked direction D mockup (site-redesign/d/client.html, its #cl-data block and its requirement articles).
   It holds only what the mockup derived from window.CLIENT: each week's short label, the one-line ask, the
   deliverable split into checklist items, and each handover file's name, kind and sub-label.
   The full text (ask, handover, questions, stated problems, quota) stays in client-delivery-data.js.
   tools/build-client-lead.cjs checks every line here against window.CLIENT and fails if they drift.
   One exception: a week's "pin" is the lead service's own ask (fde-backend src/leads/weeks.data.js), shown in the
   chat's pinned ask when the live ask has not loaded. Week 1 pins JVM-101, the budgeted model gateway (Charles, Dec 6). */
window.CLIENT_LEAD = {
 "projects": {
  "juniper-vale": {
   "client": "insurance",
   "label": "Juniper Vale Mutual Loss Desk",
   "team": "Solo",
   "sponsor": "Claims operations sponsor",
   "weeks": [
    1,
    2,
    3,
    4,
    5
   ]
  },
  "morrowfield": {
   "client": "payments",
   "label": "Morrowfield Payment Control",
   "team": "Team",
   "sponsor": "Payment operations sponsor",
   "weeks": [
    6,
    7,
    8,
    9,
    10
   ]
  }
 },
 "weeks": {
  "1": {
   "e": "juniper-vale",
   "label": "Budgeted summary gateway",
   "askLine": "Could you get us a short evidence summary for each claim before morning review?",
   "pin": {
    "id": "JVM-101",
    "title": "Put a budgeted model gateway behind claim summaries",
    "request": "The claims director wants a concise evidence summary before morning review, but the starter must remain useful when no provider is configured."
   },
   "deliverHead": "",
   "deliverParts": [
    "A budgeted model gateway behind ModelGateway (timeout, retry w/ backoff, structured-output parsing with a prompt version, a per-request output ceiling, a token/cost record)",
    "The local rules provider kept as the tested default, with an explicit fallback signal",
    "Summaries that state the unmigrated-limit gap on generation-1 claims, never a made-up amount",
    "A debt-log entry naming the migration and data-exposure findings in business-risk terms"
   ],
   "deliverNote": "Not a chatbot: the safe gateway + the finding.",
   "files": [
    {
     "name": "The starter repository",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "training/change_requests.json",
     "kind": "ticket",
     "sub": "Ticket JVM-101"
    },
    {
     "name": "app/modernization/contracts.py",
     "kind": "code",
     "sub": "The seam"
    },
    {
     "name": "app/modernization/local_baseline.py",
     "kind": "code",
     "sub": "Contractor’s placeholder"
    },
    {
     "name": "Records manager’s note",
     "kind": "doc",
     "sub": "Memo"
    },
    {
     "name": "Model access",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "2": {
   "e": "juniper-vale",
   "label": "Finding the right evidence",
   "askLine": "Could you make finding the right evidence on a claim less painful, and show me how we'd know it's actually finding the right thing?",
   "deliverHead": "",
   "deliverParts": [
    "A demo on real claims where every answer cites the exact evidence note",
    "Your own test cases with the misses shown, not one average score",
    "The spec, user stories and tickets you wrote for it",
    "Anything in our data you think I should know about"
   ],
   "deliverNote": "",
   "files": [
    {
     "name": "Your fork of the starter repository",
     "kind": "code",
     "sub": "Repository"
    },
    {
     "name": "Evidence operations lead's message",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Claims adjuster's message",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "training/evaluation/rag_cases.json",
     "kind": "code",
     "sub": "Contractor’s"
    },
    {
     "name": "Data architect's message",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "3": {
   "e": "juniper-vale",
   "label": "Next-request assistant",
   "askLine": "Could you give them an assistant that looks at a claim, tells them what's missing, and drafts the request?",
   "deliverHead": "",
   "deliverParts": [
    "A demo of the assistant on a few real claims, including an overnight partner claim",
    "Your answer on whether it should send requests by itself",
    "The spec, user stories and tickets you wrote for it"
   ],
   "deliverNote": "",
   "files": [
    {
     "name": "Technical lead's message",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Claims manager's message",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Security engineer's message",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "4": {
   "e": "juniper-vale",
   "label": "Storm-morning intake",
   "askLine": "Could you show me how we'd get through a morning like that, and tell me honestly whether a team of agents is the answer?",
   "deliverHead": "",
   "deliverParts": [
    "A replay of the storm morning through your design",
    "Your honest answer to the board on where agents earn a place and where they don't",
    "Proof the partner connection behaves exactly as before",
    "The spec, user stories and tickets you wrote for it"
   ],
   "deliverNote": "",
   "files": [
    {
     "name": "Storm-morning replay",
     "kind": "log",
     "sub": "Log or report"
    },
    {
     "name": "Vendor slide",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Finance partner's message",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "5": {
   "e": "juniper-vale",
   "label": "How claims connect",
   "askLine": "I want to be able to see how claims, policies, places and evidence connect",
   "deliverHead": "",
   "deliverParts": [
    "A demo that answers at least one real question about how the Alder Fork claims connect",
    "Your data model and why you chose it",
    "What you decided the data can't tell us",
    "The spec, user stories and tickets you wrote for it, closing the solo engagement with the Week 6 handover package"
   ],
   "deliverNote": "",
   "files": [
    {
     "name": "Claims architect's message",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Compliance analyst's message",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Platform lead's message",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "6": {
   "e": "morrowfield",
   "label": "Payment ordering and idempotency",
   "askLine": "We want one event flow they can all read, with replay when something goes wrong.",
   "deliverHead": "Commit ADR-P2-001 plus the Week 6 event-flow design",
   "deliverParts": [
    "Topic/key/partition reasoning traced to the finance ordering rule",
    "Consumer-group layout for the three readers",
    "Retry/DLQ contract for the poison path",
    "The duplicate-posting evidence wired into an idempotency plan"
   ],
   "deliverNote": "",
   "files": [
    {
     "name": "Platform note",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Ledger excerpt for one incident",
     "kind": "ticket",
     "sub": "Ticket or memo"
    },
    {
     "name": "Initiation code excerpt",
     "kind": "log",
     "sub": "Log or report"
    },
    {
     "name": "Reconciliation report R-77",
     "kind": "log",
     "sub": "Log or report"
    },
    {
     "name": "Finance rule memo",
     "kind": "ticket",
     "sub": "Ticket or memo"
    },
    {
     "name": "ADR template ADR-P2-001",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "7": {
   "e": "morrowfield",
   "label": "Reviewable infrastructure",
   "askLine": "Before we grow this estate, give me infrastructure the team can review, rebuild, and roll back on paper.",
   "deliverHead": "The Week 7 delivery package",
   "deliverParts": [
    "Reviewed plan transcript with consequence annotations",
    "State/secrets design",
    "Idempotence evidence (first/second/drift runs)",
    "Promotion gate contract with named human approval bound to plan identity",
    "The rebuild tabletop record"
   ],
   "deliverNote": "XY reframe, live: the ask was 'make servers safe to touch'; the deliverable shows the reviewable system that replaces touching servers.",
   "files": [
    {
     "name": "Environment inventory",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Incident memo MP-312",
     "kind": "ticket",
     "sub": "Ticket or memo"
    },
    {
     "name": "A contractor’s Terraform fragment",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Ansible attempt",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Handover carry-over from the solo engagement",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Change-control note",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "8": {
   "e": "morrowfield",
   "label": "Actionable telemetry",
   "askLine": "Define what we actually promise — freshness, correctness, cost — and wire the evidence so that when something breaks, someone can act before finance notices.",
   "deliverHead": "The Week 8 reliability package",
   "deliverParts": [
    "SRE-08-01 signal/SLO register for the payment-advise path",
    "Error-budget policy with named actions",
    "OTel correlation contract (trace context through event headers, payload-free spans)",
    "Drift register",
    "The incident-timeline rehearsal from the synthetic stale-advice case"
   ],
   "deliverNote": "",
   "files": [
    {
     "name": "Dashboard screenshot week 41",
     "kind": "log",
     "sub": "Log or report"
    },
    {
     "name": "Current telemetry config",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "SLO draft from a previous attempt",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Cost report",
     "kind": "log",
     "sub": "Log or report"
    },
    {
     "name": "Audit note",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "9": {
   "e": "morrowfield",
   "label": "Governance evidence",
   "askLine": "Threat-model what you actually built, show me least privilege on every tool the assistant can touch, and map our obligations to evidence a reviewer can reconstruct.",
   "deliverHead": "The Week 9 audit package",
   "deliverParts": [
    "SEC-09-01 threat-path record with denial retest evidence",
    "Least-privilege redesign of the tool boundary with logged denials",
    "GOV-09-03 obligation-to-evidence map",
    "The permissioned red-team record with remediation + retest",
    "The disposition table for the committee readout"
   ],
   "deliverNote": "",
   "files": [
    {
     "name": "Capability inventory",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Tool config",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Governance row from the last review",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Red-team note from a peer team",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Risk-committee requirement",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  },
  "10": {
   "e": "morrowfield",
   "label": "Reversible handoff",
   "askLine": "I need a rollout plan my operations team can reverse at 2am without calling you, a rehearsal that proves the candidate we ship is the candidate we tested, and a handoff my engineers own by Friday.",
   "deliverHead": "The Week 10 closure",
   "deliverParts": [
    "REL-10-01 rollout/rollback record (trigger, authority, pinned prior version, data-compat statement, drill log with recovery verification)",
    "The candidate-current rehearsal evidence",
    "The operable handoff package another engineer can run",
    "HANDOFF-10-05 — the two-audience showcase with the placement defense’s assumptions visible"
   ],
   "deliverNote": "",
   "files": [
    {
     "name": "Rollout draft from ops",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Release-rehearsal log",
     "kind": "log",
     "sub": "Log or report"
    },
    {
     "name": "Rollback sentence in the runbook",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Handoff shelf",
     "kind": "doc",
     "sub": "Note"
    },
    {
     "name": "Showcase slide draft",
     "kind": "doc",
     "sub": "Note"
    }
   ]
  }
 }
};
