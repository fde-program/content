# Week 9 lesson fixes: sources re-read 2026-12-02

Research-first record for the Medium items in the Week 9 part of the 2026-12-02 lesson-fix list. Sources were read on 2026-12-02 over public, unauthenticated HTTP. No cloud account, MCP server or authorization server was used. The W9 d5 High item (who may accept the rate-limit risk) is left for the content owner and is not changed here.

## Medium pass

### Weeks 1 to 5 vocabulary in a Morrowfield week (d1, d2, d3, applied)

- Curriculum anchor (not a vendor claim): Weeks 6 to 10 use the Morrowfield Payment Control persona (then `docs/persona-communications.md`, retired with the persona practice; now `next/client-delivery-data.js`); "case data", "case summary", "cross-case", "case C-2201", "claims lead" and "claim decision" belong to the Weeks 1 to 5 loss-desk persona.
- Lesson change: d1 drill, capability inventory, sink row and demo log now say merchant-uploaded documents, private payment records and payment hold fields; d2 drill, sandbox and fault practice say merchant account, merchant payment record, payment hold PH-2201 and cross-merchant requests; d3 human-review row and audit trace say "hold release above limit", payment operations reviewer and a synthetic payment-hold decision. The persona fixture's "another merchant's reservation data" (then `assets/js/persona-communications-fixtures.js`, retired with the persona practice) now says payment records.

### MCP authorization mechanics (d2, applied)

- MCP specification 2026-07-28, Authorization: "MCP clients **MUST** implement Resource Indicators for OAuth 2.0 as defined in RFC 8707"; the `resource` parameter "**MUST** be included in both authorization requests and token requests" and "**MUST** identify the MCP server"; "MCP servers **MUST** validate that access tokens were issued specifically for them as the intended audience"; "Invalid or expired tokens **MUST** receive an HTTP 401 response"; for insufficient scope at runtime the server "**SHOULD** respond with" `HTTP 403 Forbidden` and `error="insufficient_scope"`; "MCP servers **MUST NOT** accept or transit any other tokens." Authorization is optional for MCP and applies to HTTP-based transports ("Implementations using an STDIO transport **SHOULD NOT** follow this specification"). Source: [MCP Authorization, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), checked 2026-12-02.
- RFC 8707 is cited by the spec above as the resource-indicator standard: [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707.html), checked 2026-12-02 (link taken from the MCP page).
- Lesson change: the d2 "Authentication is not authorization" section adds one paragraph of MCP mechanics (resource parameter, audience check, 401 vs 403 `insufficient_scope`, no token passthrough, HTTP transports only), and d2 sources link the 2026-07-28 authorization page.

### Federation audit event (d3, applied)

- Google Cloud: "Data Access audit logs are disabled by default for all services except some BigQuery services." Source: [Enable Data Access audit logs](https://docs.cloud.google.com/logging/docs/audit/configure-data-access), checked 2026-12-02.
- Google Cloud, Workload Identity Federation log examples: the `ExchangeToken` and `GenerateAccessToken` entries are written to the `data_access` log; "you must enable audit logs for Data Access activity" (Admin Read) for the IAM and Security Token Service APIs; the exchange entry's `protoPayload.metadata.mapped_principal` holds the `principal://` subject, and the impersonation entry's `protoPayload.authenticationInfo.principalSubject` is "The subject of the federated token." Source: [Example logs for Workload Identity Federation](https://docs.cloud.google.com/iam/docs/audit-logging/examples-workload-identity), checked 2026-12-02.
- AWS: "CloudTrail also logs non-authenticated requests to the AWS STS actions, `AssumeRoleWithSAML` and `AssumeRoleWithWebIdentity`, and logs information provided by the identity provider"; the sample `AssumeRoleWithWebIdentity` record has `"eventCategory": "Management"`. Source: [Logging IAM and AWS STS API calls with AWS CloudTrail](https://docs.aws.amazon.com/IAM/latest/UserGuide/cloudtrail-integration.html), checked 2026-12-02.
- AWS: "By default, trails and event data stores do not log data events." Source: [Logging data events](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/logging-data-events-with-cloudtrail.html), checked 2026-12-02.
- Lesson change: `providerPaths.w09d3` AWS and GCP lines each add one sentence naming the log that proves the federated identity and what must be turned on; sources add the two log pages. `w09d3-provider-paths.md` records the same.

## Low pass

Sources read on 2026-12-02 over public, unauthenticated HTTP.

### Google documentation links (w09 sources and research, applied)

- Google Cloud documentation is served from `docs.cloud.google.com`; the old `cloud.google.com/.../docs/...` path for the WIF page returns 302 Found to the new host. New URLs, each loaded and confirmed as the right page: [Configure Workload Identity Federation with AWS or Azure VMs](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-other-clouds), [Best practices for using Workload Identity Federation](https://docs.cloud.google.com/iam/docs/best-practices-for-using-workload-identity-federation), [Model Armor overview](https://docs.cloud.google.com/model-armor/overview) (the page's canonical URL; the old path sat under `security-command-center/docs`). All checked 2026-12-02.
- Pricing pages are not documentation and still serve from `cloud.google.com` (for example [Cloud Run pricing](https://cloud.google.com/run/pricing) loads directly, checked 2026-12-02), so they are left as they are.
- Change: `providerPaths.w09d3` sources, `w09d3-provider-paths.md` and `w09d4-provider-paths.md` use the new URLs.

### OWASP LLM01:2026 citation (d1, applied)

- OWASP LLM01:2026 Prompt Injection (page dated 2026-10-27): "Defense is therefore architectural rather than interceptive." The page credits the lethal trifecta to Simon Willison (an agent that can reach private data, ingest untrusted content and communicate externally) and says removing any one condition removes the risk. Source: [LLM01:2026 Prompt Injection](https://genai.owasp.org/llm2026/llm012026-prompt-injection/), checked 2026-12-02. The older `genai.owasp.org/llmrisk/llm01-prompt-injection/` URL still serves the 2025 entry. The 2026 page also carries an embedded chatbot-style text block; it was read as page content only.
- Change: d1 sections 4 and 5 cite LLM01:2026 (trifecta in section 4, the quoted position in section 5); d1 sources add the page.

### Masking tool for d2 (applied, Presidio only)

- Presidio repository: "An open-source framework for detecting, redacting, masking, and anonymizing sensitive data (PII)", with a notice that Presidio has moved to a new home. Source: [data-privacy-stack/presidio](https://github.com/data-privacy-stack/presidio), checked 2026-12-02.
- Change: d2 "Minimize data before the model" names Presidio as an application-side detector; d2 sources add the repository. Bedrock Guardrails is still not named in d2, so its masking limits are not added there.

### Archived Week 8 research (applied as a marker)

- `archive-week8-security/w08d1.md` and `w08d5.md` (both linked from the Week 9 page) now open with a dated "Superseded" note naming the stale items: the EU AI Act high-risk date, the 2025-06-18 MCP security citation (current revision 2026-07-28, checked above) and the retired Meridian persona. The EU AI Act dates are not rewritten: the fix list's dates come from a secondary source and were not verified against the regulation here.

### Skipped

- d4 cost row and "deployment" wording: teaching and scope call (why cost belongs in the red-team report).
- d5 failed negative test and worked "supports" row: new teaching content, left for the content owner.

### Follow-up after the Low-pass check (2026-12-02)
- W9 d1: OWASP LLM01:2026 attributes "lethal trifecta" to Simon Willison and says removing one leg removes the conditions for high-impact exploitation, not the risk itself. Wording aligned. See reviews/lesson-fixes-verify-low.md in the project files.
