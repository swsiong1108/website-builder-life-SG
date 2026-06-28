/**
 * Component name type - flexible to allow dynamic discovery of LifeSG components.
 * Runtime validation is done in Zod schema.
 */
export type ComponentName = string

export interface LayoutNode {
  id: string
  component: ComponentName
  props: Record<string, unknown>
  children?: LayoutNode[]
}

export interface LayoutSchema {
  pageTitle: string
  nodes: LayoutNode[]
}

export interface ThinkingStep {
  node: string
  status: 'running' | 'done' | 'error'
  detail?: string
}
