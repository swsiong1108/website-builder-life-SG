# Web Builder SG

An AI-powered website builder that uses a LangGraph agentic pipeline to generate website layouts from natural language prompts, rendered live using the [LifeSG React Design System](https://github.com/LifeSG/react-design-system).

---

## Architecture

```mermaid
flowchart TD
    A[React Frontend\nLifeSG Design System] -->|POST /api/generate/stream\nSSE| B[Express API\nNode.js]
    B --> G[guardrail\nintent + safety]
    G --> PL[planner\nsplit prompt into sections]
    PL -->|stream: plan event| A

    subgraph SEC[Per section - LangGraph subgraph]
        RET[retrieve\nRAG: embed intent → vector search] --> LAY[layout\nstrict JSON over retrieved components]
        LAY --> V{validate\nZod per-component props}
        V -->|invalid| R[repair\nLLM fix]
        R -->|↻ max 2x| V
    end

    PL --> SEC
    V -->|valid| SE[stream: section event]
    SE -->|render immediately| A

    RET <-->|query| VDB[(Vector index\nin-memory cosine\n→ pgvector at scale)]
    A --> P[Preview - progressive\nSchemaRenderer → LifeSG UI]
    A --> C[Code Tab]
```

**Key design decisions:**

- **Schema-driven rendering (Option A).** The LLM never emits JSX. It emits a validated `LayoutSchema` JSON tree, and the frontend `SchemaRenderer` maps each node to a real LifeSG component — deterministic, testable, safe.
- **Per-section RAG.** A planner splits the prompt into sections; each section retrieves its components from a vector index (embeddings over the component catalog) before generating. At this scale the catalog fits in the prompt, so retrieval is a *demonstration of the production pattern* — but it's wired exactly as it would be at thousands of components, where the in-memory store swaps for pgvector behind the same interface. See [`docs/AI-Website-Builder-Architecture.md`](docs/AI-Website-Builder-Architecture.md).
- **Streaming + progressive rendering.** Generation streams over SSE; each section renders in the preview the moment it validates, so the page builds in front of you instead of appearing all at once. A non-streaming `POST /api/generate` is kept as a fallback.

---

## LifeSG Components Used

The generated preview is built **entirely from LifeSG components** — the renderer maps each schema node to a real component, not a hand-rolled `div`.

| Component | Where | Why |
|---|---|---|
| `Layout.Section` / `Layout.Container` / `Layout.ColDiv` | Every Navbar / Hero / Section, and the responsive Grid | LifeSG's native 12-column responsive grid handles desktop/mobile breakpoints with zero custom media queries |
| `Card` | Generated cards | Native LifeSG card surface (border, radius, elevation from theme tokens) |
| `Alert` | Generated callouts | LifeSG's coloured alert with `info` / `success` / `warning` / `error` types |
| `Accordion` | Generated FAQ sections | LifeSG accordion for expandable Q&A |
| `NotificationBanner` | Top-of-page announcements | LifeSG's full-width banner |
| `Timeline` | "How it works" / process steps | LifeSG numbered timeline |
| `Tag` | Feature/category pills (`Tags`) | LifeSG tag, rendered in rows |
| `Avatar` | Testimonial author (`Testimonial`) | LifeSG avatar + Typography quote |
| `Divider` | Section separators | LifeSG divider |
| `Button.Default` | Hero CTA, card links, PromptArea CTA | Primary action — supports `default` / `secondary` / `light` / `link` styleTypes |
| `Typography.*` (`HeadingXXL…XS`, `BodyBL…SM`, `LinkMD`) | All headings, body copy, nav links | Consistent type scale and link styling from the design system |
| `Footer` | Generated page footer | Native LifeSG footer with copyright and link columns |
| `Tab` | ResultTabs | LifeSG tab pattern for the Preview / Code toggle |
| `ThemeProvider` + `LifeSGTheme` | `main.tsx` root | Required for all LifeSG components to render correctly |

Custom CSS is limited to section background colours and vertical spacing; all structure and every visible element is a LifeSG component composed via the `Layout` grid.

---

## How to Run

### Prerequisites
- Node.js 18+
- OpenAI API key

### Backend

```bash
cd backend
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY and other configuration
npm install
npm run dev
# Runs on http://localhost:3001
```

#### Environment Variables

Create a `.env` file in the `backend/` directory with the following variables:

| Variable | Required | Default | Description |
|---|---|---|---|
| `OPENAI_API_KEY` | ✓ | - | Your OpenAI API key (sk-...) |
| `PORT` | | 3001 | Port to run the backend server |
| `FRONTEND_URL` | | http://localhost:5173 | Frontend URL for CORS configuration |
| `GUARDRAIL_MODEL` | | gpt-4o-mini | LLM model for safety checks (cheaper, faster) |
| `GENERATION_MODEL` | | gpt-4o | LLM model for layout generation and repair |
| `LLM_TEMPERATURE` | | 0.3 | Temperature for generation (0-2) |
| `MAX_REPAIR_RETRIES` | | 2 | Max retries for validation fixes |

See `.env.example` for a template.

### Frontend

```bash
cd frontend
npm install
npm run dev
# Runs on http://localhost:5173
```

Open `http://localhost:5173`, enter a prompt, and click **Generate UI**.

### Testing

**Render + accessibility smoke test (Playwright, no API key needed).** Renders a fixed sample layout (`src/__fixtures__/sample-layout.ts`) in a real browser via `preview-fixture.html` and asserts it mounts with no console/page errors, shows content from every component family, passes axe-core with no critical violations, and captures a screenshot. This verifies the *renderer* — the part Zod validation can't cover — deterministically and for free.

```bash
cd frontend
npx playwright install --with-deps chromium   # first time only (installs the browser + OS libs)
npm run test:e2e
```

The Zod schema/validation layer also has an offline unit check (see the validation discussion above); together they cover "is the data valid" (Zod) and "does it actually render" (Playwright).

---

## Pipeline walkthrough

1. **guardrail + brief** — One LLM call (`gpt-4o-mini`) does safety classification *and* builds a structured **brief**: page type, tone, plus **audience, goal, and brand voice**. Collapsing understanding into one call keeps latency/cost down; the brief is then injected as context into planning and every section's generation so the model writes *for a specific audience and goal*.

2. **planner** — An LLM call (`gpt-4o`) splits the prompt into an ordered list of sections (navbar, hero, features, faq, footer…), each with a one-line intent. This is the unit of retrieval and streaming. The section list is streamed to the UI immediately (`plan` event) so it can show skeletons.

3. **per-section subgraph** (a LangGraph `StateGraph`, run once per section):
   - **retrieve (RAG)** — embed the section intent and vector-search the component index for the best-matching components (top-K). At this scale the index is in-memory cosine; the interface is pgvector-ready. Embeddings use OpenAI, with a deterministic offline fallback so retrieval runs with no API key.
   - **layout** — an LLM call produces the section's node(s) using **OpenAI Structured Outputs** (`json_schema`, `strict: true`) whose component enum is built from the *retrieved* components. Constrained decoding means the model can't emit an out-of-schema token; falls back to JSON mode if strict is rejected.
   - **validate** — **No LLM.** Zod validates each node's props against that component's own schema (`Grid.columns` ∈ 2–4, `Alert.type` known, …), not just that the name is allowed.
   - **repair** — only on failure; Zod errors are fed back to the LLM to fix, capped at 2 retries.
   Each validated section is streamed (`section` event) and rendered in the preview immediately.

4. **assemble + design constraints** — section trees are concatenated, then a **deterministic Design Constraint Engine** (`registry/constraints.ts`, no LLM) enforces whole-page rules the per-section generator can't see: Navbar first, Footer last (auto-appended if missing), one NotificationBanner, no empty Sections, Hero present. Safe violations are **auto-fixed** (reorder/append/drop) and reported as `rules` steps; the corrected `LayoutSchema` is the `done` event. The same guidelines are injected into generation as guidance — so the creative LLM is bracketed by deterministic constraints on both the input (guidance) and output (enforcement) side.

All of this streams over SSE; `POST /api/generate` (non-streaming) returns the same final layout in one response as a fallback.

---

## Project structure

```
website-builder/
├── backend/
│   └── src/
│       ├── graph/
│       │   ├── run.ts            # Orchestrator: guardrail→plan→sections→assemble (streams events)
│       │   ├── section-graph.ts  # Per-section LangGraph: retrieve→layout→validate→repair
│       │   ├── events.ts         # SSE event types
│       │   └── nodes/
│       │       ├── guardrail.ts  # Safety + intent extraction
│       │       └── planner.ts    # Split prompt into sections
│       ├── rag/
│       │   ├── embeddings.ts     # OpenAI embeddings + deterministic offline fallback
│       │   ├── vector-store.ts   # VectorStore interface + in-memory impl (pgvector-ready)
│       │   └── index.ts          # ensureIndex() + retrieve()
│       ├── registry/
│       │   ├── catalog.ts        # Component registry: specs, prop schemas, tags, embedText
│       │   ├── response-schema.ts # Strict structured-output JSON schema builder
│       │   ├── types.ts          # LayoutSchema interfaces
│       │   └── components.ts     # Zod schema (per-component props) + allowlist
│       └── routes/generate.ts    # POST /api/generate/stream (SSE) + /api/generate (fallback)
└── frontend/
    └── src/
        ├── components/
        │   ├── PromptArea.tsx    # Input + example prompts
        │   ├── ResultTabs.tsx    # Progressive Preview / Code tabs
        │   ├── SchemaRenderer.tsx # JSON → LifeSG components
        │   ├── CodeBlock.tsx     # JSX + JSON code view
        │   └── ThinkingSteps.tsx # Pipeline step display
        └── lib/
            ├── api.ts            # SSE stream reader + fetch fallback
            └── types.ts          # Shared types + stream event types
```

### Optional environment variables

| Variable | Default | Description |
|---|---|---|
| `EMBEDDINGS_MODE` | auto | `openai` or `local`. Auto uses OpenAI when `OPENAI_API_KEY` is set, else the deterministic offline embedding. |
