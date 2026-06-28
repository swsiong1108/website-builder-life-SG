import React from 'react'
import PromptArea from './components/PromptArea'
import ResultTabs from './components/ResultTabs'
import { generateLayoutStream } from './lib/api'
import type { LayoutNode, LayoutSchema, PlannedSection, ThinkingStep } from './lib/types'

export default function App() {
  const [loading, setLoading] = React.useState(false)
  const [steps, setSteps] = React.useState<ThinkingStep[]>([])
  const [pageTitle, setPageTitle] = React.useState('')
  const [planned, setPlanned] = React.useState<PlannedSection[]>([])
  const [sectionsById, setSectionsById] = React.useState<Record<string, LayoutNode[]>>({})
  const [finalLayout, setFinalLayout] = React.useState<LayoutSchema | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const handleGenerate = async (prompt: string) => {
    setLoading(true)
    setError(null)
    setSteps([])
    setPageTitle('')
    setPlanned([])
    setSectionsById({})
    setFinalLayout(null)

    try {
      await generateLayoutStream(prompt, (ev) => {
        switch (ev.type) {
          case 'step':
            setSteps((s) => [...s, ev.step])
            break
          case 'plan':
            setPageTitle(ev.pageTitle)
            setPlanned(ev.sections)
            break
          case 'section':
            setSectionsById((m) => ({ ...m, [ev.id]: ev.nodes }))
            break
          case 'done':
            setFinalLayout(ev.layout)
            if (!pageTitle) setPageTitle(ev.layout.pageTitle)
            break
          case 'error':
            setError(ev.message)
            if (ev.steps) setSteps(ev.steps)
            break
        }
      })
    } catch {
      setError('Network error — is the backend running on :3001?')
    } finally {
      setLoading(false)
    }
  }

  const showResults = planned.length > 0 || finalLayout || steps.length > 0
  // First spinner only until the section plan (or a result) arrives.
  const showInitialSpinner = loading && planned.length === 0 && !finalLayout

  return (
    <div style={{ minHeight: '100vh', background: '#f7f7f7' }}>
      <div style={{ background: '#1c76d5', padding: '0 2rem', height: '56px', display: 'flex', alignItems: 'center' }}>
        <span style={{ color: '#fff', fontWeight: 700, fontSize: '1rem' }}>⚡ Web Builder SG</span>
      </div>

      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '2rem 1.5rem' }}>
        <div style={{ background: '#fff', borderRadius: '12px', padding: '2rem', boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: '2rem' }}>
          <PromptArea onGenerate={handleGenerate} loading={loading} />
        </div>

        {showInitialSpinner && (
          <div style={{ background: '#fff', borderRadius: '12px', padding: '2rem', boxShadow: '0 2px 12px rgba(0,0,0,0.06)', textAlign: 'center' }}>
            <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>⚙️</div>
            <div style={{ fontWeight: 600, color: '#1a1a1a', marginBottom: '0.25rem' }}>Planning your site…</div>
            <div style={{ color: '#888', fontSize: '0.875rem' }}>Guardrail → Plan → Retrieve → Layout (streaming)</div>
            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'center', gap: '6px' }}>
              {[0, 1, 2].map((i) => (
                <span key={i} style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#1c76d5', display: 'inline-block', animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite` }} />
              ))}
            </div>
            <style>{`@keyframes pulse {0%,80%,100%{transform:scale(.6);opacity:.4}40%{transform:scale(1);opacity:1}}`}</style>
          </div>
        )}

        {error && (
          <div style={{ background: '#fff3f3', border: '1px solid #ffcdd2', borderRadius: '12px', padding: '1.5rem', color: '#c62828', marginBottom: '1rem' }}>
            <strong>Error:</strong> {error}
          </div>
        )}

        {showResults && !showInitialSpinner && (
          <div style={{ background: '#fff', borderRadius: '12px', padding: '2rem', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}>
            <ResultTabs
              pageTitle={pageTitle}
              planned={planned}
              sectionsById={sectionsById}
              steps={steps}
              finalLayout={finalLayout}
              generating={loading}
            />
          </div>
        )}
      </div>
    </div>
  )
}
