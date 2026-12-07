/* client-delivery-data.js: the per-project, per-week client material that next/client-delivery.html shows.
   Copied unchanged from the current page's window.CLIENT (client-delivery.html at the repository root);
   tests/next-client-delivery.test.cjs fails if the two drift, so change both until the current page retires.
   The lesson builders (tools/build-w01d1.cjs, tools/build-lessons.cjs) read each week's client ask from here.

   Two brownfield engagements: Juniper Vale Mutual Loss Desk (fde-pc-insurance-modernization, solo, Weeks 1-5)
   and Morrowfield Payment Control (fde-payments-service-platform, teams of 2-3, Weeks 6-10). Every client,
   person, ticket and record is fictional; each starter is a public repository under fde-program (repo) that learners fork.
   Learner-visible: ask (client message), handover[], dig[] (questions to dig into), stated (known problems),
   deliverable, quota. The hidden problems and facilitator notes live in the trainer guide, outside this
   public repository, and are never shipped in page code.
   Text may hold <code>...</code> and nothing else; client-delivery.js draws that one tag and writes the rest as text. */
window.CLIENT = {
  insurance: {
    label: "Juniper Vale Mutual · Loss Desk",
    short: "P&C claims intake + policy evidence (solo · Weeks 1–5)",
    persona: "Dana Whitfield, Claims Operations Director — Juniper Vale Mutual",
    starter: "Public starter repository <code>fde-program/fde-pc-insurance-modernization</code> · fork it to your own GitHub account, clone your fork, and follow its README to run it locally.",
    repo: "https://github.com/fde-program/fde-pc-insurance-modernization",
    weeks: {
      1: {
        title: "LLM Engineering for Production",
        tie: "Production-grade LLM clients — retries, timeouts, structured output, cost/latency, safe logging.",
        ask: "Welcome to Juniper Vale! Every morning our claims supervisors read every evidence note on every open claim before they hand out work, and after a wind event that queue doubles. Could you get us a short evidence summary for each claim before morning review? It has to keep working when the AI is down or nobody has set it up yet, because the desk can't stop. The last contractor left a placeholder 'summary' that just cuts the notes off, so the plumbing is there. Our older claims all came over to Polaris in the January migration, so the data's clean. Thanks!",
        handover: [
          "The starter repository: one FastAPI modular monolith (policy, claims, evidence, payments and audit) over SQLite, with its own tests. Its README runs it on your laptop.",
          "Ticket <code>JVM-101</code> in <code>training/change_requests.json</code>: \"Put a budgeted model gateway behind claim summaries.\" The local rules provider stays the default and is tested without credentials; summaries come back as validated structured output with a prompt version and an explicit fallback signal.",
          "The seam, <code>ModelGateway</code> in <code>app/modernization/contracts.py</code>: <code>complete(ModelRequest) -> ModelResult</code>, where the result carries provider, model, unit counts, a cost estimate and <code>fallback_used</code>.",
          "The contractor's placeholder, <code>DeterministicSummaryGateway</code> in <code>app/modernization/local_baseline.py</code>. Its docstring: \"Safe local fallback, not an LLM and not a semantic model.\" It keeps the first words of the notes and prints them after \"Deterministic local summary:\".",
          "Records manager's note: \"Two seeded claims predate the Polaris migration. If your summary quotes a dwelling limit on JVM-CL-250902, something fabricated it; that limit never left Polaris.\" Both carry an <code>AS400-*</code> legacy case reference that must not leave the server.",
          "Model access: Day 1 runs on your Claude Team seat and the local rules provider, with no model key. Tuesday to Friday your trainer hands you a short-lived Amazon Bedrock key. Keep it in an environment variable on your laptop, never in the repository, a log or a chat; the tests run without it."
        ],
        dig: [
          "The app builds the placeholder at startup (<code>app/main.py</code>) but no screen shows a summary yet: where should one appear for a supervisor, and how would they tell a model-written summary from a fallback?",
          "Open <code>JVM-CL-250902</code>: what does its coverage snapshot hold for the dwelling limit, and what should a summary say about it?",
          "Which claim fields does a summary actually need, and which (policyholder details, the <code>AS400-*</code> case reference) must never reach a model or a log?",
          "What does a production model call need that a quick demo skips: a timeout, retries with backoff, an output ceiling, a cost record, and what is safe to log?"
        ],
        stated: [
          "Supervisors read every evidence note by hand before assigning work, and surge mornings double the queue.",
          "There is no real summary yet, only the contractor's placeholder."
        ],
        deliverable: "A budgeted model gateway behind <code>ModelGateway</code> (timeout, retry w/ backoff, structured-output parsing with a prompt version, a per-request output ceiling, a token/cost record) + the local rules provider kept as the tested default, with an explicit fallback signal + summaries that state the unmigrated-limit gap on generation-1 claims, never a made-up amount + a debt-log entry naming the migration and data-exposure findings in business-risk terms. Not a chatbot: the safe gateway + the finding."
      },
      2: {
        title: "RAG & Knowledge Retrieval",
        tie: "Retrieval pipelines, chunking/embeddings, and eval harnesses for retrieval quality.",
        ask: "Adjusters keep re-reading whole claim files to find one prior endorsement or injury record. Could you build a retrieval helper that surfaces the most relevant policy and claim history the moment a claim opens? The last contractor left a 'gold set' of example questions with expected answers — looked great in his demo. I exported part of our policies and claims tables for you. Budget heads-up: our AI allowance is basically one Pro plan.",
        handover: [
          "Export <code>policyholders.csv</code>. Three rows stand out: <code>1042 | Maria Delgado | 1971-03-02</code>, <code>1330 | Maria Delgato | 1971-03-02</code>, <code>1588 | M. Delgado | 1971-02-03</code> — different policyholder IDs, same address and phone, all created through self-service FNOL.",
          "Export <code>claims.csv</code>: endorsements and injury records are scattered across those three IDs — the prior-surgery record sits only under policyholder <code>1330</code>.",
          "Contractor's <code>goldset.json</code>: query \"show Maria Delgado's prior injury history\" → expected answer cites records from <code>1042</code> only.",
          "Intake config <code>fnol.yaml</code>: <code>self_service_fnol: true</code>, <code>match_key: none</code> (no de-dup on name/DOB at create).",
          "Adjuster ticket JV-160: \"Why does the injury history differ depending on which file I open for the same claimant? One shows the 2019 surgery, another shows nothing.\""
        ],
        dig: [
          "Scan the policyholder export — is each human really one ID, or can one claimant appear three times?",
          "Collect every endorsement and injury record for \"Maria Delgado\" across the data — does any single ID hold the full history?",
          "The contractor's gold set passes. Does passing it prove an adjuster sees a complete record?",
          "What in <code>fnol.yaml</code> lets one person become three separate files?"
        ],
        stated: [
          "Adjusters waste time hunting through claim history.",
          "Retrieval 'looks fine' on the contractor's gold set."
        ],
        quota: "Embedding a large record dump can burn Pro quota. Cap corpus size; embed once and cache — do not re-embed per run.",
        deliverable: "A RAG retrieval eval harness (recall/precision over the gold set) whose report surfaces the fragmentation (duplicate-rate metric, fragment-coverage gap) + a short ADR proposing a claimant match-key approach."
      },
      3: {
        title: "Single-Agent Design + Memory",
        tie: "A single tool-using agent with conversation memory; tool-call design, failure handling.",
        ask: "The Loss Desk hates coverage verification — it's manual back-and-forth against our legacy coverage service for every claim. Can you build a chat assistant that checks coverage for a claim and keeps the visit context as they go? Heads up: coverage 'gets slow' now and then, but it usually sorts itself out. One of the desk leads filed a ticket about a rough Tuesday; I'll forward it, probably nothing.",
        handover: [
          "<code>coverage/check.py</code>: <code>resp = requests.get(COVERAGE_URL, params=...)</code> — no <code>timeout=</code> argument, called inline on the FNOL request path.",
          "Support ticket JV-141: \"Tue 9:00–9:20am the ENTIRE FNOL screen froze — the desk couldn't register any claim, not just coverage checks.\"",
          "Legacy-service status note: \"Degradation 9:02–9:21am Tuesday — coverage endpoint timeouts.\"",
          "p95 latency chart for <code>/fnol</code>: flat ~600ms all week, one 20-minute spike past 30s Tuesday morning.",
          "Grep of the coverage module: no <code>timeout</code>, no <code>circuit breaker</code>, no <code>cache</code>; the coverage call sits directly on the intake request path."
        ],
        dig: [
          "Trace which thread the coverage call runs on — what else waits behind it when the legacy service is slow?",
          "Line up the frozen-screen ticket, the status note, and the latency spike — is it the same 20 minutes?",
          "If coverage is down for 20 minutes, what is the smallest blast radius you'd accept — coverage only, or all of FNOL?",
          "What would let FNOL keep working through a coverage outage (timeout, breaker, last-known-good cache)?"
        ],
        stated: [
          "Coverage verification is painful and manual.",
          "The intake screen 'freezes' sometimes."
        ],
        deliverable: "A single tool-using agent design with conversation memory whose coverage tool carries an explicit deadline, bounded retries, failure classification, and a degraded answer path — plus a characterization note for the JV-141 incident (trigger, masking condition, symptom)."
      },
      4: {
        title: "Multi-Agent Systems & Architecture Defense",
        tie: "Supervisor/swarm patterns, handoffs, budgets, approval gates, and defense of why each agent exists.",
        ask: "The modernization board saw a demo from another vendor with 'a whole team of AI agents' and now asks why our claims triage doesn't work that way. Before anyone buys anything: would a multi-agent design actually help our triage flow — intake summary, coverage verification, evidence request drafting? Give me a defensible answer, not a fashion statement. If agents are worth it, show me where; if not, tell me what we'd do instead.",
        handover: [
          "Triage flow note: FNOL intake summary → coverage verification → evidence request draft → adjuster decision. Volumes: ~400 claims/day, peaks after storms.",
          "Vendor slide (forwarded): \"9 cooperating agents resolve claims end-to-end\" — no budget, latency, or failure figures anywhere.",
          "Current cost sheet: single-model drafting assistant averages $0.04/claim; board ceiling for AI spend is $0.10/claim.",
          "Incident memo JV-203: during the March storm surge, two parallel batch jobs both updated claim statuses and left 61 claims in conflicting states for a day.",
          "Audit requirement note: every status-changing action must be attributable to one owner in the audit table."
        ],
        dig: [
          "Which triage steps are genuinely independent (parallel reads) and which mutate claim state (writes)?",
          "What does JV-203 say about parallel writers in this estate — and what rule would have prevented it?",
          "Where does the $0.10/claim ceiling bite if every handoff round-trips through a supervisor?",
          "What evidence would convince the board an agent earns its place — and what is the honest single-agent alternative?"
        ],
        stated: [
          "The board is excited about 'AI agent teams'.",
          "Nobody has defined what multi-agent would improve."
        ],
        deliverable: "An architecture-defense memo: triage-step dependency map (reads vs writes), a budget/critical-path estimate for 1-vs-N agents against the $0.10 ceiling, the single-threaded-write rule traced to JV-203, an approval gate before any state change, and the recommendation with its flip condition."
      },
      5: {
        title: "Neo4j Knowledge Graphs & Context Engineering",
        tie: "Property-graph modeling of case/policy citations, governed import, GraphRAG retrieval choice.",
        ask: "When a claim decision gets disputed, our people spend hours reconstructing WHY: which policy version applied, which rule was cited, who decided, in what order. Can you model that so the next dispute takes minutes? We care less about fancy search and more about being able to defend a decision with its actual evidence chain. The contractor's export and our decision log are attached.",
        handover: [
          "Decision log export <code>decisions.csv</code>: <code>claim_no, policy_no, policy_version, rule_id, decided_by, decided_at, outcome</code> — 14 months of synthetic history.",
          "Dispute file JV-D-31: claimant disputes a denial; the packet cites \"policy P-4\" with no version, and two adjacent decisions cite rule R-9 under different policy versions.",
          "Contractor note: \"we normalized rule citations into a <code>notes</code> TEXT column — parse at your own risk.\"",
          "Policy register: policy P-4 has five versions; version 3 and 4 differ exactly on the disputed exclusion clause.",
          "Audit requirement: a decision must be reconstructable — inputs, rule version, decider, timestamp — without asking the person who made it."
        ],
        dig: [
          "Which question does the graph have to answer first: 'what cites what', or 'which version was current when'?",
          "Can a citation parsed out of a TEXT column carry the provenance a dispute needs — source, observed_at?",
          "What uniqueness constraint protects claim and policy identity before any MERGE runs?",
          "Which retriever fits the dispute question — similarity, similarity-plus-path, or a generated query — and what review does each need?"
        ],
        stated: [
          "Dispute reconstruction takes hours.",
          "Citation data exists but lives in free text."
        ],
        deliverable: "A property-graph model (Case, Policy with versions, Rule, CITES with provenance) + a governed import plan (constraint before MERGE, validation cases) + a retriever recommendation for the dispute question with its review obligations — closing the solo engagement with the Week 6 handover package."
      }
    }
  },
  payments: {
    label: "Morrowfield Payment Control",
    short: "payments service platform (team of 2–3 · Weeks 6–10)",
    persona: "Marcus Ibarra, Payment Operations Lead — Morrowfield Payment Control",
    starter: "Public starter repository <code>fde-program/fde-payments-service-platform</code> · fork it to your own GitHub account, clone your fork, and follow its README to run it locally.",
    repo: "https://github.com/fde-program/fde-payments-service-platform",
    weeks: {
      6: {
        title: "Kafka & Event-Driven AI Pipelines",
        tie: "Event streams vs queues/batch, partitions and keys, delivery semantics, retry/DLQ, managed-Kafka economics.",
        ask: "Welcome aboard — you're inheriting the solo engagement's evidence and our payments estate. Today three different teams re-poll the payments database for the same facts: ledger posting, reconciliation, and the new ops dashboard. We want one event flow they can all read, with replay when something goes wrong. One hard rule from finance: a payment's events must never be processed out of order against each other. Show me a first design, and record your team's one primary cloud — I keep hearing three different answers.",
        handover: [
          "Platform note: services for payment initiation, reservation, ledger posting, reconciliation, and exception handling — independently runnable, SQLite-backed eventing fixture (explicitly labeled: not Kafka).",
          "Ledger excerpt for one incident: <code>post pay-2201 +120.00 entry=ea41</code> and <code>post pay-2201 +120.00 entry=eb07</code> — the same payment posted twice after a retry.",
          "Initiation code excerpt: retry fires 410ms after a slow response; the request carries no idempotency key.",
          "Reconciliation report R-77: clearing file total disagrees with ledger total by exactly one duplicated posting.",
          "Finance rule memo: per-payment event order is contractual; cross-payment global order is not required.",
          "ADR template <code>ADR-P2-001</code>: one team-primary cloud, personal AWS/GCP/Both reading views stay independent."
        ],
        dig: [
          "Which property gives per-payment ordering without serializing the whole topic — and what key does that imply?",
          "What turns the 410ms retry from a duplicate posting into a non-event — producer config, consumer design, or the side-effect boundary?",
          "Three reader teams: one consumer group or three? What does each choice do to replay?",
          "What belongs in the managed-Kafka comparison besides a price table — and which numbers must stay 'pending dated rate'?"
        ],
        stated: [
          "Three teams re-poll the same database.",
          "Finance demands per-payment ordering and replay."
        ],
        deliverable: "Commit ADR-P2-001 plus the Week 6 event-flow design: topic/key/partition reasoning traced to the finance ordering rule, consumer-group layout for the three readers, retry/DLQ contract for the poison path, and the duplicate-posting evidence wired into an idempotency plan."
      },
      7: {
        title: "Terraform + Ansible & AI CI/CD",
        tie: "IaC judgement, state protection, plan review, idempotent configuration, human-controlled delivery gates.",
        ask: "Our platform 'environments' are three hand-built servers nobody dares touch — the person who built staging left, and prod differs from staging in ways we discover during incidents. Before we grow this estate, give me infrastructure the team can review, rebuild, and roll back on paper. And since everyone is excited about AI code review: fine, but a human signs every change to payment infrastructure. Non-negotiable.",
        handover: [
          "Environment inventory: three long-lived VMs (dev/staging/prod), hand-configured; a wiki page titled \"how staging was built (incomplete)\".",
          "Incident memo MP-312: a prod incident traced to a config value staging never had; fix was applied by SSH and never recorded.",
          "A contractor's Terraform fragment: one root module, one state file, credentials inline as variables with defaults.",
          "Ansible attempt: a playbook whose shell task appends the same config line every run — 'it works, run it once only'.",
          "Handover carry-over from the solo engagement: the prior client-system idempotency gap is still open in the payments estate — the append-every-run playbook repeats the same mistake at the configuration layer.",
          "Change-control note: payment-infrastructure changes require a named human approver; the audit team reads the trail quarterly."
        ],
        dig: [
          "What does the MP-312 incident say about drift — and what evidence would have caught it before prod?",
          "What in the contractor's fragment belongs in review findings: state placement, credentials, module shape?",
          "Why does the append-every-run playbook fail the second-run test, and what makes a task actually idempotent?",
          "Where does AI review help the plan-review gate — and which authority must it never hold?"
        ],
        stated: [
          "Environments are hand-built and divergent.",
          "Leadership wants AI-assisted delivery, audit wants human control."
        ],
        deliverable: "The Week 7 delivery package: reviewed plan transcript with consequence annotations, state/secrets design, idempotence evidence (first/second/drift runs), promotion gate contract with named human approval bound to plan identity, and the rebuild tabletop record. XY reframe, live: the ask was 'make servers safe to touch'; the deliverable shows the reviewable system that replaces touching servers."
      },
      8: {
        title: "AI Observability, SRE & Reliability Guardrails",
        tie: "Client-centered signals, SLOs and error budgets, OTel correlation, drift evidence, graceful degradation.",
        ask: "Last month our payment-advise assistant was 'green' all week while finance kept finding stale advice. Uptime dashboards tell me nothing I can act on. Define what we actually promise — freshness, correctness, cost — and wire the evidence so that when something breaks, someone can act before finance notices. Keep client payloads out of whatever you record; our auditors read telemetry configs now.",
        handover: [
          "Dashboard screenshot week 41: all panels green; finance incident log: four stale-advice reports the same week.",
          "Current telemetry config: HTTP status counts only; no trace propagation through the event flow; logs include full payment payloads at DEBUG.",
          "SLO draft from a previous attempt: \"99.99% uptime\" — no freshness, quality, or cost dimension.",
          "Cost report: token spend doubled in March while request volume was flat; nobody noticed for three weeks.",
          "Audit note: telemetry must be payload-free by default; any capture of payment content needs a recorded review."
        ],
        dig: [
          "What did 'green' measure during week 41 — and what signal would have caught stale advice?",
          "Which SLO dimensions does the payment-advise path actually need: freshness, grounded correctness, cost per accepted outcome?",
          "Where must trace context travel so one bad advice is reconstructable across HTTP, events, agent, and store?",
          "What leaves the telemetry boundary today that the audit note forbids?"
        ],
        stated: [
          "Dashboards are green while users find failures.",
          "Cost drifted unnoticed for weeks."
        ],
        deliverable: "The Week 8 reliability package: SRE-08-01 signal/SLO register for the payment-advise path, error-budget policy with named actions, OTel correlation contract (trace context through event headers, payload-free spans), drift register, and the incident-timeline rehearsal from the synthetic stale-advice case."
      },
      9: {
        title: "AI Security, Governance & System Hardening",
        tie: "Threat modeling the delivered system, least privilege across agents/tools, obligations mapped to evidence, audit + red team.",
        ask: "Before any wider rollout, our risk committee wants proof, not posture. Threat-model what you actually built, show me least privilege on every tool the assistant can touch, and map our obligations to evidence a reviewer can reconstruct. Then audit it like someone who wants to find problems — with permission and synthetic data only — and bring me the remediation record, not a trophy screenshot.",
        handover: [
          "Capability inventory: the advise assistant reads uploaded merchant documents, queries payment records, and renders links in its replies.",
          "Tool config: one service token with read+update on every merchant account; no caller propagation.",
          "Governance row from the last review: \"human review: enabled ✓\" — no trigger, reviewer, timeout, or fallback recorded.",
          "Red-team note from a peer team: an injected instruction inside an uploaded document made a sandbox assistant echo another merchant's reservation data.",
          "Risk-committee requirement: every control claim needs evidence a reviewer can replay; accepted residual risks need an owner, authority, and revisit date (artifacts SEC-09-01, GOV-09-03)."
        ],
        dig: [
          "Which three capabilities combine into the high-impact injection path — and which sink gate removes it?",
          "What does least privilege mean for the one-token tool: caller propagation, per-operation scope, provable denial?",
          "What turns the 'human review enabled' row into an operating control a reviewer can verify?",
          "What makes the peer red-team exercise delivery work — scope, safe fixtures, retest — instead of a screenshot?"
        ],
        stated: [
          "Risk committee blocks rollout pending evidence.",
          "A peer demo showed a working injection path."
        ],
        deliverable: "The Week 9 audit package: SEC-09-01 threat-path record with denial retest evidence, least-privilege redesign of the tool boundary with logged denials, GOV-09-03 obligation-to-evidence map, the permissioned red-team record with remediation + retest, and the disposition table for the committee readout."
      },
      10: {
        title: "Production Rollout, Showcase & Client Handoff",
        tie: "Reversible rollout, release rehearsal, rollback verification, handoff package, two-audience showcase.",
        ask: "Final stretch. I need a rollout plan my operations team can reverse at 2am without calling you, a rehearsal that proves the candidate we ship is the candidate we tested, and a handoff my engineers own by Friday. The showcase gets both my executives and your peers — same truth in both rooms. And if anyone puts 'migration egress is free' on a slide again, I will personally ask the follow-up question.",
        handover: [
          "Rollout draft from ops: steps and owners listed; no rollback trigger, no previous-version identity, no data-compatibility note.",
          "Release-rehearsal log: regression report run at 10:12 against candidate a41f…; conflict resolution merged 11:40 moved the candidate to c90e…; nobody reran.",
          "Rollback sentence in the runbook: \"If needed, redeploy the previous version.\"",
          "Handoff shelf: three runbooks (one author-dependent: 'ask Dev K about the replay step'), environment notes, no verification signals listed (artifact REL-10-01 expected).",
          "Showcase slide draft: \"Migration egress: $0 (vendor waiver)\" — eligibility, approval, termination, and data volume unchecked (artifact HANDOFF-10-05 closes the engagement)."
        ],
        dig: [
          "What observable condition, threshold, authority, and tested reversal would make the rollout actually reversible?",
          "Which evidence in the rehearsal log is stale — and what must rerun against c90e… before sign-off?",
          "What does rollback readiness require that the runbook sentence lacks: version identity, data compatibility, drill evidence?",
          "Which placement claims survive a hostile question — dated conditional terms, or the $0 slide?"
        ],
        stated: [
          "Ops wants 2am-reversible releases.",
          "The showcase must serve executives and engineers from one evidence set."
        ],
        deliverable: "The Week 10 closure: REL-10-01 rollout/rollback record (trigger, authority, pinned prior version, data-compat statement, drill log with recovery verification), the candidate-current rehearsal evidence, the operable handoff package another engineer can run, and HANDOFF-10-05 — the two-audience showcase with the placement defense's assumptions visible."
      }
    }
  }
};

/* The client-work arc, drawn with the shared step diagram (viz/stepdiagram.js). The words are the current page's
   figure; two layouts of the same figure: wide, and stacked for narrow screens. Step 4 adds nothing, so it shows
   the whole arc with nothing highlighted, and its caption is the figure's full caption. */
window.CLIENT_ARC = (function () {
  var title = "Two-project arc with the Week 6 handover boundary";
  var captions = [
    "Project 1, Weeks 1–5, solo: legacy modernization. Each learner works the Juniper Vale Mutual Loss Desk brownfield alone, a fictional US property &amp; casualty insurer.",
    "Week 6 is the handover boundary. Project 2, a team of 2–3, inherits the Project 1 system: same codebase, new client, the Morrowfield Payment Control platform engagement through Week 10.",
    "One environment band spans both projects: you choose AWS or GCP at the start (both allowed), and a one-cloud focus is expected.",
    "One persona band spans both projects: deterministic local chat with the client's technical lead, and a simulated stakeholder inbox whose replies reveal after 15 to 30 synthetic minutes.",
    "The two-project arc as a boundary map: solo legacy modernization (Weeks 1–5, fictional US P&amp;C insurer) crosses the Week 6 handover boundary into a 2–3-person platform engagement (Weeks 6–10, fictional US payments services firm). Both sit on a shared environment band (you pick AWS or GCP at the start, one-cloud focus expected) and a shared persona band. The delivered communication surface uses local deterministic fixtures, the existing browser identity seam, and synthetic 15–30-minute reply delays. It does not call a model, scheduler, backend, or email service."
  ];
  var wide = {
    title: title, width: 960, height: 392, captions: captions,
    nodes: [
      { id: "p1", step: 0, x: 16, y: 16, w: 328, h: 104, label: "Project 1 · Weeks 1–5 · solo\nLegacy modernization\nJuniper Vale Mutual · fictional US P&C insurer\none learner · one brownfield" },
      { id: "hand", step: 1, x: 384, y: 34, w: 192, h: 68, label: "Week 6 · handover boundary\nsame codebase,\nnew client" },
      { id: "p2", step: 1, x: 616, y: 16, w: 328, h: 104, label: "Project 2 · Weeks 6–10 · team of 2–3\nPlatform engagement\nfictional US payments services firm\ninherits the Project 1 system" },
      { id: "env", step: 2, x: 16, y: 152, w: 928, h: 70, label: "Environment · spans both projects\nYou choose AWS or GCP at the start (both allowed); a one-cloud focus is expected." },
      { id: "persona", step: 3, x: 16, y: 254, w: 928, h: 122, label: "Client personas · in-platform · spans both projects\nChat: deterministic local replies from the project's functional technical lead.\nSimulated stakeholder inbox: local threads; replies reveal after a 15–30-minute fixture delay." }
    ],
    edges: [
      { id: "e1", step: 1, from: "p1", to: "hand" },
      { id: "e2", step: 1, from: "hand", to: "p2" }
    ]
  };
  var narrow = {
    title: title, width: 360, height: 700, captions: captions,
    nodes: [
      { id: "p1", step: 0, x: 8, y: 8, w: 344, h: 108, label: "Project 1 · Weeks 1–5 · solo\nLegacy modernization\nJuniper Vale Mutual\nfictional US P&C insurer\none learner · one brownfield" },
      { id: "hand", step: 1, x: 60, y: 150, w: 240, h: 58, label: "Week 6 · handover boundary\nsame codebase, new client" },
      { id: "p2", step: 1, x: 8, y: 242, w: 344, h: 108, label: "Project 2 · Weeks 6–10\nteam of 2–3\nPlatform engagement\nfictional US payments services firm\ninherits the Project 1 system" },
      { id: "env", step: 2, x: 8, y: 382, w: 344, h: 108, label: "Environment · spans both projects\nYou choose AWS or GCP\nat the start (both allowed);\na one-cloud focus is expected." },
      { id: "persona", step: 3, x: 8, y: 506, w: 344, h: 186, label: "Client personas · in-platform\nspans both projects\nChat: deterministic local replies\nfrom the project's functional\ntechnical lead.\nSimulated stakeholder inbox:\nlocal threads; replies reveal after\na 15–30-minute fixture delay." }
    ],
    edges: [
      { id: "e1", step: 1, from: "p1", to: "hand" },
      { id: "e2", step: 1, from: "hand", to: "p2" }
    ]
  };
  return { wide: wide, narrow: narrow, steps: 4 };
})();
