import React from 'react'
import type { LayoutSchema } from '../lib/types'

// Converts a LayoutNode to pseudo-JSX for display
function nodeToJsx(node: any, indent = 0): string {
  const pad = '  '.repeat(indent)
  const { component, props, children } = node

  const propsStr = Object.entries(props ?? {})
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
    .join(' ')

  if (!children?.length) {
    return `${pad}<${component} ${propsStr} />`
  }

  const childLines = children.map((c: any) => nodeToJsx(c, indent + 1)).join('\n')
  return `${pad}<${component} ${propsStr}>\n${childLines}\n${pad}</${component}>`
}

function schemaToJsx(schema: LayoutSchema): string {
  const nodes = schema.nodes.map((n) => nodeToJsx(n, 2)).join('\n\n')
  return `// Generated layout: ${schema.pageTitle}\n// Components: LifeSG React Design System\n\nexport default function GeneratedPage() {\n  return (\n    <div>\n\n${nodes}\n\n    </div>\n  )\n}`
}

export default function CodeBlock({ layout }: { layout: LayoutSchema }) {
  const [view, setView] = React.useState<'jsx' | 'json'>('jsx')
  const code = view === 'jsx' ? schemaToJsx(layout) : JSON.stringify(layout, null, 2)

  const copy = () => navigator.clipboard.writeText(code)

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', alignItems: 'center' }}>
        {(['jsx', 'json'] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            style={{
              padding: '4px 12px', borderRadius: '4px', border: '1px solid #ccc',
              background: view === v ? '#1c76d5' : '#fff',
              color: view === v ? '#fff' : '#333',
              cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600,
            }}
          >
            {v.toUpperCase()}
          </button>
        ))}
        <button
          onClick={copy}
          style={{ marginLeft: 'auto', padding: '4px 12px', borderRadius: '4px', border: '1px solid #ccc', background: '#fff', cursor: 'pointer', fontSize: '0.8rem' }}
        >
          Copy
        </button>
      </div>
      <pre style={{
        background: '#1e1e1e', color: '#d4d4d4', padding: '1.25rem',
        borderRadius: '8px', overflow: 'auto', fontSize: '0.8rem',
        lineHeight: 1.6, margin: 0, maxHeight: '500px',
        fontFamily: 'ui-monospace, monospace',
      }}>
        {code}
      </pre>
    </div>
  )
}
