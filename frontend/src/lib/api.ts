import type { LayoutSchema, ThinkingStep } from './types'

export interface GenerateResponse {
  layout?: LayoutSchema
  steps?: ThinkingStep[]
  error?: string
}

export async function generateLayout(prompt: string): Promise<GenerateResponse> {
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  })
  return res.json()
}
