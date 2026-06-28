/**
 * Resolves the set of LifeSG-backed components the builder supports.
 *
 * Earlier this scraped every export out of the installed package's index.d.ts,
 * which surfaced 60+ names the renderer could not draw — so the validator would
 * pass layouts that rendered blank. We now return the curated, fully-renderable
 * set from registry/catalog.ts, which is the single source of truth shared by
 * the generator prompt, the Zod allowlist, and the frontend renderer.
 */

import { RENDERABLE_COMPONENTS } from './catalog'

export async function discoverComponents(): Promise<string[]> {
  return [...RENDERABLE_COMPONENTS]
}

let cachedComponents: string[] | null = null

export async function getAvailableComponents(): Promise<string[]> {
  if (cachedComponents) return cachedComponents
  cachedComponents = await discoverComponents()
  return cachedComponents
}

export function clearCache(): void {
  cachedComponents = null
}
