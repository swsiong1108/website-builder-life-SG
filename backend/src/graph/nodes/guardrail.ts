import { ChatOpenAI } from '@langchain/openai'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { config } from '../../config'
import type { ThinkingStep } from '../../registry/types'

const llm = new ChatOpenAI({
  model: config.guardrailModel,
  temperature: 0, // Always use 0 for deterministic safety checks
})

const SYSTEM_PROMPT = `You are the safety + understanding stage of a website builder.

Two jobs in one pass:
1. Decide if the prompt is a legitimate website-building request.
2. If safe, produce a structured BRIEF — the audience/business understanding that
   downstream stages plan and generate against.

Respond ONLY with a valid JSON object — no markdown fences, no preamble:

{
  "safe": true | false,
  "reason": "brief reason if blocked",
  "intent": {
    "pageType": "landing | portfolio | business | ecommerce | blog | government | other",
    "pageName": "short name for the page",
    "sections": ["hero", "features", "about", "contact", "footer"],
    "tone": "professional | friendly | formal | modern",
    "audience": "who this page is for (one short phrase)",
    "goal": "the primary action/outcome the page should drive (one short phrase)",
    "brandVoice": "a few adjectives describing the desired voice"
  }
}

Block the request (safe: false) if:
- It asks to build anything harmful, illegal, or phishing-related
- It is completely unrelated to website building
- It is empty or nonsensical

For all legitimate website build requests, set safe: true and populate the full brief.`

export interface GuardrailResult {
  blocked: boolean
  intent: Record<string, unknown> | null
  steps: ThinkingStep[]
}

export async function runGuardrail(prompt: string): Promise<GuardrailResult> {
  const response = await llm.invoke([new SystemMessage(SYSTEM_PROMPT), new HumanMessage(prompt)])

  let parsed: any
  try {
    parsed = JSON.parse(response.content.toString().trim())
  } catch {
    return {
      blocked: true,
      intent: null,
      steps: [{ node: 'guardrail', status: 'error', detail: 'Failed to parse safety check response' }],
    }
  }

  if (!parsed.safe) {
    return {
      blocked: true,
      intent: null,
      steps: [{ node: 'guardrail', status: 'error', detail: `Blocked: ${parsed.reason}` }],
    }
  }

  return {
    blocked: false,
    intent: parsed.intent ?? null,
    steps: [{ node: 'guardrail', status: 'done', detail: `Page type: ${parsed.intent?.pageType}` }],
  }
}
