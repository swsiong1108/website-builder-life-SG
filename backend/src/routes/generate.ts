import { Router } from 'express'
import { pipeline } from '../graph/pipeline'

export const generateRoute = Router()

generateRoute.post('/generate', async (req, res) => {
  const { prompt } = req.body as { prompt?: string }

  if (!prompt?.trim()) {
    return res.status(400).json({ error: 'Prompt is required' })
  }

  try {
    const result = await pipeline.invoke({ prompt: prompt.trim() })

    if (result.blocked) {
      return res.status(422).json({
        error: 'Your prompt was blocked by the safety guardrail.',
        steps: result.steps,
      })
    }

    if (result.errors.length > 0) {
      return res.status(422).json({
        error: 'Could not generate a valid layout after retries.',
        steps: result.steps,
      })
    }

    return res.json({ layout: result.layout, steps: result.steps })
  } catch (err) {
    console.error('[pipeline error]', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
})
