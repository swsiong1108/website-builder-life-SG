/**
 * Embeddings with a deterministic offline fallback.
 *
 * In production we use OpenAI embeddings. But so the retrieval pipeline can run
 * and be tested with no API key (CI, local dev, this repo's verification), we
 * fall back to a deterministic hashing vectorizer — a classic bag-of-words
 * feature hash, L2-normalized. It is not as good as a real model, but cosine
 * similarity over it still ranks components by term overlap, which is enough to
 * prove the wiring end-to-end. Set EMBEDDINGS_MODE=openai|local to force a mode.
 */

import { OpenAIEmbeddings } from '@langchain/openai'

const DIM = 384
const MODE = process.env.EMBEDDINGS_MODE // 'openai' | 'local' | undefined (auto)
const hasKey = !!process.env.OPENAI_API_KEY

export function usingOpenAI(): boolean {
  if (MODE === 'local') return false
  if (MODE === 'openai') return true
  return hasKey
}

let client: OpenAIEmbeddings | null = null
function openai(): OpenAIEmbeddings {
  if (!client) client = new OpenAIEmbeddings({ model: 'text-embedding-3-small' })
  return client
}

/** Deterministic, dependency-free fallback embedding. */
function localEmbed(text: string): number[] {
  const vec = new Array(DIM).fill(0)
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  for (const tok of tokens) {
    let h = 2166136261
    for (let i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    vec[Math.abs(h) % DIM] += 1
  }
  return normalize(vec)
}

function normalize(v: number[]): number[] {
  const mag = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1
  return v.map((x) => x / mag)
}

export async function embedDocuments(texts: string[]): Promise<number[][]> {
  if (usingOpenAI()) return openai().embedDocuments(texts)
  return texts.map(localEmbed)
}

export async function embedQuery(text: string): Promise<number[]> {
  if (usingOpenAI()) return openai().embedQuery(text)
  return localEmbed(text)
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1)
}
