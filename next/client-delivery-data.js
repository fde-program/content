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
   Text may hold <code>...</code> and nothing else; tools/build-client-lead.cjs draws that one tag and writes the rest as text. */
window.CLIENT = {
  insurance: {
    label: "Juniper Vale Mutual · Loss Desk",
    short: "P&C claims intake + policy evidence (solo · Weeks 1–5)",
    persona: "Dana Whitfield, Claims Operations Director — Juniper Vale Mutual",
    starter: "Public starter repository <code>fde-program/fde-pc-insurance-modernization</code> · fork it into the fde-program organization with your initials in front of its name (for example AB-fde-pc-insurance-modernization), clone your fork, and follow its README to run it locally.",
    repo: "https://github.com/fde-program/fde-pc-insurance-modernization",
    weeks: {
      1: {
        title: "LLM Engineering for Production",
        tie: "Production-grade LLM clients — retries, timeouts, structured output, cost/latency, safe logging.",
        ask: "Welcome to Juniper Vale! Every morning our claims supervisors read every evidence note on every open claim before they hand out work, and after a wind event that queue doubles. Everyone keeps telling me AI could help, but before I spend anything I want to see it. Could you show me something quick? Give it a claim and its policy, ask it a few questions, and let me see what it says. Whatever you build can't get in the desk's way, because the desk can't stop. And please get to know the system the last contractor left us; I'd like your honest read of it. Our older claims all came over to Polaris in the January migration, so the data's clean. Thanks!",
        handover: [
          "The starter repository: one FastAPI modular monolith (policy, claims, evidence, payments and audit) over SQLite, with its own tests. Its README runs it on your laptop.",
          "Risk partner's message: \"Do not put a decision recommendation in the first release. State uncertainty and let the adjuster decide.\"",
          "Records manager's note: \"Two seeded claims predate the Polaris migration. If your summary quotes a dwelling limit on JVM-CL-250902, something fabricated it; that limit never left Polaris.\" Both carry an <code>AS400-*</code> legacy case reference that must not leave the server.",
          "Model access: Day 1 runs on your Claude Team seat and the local rules provider, with no model key. Tuesday to Friday your trainer hands you a short-lived Amazon Bedrock key. Keep it in an environment variable on your laptop, never in the repository, a log or a chat; the tests run without it."
        ],
        dig: [
          "The last contractor left a placeholder 'summary' that no screen shows yet. Find it: what does it actually do, and where would a supervisor want to see something better?",
          "Open <code>JVM-CL-250902</code>: what does its coverage snapshot hold for the dwelling limit, and what should a summary say about it?",
          "Which claim fields does a summary actually need, and which (policyholder details, the <code>AS400-*</code> case reference) must never reach a model or a log?",
          "What would it take before a supervisor could rely on this every morning, not just in a demo, and what is safe to write to a log?"
        ],
        stated: [
          "Supervisors read every evidence note by hand before assigning work, and surge mornings double the queue.",
          "There is no real summary yet, only the contractor's placeholder."
        ],
        deliverable: "A quick demo on a few real claims: give it a claim and its policy, ask it questions, show what it says + your honest read of the system the last contractor left, including anything that worried you + the spec, user stories and tickets you'd write for what comes next + if you like, a first sketch of the screen a supervisor would use, which you can refine each week."
      },
      2: {
        title: "RAG & Knowledge Retrieval",
        tie: "Retrieval pipelines, chunking/embeddings, and eval harnesses for retrieval quality.",
        ask: "Our adjusters search the same policy twice, because callers and policies use different words. Could you make finding the right part of a claim's policy less painful, and show me how we'd know it's actually finding the right thing? The last contractor left some test questions and they all pass, so I think we're most of the way there. And since January every policy lives in Polaris, so it should all be searchable now.",
        handover: [
          "Your fork of the starter repository, as you left it on Friday. Our policy documents are in <code>fixtures/policy_documents/</code>. Finding how adjusters look things up in a policy today is part of the job.",
          "Coverage review lead's message: \"Citations must open the exact policy document and passage, not a generic policy page.\"",
          "Claims adjuster's message: \"Callers and repair shops don't use the policy's words. Exact keyword matches are why the current search fails.\"",
          "The contractor's test questions, <code>training/evaluation/rag_cases.json</code>. His handoff note: \"All three pass.\"",
          "Data architect's message: \"Show me the misses. A single average score will hide the cases I care about.\""
        ],
        dig: [
          "Look something up in one claim's policy the way an adjuster would, using the caller's words instead of the policy's: what comes back, and what is missing?",
          "The contractor's questions pass. What do they search, and which documents do they never touch?",
          "Pick a claim and list every document on file for its policy. Which one should an answer come from, and would a search know?",
          "How would you prove that a search on one claim can never return another policy's documents?"
        ],
        stated: [
          "Adjusters repeat searches when the caller's words and the policy's words differ.",
          "The contractor's test questions all pass, and since January every policy is in Polaris."
        ],
        tickets: "Write each ticket as its own markdown file under <code>docs/tickets/</code> in your fork. By Tuesday, email a link to them to the stakeholder marked “approves tickets” in the email To list. They approve or send back each ticket. From this week your lead is on chat and your stakeholders are on email.",
        quota: "From Week 2 your code reaches Claude and Titan embeddings with one FDE gateway key, which you make under Model key in your account menu. Keep it in your .env, never in the repository, a log or a chat. If you embed with a hosted model, embed the corpus once and cache it.",
        deliverable: "A demo on real claims where every answer cites the exact policy document and passage + your own test cases with the misses shown, not one average score + the spec, user stories and tickets you wrote for it + anything in our data you think I should know about."
      },
      3: {
        title: "Single-Agent Design + Memory",
        tie: "A single tool-using agent with conversation memory; tool-call design, failure handling.",
        ask: "Adjusters spend half their day comparing coverage, evidence and claim status just to work out what to ask the customer for next. Could you give them an assistant that looks at a claim, tells them what's missing, and drafts the request? If it's good, I'd love it to send the request itself and save them the click. It has to work on every claim, including the ones that come in overnight from our roadside partners.",
        handover: [
          "Technical lead's message: \"Start with one assistant and two read-only tools. More agents are not evidence of better architecture.\"",
          "Claims manager's message: \"A drafted evidence request needs a visible human approval step, and a reason if it is rejected.\"",
          "Security engineer's message: \"The assistant cannot grant itself a role. Show me the server check after the tool request is parsed.\""
        ],
        dig: [
          "Pick a claim that came in overnight through the partner connection. Who does the app say reported it, and who would the request go to?",
          "Try your idea on a claim decided before the January migration. What does its coverage show, and what must a draft never guess?",
          "What should happen when a tool returns nothing at all, or the model asks for something the adjuster isn't allowed to do?",
          "Dana would like the assistant to send requests on its own. What would that change for the customer, the audit trail and who is accountable?"
        ],
        stated: [
          "Adjusters compare the same coverage, evidence and status fields before every request.",
          "Once it's good enough, the assistant could send requests by itself."
        ],
        deliverable: "A demo of the assistant on a few real claims, including an overnight partner claim + your answer on whether it should send requests by itself + the spec, user stories and tickets you wrote for it."
      },
      4: {
        title: "Multi-Agent Systems & Architecture Defense",
        tie: "Fixed checks where a rule settles it, agents where the next step depends on what was just found, photos a model can judge, background work that survives a restart, and a defense of why each agent exists.",
        ask: "So far you've worked with a handful of simple claims. Now I'm handing you the real load from the October wind event: storm claims with the photos our customers sent, the paperwork, and the past claims behind them. My adjusters lose half a storm morning chasing photos that don't show the damage, and now and then a claim that doesn't add up slips through. Could you build on last week's assistant so each file is complete and anything odd is flagged before an adjuster opens it, all working in the background? Two things don't move: only an adjuster decides a claim, and nothing a customer didn't mean to send us reaches the AI.",
        handover: [
          "Storm files: the October wind event's claims, customer photos, customer replies and past claims, in the Week 4 pack on your Week 4 page. The photos are stand-ins taken in other seasons, so a photo's season isn't evidence of anything.",
          "Finance partner's message: \"Show me what one storm claim costs, photos and reruns included, and which claims the cheap model handles on its own.\"",
          "Principal engineer's message: \"If a normal function can settle a step, keep it a function. Where someone has to read what came in and decide what to open next, a fixed list won't do. For every agent you keep, show me the simpler version and a claim where it falls short.\"",
          "Security engineer's message: \"Customers photograph their mail, their cards and their cars. Nothing they didn't mean to send reaches a model, and the originals stay with the adjuster.\""
        ],
        dig: [
          "Open a few storm claims and their photos before you design anything. Which photos show what the customer reported, and which don't?",
          "A customer's reply arrives while their claim is still being checked. What should happen to the work already done?",
          "Which steps need judgment, and which could be a plain function or a single model call?",
          "If the process stopped halfway through a storm night, what would have to survive the restart?"
        ],
        stated: [
          "Adjusters chase photos that don't show the damage.",
          "Now and then a claim that doesn't add up slips through.",
          "No two storm files are missing the same thing, so my intake desk reads what came in before it decides what to ask for, and who to ask.",
          "When a claim looks odd, what an adjuster opens next depends on what they just found.",
          "Whoever asks a customer for photos never hears that we have a doubt about the file."
        ],
        deliverable: "A storm morning replayed through your design, with one photo dropped in live + what each agent decides for itself, why that needs judgment, and what stays a fixed check + what one storm claim costs + the spec, user stories and tickets you wrote for it. One more piece lands on the Tuesday after: something an adjuster can question about a flagged claim."
      },
      5: {
        title: "Neo4j Knowledge Graphs & Context Engineering",
        tie: "More places for last week's case agent to look: a small graph in Neo4j that shows what's behind a claim.",
        ask: "Last week's work got us through a storm morning. When an adjuster opens a storm claim, the first question is always \"what's behind this one?\" Nobody can tell you the second. Each answer tells my people where to look next, and the good ones carry all of that in their heads. When we miss it, we pay. So give the piece my adjusters can question more places to look: the work done at that home, the batch a part came from and any warning from its maker, the losses we've already covered from that batch, and the older decisions people want to copy. Where it goes next should depend on the last answer, and on the notes and messages in the file. Show the trail, and give a reason wherever it stops. Keep these connections in Neo4j. Our written guidelines follow a maker's warning through each time a batch got a new label, and how far that goes is different for every claim. We add new kinds of record each year, too. The claims themselves stay where they are.",
        handover: [
          "Claims architect's message: \"A JSON edge list is an export, not a graph service. Label that boundary everywhere. And if the tool connects one claim to another, an adjuster will ask how, so every step has to be a record we can point to.\"",
          "Compliance analyst's message: \"Do not create relationships that imply fraud, identity or who lives with whom from this data.\"",
          "Platform lead's message: \"Different questions go different ways through these records, and new kinds keep coming. That's why it goes in Neo4j, and my team will run it. Show me what the query costs and which index it uses before an agent is allowed to call it.\""
        ],
        dig: [
          "Pick one storm claim and follow it by hand, from the damaged part back. How many records did you open, and where did the trail stop?",
          "What does a record say when nobody knew the answer? What would happen if two claims shared that value?",
          "What should an adjuster read when nothing connects, and what should they read when the agent couldn't look?",
          "Which connections must this never draw, whoever asks?"
        ],
        stated: [
          "The first question about a storm claim is always the same. The next one depends on the answer, and only a few people know where to look.",
          "The platform team has chosen Neo4j and will run it."
        ],
        deliverable: "Last week's case agent, finished by your ticket deadline + A demo of an adjuster asking what's behind a storm claim, with the trail and a plain reason where it stops + Claims where the agent goes different ways, and why + Your graph model on one page: what's in it, what stays out and why + Proof the answers are right, including one claim with no connection and one with Neo4j switched off + A one-page close-out: what you built, what you measured and what's still open + The spec, user stories and tickets you wrote for it."
      }
    }
  },
  payments: {
    label: "Morrowfield Payment Control",
    short: "payments service platform (team of 2–3 · Weeks 6–10)",
    persona: "Marcus Ibarra, Payment Operations Lead — Morrowfield Payment Control",
    starter: "Public starter repository <code>fde-program/fde-payments-service-platform</code> · fork it into the fde-program organization with your initials in front of its name (for example AB-fde-payments-service-platform), clone your fork, and follow its README to run it locally.",
    repo: "https://github.com/fde-program/fde-payments-service-platform",
    weeks: {
      6: {
        title: "Kafka & Event-Driven AI Pipelines",
        tie: "Event streams vs queues/batch, partitions and keys, delivery semantics, retry/DLQ, managed-Kafka economics.",
        ask: "Welcome aboard. You're taking on our payments estate. Today three different teams re-poll the payments database for the same facts: ledger posting, reconciliation, and the new ops dashboard. We want one event flow they can all read, with replay when something goes wrong. One hard rule from finance: a payment's events must never be processed out of order against each other. Show me a first design, and record your team's one primary cloud — I keep hearing three different answers.",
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
          "Carry-over from the last release: an idempotency gap is still open in the payments estate — the append-every-run playbook repeats the same mistake at the configuration layer.",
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
  var title = "Two-project arc with a new client in Week 6";
  var captions = [
    "Project 1, Weeks 1–5, solo: legacy modernization. Each learner works the Juniper Vale Mutual Loss Desk brownfield alone, a fictional US property &amp; casualty insurer.",
    "Week 6 brings a new client. Project 2, a team of 2–3, starts from its own codebase: the Morrowfield Payment Control platform engagement through Week 10.",
    "One environment band spans both projects: you choose AWS or GCP at the start (both allowed), and a one-cloud focus is expected.",
    "One persona band spans both projects: the client lead answers in chat right away, and email replies arrive 5 to 30 minutes later. In Week 1 the lead is your only contact and gives your tickets a first read; stakeholders review tickets from Week 2.",
    "The two-project arc: solo legacy modernization (Weeks 1–5, fictional US P&amp;C insurer) ends with Week 5, and Week 6 starts a 2–3-person platform engagement (Weeks 6–10, fictional US payments services firm). Both sit on a shared environment band (you pick AWS or GCP at the start, one-cloud focus expected) and a shared persona band. The client lead answers in chat right away; email replies arrive 5 to 30 minutes later."
  ];
  var wide = {
    title: title, width: 960, height: 392, captions: captions,
    nodes: [
      { id: "p1", step: 0, x: 16, y: 16, w: 328, h: 104, label: "Project 1 · Weeks 1–5 · solo\nLegacy modernization\nJuniper Vale Mutual · fictional US P&C insurer\none learner · one brownfield" },
      { id: "hand", step: 1, x: 384, y: 34, w: 192, h: 68, label: "Week 6 · new client\nnew team,\nnew codebase" },
      { id: "p2", step: 1, x: 616, y: 16, w: 328, h: 104, label: "Project 2 · Weeks 6–10 · team of 2–3\nPlatform engagement\nfictional US payments services firm\nstarts from its own codebase" },
      { id: "env", step: 2, x: 16, y: 152, w: 928, h: 70, label: "Environment · spans both projects\nYou choose AWS or GCP at the start (both allowed); a one-cloud focus is expected." },
      { id: "persona", step: 3, x: 16, y: 254, w: 928, h: 122, label: "Client personas · in-platform · spans both projects\nChat: the client lead answers right away.\nEmail: replies arrive 5 to 30 minutes later.\nWeek 1: the lead reads your tickets; stakeholders from Week 2." }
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
      { id: "hand", step: 1, x: 60, y: 150, w: 240, h: 58, label: "Week 6 · new client\nnew team, new codebase" },
      { id: "p2", step: 1, x: 8, y: 242, w: 344, h: 108, label: "Project 2 · Weeks 6–10\nteam of 2–3\nPlatform engagement\nfictional US payments services firm\nstarts from its own codebase" },
      { id: "env", step: 2, x: 8, y: 382, w: 344, h: 108, label: "Environment · spans both projects\nYou choose AWS or GCP\nat the start (both allowed);\na one-cloud focus is expected." },
      { id: "persona", step: 3, x: 8, y: 506, w: 344, h: 186, label: "Client personas · in-platform\nspans both projects\nChat: the client lead\nanswers right away.\nEmail: replies arrive\n5 to 30 minutes later.\nWeek 1: the lead reads\nyour tickets; stakeholders\nfrom Week 2." }
    ],
    edges: [
      { id: "e1", step: 1, from: "p1", to: "hand" },
      { id: "e2", step: 1, from: "hand", to: "p2" }
    ]
  };
  return { wide: wide, narrow: narrow, steps: 4 };
})();
