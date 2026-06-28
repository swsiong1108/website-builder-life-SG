import React from 'react'
import type { ThinkingStep } from '../lib/types'

const NODE_LABELS: Record<string, string> = {
  guardrail: '🛡 Guardrail — safety + intent',
  planner:   '🗺 Planner — splitting into sections',
  retrieve:  '🔎 Retrieve — RAG component search',
  layout:    '🧩 Layout — assembling section',
  validate:  '✅ Validate — checking schema',
  repair:    '🔧 Repair — fixing errors',
  rules:     '📐 Design rules — constraint checks',
}

const STATUS_STYLE: Record<string, React.CSSProperties> = {
  done:    { color: '#2e7d32' },
  error:   { color: '#c62828' },
  running: { color: '#1565c0' },
}

export default function ThinkingSteps({ steps }: { steps: ThinkingStep[] }) {
  if (!steps.length) return null

  return (
    <div style={{
      background: '#f8f9fa', border: '1px solid #e0e0e0',
      borderRadius: '8px', padding: '1rem 1.25rem', marginBottom: '1rem',
    }}>
      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#888', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Pipeline steps
      </div>
      {steps.map((step, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: '0.3rem 0', fontSize: '0.875rem' }}>
          <span style={{ minWidth: '220px', fontWeight: 500 }}>
            {NODE_LABELS[step.node] ?? step.node}
          </span>
          <span style={STATUS_STYLE[step.status] ?? {}}>
            {step.status === 'done' ? '✓' : step.status === 'error' ? '✗' : '…'}
            {step.detail ? ` ${step.detail}` : ''}
          </span>
        </div>
      ))}
    </div>
  )
}
