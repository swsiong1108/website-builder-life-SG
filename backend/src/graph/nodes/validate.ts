import { getLayoutSchema } from '../../registry/components'
import type { State } from '../state'

export async function validateNode(state: State) {
  if (!state.layout) {
    return {
      errors: ['No layout to validate'],
      steps: [{ node: 'validate', status: 'error' as const, detail: 'Layout is null' }],
    }
  }

  // Get fresh schema with discovered components
  const schema = getLayoutSchema()
  const result = schema.safeParse(state.layout)

  if (result.success) {
    return {
      errors: [],
      steps: [{ node: 'validate', status: 'done' as const, detail: 'Schema valid ✓' }],
    }
  }

  // Format Zod errors into readable strings to feed back to the repair node
  const errorMessages = result.error.issues.map((issue) => {
    const path = issue.path.join('.')
    return `[${path}] ${issue.message}`
  })

  return {
    errors: errorMessages,
    retries: state.retries + 1,
    steps: [{
      node: 'validate',
      status: 'error' as const,
      detail: `${errorMessages.length} validation error(s) — retry ${state.retries + 1}/2`,
    }],
  }
}
