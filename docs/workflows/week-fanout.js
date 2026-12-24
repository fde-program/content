// Generalized week fan-out workflow (W3-8). Run with:
//   Workflow({ scriptPath: "content/docs/workflows/week-fanout.js",
//              args: { week: 3, phase: "agent",
//                      days: [ {d:1, topic:"...", sub:"..."}, ... 5 entries ... ] } })
//
// Fixes baked in from the W2 shakedown:
//  1. CONCEPT RECONCILIATION step (serial, after research) — parallel research
//     agents coined overlapping ids (embedding-dimensions vs -dimensionality);
//     one agent now dedupes into a canonical taxonomy + remap BEFORE authoring,
//     and assigns each concept its canonical home day (fixes concept-bleed).
//  2. NO critic truncation — the question critic sees the full question set.
//  3. Filename convention is explicit: weeks/wWW/wWWdN.html.
//  4. CODE POPUP per day (from the W1/W2 rollout) — each reading ships one
//     read-only VS Code-style "production code" popup at its key concept, and
//     any LLM call in it uses AWS Bedrock (Converse + bearer token, Haiku 4.5
//     default), never OpenAI. Authored + critic-gated below; codeviewer.js is
//     already a shared asset. Snippet code stays out of prose (prose keeps its
//     legitimate multi-vendor comparisons).
//
// The workflow does research -> reconcile -> readings + questions (gated, 3-pass
// repass). It returns structured data; the ORCHESTRATOR does the serial wiring
// (next/data.js WEEKS, curriculum-map.js weeks, progress ORDER, backend CONCEPTS+BANK) and the
// Gate E integration check + conditional deploy.

export const meta = {
  name: 'week-fanout',
  description: 'Generalized week fan-out: research -> reconcile concepts -> readings + questions, gated with 3-pass repass loops',
  phases: [
    { title: 'Research' },
    { title: 'Reconcile' },
    { title: 'Readings' },
    { title: 'Questions' },
  ],
}

const A = typeof args === 'string' ? JSON.parse(args) : (args || {})   // runtime passes args as a JSON string
const WEEK = A.week || 0
const WW = String(WEEK).padStart(2, '0')
const ROOT = '/Users/jestercharles/2463-fde'   // absolute — agent CWD drifts, relative paths land in wrong dirs
const BACKEND = `${ROOT}/backend/src/index.js`
const TEMPLATE = `${ROOT}/content/weeks/w01/d1.html`
const RDIR = `${ROOT}/content/docs/research/w${WW}`
const WDIR = `${ROOT}/content/weeks/w${WW}`
const DAYS = (A.days || []).map(x => ({ ...x, slug: `w${WW}d${x.d}` }))

const RESEARCH_SCHEMA = { type:'object', additionalProperties:false, properties:{
  concepts:{ type:'array', items:{ type:'object', additionalProperties:false, properties:{ id:{type:'string'}, label:{type:'string'} }, required:['id','label'] } },
  sourceCount:{ type:'number' }, summary:{ type:'string' } }, required:['concepts','sourceCount','summary'] }
const VERDICT = { type:'object', additionalProperties:false, properties:{ pass:{type:'boolean'}, critiques:{type:'array', items:{type:'string'}}, summary:{type:'string'} }, required:['pass','critiques','summary'] }
const RECONCILE_SCHEMA = { type:'object', additionalProperties:false, properties:{
  canonical:{ type:'array', items:{ type:'object', additionalProperties:false, properties:{ id:{type:'string'}, label:{type:'string'}, day:{type:'string'}, isNew:{type:'boolean'} }, required:['id','label','day','isNew'] } },
  remap:{ type:'array', items:{ type:'object', additionalProperties:false, properties:{ from:{type:'string'}, to:{type:'string'} }, required:['from','to'] } },
  summary:{ type:'string' } }, required:['canonical','remap','summary'] }
const READING_SCHEMA = { type:'object', additionalProperties:false, properties:{
  summary:{type:'string'}, wordCount:{type:'number'}, steps:{type:'number'}, codeFile:{type:'string'},
  futureInteractives:{ type:'array', items:{ type:'object', additionalProperties:false, properties:{ concept:{type:'string'}, description:{type:'string'} }, required:['concept','description'] } } },
  required:['summary','wordCount','steps','futureInteractives'] }
const QUESTIONS_SCHEMA = { type:'object', additionalProperties:false, properties:{
  concept:{type:'string'},
  questions:{ type:'array', items:{ type:'object', additionalProperties:false, properties:{
    prompt:{type:'string'}, tier:{type:'string'}, concepts:{type:'array', items:{type:'string'}}, rubricHints:{type:'string'}, strongAnswer:{type:'string'} },
    required:['prompt','tier','concepts','rubricHints','strongAnswer'] } },
  summary:{type:'string'} }, required:['concept','questions','summary'] }

async function gated(label, phaseName, gen, crit) {
  let result = await gen(null)
  for (let pass = 1; pass <= 3; pass++) {
    const v = await crit(result, pass)
    if (v && v.pass) return { task: label, status:'done', passes: pass, summary: (v.summary || (result&&result.summary) || ''), result }
    if (pass === 3) return { task: label, status:'flagged', passes: 3, flags: (v ? v.critiques : ['critic returned null']), summary: (result&&result.summary) || (v&&v.summary) || '', result }
    result = await gen(v ? v.critiques : ['prior critic hard-failed (returned null) — regenerate from scratch, full quality bar'])
  }
}
const fix = (cr) => cr && cr.length ? ('\n\nThis is a REPASS. A critic flagged these issues — fix every one, keep what was good:\n- ' + cr.join('\n- ')) : ''

// ---------- PHASE 1: RESEARCH ----------
phase('Research')
const research = await parallel(DAYS.map(day => () => gated(
  `${day.slug} research`, 'Research',
  (cr) => agent(
    `You are the research agent for FDE curriculum ${day.slug} — "${day.topic}" (${day.sub}).\n`+
    `Produce a CURRENT, source-backed brief authoring will cite. Models default to stale advice; verify against current docs.\n`+
    `1. Use WebSearch + WebFetch (ToolSearch: select:WebSearch,WebFetch). Prefer official/primary docs and primary papers (arxiv). No SEO blogs.\n`+
    `2. VERIFY every URL with WebFetch — real content, supports the claim. Never include an unverified URL.\n`+
    `3. Write ${RDIR}/${day.slug}.md: title, version-stamps, ## Claims (each with [title](url)), ## Sources.\n`+
    `4. Define 3-6 technical concept-ids (kebab-case) scoped TIGHTLY to THIS day's topic — do not reach into later days' topics.\n`+
    `Return the concept list, sources verified, 2-sentence summary.`+fix(cr),
    { schema: RESEARCH_SCHEMA, label:`${day.slug}:research`, phase:'Research' }),
  (_r) => agent(
    `RESEARCH CRITIC for ${RDIR}/${day.slug}.md (topic: ${day.topic}). Read it. Load WebFetch (ToolSearch: select:WebFetch).\n`+
    `PASS only if: every Claim has a source URL; spot-check >=3 URLs with WebFetch (real supporting content); version stamps present + CURRENT (flag deprecated APIs); 3-6 concept-ids defined and scoped to THIS day only.\n`+
    `Else pass=false with specific critiques. One-sentence summary.`,
    { schema: VERDICT, label:`${day.slug}:research-crit`, phase:'Research' })
)))

const rawConcepts = []
research.forEach((r, i) => { if (r && r.result && Array.isArray(r.result.concepts)) r.result.concepts.forEach(c => rawConcepts.push({ ...c, day: DAYS[i].slug })) })

// ---------- PHASE 2: RECONCILE (serial — fixes cross-agent id drift) ----------
phase('Reconcile')
const recon = await gated(
  `w${WW} concept reconciliation`, 'Reconcile',
  (cr) => agent(
    `You are the CONCEPT RECONCILER for Week ${WEEK}. The parallel research agents proposed these concept-ids (with the day each came from):\n`+
    JSON.stringify(rawConcepts, null, 1) + '\n'+
    `FIRST read ${BACKEND} — the CONCEPTS object is the LIVE, already-shipped taxonomy (Weeks 0-2 plus pre-seeded stubs). Those ids are plain kebab-case; the day is noted in the LABEL, never in the id.\n`+
    `Produce a CLEAN canonical taxonomy:\n`+
    `- If a proposed concept means the SAME thing as a live CONCEPTS id, REUSE that exact live id — do NOT mint a synonym. Pre-seeded stubs (e.g. agent-complexity, human-in-loop, checkpointing, agent-observability, knowledge-graph, legacy-modernization) are the intended homes for this week's matching concepts; reuse them.\n`+
    `- Merge near-duplicates and exact duplicates WITHIN this week into ONE canonical id (kebab-case). e.g. "embedding-dimensions" + "embedding-dimensionality" -> one id.\n`+
    `- For genuinely new concepts, mint a plain kebab-case id that collides with NO live CONCEPTS id and NO other canonical id.\n`+
    `- isNew = false for any id reused from the live taxonomy, true for a newly minted id.\n`+
    `- Assign each canonical concept its correct HOME day = the earliest day whose topic genuinely introduces it (fix concept-bleed where an early day over-reached into a later day's topic).\n`+
    `- Return remap = every original id -> its canonical id (include identity maps where unchanged).\n`+
    `Return canonical[] (each with isNew), remap[], one-sentence summary.`+fix(cr),
    { schema: RECONCILE_SCHEMA, label:`w${WW}:reconcile`, phase:'Reconcile' }),
  (r) => agent(
    `RECONCILE CRITIC for Week ${WEEK}. Reconciler output:\n`+ JSON.stringify(r, null, 1) +'\n'+
    `Original concepts:\n`+ JSON.stringify(rawConcepts, null, 1) +'\n'+
    `Read ${BACKEND} CONCEPTS (the live shipped taxonomy).\n`+
    `PASS only if: no two canonical ids are near-duplicates; NO canonical id marked isNew=true collides with or near-duplicates a LIVE CONCEPTS id (a concept matching a live id MUST reuse that id with isNew=false); every original id appears in remap; each canonical concept's home day is plausible for its topic; ids are plain kebab-case (no week prefix, day only in the label).\n`+
    `Else pass=false with specific critiques. One-sentence summary.`,
    { schema: VERDICT, label:`w${WW}:reconcile-crit`, phase:'Reconcile' })
)
const reconResult = (recon && recon.result) || { remap: [], canonical: [] }   // gen hard-fail leaves result null
const remap = {}
;(reconResult.remap || []).forEach(m => { remap[m.from] = m.to })
const canonical = reconResult.canonical || []
const canonByDay = {}
canonical.forEach(c => { (canonByDay[c.day] = canonByDay[c.day] || []).push(c.id) })
log(`Reconciled ${rawConcepts.length} -> ${canonical.length} canonical concepts`)

// ---------- PHASE 3: AUTHOR readings + questions (use canonical concepts) ----------
phase('Readings')
const readings = await parallel(DAYS.map((day) => () => gated(
  `${day.slug} reading`, 'Readings',
  (cr) => agent(
    `Reading author for FDE ${day.slug} — "${day.topic}" (${day.sub}).\n`+
    `Read (1) ${TEMPLATE} as the compatibility reference for head/meta, shared chrome, required hooks, modals, navigation, and script includes. Preserve those contracts, but choose a learner-first structure suited to the objective rather than copying one section order or diagram-led layout. (2) ${RDIR}/${day.slug}.md — your ONLY source of facts.\n`+
    `Write ${WDIR}/${day.slug}.html (FILENAME MUST BE ${day.slug}.html):\n`+
    `- <meta name="fde-day" content="${day.slug}"> and <meta name="fde-concepts" content="..."> using ONLY these canonical concept-ids for this day: ${JSON.stringify(canonByDay[day.slug] || [])}.\n`+
    `- Core-30 contract (docs/week-fanout-plan.md): the whole required day (orientation + teaching + practice/feedback + check, with a diagram only where it helps) fits within 30 min. Required-path prose <=1,800 words, reading minutes = round(words / 150). Vary section count, order, and interaction form to fit the objective.\n`+
    `- Visible label shaped "Core 30 · ~N min read · N interaction · N-Q check" with the actual counts substituted.\n`+
    `- Advanced material goes in details.deep[data-core="optional"] outside the required path; it is NOT counted in the required-path word budget.\n`+
    `- Add window.DIAGRAM (nodes/edges/captions) only when spatial, architectural, state, or flow relationships improve comprehension. Keep it contextual to the relevant teaching or practice rather than making it the lesson spine; when present, captions and nodes must map clearly to the supported concept.\n`+
    `- Comprehension-check modal (model on d1's quiz); its actual question count appears in the Core 30 label.\n`+
    `- "Sources & deeper dive" <section class="reading-sources"> before </article> with the brief's verified URLs.\n`+
    `- DO NOT build functional ix-run blocks. Where a live try-it belongs, insert <div class="ix-future"><div class="k">Interactive — future goal</div><p>Planned: ... Needs backend standup.</p></div> and report each in futureInteractives.\n`+
    `- ADD ONE read-only "production code" popup for THIS day's single key concept (the one that's hard to grasp without seeing the implementation). (a) load <script src="../../assets/js/codeviewer.js"></script> right after interactive.js; (b) place a <button class="code-cta" type="button" data-modal="code-${day.slug}"><span class="cc-ico">&lt;/&gt;</span> See the production code <span class="cc-meta">· FILE.py</span></button> at that concept; (c) before the roster.js <script>, add <div id="code-${day.slug}" class="modal-overlay" hidden><div class="modal-card code-modal"><button class="modal-close" type="button" aria-label="Close">✕</button><h2>…</h2><p class="cv-cap">…</p><div class="cv" data-file="FILE.py" data-lang="python"><pre class="cv-raw">HTML-ESCAPED CODE</pre></div><p class="cv-foot">…</p></div></div>. Copy the exact markup from w01/d1.html's code-w1d1 popup. Code is SHORT (~15-30 lines), production-shaped, and MUST HTML-escape < > &. For ANY LLM call use AWS Bedrock ONLY (boto3 bedrock-runtime + Converse API; auth via AWS_BEARER_TOKEN_BEDROCK bearer token, no IAM; default Claude Haiku 4.5 "us.anthropic.claude-haiku-4-5-20251001-v1:0", size up to Sonnet 4.6 "us.anthropic.claude-sonnet-4-6-v1" ONLY where sizing up is the lesson) — NEVER OpenAI in code. Verify any Bedrock API shape you're unsure of via WebFetch before writing. Report the filename in codeFile.\n`+
    `- window.FDE_NEXT to the next day (w${WW}d${day.d+1}.html, or ../../index.html for the last day).\n`+
    `- Relative paths ../../assets/... and the template's <script src> includes (incl. progress.js + day-summary.js — the end-of-reading STT summary that completes the day).\n`+
    `Return summary, wordCount (prose), steps, futureInteractives.`+fix(cr),
    { schema: READING_SCHEMA, label:`${day.slug}:reading`, phase:'Readings' }),
  (_r) => agent(
    `READING + DESIGN CRITIC for ${WDIR}/${day.slug}.html. Read it, ${RDIR}/${day.slug}.md (allowed sources), ${TEMPLATE} (compatibility reference for shared contracts, not a required section order or layout). Load WebFetch (ToolSearch: select:WebFetch).\n`+
    `PASS only if: required-path prose <=1,800 words (excluding details.deep[data-core="optional"]); visible "Core 30 · ~N min read · N interaction · N-Q check" label whose min-read N = round(required words / 150) and whose interaction/check N values are the actual counts (an AWS/GCP provider page carries one label per path, "Core 30 · AWS · …" and "Core 30 · GCP · …", each measured on that path per tests/test_cloud_core30.py); the lesson provides clear orientation, objective-grounded teaching, and practice with visible feedback, with section count/order varied as appropriate; any window.DIAGRAM is contextual, valid, and mapped to the concept it supports rather than required as the organizing spine; comprehension-check modal present; any optional depth in details.deep[data-core="optional"]; .reading-sources present with >=3 URLs spot-checked live; every claim traces to the brief (flag invented facts); >=1 .ix-future placeholder and ZERO functional ix-run; EXACTLY ONE code popup (a code-cta button + a #code-${day.slug} .code-modal with a .cv/.cv-raw snippet + codeviewer.js loaded) whose code is Bedrock (boto3/Converse) — or, on an AWS/GCP provider page, one pre.cv-raw[data-cloud] tab per provider (AWS: Bedrock; GCP: Google Gen AI SDK on Gemini Enterprise Agent Platform) — with NO openai/gpt/OpenAI-embedding code in the snippet with the code HTML-escaped; meta fde-concepts uses only the canonical ids ${JSON.stringify(canonByDay[day.slug] || [])}; shared shell, progress, deep-link, static-fallback, and accessibility contracts remain intact.\n`+
    `Else pass=false with specific critiques. One-sentence summary.`,
    { schema: VERDICT, label:`${day.slug}:reading-crit`, phase:'Readings' })
)))

// Salvage (W3 bug c): a StructuredOutput hard-fail on the RETURN often follows a
// successfully WRITTEN file. A null entry here is NOT "no file" — post-hoc critic
// checks the disk. Never let a hard-fail vanish from flaggedCount.
const readingsRepaired = await parallel(DAYS.map((day, i) => () => {
  const r = readings[i]
  if (r && r.status) return Promise.resolve(r)
  return agent(
    `POST-HOC SALVAGE CRITIC for ${WDIR}/${day.slug}.html. The authoring agent hard-failed its structured return, but it may have already written a valid file. If the file does NOT exist, return pass=false with critique "file missing — regenerate". Otherwise apply the FULL reading critic: read it, ${RDIR}/${day.slug}.md (allowed sources), ${TEMPLATE} (compatibility reference for shared contracts, not a required section order or layout). Load WebFetch (ToolSearch: select:WebFetch).\n`+
    `PASS only if: required-path prose <=1,800 words (excluding details.deep[data-core="optional"]); visible "Core 30 · ~N min read · N interaction · N-Q check" label whose min-read N = round(required words / 150) and whose interaction/check N values are the actual counts (an AWS/GCP provider page carries one label per path, "Core 30 · AWS · …" and "Core 30 · GCP · …", each measured on that path per tests/test_cloud_core30.py); clear orientation, objective-grounded teaching, and practice with visible feedback are present without enforcing one section order; any window.DIAGRAM is contextual and valid; comprehension-check modal present; any optional depth in details.deep[data-core="optional"]; .reading-sources present with >=3 URLs spot-checked live; every claim traces to the brief; >=1 .ix-future placeholder and ZERO functional ix-run; EXACTLY ONE code popup (code-cta + #code-${day.slug} .code-modal + codeviewer.js loaded) — Bedrock, or one pre.cv-raw[data-cloud] tab per provider on an AWS/GCP provider page; no openai/gpt in the snippet; meta fde-concepts uses only ${JSON.stringify(canonByDay[day.slug] || [])}; shared shell, progress, deep-link, static-fallback, and accessibility contracts remain intact.\n`+
    `Else pass=false with specific critiques. One-sentence summary.`,
    { schema: VERDICT, label:`${day.slug}:salvage-crit`, phase:'Readings' }
  ).then(v => ({ task:`${day.slug} reading`, status: (v && v.pass) ? 'done' : 'flagged', passes: 0,
                 ...(v && !v.pass ? { flags: v.critiques } : (v ? {} : { flags: ['salvage critic hard-failed too'] })),
                 summary: 'hard-fail salvage: ' + ((v && v.summary) || 'no verdict'), result: null }))
}))
const readingHardFails = DAYS.map((day, i) => (readings[i] && readings[i].status) ? null : day.slug).filter(Boolean)
if (readingHardFails.length) log(`Salvaged ${readingHardFails.length} hard-failed reading return(s): ${readingHardFails.join(', ')} — wordCount/steps/futureInteractives missing for these, verify at wire time`)

phase('Questions')
const questionSets = await parallel(canonical.map(c => () => gated(
  `${c.id} questions`, 'Questions',
  (cr) => agent(
    `Interview-question author for canonical concept "${c.id}" (${c.label}), Week ${WEEK} day ${c.day}.\n`+
    `Read ${RDIR}/${c.day}.md for grounding. Author >=4 DISTINCT questions testing this concept (WEAK_TARGET=4: a weak learner must see 4 different questions before any repeat).\n`+
    `Each: prompt (spoken-interview, scenario-flavored like the FDE bank), tier ("both"|"senior"), concepts (include "${c.id}", plus other CANONICAL ids only), rubricHints (start "Judge-only."), strongAnswer (start "Judge-only.").\n`+
    `Ground every question in CURRENT practice — no deprecated/stale patterns.\n`+
    `Return concept, questions (>=4), one-sentence summary.`+fix(cr),
    { schema: QUESTIONS_SCHEMA, label:`${c.id}:questions`, phase:'Questions' }),
  (r) => agent(
    `QUESTION CRITIC for canonical concept "${c.id}". The author returned ${r && r.questions ? r.questions.length : 0} questions:\n`+
    JSON.stringify(r && r.questions ? r.questions : [], null, 1) + '\n'+   // FIX: no truncation — critic sees all
    `Read ${RDIR}/${c.day}.md. PASS only if: >=4 distinct non-overlapping questions; each genuinely tests "${c.id}"; all grounded in current practice (no deprecated patterns); rubricHints + strongAnswer present and start "Judge-only."; sensible tier mix.\n`+
    `Else pass=false with specific critiques. One-sentence summary.`,
    { schema: VERDICT, label:`${c.id}:questions-crit`, phase:'Questions' })
)))

// ---------- compact report ----------
// Null -> flagged everywhere (W3 bug c): a hard-failed agent must surface as
// flagged, never silently drop out of flaggedCount.
const repairNulls = (arr, labelFor) => arr.map((x, i) => x || ({ task: labelFor(i), status:'flagged', passes:0, flags:['agent hard-failed (structured return / terminal error)'], summary:'hard-fail — regenerate' }))
const researchRepaired = repairNulls(research, i => `${DAYS[i].slug} research`)
const questionsRepaired = repairNulls(questionSets, i => `${canonical[i].id} questions`)
const reconRepaired = recon || { task:`w${WW} concept reconciliation`, status:'flagged', passes:0, flags:['reconciler hard-failed'], summary:'hard-fail — regenerate' }
const compact = (arr) => arr.filter(Boolean).map(x => ({ task:x.task, status:x.status, passes:x.passes, ...(x.flags?{flags:x.flags}:{}), summary:x.summary }))
const allQuestions = []
questionSets.forEach((q, i) => { if (q && q.result && Array.isArray(q.result.questions)) allQuestions.push({ concept: canonical[i].id, day: canonical[i].day, questions: q.result.questions }) })
const futureInteractives = []
readings.forEach((r, i) => { if (r && r.result && Array.isArray(r.result.futureInteractives)) r.result.futureInteractives.forEach(fi => futureInteractives.push({ day: DAYS[i].slug, ...fi })) })
const flaggedCount = [...researchRepaired, reconRepaired, ...readingsRepaired, ...questionsRepaired].filter(x => x && x.status === 'flagged').length
log(`W${WW} run complete. Flagged items: ${flaggedCount}`)

return {
  week: WEEK, flaggedCount,
  research: compact(researchRepaired), reconcile: compact([reconRepaired])[0],
  readings: compact(readingsRepaired), questions: compact(questionsRepaired),
  concepts: canonical, remap: reconResult.remap,
  questionCounts: allQuestions.map(q => ({ concept:q.concept, day:q.day, n:q.questions.length })),
  questionBank: allQuestions, futureInteractives,
}
