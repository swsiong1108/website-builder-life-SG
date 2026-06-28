export type ComponentName =
  | 'Navbar'
  | 'Hero'
  | 'Section'
  | 'Grid'
  | 'Card'
  | 'Text'
  | 'Button'
  | 'Alert'
  | 'Accordion'
  | 'NotificationBanner'
  | 'Timeline'
  | 'Tags'
  | 'Testimonial'
  | 'Divider'
  | 'CTA'
  | 'Stat'
  | 'PricingCard'
  | 'FeatureItem'
  | 'List'
  | 'Checklist'
  | 'Quote'
  | 'LogoStrip'
  | 'ContactInfo'
  | 'SocialLinks'
  | 'Image'
  | 'Gallery'
  | 'Newsletter'
  | 'TeamMember'
  | 'Breadcrumb'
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

export interface PlannedSection {
  id: string
  kind: string
  intent: string
}

/** Events streamed from the backend over SSE. */
export type GenEvent =
  | { type: 'step'; step: ThinkingStep }
  | { type: 'plan'; pageTitle: string; sections: PlannedSection[] }
  | { type: 'section'; index: number; id: string; nodes: LayoutNode[] }
  | { type: 'done'; layout: LayoutSchema }
  | { type: 'error'; message: string; steps?: ThinkingStep[] }
