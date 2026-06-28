/**
 * Component initialization - discovers and caches available LifeSG components.
 * This runs once on server startup.
 */

import { setAllowedComponents, createLayoutSchema } from './components'
import { discoverComponents } from './lifesg-discovery'

let initialized = false

export async function initializeComponents(): Promise<void> {
  if (initialized) return

  try {
    console.log('[init] Discovering LifeSG components...')
    const components = await discoverComponents()

    if (components && components.length > 0) {
      setAllowedComponents(components)
      console.log(`[init] ✓ Component discovery complete: ${components.length} components available`)
      console.log(`[init]   Examples: ${components.slice(0, 5).join(', ')}...`)
      initialized = true
    }
  } catch (err) {
    console.warn('[init] Component discovery failed, using defaults')
    console.error(err)
    initialized = true
  }
}

export function isInitialized(): boolean {
  return initialized
}
