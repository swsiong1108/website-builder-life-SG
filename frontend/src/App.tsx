import React from 'react'
import PromptArea from './components/PromptArea'
import ResultTabs from './components/ResultTabs'
import { generateLayout } from './lib/api'
import type { LayoutSchema, ThinkingStep } from './lib/types'

export default function App() {
  const [loading, setLoading] = React.useState(false)
  const [layout, setLayout] = React.useState<LayoutSchema | null>(null)
  const [steps, setSteps] = React.useState<ThinkingStep[]>([])
  const [error, setError] = React.useState<string | null>(null)

  const handleGenerate = async (prompt: string) => {
    setLoading(true)
    setError(null)
    setLayout(null)
    setSteps([])

    try {
      const res = await generateLayout(prompt)
      if (res.error) {
        setError(res.error)
        setSteps(res.steps ?? [])
      } else if (res.layout) {
        setLayout(res.layout)
        setSteps(res.steps ?? [])
      }
    } catch {
      setError('Network error — is the backend running on :3001?')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f7f7f7' }}>
      {/* Header bar */}
      <div style={{
        background: '#1c76d5', padding: '0 2rem', height: '56px',
        display: 'flex', alignItems: 'center',
      }}>
        <span style={{ color: '#fff', fontWeight: 700, fontSize: '1rem' }}>⚡ Web Builder SG</span>
      </div>

      {/* Main content */}
      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '2rem 1.5rem' }}>
        <div style={{
          background: '#fff', borderRadius: '12px', padding: '2rem',
          boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: '2rem',
        }}>
          <PromptArea onGenerate={handleGenerate} loading={loading} />
        </div>

        {/* Loading state */}
        {loading && (
          <div style={{
            background: '#fff', borderRadius: '12px', padding: '2rem',
            boxShadow: '0 2px 12px rgba(0,0,0,0.06)', textAlign: 'center',
          }}>
            <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>⚙️</div>
            <div style={{ fontWeight: 600, color: '#1a1a1a', marginBottom: '0.25rem' }}>Running pipeline…</div>
            <div style={{ color: '#888', fontSize: '0.875rem' }}>
              Components → Guardrail → Generate → Validate (→ Repair if needed)
            </div>
            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'center', gap: '6px' }}>
              {[0, 1, 2].map((i) => (
                <span key={i} style={{
                  width: '8px', height: '8px', borderRadius: '50%', background: '#1c76d5',
                  display: 'inline-block',
                  animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
                }} />
              ))}
            </div>
            <style>{`
              @keyframes pulse {
                0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
                40% { transform: scale(1); opacity: 1; }
              }
            `}</style>
          </div>
        )}

        {/* Error state */}
        {error && !loading && (
          <div style={{
            background: '#fff3f3', border: '1px solid #ffcdd2', borderRadius: '12px',
            padding: '1.5rem', color: '#c62828',
          }}>
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Results */}
        {layout && !loading && (
          <div style={{
            background: '#fff', borderRadius: '12px', padding: '2rem',
            boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
          }}>
            <ResultTabs layout={layout} steps={steps} />
          </div>
        )}
      </div>
    </div>
  )
}
