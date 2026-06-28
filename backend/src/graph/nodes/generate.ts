import { ChatOpenAI } from '@langchain/openai'
import { HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages'
import { config } from '../../config'
import { getComponentCatalog } from '../../registry/catalog'
import { buildResponseSchema } from '../../registry/response-schema'
import type { State } from '../state'

const llm = new ChatOpenAI({
  model: config.generationModel,
  temperature: config.llmTemperature,
})

/**
 * The LLM emits a nested LayoutSchema JSON object directly (Option A:
 * schema-driven rendering). It never writes JSX. We constrain it with OpenAI
 * Structured Outputs (strict json_schema) so the decoder cannot emit a token
 * that breaks the schema; if the model/endpoint rejects strict mode we fall
 * back to plain JSON mode. Either way the Zod `validate` node is the semantic
 * backstop and `repair` fixes anything that slips through.
 */
function buildSystemPrompt(): string {
  return `You are a layout generator for a website builder that renders the LifeSG React Design System.

Return a JSON object with this exact shape:

{
  "pageTitle": "string",
  "nodes": [
    { "id": "unique-string", "component": "ComponentName", "props": { ... }, "children": [ ...nodes ] }
  ]
}

Available components (use ONLY these names):
${getComponentCatalog()}

Rules:
1. Start with a single Navbar node, end with a single Footer node.
2. Group content in Section nodes. A Section's inner content goes in its "children" array.
3. Put Card nodes inside a Grid node's "children"; put the Grid inside a Section's "children".
4. "children" applies to container components (Section, Grid); set it to null otherwise.
5. For props a component does not use, set them to null.
6. Every node needs a unique "id" (e.g. "nav-main", "hero-welcome", "grid-features", "card-1").
7. Use real, specific copy drawn from the user's prompt — never lorem ipsum.
8. Produce a complete single page: Navbar, a Hero, 2–4 Sections (consider an Accordion FAQ), then a Footer.`
}

function stripFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()
}

/** Strict mode fills every unused prop / empty children slot with null.
 *  Remove those so the per-component Zod schemas see clean objects. */
function stripNulls(value: any): any {
  if (Array.isArray(value)) return value.map(stripNulls)
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {}
    for (const [k, v] of Object.entries(value)) {
      if (v === null) continue
      out[k] = stripNulls(v)
    }
    return out
  }
  return value
}

const responseSchema = buildResponseSchema()

async function invokeModel(messages: BaseMessage[]) {
  try {
    return await llm.invoke(messages, {
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'website_layout', strict: true, schema: responseSchema },
      },
    } as any)
  } catch (err) {
    console.warn('[generate] strict structured-output rejected, falling back to json_object:', err)
    return await llm.invoke(messages, { response_format: { type: 'json_object' } } as any)
  }
}

export async function generateNode(state: State) {
  const intent = state.intent
  const intentContext = intent
    ? `Page type: ${intent.pageType}. Tone: ${intent.tone}. Suggested sections: ${
        Array.isArray(intent.sections) ? (intent.sections as string[]).join(', ') : 'n/a'
      }.`
    : ''

  const userMessage = `Build a website layout for: "${state.prompt}"
${intentContext}

Return the nested JSON layout now.`

  try {
    const response = await invokeModel([
      new SystemMessage(buildSystemPrompt()),
      new HumanMessage(userMessage),
    ])

    const layout = stripNulls(JSON.parse(stripFences(response.content.toString())))

    return {
      layout,
      errors: [],
      steps: [
        {
          node: 'generate',
          status: 'done' as const,
          detail: `Generated ${Array.isArray(layout?.nodes) ? layout.nodes.length : 0} top-level node(s)`,
        },
      ],
    }
  } catch (err) {
    console.error('[generate] Error:', err)
    return {
      layout: null,
      errors: [err instanceof Error ? err.message : 'Layout generation failed'],
      steps: [
        {
          node: 'generate',
          status: 'error' as const,
          detail: `Error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        },
      ],
    }
  }
}
