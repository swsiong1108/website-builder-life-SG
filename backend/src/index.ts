import express from 'express'
import cors from 'cors'
import { config, validateConfig } from './config'
import { generateRoute } from './routes/generate'
import { initializeComponents } from './registry/components-init'

// Validate configuration before starting
validateConfig()

const app = express()

app.use(cors({ origin: config.frontendUrl }))
app.use(express.json())
app.use('/api', generateRoute)

// Initialize component discovery on startup
initializeComponents()

app.listen(config.port, () => {
  console.log(`Backend running on http://localhost:${config.port}`)
})
