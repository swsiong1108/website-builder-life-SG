import type { LayoutNode, LayoutSchema, ThinkingStep } from '../registry/types'

export interface PlannedSection {
  id: string
  kind: string
  intent: string
}

/** Events streamed from the generation run to the client (over SSE). */
export type GenEvent =
  | { type: 'step'; step: ThinkingStep }
  | { type: 'plan'; pageTitle: string; sections: PlannedSection[] }
  | { type: 'section'; index: number; id: string; nodes: LayoutNode[] }
  | { type: 'done'; layout: LayoutSchema }
  | { type: 'error'; message: string; steps?: ThinkingStep[] }
