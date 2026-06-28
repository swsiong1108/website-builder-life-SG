# Design Trade-offs & Path to Production

Companion to the [README](../README.md) and the [production architecture](./AI-Website-Builder-Architecture.md). This document explains *why* the prototype is built the way it is, the trade-offs behind each decision, and what changes to take it to production.

---

## What this prototype is

An AI website builder that turns a natural-language prompt into a live page assembled **entirely from the LifeSG React Design System**. The defining choice: the LLM never emits HTML or JSX — it emits a **validated component tree (JSON)**, and a deterministic renderer maps each node to a real LifeSG component. The model is bracketed by deterministic stages on both sides (retrieval + strict schema in front, Zod validation + a design-constraint engine behind), so it can be creative only inside a safe, renderable envelope.

Pipeline: `guardrail+brief → planner → (per section: retrieve [RAG] → layout → validate → repair) → assemble + design constraints`, streamed to the UI over SSE so the page builds section by section.

---

## Key design decisions and their trade-offs

### 1. Schema-driven rendering vs. code generation
**Chosen:** the LLM emits a validated `LayoutSchema`; a fixed renderer draws it.
- **For:** deterministic, testable, safe — no arbitrary code to sandbox, and output can never drift off the design system.
- **Against:** bounded by the components the renderer supports; less flexible than free code-gen (v0/Bolt/Lovable generate code).
- **Why it's right here:** the brief mandates building *from LifeSG components*. Schema-driven rendering guarantees that; code-gen would risk off-system output. At commercial scale the production answer is a hybrid (assemble structure, code-gen the long tail) — see the architecture doc.

### 2. RAG retrieval at small scale (demonstration vs. necessity)
**Chosen:** a real per-section retrieval pipeline (embed intent → vector search → top-K) over a 30-component catalog.
- **Trade-off:** at 30 components the whole catalog *fits* in a prompt, so retrieval isn't strictly needed for quality — it adds machinery for little immediate gain.
- **Why include it:** it demonstrates the production pattern and is wired exactly as it would be at thousands of components, where retrieval becomes mandatory (the catalog no longer fits in context). It is built behind a `VectorStore` interface so swapping the in-memory store for pgvector/Qdrant is a one-file change.

### 3. In-memory vector store vs. a vector database
**Chosen:** in-memory cosine search.
- **For:** zero infra, correct and instant at this scale; reviewers don't have to run Postgres.
- **Against:** not persistent, single-process, won't scale to large catalogs.
- **Trigger to switch:** thousands of vectors, persistence across restarts, or multiple server instances → pgvector behind the same interface.

### 4. Strict structured outputs vs. JSON mode
**Chosen:** OpenAI Structured Outputs (`json_schema`, `strict: true`), built from the component registry, with a JSON-mode fallback.
- **For:** constrained decoding means the model *cannot* emit a token that breaks the schema — fewer retries, no malformed output.
- **Against:** requires per-component prop schemas (more upfront modelling) and a strict-mode-compatible JSON schema (no open-ended objects).
- **Net:** worth it — it removes a whole class of failure before validation even runs.

### 5. Deterministic validation + constraints vs. trusting the model
**Chosen:** Zod validates every node's props per component; a deterministic Design Constraint Engine enforces whole-page rules (navbar first, footer last, no empty/duplicate sections) and auto-fixes what's safe.
- **For:** guarantees correctness and structure regardless of model variance; the issues found during testing (duplicate navbars, empty sections, blank image bands) are now caught by code, not by luck.
- **Against:** can't fix *taste* — component *choice* quality is still guided by prompts, not enforced.
- **Principle:** hard rules in code; soft quality via prompts.

### 6. Per-section generation + streaming vs. whole-page at once
**Chosen:** plan into sections, generate each independently, stream as each validates.
- **For:** small prompts, localized failure, parallelizable, and a progressive "builds in front of you" UX.
- **Against:** more LLM calls (one per section) → higher latency/cost than a single call; needs a shared brief to keep coherence.
- **Why:** it's the scalable shape and the better UX, and it's what makes per-section RAG possible.

### 7. Single orchestrated graph vs. autonomous multi-agent
**Chosen:** a LangGraph state machine with specialized nodes.
- **For:** deterministic, debuggable, bounded cost, model-tiered per node (cheap model for guardrail/repair, strong model for layout).
- **Against:** less "autonomous" than a free agent swarm.
- **Why:** website generation is a known pipeline; autonomy would buy unpredictability and cost with no benefit.

### 8. Real components via adapters vs. custom composites
**Chosen:** use real LifeSG components directly (with a thin adapter for complex ones like `Navbar`); compose from primitives only when LifeSG has no equivalent.
- **Trade-off:** adapters add a small mapping layer; composites add custom code.
- **Rule applied:** never reinvent what the library provides (we converted custom List/Checklist → LifeSG `TextList`); accept composites only for true page-patterns (Hero, CTA, Stat) the library doesn't ship; the only fully-custom pieces are Image/Gallery (no LifeSG equivalent), which render placeholder photos.

### 9. Dummy images vs. real assets
**Chosen:** Image/Gallery render seeded placeholder photos with an inline-SVG fallback.
- **Trade-off:** not real content, but never blank/broken; works offline.
- **Production:** swap for AI image generation or a stock-photo integration.

---

## Honest limitations of the prototype

- **Not run end-to-end against a live model in this environment** (no API key was used); correctness is verified by typecheck, build, offline retrieval/validation tests, and an SSE-framing test. A live run is needed to judge output *quality* per prompt.
- **Component *choice* quality is model-dependent.** Deterministic rules guarantee a valid, renderable, structurally-sound page; they can't guarantee good taste in every section (mitigated by prompt guidance).
- **Visual polish is prototype-grade.** Spacing uses hardcoded values rather than design tokens (a known cleanup).
- **No persistence, auth, or deployment** — it's a functional prototype, not a service.

---

## Path to production (prioritized)

**Close the prototype→product gap (first):**
1. **Persistence + real vector DB** — Postgres for projects/pages/sections; swap the in-memory index for **pgvector** behind the existing `VectorStore` interface.
2. **GitHub-driven component indexing pipeline** — ingest real component repos, auto-extract props (`react-docgen-typescript`), Storybook screenshots, embeddings. This is what makes "thousands of components" real.
3. **Incremental editing** — "make the hero bigger", "swap pricing" as operations on the section tree (no full regeneration).

**Output & quality:**
4. **Code export + real deployment** — emit a runnable Next.js/Vite project; push to Vercel/Netlify.
5. **Real assets** — AI image generation or stock integration to replace placeholders.
6. **Theming / brand kits** — per-project design tokens flowing through every component.
7. **Self-improvement loop (Playwright + vision judge)** — render each result headless, run a11y + layout-heuristic + screenshot-vision critique, feed failures back to a fixer; run as a build-time eval gate over a golden set of prompts. This automates the visual QA done by hand during development.

**Platform & operations:**
8. **Observability** (LangSmith/Langfuse) for per-stage cost/latency, plus a **regression eval suite**.
9. **Caching** (embedding/prompt/code) and **cost controls**; **model routing** behind an abstraction.
10. **Auth, multi-tenancy, billing, rate limiting**; multiple/private component libraries; white-labeling; plugin system; SSR for generated-site SEO; content moderation at scale.

**The single highest-leverage next step** is the Playwright self-improvement loop (#7): it lets the system catch its own "weird" output instead of relying on a human to spot it, and it raises the floor on every subsequent change.

---

## How to make it *better* (engineering quality)

- Replace hardcoded colors/spacing in composites with **LifeSG theme tokens** (consistent vertical rhythm; on-brand by construction).
- Factor the pattern components (Hero, CTA, Stat…) into a documented **`blocks/` layer** built only on primitives + tokens, so the renderer references only design-system components and named blocks — never raw HTML.
- Add a **golden-prompt eval set** with scored outputs to catch regressions as prompts change.
- Expand **per-component prop schemas** toward the design system's real prop types (richer validation, fewer repair loops).
