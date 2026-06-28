# Production AI Website Builder — Architecture & Design

> Design document for a commercial AI website builder that assembles websites from a large, GitHub-hosted React component library. Comparable in ambition to v0, Lovable, Bolt.new, and Replit AI.

---

## 0. Framing decision: assemble components vs. generate code

Before any architecture, the single most important decision: **does the AI assemble pre-built components, or does it generate code?** The prompt assumes assembly. That choice has consequences, so it must be made consciously.

| Dimension | Registry assembly (assume components) | Code generation (v0 / Bolt / Lovable) |
|---|---|---|
| Output | A validated component tree (JSON), rendered by a fixed renderer | JSX/TSX + Tailwind, compiled and run |
| Safety / determinism | High — output is data, constrained to a known set | Lower — arbitrary code, needs sandboxing |
| Design consistency | Guaranteed (only library components appear) | Best-effort (model can drift off-system) |
| Flexibility | Bounded by what components exist | Near-unbounded |
| Scaling to 1000s of components | Hard — retrieval problem (this doc) | Easier — only the *relevant* design-system snippets need to be in context |
| What it resembles | Framer AI, Webflow AI, no-code builders | v0, Bolt, Lovable, Replit AI |

**Recommendation:** a **hybrid**. Use registry assembly for *structure* (which sections, which components, in what order, with what props) and constrained **code generation** for the *last-mile* (custom copy, one-off variants, glue, theming). This gives the determinism and design-system fidelity of assembly with an escape hatch for the long tail that pure assembly can never cover. The rest of this document designs the assembly-first system the prompt asks for, and notes where the code-gen escape hatch attaches.

The continuity worth stating up front: **this is the same pattern as the small LifeSG builder in this repo** (LLM emits a validated component tree, a renderer maps it to real components). Everything below is what changes when the component count goes from ~10 (fits in the prompt) to thousands (does not).

---

## 1. High-Level Architecture

```mermaid
flowchart TD
    U[User] --> FE[Frontend SPA / editor]
    FE -->|REST + SSE/WebSocket| GW[API Gateway / BFF]
    GW --> ORCH[AI Orchestrator - LangGraph]

    subgraph AI[AI Services]
        ORCH --> PLAN[Planner / Intent]
        ORCH --> RET[Retriever]
        ORCH --> LAY[Layout Designer]
        ORCH --> GEN[Code/Props Generator]
        ORCH --> VAL[Validator + a11y/SEO]
    end

    RET --> VDB[(Vector DB - pgvector/Qdrant)]
    RET --> REG[(Component Registry - Postgres)]
    VDB --- REG

    subgraph INGEST[Indexing pipeline - async]
        GH[GitHub repos] -->|webhook / nightly| WORK[Indexer workers - queue]
        WORK --> META[Metadata extractor]
        META --> EMB[Embedding service]
        EMB --> VDB
        META --> REG
        WORK --> SHOT[Screenshot/Storybook renderer]
        SHOT --> OBJ[(Object storage)]
    end

    GEN --> BUILD[Website Generator / assembler]
    BUILD --> PREV[Preview service - sandbox]
    BUILD --> PROJDB[(Project DB)]
    PREV --> FE
    BUILD --> DEPLOY[Deployment - Vercel/Netlify/containers]

    GW --> CACHE[(Redis cache)]
    ORCH --> CACHE
```

**Component-by-component:**

- **Frontend (editor SPA).** Prompt input, live preview, section-level inline editing, theme controls, version history. Talks to the backend over REST for commands and SSE/WebSocket for streaming generation progress (the "thinking steps").
- **API Gateway / BFF.** AuthN/Z, rate limiting, request shaping, multi-tenant routing. Keeps the model layer off the public internet and centralizes quotas/cost controls.
- **AI Orchestrator.** A stateful graph (LangGraph or equivalent) that runs the pipeline in §2/§3. Owns retries, fallbacks, streaming, and checkpointing.
- **Component Registry (Postgres).** The source of truth for component metadata: name, library, version, props schema, slots, tags, example usages, screenshot URLs. Relational because you need joins, filters, and versioning, not just vectors.
- **Vector DB (pgvector or Qdrant/Weaviate).** Stores embeddings for semantic retrieval of components. Co-located logically with the registry (a `component_id` foreign key) so retrieval returns rich metadata, not just vectors.
- **Indexing pipeline (async).** Watches GitHub, extracts metadata, renders screenshots/Storybook, generates embeddings, upserts to registry + vector DB. Decoupled from the request path so indexing never blocks generation.
- **Website Generator / assembler.** Turns the validated component tree + theme into a deployable project (file tree, imports, props wired, code-gen escape hatches resolved).
- **Preview service.** Renders the project in an isolated sandbox (container or serverless) and streams it to the editor.
- **Deployment.** Pushes the generated project to a host (Vercel/Netlify) or a managed container.
- **Caches (Redis + CDN).** Embedding cache, prompt/LLM cache, generated-code cache, preview cache (§11).

**Why this shape:** the request path (user → generate → preview) is kept short and stateless-ish, while the heavy, slow, bursty work (indexing, screenshots, embeddings) is pushed to async workers. That separation is what makes it both *fast* (for users) and *cost-efficient* (batch the expensive work).

---

## 2. End-to-End Workflow

```mermaid
flowchart LR
    P[User prompt] --> IA[Intent analysis]
    IA --> WP[Website plan - sitemap]
    WP --> SP[Section plan - per page]
    SP --> CR[Component retrieval - RAG per section]
    CR --> RK[Ranking + selection]
    CR --> CV[Component validation - props fit]
    CV --> LG[Layout generation - tree + props]
    LG --> CG[Code generation - last mile]
    CG --> PV[Preview]
    PV --> ED[User editing]
    ED --> DP[Deployment]
```

1. **Intent analysis** — classify the request (page type, industry, tone, audience), extract entities (brand, product, sections implied), and produce a structured brief. Cheap model. Also the safety guardrail.
2. **Website planning** — decide the *sitemap*: which pages exist (landing, pricing, about, blog). For a one-page site this is trivial; the stage still exists so multi-page is a config change, not a rewrite.
3. **Section planning** — per page, decide the ordered list of *sections* (hero, social proof, features, pricing, FAQ, CTA, footer) with a one-line intent for each. This is the unit of retrieval and generation — small enough to keep context tight, semantically meaningful enough to retrieve good components.
4. **Component retrieval** — for each section, run semantic search against the vector DB to get candidate components (e.g. top-20 "hero" components). This is the stage that *only exists because of scale*.
5. **Ranking** — re-rank candidates by relevance, quality, popularity, theme/version compatibility, and accessibility score. Pick the best 1–3 per slot.
6. **Component validation** — confirm the chosen component's props schema can be satisfied by the section's data; reject/replace components whose required props can't be filled.
7. **Layout generation** — produce the validated component tree for the section: which component, nested structure, and props populated with real copy.
8. **Code generation (last mile)** — emit the actual project code: imports, the tree rendered, plus any code-gen escape hatches for custom variants/copy. Constrained, not free-form.
9. **Preview** — render in a sandbox, stream to the editor.
10. **User editing** — targeted edits (§8) without full regeneration.
11. **Deployment** — build and ship.

Each stage narrows scope (whole site → page → section → component → props → code), which is what keeps prompts small, costs down, and quality up.

---

## 3. AI Pipeline — agents vs. orchestrated workflow

**Recommendation: one orchestrated *workflow* (a state graph) with specialized *nodes*, not a swarm of autonomous agents.** Call them agents if you like, but they should be deterministic steps in a graph, not free-roaming actors deciding their own control flow.

```mermaid
flowchart TD
    START --> INTENT[Intent Analyzer]
    INTENT -->|unsafe| STOP[Reject]
    INTENT --> PLANNER[Planner - sitemap + sections]
    PLANNER --> RETR[Retriever - per section]
    RETR --> LAYOUT[Layout Designer - tree + props]
    LAYOUT --> VALID{Validator}
    VALID -->|invalid| FIX[Component Fixer]
    FIX --> VALID
    VALID -->|valid| ENRICH[a11y + SEO passes]
    ENRICH --> CODE[Code Generator]
    CODE --> DONE[Assemble + Preview]
```

**Why a workflow, not autonomous agents:**

- **Determinism & debuggability.** Website generation is a pipeline with a known shape. Autonomous multi-agent systems shine when the path is unknown; here it is known. A graph gives you reproducibility, per-stage tracing, and bounded cost. Multi-agent "let them figure it out" loops explode token spend and latency unpredictably — unacceptable for a commercial product with margins.
- **Right-sized models per node.** Intent/validation use cheap models; layout/code use stronger ones. A graph lets you bind a model per node (huge cost lever).
- **Isolation of failure.** If layout fails validation, only the **Fixer → Validator** loop runs again (capped retries), not the whole pipeline.

**Which of the listed "agents" are real nodes vs. just passes:**

- Real graph nodes: **Intent Analyzer, Planner, Retriever, Layout Designer, Validator, Component Fixer, Code Generator.**
- **Accessibility Checker & SEO Optimizer**: not LLM agents — mostly **deterministic tools** (axe-core for a11y, metadata/heading-structure linters for SEO) wrapped as a node. Use an LLM only to *fix* flagged issues, not to *detect* them. Detection by code is cheaper and more reliable.
- **Deployment Assistant**: a tool/integration, not an agent — it calls the host's API. An LLM only helps interpret build errors.

**Parallelism:** sections within a page are independent → **scatter-gather** (fan out retrieval+layout per section, gather into the page). This is the main latency win for large pages.

---

## 4. Component Library Strategy

**Organize** components in a monorepo (or a small set of repos) with one directory per component, each carrying: source, stories, tests, and a metadata file. The directory *is* the unit of indexing.

**Metadata: auto-generated first, human-augmented second.** Manual-only does not scale to thousands and rots immediately. Generate the base automatically, let authors override:

- **Props** — extract automatically from TypeScript types / PropTypes via the compiler API (`react-docgen-typescript`). Never hand-write prop docs; they drift from code.
- **Description & tags** — auto-draft with an LLM from the source + stories, then allow a human one-line override. Tags (`hero`, `pricing`, `dark`, `saas`, `cta`) drive filterable retrieval.
- **Examples** — use **Storybook stories as the canonical examples.** Stories already encode realistic prop combinations; reuse them as retrieval text *and* as preview fixtures. This is the highest-leverage decision in the whole library strategy.
- **Screenshots** — generate automatically by rendering each story (Storybook test-runner / Playwright) to an image in CI. Store in object storage; reference the URL in metadata. Used for the visual editor and (optionally) multimodal embeddings.
- **Versioning** — semver per component, surfaced as a registry column. Index every published version but mark one **active** per major; retrieval defaults to active, generation pins exact versions so a project is reproducible.

**Storybook: yes, as infrastructure** — not for humans to browse, but as the machine-readable source of examples, screenshots, and prop fixtures. It pays for itself three times (docs, embeddings text, preview fixtures).

---

## 5. Retrieval Strategy (RAG)

The core scaling mechanism. You cannot put thousands of components in a prompt, so you retrieve a small, relevant set per section.

**What to embed — embed a *composed document* per component, not one field:**

```
[name] + [one-line description] + [tags] + [prop names + types] + [story/example titles] + [intent keywords]
```

- **Strong signal:** name, description, tags, intent keywords, example titles. These describe *what the component is for*.
- **Weak/noisy signal:** raw source code and rendered HTML — they bloat the embedding with implementation detail and hurt relevance. Keep source for the generator's context, **not** for the retrieval embedding.
- **Screenshots:** optionally add a **separate multimodal embedding** for visual similarity ("find components that look like this"), stored as a second vector. Don't merge it into the text vector.

So: **two vectors per component** (text, optional image) + rich relational metadata for filtering.

**Search = hybrid, two-stage:**

1. **Filter** (cheap, in Postgres): by section type tag, library, theme compatibility, active version, framework. Narrows thousands → hundreds.
2. **Semantic + keyword (hybrid)**: vector similarity blended with BM25/keyword (catches exact prop or library names embeddings miss). Returns top-K (≈ **20**) candidates.
3. **Re-rank** (§5 ranking): a cross-encoder or an LLM-light scorer over the 20 → keep **top 3–5** per slot.

**How many to retrieve:** retrieve ~20 per slot for recall, present ~3–5 to the layout model for precision and token economy. Retrieving too many poisons the generator's context and raises cost; too few misses good fits.

**Ranking signals:** semantic score × quality score (tests/lint/a11y pass) × popularity (usage count) × version freshness × theme compatibility. Weight quality and compatibility heavily — a perfectly-matching component the project can't actually theme is useless.

---

## 6. Prompt Engineering (per stage, and *why*)

Each prompt is small and single-purpose — that is the cost and reliability strategy.

- **Intent prompt** — "Classify and extract a structured brief from this request." *Why:* turns fuzzy language into typed fields that every downstream stage can rely on, and gates safety. Output: strict JSON.
- **Planner prompt** — "Given the brief, produce the sitemap and, per page, an ordered list of sections with a one-line intent each." *Why:* fixes global structure once so sections can be generated independently and in parallel.
- **Retriever prompt** — usually **not an LLM call**; the section intent *is* the query. An LLM is only used to expand a terse intent into richer query text when recall is poor. *Why:* retrieval is a search problem; spending tokens to "decide" what to search wastes money.
- **Layout/Generator prompt** — "Here are the section intent, its data, and these N candidate components *with their prop schemas*. Choose components and emit a validated component tree with props filled from the data." *Why:* this is where retrieval meets generation; giving exact prop schemas is what makes the props correct. Constrained to structured output (§ strict mode).
- **Validator prompt** — usually **not an LLM call**; it's schema validation + a11y/SEO linters. *Why:* deterministic checks are cheaper and more trustworthy than asking a model "is this valid?".
- **Refinement / Fixer prompt** — "Here is the tree, the validation errors, and the relevant prop schemas. Fix only these errors." *Why:* targeted, bounded correction (the reflection loop) instead of regenerating from scratch.

Cross-cutting prompt rules: inject only the **retrieved** components (never the whole library), pass **prop schemas** not prose, demand **structured output**, and keep a **system prompt per node** rather than one mega-prompt.

---

## 7. Generation Strategy

**Generate section by section, not page-at-once or site-at-once.**

- **Section-by-section** keeps each prompt small (one section's intent + ~5 components), enables **parallel** generation (scatter-gather), localizes failures, and streams partial previews to the user fast.
- **Page-at-once** blows the context budget once a page has many sections and many candidate components, and makes one bad section fail the whole page.
- **Site-at-once** is strictly worse — unboundable context, no streaming, catastrophic failure modes.

**Context preservation across sections:** maintain a small, shared **page context object** — theme tokens, brand/voice, already-used components, global data (product name, CTA) — and inject *that summary* (not prior full outputs) into each section's prompt. This keeps coherence without re-sending everything (token discipline).

**Large websites:** a page is a bounded unit; scale by running more pages through the same per-section pipeline, in parallel, with the sitemap as the join. Nothing in the hot path grows unbounded.

---

## 8. Editing Workflow

The product lives or dies on **fast, local edits.** Never regenerate the whole site for "make the hero bigger."

**Model the project as an addressable tree** (every section/component node has a stable id). Edits are **operations on nodes**, not re-prompts of the page:

```mermaid
flowchart LR
    E[User edit request] --> CL[Classify edit]
    CL -->|prop tweak| OP1[Patch node props - no LLM if deterministic]
    CL -->|swap component| OP2[Re-retrieve for that one slot]
    CL -->|reorder| OP3[Move node in tree]
    CL -->|theme| OP4[Update theme tokens - global, no re-gen]
    OP1 & OP2 & OP3 & OP4 --> RV[Re-validate changed subtree]
    RV --> PV[Re-render only affected nodes]
```

- **"Make the hero bigger"** → prop/variant patch on the hero node. Often no LLM needed; an LLM only maps the phrase to a prop change.
- **"Change the theme"** → update **theme tokens** (colors/spacing/typography) globally; components re-style automatically. No regeneration — this is the payoff of design-token theming.
- **"Replace pricing"** → re-retrieve + regenerate **only the pricing section**; splice into the tree.
- **"Move testimonials"** → reorder nodes; pure tree operation.

Keep an **operation log** for undo/redo and version history. Edits are diffs against the tree, which makes them cheap, reversible, and auditable.

---

## 9. Data Models (schemas, described — not code)

- **Component (registry):** `id, name, library_id, version, description, tags[], framework, props_schema (JSON), slots[], example_ids[], screenshot_url, quality_score, popularity, status(active/deprecated), source_ref(repo+commit+path), created_at`.
- **Embedding record:** `id, component_id (FK), version, vector(text), vector_image?, embedding_model, source_hash, created_at`. `source_hash` lets you skip re-embedding unchanged components.
- **Project:** `id, owner_id, name, sitemap, theme_id, status, created/updated`.
- **Page:** `id, project_id, path, title, section_order[]`.
- **Section:** `id, page_id, type, intent, component_tree (JSON of nodes), data, order`.
- **Node (inside tree):** `node_id, component_id, version, props, children[]` — the addressable unit edits target.
- **Theme:** `id, tokens (colors, spacing, typography, radius), library_id`.
- **Asset:** `id, project_id, type(image/font), url, meta`.
- **Generated file:** `id, project_id, path, content_ref(object storage), hash` — the materialized project.
- **Library:** `id, name, repo_url, framework, default_branch, index_status`.

Relational store (Postgres) for everything except the vectors; vectors in pgvector (same DB at first) or a dedicated vector DB at scale. Keep `component_id` as the join key everywhere so retrieval always returns full metadata.

---

## 10. GitHub Integration

**Sync = webhook-driven incremental, with a nightly reconciler.**

```mermaid
flowchart LR
    PUSH[GitHub push / release webhook] --> Q[Index queue]
    NIGHTLY[Nightly full reconcile] --> Q
    Q --> DIFF[Diff changed component dirs]
    DIFF --> XTRACT[Extract props + stories + meta]
    XTRACT --> SHOT[Render screenshots]
    XTRACT --> HASH{source_hash changed?}
    HASH -->|yes| EMB[Re-embed]
    HASH -->|no| SKIP[Skip embedding]
    EMB --> UP[Upsert registry + vectors]
    SKIP --> UP
```

- **On push/release (webhook):** index only the **changed component directories** — fast, near-real-time availability of new components.
- **Nightly reconcile:** full pass to catch missed webhooks, deletions, and drift. Belt-and-suspenders.
- **Not on every push of everything:** re-indexing the whole repo per push is wasteful; diff to the touched dirs.
- **New components become available automatically** once indexed: the indexer upserts metadata + embeddings, and the next retrieval naturally includes them. No code change, no redeploy — extensibility by data, not by build.
- **Idempotency via `source_hash`** (hash of the component's source+meta): unchanged components skip re-embedding (the biggest cost lever in indexing).

---

## 11. Performance & Caching

Latency is dominated by LLM calls and preview builds; cache aggressively at every layer.

- **Embedding cache** — keyed by `source_hash`; never re-embed unchanged components. Also cache *query* embeddings for repeated section intents.
- **Prompt/LLM cache** — semantic cache on (stage, normalized inputs). Identical intent + identical candidate set → reuse the prior layout. Use providers' native prompt caching for the static system-prompt prefix (cheap tokens).
- **Retrieval cache** — cache top-K results per (section type + intent embedding) for a TTL.
- **Generated-code cache** — content-addressed by the validated tree hash; identical trees produce identical code.
- **Preview cache** — cache rendered section bundles; re-render only changed subtrees (ties into §8).
- **CDN** — screenshots, static assets, deployed sites.

**Latency tactics:** stream tokens and stage events to the UI (perceived speed); scatter-gather sections in parallel; pre-warm preview sandboxes; keep the model-per-node small where quality allows; do retrieval filtering in SQL before vectors.

---

## 12. Cost Optimization

- **Model tiering** — cheap model for intent/validation/fixes, premium only for layout/code. The dominant lever.
- **Retrieve-then-prompt** — never put the library in context; only ~5 components per section. Keeps prompts an order of magnitude smaller.
- **Pass schemas, not prose** — prop schemas are compact and precise vs. long natural-language descriptions.
- **Structured outputs** — fewer retries (constrained decoding gets it right the first time more often), and no wasted tokens on markdown/explanations.
- **Caching everywhere** (§11) — embedding, prompt, retrieval, code caches each remove whole LLM/embedding calls.
- **Re-embed only on `source_hash` change** — indexing cost scales with *changes*, not catalog size.
- **Token-budget the context** — hard cap per stage; if candidates exceed budget, drop lowest-ranked rather than truncating mid-item.
- **Batch** indexing/embeddings off-peak; use batch APIs where latency-insensitive.

---

## 13. Future Features (designed-for, not bolted-on)

The architecture extends cleanly because the variable parts are **data and adapters**, not core code:

- **Multiple component libraries / design systems** — `library_id` is already a first-class dimension; retrieval filters by it. Add a library = index a repo.
- **Private GitHub repos** — per-tenant GitHub App installation tokens; index into tenant-scoped registry partitions.
- **Figma import** — a front-end *ingestion adapter* that maps Figma frames → section intents + theme tokens, then enters the same pipeline at the planning stage.
- **Tailwind / shadcn** — these are component libraries like any other; index them. shadcn (copy-in components) fits assembly especially well.
- **Vue / Angular / Next.js / React Native** — `framework` is a metadata field and a retrieval filter; the **Code Generator** is the only framework-specific node — implement it per target behind a common interface. The planner/retriever/validator stay shared.
- **White-label builders** — multi-tenant theming + custom domains; the project/theme models already support it.
- **Plugin system** — expose pipeline nodes and the registry behind stable interfaces so third parties can add retrievers, validators (e.g. brand-compliance), or deploy targets. The graph is the extension surface.

The throughline: **new capability = new data (a library) or a new adapter (a framework code-gen / ingestion source), never a core rewrite.**

---

## 14. Recommended Technology Stack

| Concern | Recommendation | Why |
|---|---|---|
| Frontend | React + Next.js, TypeScript | Ecosystem, SSR for the marketing surface, matches output framework |
| Editor preview | Sandboxed iframe + a build service (esbuild/Vite, or WebContainers for in-browser) | Fast, isolated preview |
| Backend | Node.js (NestJS) or Python (FastAPI) | TS keeps one language end-to-end; Python if ML-heavy |
| Orchestration | LangGraph (or a typed state-machine lib) | Deterministic graph, checkpointing, streaming |
| AuthN/Z | Auth0 / Clerk / WorkOS (enterprise SSO) | Don't build auth; multi-tenant + SSO out of the box |
| Primary DB | PostgreSQL | Relational metadata, versions, projects, joins |
| Vector DB | pgvector to start → Qdrant/Weaviate at scale | Start simple (one DB); migrate when vector load demands it |
| Queue | SQS / BullMQ (Redis) / Temporal | Async indexing, scatter-gather, durable workflows (Temporal for long-running) |
| Cache | Redis | Embedding/prompt/retrieval/code caches |
| Object storage | S3 / R2 | Screenshots, assets, generated files |
| GitHub sync | GitHub App + webhooks | Per-tenant tokens, push events |
| Storybook | Storybook + test-runner/Playwright | Examples, screenshots, prop fixtures |
| LLMs | A tiered set behind a router (a frontier model for layout/code, a small fast model for intent/validation) | Cost/quality per node; avoid vendor lock via a routing layer |
| Embeddings | A strong text embedding model + optional multimodal (CLIP-class) for screenshots | Two-vector strategy (§5) |
| Deployment (user sites) | Vercel / Netlify / Cloudflare Pages; managed containers for custom | Push-button hosting + custom domains |
| Deployment (platform) | Containers on a managed orchestrator (ECS/Fargate or k8s) | Scale workers independently from API |
| Monitoring | OpenTelemetry + an LLM-observability tool (LangSmith/Langfuse) + Sentry | Per-stage tracing, token/cost dashboards, error tracking |

Keep the model layer behind a **router/abstraction** so models can be swapped per node and per price/quality without touching the graph — the single most important hedge in a market where model price/quality shifts monthly.

---

## 15. Trade-offs (the decisions that matter)

**Single-agent vs. multi-agent.**
- *Single orchestrated graph (recommended):* deterministic, debuggable, bounded cost, easy per-node model tiering. Cost/complexity: moderate. Scales predictably.
- *Autonomous multi-agent swarm:* flexible for open-ended tasks, but unbounded token/latency, hard to reproduce, hard to cost. For a known pipeline with margins to protect, the flexibility buys nothing and the unpredictability is a liability. **Verdict: graph.**

**RAG vs. full-repository context.**
- *RAG (recommended):* the only option above ~50–150 components; keeps prompts small and cheap; new components via indexing. Cost/complexity: a vector DB + indexing pipeline to operate.
- *Full context:* dead simple, no retrieval infra, perfect recall — but impossible past a few dozen components and absurdly expensive. **Verdict: RAG above the scale threshold; hardcoded catalog below it (which is exactly what the small builder in this repo correctly does).**

**Manual vs. auto-generated registry.**
- *Auto-generated + human override (recommended):* scales to thousands, stays in sync with code (props from types), low marginal cost per component. Risk: auto descriptions need light curation.
- *Manual:* high quality per entry, impossible at scale, rots. **Verdict: automate extraction, curate the top of the funnel.**

**Large prompts vs. iterative planning.**
- *Iterative (plan → sections, recommended):* small prompts, parallelism, streaming, localized failure. Complexity: an orchestration layer.
- *One big prompt:* fewer moving parts, but context blowup, no streaming, all-or-nothing failure. **Verdict: iterative.**

**Monolith vs. microservices.**
- *Modular monolith first (recommended):* one deployable with clear internal modules (API, orchestrator, indexer) and **separate async workers** for indexing/preview. Fast to build, easy to operate, splits cleanly later.
- *Full microservices:* right at large scale/team size, premature early — distributed-systems tax (latency, ops, debugging) before you have the load to justify it. **Verdict: modular monolith + async workers now; carve out services (indexer, preview, code-gen) as load demands.**

**The meta-trade-off (assembly vs. code-gen, from §0).** Pure registry assembly maximizes consistency and safety but caps flexibility and fights you at thousands of components; pure code-gen maximizes flexibility but risks design drift and needs heavy sandboxing. **The production-ready answer is the hybrid: assemble the skeleton from retrieved components, code-generate the last mile** — which is, in practice, the direction the best commercial builders converge on.

---

## Appendix — How this maps back to the small builder in this repo

| This document (scale: thousands) | The LifeSG builder here (scale: ~11) |
|---|---|
| Component **registry in Postgres + vectors** | A hardcoded **catalog** in `registry/catalog.ts` |
| **RAG retrieval** of relevant components per section | Whole catalog fits in the prompt — no retrieval needed |
| **Strict structured outputs** for the layout tree | Same — `response_format: json_schema, strict` |
| **Per-component prop schemas**, validated | Same — Zod props schema per component |
| **Validator + Fixer** reflection loop | Same — `validate` → `repair` nodes |
| **Section-by-section** generation | Single page generated at once (fits) |
| **Indexing pipeline** for new components | Add a component = edit the catalog + add a renderer |

The small builder is a **correct, minimal instance of the same architecture**. Everything in this document is what you add as the component count, library count, and traffic grow — and nothing here invalidates the smaller design; it extends it.
