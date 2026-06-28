import { Router } from 'express'
import { runGenerate, runGenerateCollected } from '../graph/run'

export const generateRoute = Router()

/**
 * Streaming generation (default). Emits Server-Sent Events as the pipeline runs:
 *   step  — a pipeline/thinking step
 *   plan  — the planned section list (client renders skeletons)
 *   section — one finished, validated section (client renders it immediately)
 *   done  — the full assembled layout
 *   error — a terminal error
 *
 * This is what lets the page build progressively in the UI instead of appearing
 * all at once when the whole run finishes.
 */
generateRoute.post('/generate/stream', async (req, res) => {
  const { prompt } = req.body as { prompt?: string }
  if (!prompt?.trim()) return res.status(400).json({ error: 'Prompt is required' })

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders?.()

  const send = (event: unknown) => res.write(`data: ${JSON.stringify(event)}\n\n`)

  try {
    for await (const ev of runGenerate(prompt.trim())) send(ev)
  } catch (err) {
    console.error('[stream error]', err)
    send({ type: 'error', message: 'Internal server error' })
  } finally {
    res.write('event: end\ndata: {}\n\n')
    res.end()
  }
})

/** Non-streaming fallback: returns the full layout in one JSON response. */
generateRoute.post('/generate', async (req, res) => {
  const { prompt } = req.body as { prompt?: string }
  if (!prompt?.trim()) return res.status(400).json({ error: 'Prompt is required' })

  try {
    const { layout, steps, error } = await runGenerateCollected(prompt.trim())
    if (error) return res.status(422).json({ error, steps })
    if (!layout) return res.status(422).json({ error: 'No layout produced', steps })
    return res.json({ layout, steps })
  } catch (err) {
    console.error('[pipeline error]', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
})
