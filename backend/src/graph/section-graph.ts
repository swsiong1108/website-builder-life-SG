import { Annotation, StateGraph, START, END } from '@langchain/langgraph'
import { ChatOpenAI } from '@langchain/openai'
import { HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages'
import { config } from '../config'
import { getComponentCatalog, RENDERABLE_COMPONENTS } from '../registry/catalog'
import { DESIGN_GUIDELINES } from '../registry/constraints'
import { buildResponseSchema } from '../registry/response-schema'
import { getLayoutSchema } from '../registry/components'
import { retrieve } from '../rag'
import type { LayoutNode, ThinkingStep } from '../registry/types'

/**
 * A LangGraph subgraph that builds ONE section: retrieve → layout → validate →
 * (repair loop). One agentic unit per section is what makes RAG (retrieve the
 * right components for this section's intent) and streaming (emit the section
 * the moment it validates) possible. The outer orchestrator (graph/run.ts)
 * runs this per planned section and streams the node updates out as events.
 */

const llm = new ChatOpenAI({ model: config.generationModel, temperature: config.llmTemperature })
const repairLlm = new ChatOpenAI({ model: config.generationModel, temperature: 0 })

// Containers are always permitted so the model can always build structure,
// even if they didn't rank in the section's top-K retrieval.
const ALWAYS = ['Section', 'Grid']

// Structural singletons belong only to their own section kind. Letting a content
// section emit a Navbar/Hero/Footer is what produced duplicate headers.
const STRUCTURAL = ['Navbar', 'Hero', 'Footer']
const KIND_COMPONENT: Record<string, string> = { navbar: 'Navbar', hero: 'Hero', footer: 'Footer' }

// Image/Gallery need real asset URLs we don't have, so they always render blank.
// Exclude them from generation; visual content becomes Cards instead.
const CONTENT_EXCLUDED = [...STRUCTURAL, 'Image', 'Gallery']

export const SectionState = Annotation.Root({
  index: Annotation<number>({ reducer: (_, y) => y, default: () => 0 }),
  id: Annotation<string>({ reducer: (_, y) => y, default: () => '' }),
  kind: Annotation<string>({ reducer: (_, y) => y, default: () => 'content' }),
  intent: Annotation<string>({ reducer: (_, y) => y, default: () => '' }),
  brief: Annotation<string>({ reducer: (_, y) => y, default: () => '' }),
  allowed: Annotation<string[]>({ reducer: (_, y) => y, default: () => [] }),
  retrieved: Annotation<string[]>({ reducer: (_, y) => y, default: () => [] }),
  nodes: Annotation<LayoutNode[] | null>({ reducer: (_, y) => y, default: () => null }),
  errors: Annotation<string[]>({ reducer: (_, y) => y, default: () => [] }),
  retries: Annotation<number>({ reducer: (_, y) => y, default: () => 0 }),
  steps: Annotation<ThinkingStep[]>({ reducer: (x, y) => [...x, ...y], default: () => [] }),
})

type S = typeof SectionState.State

function stripFences(t: string): string {
  return t.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
}

function stripNulls(v: any): any {
  if (Array.isArray(v)) return v.map(stripNulls)
  if (v && typeof v === 'object') {
    const out: Record<string, any> = {}
    for (const [k, val] of Object.entries(v)) if (val !== null) out[k] = stripNulls(val)
    return out
  }
  return v
}

async function retrieveNode(state: S) {
  const hits = await retrieve(state.intent, 6)
  const retrieved = hits.map((h) => h.spec.name)

  // A navbar/hero/footer section is exactly its one structural component. Any
  // other section may use retrieved + container components, but never a
  // structural singleton — that prevents duplicate headers/footers at the source.
  const fixed = KIND_COMPONENT[state.kind]
  const allowed = fixed
    ? [fixed]
    : Array.from(new Set([...retrieved, ...ALWAYS])).filter(
        (n) => RENDERABLE_COMPONENTS.includes(n) && !CONTENT_EXCLUDED.includes(n)
      )

  return {
    retrieved,
    allowed,
    steps: [
      {
        node: 'retrieve',
        status: 'done' as const,
        detail: `${state.id}: ${retrieved.slice(0, 4).join(', ')}`,
      },
    ],
  }
}

async function invokeLayout(messages: BaseMessage[], allowed: string[]) {
  const schema = buildResponseSchema(allowed)
  try {
    return await llm.invoke(messages, {
      response_format: { type: 'json_schema', json_schema: { name: 'section', strict: true, schema } },
    } as any)
  } catch {
    return await llm.invoke(messages, { response_format: { type: 'json_object' } } as any)
  }
}

async function layoutNode(state: S) {
  const system = `You are building ONE section of a webpage using the LifeSG design system.

${state.brief ? `Brief (write for this): ${state.brief}\n` : ''}Design constraints: ${DESIGN_GUIDELINES}

Section kind: ${state.kind}
Section intent: ${state.intent}

Use ONLY these components (prefer the retrieved ones):
${getComponentCatalog(state.allowed)}

Return JSON { "pageTitle": "ignored", "nodes": [ ...nodes ] } where "nodes" are this section's top-level node(s).
Rules:
- A navbar section = a single Navbar node; a footer section = a single Footer node; a hero = a single Hero node.
- A content/features/faq section = usually one Section node whose children hold a Grid of Cards, or Text/Alert/Accordion.
- Put Cards inside a Grid's children; put the Grid inside the Section's children. Set unused props to null.
- NEVER output an empty container: a Grid MUST contain at least 2 Cards, and a Section MUST contain real content. Never emit a Section that only has a title.
- Use real copy from the intent. Unique ids per node.`

  try {
    const response = await invokeLayout(
      [new SystemMessage(system), new HumanMessage(`Build the "${state.kind}" section now.`)],
      state.allowed
    )
    const parsed = stripNulls(JSON.parse(stripFences(response.content.toString())))
    const nodes: LayoutNode[] = Array.isArray(parsed?.nodes) ? parsed.nodes : []
    return {
      nodes,
      errors: [],
      steps: [{ node: 'layout', status: 'done' as const, detail: `${state.id}: ${nodes.length} node(s)` }],
    }
  } catch (err) {
    return {
      nodes: null,
      errors: [err instanceof Error ? err.message : 'layout failed'],
      steps: [{ node: 'layout', status: 'error' as const, detail: `${state.id}: generation error` }],
    }
  }
}

function validateNode(state: S) {
  if (!state.nodes || state.nodes.length === 0) {
    return {
      errors: ['Section produced no nodes'],
      retries: state.retries + 1,
      steps: [{ node: 'validate', status: 'error' as const, detail: `${state.id}: empty` }],
    }
  }
  const schema = getLayoutSchema()
  const result = schema.safeParse({ pageTitle: 'section', nodes: state.nodes })
  if (result.success) {
    return { errors: [], steps: [{ node: 'validate', status: 'done' as const, detail: `${state.id}: valid ✓` }] }
  }
  const errors = result.error.issues.map((i) => `[${i.path.join('.')}] ${i.message}`)
  return {
    errors,
    retries: state.retries + 1,
    steps: [{ node: 'validate', status: 'error' as const, detail: `${state.id}: ${errors.length} error(s)` }],
  }
}

async function repairNode(state: S) {
  const system = `You fix a broken section layout. Return ONLY corrected JSON { "nodes": [...] }.
Only use these components: ${state.allowed.join(', ')}.
Preserve nesting (children inside parents). Every node has id, component, props.`
  try {
    const response = await repairLlm.invoke([
      new SystemMessage(system),
      new HumanMessage(
        `Broken nodes:\n${JSON.stringify(state.nodes, null, 2)}\n\nErrors:\n${state.errors.join('\n')}\n\nReturn fixed JSON:`
      ),
    ])
    const parsed = stripNulls(JSON.parse(stripFences(response.content.toString())))
    const nodes: LayoutNode[] = Array.isArray(parsed?.nodes) ? parsed.nodes : Array.isArray(parsed) ? parsed : []
    return { nodes, steps: [{ node: 'repair', status: 'done' as const, detail: `${state.id}: repaired` }] }
  } catch {
    return { steps: [{ node: 'repair', status: 'error' as const, detail: `${state.id}: repair failed` }] }
  }
}

function routeAfterValidate(state: S) {
  if (state.errors.length === 0) return 'done'
  if (state.retries >= config.maxRepairRetries) return 'done'
  return 'repair'
}

export const sectionGraph = new StateGraph(SectionState)
  .addNode('retrieve', retrieveNode)
  .addNode('layout', layoutNode)
  .addNode('validate', validateNode)
  .addNode('repair', repairNode)
  .addEdge(START, 'retrieve')
  .addEdge('retrieve', 'layout')
  .addEdge('layout', 'validate')
  .addConditionalEdges('validate', routeAfterValidate, { done: END, repair: 'repair' })
  .addEdge('repair', 'validate')
  .compile()
