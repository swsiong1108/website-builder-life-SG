import type { GenEvent, LayoutSchema, ThinkingStep } from './types'

export interface GenerateResponse {
  layout?: LayoutSchema
  steps?: ThinkingStep[]
  error?: string
}

/** Non-streaming fallback. */
export async function generateLayout(prompt: string): Promise<GenerateResponse> {
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  })
  return res.json()
}

/**
 * Streaming generation. Reads the SSE response and invokes `onEvent` for each
 * event as it arrives, so the UI can render sections progressively. Falls back
 * to the non-streaming endpoint if the stream can't be opened.
 */
export async function generateLayoutStream(
  prompt: string,
  onEvent: (event: GenEvent) => void
): Promise<void> {
  const res = await fetch('/api/generate/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  })

  if (!res.ok || !res.body) {
    // Fallback: one-shot request, replay as events.
    const data = await generateLayout(prompt)
    if (data.error) onEvent({ type: 'error', message: data.error, steps: data.steps })
    else if (data.layout) onEvent({ type: 'done', layout: data.layout })
    return
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    // SSE frames are separated by a blank line.
    const frames = buffer.split('\n\n')
    buffer = frames.pop() ?? ''
    for (const frame of frames) {
      const line = frame.split('\n').find((l) => l.startsWith('data:'))
      if (!line) continue
      const json = line.slice(5).trim()
      if (!json) continue
      try {
        onEvent(JSON.parse(json) as GenEvent)
      } catch {
        /* ignore keep-alive / malformed frames */
      }
    }
  }
}
