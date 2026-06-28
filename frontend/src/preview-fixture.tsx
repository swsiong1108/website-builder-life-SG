import React from 'react'
import ReactDOM from 'react-dom/client'
import { ThemeProvider } from 'styled-components'
import { LifeSGTheme } from '@lifesg/react-design-system/theme'
import SchemaRenderer from './components/SchemaRenderer'
import { sampleLayout } from './__fixtures__/sample-layout'

/**
 * A standalone page that renders the fixed sample layout with the same theme
 * setup as the real app. Playwright loads this to verify the renderer in a real
 * browser without involving the backend or the LLM.
 */
ReactDOM.createRoot(document.getElementById('root')!).render(
  <ThemeProvider theme={LifeSGTheme}>
    <main data-testid="fixture">
      <SchemaRenderer nodes={sampleLayout.nodes} />
    </main>
  </ThemeProvider>
)
