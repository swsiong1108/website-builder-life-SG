import { runGuardrail } from './nodes/guardrail'
import { planSections } from './nodes/planner'
import { sectionGraph } from './section-graph'
import { applyDesignConstraints } from '../registry/constraints'
import type { GenEvent } from './events'
import type { LayoutNode, LayoutSchema, ThinkingStep } from '../registry/types'

/** Condense the brief into a one-line string injected into per-section generation. */
function briefSummary(intent: Record<string, unknown> | null): string {
  if (!intent) return ''
  const bits = [
    intent.audience ? `Audience: ${intent.audience}` : '',
    intent.goal ? `Goal: ${intent.goal}` : '',
    intent.tone ? `Tone: ${intent.tone}` : '',
    intent.brandVoice ? `Voice: ${intent.brandVoice}` : '',
  ].filter(Boolean)
  return bits.join('. ')
}

/**
 * Orchestrates a full generation run and yields events as work completes:
 *   guardrail → plan → (per section: retrieve → layout → validate → repair) → done
 *
 * Sections are produced one at a time and emitted the moment each validates, so
 * the client can render the page progressively instead of waiting for the whole
 * layout. The per-section work itself is the LangGraph subgraph in
 * section-graph.ts; here we stream its node updates out as `step` events and its
 * result as a `section` event.
 */
export async function* runGenerate(prompt: string): AsyncGenerator<GenEvent> {
  yield { type: 'step', step: { node: 'guardrail', status: 'running', detail: 'safety + intent' } }

  const guard = await runGuardrail(prompt)
  for (const step of guard.steps) yield { type: 'step', step }
  if (guard.blocked) {
    yield { type: 'error', message: 'Your prompt was blocked by the safety guardrail.', steps: guard.steps }
    return
  }

  yield { type: 'step', step: { node: 'planner', status: 'running', detail: 'splitting into sections' } }
  let plan: { pageTitle: string; sections: { id: string; kind: string; intent: string }[] }
  try {
    plan = await planSections(prompt, guard.intent)
  } catch (err) {
    yield { type: 'error', message: 'Planning failed: ' + (err instanceof Error ? err.message : 'unknown') }
    return
  }
  if (!plan.sections.length) {
    yield { type: 'error', message: 'Planner returned no sections.' }
    return
  }
  yield { type: 'plan', pageTitle: plan.pageTitle, sections: plan.sections }
  yield {
    type: 'step',
    step: { node: 'planner', status: 'done', detail: `${plan.sections.length} sections` },
  }

  const allNodes: LayoutNode[] = []
  const brief = briefSummary(guard.intent)

  for (const [index, section] of plan.sections.entries()) {
    // Stream the section subgraph's node updates as step events, and keep the
    // latest accumulated state so we can emit the finished section.
    let nodes: LayoutNode[] = []
    const stream = await sectionGraph.stream({
      index,
      id: section.id,
      kind: section.kind,
      intent: section.intent,
      brief,
    })

    for await (const update of stream) {
      for (const partial of Object.values(update) as any[]) {
        if (!partial) continue
        if (Array.isArray(partial.steps)) {
          for (const step of partial.steps as ThinkingStep[]) yield { type: 'step', step }
        }
        if (Array.isArray(partial.nodes)) nodes = partial.nodes as LayoutNode[]
      }
    }

    allNodes.push(...nodes)
    yield { type: 'section', index, id: section.id, nodes }
  }

  // Design Constraint Engine: deterministic whole-page rules + safe auto-fixes.
  const assembled: LayoutSchema = { pageTitle: plan.pageTitle, nodes: allNodes }
  const { layout, fixes, warnings } = applyDesignConstraints(assembled)
  for (const fix of fixes) yield { type: 'step', step: { node: 'rules', status: 'done', detail: fix } }
  for (const warn of warnings) yield { type: 'step', step: { node: 'rules', status: 'error', detail: warn } }
  if (fixes.length === 0 && warnings.length === 0) {
    yield { type: 'step', step: { node: 'rules', status: 'done', detail: 'all design rules passed ✓' } }
  }

  yield { type: 'done', layout }
}

/** Non-streaming convenience: drain the generator into a final result. */
export async function runGenerateCollected(
  prompt: string
): Promise<{ layout?: LayoutSchema; steps: ThinkingStep[]; error?: string }> {
  const steps: ThinkingStep[] = []
  let layout: LayoutSchema | undefined
  let error: string | undefined
  for await (const ev of runGenerate(prompt)) {
    if (ev.type === 'step') steps.push(ev.step)
    else if (ev.type === 'done') layout = ev.layout
    else if (ev.type === 'error') error = ev.message
  }
  return { layout, steps, error }
}
