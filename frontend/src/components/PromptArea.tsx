import React from 'react'
import { Button, Typography } from '@lifesg/react-design-system'

const { HeadingLG, BodyMD, BodySM } = Typography

interface Props {
  onGenerate: (prompt: string) => void
  loading: boolean
}

const EXAMPLES = [
  'A government portal for applying housing grants in Singapore',
  'A portfolio site for a UX designer with case studies and contact',
  'A landing page for a healthy meal delivery startup',
  'A corporate site for a fintech company with pricing and team sections',
]

export default function PromptArea({ onGenerate, loading }: Props) {
  const [prompt, setPrompt] = React.useState('')

  const handleSubmit = () => {
    if (prompt.trim()) onGenerate(prompt.trim())
  }

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit()
  }

  return (
    <div>
      <HeadingLG style={{ marginBottom: '0.5rem' }}>Web Builder SG</HeadingLG>
      <BodyMD style={{ color: '#666', marginBottom: '1.5rem' }}>
        Describe the website you want — get a live preview using the LifeSG design system.
      </BodyMD>

      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={handleKey}
        placeholder="e.g. A government portal for applying CPF housing grants, with a hero section, eligibility checker, and FAQ..."
        rows={5}
        style={{
          width: '100%', padding: '0.875rem 1rem', fontSize: '0.95rem',
          border: '2px solid #e0e0e0', borderRadius: '8px', resize: 'vertical',
          fontFamily: 'inherit', lineHeight: 1.6, outline: 'none',
          transition: 'border-color 0.2s', boxSizing: 'border-box',
        }}
        onFocus={(e) => (e.target.style.borderColor = '#1c76d5')}
        onBlur={(e) => (e.target.style.borderColor = '#e0e0e0')}
        disabled={loading}
      />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <BodySM style={{ color: '#999' }}>⌘ + Enter to generate</BodySM>
        <Button.Default
          styleType="default"
          onClick={handleSubmit}
          disabled={loading || !prompt.trim()}
        >
          {loading ? 'Generating…' : 'Generate UI'}
        </Button.Default>
      </div>

      <div style={{ marginTop: '1.25rem' }}>
        <BodySM style={{ color: '#888', marginBottom: '0.5rem', display: 'block' }}>Try an example:</BodySM>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => setPrompt(ex)}
              disabled={loading}
              style={{
                padding: '4px 10px', borderRadius: '20px', border: '1px solid #d0d0d0',
                background: '#f5f5f5', color: '#555', cursor: 'pointer', fontSize: '0.78rem',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#e8f0fe'
                e.currentTarget.style.borderColor = '#1c76d5'
                e.currentTarget.style.color = '#1c76d5'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = '#f5f5f5'
                e.currentTarget.style.borderColor = '#d0d0d0'
                e.currentTarget.style.color = '#555'
              }}
            >
              {ex.length > 50 ? ex.slice(0, 50) + '…' : ex}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
