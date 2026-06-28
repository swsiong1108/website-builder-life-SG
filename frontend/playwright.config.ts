import { defineConfig } from '@playwright/test'

/**
 * Renders the fixed sample layout in a real browser and verifies it. The
 * webServer block boots Vite automatically, so `npm run test:e2e` is one
 * command. No backend or API key is involved — this checks the renderer only.
 */
export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:5173',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
