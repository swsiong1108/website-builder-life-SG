import { ChatOpenAI } from '@langchain/openai'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { config } from '../../config'
import { getComponentCatalog } from '../../registry/catalog'
import type { State } from '../state'

const llm = new ChatOpenAI({
  model: config.generationModel,
  temperature: config.llmTemperature,
})

/**
 * The LLM emits a nested LayoutSchema JSON object directly (Option A:
 * schema-driven rendering). It never writes JSX. The nesting it produces here
 * is what lets Sections contain Grids and Grids contain Cards — a flat list of
 * tool calls could not express that structure.
 */
function buildSystemPrompt(): string {
  return `You are a layout generator for a website builder that renders the LifeSG React Design System.

Return ONLY a JSON object — no markdown fences, no commentary — with this exact shape:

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
4. "children" is required only for container components (Section, Grid); omit it otherwise.
5. Every node needs a unique "id" (e.g. "nav-main", "hero-welcome", "grid-features", "card-1").
6. Use real, specific copy drawn from the user's prompt — never lorem ipsum.
7. Produce a complete single page: Navbar, a Hero, 2–4 Sections, then a Footer.`
}

function stripFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()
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
    const response = await llm.invoke(
      [new SystemMessage(buildSystemPrompt()), new HumanMessage(userMessage)],
      { response_format: { type: 'json_object' } }
    )

    const layout = JSON.parse(stripFences(response.content.toString()))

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
