import React from 'react'
import type { LayoutSchema, ThinkingStep } from '../lib/types'
import SchemaRenderer from './SchemaRenderer'
import CodeBlock from './CodeBlock'
import ThinkingSteps from './ThinkingSteps'
import { Tab, Typography } from '@lifesg/react-design-system'

const { HeadingMD } = Typography

interface Props {
  layout: LayoutSchema
  steps: ThinkingStep[]
}

export default function ResultTabs({ layout, steps }: Props) {
  const [active, setActive] = React.useState(0)

  return (
    <div style={{ marginTop: '2rem' }}>
      <ThinkingSteps steps={steps} />
      <HeadingMD style={{ margin: '0 0 1rem' }}>{layout.pageTitle}</HeadingMD>

      <Tab
        initialActive={0}
        onTabClick={(_title, index) => setActive(index)}
      >
        <Tab.Item title="Preview">
          <div style={{ border: '1px solid #e0e0e0', borderTop: 'none', overflow: 'hidden' }}>
            <SchemaRenderer nodes={layout.nodes} />
          </div>
        </Tab.Item>
        <Tab.Item title="Code">
          <div style={{ border: '1px solid #e0e0e0', borderTop: 'none', padding: '1rem' }}>
            <CodeBlock layout={layout} />
          </div>
        </Tab.Item>
      </Tab>
    </div>
  )
}
