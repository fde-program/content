/* Juniper Vale Mutual Loss Desk: the inherited system, as the Week 1 handover describes it (Project 1, brownfield).
   Board: the modules of the one modular monolith, the SQLite database under them, the handover files, and the
     greenfield assistant (not built yet, drawn greyed on its own lane).
   Source (read only): /home/user/content/client-delivery.html, window.CLIENT.insurance.weeks[1]: the client ask,
     the handover artifacts (architecture note, .env.sample comment, fnol-intake.log line, db/schema.sql excerpt,
     README first line, ticket JV-088), the questions to dig into, and the known problems as stated.
   Rules kept: only learner-visible fields are used (never the trainer-only hidden list or facilitator notes);
     the synthetic claimant name, policy number and injury text from the log line are not copied, only described;
     no cause is drawn for JV-088 because the Week 1 handover gives none; module-to-module calls are not drawn
     because the handover doesn't describe them. The 4 to 5 s on the clock is from JV-088; every other ms is 0.
   Checked 2026-12-02 with buildModel(spec).errors (empty). */

const DIG = {
  log: "What exact fields land in fnol-intake.log on every submission, and who can read that file?",
  readme: "Does the README’s “protected” claim match what schema.sql actually shows for injury_notes?",
  leak: "If this checkout (or its live .env) leaked tomorrow, what would someone immediately hold about real claimants?",
  llm: "Before building the assistant, what does a production LLM call need that a quick demo skips: timeouts, retries, cost limits, and what is safe to log?",
};

const greyAssistant = { skip: ["assistant"] };   // greenfield: drawn, not run
const NAMED_ONLY = "Named in the architecture note. The Week 1 handover says nothing more about this module.";
const IN_MONOLITH = "Module of the one modular monolith, over SQLite";

export default {
  id: "jv-architecture",
  title: "Juniper Vale Mutual Loss Desk: the system you inherit in Week 1",
  lanes: [
    { id: "files", label: "Files in the handover", z: 3.0 },
    { id: "app", label: "One modular monolith", z: 0 },
    { id: "data", label: "Database", z: -3.0 },
    { id: "green", label: "Greenfield: not built yet", z: -6.0, side: true },
  ],
  nodes: [
    { id: "adjuster", kind: "person", name: "Loss Desk adjuster", lane: "app", col: 0, size: "s", scenarios: ["jv088"],
      runs: "The FNOL screen",
      does: "Registers a first notice of loss (FNOL) on the FNOL screen. The client’s ask: adjusters say the screen “hangs” at the worst moments.",
      fails: "Ticket JV-088: the screen spins 4 to 5 s after Save before the claim number appears." },
    { id: "intake", kind: "input", name: "FNOL intake", lane: "app", col: 1, scenarios: ["fnol", "jv088"],
      runs: IN_MONOLITH,
      does: "Takes each first notice of loss. The intake log line shows the request as POST /fnol, with its body." },
    { id: "coverage", kind: "check", name: "Coverage verification", lane: "app", col: 2, size: "s", runs: IN_MONOLITH, does: NAMED_ONLY },
    { id: "evidence", kind: "doc", name: "Evidence custody", lane: "app", col: 3, size: "s", runs: IN_MONOLITH, does: NAMED_ONLY },
    { id: "decisions", kind: "router", name: "Claim decisions", lane: "app", col: 4, size: "s", runs: IN_MONOLITH, does: NAMED_ONLY },
    { id: "audit", kind: "flag", name: "Audit", lane: "app", col: 5, size: "s", scenarios: ["fnol"], runs: IN_MONOLITH,
      does: "Named in the architecture note. Per the schema excerpt, the audit table records status transitions but not reads." },
    { id: "sqlite", kind: "db", name: "SQLite", lane: "data", col: 3, size: "l", scenarios: ["fnol", "claims"],
      parts: ["claims table", "audit table"],
      runs: "Under every module of the monolith",
      does: "The one database. Schema excerpt: claims(id, claim_no, claimant_name, policy_no, injury_notes, status, created_at). injury_notes is plain TEXT. The audit table records status transitions but not reads." },
    { id: "log", kind: "doc", name: "logs/fnol-intake.log", lane: "files", col: 1, scenarios: ["fnol", "claims"],
      runs: "A log file in the checkout",
      does: "One INFO line per submission. The representative line is POST /fnol with the request body: claimant name, policy number and injury notes, in plain text.",
      fails: "Who can read this file is not in the handover. It is one of the questions to dig into." },
    { id: "schema", kind: "schema", name: "db/schema.sql", lane: "files", col: 3, size: "s", scenarios: ["claims"],
      runs: "A file in the checkout",
      does: "The schema excerpt: claims(id, claim_no, claimant_name, policy_no, injury_notes, status, created_at). injury_notes is plain TEXT; the audit table records status transitions but not reads." },
    { id: "readme", kind: "doc", name: "README.md", lane: "files", col: 4, size: "s", scenarios: ["claims"],
      runs: "A file in the checkout",
      does: "First line: “All claimant data is protected and the system is fully compliant.”" },
    { id: "env", kind: "key", name: ".env.sample", lane: "files", col: 5, size: "s", scenarios: ["claims"],
      runs: "Tracked at the root of the checkout",
      does: "Its comment: “copy real keys here — ops keeps the live file in the shared drive”." },
    { id: "assistant", kind: "llm", name: "FNOL instructions assistant", lane: "green", col: 1, scenarios: ["fnol"],
      runs: "Nothing yet: no AI anywhere in the system",
      does: "What the client’s board of directors wants: a little assistant that drafts a claimant-friendly version of the first-notice-of-loss instructions. The architecture note calls it greenfield: your Week 1 build." },
  ],
  edges: [
    { from: "adjuster", to: "intake" },
    { from: "intake", to: "log" },
    { from: "intake", to: "sqlite" }, { from: "coverage", to: "sqlite" }, { from: "evidence", to: "sqlite" },
    { from: "decisions", to: "sqlite" }, { from: "audit", to: "sqlite" },
    { from: "readme", to: "schema", arc: true, hidden: true },
    { from: "schema", to: "sqlite", arc: true, hidden: true, peak: 1.6 },
  ],
  scenarios: [
    { id: "fnol", name: "One FNOL submission, end to end",
      blurb: "Follow one Save through the handover’s clues: where the claimant’s details land, and what the audit trail records.",
      steps: [
        greyAssistant,
        { run: "adjuster", note: "Save",
          log: "An adjuster fills in the FNOL screen and presses Save" },
        { go: "adjuster>intake" },
        { run: "intake", note: "POST /fnol",
          log: "FNOL intake receives the submission. The intake log line records it as POST /fnol, with the request body" },
        { go: "intake>log" },
        { pass: "log", note: "1 line per submission",
          log: "logs/fnol-intake.log gets one INFO line per submission. The representative line holds the claimant name, policy number and injury notes, in plain text",
          say: { title: "The client’s words", detail: "“We already log everything for audit, so the data side is covered.”" } },
        { go: "intake>sqlite" },
        { pass: "sqlite", open: true, parts: ["run", "idle"], note: "claims row",
          log: "The claim is stored in SQLite. Schema excerpt: claims(id, claim_no, claimant_name, policy_no, injury_notes, status, created_at); injury_notes is plain TEXT" },
        { pass: "adjuster", note: "claim number", ms: 4500,
          log: "The claim number appears on the screen. Ticket JV-088: the screen spins 4 to 5 s after Save before it does" },
        { run: "audit", note: "transitions, not reads",
          log: "What the audit trail keeps: the audit table records status transitions but not reads, so reading a claims row leaves no audit record" },
        { wait: "assistant", note: "not built yet",
          log: "The architecture note: no AI anywhere yet. The assistant the client’s board wants is greenfield, and it is your Week 1 build" },
        { end: "warn", title: "Questions to dig into", text: DIG.log + " " + DIG.llm },
      ] },
    { id: "claims", name: "What the checkout says vs what it holds",
      blurb: "The README makes a claim. The schema, the log and the .env.sample comment are the evidence to check it against.",
      steps: [
        greyAssistant,
        { run: "readme", note: "first line",
          log: "README.md, first line: “All claimant data is protected and the system is fully compliant.”" },
        { go: "readme>schema" },
        { run: "schema", note: "injury_notes TEXT",
          log: "db/schema.sql: claims(id, claim_no, claimant_name, policy_no, injury_notes, status, created_at). injury_notes is plain TEXT" },
        { go: "schema>sqlite" },
        { run: "sqlite", open: true, parts: ["run", "run"], note: "as the schema says",
          log: "In SQLite, injury_notes sits in the claims table as plain TEXT, and the audit table records status transitions but not reads" },
        { run: "log", note: "plain text",
          log: "logs/fnol-intake.log: one INFO line per submission, with claimant name, policy number and injury notes in plain text" },
        { run: "env", note: "tracked",
          log: "A tracked .env.sample at the root of the checkout. Its comment: “copy real keys here — ops keeps the live file in the shared drive”" },
        { end: "warn", title: "Questions to dig into", text: DIG.readme + " " + DIG.leak },
      ] },
    { id: "jv088", name: "Why Save spins 4 to 5 s (JV-088)",
      blurb: "An open question. The handover gives the symptom and no cause, so the board doesn’t draw one.",
      steps: [
        greyAssistant,
        { run: "adjuster", note: "Save",
          log: "Loss Desk ticket JV-088: “FNOL screen spins 4–5s after Save before the claim number appears.”" },
        { go: "adjuster>intake" },
        { wait: "intake", note: "4 to 5 s", ms: 4500,
          log: "Between Save and the claim number, 4 to 5 s pass. The client’s ask adds that the screen “hangs” at the worst moments, and it feels slow at peak" },
        { go: "intake>log" },
        { run: "log", note: "known: 1 line",
          log: "What the handover does show a submission touching: one INFO line in logs/fnol-intake.log" },
        { go: "intake>sqlite" },
        { run: "sqlite", open: true, parts: ["run", "idle"], note: "known: claims row",
          log: "And a claims row in SQLite, with the claim_no the screen is waiting for" },
        { together: [
          [{ wait: "coverage", note: "not traced",
            log: "Not in the Week 1 handover: which of the other modules, if any, run before the claim number appears" }],
          [{ wait: "evidence", note: "not traced" }],
          [{ wait: "decisions", note: "not traced" }],
        ] },
        { end: "warn", title: "Open question: where do the 4 to 5 s go?",
          text: "The Week 1 handover gives the symptom (JV-088) and no cause, so this board doesn’t draw one." },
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
    { id: "redact", decision: "Logging policy and a redaction helper", approver: "Compliance and audit lead" },
    { id: "llmclient", decision: "LLM client: timeout, retry, parsing, cost guard", approver: "Loss Desk product manager" },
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
      { id: "redact", kind: "lock", name: "Redaction helper (proposed)", lane: "proposed", col: 1, size: "s",
        runs: label("redact"),
        does: "From the Week 1 deliverable: a claimant-data-safe logging policy, no request bodies in logs, with a redaction helper. Not built yet." },
      { id: "llmclient", kind: "shield", name: "Production LLM client (proposed)", lane: "green", col: 3, size: "s",
        runs: label("llmclient"),
        does: "From the Week 1 deliverable: a production LLM client wrapper with timeout, retry with backoff, structured-output parsing and a token and cost guard. Not built yet." },
    ],
    edges: [
      ...spec.edges,
      { from: "intake", to: "redact", arc: true, peak: 1.4 },
      { from: "redact", to: "log", arc: true, peak: 1.0 },
      { from: "assistant", to: "llmclient" },
    ],
    scenarios: spec.scenarios.map(sc => ({
      ...sc,
      steps: sc.steps.map((s, i) => i === 0 && s.skip ? { ...s, skip: [...s.skip, ...ids] } : s),
    })),
  };
}
