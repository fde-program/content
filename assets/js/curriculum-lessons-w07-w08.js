/* Week 7–8 transfer data.
   Curriculum scope authority: the exact 8-page FDE program v3 PDF identified by
   SHA-256 1792ba5c20a62fdd1e83463d9032d129ee644e58b220129b2f736f5fb863ed7e;
   inventory: the v3 source reconciliation under docs/research/. Current
   technical claims trace to docs/research/w07 and docs/research/w08. Exercises
   are inert/local and synthetic; no cloud or provider action occurs. */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  root.FDE_PLATFORM_LESSONS = data;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function check(stem, correct, explain, distractors, answer) {
    var options = distractors.slice();
    options.splice(answer, 0, correct);
    return { type: "scq", stem: stem, options: options, answer: answer, explain: explain };
  }
  function evidence(week, day, sources) {
    return [{ label: "Dated Week " + week + " Day " + day + " research record", href: "../../docs/research/w" + String(week).padStart(2, "0") + "/w" + String(week).padStart(2, "0") + "d" + day + ".md" }].concat(sources || []);
  }
  var project = Object.freeze({
    label: "Project 2 · Morrowfield Payment Control · team of 2–3 · fde-payments-service-platform",
    context: "Continue the Morrowfield Payment Control payments system inherited at the Week 6 handover. ADR-P2-001 already records one team-primary cloud for shared implementation work. Each member's personal AWS, GCP, or Both reading view remains independent and may show the other provider as comparison depth.",
    adrHref: "../../docs/templates/team-primary-cloud-adr.md"
  });
  var src = {
    providers: { label: "Terraform providers", href: "https://developer.hashicorp.com/terraform/language/providers" },
    state: { label: "Terraform state purpose", href: "https://developer.hashicorp.com/terraform/language/state/purpose" },
    plan: { label: "Terraform plan command", href: "https://developer.hashicorp.com/terraform/cli/commands/plan" },
    modules: { label: "Terraform modules", href: "https://developer.hashicorp.com/terraform/language/modules" },
    workspaces: { label: "Terraform workspaces", href: "https://developer.hashicorp.com/terraform/language/state/workspaces" },
    inventory: { label: "Ansible inventory guide", href: "https://docs.ansible.com/ansible/latest/inventory_guide/intro_inventory.html" },
    playbooks: { label: "Ansible playbooks", href: "https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_intro.html" },
    roles: { label: "Ansible roles", href: "https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_reuse_roles.html" },
    checkmode: { label: "Ansible check and diff mode", href: "https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_checkmode.html" },
    actions: { label: "GitHub Actions workflow permissions", href: "https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#permissions" },
    collector: { label: "OpenTelemetry Collector", href: "https://opentelemetry.io/docs/collector/" },
    otlp: { label: "OpenTelemetry Protocol", href: "https://opentelemetry.io/docs/specs/otlp/" },
    genai: { label: "OpenTelemetry GenAI conventions", href: "https://github.com/open-telemetry/semantic-conventions-genai" },
    trace: { label: "W3C Trace Context", href: "https://www.w3.org/TR/trace-context/" },
    sre: { label: "Google SRE: monitoring distributed systems", href: "https://sre.google/sre-book/monitoring-distributed-systems/" },
    slo: { label: "Google SRE Workbook: implementing SLOs", href: "https://sre.google/workbook/implementing-slos/" },
    burn: { label: "Google SRE Workbook: alerting on SLOs", href: "https://sre.google/workbook/alerting-on-slos/" },
    incident: { label: "Google SRE Workbook: incident response", href: "https://sre.google/workbook/incident-response/" },
    evals: { label: "LangSmith evaluation concepts", href: "https://docs.langchain.com/langsmith/evaluation-concepts" }
  };

  var lessons = {
    w07d1: {
      week: 7, day: 1, phase: "Production AI Systems", title: "Terraform foundations and plan discipline",
      project: project,
      concepts: ["iac-judgement", "terraform-providers-resources", "terraform-state", "terraform-plan", "terraform-lifecycle"],
      summary: "Begin the infrastructure-as-code workstream over the inherited Morrowfield Payment Control system. Apply the Week 6 team-primary-cloud ADR, decide what belongs in declarative infrastructure, protect state, and treat a plan as review evidence rather than permission to change anything.",
      sections: [
        ["Choose IaC before choosing syntax", "Infrastructure as code is valuable when an environment must be reviewable, repeatable, versioned, and recoverable. It is not automatically the right tool for every one-off action. Start with the client outcome and ownership: which infrastructure objects must exist, which team owns their lifecycle, what evidence must survive, and how will a reviewer detect unintended deletion or replacement? Declarative configuration states a desired result; imperative automation states steps. Terraform is strongest for modeled infrastructure objects. Ansible is strongest for reviewed configuration steps on known targets. The boundary prevents a provisioner script from becoming an invisible second control plane."],
        ["Read provider, resource, and data boundaries", "A provider plugin exposes resource types and data sources. A resource block asks Terraform to manage an object's lifecycle; a data source reads information without taking ownership of that object's lifecycle. Provider requirements, versions, aliases, and authentication assumptions belong in review. Variables describe inputs and outputs expose selected results, but neither is a safe place to smuggle secrets into logs. In the inert exercise, learners inspect an AWS and Google provider shape only to compare responsibility and hierarchy. They use no account, credential, endpoint, provider download, or API call."],
        ["Treat state as production data", "State maps configuration addresses to managed-object identity. Without that mapping, Terraform cannot reliably compare desired configuration with what it believes exists. State can also contain values a console redacts, so configuration hygiene alone does not make it harmless. Record where state would live, who can read or change it, how locking or concurrency is handled, how versions are retained, and how recovery is tested. On the S3 backend, locking is opt-in: use_lockfile defaults to false and DynamoDB-based locking is deprecated, and when a lock cannot be acquired Terraform does not continue. Local state is suitable only for the bounded static exercise. Remote-backend diagrams compare S3 and GCS designs without claiming they are equivalent or creating either one."],
        ["Make the plan the review surface", "A plan is a proposed change set. Read every action symbol, resource address, provider, replacement reason, unknown value, dependency and output. Ask what is being created, updated, replaced, forgotten or destroyed; then connect each action to cost, security, availability and client consequence. A saved plan can separate review from a later authorized apply, but plan files may contain sensitive data and need artifact controls. Applying a saved plan file is itself the approval: Terraform runs it without a prompt, so approval must bind to that exact file. Two mechanical checks support review but do not replace it: terraform plan -detailed-exitcode exits 0 for no changes, 1 for an error and 2 when changes are present, and lifecycle prevent_destroy makes Terraform reject any plan that would destroy that resource while its block stays in the configuration (deleting the block removes the protection). This lesson produces only an illustrative plan transcript. It never runs Terraform and never treats a green plan as approval."],
        ["Model lifecycle and teardown before build", "Lifecycle thinking begins before creation. Name import and adoption, replacement triggers, dependency ordering, deletion protection, data retention, state migration and ownership handoff. A destroy command is still an apply-mode operation, not cleanup magic. The learner writes a teardown and recovery checklist but executes nothing. The checklist includes preconditions, excluded durable data, approval authority, expected plan evidence, stop conditions, post-change verification, and state backup handling. This keeps a temporary exercise from teaching irreversible habits."],
        ["Keep configuration management separate", "Terraform provisioners exist, but first-party guidance treats them as a last resort because Terraform cannot model arbitrary commands as resources. Host and application configuration deserves its own inventory, idempotence, change and rollback evidence. This week therefore follows provision then configure: Terraform models infrastructure boundaries; Ansible configures approved targets. The split is judgement, not dogma. If a managed image or service removes configuration work, record that simplification rather than forcing Ansible into the diagram."],
        ["Apply the Week 6 Project 2 infrastructure ADR", "Your Morrowfield Payment Control team builds on its own Week 6 work: the event flow, its tests, and its decisions. It also takes on the idempotency gap that is still open in the payments estate. Nothing from the Weeks 1–5 client carries over except what you learned there. Validate the existing ADR-P2-001 against the infrastructure scope and retain explicit AWS/GCP comparison seams. If new evidence challenges it, supersede the decision with a recorded flip condition; do not silently create a second primary. The ADR names state and configuration boundaries, cost and identity unknowns, and the fact that no infrastructure is authorized here." ]
      ],
      optional: [["Optional depth — inert HCL reading", "Review a trainer-supplied configuration fragment and annotate provider requirements, resources, data sources, variables, outputs and state-sensitive values. Do not initialize providers or run commands."]],
      drill: { prompt: "A reviewed plan proposes replacing a database because one immutable argument changed. What should happen next?", options: ["Approve because the plan completed successfully", "Stop and connect the replacement to data, downtime, rollback, and authorization evidence", "Move the resource into a data source so Terraform stops managing it"], answer: 1, feedback: "A successful plan only exposes the proposal. Replacement consequence and authority still require human review." },
      visualLede: "The delivery-control boundary below shows where state, plan review, and the blocked apply seam sit.",
      activities: [
        { "at": 3, "type": "evidence", "title": "What justifies stopping before apply?",
          "intro": "A reviewed plan proposes replacing the payment database because one immutable argument changed. Select the artifacts that actually justify stopping.",
          "claim": "This plan proposes a destructive replacement that needs consequence review before any apply.",
          "why": "Only the plan's own action lines expose the replacement and the data consequence; a clean validate and a fluent summary say nothing about what would be destroyed.",
          "artifacts": [
            { "id": "action", "label": "Plan action line", "body": "-/+ resource \"aws_db_instance\" \"ledger\" (forces replacement)\n      storage_encrypted: false -> true", "probative": true, "why": "forces replacement means destroy-and-recreate — the data, downtime, and rollback questions start here" },
            { "id": "summary", "label": "Plan summary", "body": "Plan: 1 to add, 0 to change, 1 to destroy.", "probative": true, "why": "the destroy count confirms the replacement is a real proposed deletion, not an in-place update" },
            { "id": "validate", "label": "terraform validate", "body": "Success! The configuration is valid.", "probative": false, "why": "validate checks syntax and internal consistency — it cannot see consequence" },
            { "id": "ai", "label": "AI review note", "body": "Summary: routine encryption setting, low risk.", "probative": false, "why": "a fluent summary that omits the replacement is exactly why humans own completeness" }
          ] },
        { "at": 4, "type": "order", "title": "Order the lifecycle-safe change workflow",
          "intro": "Arrange the Day 1 change discipline so a reviewer could follow it.",
          "why": "Contracts precede plans, plans precede consequence review, and apply authority lives in a separately controlled context with verification after.",
          "items": [
            { "id": "contract", "label": "Record the desired objects, owners, and state/access design", "why": "without the contract there is nothing to review a plan against" },
            { "id": "plan", "label": "Produce the plan and read every action symbol and address", "why": "the plan is the review surface — a proposed change set, not permission" },
            { "id": "consequence", "label": "Connect replacements to data, downtime, rollback, and authority", "why": "a successful plan only exposes the proposal; consequence review is human work" },
            { "id": "apply", "label": "A separately authorized context applies the reviewed plan identity", "why": "apply is blocked in this exercise — approval belongs to the exact plan artifact" },
            { "id": "verify", "label": "Verify post-change health and back up state", "why": "lifecycle thinking ends with evidence, not with the apply exit code" }
          ],
          "correct": ["contract", "plan", "consequence", "apply", "verify"] }
      ],
      goals: ["Choose IaC from lifecycle and ownership needs.", "Explain provider, resource, data, state, plan and lifecycle boundaries.", "Apply and, only with new evidence, supersede the Week 6 team-primary-cloud ADR without provisioning."],
      deliverable: "Commit an annotated plan transcript, state/access design, teardown/recovery checklist, and validation note for the inherited Week 6 ADR-P2-001.",
      checks: [
        check("What does Terraform state primarily bind?", "Configuration addresses to managed-object identity.", "That mapping supports comparison and lifecycle management.", ["Provider credentials to user accounts.", "Module versions to Git branches.", "Plan approvals to deployment environments."], 1),
        check("What does a successful plan prove?", "Terraform produced a proposed change set for review.", "It is evidence, not change authority.", ["The changes are safe to apply.", "The provider can create every object.", "Rollback will restore all data."], 3),
        check("Why treat a saved plan as sensitive?", "It can include values and proposed data not safe for broad access.", "Redaction and configuration sensitivity do not remove all artifact risk.", ["It contains provider binaries.", "It always includes long-lived credentials.", "It can execute when opened."], 0),
        check("What is the source-assigned tool order?", "Terraform provisions; Ansible configures reviewed targets.", "Provision then configure mirrors the responsibility split.", ["Ansible provisions; Terraform patches hosts.", "Both tools manage every object together.", "Terraform runs arbitrary scripts for all configuration."], 2),
        check("What is authorized in today's exercise?", "Static configuration and plan review with synthetic evidence.", "No provider or infrastructure action occurs.", ["A temporary apply followed by destroy.", "Creating a remote state bucket.", "Testing credentials against both providers."], 1),
        check("What must the team-primary-cloud ADR preserve?", "Comparison seams and explicit unknowns without pretending both clouds are one abstraction.", "The course expects one primary decision and honest portability judgement.", ["Identical resource modules for both providers.", "A provider picker implementation.", "Certification objectives for both providers."], 3)
      ],
      sources: evidence(7, 1, [src.providers, src.state, src.plan])
    },

    w07d2: {
      week: 7, day: 2, phase: "Production AI Systems", title: "Modules, drift, and AI-assisted plan review",
      project: project,
      concepts: ["terraform-modules", "environment-separation", "state-secrets", "terraform-drift", "ai-plan-review"],
      summary: "Turn Terraform files into a reviewable system. Use modules without hiding provider differences, separate environments by trust boundary, keep secrets out of review surfaces, detect drift, and use AI assistance only as a proposal under human control.",
      sections: [
        ["Build modules around stable responsibilities", "A module groups resources managed together. Good boundaries follow ownership and change cadence: network, service, data or observability may be separate when different teams or risks own them. A thin wrapper that renames every provider argument adds distance without reuse. A so-called cloud-agnostic module that hides incompatible provider semantics makes review harder. Keep shared policy and naming where they are genuinely shared, keep provider-native resources visible, and pass aliased providers into child modules explicitly. The reviewer should be able to answer which account or project and provider configuration each resource uses."],
        ["Separate environments by access and failure boundary", "Development, staging and production should not be separated only by a variable named environment. Ask whether credentials, state access, blast radius, approval and recovery are actually separate. CLI workspaces create separate state instances but are not a universal environment-isolation solution. Different root configurations or backends may be easier to review when trust boundaries differ. The exercise compares patterns on paper and records the condition that selects one; it does not create a workspace, backend, account or project."],
        ["Keep secrets and state hygiene visible", "A sensitive marker can redact some display, but values can still land in state. Never include credentials in example variables, plan output, issue text, AI prompts or committed files. Prefer provider-supported short-lived identity and secret references when the reviewed architecture supports them, while leaving exact cloud wiring to the owned cloud lane. Inspect outputs and diffs for accidental disclosure. A reviewer should know who can read state, how access is logged, how state versions are recovered, and which resource attributes may persist sensitive values."],
        ["Read drift as evidence, not blame", "Drift is a difference between configuration/state expectations and observed remote behavior. It may come from emergency work, an external controller, provider defaults, an incomplete import, or an unauthorized manual edit. A normal plan can mix intended configuration change and refresh findings; refresh-only mode isolates state reconciliation. Neither explains motive. Classify the difference, identify the owner, preserve incident evidence, and choose whether configuration, remote object or operating procedure changes. Do not click through a surprising update merely to make the plan clean. The practice scenario models each rule as its own aws_vpc_security_group_ingress_rule resource, as the AWS provider recommends over inline ingress blocks, so a normal plan proposes no action for the hand-added rule, while refresh-only output still reports it on the security group. To adopt the rule, declare a matching rule resource and add an import block with its security group rule ID (sgr-...)."],
        ["Give AI a bounded review job", "AI assistance can summarize a long plan, flag replacements, draft review questions, compare plan and ADR, propose tests, or identify policy concerns. It must not choose approval, alter fixtures, suppress failed checks, invoke providers, apply changes or post externally. Supply only synthetic or redacted plan text. A human verifies each resource address and consequence against the actual plan because a fluent summary can omit the one destructive action that matters. Record both the generated observation and the reviewer disposition."],
        ["Review the client-stack topology", "The source names VPC, ECS, MSK and graph/vector hosts as the training stack, with a Google-provider comparison. The lesson treats those as architecture labels, not a complete bill of materials. Learners map the payments system's components to module, state and ownership boundaries, then mark every unresolved network, identity, quota and cost fact for trainer confirmation. Project 2's primary-cloud ADR controls the expected implementation lane; comparison rows preserve portability judgement without building a duplicate track."],
        ["Make the review reproducible", "The daily package includes configuration revision, lock-file revision, plan identity, environment/state identity, generated-review output, human dispositions and a final decision. It also records what was not checked. Another reviewer must be able to replay the static reasoning and reach the same action list without trusting a screenshot. No plan is applied. The delivery is confidence about the proposed change, not infrastructure."]
      ],
      optional: [["Optional depth — plan annotation matrix", "Classify each illustrative plan action by owner, consequence, evidence needed, rollback path and approval role. Keep generated reviewer notes in a separate column from human disposition."]],
      drill: { prompt: "An AI reviewer says a 300-line plan is low risk, but its summary does not mention two replacements. What is the defensible response?", options: ["Approve because the model evaluated the whole file", "Ask the model for a shorter summary", "Reject the summary as approval evidence and review the replacement actions directly"], answer: 2, feedback: "AI can propose review leads. Human reviewers own completeness and consequence." },
      visualLede: "Keep the module/state boundaries below in view: drift and review questions attach to specific owned seams.",
      activities: [
        { "at": 3, "type": "fault", "title": "Triage the drift finding",
          "intro": "A refresh-only plan shows one security-group rule that configuration never declared. Probe the evidence, then name what the drift actually is.",
          "symptom": "Refresh-only plan: ingress rule 10.8.0.0/16 → port 5432 exists remotely but not in configuration.",
          "probes": [
            { "id": "refresh", "label": "Refresh-only output", "result": "one added ingress rule; no other differences — isolated change, not mass drift" },
            { "id": "changelog", "label": "Incident channel log", "result": "on-call added a temporary DB access rule at 02:14 during the payment-posting incident" },
            { "id": "owner", "label": "Ownership map", "result": "platform team owns security groups; incident remediation requires config backport within 48h" }
          ],
          "suspects": [
            { "id": "unauthorized", "label": "Unauthorized manual edit", "why": "the incident log shows authorized emergency work — blame is the wrong frame and erases evidence" },
            { "id": "emergency", "label": "Emergency incident work awaiting config backport", "why": "classified, owned drift: preserve the incident evidence and decide whether configuration or the remote object changes" },
            { "id": "default", "label": "Provider default value", "why": "providers do not invent ingress rules; defaults explain attribute drift, not new rules" }
          ],
          "culprit": "emergency" },
        { "at": 4, "type": "evidence", "title": "Is the AI summary approval evidence?",
          "intro": "An AI reviewer calls a 300-line plan low risk. Select the artifacts that support the defensible conclusion.",
          "claim": "The AI summary is insufficient as approval evidence for this plan.",
          "why": "The omitted replacements are in the plan itself; the summary's fluency and a passing format check cannot stand in for reading the destructive actions.",
          "artifacts": [
            { "id": "grep", "label": "Plan actions (grep 'replace')", "body": "-/+ aws_msk_cluster.events (forces replacement)\n-/+ aws_elasticache_cluster.sessions (forces replacement)", "probative": true, "why": "two replacements exist that the summary never mentioned — completeness failed" },
            { "id": "sumtext", "label": "AI summary text", "body": "Routine tagging and sizing updates. Low risk.", "probative": true, "why": "comparing the summary against the plan shows exactly what it omitted — that comparison is the evidence" },
            { "id": "fmt", "label": "terraform fmt check", "body": "All files formatted.", "probative": false, "why": "formatting says nothing about consequence" },
            { "id": "conf", "label": "Model confidence statement", "body": "I am highly confident in this assessment.", "probative": false, "why": "stated confidence is not evidence; verification against the artifact is" }
          ] }
      ],
      goals: ["Design honest module and environment boundaries.", "Explain state-sensitive data and drift review.", "Use AI plan review without transferring approval authority."],
      deliverable: "Commit a module map, environment/state decision, synthetic drift triage, and AI-assisted plan-review record with human dispositions.",
      checks: [
        check("What makes a useful module boundary?", "Stable responsibility, ownership, and change cadence.", "A module exists to improve lifecycle and review, not hide syntax.", ["The same number of resources in every module.", "One module for every provider resource type.", "A cloud-neutral wrapper around all resources."], 2),
        check("What do CLI workspaces provide?", "Separate state instances in one working directory.", "They are not universal isolation for credentials and trust boundaries.", ["Separate cloud accounts automatically.", "Separate provider credentials and approvals automatically.", "A replacement for remote state access control."], 0),
        check("What should drift triage determine first?", "The difference, owner, cause hypothesis, and client consequence.", "A clean plan is not the objective; explained state is.", ["Which person made the manual edit.", "How quickly to overwrite the remote object.", "Whether AI can generate matching configuration."], 3),
        check("What may AI do in plan review?", "Propose findings and tests for human verification.", "Authority and completeness remain human responsibilities.", ["Approve low-risk resource changes.", "Apply changes after deterministic checks.", "Remove failing gates from generated workflows."], 1),
        check("What should provider abstraction preserve?", "Provider-specific semantics where they affect the decision.", "Portability does not mean pretending resources are identical.", ["Identical argument names across providers.", "One universal state backend.", "One authentication method for both clouds."], 2),
        check("What closes today's review?", "Plan identity, human dispositions, unknowns, and decision evidence.", "Another reviewer must be able to reconstruct it.", ["A plan screenshot with no changes highlighted.", "An AI summary marked low risk.", "A successful provider initialization."], 0)
      ],
      sources: evidence(7, 2, [src.modules, src.workspaces, src.plan])
    },

    w07d3: {
      week: 7, day: 3, phase: "Production AI Systems", title: "Ansible configuration and idempotent change",
      project: project,
      concepts: ["ansible-inventory", "ansible-playbooks", "ansible-roles", "ansible-idempotence", "terraform-ansible-boundary"],
      summary: "Layer configuration management onto the reviewed infrastructure model. Read inventory as scope, playbooks as change contracts, roles as reusable ownership, and idempotence as tested behavior rather than a label.",
      sections: [
        ["Inventory is scope, not a host list", "Inventory groups targets and associates variables with them. That makes it part of the change boundary: the same play against the wrong group is a different operation. Use synthetic hostnames and local connection examples only. Record environment, provider, role, owner and sensitivity separately; avoid a giant group whose variables silently override one another. Dynamic inventory plugins can query providers, but this lesson only reviews their data contract. It never authenticates or discovers live hosts."],
        ["Read a playbook as an ordered contract", "A play maps target groups to tasks under variables, privilege rules, handlers and failure behavior. Review task names for intent and module arguments for desired state. Tags and conditionals can make two runs of one file behave differently, so the execution contract includes selected inventory, variables, limits and tags. Ad-hoc commands are useful for bounded inspection or learning, not a substitute for reviewable configuration. The learner writes pseudocode and expected change summaries; no remote command runs."],
        ["Use modules for state-aware work", "Ansible modules can inspect current state and report whether they changed it. A shell command simply runs unless the author supplies guards and semantics. Idempotence therefore belongs to the task/module/input combination, not to the YAML file. Test first run, second run, drift repair and failure. The second run should report no unnecessary change under unchanged conditions. A changed result can be correct when drift exists; zero change can be wrong when the task never inspected the real condition."],
        ["Use handlers for change-triggered effects", "Handlers run when notified by tasks that report change, commonly for service reload or restart. They prevent an expensive effect after every task, but notification and ordering still need review. If two templates notify one handler, the expected result is usually one handler execution at the relevant flush point. A handler is not rollback. The runbook must separately say what restores a failed configuration, how the previous artifact is identified, and what health evidence confirms recovery. Two cases let a clean rerun hide a partly updated host: a notified handler does not run on a host that fails later in the play, and force_handlers does not help a host that becomes unreachable, because Ansible removes it from the run. Check the recap per host."],
        ["Package roles without hiding precedence", "Roles organize defaults, variables, tasks, handlers, files, templates and metadata. Defaults are easy to override; higher-precedence variables can surprise reviewers. Keep role interfaces small, document required inputs, pin collection dependencies, and test supported platforms. Jinja templates should render from reviewed variables and should not fetch secrets or invent environment facts. A collection is supply-chain material, not an endorsement. The synthetic exercise reviews a role tree and rendered diff only."],
        ["Hold the Terraform–Ansible seam", "Terraform outputs may provide reviewed addresses or groups to an inventory process; Ansible configures only targets the approved inventory resolves. Do not pass an entire state file into an AI prompt or template. Define the handoff schema: target identity, environment, role, connection method, non-secret configuration inputs and evidence pointer. On AWS/GCP, retain provider-specific groups and variables rather than creating a vague cloud group. The source's `google.cloud` dynamic inventory is an optional provider-specific comparison, not the active learner path."],
        ["Estimate environment promotion", "The FDE situation session turns the technical chain into delivery judgement. Scope the plan review, approval, inventory refresh, configuration check, first run, verification, rollback rehearsal and evidence package. Give likely and bad-case estimates with named uncertainty. AI can draft test cases or review a rendered diff, but a human decides promotion. The output is a committed environment-promotion plan for the team-primary-cloud ADR, with no connection, apply or deployment."]
      ],
      optional: [["Optional depth — check-mode caveat", "Review which trainer-supplied tasks support check mode and where diff output could reveal sensitive template values. The drill's shell task is the clearest limit: the shell module supports check mode only partially, so without creates or removes the task is skipped and predicts nothing. Prediction is evidence with limits, not a guarantee."]],
      drill: { prompt: "A playbook uses a shell task to append the same line on every run. What is the first correction?", options: ["Run it only during deployment windows", "Use a state-aware module or explicit guard and test the second run", "Move the command into a handler"], answer: 1, feedback: "Idempotence requires the task to inspect and converge state, then prove repeated runs do not duplicate change." },
      visualLede: "The configuration seam below is where inventory scope, reviewed playbooks, and the Terraform handoff meet.",
      activities: [
        { "at": 2, "type": "params", "title": "Prove idempotence across runs",
          "intro": "Compare a shell-append task against a state-aware module across first run, unchanged second run, and drift repair.",
          "controls": [
            { "key": "task", "label": "Task implementation", "options": [ { "label": "shell: echo line >> config", "value": "shell" }, { "label": "state-aware module (lineinfile-style)", "value": "module" } ] },
            { "key": "run", "label": "Run", "options": [ { "label": "First run", "value": "first" }, { "label": "Second run (nothing changed)", "value": "second" }, { "label": "After manual drift", "value": "drift" } ] }
          ],
          "cases": [
            { "when": { "task": "shell", "run": "first" }, "out": { "reported": "changed", "file state": "line present once", "verdict": "looks right — by luck" }, "note": "A raw command runs unconditionally; nothing inspected the current state." },
            { "when": { "task": "shell", "run": "second" }, "out": { "reported": "changed", "file state": "line present twice", "verdict": "broken — duplicated change" }, "note": "The second run should report no unnecessary change; this one duplicated the line." },
            { "when": { "task": "shell", "run": "drift" }, "out": { "reported": "changed", "file state": "drifted line + appended line", "verdict": "blind — never saw the drift" }, "note": "It appends regardless of the real condition; convergence never happened." },
            { "when": { "task": "module", "run": "first" }, "out": { "reported": "changed", "file state": "line present once", "verdict": "correct convergence" }, "note": "The module inspected state, found the line missing, and converged." },
            { "when": { "task": "module", "run": "second" }, "out": { "reported": "ok (no change)", "file state": "line present once", "verdict": "idempotent — the evidence" }, "note": "No unnecessary change under unchanged conditions: this is what the second run must prove." },
            { "when": { "task": "module", "run": "drift" }, "out": { "reported": "changed", "file state": "drift repaired", "verdict": "correct — changed is right when drift exists" }, "note": "A changed result can be correct; zero change can be wrong when the task never inspected the real condition." }
          ] },
        { "at": 6, "type": "order", "title": "Sequence the environment promotion",
          "intro": "Arrange the promotion chain the estimate must cover.",
          "why": "Review precedes approval, approval precedes any run, verification precedes evidence — and the rollback rehearsal happens before you need it.",
          "items": [
            { "id": "planrev", "label": "Plan review and human approval", "why": "promotion starts from a reviewed proposed change, not from a calendar slot" },
            { "id": "inventory", "label": "Inventory refresh and configuration check against scope", "why": "the same play against the wrong group is a different operation" },
            { "id": "firstrun", "label": "First configuration run on the approved targets", "why": "the change itself — bounded by the reviewed contract" },
            { "id": "verify", "label": "Verification: health evidence plus unchanged second run", "why": "repeated convergence is the idempotence evidence the estimate promised" },
            { "id": "rollback", "label": "Rollback rehearsal and evidence package", "why": "a handler is not rollback; restoration needs its own tested path and artifacts" }
          ],
          "correct": ["planrev", "inventory", "firstrun", "verify", "rollback"] }
      ],
      goals: ["Define safe inventory and playbook scope.", "Prove idempotence through repeated and drifted cases.", "Design the Terraform-to-Ansible handoff and promotion estimate."],
      deliverable: "Commit synthetic inventory, role/playbook review, first/second/drift run expectations, handler/rollback note, and promotion estimate.",
      checks: [
        check("Why is inventory a control boundary?", "It decides which targets and variables receive a change.", "Changing inventory changes operation scope.", ["It stores provider credentials.", "It makes every task idempotent.", "It replaces per-task authorization."], 0),
        check("Where does idempotence live?", "In module, arguments, inputs, and observed state together.", "A YAML file alone cannot guarantee convergence.", ["In playbook syntax.", "In handlers only.", "In check mode output."], 3),
        check("What should an unchanged second run show?", "No unnecessary change under the same conditions.", "Repeated convergence is the evidence.", ["Every task skipped.", "The same changed count as the first run.", "A forced service restart."], 1),
        check("What does a handler provide?", "A change-triggered effect after notification.", "It does not provide rollback by itself.", ["Automatic restoration after failure.", "A provider-independent deployment gate.", "Guaranteed one execution across all plays."], 2),
        check("What belongs in the Terraform–Ansible handoff?", "Reviewed target identity and non-secret configuration contract.", "The seam should not expose whole state or credentials.", ["The complete state file.", "Provider tokens for every environment.", "An AI-generated host list."], 0),
        check("What is today's cloud action?", "None; inventory and promotion are synthetic designs.", "No connection or account action is authorized.", ["Query dynamic inventory read-only.", "Apply configuration in check mode.", "Create a temporary test host."], 3)
      ],
      sources: evidence(7, 3, [src.inventory, src.playbooks, src.roles, src.checkmode])
    },

    w07d4: {
      week: 7, day: 4, phase: "Production AI Systems", title: "AI CI/CD gates and human-controlled delivery",
      project: project,
      concepts: ["ai-cicd-gates", "eval-regression-gate", "security-drift-gates", "human-approval", "rollback-evidence"],
      summary: "Build a delivery pipeline that can say no. Order deterministic quality, security, drift and AI-evaluation gates; constrain automation and AI reviewers; separate a reviewed plan from change authority; and design rollback evidence before release.",
      sections: [
        ["Start with the failure contract", "A CI/CD gate is useful only when inputs, fixture, threshold, output, owner and failure behavior are explicit. List what can invalidate the delivery: malformed configuration, failed tests, policy violation, secret exposure, unexpected replacement, unmanaged drift, evaluation regression, missing approval or absent rollback evidence. A dashboard warning nobody owns is not a gate. The inert workflow renders job relationships and sample statuses only; it has no token, repository write, MCP connection, cloud login or deployment target."],
        ["Put deterministic checks first", "Formatting, syntax, schema, unit tests, policy and known security rules are faster and more reproducible than model judgement. Run them before expensive AI evaluations. Pin tool versions and fixtures. A generated test cannot weaken its own acceptance criteria; changes to thresholds or gold sets receive the same review as code. Plan generation comes after validation. Keep the plan file in access-controlled storage, because it can contain sensitive proposed values and anyone with repository read access can download a workflow artifact; only its hash travels with the approval. On GitHub Free, Pro and Team plans, environment required reviewers are available only in public repositories."],
        ["Gate AI behavior at the right seam", "AI systems add nondeterministic outputs, so evaluate each meaningful seam: retrieval quality, structured output, tool selection, guardrail behavior or final task outcome. Use deterministic graders wherever possible, then calibrated model or human judgement for genuinely semantic criteria. Pin a versioned fixture set and state the threshold plus uncertainty. A single aggregate score can hide a safety regression, so critical metrics get independent floors. No live model is called in the lesson; synthetic fixture scores drive the gate."],
        ["Add security and drift evidence", "Scan configuration and dependencies with synthetic fixtures, then inspect the Terraform plan for resource actions, policy violations and drift. Secret scanning must redact the matched value in learner-visible output. Drift is triaged, not blindly overwritten. An AI reviewer may flag risky actions or draft explanations, but deterministic checks and human reviewers decide. If a proposed deletion lacks owner and rollback evidence, the pipeline stops even when every other job is green."],
        ["Constrain CI identity and permissions", "Automation receives the minimum repository and environment permissions needed for its job. Untrusted pull-request code does not receive deployment secrets. Environments can require reviewers before an authorized job accesses protected values. Environment approval approves a job run, not a file, so the apply job recomputes the saved plan's hash and stops if it differs from the approved one. A concurrency group per state serializes runs that could change it; by default a newer run cancels a pending one, and queue: max keeps up to 100 pending. A real GitHub MCP integration is source-assigned as a learning topic, but this page models it as an external read/review boundary only; it does not connect to GitHub. Tool output is untrusted content and cannot grant itself more permissions or merge authority."],
        ["Separate plan approval from apply authority", "A reviewed saved plan establishes exactly what a later authorized step would change. Applying a saved plan file is itself the approval, because Terraform applies it without a prompt. Approval records who reviewed that identity and under which conditions. Apply belongs to a separately controlled context, not to an AI agent or an unreviewed pull request. This task stops before that context. The pipeline diagram marks the apply/deploy boundary as blocked in the learner environment. The lesson outcome is a design whose safety does not depend on everyone remembering an unwritten rule."],
        ["Design rollback and evidence together", "Before approval, define the signal that pauses or reverses release, the artifact or version to restore, data compatibility limits, configuration recovery, expected user impact, owner and verification. Rollback may be unsafe after a state or schema transition, so staged rollout or forward repair may be the real response. Preserve plan, test/eval results, review comments, approval identity, hypothetical release metadata, observed signals and rollback rehearsal. Evidence lets Friday's two-audience readout defend both decision and limitation."]
      ],
      optional: [["Optional depth — inert workflow excerpt", "Inspect a non-executable YAML fragment with read-only permissions, synthetic fixtures, plan artifact, environment approval, and an explicitly blocked apply job. Identify every authority transition."]],
      drill: { prompt: "All tests pass, but the saved plan identity changed after approval. What should the pipeline do?", options: ["Apply because the configuration commit is unchanged", "Ask the AI reviewer whether the difference matters", "Invalidate approval and require review of the new plan"], answer: 2, feedback: "Approval belongs to the reviewed plan identity. A changed artifact is a new proposed operation." },
      visualLede: "The gate chain below is the pipeline that can say no — each seam marks who or what owns the refusal.",
      activities: [
        { "at": 1, "type": "order", "title": "Order the delivery gates",
          "intro": "Arrange the Day 4 pipeline so cheap, reproducible checks screen work before expensive judgement, and authority arrives last.",
          "why": "Deterministic checks are faster and more reproducible than model judgement; plans are generated after validation and protected; approval binds to the exact artifact; apply stays in a separately controlled context.",
          "items": [
            { "id": "determ", "label": "Deterministic validation: format, schema, unit tests, policy", "why": "fast reproducible checks run first — they reduce cost and ambiguity before semantic evaluation" },
            { "id": "security", "label": "Security scanning with redacted findings", "why": "secret scanning must redact matched values in learner-visible output" },
            { "id": "plan", "label": "Plan generation and protected artifact storage", "why": "plan comes after validation and may contain sensitive proposed values" },
            { "id": "aieval", "label": "AI evaluation on pinned, versioned fixtures with independent floors", "why": "an aggregate score can hide a safety regression; critical metrics get their own floors" },
            { "id": "approve", "label": "Human approval bound to the plan identity", "why": "a changed artifact is a new proposed operation — approval does not transfer" },
            { "id": "apply", "label": "Apply boundary — blocked in this environment", "why": "apply belongs to a separately controlled context, never to an AI agent or unreviewed PR" }
          ],
          "correct": ["determ", "security", "plan", "aieval", "approve", "apply"] },
        { "at": 4, "type": "fault", "title": "Find the authority leak",
          "intro": "A deployment secret was readable from a job triggered by an untrusted fork PR. Probe the workflow, then name the failing boundary.",
          "symptom": "A fork PR's job log shows an environment variable from the deployment environment.",
          "probes": [
            { "id": "perms", "label": "Workflow permissions block", "result": "permissions: write-all · event: pull_request_target · secrets passed to all jobs" },
            { "id": "envrev", "label": "Environment protection", "result": "deployment environment has no required reviewers" },
            { "id": "fixtures", "label": "Evaluation fixtures", "result": "pinned at v14; unchanged for 3 weeks" }
          ],
          "suspects": [
            { "id": "identity", "label": "CI identity and permission boundary", "why": "untrusted pull-request code must not receive deployment secrets; least-privilege permissions and environment reviewers are the control that failed. pull_request_target runs with the base repository's secrets and a write-capable token, while a pull_request run from a fork gets no secrets except a read-only GITHUB_TOKEN by default." },
            { "id": "reviewer", "label": "The AI plan reviewer", "why": "the AI reviewer proposes findings; it neither granted nor could grant secret access" },
            { "id": "fixturesS", "label": "Stale evaluation fixtures", "why": "fixtures gate quality, not credential exposure" }
          ],
          "culprit": "identity" }
      ],
      goals: ["Order deterministic, security, drift and AI-evaluation gates.", "Constrain CI identity and AI assistance.", "Tie approval, rollback, and evidence to immutable artifacts."],
      deliverable: "Commit an inert CI/CD workflow model, gate contract, synthetic results, approval boundary, and rollback/evidence checklist.",
      checks: [
        check("What makes a warning a gate?", "Explicit threshold, owner, failure behavior, and recovery path.", "A gate changes delivery outcome predictably.", ["A red status in a dashboard.", "An AI reviewer calling it important.", "A scanner producing at least one finding."], 1),
        check("Which checks should generally run first?", "Fast deterministic validation and tests.", "They reduce cost and ambiguity before semantic evaluation.", ["Model-based review.", "Deployment smoke tests.", "Human approval."], 0),
        check("Why use independent floors for critical metrics?", "An aggregate score can hide a severe regression.", "Safety or correctness should not be averaged away.", ["Every metric uses a different model.", "CI cannot calculate weighted scores.", "Human reviewers only understand binary results."], 3),
        check("What authority does AI review carry?", "Proposal and triage only.", "Human and deterministic controls own approval.", ["Merge authority after all gates pass.", "Apply authority for low-risk plans.", "Permission to lower noisy thresholds."], 2),
        check("What if the plan identity changes?", "Prior approval is invalid and the new artifact is reviewed.", "Approval is tied to exact proposed changes.", ["The old approval remains valid for the commit.", "Only replaced resources need review.", "The plan can apply if AI finds no material delta."], 1),
        check("What is the lesson's delivery boundary?", "The workflow stops before apply or deploy.", "All examples are inert.", ["Apply may run in a trainer sandbox.", "Deploy may run after environment approval.", "Read-only provider access is permitted."], 0)
      ],
      sources: evidence(7, 4, [src.actions, src.plan, src.checkmode])
    },

    w07d5: {
      week: 7, day: 5, phase: "Production AI Systems", title: "Project 2 infrastructure delivery and rebuild evidence",
      project: project,
      concepts: ["project2-infrastructure", "multi-provider-root", "teardown-rebuild", "environment-promotion", "iac-readout"],
      summary: "Close Week 7 by defending how Project 2 would be provisioned, configured, promoted, rolled back, and rebuilt. Preserve one team-primary-cloud ADR and explicit bi-cloud seams while delivering only static, synthetic evidence.",
      sections: [
        ["Inherit instead of restarting", "The Morrowfield Payment Control Project 2 team industrializes the system accepted at the Week 6 handover: service contracts, evaluation harness, graph and vector data boundaries, Kafka payment-event contract, ADRs and decision history. The infrastructure package cites those identities rather than drawing a generic platform. Team ownership divides into application/eventing, platform and reliability or security lanes, but one integrator owns the evidence chain. Any missing inherited fact becomes a dated assumption, not a convenient new architecture."],
        ["Defend the primary-cloud ADR", "Each team defends the one primary cloud recorded during the Week 6 handover. ADR-P2-001 states workload, data boundary, identity model, state backend design, provider/module layout, cost unknowns, lock-in surface and flip conditions. The source also includes AWS serving and GCP ingestion in one multi-provider root. Treat that as a reviewed architecture alternative with explicit provider aliases and provider-native child modules—not a reason to split the team's primary architecture or overwrite a member's personal AWS/GCP/Both reading view."],
        ["Join provisioning and configuration evidence", "The proposed Terraform plan identifies objects and relationships. The proposed Ansible run identifies target groups, configuration changes, handler effects and unchanged second-run evidence. Link them through a narrow non-secret handoff rather than copying state. Show which version of each artifact belongs together and how an operator verifies the environment after both stages. A green configuration summary cannot excuse an unexpected infrastructure replacement; each layer keeps its own review."],
        ["Rehearse teardown and rebuild on paper", "The source calls for a teardown and rebuild drill. Here the team performs a deterministic tabletop: inventory durable data and exclusions, freeze change, capture state and configuration identities, predict the destroy plan, stop before execution, sequence a hypothetical rebuild, restore or reattach data, run health and evaluation checks, and compare evidence. The exercise records every command as inert pseudocode and labels all cloud actions prohibited. Its value is discovering hidden manual steps, not proving an estate was rebuilt. An exclusion needs a mechanism: a removed block with lifecycle { destroy = false } takes the ledger out of this root's state without destroying it, and an import block adopts it in a separate data root. prevent_destroy alone makes the whole destroy plan fail instead of excluding one resource."],
        ["Promote through explicit gates", "Environment promotion uses the Thursday gate contract: validation, deterministic tests, security/policy checks, plan and drift review, AI evaluation, human approval and rollback readiness. The promotion record names what differs by environment and who owns that difference. If a gate fails, the record includes failure evidence and next action instead of re-running until green. If facts about identity, quota or networking remain unresolved, the safe state is blocked or single-cloud fallback, never invented configuration."],
        ["Read out one evidence set twice", "The executive readout states client outcome, schedule confidence, principal cost/risk, rollback posture and decision requested. The technical session opens the ADR, plan actions, module/provider boundaries, inventory, idempotence results, gate outcomes and rebuild assumptions. Both rooms hear the same limitations: no infrastructure was provisioned, no provider was contacted, and all values are synthetic. The register changes; the truth does not."],
        ["Hand Week 8 an operable boundary", "Week 8 needs a real multi-service system worth observing. The handoff identifies the trace propagation points, deployment/environment labels, service and team ownership, evaluation fixtures, expected health signals, cost dimensions, and incident contacts. That makes observability a continuation of delivery rather than a dashboard retrofit. Close with the Claude Code retro: which generated review or test helped, which missed context, and which human decision remained irreducible."]
      ],
      optional: [["Optional depth — two-provider topology review", "Trace provider aliases, root-to-child passing, separate state and identity assumptions, and the exact facts that prevent one cloud's resource model from being hidden behind the other."]],
      drill: { prompt: "The cross-cloud identity design is unresolved on Friday. What preserves the delivery honestly?", options: ["Use long-lived example keys and rotate them after the demo", "Claim both providers are supported because the modules validate", "Ship the static primary-cloud package and record the cross-cloud seam as a dated blocked addendum"], answer: 2, feedback: "A bounded fallback preserves schedule and evidence without inventing identity or provisioning anything." },
      visualLede: "The full Project 2 delivery boundary below is the artifact the readout defends.",
      activities: [
        { "at": 3, "type": "order", "title": "Run the teardown/rebuild tabletop",
          "intro": "Arrange the Day 5 tabletop so hidden manual steps surface before anything would ever be destroyed.",
          "why": "Durable data is inventoried before anything is frozen, identities are captured before prediction, and the drill's value is the discovered dependency list — not a destroyed estate.",
          "items": [
            { "id": "datainv", "label": "Inventory durable data and explicit exclusions", "why": "what must survive is decided before any destroy is even predicted" },
            { "id": "freeze", "label": "Freeze change; capture state and configuration identities", "why": "rebuild evidence needs exact artifact versions that belong together" },
            { "id": "predict", "label": "Predict the destroy plan — and stop before execution", "why": "every command stays inert pseudocode; cloud actions are prohibited" },
            { "id": "rebuild", "label": "Sequence the hypothetical rebuild and data reattachment", "why": "ordering exposes the hidden manual steps the drill exists to find" },
            { "id": "checks", "label": "Run health and evaluation checks; compare evidence", "why": "a rebuild claim is only as good as the comparison evidence" }
          ],
          "correct": ["datainv", "freeze", "predict", "rebuild", "checks"] },
        { "at": 5, "type": "evidence", "title": "What belongs in the Friday readout?",
          "intro": "Select the artifacts that make the executive and technical readouts defensible.",
          "claim": "The infrastructure package is ready for a two-audience readout.",
          "why": "Both rooms get the same truth: a defended ADR with flip conditions and an honestly marked unresolved seam. Validation success and module parity claims are not delivery evidence.",
          "artifacts": [
            { "id": "adr", "label": "ADR-P2-001 with flip conditions", "body": "primary: team cloud · flip: sustained egress > threshold or identity federation blocked past date X", "probative": true, "why": "the defense is a chain from requirement to mechanism to flip condition" },
            { "id": "addendum", "label": "Dated blocked addendum for cross-cloud identity", "body": "cross-cloud seam: BLOCKED pending trainer-confirmed identity facts · owner + revisit date recorded", "probative": true, "why": "an honestly marked unresolved seam preserves schedule without inventing configuration" },
            { "id": "validate", "label": "terraform validate success", "body": "Success! The configuration is valid.", "probative": false, "why": "syntax validity is not readiness evidence" },
            { "id": "parity", "label": "Claim: both providers supported", "body": "modules validate against aws and google providers", "probative": false, "why": "validating modules is not support; pretending both clouds are one abstraction erases the decision" }
          ] }
      ],
      goals: ["Defend inherited Project 2 infrastructure and one primary-cloud ADR.", "Join plan, configuration, promotion, rollback, and rebuild evidence.", "Hand an observable ownership map into Week 8."],
      deliverable: "Commit the Project 2 IaC/configuration package: ADR, module/provider map, illustrative plan, Ansible evidence, promotion gates, rebuild tabletop, rollback, and two-audience readout.",
      checks: [
        check("What does Project 2 start from?", "The payments system Morrowfield already runs, plus the team's own Week 6 events, tests, and ADRs.", "It is a new client with its own system. Only what you learned in Weeks 1–5 comes with you.", ["The Weeks 1–5 client's code and records.", "Only the Kafka topics from Week 6.", "A clean architecture with no prior constraints."], 2),
        check("What does one team-primary-cloud ADR mean?", "One expected delivery path with explicit comparison seams and flip conditions.", "It preserves focus without pretending the other substrate does not exist.", ["Only that provider may appear in curriculum content.", "The cloud picker must lock all routes.", "Both providers use identical resource modules."], 0),
        check("What links Terraform and Ansible safely?", "A narrow reviewed target/configuration contract.", "Whole state and credentials do not cross the seam.", ["The complete Terraform state file.", "A shared provider token.", "An AI-generated dynamic inventory."], 3),
        check("What occurs in the rebuild drill?", "A static tabletop that stops before any cloud action.", "The task discovers dependencies without provisioning or destroying.", ["A temporary estate is destroyed and recreated.", "Read-only provider refresh is run.", "A local provider emulator applies the plan."], 1),
        check("How should failed gates be handled?", "Preserve evidence and assign the next action.", "Repeated reruns can hide an unresolved cause.", ["Rerun until transient checks pass.", "Let AI classify the failure as non-blocking.", "Skip the gate for the Friday milestone."], 2),
        check("What is handed to Week 8?", "Signal, ownership, environment, cost, and incident correlation points.", "Observability starts from operable system boundaries.", ["A vendor dashboard account.", "Production telemetry from both clouds.", "A complete security audit."], 0)
      ],
      sources: evidence(7, 5, [src.providers, src.modules, src.inventory])
    },

    w08d1: {
      week: 8, day: 1, phase: "AI-Specific Observability", title: "AI service signals and negotiated SLOs",
      concepts: ["probabilistic-service-signals", "llm-golden-signals", "ai-quality-sli", "slo-error-budget", "cost-reliability-tradeoff"],
      summary: "Move the observability work formalized in Week 3 onto the complete Project 2 system. Define client-centered signals for latency, traffic, errors, saturation, quality and cost; then negotiate an SLO and error-budget response instead of choosing impressive numbers.",
      sections: [
        ["Observe a service, not just a model", "An AI feature includes retrieval, orchestration, tools, model calls, guardrails, storage and user-facing behavior. A model can return HTTP 200 while the feature is wrong, stale, ungrounded or too expensive. Start from the client journey and identify the operation whose failure changes an outcome. Then map deterministic failures and probabilistic quality failures separately. The system diagram shows signals flowing from model, agent, tool and Kafka work into one evidence path; it does not imply one vendor owns the system."],
        ["Use golden signals with AI-specific units", "Latency includes end-to-end duration and, for streaming, time to first output. Traffic includes requests and token or tool volume. Errors include explicit provider failures, schema failures, timeouts, unsupported content and by-policy quality failures. Saturation includes concurrency, queue age, rate-limit headroom and downstream capacity. Add evaluation and guardrail outcomes only when their definitions and versions are reviewable. A hallucination rate without a labeled set is a guess; retrieval quality without query relevance evidence is not a service indicator."],
        ["Define quality as a proportion of good events", "A quality SLI needs a valid-event denominator and a testable good-event rule. For retrieval, that might be a versioned query set with expected relevant evidence. For summaries, domain experts may label grounded, complete and safe outcomes. Keep dimensions separate when averaging would hide a harmful failure. Online samples reveal production-shaped patterns; offline fixtures hold stable references. Every incident that exposes a new failure should become a reviewed fixture, with privacy and retention considered before telemetry is copied."],
        ["Negotiate the SLO", "An SLI measures behavior; an SLO sets the objective; an SLA adds a consequence. Choose a target from user need, system capability, engineering cost and failure response, not from today's convenient average. State the window, population, exclusions, data source and owner. A 100% objective usually prevents useful change or creates permanent emergency. Product, engineering and on-call owners must agree what happens when the budget is consumed. Without that policy, the SLO has no operational teeth."],
        ["Use the error budget as a decision mechanism", "For a ratio SLO, error budget is one minus the target. Spending it faster than expected changes delivery choices: slow rollout, halt feature work, repair reliability, degrade safely or renegotiate the objective with authority. Third-party failures still affect users; the policy can prescribe queue, fallback or degraded mode rather than pretending the dependency does not count. The synthetic practice asks learners to choose an action from budget state, client consequence and evidence, not to memorize a universal threshold. Burn rate is how fast, relative to the SLO, the service consumes that budget: a burn rate of 1 spends exactly the whole budget over the SLO period, so the plan row's burn-rate alert reads budget speed, not a raw error count."],
        ["Treat cost as reliability", "Token, tool, retrieval, observability ingestion and cross-cloud egress can change while success rate looks healthy. Derive cost from measured usage and dated rates; never hard-code a training snapshot as a client quote. Track cost per successful outcome and budget burn alongside latency and quality. A cheaper model that raises correction work may cost more per accepted outcome. A richer trace that stores payloads may raise privacy and retention risk. State the tradeoff and the signal that would reverse the decision."],
        ["Write the Week 8 operating promise", "For one Project 2 path, write signal definitions, one SLO, error-budget policy, cost guard and owner. Include data minimization: spans and metrics should work without prompt or client payload by default. Mark evaluation uncertainty and provider assumptions. The package is static and synthetic; no telemetry backend, account or paid model is used. This promise becomes the basis for tomorrow's instrumentation and Friday's incident/readout evidence."]
      ],
      optional: [["Optional depth — preserved reviewed history", "The previous observability research, including corrected dates and attribution for historical judge studies, remains in docs/research/w08/archive-observability-v1/. It is evidence context, not a current-model guarantee."]],
      drill: { prompt: "Latency is healthy, but grounded-answer quality is below its agreed SLO and the budget is exhausted. What should the team do?", options: ["Keep releasing because infrastructure signals are green", "Follow the agreed error-budget action for the quality SLO", "Average latency and quality into one passing score"], answer: 1, feedback: "A quality SLO is an operating promise. Healthy latency cannot average away a spent quality budget." },
      visualLede: "The evidence path below carries every signal this day defines — from model, agent, tool, and Kafka work into one reliability decision.",
      activities: [
        { "at": 3, "type": "params", "title": "Negotiate the SLO, then read its budget",
          "intro": "Pick a target for the grounded-answer SLO over a 28-day window and compare what each choice actually promises.",
          "controls": [ { "key": "target", "label": "SLO target", "options": [ { "label": "99%", "value": "99" }, { "label": "99.9%", "value": "999" }, { "label": "100%", "value": "100" } ] } ],
          "cases": [
            { "when": { "target": "99" }, "out": { "28-day error budget": "1% of valid events (about 6.7 hours if traffic were uniform)", "operating room": "real room for change and experiments", "consequence": "needs an agreed budget action when consumed" }, "note": "A target chosen from user need and failure response — not from today's convenient average." },
            { "when": { "target": "999" }, "out": { "28-day error budget": "0.1% of valid events (about 40 minutes if traffic were uniform)", "operating room": "tight; slow rollouts, strong review", "consequence": "every incident consumes a visible slice" }, "note": "Higher targets trade delivery speed for stability; product, engineering, and on-call must agree on the response." },
            { "when": { "target": "100" }, "out": { "28-day error budget": "zero", "operating room": "none — permanent emergency", "consequence": "prevents useful change or institutionalizes breach" }, "note": "A 100% objective usually prevents useful change or creates permanent emergency — the lesson's own warning." }
          ] },
        { "at": 2, "type": "evidence", "title": "Is this quality SLI defensible?",
          "intro": "The team proposes 'grounded-answer rate' as a quality SLI. Select the artifacts that make it measurable rather than a guess.",
          "claim": "Grounded-answer rate is a defensible quality SLI for this path.",
          "why": "A quality SLI needs a valid-event denominator and a testable good-event rule — the versioned query set and the denominator rule provide exactly that; self-ratings and vendor charts do not.",
          "artifacts": [
            { "id": "fixtures", "label": "Versioned query set with labeled evidence", "body": "queries v7 · 142 cases · each with expected relevant passages · review date recorded", "probative": true, "why": "a reviewable evaluation contract: the good-event rule is testable against labeled evidence" },
            { "id": "denom", "label": "Valid-event denominator rule", "body": "denominator = answered requests with eligible retrieval scope; exclusions listed", "probative": true, "why": "a proportion of good events needs an explicit denominator or the number is unanchored" },
            { "id": "selfconf", "label": "Model self-confidence scores", "body": "avg self-rating: 8.9/10", "probative": false, "why": "model confidence does not define correctness" },
            { "id": "vendor", "label": "Vendor dashboard 'quality' metric", "body": "quality index: 94", "probative": false, "why": "an unreviewable definition cannot be an operating promise" }
          ] }
      ],
      goals: ["Define AI service signals from client outcome.", "Write a measurable SLI/SLO and error-budget action.", "Defend cost, latency, quality, and privacy tradeoffs."],
      deliverable: "Commit a signal dictionary, one negotiated SLO, error-budget policy, cost guard, and ownership map for a Project 2 path.",
      checks: [
        check("What makes a hallucination rate defensible?", "A reviewable evaluation contract and labeled or grounded evidence.", "HTTP status and model confidence do not define correctness.", ["A large production sample.", "A model self-rating above threshold.", "A vendor dashboard metric."], 0),
        check("What is an SLO?", "A target for a service-level indicator over a defined population and window.", "Consequences distinguish an SLA.", ["The metric emitted by instrumentation.", "A contractual penalty for failure.", "The current average performance."], 2),
        check("What gives an error budget teeth?", "An agreed action when consumption crosses policy conditions.", "The budget connects measurement to delivery decisions.", ["A dashboard showing remaining percentage.", "A 100% reliability target.", "A weekly reliability meeting."], 3),
        check("How should third-party failures appear?", "Count user impact and define dependency fallback or degradation in policy.", "The user experiences the failure regardless of ownership.", ["Exclude them because engineering cannot fix the provider.", "Count them only after provider acknowledgment.", "Move them to a separate non-SLO dashboard."], 1),
        check("Why track cost per successful outcome?", "Cheap calls can create expensive failures or rework.", "Outcome-normalized cost captures reliability tradeoffs.", ["Token prices are stable across providers.", "It eliminates the need for latency metrics.", "It is an OpenTelemetry standard metric."], 2),
        check("What content is captured by default in the exercise?", "No prompts, outputs, credentials, or client payloads.", "Synthetic metadata is sufficient for the lesson.", ["Redacted prompts and outputs.", "A sample of production traces.", "Provider request bodies without names."], 0)
      ],
      sources: evidence(8, 1, [src.sre, src.slo])
    },

    w08d2: {
      week: 8, day: 2, phase: "AI-Specific Observability", title: "OTel signals, GenAI spans, and drift evidence",
      concepts: ["otel-signals", "otlp-collector", "genai-spans-metrics", "telemetry-portability", "ai-drift-evidence"],
      summary: "Instrument once at system boundaries. Correlate traces, metrics, and logs through OTLP and a Collector; represent model, agent, and tool work with pinned Development-status conventions; then distinguish output, embedding, and retrieval drift.",
      sections: [
        ["Give each signal a different job", "Traces explain one operation across services and attempts. Metrics aggregate rates, distributions and budget state. Logs preserve discrete structured events and diagnostics. None replaces the others. A trace can show which model or tool span owned latency; a histogram shows whether that pattern is widespread; a correlated log can explain the exact failure category. Use a stable service name, environment and version on all signals. Business correlation identifiers remain separate from trace IDs so replay and client records do not depend on telemetry internals."],
        ["Route through OTLP and a Collector", "OTLP standardizes telemetry transport and the OpenTelemetry Collector can receive, process and export signals. A Collector pipeline may batch, sample, redact, transform and fan out to multiple backends. Exporters buffer too: by default the sending queue holds up to 1,000 batches in memory and retries a failed export for up to 300 seconds before dropping it, and only a queue backed by a storage extension survives a Collector restart. So 'exporter down, buffered' has a limit and a loss case to state. Every processor is a data-handling decision: sampling can hide rare incidents, enrichment can add cardinality, and export can cross a residency boundary. The static architecture compares ADOT-to-CloudWatch/X-Ray and OTLP-to-Cloud Trace/Managed Service for Prometheus shapes without connecting to either. Backend portability is an evidence question, not a logo claim."],
        ["Pin GenAI conventions", "The dedicated OpenTelemetry GenAI semantic-conventions repository describes model, agent, workflow and tool operations, but its status is Development. Pin the instrumentation and record schema version. A model call span covers the logical operation, including automatic retries where the instrumentation follows the convention. Agent and tool spans reveal loops and capability use. Token and duration metrics provide aggregate behavior. Do not promise name stability or copy a stale tutorial from the old moved documentation location."],
        ["Correlate LangGraph and provider calls", "Instrument the graph or workflow root, each meaningful agent step, model inference and tool operation. Preserve parentage across asynchronous work and use span links where causality is not strict nesting. Attach safe identifiers such as workflow version, model identifier, evaluation policy version and synthetic tenant class where needed. Do not attach prompts, retrieved documents, credentials, raw tool output or client PII by default. A useful trace answers what happened and where without becoming a second sensitive data store."],
        ["Measure latency, tokens, errors, and guardrails", "A service span supplies end-to-end duration; model spans supply inference duration and streaming first-output timing where available; tool spans identify external dependency cost. Token metrics split input and output usage. Error type identifies explicit failures, while evaluation and guardrail events represent by-policy outcomes under their own versions. Keep refused, degraded and failed outcomes distinct. A guardrail refusal can be reliability success when policy requires refusal, while a silent unsupported answer can be failure despite HTTP success."],
        ["Distinguish three kinds of drift", "Output distribution shift asks whether response properties changed. Embedding shift asks whether vector representations moved under a defined baseline and model version. Retrieval degradation asks whether relevant evidence is no longer returned for a reviewed query set. Each needs baseline, window, segment, detector, threshold, owner and response. A changed embedding distribution does not prove user harm; a stable average can hide one client segment. Promote confirmed failures into the evaluation set and preserve the source/version that created the baseline."],
        ["Compare backend lock-in honestly", "Instrumentation portability does not guarantee dashboard, retention, pricing, query, alert or evaluation portability. Compare what leaves the boundary, which semantic fields survive, ingestion and retention units, sampling, access, export, deletion and migration. Keep rate cells blank until a dated source exists. The primary-cloud ADR may choose one operational backend while OTLP preserves a tested exit seam. This lesson changes no provider path and makes no certification claim."]
      ],
      optional: [["Optional depth — payload capture decision", "Write a separate review for any proposal to record messages or retrieved content: purpose, minimization, consent or authority, access, retention, deletion, residency, redaction test and incident path."]],
      drill: { prompt: "A team exports traces to two backends through one Collector, but one backend drops evaluation-policy version. Is the setup portable?", options: ["Yes, because both accept OTLP", "No; transport works, but semantic and query portability are incomplete", "Yes, if trace IDs match"], answer: 1, feedback: "OTLP transport is only one layer. Field, retention, query, alert, and evaluation behavior must be tested." },
      visualLede: "The telemetry route below — boundaries, Collector, exports — is where every decision in this lesson physically lives.",
      activities: [
        { "at": 1, "type": "trace", "title": "Follow one operation through the telemetry pipeline",
          "intro": "Step a single payment-path operation across signals and watch where portability survives — and where it quietly breaks.",
          "steps": [
            { "label": "Service span opens at the boundary", "state": [ ["trace", "root span: payments.advise (service.version v41)"], ["metrics", "request counter +1"], ["logs", "none yet"] ], "note": "Stable service name, environment, and version ride on all three signals." },
            { "label": "Model span records the inference", "state": [ ["trace", "+ model span: duration 2.1s · tokens in/out recorded"], ["metrics", "token histograms updated"], ["logs", "none — no payload is captured by default"] ], "note": "GenAI conventions are Development status: the schema version is pinned and recorded." },
            { "label": "Collector processes the batch", "state": [ ["pipeline", "batch → redact → export ×2"], ["dropped", "high-cardinality debug attribute removed"], ["residency", "export stays in-boundary"] ], "note": "Every processor is a data-handling decision: sampling can hide rare incidents, enrichment adds cardinality." },
            { "label": "Backend A ingests the full record", "state": [ ["fields kept", "all, incl. evaluation-policy version"], ["query", "can alert on policy version change"] ], "note": "This backend preserves the semantic fields the incident review needs." },
            { "label": "Backend B drops a semantic field", "state": [ ["fields kept", "all EXCEPT evaluation-policy version"], ["query", "cannot distinguish policy-driven refusals"], ["portability", "transport ✓ · semantics ✗"] ], "note": "OTLP transport worked everywhere — and portability still failed. That is the drill's answer, observed." }
          ] },
        { "at": 3, "type": "tradeoff", "title": "Decide the payload-capture policy",
          "intro": "The team wants faster debugging. Choose the span-content policy for the payments path.",
          "prompt": "What do spans capture by default?",
          "dims": [ "Debuggability", "Privacy & retention", "Residency & cost" ],
          "options": [
            { "label": "Capture prompts, outputs, and retrieved content in spans", "outcome": { "Debuggability": "highest — everything inline", "Privacy & retention": "trace store becomes a second sensitive data store", "Residency & cost": "payload export can cross residency boundaries; ingestion cost grows" }, "defensible": false, "why": "a useful trace answers what happened and where without copying client payloads into telemetry" },
            { "label": "Metadata-only by default; governed, reviewed path for any payload capture", "outcome": { "Debuggability": "strong — identifiers, versions, durations, links", "Privacy & retention": "default-safe; payload capture needs purpose, authority, retention, deletion", "Residency & cost": "bounded; export decisions stay reviewable" }, "defensible": true, "why": "correlation does not require payload capture; the separate review (purpose, minimization, access, retention) is the honest route" },
            { "label": "Sample 100% of everything to one backend", "outcome": { "Debuggability": "high until retention limits hit", "Privacy & retention": "unreviewed copies of everything", "Residency & cost": "highest cost; single-backend lock-in deepens" }, "defensible": false, "why": "sampling, enrichment, and export are data-handling decisions — maximalism is not a policy" }
          ] }
      ],
      goals: ["Assign traces, metrics, and logs distinct jobs.", "Model GenAI and agent work with pinned conventions and private defaults.", "Design drift and backend-portability evidence."],
      deliverable: "Commit an OTel signal map, Collector pipeline design, GenAI span/metric contract, drift register, and backend portability matrix.",
      checks: [
        check("What is the trace's main job?", "Explain one operation and its causal work.", "Metrics aggregate; logs record discrete details.", ["Aggregate error budget over a month.", "Store every request payload.", "Replace application logs."], 1),
        check("What can a Collector do?", "Receive, process, and export telemetry to one or more destinations.", "Processors and exports are data-handling decisions.", ["Guarantee backend feature parity.", "Authorize model tool calls.", "Generate SLO targets automatically."], 3),
        check("What is the status of GenAI conventions?", "Development; pin the version and expect change.", "They are useful without being stable.", ["Stable in the core semantic conventions.", "Deprecated in favor of vendor schemas.", "Experimental and unsuitable for any use."], 0),
        check("What should stay out of spans by default?", "Prompts, outputs, retrieved content, credentials, and client PII.", "Correlation does not require payload capture.", ["Service name and version.", "Error type and duration.", "Trace and span identifiers."], 2),
        check("What proves retrieval degradation?", "A reviewed query/evidence baseline declines under a defined evaluation.", "Embedding or output shift alone does not prove retrieval harm.", ["Embedding means changed.", "Average token use increased.", "More traces were sampled."], 1),
        check("What does OTLP portability guarantee?", "A standard transport contract, not dashboard or pricing parity.", "Backend semantics still require evidence.", ["Equivalent queries and alerts.", "Equivalent retention cost.", "No data-residency review."], 3)
      ],
      sources: evidence(8, 2, [src.collector, src.otlp, src.genai])
    },

    w08d3: {
      week: 8, day: 3, phase: "AI-Specific Observability", title: "Correlate agents, tools, models, and event flows",
      concepts: ["trace-correlation", "cross-agent-attribution", "kafka-trace-context", "structured-ai-logs", "bad-answer-root-cause"],
      summary: "Use trace context and safe business correlation to reconstruct one bad answer across HTTP, Kafka, agent handoffs, model calls, tools, retrieval, guardrails, and logs. Design dashboards and alerts from client consequence rather than chart availability.",
      sections: [
        ["Start from the user operation", "One user-visible request may cross an API, Kafka topic, consumer, LangGraph workflow, retriever, model and tool. Define the root operation and preserve a trace ID through synchronous boundaries. At asynchronous boundaries, OpenTelemetry messaging instrumentation carries the trace context in message headers, using the traceparent format that W3C Trace Context defines for HTTP; these messaging conventions are still in Development status. Keep a separate event ID and client-safe business key. A message that arrives without that header cannot be linked to its producer, so the consumer's work starts a new, unlinked trace. Do not put trace IDs into domain identity or assume every retry remains one span. The goal is a causal story another engineer can inspect, even when work resumes later or on another worker."],
        ["Attribute model and agent work separately", "The agent root records workflow identity and outcome. Model spans record provider/model operation, duration, tokens and explicit errors. Tool spans record capability, target class, duration and status. Retrieval spans record collection/version and result counts without raw documents. Guardrail and evaluation signals record policy or evaluator version and decision. This separation answers whether a bad answer came from missing evidence, orchestration, model generation, tool failure, policy behavior or presentation. One giant agent span hides the decision boundary."],
        ["Propagate through Kafka without faking a call stack", "A producer injects trace context into record headers; a consumer extracts it and starts the relevant processing span or link. Retries and DLQ movement are new attempts with preserved event identity and visible relationships. Offset is progress, not correlation. A consumer may process long after the producer ends, so dashboards should not assume one synchronous duration. The Week 6 event contract already carries trace headers; Week 8 formalizes how operators use them."],
        ["Write logs for joining, not dumping", "Structured logs include timestamp, severity, service, environment, version, trace/span IDs, event or workflow ID, safe error category and message. They omit prompts, retrieved text, secret values and sensitive client payload by default. Log the presence and classification of redacted data rather than its value. Stable fields make queries and alerts portable; arbitrary prose makes incidents dependent on grep and author memory. Retention and access follow data classification, not developer convenience."],
        ["Design dashboards from a question", "A dashboard panel should answer one operating question: Are users meeting the latency SLO? Which span owns tail latency? Is Kafka age rising because model concurrency is saturated? Did guardrail refusal rise after a policy version? Is cost per accepted outcome drifting? Pair each panel with source, segment, threshold, owner and runbook. Avoid a wall of model tokens with no user consequence. A dashboard is navigation into evidence, not proof by itself."],
        ["Alert on symptoms with action", "Page only when a human can and should act before the user impact becomes unacceptable. Ticket slower budget consumption or trend investigation. Include consequence, affected segment, budget state, representative trace link or query, first safe diagnostic and runbook owner. Alert separately on telemetry failure so silence is not mistaken for health. Do not page on every guardrail refusal: policy-correct refusal may protect reliability; page on unexpected rate, segment or budget behavior."],
        ["Trace a bad answer to root cause", "The situation session uses a synthetic trace: retrieval omitted the required policy passage after an index version change; the model answered fluently; schema validation passed; groundedness failed; the user saw a degraded fallback. Learners identify the causal span, confirm the change with metrics and logs, choose the owner, and state prevention and detection follow-ups. The answer is not 'the model hallucinated.' Root cause is an evidence chain with a system decision attached."]
      ],
      optional: [["Optional depth — correlation cardinality", "Classify candidate attributes by usefulness and cardinality. Keep unbounded user text and unique payload values out of metric labels; use trace search or governed logs for high-cardinality investigation."]],
      drill: { prompt: "A Kafka consumer retries one event three times after the producer span ended. Which correlation is most honest?", options: ["Reuse the producer span as parent for every retry and hide attempts", "Create visible consumer attempts linked by trace context and stable event identity", "Use the Kafka offset as the trace ID"], answer: 1, feedback: "Asynchronous attempts stay visible while trace context and event identity preserve causality." },
      visualLede: "The correlation chain below is the map for the bad-answer investigation: HTTP, Kafka, agent, retrieval, model, guardrail, logs.",
      activities: [
        { "at": 6, "type": "fault", "title": "Trace the bad answer to its cause",
          "intro": "A user saw a degraded fallback. HTTP says 200. Probe the spans and logs, then name the causal boundary.",
          "symptom": "Groundedness failed on a fluent answer; the user received the degraded fallback; provider latency is healthy.",
          "probes": [
            { "id": "retrieval", "label": "Retrieval span", "result": "collection policy-docs@v9 (was v8 this morning) · results for required policy passage: 0" },
            { "id": "model", "label": "Model span", "result": "normal duration · fluent completion · no provider error" },
            { "id": "guard", "label": "Guardrail event", "result": "groundedness policy v3: FAIL → degrade action (per policy)" },
            { "id": "deploy", "label": "Change log", "result": "retrieval index version bumped v8 → v9 at 09:12, before the first failure" }
          ],
          "suspects": [
            { "id": "modelS", "label": "Model generation", "why": "'the model hallucinated' omits the system cause: it answered fluently from missing evidence" },
            { "id": "retrievalS", "label": "Retrieval after the index version change", "why": "the required policy passage stopped being returned at v9 — the causal span, confirmed by the change log; prevention and detection belong here" },
            { "id": "guardS", "label": "Guardrail policy", "why": "the guardrail worked: it caught the unsupported answer and routed to the degraded path" },
            { "id": "kafkaS", "label": "Kafka duplicate context", "why": "no duplicate-delivery evidence appears in any probe" }
          ],
          "culprit": "retrievalS" },
        { "at": 5, "type": "evidence", "title": "Which alert is actionable?",
          "intro": "Select the alert designs that let a human act before user impact becomes unacceptable.",
          "claim": "These alerts are actionable operating signals.",
          "why": "An actionable alert carries consequence, segment, budget state, a representative trace link, and a runbook owner — and telemetry failure alerts separately so silence is never mistaken for health.",
          "artifacts": [
            { "id": "good", "label": "Freshness SLO page", "body": "oldest accepted doc 12m > SLO 10m · segment: payment advisories · budget: 40% left · trace: <link> · runbook: reliability owner", "probative": true, "why": "consequence, segment, budget, evidence, and owner — a human can act on this" },
            { "id": "telem", "label": "Telemetry-failure ticket", "body": "collector export errors 3% over 15m · separate channel from service alerts", "probative": true, "why": "alerting on telemetry failure separately keeps silence from masquerading as health" },
            { "id": "refusal", "label": "Page on every guardrail refusal", "body": "page when refusals > 0", "probative": false, "why": "policy-correct refusal can be reliability success; page on unexpected rate or segment behavior instead" },
            { "id": "lagzero", "label": "Any nonzero lag for one scrape", "body": "page when lag > 0", "probative": false, "why": "no consequence, no duration, no owner — noise that trains people to ignore pages" }
          ] }
      ],
      goals: ["Correlate HTTP, Kafka, agent, model, tool, and log evidence.", "Design consequence-led dashboards and actionable alerts.", "Explain a bad answer as a reproducible causal chain."],
      deliverable: "Commit a correlation contract, structured-log schema, dashboard/alert specification, and synthetic bad-answer root-cause record.",
      checks: [
        check("What travels through Kafka headers?", "Trace context, separate from stable event identity.", "Offset and business identity serve different purposes.", ["Raw prompt text.", "Consumer-group state.", "The full parent span object."], 2),
        check("Why separate model and tool spans?", "To attribute latency, errors, cost, and capability behavior to the right boundary.", "One large span hides cause and authority.", ["They always use different trace IDs.", "Tools cannot be children of agent work.", "Metrics cannot be attached to an agent span."], 0),
        check("What belongs in structured logs?", "Stable safe fields and correlation identifiers.", "Payload dumping expands risk and hurts query consistency.", ["All prompts and outputs for debugging.", "Raw tool results after masking names.", "Every metric label used by dashboards."], 3),
        check("What makes a dashboard panel useful?", "An operating question, source, segment, owner, and action.", "Charts exist to support decisions.", ["A large volume of current metrics.", "One chart per service.", "A vendor-provided default layout."], 1),
        check("When is a refusal a reliability success?", "When policy requires a safe refusal for that input.", "Outcome semantics matter more than generic success codes.", ["Whenever the model emits a refusal string.", "When latency remains below SLO.", "When no tool call occurs."], 2),
        check("What is the synthetic bad-answer root cause?", "Retrieval evidence changed and groundedness caught the unsupported answer.", "'The model hallucinated' omits the system cause and detection.", ["The model temperature was too high.", "Kafka introduced duplicate context.", "The dashboard failed to alert."], 0)
      ],
      sources: evidence(8, 3, [src.trace, src.genai, src.collector])
    },

    w08d4: {
      week: 8, day: 4, phase: "AI-Specific Observability", title: "Evaluations and reliability guardrails",
      concepts: ["offline-online-evals", "guardrail-signals", "circuit-breaker", "graceful-degradation", "failure-drill"],
      summary: "Make reliability controls observable. Join offline and online evaluations with input/output guardrails, circuit breakers, bounded retries, graceful degradation, and failure drills; preserve corrected historical evidence without treating it as a current guarantee.",
      sections: [
        ["Use offline and online evidence as a loop", "Offline evaluations run stable, versioned fixtures with expected labels or references where available. Online evaluations inspect sampled production-shaped runs, usually without perfect reference answers. Online failures become reviewed offline fixtures; offline fixes return to monitored operation. Filter and sample intentionally because evaluation has cost, privacy and retention consequences. The lesson uses deterministic synthetic records only. A quality signal is meaningful only with evaluator version, threshold, sample policy and known limitations."],
        ["Calibrate semantic judges", "Use deterministic checks for schema, required fields, identifiers and exact policy rules. Use model or human judgement only for semantic criteria that need it. Calibrate automated judgement against domain experts, test order and verbosity effects, and preserve disagreements. The PR12-reviewed archive dates the widely cited greater-than-80-percent agreement and 66-of-80 position-flip findings to 2023. They are historical evidence about measurement risk, not guarantees for a current model. Human control owns threshold and escalation."],
        ["Treat guardrails as signals and actions", "Input validation, output filtering and contextual-grounding checks produce policy-versioned outcomes: allow, warn, refuse, degrade or escalate. Record the outcome beside the model and agent spans, but do not claim a filter prevents every unsupported response. A refusal can satisfy the SLO when policy requires it. A false block can harm users and needs its own metric. Apply provider guardrail APIs only as optional implementations; the reliability contract stays provider-neutral and no API is called here."],
        ["Bound retries and open the circuit", "Retries help transient failures but amplify overload when unbounded. Set deadline, attempt limit, backoff and retryable categories. A circuit breaker stops repeated calls to a failing dependency, exposes open/half-open/closed state, and gives the application a controlled fallback. It does not validate model output. Track retries inside logical-operation latency and expose attempt count so a superficially successful request cannot hide saturation and cost."],
        ["Design graceful degradation", "A degraded path preserves the most important user outcome with lower capability: cached approved content, retrieval-only evidence, queued work, manual review or explicit refusal. State what is unavailable and how the user continues. Never silently omit payment holds, required disclosures or required evidence. Degradation has entry and exit conditions, owner, SLO treatment and test. A fallback model is not automatically safe; it needs the same evaluation and guardrail contract."],
        ["Run failure drills against controls", "Inject synthetic provider timeout, repeated 429/overload, empty retrieval, tool error, guardrail refusal and evaluator outage. Predict expected trace, metric, log, alert, circuit and user outcome before revealing results. Verify telemetry failure separately. Before the evaluator-outage case, record as an owned decision whether this path fails closed (hold or refuse) or fails open when its evaluator is unavailable, then check the drill follows that policy. The drill never contacts a provider or mutates infrastructure. Its purpose is to show the control responds to a failure class and preserves evidence for the operator."],
        ["Choose the reliability decision", "Combine SLO budget, user consequence, evaluation uncertainty, cost and recovery. If the guardrail sharply lowers harmful output but blocks a client-critical segment, do not hide the tradeoff in one score. Adjust policy only with evidence and authority, or route the segment to review. Record what changed, why, expected signal, observation window, rollback condition and owner. That is a reliability decision another team can audit."]
      ],
      optional: [["Optional depth — historical judge corrections", "Read archive-observability-v1/w07d2.md for the full 2023 study attribution, position/verbosity/self-preference discussion, and PR12 corrections. Reuse the conclusions; do not restamp historical results as current product performance."]],
      drill: { prompt: "A guardrail reduces unsupported answers but doubles false refusals for one client segment. What is the correct response?", options: ["Average both metrics and ship if the total score passes", "Disable the guardrail for that segment without review", "Expose both outcomes, investigate the segment, and use the approved degrade/escalate path"], answer: 2, feedback: "Separate harm and false-block metrics. Authority and evidence decide policy changes." },
      visualLede: "The control chain below — evals, guardrails, retries, circuit, degraded path — is what today's drills exercise.",
      activities: [
        { "at": 3, "type": "params", "title": "Bound the retry, or amplify the outage",
          "intro": "Pick a failure class and a retry policy; compare what reaches the dependency and the user.",
          "controls": [
            { "key": "failure", "label": "Failure class", "options": [ { "label": "Transient timeout", "value": "transient" }, { "label": "Overload (429)", "value": "overload" }, { "label": "Permanent input failure", "value": "permanent" } ] },
            { "key": "policy", "label": "Retry policy", "options": [ { "label": "Unbounded immediate retries", "value": "unbounded" }, { "label": "Bounded backoff + circuit breaker", "value": "bounded" } ] }
          ],
          "cases": [
            { "when": { "failure": "transient", "policy": "unbounded" }, "out": { "dependency load": "spiky bursts", "user outcome": "usually recovers", "hidden cost": "attempt count invisible if not tracked" }, "note": "It works until the day the failure is not transient — the policy was never the reason it worked." },
            { "when": { "failure": "transient", "policy": "bounded" }, "out": { "dependency load": "controlled", "user outcome": "recovers within deadline", "hidden cost": "attempts visible in logical-operation latency" }, "note": "Deadline, attempt limit, backoff, and retryable categories: the Day 4 contract." },
            { "when": { "failure": "overload", "policy": "unbounded" }, "out": { "dependency load": "amplified — retry storm", "user outcome": "worse for everyone", "hidden cost": "saturation plus cost surge" }, "note": "Retries amplify overload when unbounded; this is how one failure becomes an outage." },
            { "when": { "failure": "overload", "policy": "bounded" }, "out": { "dependency load": "circuit opens; calls stop", "user outcome": "controlled fallback via degraded path", "hidden cost": "half-open probes track recovery" }, "note": "The circuit contains availability failure — it does not validate model output." },
            { "when": { "failure": "permanent", "policy": "unbounded" }, "out": { "dependency load": "pointless repeated work", "user outcome": "stuck behind a poison input", "hidden cost": "budget burned on a failure retries cannot fix" }, "note": "Permanent failures need classification and quarantine, not persistence." },
            { "when": { "failure": "permanent", "policy": "bounded" }, "out": { "dependency load": "one classified failure", "user outcome": "explicit refusal or review path", "hidden cost": "none — the failure is evidence now" }, "note": "Classification is the first retry decision: transient and permanent failures must not share a policy." }
          ] },
        { "at": 4, "type": "evidence", "title": "Judge the guardrail with the right signals",
          "intro": "The new guardrail changed two outcomes at once. Select the evidence the reliability decision needs.",
          "claim": "The guardrail decision needs segment-level signals, not one blended score.",
          "why": "Harm reduction and false blocks are separate metrics with separate owners; averaging them into one passing score hides exactly the tradeoff the decision is about.",
          "artifacts": [
            { "id": "harm", "label": "Unsupported-answer rate, overall", "body": "unsupported answers: 4.1% → 0.9% after policy v3", "probative": true, "why": "the guardrail's benefit, measured on its own axis" },
            { "id": "segment", "label": "False-refusal rate by segment", "body": "payment-advisory segment: false refusals 2% → 4.2% (doubled)", "probative": true, "why": "the harm to one client-critical segment — the signal that triggers the approved degrade/escalate path" },
            { "id": "avg", "label": "Blended quality score", "body": "combined score: 93 (passing)", "probative": false, "why": "one aggregate can hide a safety regression — critical metrics need independent floors" },
            { "id": "praise", "label": "Provider release notes", "body": "guardrails now stronger than ever", "probative": false, "why": "marketing is not measurement" }
          ] }
      ],
      goals: ["Join offline and online evaluation evidence.", "Observe guardrails, retries, circuits, and degraded modes.", "Make reliability decisions from separate signals and human authority."],
      deliverable: "Commit an evaluation loop, guardrail signal contract, retry/circuit/degradation design, deterministic failure drill, and decision record.",
      checks: [
        check("What becomes an offline fixture?", "A reviewed production-shaped failure or edge case.", "The loop makes learned failures permanent regression evidence.", ["Every sampled production trace.", "Only failures confirmed by the model judge.", "Only incidents that breached an SLO."], 1),
        check("How are the archived 2023 judge results used?", "As historical calibration evidence with explicit dates and limits.", "They are not current-model guarantees.", ["As the current minimum agreement target.", "As proof model judges equal humans.", "As a pricing baseline for online evaluation."], 3),
        check("What should a guardrail signal include?", "Policy version, decision, reason category, and resulting action.", "The result must be interpretable with the operation.", ["The complete input and output payload.", "Only a pass/fail boolean.", "The provider product name and price."], 0),
        check("What does a circuit breaker protect?", "A dependency and callers from repeated failing work.", "It contains availability and saturation failure, not content error.", ["Output groundedness.", "Schema correctness.", "Trace propagation."], 2),
        check("What makes degradation graceful?", "A safe reduced outcome with explicit limits, entry/exit rules, and owner.", "Silent omission is not graceful.", ["A faster response from any fallback model.", "Retrying until the provider recovers.", "Suppressing the failing feature without telling users."], 1),
        check("What does the failure drill contact?", "Nothing external; it uses deterministic synthetic evidence.", "No provider, credential, or infrastructure action occurs.", ["A free-tier model endpoint.", "A local provider emulator with real SDK credentials.", "A read-only telemetry backend."], 3)
      ],
      sources: evidence(8, 4, [src.evals, src.sre])
    },

    w08d5: {
      week: 8, day: 5, phase: "AI-Specific Observability", title: "Incident response and reliability evidence",
      concepts: ["ai-incident-response", "runbook", "error-budget-decision", "reliability-rollback", "observability-readout"],
      summary: "Close Week 8 with an operable reliability package. Reconstruct an incident across signals, execute a synthetic runbook decision, connect error-budget state to delivery, defend rollback or degradation, and read out cost, latency, quality, and residual risk.",
      sections: [
        ["Declare the incident before debugging", "An incident begins with user consequence, scope, severity model, owner and communication path, not with a favorite query. State which SLO or policy is at risk or breached and what remains unknown. Assign an incident lead, investigation roles and decision log for the exercise. The synthetic scenario restates Day 3's facts: the retrieval index moved from v8 to v9 at 09:12, before the first failure, and rising Kafka age feeds the freshness signal (oldest accepted document 12 minutes against a 10-minute SLO, 40% of the budget left), alongside model retries, cost burn and groundedness failures. Learners must avoid collapsing four signals into 'the model is down.'"],
        ["Build one timeline from many signals", "Use trace IDs, event IDs, service versions and safe business correlation to order deployment/configuration change, traffic, retries, retrieval behavior, evaluation failures, guardrail actions, alerts and operator decisions. Mark observed evidence separately from inference. Logs explain discrete events, traces explain operation paths, metrics show population impact, and evaluations show quality. Missing telemetry is part of the timeline. Never fill a gap with a plausible story merely to make the narrative complete."],
        ["Write a runbook another engineer can use", "Start with symptom and client consequence. List prerequisites and safe observations, then branch by evidence: provider saturation, event backlog, retrieval regression, tool failure, policy shift or telemetry outage. Each action names expected result, stop condition, escalation and recovery verification. Commands remain inert pseudocode. The runbook includes degraded mode and rollback/forward-repair limits. If only the author understands an unstated dependency, handoff is incomplete."],
        ["Use burn rate to choose urgency", "Burn rate expresses how quickly the error budget is being consumed. In the Google SRE workbook's example for a 30-day 99.9% SLO, a page fires at a burn rate of 14.4 over a 1-hour window confirmed by a 5-minute window, which spends 2% of the budget; over this course's 28-day window the same burn spends about 2.1%. Multiwindow rules distinguish fast exhaustion needing active response from slow consumption suited to a ticket. Low traffic can make one failure dominate the observed rate, so pair ratios with counts and user consequence. Cost budget and quality budget may burn independently. The exercise provides synthetic values and asks which action follows from policy; it does not teach one universal page threshold."],
        ["Choose rollback, degrade, or repair", "Rollback is appropriate only when the prior version and data are compatible and the trigger is understood. A retrieval index change may need pointer rollback; an event-state transition may require forward repair; a provider outage may require queue or degrade. Guardrail policy can roll back only under authorized risk acceptance. State the expected user outcome, residual data/replay work, owner and verification signal. 'Revert the commit' is not an incident strategy by itself."],
        ["Run the two-audience readout", "The executive readout leads with affected outcome, duration, current state, budget impact, cost or risk number, decision and follow-up owner. The technical session opens the timeline, representative trace, metrics/logs, evaluation and guardrail signals, runbook branch, rollback or degrade evidence, and instrumentation gap. Both label the scenario synthetic and the limits explicit. The client receives evidence for a reliability decision, not a wall of charts."],
        ["Hand security a measured system", "Week 9 hardens the delivered system. The Week 8 package supplies service boundaries, telemetry data classification, incident paths, guardrail/evaluation controls, owners and unresolved risks. Security remains Week 9's job: threat model, least privilege, governance evidence, audit and remediation are not duplicated here. Close with the debugging-with-traces retrospective and one reliability improvement whose expected signal and owner are named."]
      ],
      optional: [["Optional depth — blameless learning review", "Record contributing conditions, detection and response gaps, successful defenses, corrective actions, owners and verification. Avoid both individual blame and vague 'process failed' language."]],
      drill: { prompt: "After a retrieval-version change, groundedness fails while provider latency stays healthy. The previous index is compatible. What is the best first mitigation?", options: ["Increase model retries", "Roll back the index pointer under the runbook and verify groundedness plus freshness", "Disable groundedness alerts until the new index warms"], answer: 1, feedback: "The evidence points to retrieval, and the compatible pointer rollback has defined verification." },
      visualLede: "Keep the full reliability boundary below in sight during the incident: it is the map the timeline and runbook walk.",
      activities: [
        { "at": 1, "type": "order", "title": "Run the incident in order",
          "intro": "Arrange the Week 8 incident response so evidence leads and authority stays visible.",
          "why": "Declaration precedes debugging, the timeline separates fact from inference, the runbook branch follows evidence, and the readout carries decisions — not charts.",
          "items": [
            { "id": "declare", "label": "Declare: user consequence, scope, severity, owner, SLO at risk or breached", "why": "an incident begins with consequence and ownership, not with a favorite query" },
            { "id": "timeline", "label": "Build one timeline from correlated signals, facts apart from inference", "why": "missing telemetry is part of the timeline; gaps are never filled with plausible stories" },
            { "id": "branch", "label": "Choose the runbook branch the evidence supports", "why": "branches exist for backlog, retrieval regression, provider saturation, policy shift, telemetry outage" },
            { "id": "decide", "label": "Decide rollback, degrade, or forward repair — with verification", "why": "'revert the commit' is not a strategy; compatibility and verification define the choice" },
            { "id": "readout", "label": "Two-audience readout with budget impact and follow-up owner", "why": "the client receives evidence for a reliability decision, not a wall of charts" }
          ],
          "correct": ["declare", "timeline", "branch", "decide", "readout"] },
        { "at": 3, "type": "params", "title": "Burn rate chooses the urgency",
          "intro": "Pair the budget burn rate with traffic volume and pick the response the policy prescribes.",
          "controls": [
            { "key": "burn", "label": "Burn rate", "options": [ { "label": "Fast (≈14× budget rate)", "value": "fast" }, { "label": "Slow (≈1× budget rate)", "value": "slow" } ] },
            { "key": "traffic", "label": "Traffic", "options": [ { "label": "Normal volume", "value": "normal" }, { "label": "Very low volume", "value": "low" } ] }
          ],
          "cases": [
            { "when": { "burn": "fast", "traffic": "normal" }, "out": { "response": "page — active incident response", "reasoning": "at this rate a 28-day budget is gone in about two days, and users are affected now", "caveat": "pair with consequence before acting" }, "note": "Fast exhaustion at real volume is what multiwindow page rules exist for." },
            { "when": { "burn": "fast", "traffic": "low" }, "out": { "response": "verify counts before paging", "reasoning": "one failure can dominate a tiny denominator", "caveat": "pair ratios with raw counts and user consequence" }, "note": "Low traffic can make burn rate scream while almost nobody is affected — counts decide." },
            { "when": { "burn": "slow", "traffic": "normal" }, "out": { "response": "ticket — trend investigation", "reasoning": "budget consumption is real but not urgent", "caveat": "cost and quality budgets may burn independently" }, "note": "Slow consumption suits scheduled work, not a 03:00 page." },
            { "when": { "burn": "slow", "traffic": "low" }, "out": { "response": "ticket with widened window", "reasoning": "neither speed nor volume justifies interruption", "caveat": "watch for the segment an average hides" }, "note": "The exercise teaches which action follows from policy — not one universal threshold." }
          ] }
      ],
      goals: ["Reconstruct an AI incident from correlated evidence.", "Use a runbook and error-budget policy to choose action.", "Defend rollback/degradation and reliability decisions to two audiences."],
      deliverable: "Commit the Week 8 reliability package: incident timeline, representative signal set, SLO/budget state, runbook branch, rollback/degrade evidence, residual risks, and two-audience readout.",
      checks: [
        check("What starts an incident record?", "User consequence, scope, owner, severity, and breached objective or policy.", "Queries follow the operating declaration.", ["The first error log.", "A representative trace.", "The latest deployment commit."], 2),
        check("How are facts separated from hypotheses?", "Timeline entries label observed evidence and inference distinctly.", "A coherent story must not erase uncertainty.", ["Only confirmed facts enter the timeline.", "AI summarizes evidence into one narrative.", "Hypotheses are stored in logs, facts in traces."], 0),
        check("What makes a runbook executable?", "Branches, expected evidence, stop conditions, escalation, and recovery verification.", "Hidden author knowledge is not an operating control.", ["A comprehensive command list.", "One procedure for every failure.", "A dashboard screenshot for each step."], 3),
        check("What does burn rate express?", "The speed at which an error budget is being consumed.", "It connects current failure to time-to-exhaustion.", ["The percentage of requests that failed.", "The number of incidents per window.", "The latency slope after deployment."], 1),
        check("When is rollback defensible?", "When prior artifacts and data are compatible and verification is defined.", "Some failures require degradation or forward repair.", ["Whenever the last change preceded the incident.", "Whenever an error budget is exhausted.", "Whenever the provider is healthy."], 2),
        check("What remains assigned to Week 9?", "Threat modeling, least privilege, governance evidence, audit, and remediation.", "Week 8 delivers reliability rather than duplicating security.", ["SLOs and error budgets.", "Trace and log correlation.", "Incident runbooks."], 0)
      ],
      sources: evidence(8, 5, [src.incident, src.burn, src.slo])
    }
  };

  var teamEvidence = {
    w08d1: ["SRE-08-01 signal and SLO register", "Reliability owner", "The inherited synthetic Morrowfield payments path has latency, correctness or quality, cost, population, window, threshold, budget action, and service owner.", "A teammate recomputes the synthetic SLI and reaches the recorded budget action."],
    w08d2: ["SRE-08-02 telemetry and drift contract", "Telemetry owner", "Trace, metric, log, evaluation, drift, privacy, version, retention, and backend-portability rows each name evidence and owner.", "A reviewer reconstructs one operation without prompt, payment, credential, or client payload."],
    w08d3: ["SRE-08-03 correlation and alert record", "Incident evidence owner", "HTTP, Kafka, agent, retrieval, model, tool, guardrail, and safe business correlation produce one causal chain and owned alert.", "A teammate traces the synthetic bad answer from symptom to changed retrieval evidence."],
    w08d4: ["SRE-08-04 reliability-control ADR", "Reliability control owner", "Retry, circuit, guardrail, evaluation, degrade, and recovery rules name trigger, expected signal, stop condition, owner, and rollback.", "A peer runs one synthetic failure through the selected control and verifies the user outcome."],
    w08d5: ["SRE-08-05 on-call and reliability package", "On-call owner", "Timeline, SLO/budget state, runbook branch, rollback/degrade decision, residual risk, and two-audience readout point to one evidence set.", "A non-author follows the runbook to choose and verify the synthetic response." ]
  };
  Object.keys(teamEvidence).forEach(function (id) {
    var record = teamEvidence[id];
    lessons[id].teamEvidence = { artifact: record[0], owner: record[1], acceptance: record[2], review: record[3] };
  });
  return lessons;
});
