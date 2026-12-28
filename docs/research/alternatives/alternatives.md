# Alternatives: the tools on next/alternatives.html

version-stamps: product facts read 2026-12-24 from each maker's own pages; weekly passages read 2026-06-28 (Weeks 1 to 4, 8, 9) and 2026-10-14 (Weeks 5 to 7), not rechecked

`alternatives.json` holds eight technologies, their products, seven client needs, and a score with a reason for every pair. Each fact in it carries its own link and the date it was read. `weeks.json` holds each week's task, choices and links. `next/tools/build-alternatives.cjs` writes both into the page. Change a claim here first, with a source and a date. `tests/next-alternatives.test.cjs` holds the scores, the corrected facts and the weekly tasks a second time, so change them there too.

A line read on another day than the block it sits in is `{ "text", "url", "read" }`, and the page prints its link and date beside it. With no `read` it prints "Date not recorded". Never guess one.

Scores: 2 meets the need, 1 partly, 0 doesn't, `null` not checked yet. A `null` adds nothing and the page says so. A product that misses a picked need ranks below every product that misses fewer.

Each need is scored alone, on the best way to run the product for that need. pgvector meets "AWS runs it" on Amazon RDS and "Works offline" on a Postgres the client installs, and no one set-up does both. The page says to check that whenever the picks can call for two set-ups. No score stands for a combined set-up.

The course's own tool comes first in each list, and wins a tie: LangGraph (Weeks 3 and 4), LangSmith (Week 4), pgvector (Week 2), Amazon Bedrock (Weeks 1 and 2), Neo4j (Week 5), Apache Kafka (Week 6), Terraform (Week 7) and Amazon Bedrock Guardrails (Week 1).

## Claims (each MUST carry a source)

These replace what the old Alternative research page said. Where the two disagreed, the later date won. Every source below was read 2026-12-24 unless it says otherwise.

| Old page | Now | Source |
| --- | --- | --- |
| Chroma Cloud is a paid tier to grow into | Closed. Its notice set writes to stop December 7, 2026 and reads December 22 | `alternatives.json`, Chroma |
| Week 9 builds on LLM Guard | Archived 2026-07-09, read-only. Removed from the choices and the task, and named as a warning | https://github.com/protectai/llm-guard, verified 2026-08-06 in `docs/research/w09/archive-week8-security/w08d3.md` |
| Opus 4.8 at $5 and $25, Sonnet 4.6 at $3 and $15, Haiku 4.5 | Fable 5.2, Opus 5.6 ($4 and $20), Sonnet 5.6 ($2 and $10), Haiku 5.5 | `alternatives.json`, Claude API (direct) |
| Pinecone keeps vectors in its own cloud | It can also run inside the client's AWS, Google Cloud or Azure account | `alternatives.json`, Pinecone |
| Pinecone has a proprietary API | Whether its code is open is not checked. Its pages sell it as a service and we found no open code, which doesn't settle it | `alternatives.json`, Pinecone |
| Phoenix is open source | Elastic License 2.0, which is not on the Open Source Initiative's list | `alternatives.json`, Arize Phoenix |
| Bedrock keeps data in the client's account | For Opus 5.6 and Fable, AWS keeps prompts and answers for up to 30 days unless the account is approved for none | `alternatives.json`, Amazon Bedrock |
| Vertex AI | The Gemini platform. The old address leads there | `alternatives.json`, Google Cloud Gemini platform |
| Running Langfuse means Postgres and ClickHouse | It also needs Redis or Valkey, and S3-style storage | `alternatives.json`, Langfuse |
| Apache AGE suits any client on Postgres | Only a client who runs Postgres. Amazon RDS and Google Cloud SQL don't list it | `alternatives.json`, Apache AGE |
| Memgraph and Neo4j compared with no licence | Memgraph Community uses the Business Source License. Neo4j Community uses GPL v3 | `alternatives.json`, both |
| Google's Infrastructure Manager is a rival to Terraform | It runs Terraform files | `alternatives.json`, Terraform |
| Guardrails AI has a hosted platform | Its hosted checks are ending. The planned cut-off was August 25, 2026 | `alternatives.json`, Guardrails AI |
| Week 4, Day 4 covers Neo4j and Cypher | Week 5 teaches them | `next/w04d4.html`, `next/data.js` |

## Not checked yet

The page says "Not checked yet" for each of these.

- Which GPT and Gemini models are current, and their prices.
- Today's prices for open models on Groq, Together and Fireworks. The page keeps the June 28, 2026 prices with that date.
- MLflow run by Google, OpenSearch run by Google, whether Pinecone's database code is public, who sells hosted OpenTofu, and whether Model Armor checks answers against sources.
- Fourteen scores, each `null` in `alternatives.json`.

These weekly passages keep their June 28, 2026 meaning and date, and nobody has read their sources again: OpenAI's public service running in a single region by default, Open Policy Agent as a Graduated CNCF project, and OpenTelemetry's naming for AI calls being promoted to a dedicated standard. On December 2, 2026 the repository for that naming still said Development (`docs/research/w08/w08-lesson-fixes-2026-12-02.md`), and the page says so beside it.

## Left out

- GitHub star counts, commit dates and version numbers from June (Langfuse, Phoenix, NeMo Guardrails, pgvector). They were out of date and decided nothing.
- Prices from June where a December price exists.

## Sources

Every link is in `alternatives.json` (per fact) and `weeks.json` (per week), beside the claim it supports.
