import { ChatOpenAI } from '@langchain/openai'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { config } from '../../config'
import { RENDERABLE_COMPONENTS } from '../../registry/catalog'
import type { State } from '../state'

const llm = new ChatOpenAI({
  model: config.generationModel,
  temperature: 0, // Always use 0 for deterministic repairs
})

const SYSTEM_PROMPT = `You are a JSON repair assistant for a website layout generator.

You will receive a broken JSON layout and a list of validation errors.
Fix ALL errors and return the corrected JSON object ONLY — no markdown fences, no explanation.

Rules:
- Only use these component names: ${RENDERABLE_COMPONENTS.join(', ')}
- Every node must have: id (string), component (string), props (object)
- Preserve the existing nesting: keep child nodes inside their parent's "children" array
- "children" is optional but must be an array of nodes if present
- pageTitle must be a non-empty string
- nodes array must have at least 1 item`

export async function repairNode(state: State) {
  const errorList = state.errors.map((e, i) => `${i + 1}. ${e}`).join('\n')
  const brokenLayout = JSON.stringify(state.layout, null, 2)

  const response = await llm.invoke([
    new SystemMessage(SYSTEM_PROMPT),
    new HumanMessage(`Broken layout:\n${brokenLayout}\n\nValidation errors:\n${errorList}\n\nReturn the fixed JSON:`),
  ])

  let parsed: any
  try {
    const text = response.content.toString().trim()
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()
    parsed = JSON.parse(cleaned)
  } catch {
    return {
      steps: [{ node: 'repair', status: 'error' as const, detail: 'Repair produced invalid JSON' }],
    }
  }

  return {
    layout: parsed,
    steps: [{ node: 'repair', status: 'done' as const, detail: `Repaired — retry ${state.retries}/2` }],
  }
}
