import React from 'react'
import ReactDOM from 'react-dom/client'
import { ThemeProvider } from 'styled-components'
import { LifeSGTheme } from '@lifesg/react-design-system/theme'
import App from './App'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider theme={LifeSGTheme}>
      <App />
    </ThemeProvider>
  </React.StrictMode>
)
