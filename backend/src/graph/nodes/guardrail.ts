import { ChatOpenAI } from '@langchain/openai'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { config } from '../../config'
import type { State } from '../state'

const llm = new ChatOpenAI({
  model: config.guardrailModel,
  temperature: 0, // Always use 0 for deterministic safety checks
})

const SYSTEM_PROMPT = `You are a safety and intent classifier for a website builder tool.

Your job is to:
1. Determine if the user prompt is a legitimate website-building request
2. Extract structured intent if it is safe

Respond ONLY with a valid JSON object — no markdown fences, no preamble:

{
  "safe": true | false,
  "reason": "brief reason if blocked",
  "intent": {
    "pageType": "landing | portfolio | business | ecommerce | blog | government | other",
    "pageName": "short name for the page",
    "sections": ["hero", "features", "about", "contact", "footer"],
    "tone": "professional | friendly | formal | modern"
  }
}

Block the request (safe: false) if:
- It asks to build anything harmful, illegal, or phishing-related
- It is completely unrelated to website building
- It is empty or nonsensical

For all legitimate website build requests, set safe: true and populate intent.`

export async function guardrailNode(state: State) {
  const response = await llm.invoke([
    new SystemMessage(SYSTEM_PROMPT),
    new HumanMessage(state.prompt),
  ])

  let parsed: any
  try {
    const text = response.content.toString().trim()
    parsed = JSON.parse(text)
  } catch {
    return {
      blocked: true,
      steps: [{ node: 'guardrail', status: 'error' as const, detail: 'Failed to parse safety check response' }],
    }
  }

  if (!parsed.safe) {
    return {
      blocked: true,
      steps: [{ node: 'guardrail', status: 'error' as const, detail: `Blocked: ${parsed.reason}` }],
    }
  }

  return {
    blocked: false,
    intent: parsed.intent,
    steps: [{ node: 'guardrail', status: 'done' as const, detail: `Page type: ${parsed.intent?.pageType}` }],
  }
}
