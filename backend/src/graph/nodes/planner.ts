import { ChatOpenAI } from '@langchain/openai'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { config } from '../../config'
import type { PlannedSection } from '../events'

const llm = new ChatOpenAI({
  model: config.generationModel,
  temperature: config.llmTemperature,
})

/**
 * The Planner splits a prompt into an ordered list of sections. This is the
 * "separate the prompt into a few" step: it fixes the page's structure once so
 * each section can then be retrieved + generated independently (and streamed as
 * it finishes). Keeping it a distinct stage is what enables per-section RAG and
 * progressive rendering.
 */
const SYSTEM_PROMPT = `You are a website planner. Given a build request, output the ordered list of sections for a single-page site.

Respond ONLY with JSON — no fences:
{
  "pageTitle": "string",
  "sections": [
    { "id": "kebab-id", "kind": "navbar|hero|features|how-it-works|stats|pricing|testimonials|team|gallery|faq|about|logos|newsletter|cta|contact|footer", "intent": "one sentence describing what this section should contain" }
  ]
}

Rules:
- Always start with a "navbar" section and end with a "footer" section.
- Include a "hero" section second.
- Between hero and footer, add 4–7 content sections, EACH A DIFFERENT kind chosen to fit the request (e.g. features, how-it-works, stats, testimonials, pricing, team, gallery, faq, about, logos, cta, contact).
- Do NOT repeat the same kind twice. Order them as a natural landing-page flow: value proposition → how it works → proof (stats/testimonials/logos) → details (pricing/team/gallery/faq) → conversion (cta/contact/newsletter).
- "intent" must be specific to the user's request (mention the actual product/topic) and distinct for each section, so it can be used as a search query for components.`

export async function planSections(
  prompt: string,
  intent: Record<string, unknown> | null
): Promise<{ pageTitle: string; sections: PlannedSection[] }> {
  const ctx = intent
    ? [
        `Page type: ${intent.pageType}. Tone: ${intent.tone}.`,
        intent.audience ? `Audience: ${intent.audience}.` : '',
        intent.goal ? `Primary goal: ${intent.goal}.` : '',
        `Suggested sections: ${
          Array.isArray(intent.sections) ? (intent.sections as string[]).join(', ') : 'n/a'
        }.`,
      ]
        .filter(Boolean)
        .join(' ')
    : ''

  const response = await llm.invoke(
    [
      new SystemMessage(SYSTEM_PROMPT),
      new HumanMessage(`Request: "${prompt}"\n${ctx}\n\nReturn the section plan now.`),
    ],
    { response_format: { type: 'json_object' } } as any
  )

  const parsed = JSON.parse(response.content.toString().trim())
  const sections: PlannedSection[] = Array.isArray(parsed.sections) ? parsed.sections : []
  return { pageTitle: String(parsed.pageTitle ?? 'Generated Site'), sections }
}
