/**
 * Vector store abstraction.
 *
 * At this scale (a handful of components) an in-memory cosine search is correct
 * and fast. The point of the interface is that swapping in pgvector / Qdrant /
 * Weaviate at thousands of components is a one-class change — every caller
 * (the retrieve node) depends only on `VectorStore`, never on the backend.
 */

import { cosineSimilarity } from './embeddings'

export interface VectorRecord {
  id: string
  vector: number[]
  metadata: Record<string, unknown>
}

export interface QueryHit {
  id: string
  score: number
  metadata: Record<string, unknown>
}

export interface VectorStore {
  upsert(records: VectorRecord[]): void
  query(vector: number[], k: number): QueryHit[]
  size(): number
}

export class InMemoryVectorStore implements VectorStore {
  private records: VectorRecord[] = []

  upsert(records: VectorRecord[]): void {
    for (const rec of records) {
      const idx = this.records.findIndex((r) => r.id === rec.id)
      if (idx >= 0) this.records[idx] = rec
      else this.records.push(rec)
    }
  }

  query(vector: number[], k: number): QueryHit[] {
    return this.records
      .map((r) => ({ id: r.id, score: cosineSimilarity(vector, r.vector), metadata: r.metadata }))
      .sort((a, b) => b.score - a.score)
      .slice(0, k)
  }

  size(): number {
    return this.records.length
  }
}
