# Web Builder SG

An AI-powered website builder that uses a LangGraph agentic pipeline to generate website layouts from natural language prompts, rendered live using the [LifeSG React Design System](https://github.com/LifeSG/react-design-system).

---

## Architecture

```mermaid
flowchart TD
    A[React Frontend\nLifeSG Design System] -->|POST /api/generate| B[Express API\nNode.js]
    B --> SG

    subgraph SG[LangGraph Pipeline]
        G[guardrail\nintent + safety check] --> GEN[generate\nLLM → layout JSON]
        GEN --> V{validate\nZod + component allowlist}
        V -->|invalid| R[repair\nLLM fix on Zod errors]
        R -->|↻ retry max 2x| V
    end

    V -->|valid| S[LayoutSchema JSON\nvalidated component tree]
    S --> P[Preview Tab\nSchemaRenderer → LifeSG UI]
    S --> C[Code Tab\nJSX + JSON view]
```

**Key design decision — Option A (schema-driven rendering):** The LLM never emits JSX. It emits a validated `LayoutSchema` JSON object, and the frontend `SchemaRenderer` maps each node to a real LifeSG component. This makes the output deterministic, testable, and safe.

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

---

## Pipeline walkthrough

1. **guardrail** — An LLM call (`gpt-4o-mini`) classifies the prompt: is it a legitimate website-build request? If not, it returns `blocked: true` and the pipeline exits early. If safe, it extracts structured `intent` (page type, tone, suggested sections).

2. **generate** — An LLM call (`gpt-4o`) uses the intent to produce a `LayoutSchema` JSON object constrained to the component allowlist. It receives a detailed props guide in its system prompt so it knows exactly what each component accepts.

2a. **structured outputs** — Generation uses OpenAI Structured Outputs (`response_format: json_schema`, `strict: true`), built from the component registry. Constrained decoding means the model physically cannot emit a token that breaks the schema, so the layout is well-formed *before* validation runs. If the endpoint rejects strict mode the node falls back to JSON mode, with the steps below as the safety net.

3. **validate** — **No LLM.** A Zod schema walks the nested node tree and validates **each node's props against that component's own schema** (e.g. `Grid.columns` must be 2–4, `Alert.type` must be a known value), not just that the component name is allowed. The allowlist is identical to the set the frontend can render (see `registry/catalog.ts`), so a layout that validates is always fully renderable. Strict mode guarantees structure + vocabulary; this gate guarantees per-component semantics.

4. **repair** — Only runs if validation fails. The Zod error messages are fed back to the LLM (`gpt-4o`) which fixes the specific issues. Capped at 2 retries to prevent infinite loops.

---

## Project structure

```
website-builder/
├── backend/
│   └── src/
│       ├── graph/
│       │   ├── state.ts          # Annotation + shared types
│       │   ├── pipeline.ts       # StateGraph wiring
│       │   └── nodes/
│       │       ├── component-discovery.ts # Resolves renderable component set
│       │       ├── guardrail.ts  # Safety + intent extraction
│       │       ├── generate.ts   # Nested layout JSON generation
│       │       ├── validate.ts   # Zod validation (no LLM)
│       │       └── repair.ts     # LLM-assisted fix loop
│       ├── registry/
│       │   ├── catalog.ts        # Component registry: specs + per-component prop schemas
│       │   ├── response-schema.ts # Strict structured-output JSON schema builder
│       │   ├── types.ts          # LayoutSchema interfaces
│       │   └── components.ts     # Zod schema (per-component props) + allowlist
│       └── routes/generate.ts    # POST /api/generate
└── frontend/
    └── src/
        ├── components/
        │   ├── PromptArea.tsx    # Input + example prompts
        │   ├── ResultTabs.tsx    # Preview / Code tabs
        │   ├── SchemaRenderer.tsx # JSON → LifeSG components
        │   ├── CodeBlock.tsx     # JSX + JSON code view
        │   └── ThinkingSteps.tsx # Pipeline step display
        └── lib/
            ├── api.ts            # Fetch wrapper
            └── types.ts          # Shared type definitions
```
