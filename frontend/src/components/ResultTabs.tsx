import React from 'react'
import type { LayoutNode, LayoutSchema, PlannedSection, ThinkingStep } from '../lib/types'
import { RenderNode } from './SchemaRenderer'
import CodeBlock from './CodeBlock'
import ThinkingSteps from './ThinkingSteps'
import { Tab, Typography } from '@lifesg/react-design-system'

const { HeadingMD } = Typography

interface Props {
  pageTitle: string
  planned: PlannedSection[]
  sectionsById: Record<string, LayoutNode[]>
  steps: ThinkingStep[]
  finalLayout: LayoutSchema | null
  generating: boolean
}

function SectionSkeleton({ label }: { label: string }) {
  return (
    <div
      style={{
        padding: '2.5rem 2rem',
        borderBottom: '1px dashed #e0e0e0',
        background: 'repeating-linear-gradient(45deg,#fafafa,#fafafa 12px,#f3f3f3 12px,#f3f3f3 24px)',
        color: '#9aa',
        fontSize: '0.85rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.6rem',
      }}
    >
      <span
        style={{
          width: '10px',
          height: '10px',
          borderRadius: '50%',
          background: '#1c76d5',
          animation: 'skpulse 1s ease-in-out infinite',
        }}
      />
      Generating <strong style={{ color: '#778' }}>{label}</strong>…
      <style>{`@keyframes skpulse {0%,100%{opacity:.3}50%{opacity:1}}`}</style>
    </div>
  )
}

/** Progressive preview: render each planned section as soon as its nodes arrive,
 *  and a skeleton placeholder for sections still being generated. */
function ProgressivePreview({ planned, sectionsById, finalLayout }: Props) {
  // Once the run completes, render the authoritative layout — it reflects the
  // Design Constraint Engine's fixes (reordered/added footer, etc.).
  if (finalLayout) {
    return (
      <div style={{ background: '#fff', minHeight: '300px' }}>
        {finalLayout.nodes.map((n) => (
          <RenderNode key={n.id} node={n} />
        ))}
      </div>
    )
  }

  return (
    <div style={{ background: '#fff', minHeight: '300px' }}>
      {planned.map((section) => {
        const nodes = sectionsById[section.id]
        if (nodes) {
          return (
            <React.Fragment key={section.id}>
              {nodes.map((n) => (
                <RenderNode key={n.id} node={n} />
              ))}
            </React.Fragment>
          )
        }
        return <SectionSkeleton key={section.id} label={section.kind} />
      })}
    </div>
  )
}

export default function ResultTabs(props: Props) {
  const { pageTitle, steps, finalLayout, generating } = props
  const [active, setActive] = React.useState(0)

  return (
    <div style={{ marginTop: '0.5rem' }}>
      <ThinkingSteps steps={steps} />
      {!!pageTitle && <HeadingMD style={{ margin: '0 0 1rem' }}>{pageTitle}</HeadingMD>}

      <Tab initialActive={0} onTabClick={(_t, i) => setActive(i)}>
        <Tab.Item title="Preview">
          <div style={{ border: '1px solid #e0e0e0', borderTop: 'none', overflow: 'hidden' }}>
            <ProgressivePreview {...props} />
          </div>
        </Tab.Item>
        <Tab.Item title="Code">
          <div style={{ border: '1px solid #e0e0e0', borderTop: 'none', padding: '1rem' }}>
            {finalLayout ? (
              <CodeBlock layout={finalLayout} />
            ) : (
              <div style={{ color: '#888', fontSize: '0.875rem', padding: '1rem' }}>
                {generating ? 'Generating… code appears once the layout is complete.' : 'No code yet.'}
              </div>
            )}
          </div>
        </Tab.Item>
      </Tab>
      {active === 0 && generating && (
        <div style={{ color: '#888', fontSize: '0.8rem', marginTop: '0.75rem' }}>
          Building the page section by section…
        </div>
      )}
    </div>
  )
}
