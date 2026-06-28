import { Annotation } from '@langchain/langgraph'
import type { LayoutSchema, ThinkingStep } from '../registry/types'

export const PipelineState = Annotation.Root({
  prompt: Annotation<string>(),
  intent: Annotation<Record<string, unknown> | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  layout: Annotation<LayoutSchema | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  errors: Annotation<string[]>({
    reducer: (_, y) => y,
    default: () => [],
  }),
  retries: Annotation<number>({
    reducer: (_, y) => y,
    default: () => 0,
  }),
  steps: Annotation<ThinkingStep[]>({
    reducer: (x, y) => [...x, ...y],
    default: () => [],
  }),
  blocked: Annotation<boolean>({
    reducer: (_, y) => y,
    default: () => false,
  }),
})

export type State = typeof PipelineState.State
