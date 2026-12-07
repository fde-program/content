/* Juniper Vale Mutual Loss Desk: the inherited system, as the Week 1 handover describes it (Project 1, brownfield).
   Board: the modules of the one modular monolith that the Week 1 ask touches, the SQLite database under them, the
     handover files, and the model-written summary the client wants (not built yet, drawn greyed on its own lane).
   Source (read only): next/client-delivery-data.js, window.CLIENT.insurance.weeks[1]: the client ask, the handover
     (starter repository, ticket JVM-101, the ModelGateway seam, the contractor's placeholder, the records manager's
     note, model access), the questions to dig into, and the known problems as stated. Every file named here is in
     the starter repository fde-program/fde-pc-insurance-modernization.
   Rules kept: only learner-visible fields are used (never the trainer-only hidden list or facilitator notes); no
     timing is drawn, so every ms is 0. Checked 2026-12-07 with buildModel(spec).errors (empty). */

const DIG = {
  where: "The app builds the placeholder at startup (app/main.py) but no screen shows a summary yet: where should one appear for a supervisor, and how would they tell a model-written summary from a fallback?",
  limit: "Open JVM-CL-250902: what does its coverage snapshot hold for the dwelling limit, and what should a summary say about it?",
  fields: "Which claim fields does a summary actually need, and which (policyholder details, the AS400-* case reference) must never reach a model or a log?",
  call: "What does a production model call need that a quick demo skips: a timeout, retries with backoff, an output ceiling, a cost record, and what is safe to log?",
};

const greyModel = { skip: ["model"] };   // not built yet: drawn, not run
const IN_MONOLITH = "Module of the one modular monolith, over SQLite";

export default {
  id: "jv-architecture",
  title: "Juniper Vale Mutual Loss Desk: the system you inherit in Week 1",
  lanes: [
    { id: "files", label: "Files in the handover", z: 3.0 },
    { id: "app", label: "One modular monolith", z: 0 },
    { id: "data", label: "Database", z: -3.0 },
    { id: "green", label: "Not built yet", z: -6.0, side: true },
  ],
  nodes: [
    { id: "supervisor", kind: "person", name: "Claims supervisor", lane: "app", col: 0, size: "s", scenarios: ["morning"],
      runs: "Morning review, before work is handed out",
      does: "Reads every evidence note on every open claim before handing out work. The client’s ask: after a wind event that queue doubles." },
    { id: "claims", kind: "input", name: "Claims", lane: "app", col: 1, scenarios: ["morning", "gen1"],
      runs: IN_MONOLITH,
      does: "Each claim and its detail screen, which shows the claim’s AS400-* legacy case reference." },
    { id: "coverage", kind: "check", name: "Coverage snapshot", lane: "app", col: 2, size: "s", scenarios: ["gen1"],
      runs: IN_MONOLITH,
      does: "The coverage a claim was decided against. Generation-1 snapshots come from before the migration; a limit that never left Polaris shows as “Not migrated”." },
    { id: "evidence", kind: "doc", name: "Evidence", lane: "app", col: 3, scenarios: ["morning"],
      runs: IN_MONOLITH,
      does: "The evidence notes on each claim: what the supervisors read by hand every morning." },
    { id: "gateway", kind: "router", name: "ModelGateway seam", lane: "app", col: 4, scenarios: ["morning", "gen1"],
      runs: "app/modernization/contracts.py",
      does: "complete(ModelRequest) -> ModelResult. The result carries provider, model, unit counts, a cost estimate and fallback_used." },
    { id: "placeholder", kind: "shield", name: "Local rules placeholder", lane: "app", col: 5, size: "s", scenarios: ["morning"],
      runs: "DeterministicSummaryGateway in app/modernization/local_baseline.py, built at startup in app/main.py",
      does: "“Safe local fallback, not an LLM and not a semantic model.” Keeps the first words of the notes after “Deterministic local summary:”, with fallback_used true and a cost of 0. No screen shows its output yet." },
    { id: "sqlite", kind: "db", name: "SQLite", lane: "data", col: 3, size: "l", scenarios: ["morning", "gen1"],
      parts: ["claims", "evidence notes"],
      runs: "Under every module of the monolith",
      does: "The one database, seeded with synthetic claims, coverage snapshots and evidence notes." },
    { id: "ticket", kind: "doc", name: "training/change_requests.json", lane: "files", col: 1, size: "s", scenarios: ["morning"],
      runs: "A file in the starter repository",
      does: "Ticket JVM-101: “Put a budgeted model gateway behind claim summaries.” The local rules provider stays the default and is tested without credentials." },
    { id: "note", kind: "doc", name: "Records manager’s note", lane: "files", col: 2, size: "s", scenarios: ["gen1"],
      runs: "In the Week 1 handover",
      does: "“Two seeded claims predate the Polaris migration. If your summary quotes a dwelling limit on JVM-CL-250902, something fabricated it; that limit never left Polaris.”" },
    { id: "access", kind: "key", name: "Model access", lane: "files", col: 5, size: "s", scenarios: ["morning"],
      runs: "In the Week 1 handover",
      does: "Day 1 has no model key. Tuesday to Friday the trainer hands each learner a short-lived Amazon Bedrock key, kept in an environment variable, never in the repository, a log or a chat. The tests run without it." },
    { id: "model", kind: "llm", name: "Model-written evidence summary", lane: "green", col: 4, scenarios: ["morning", "gen1"],
      runs: "Nothing yet: no live model call anywhere in the system",
      does: "What the client wants: a short evidence summary for each claim before morning review, through the ModelGateway seam, with the placeholder as the fallback. Your Week 1 build." },
  ],
  edges: [
    { from: "supervisor", to: "claims" },
    { from: "claims", to: "coverage" },
    { from: "claims", to: "evidence" },
    { from: "evidence", to: "gateway" },
    { from: "gateway", to: "placeholder" },
    { from: "claims", to: "sqlite" }, { from: "evidence", to: "sqlite" },
    { from: "gateway", to: "model", arc: true, hidden: true },
    { from: "note", to: "coverage", arc: true, hidden: true, peak: 1.2 },
  ],
  scenarios: [
    { id: "morning", name: "One morning summary, as the system stands",
      blurb: "Follow one claim from the supervisor’s queue to the seam where a summary should come from, and see what comes back today.",
      steps: [
        greyModel,
        { run: "supervisor", note: "morning review",
          log: "A claims supervisor opens the morning queue before handing out work",
          say: { title: "The client’s words", detail: "“After a wind event that queue doubles.”" } },
        { go: "supervisor>claims" },
        { run: "claims", note: "open claim",
          log: "The supervisor opens a claim. Today they read its evidence notes by hand" },
        { go: "claims>evidence" },
        { pass: "evidence", note: "every note",
          log: "Every evidence note on the claim is read, one by one, on every open claim" },
        { go: "evidence>sqlite" },
        { pass: "sqlite", open: true, parts: ["idle", "run"], note: "evidence notes",
          log: "The notes come out of SQLite" },
        { go: "evidence>gateway" },
        { run: "gateway", note: "ModelGateway",
          log: "The seam a summary would go through: ModelGateway.complete in app/modernization/contracts.py, already defined" },
        { go: "gateway>placeholder" },
        { run: "placeholder", note: "fallback_used",
          log: "The only gateway that exists is the contractor’s placeholder: it keeps the first words of the notes after “Deterministic local summary:”, with fallback_used true. No screen shows it yet",
          say: { title: "The client’s words", detail: "“The plumbing is there.”" } },
        { run: "ticket", note: "JVM-101",
          log: "Ticket JVM-101: put a budgeted model gateway behind claim summaries; the local rules provider stays the default and is tested without credentials" },
        { run: "access", note: "Tue to Fri",
          log: "Model access: no key on Day 1; a short-lived Amazon Bedrock key from the trainer Tuesday to Friday, kept in an environment variable" },
        { wait: "model", note: "not built yet",
          log: "No live model call anywhere yet. The model-written summary behind the seam is your Week 1 build" },
        { end: "warn", title: "Questions to dig into", text: DIG.where + " " + DIG.call },
      ] },
    { id: "gen1", name: "A claim from before the migration (JVM-CL-250902)",
      blurb: "The client says the data’s clean. One seeded claim says otherwise, and a summary has to say so too.",
      steps: [
        greyModel,
        { run: "claims", note: "JVM-CL-250902",
          log: "Claim JVM-CL-250902 opens. It was decided before the January Polaris migration and carries an AS400-* legacy case reference",
          say: { title: "The client’s words", detail: "“Our older claims all came over to Polaris in the January migration, so the data’s clean.”" } },
        { go: "claims>sqlite" },
        { pass: "sqlite", open: true, parts: ["run", "idle"], note: "claim row" ,
          log: "Its row and its generation-1 coverage snapshot come out of SQLite" },
        { go: "claims>coverage" },
        { run: "coverage", note: "Not migrated",
          log: "The snapshot is generation 1: the dwelling limit shows as “Not migrated”" },
        { run: "note", note: "never left Polaris",
          log: "The records manager’s note: if a summary quotes a dwelling limit on JVM-CL-250902, something fabricated it; that limit never left Polaris" },
        { run: "gateway", note: "same seam",
          log: "Any summary of this claim goes through the same ModelGateway seam, and the AS400-* reference must not leave the server" },
        { wait: "model", note: "not built yet",
          log: "Not built yet: a summary that states the unmigrated-limit gap instead of inventing an amount" },
        { end: "warn", title: "Questions to dig into", text: DIG.limit + " " + DIG.fields },
      ] },
  ],
};

/* Mockup of a planned feature (client page, pass 4): "Show this week's approved changes".
   Two changes the Week 1 deliverable names, drawn as ghost blocks on top of the inherited system. They are proposals,
   not facts about the client's system: each is labelled with who approved it, and the client page checks the
   learner's own decisions on record before calling it approved. The default export above is unchanged. */
export const proposals = {
  week: 1,
  items: [
    { id: "budget", decision: "Budgeted gateway: timeout, retry, output ceiling, cost record", approver: "Platform lead" },
    { id: "limitgap", decision: "Summaries state the unmigrated-limit gap", approver: "Records manager" },
  ],
};
export function withProposals(spec) {
  const by = Object.fromEntries(proposals.items.map(p => [p.id, p]));
  const label = id => { const a = by[id].approver; return `Proposed by you, approved by the ${/^\S+\s+[A-Z][a-z]/.test(a) ? a : a.charAt(0).toLowerCase() + a.slice(1)}`; };
  const ids = proposals.items.map(p => p.id);
  return {
    ...spec,
    id: spec.id + "-proposed",
    lanes: [...spec.lanes, { id: "proposed", label: "Proposed changes (mockup)", z: 6.0 }],
    nodes: [
      ...spec.nodes,
      { id: "budget", kind: "shield", name: "Budgeted gateway (proposed)", lane: "proposed", col: 4, size: "s",
        runs: label("budget"),
        does: "From the Week 1 deliverable: a budgeted model gateway behind ModelGateway, with a timeout, retry with backoff, structured-output parsing with a prompt version, a per-request output ceiling and a token and cost record. Not built yet." },
      { id: "limitgap", kind: "check", name: "Unmigrated-limit check (proposed)", lane: "proposed", col: 2, size: "s",
        runs: label("limitgap"),
        does: "From the Week 1 deliverable: summaries that state the unmigrated-limit gap on generation-1 claims, never a made-up amount. Not built yet." },
    ],
    edges: [
      ...spec.edges,
      { from: "gateway", to: "budget", arc: true, peak: 1.4 },
      { from: "budget", to: "model", arc: true, peak: 1.0 },
      { from: "coverage", to: "limitgap", arc: true, peak: 1.2 },
    ],
    scenarios: spec.scenarios.map(sc => ({
      ...sc,
      steps: sc.steps.map((s, i) => i === 0 && s.skip ? { ...s, skip: [...s.skip, ...ids] } : s),
    })),
  };
}
