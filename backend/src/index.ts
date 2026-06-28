import express from 'express'
import cors from 'cors'
import { config, validateConfig } from './config'
import { generateRoute } from './routes/generate'
import { ensureIndex } from './rag'

// Validate configuration before starting
validateConfig()

const app = express()

app.use(cors({ origin: config.frontendUrl }))
app.use(express.json())
app.use('/api', generateRoute)

// Build the component vector index on startup so the first request is fast.
ensureIndex().catch((err) => console.error('[rag] index build failed:', err))

app.listen(config.port, () => {
  console.log(`Backend running on http://localhost:${config.port}`)
})
