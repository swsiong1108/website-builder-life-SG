/**
 * The component index: embed every component's retrieval document once, keep
 * the vectors in a VectorStore, and expose `retrieve()` for the pipeline.
 *
 * This is the small-scale stand-in for the indexing pipeline in the
 * architecture doc (§10): at thousands of components it becomes a GitHub-driven
 * async job writing to pgvector; here it runs once at startup over the in-repo
 * catalog. The retrieve() contract is identical either way.
 */

import { COMPONENT_SPECS, SPEC_BY_NAME, embedTextFor, type ComponentSpec } from '../registry/catalog'
import { embedDocuments, embedQuery, usingOpenAI } from './embeddings'
import { InMemoryVectorStore, type VectorStore } from './vector-store'

let store: VectorStore | null = null
let building: Promise<VectorStore> | null = null

export async function ensureIndex(): Promise<VectorStore> {
  if (store) return store
  if (building) return building

  building = (async () => {
    const texts = COMPONENT_SPECS.map(embedTextFor)
    const vectors = await embedDocuments(texts)
    const s = new InMemoryVectorStore()
    s.upsert(
      COMPONENT_SPECS.map((spec, i) => ({
        id: spec.name,
        vector: vectors[i],
        metadata: { name: spec.name, tags: spec.tags, container: spec.container },
      }))
    )
    store = s
    console.log(
      `[rag] indexed ${s.size()} components (${usingOpenAI() ? 'openai' : 'local'} embeddings)`
    )
    return s
  })()

  return building
}

export interface Retrieved {
  spec: ComponentSpec
  score: number
}

/**
 * Retrieve the top-K components for a section intent. At scale this would be a
 * hybrid filter+semantic+rerank (§5); here it's the semantic step, which is the
 * part that has to exist once the catalog stops fitting in the prompt.
 */
export async function retrieve(query: string, k = 6): Promise<Retrieved[]> {
  const s = await ensureIndex()
  const qv = await embedQuery(query)
  return s
    .query(qv, k)
    .map((hit) => ({ spec: SPEC_BY_NAME[hit.id], score: hit.score }))
    .filter((r) => !!r.spec)
}
