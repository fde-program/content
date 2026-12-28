# Week Fan-out Plan — Weeks 2-10

How we author the rest of the FDE curriculum (readings + interview questions) the
same way we built Week 1, but parallelized and grounded against current tech.

Status: PLAN (Week 1 is the live reference implementation).

---

## Why this exists

Week 1 was hand-built. Weeks 2-10 are ~45 more reading-days plus interview
questions. Authoring that from a model's training memory produces **plausible but
stale** content — the model defaults to deprecated APIs (LangChain pre-1.0 chains,
old agent patterns) because that's what dominated its training data. The whole
point of this workflow is to make currency a hard gate, not a hope.

Two non-negotiables fall out of that:

1. **Research-first.** Every day is grounded by `/web-research` before a word is
   authored. The research artifact is the source of truth; authoring agents cite
   *only* from it, never from memory.
2. **Citations survive into the reading.** Learners get the source URLs as a
   deeper-dive avenue, and we get an auditable trail to re-check when libraries
   move. (Week 1 shipped without this — see Retrofit below.)

---

## Per-week pipeline

```
Week W
├─ 1. RESEARCH (gate) — /web-research per day's topics
│     → pull current docs into the second-brain
│     → output: docs/research/wWW/dN.md  (claims + source URLs + version stamp)
│     ⛔ no authoring until this file exists.
│
├─ 2. AUTHOR readings (parallel, 1 agent/day)
│     → weeks/wWW/dN.html — cites ONLY from step-1 research
│     → <meta fde-day> + <meta fde-concepts> + Sources block (template v2)
│     → ONE read-only code popup at the key concept (codeviewer.js + code-cta +
│       .code-modal); any LLM call = AWS Bedrock (Converse, bearer token, Haiku
│       4.5 default; Sonnet 4.6 only for size-up) — never OpenAI in the code
│
├─ 3. AUTHOR questions (parallel, per concept-group)
│     → backend BANK, tagged concepts:[...] + day:"wWWdN"
│     → grounded in the same research (no deprecated-API questions)
│
├─ 4. WIRE shared files (serial, one pass)
│     → next/data.js WEEKS[] · curriculum-map.js weeks · progress.js ORDER
│
└─ 5. DEPLOY + VERIFY
      → git push (FE) · wrangler deploy (BE)
      → smoke: ?day=wWWdN scopes right · cards uniform · progress backfills
      → currency check: do the cited URLs actually say what the reading claims?
```

### Parallel vs serial

| Work | Parallelism | Note |
|------|-------------|------|
| Research (1) | per-day | the gating, expensive part |
| Readings (2) | per-day | blocked on that day's research |
| BANK questions (3) | per-concept | blocked on research, not on readings |
| WEEKS / curriculum-map weeks / progress ORDER | **serial** | 3 shared files = merge points, edit once per week |
| SD scenarios | done | backend, domain-based, not weekly |

The research gate is what makes fan-out safe. Without it, parallel authoring just
multiplies stale content faster.

---

## The research artifact contract

`docs/research/wWW/dN.md`, one per reading-day:

```markdown
# wWWdN — <topic>
version-stamps:
  - langchain: v1.0 (verified 2026-06)
  - <lib>: <version> (verified <date>)

## Claims (each MUST carry a source)
- <claim> — [source](url)
- ...

## Sources (canonical, stable URLs preferred)
- <title> — <url>
```

Rules:
- Prefer primary/official docs and papers over blog posts.
- Stamp the library version + verification date. If a model wants to write an API
  call, it must match the stamped version, not its training default.
- Second-brain: route every `/web-research` pull into the vault so later weeks
  reuse it instead of re-fetching.

---

## Reading template v2 (Sources block)

Every reading ends with a Sources block before `</article>`:

```html
<section class="reading-sources" aria-label="Sources and deeper dive">
  <h2>Sources &amp; deeper dive</h2>
  <ul>
    <li><a href="URL" target="_blank" rel="noopener">Title</a> — one-line why-it-matters.</li>
  </ul>
</section>
```

CSS lives in `assets/css/style.css` (`.reading-sources`). d1.html is the worked
reference. Retrofit covers the other 7 Week-1 pages.

---

## Curriculum tech-gap review

Confirming the curriculum as it stands in `next/data.js` `WEEKS[]`, and flagging
related/current tech that looks missing. **Correct me where my read is wrong.**

| Week | Topic (as written) | Likely-missing / currency flags |
|------|--------------------|---------------------------------|
| W1 | Production LLM Engineering on Bedrock & Claude Code | **Source-mapped 2026-10-27** to the LTIM FDE v3 Week 1 row (40 objectives, caching included); coverage and currency evidence in `docs/research/w01/`. |
| W2 | RAG & Knowledge Retrieval | Pinecone/Chroma/pgvector stay — good teaching choices. Optional: rerankers (Cohere rerank / cross-encoders) + a nod to GraphRAG (ties to W5). |
| W3 | Single-Agent Design & Memory | **LangChain v1.0** currency risk is highest here. **Add MCP (Model Context Protocol)** to the LangChain v1 material — it's the current standard tool/context interface. Prefer provider-native tool use over old LC tool wrappers. |
| W4 | Multi-Agent Systems & Architecture Defense | LangGraph persistence/checkpointers. D4–D5 restored to operating multi-agent systems and architecture defense (see `docs/research/w02-w04-v3-production-wave.md`); prior Neo4j/GraphRAG material is optional Week 5 history. |
| W5 | Neo4j Knowledge Graphs & Context Engineering | Source-authoritative hands-on graph week: property graphs/Cypher → governed schema/import → GraphRAG construction → hybrid production context → model review and readout. `SimpleKGPipeline` stays visibly experimental. |
| W6 | Kafka & Event-Driven AI Pipelines | **Source-corrected 2026-10-14.** Kafka foundations → delivery/schema/economics → event-driven agents/stores → operation/failure → measured defense. Reviewed AI-SDLC work survives only as supporting delivery discipline. |
| W7 | Terraform + Ansible & AI CI/CD | **Source-remapped 2026-10-14.** Terraform judgement/state/plan/modules/drift → Ansible inventory/playbooks/roles/idempotence → AI-assisted CI quality/security/drift/eval gates with human approval, rollback and rebuild evidence. Static/inert only. |
| W8 | AI Observability, SRE & Reliability Guardrails | **Source-remapped 2026-10-14.** Service signals/SLOs → OTel traces/metrics/logs and model-agent-tool-Kafka correlation → eval/guardrail/circuit/degraded-mode evidence → incidents/runbooks/readout. Former W7 conclusions survive here with their original dates. |
| W9-10 | AI Security, Governance & System Hardening / Production Rollout, Showcase & Client Handoff | **Authored** as shared transfer data in `assets/js/curriculum-lessons-w09-w10.js`, evidence in `docs/research/w09/` and `docs/research/w10/`. Preserved former-W8 security research lives under `docs/research/w09/archive-week8-security/`. Dated AWS/GCP provider and certification evidence is integrated per `docs/research/w08-w10-production-wave.md`; exact-source coverage remains tracked in `docs/research/fde-ltim-v3-coverage.json`. |

### Alt-research day topics (Wed of W1-9)

The Wed Alt-research day is where we surface alternatives to the week's core tool
so learners see the landscape, not just our pick:

- **W3 / W4 (LangChain / LangGraph weeks):** alt agent frameworks — CrewAI,
  AutoGen, OpenAI Agents SDK — vs LangChain/LangGraph.
- **W7 (IaC and delivery):** Terraform vs OpenTofu vs provider-native IaC,
  plus Ansible vs immutable configuration and AI-assisted review controls.
- **W8 (AI reliability):** alt eval/trace platforms — Langfuse, Arize Phoenix,
  Helicone — vs LangSmith, with OTel portability and regulated-data boundaries.

Cross-cutting theme: teach **the current standard** (MCP, LangChain v1.0) and our
primary pick per area, with alternatives parked in Alt research — not the
generic/older defaults a model reaches for first.

---

## Shared-file wiring (the serial step)

Each week appends to three files. Keep these edits in one commit per week to keep
merges clean:

1. `next/data.js` → `window.WEEKS[]` — day entries (`t`, `s`, `star:true` on the
   milestone day). The curriculum page, search, Ask and the AI interview's week
   picker read it.
2. `assets/js/curriculum-map.js` → `weeks` — the same entries plus each day's
   `href`. `docs/workflows/build-lesson-crumbs.js` and the tests read it.
3. `assets/js/progress.js` → `ORDER` — day ids in sequence (drives
   Start/Resume/✓ backfill).

---

## Core-30 authoring contract (authoritative)

Use this contract when authoring or converting a daily lesson; it does not mean
that every existing page has already been converted. The **complete required
daily experience**—required reading, diagrams, interaction, and comprehension
check—must fit within 30 minutes.

- The required reading path contains at most **1,800 words**. Compute its reading
  time deterministically as `round(words / 150)` minutes.
- Show the measured required-path counts in a visible label shaped as
  **`Core 30 · ~N min read · N interaction · N-Q check`**, substituting the actual
  reading minutes, interaction count, and check-question count for each `N`.
  Weeks 1 to 5 end it with ` · ~N min required`; the rule is
  `next/tools/core30-minutes.json`. Counted that way, six days run past 30 minutes:
  Week 2 Day 5 (35), then Week 3 Days 1, 2, 3 and 5 and Week 4 Day 4 (31 each).
  Week 5 stays under it: 26, 26, 25, 28 and 20 minutes.
- Preserve advanced material outside the required path in
  **`details.deep[data-core="optional"]`**. This optional depth is not included in
  the required-path word count or the 30-minute required experience.
- **AWS / GCP provider pages hold Core 30 per selected provider.** Shared concepts
  are authored once; provider-specific material sits in
  `details.cloud-block[data-cloud="aws"|"gcp"][open]`. For each provider, the
  shared required words plus that provider's block must fit 1,800 words, and the
  page shows one label per path — `Core 30 · AWS · ~N min read · N interaction ·
  N-Q check` and the `GCP` equivalent — each measured on that path. The other
  cloud's block is optional comparison depth; "Both" is outside the guarantee.
  Required interactions carry `data-core-interaction`; quiz questions tagged
  `cloud: "aws"|"gcp"` count only on their path. Validator: `tests/core30.py`
  and `tests/test_cloud_core30.py`; design: `docs/cloud-paths.md`.
- `tests/test_platform_weeks_core30.py` validates all ten source-remapped Week
  7–8 routes, the shared transfer data/renderer, required-path pacing, one
  interaction, six-question checks, no-JavaScript access, and Week 8 → Week 9
  continuity.

The remaining metrics below continue to guide lesson construction where they do
not conflict with Core 30:

| Metric | Target | Source of truth |
|--------|--------|-----------------|
| Reading rate | **150 wpm** | Core-30 label calculation |
| Required reading / day | **≤1,800 words**; `round(words / 150)` minutes | required-path content and visible Core-30 label |
| Lesson sections / reading | count and order vary by objective; orient first, teach to the objective, practice with visible feedback | the Layout section of `docs/archive/dispatch-board-design.md` |
| Supporting diagram | contextual and optional; include one only where relationships benefit from it, and keep shared hooks working when used | shared `diagram.js` + `scrolly.js` |
| Interactive | required interaction is included in the Core-30 total; deferred extras may remain `.ix-future` placeholders | Core-30 label and template v2 |
| Comprehension check | practice (not graded), with the actual question count in the Core-30 label | `quiz.js` modal |
| Deep dive | optional depth in `details.deep[data-core="optional"]` | `modals.js` |
| Citations | Sources block, every URL 200, claims trace to research artifact | template v2 |

---

## Workflow v2 — gated fan-out with repass loops (CANONICAL RUN SPEC)

This supersedes the basic pipeline above. One orchestrated run covers **all weeks
at once** (scope: **W2-8**; W9-10 deferred until the client is known). Sub-agents
do the work; the organizer terminal only tracks status.

### Run config (confirmed 2026-06-29)

- **Deploy gate:** auto-deploy (git push + wrangler) ONLY if the run finishes with
  zero flagged items; if anything hit the 3-pass flag, stop before deploy for
  human review.
- **Day structure:** exactly one singular-topic reading page per day in every week
  (Week 1 consolidated its former a/b parts; see `tests/test_week1_launch_readiness.py`).
- **Question volume:** per-concept, not per-day (see Interview question bank model).

### Interview question bank model

The interview pulls **10 questions per session** (`pickQuestions().slice(0,10)`)
from the cumulative in-scope pool. `WEAK_TARGET=4` of those 10 are pulled from the
learner's OPEN weak concepts (the seedWeakConcepts loop); `WEAK_PASS=70` clears a
concept. So coverage is a **per-concept** number:

- **Target: ≥4 questions per technical concept-id** — one per weak slot, so a weak
  concept resurfaces 4 distinct questions before repeating.
- New weeks add **technical** concepts only; behavioral/fde-mindset concepts are
  week-0, shared across all weeks, already rich.
- Per week ≈ (new technical concepts) × 4 ≈ **20-30 new questions/week**.
- ⚠ W1 is currently UNDER this bar (context-window=1, knowledge-graph=1,
  model-selection/prompt-engineering/token-optimization/output-guardrails=2 each).
  Backfill W1 thin concepts to ≥4 alongside the run.

### Phase shape (all weeks, one run)

```
Phase 1 — RESEARCH        45→35 day-agents in parallel (W2-8 = 35 reading-days)
   each: /web-research → docs/research/wWW/dN.md → persist to second-brain
   └─ GATE A (research critic) with repass loop

Phase 2 — AUTHOR (parallel, each gated on its own research)
   2a readings:   1 agent/day → weeks/wWW/dN.html
        └─ GATE B (reading metrics + citation) + GATE C (design / learner flow) repass loops
   2b questions:  1 agent/concept → ≥4 STRUCTURED question objects per concept
        (returned, not written inline — avoids parallel edits to the single
        backend file); proposes new concept-ids for the CONCEPTS taxonomy
        └─ GATE D (question critic) repass loop

Phase 3 — WIRE shared single-files (SERIAL, one pass, all weeks in order)
   next/data.js WEEKS[] · curriculum-map.js weeks · progress.js ORDER ·
   backend/src/index.js CONCEPTS (new concept-ids) + BANK (Phase-2b questions)
   → these are single files; parallel edits collide, so one serial pass appends
     W2..W8 in sequence.

Phase 4 — GATE E (integration) + final report → DEPLOY (conditional)
   smoke per week: ?day=wWWdN scopes · cards uniform · progress backfills · links 200
   deploy ONLY if zero flagged items (else stop for review):
     git push (FE) · wrangler deploy (BE)
```

Parallel-safe (own file each): research artifacts, reading pages.
Serial (single shared file): WEEKS[], curriculum-map weeks, progress ORDER, backend BANK.

### Repass loop (every gate)

```
generate(artifact)
for pass in 1..3:
    verdict = critic(artifact)          # critic ≠ author (no self-rubber-stamp)
    if verdict.pass: stop
    if pass == 3:
        flag_for_review(artifact, verdict, attempt_history)   # do NOT block the run
        stop
    regenerate(artifact, verdict.critiques)   # take the critiques, fix what failed
```

Critic findings drive regeneration until requirements are met. **Max 3 passes**,
then the item is flagged for end-of-run human review with a summary of what was
attempted — it does not stall the rest of the fan-out.

### Critics

| Gate | Critic | Checks | On fail |
|------|--------|--------|---------|
| **A** | Research | every claim has a 200 source URL; library version stamped + current (no deprecated APIs, e.g. LangChain pre-1.0); web-research actually run; pull saved to second-brain | repass: re-research the gap |
| **B** | Core-30 metrics + citation | complete required experience fits within 30 minutes; required path ≤1,800 words with reading minutes computed as `round(words / 150)`; visible label reports actual reading, interaction, and check counts; optional depth uses `details.deep[data-core="optional"]` and is excluded from the required-path budget; structure establishes orientation, objective-grounded teaching, and practice with visible feedback without requiring one section count or order; diagrams are contextual support where they improve comprehension; **exactly one code popup** (code-cta + `.code-modal` + codeviewer.js loaded; Bedrock code, or on an AWS/GCP provider page one `pre.cv-raw[data-cloud]` tab per provider; no `openai`/`gpt` in the snippet; code HTML-escaped); on a provider page every rule holds **per selected provider**; every claim traces to the research artifact (no invented facts); Sources block present, all URLs 200 | repass: trim/expand, re-cite |
| **C** | Design / learner flow | use W1 readings as compatibility evidence, not a universal layout; establish clear orientation, objective-grounded teaching, and practice with visible feedback; use a meaningful contextual diagram only where relationships benefit from one; preserve shared components/contracts while allowing legitimate per-objective variation; browser-check hierarchy, interaction feedback, accessibility, and narrow layouts against the intended learner job | repass: rework learner flow or supporting visual |
| **D** | Question | **≥4 questions per technical concept-id** (feeds WEAK_TARGET=4 without repeats); tagged to correct concept-ids; grounded in research (no deprecated-API questions); difficulty spread; new concept-ids added to backend CONCEPTS taxonomy | repass: author more / re-tag |
| **E** | Integration | `?day=wWWdN` scopes right; cards uniform; progress backfills; all new links 200 | fix wiring (serial) |

### Organizer ↔ sub-agent reporting contract

Sub-agents return to this terminal ONLY a compact record — never file contents or
full critiques (keeps the organizer context lean across a 35-day run):

```json
{
  "task": "w03d2 reading",
  "status": "done | flagged",
  "passes": 2,
  "flags": ["..."],          // present only when status=flagged
  "summary": "one short paragraph: what was produced + key decisions"
}
```

The organizer aggregates these into a final run report: per-task status table,
the flagged items (with attempt summaries) needing human review, and a one-line
summary per task. Everything else stays in the sub-agents.

---

## W3-8 day topics (W7–8 remapped 2026-10-14)

Five reading-days each (Mon–Fri); d5 is the ★ milestone. Alternative research is a separate Wednesday ritual and does not replace the core d3 route. The table feeds `args.days = [{d,topic,sub}, …]` when the fan-out workflow is used.

| Wk | Theme (core tech) | d1 | d2 | d3 (Wed) | d4 | d5 ★ |
|----|----|----|----|----|----|----|
| W3 | Single-Agent + Memory (LangChain v1.0 +MCP) | Agent architectures + ReAct loop | Tools & MCP (tool/context interface) | *alt:* LC v1 vs CrewAI/AutoGen/OpenAI Agents SDK | Agent memory: working vs long-term | Production single agent E2E |
| W4 | Multi-Agent Systems (LangGraph + CrewAI) | Orchestration patterns (supervisor/swarm/handoffs) | LangGraph state/persistence/checkpointers | *alt:* CrewAI/AutoGen vs LangGraph | Operating multi-agent systems (cost, approval, traces, provider seam) | Multi-agent architecture defense + brownfield readout |
| W5 | Neo4j KG + Context Engineering | Property graph, Cypher, local Neo4j | Traversal, integrity, import, rules, ADR lock/defer | GraphRAG construction + three retrievers | Hybrid context, grounding, performance, MCP/topology | Graph model review + two-audience GraphRAG readout |
| W6 | Kafka & Event-Driven AI Pipelines | EDA judgement + Kafka foundations + local CLI | Delivery semantics + schemas + Python + managed economics | MSK judgement + event-driven agents + backpressure + Chroma/Neo4j | E2E pipeline + failure/rebalance + OTel + runbooks + static egress | Architecture defense + throughput/lag/egress readout |
| W7 | Terraform + Ansible & AI CI/CD | Terraform judgement, providers, resources, state, plan, lifecycle | Modules, environments, secrets, drift, AI-assisted review | Ansible inventory, playbooks, roles, handlers, idempotence, promotion estimate | CI quality/security/drift/eval gates, human approval, rollback evidence | Project 2 primary-cloud ADR, rebuild tabletop, two-audience defense |
| W8 | AI Observability, SRE & Reliability Guardrails | AI service signals, latency/quality/cost SLO, error budget | OTel traces/metrics/logs, Collector, GenAI spans, drift | Agent/model/tool/Kafka correlation, dashboards, bad-answer root cause | Offline/online evals, guardrails, retries, circuits, graceful degradation, drills | Incident timeline, runbook, rollback/degrade decision, reliability readout |

## Cross-week concept collision (fixed 2026-07-01)

Weeks 0-2 concepts are LIVE in backend `CONCEPTS` (plain kebab-case ids; day noted in the
label, e.g. `chunking-strategy` "…(w02d1)"). W3/W4 stubs are pre-seeded (`agent-complexity`,
`human-in-loop`, `checkpointing`, `agent-observability`, `knowledge-graph`,
`legacy-modernization`). Without awareness, a per-week reconciler mints synonyms that collide
at wire time.

Fix landed in `week-fanout.js`: the reconciler now **reads live `CONCEPTS` first**, reuses an
existing id when meaning matches (incl. the pre-seeded stubs), mints only genuinely-new
plain-kebab ids, and tags each canonical concept `isNew`. The reconcile critic fails any
`isNew=true` id that collides with a live id. **Wire step appends only `isNew=true` concepts**
to `CONCEPTS` (reused ids are already present).

## Open follow-ups

- [x] Retrofit Sources block onto all 7 remaining Week-1 readings (done; URLs
      normalized to canonical, all 200).
- [x] Confirm tech-gap additions per week (confirmed 2026-06-29).
- [x] Build the run as a Workflow script — `content/docs/workflows/week-fanout.js`
      (generalized, args-driven by week). Run W3-8 with
      `Workflow({ scriptPath, args:{ week, phase, days:[{d,topic,sub},...] } })`.
- [x] **W2 (RAG) shipped 2026-06-29** — first gated run, 0 flagged across 92
      agents. 5 readings live, 124 questions + 20 day-aligned concepts deployed.
      Shakedown fixes folded into the script: (1) concept-reconciliation step
      (parallel research coined dup ids); (2) no question-critic truncation;
      (3) explicit `weeks/wWW/wWWdN.html` filename convention.
- [x] Backfill W1 thin technical concepts to ≥4 questions each — DONE
      (2026-07-01, `docs/workflows/w1-backfill.js`; 0 flagged, 18 Q → `tec-021..038`,
      inserted into BANK, all 9 targets now ≥4). Pending `wrangler deploy` to go live.
      Target set (true counts):
      context-window(1→4), model-selection(2), api-integration(2), idempotency(2),
      prompt-engineering(2), structured-output(2), token-optimization(2),
      output-guardrails(2), hallucination-grounding(3→4) = 18 new Q. Questions-only
      (W1 has no research artifact; ground against W1 reading HTML, dedup vs BANK).
      `requirements-synthesis` / `llm-client-architecture` intentionally left at 0
      (reading-only, for STT concept-check). `knowledge-graph`/`agent-observability`/
      `checkpointing`/`legacy-modernization` fill when W3/W4 authored.
- [x] Cross-week concept collision fix (2026-07-01) — reconciler is live-taxonomy
      aware; wire appends only isNew concepts. See section above.
- [ ] Build the deferred "try it" interactives: each reading drops `.ix-future`
      placeholders + logs them to `docs/future-interactives.md`. Stand up the
      backend examples per the tech being taught, then replace placeholders with
      functional `ix-run` blocks. (Content first; interactivity later.)
- [ ] Decide W9-10 once the client is known (~W6-7), then re-run this workflow
      with domain-updated topics.

---

## Client-coupling convention (added 2026-07-30)

Every reading-day deliverable targets **that week's client packet**, not a generic "your project"
or notes repo. The packet in `content/client-delivery.html` (source of truth:
`projects/{healthcare,finance}/client-packets.md`) already supplies the ask, the handover
artifacts, the dig questions, and the deliverable shape — the reading's job is to teach the craft
and then point at it.

Rules for authoring W7+:
1. Each day's `#goals-modal` `.deliv-list` names the brownfield repo and deep-links
   `../../client-delivery.html?w=NN`.
2. The five days chain into **one** artifact the packet asks for, rather than five unrelated ones.
3. The ★ milestone day ends on the packet's stated deliverable plus an **outcome line** — what
   changes for a person at the client, and the number that proves it.
4. Reserve "your own project (or a past one)" only for landscape/comparison days where the client
   system genuinely isn't the subject (e.g. a tool-matrix day).

**Retrofit status:** W6 done (2026-07-30). W5 was subsequently replaced by the source-authoritative
Neo4j/context-engineering curriculum. **W2, W3, W4 still use the old "your project / notes repo"
framing** — tracked retrofit, not yet scheduled.

The superseded Week 5 review is retained as a short historical pointer in
`docs/w05-fde-alignment-review.md`.
