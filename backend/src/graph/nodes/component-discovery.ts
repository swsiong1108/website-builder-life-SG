/**
 * Component discovery node - discovers available LifeSG components.
 * Runs before guardrail to ensure LLM knows what components are available.
 */

import { ALLOWED_COMPONENTS, setAllowedComponents, createLayoutSchema } from '../../registry/components'
import { discoverComponents } from '../../registry/lifesg-discovery'
import type { State } from '../state'

export async function componentDiscoveryNode(state: State) {
  try {
    const startTime = Date.now()

    // Discover components from GitHub/cache
    const discoveredComponents = await discoverComponents()

    // Update allowed components if discovery succeeded
    if (discoveredComponents && discoveredComponents.length > 0) {
      setAllowedComponents(discoveredComponents)
    }

    const duration = Date.now() - startTime
    const componentCount = ALLOWED_COMPONENTS.length

    return {
      steps: [{
        node: 'component-discovery',
        status: 'done' as const,
        detail: `Found ${componentCount} components (${duration}ms)`,
      }],
    }
  } catch (err) {
    console.warn('[discovery] Error discovering components:', err)
    // Don't fail the pipeline, just log and continue with defaults
    return {
      steps: [{
        node: 'component-discovery',
        status: 'done' as const,
        detail: `Using ${ALLOWED_COMPONENTS.length} default components`,
      }],
    }
  }
}
