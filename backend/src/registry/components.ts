import { z } from 'zod'
import type { ComponentName } from './types'
import { RENDERABLE_COMPONENTS, SPEC_BY_NAME } from './catalog'

/**
 * The allowlist of components the generator may use and the validator accepts.
 *
 * This is intentionally identical to the set the frontend SchemaRenderer knows
 * how to render (see registry/catalog.ts). Keeping the two in lockstep means a
 * layout that passes validation is always fully renderable — the validator can
 * never wave through a component the UI would silently drop.
 *
 * The allowlist exists to prevent:
 * - LLM hallucinations (using components that don't exist or can't be rendered)
 * - Security issues (using internal or unsafe components)
 */
export let ALLOWED_COMPONENTS: ComponentName[] = [...RENDERABLE_COMPONENTS]

/**
 * Update the allowed components list (called after discovery).
 */
export function setAllowedComponents(components: string[]): void {
  ALLOWED_COMPONENTS = components as ComponentName[]
}

/**
 * Create a validation schema that uses the current allowed components.
 * Called by the pipeline after components are discovered.
 */
export function createLayoutSchema() {
  const LayoutNodeSchema: z.ZodType<any> = z.lazy(() =>
    z
      .object({
        id: z.string().min(1, 'Node id is required'),
        component: z
          .string()
          .refine(
            (val) => ALLOWED_COMPONENTS.includes(val as ComponentName),
            (val) => ({
              message: `Component "${val}" is not in the allowed list. Allowed: ${ALLOWED_COMPONENTS.join(', ')}`,
            })
          ),
        props: z.record(z.unknown()),
        children: z.array(LayoutNodeSchema).optional(),
      })
      // Second layer: validate props against the component's own schema. The
      // structural check above only proves the component name is allowed; this
      // proves the props are actually correct for that component (the part
      // constrained decoding alone cannot guarantee).
      .superRefine((node, ctx) => {
        const spec = SPEC_BY_NAME[node.component]
        if (!spec) return
        const result = spec.propsSchema.safeParse(node.props)
        if (!result.success) {
          for (const issue of result.error.issues) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['props', ...issue.path],
              message: `${node.component}: ${issue.message}`,
            })
          }
        }
      })
  )

  return z.object({
    pageTitle: z.string().min(1, 'Page title is required'),
    nodes: z.array(LayoutNodeSchema).min(1, 'At least one node is required'),
  })
}

/**
 * Get a fresh validation schema with the current allowed components.
 */
export function getLayoutSchema() {
  return createLayoutSchema()
}

// Export the initial schema (will be recreated after discovery)
export const LayoutSchemaZod = createLayoutSchema()

export type ValidatedLayout = z.infer<typeof LayoutSchemaZod>
