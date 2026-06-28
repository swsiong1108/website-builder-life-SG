export type ComponentName =
  | 'Navbar'
  | 'Hero'
  | 'Section'
  | 'Grid'
  | 'Card'
  | 'Text'
  | 'Button'
  | 'Alert'
  | 'Footer'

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
