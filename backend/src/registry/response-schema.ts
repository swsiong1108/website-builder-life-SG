/**
 * Builds the JSON Schema handed to OpenAI Structured Outputs (strict mode).
 *
 * Strict mode uses constrained decoding: the model physically cannot emit a
 * token that breaks this schema, so the layout is guaranteed well-formed before
 * our Zod pass even runs. Strict mode has rules we must honour here:
 *   - every object sets additionalProperties:false
 *   - every property is listed in "required" (optionality is expressed as a
 *     union with null, not by omission)
 *   - recursion is expressed with $defs + $ref
 *
 * Because a single `props` object must serve every component, we merge all
 * per-component prop fragments into one object. Where a prop name is shared by
 * components with *different* shapes (e.g. `variant`), we widen it to a plain
 * string here — the precise per-component check still happens in Zod
 * (registry/components.ts). Strict mode guarantees structure + vocabulary; Zod
 * guarantees per-component semantics.
 */

import { COMPONENT_SPECS, RENDERABLE_COMPONENTS } from './catalog'

type Json = Record<string, any>

const nullable = (schema: Json): Json => ({ anyOf: [schema, { type: 'null' }] })

/** Merge every component's jsonProps; widen conflicting names to string. */
function mergedProps(): { properties: Json; required: string[] } {
  const seen: Record<string, Json> = {}
  for (const spec of COMPONENT_SPECS) {
    for (const [key, frag] of Object.entries(spec.jsonProps)) {
      if (!(key in seen)) {
        seen[key] = frag
      } else if (JSON.stringify(seen[key]) !== JSON.stringify(frag)) {
        seen[key] = { type: 'string' } // shared name, differing shape → widen
      }
    }
  }

  const properties: Json = {}
  for (const [key, frag] of Object.entries(seen)) properties[key] = nullable(frag)
  return { properties, required: Object.keys(seen) }
}

export function buildResponseSchema(allowed: string[] = RENDERABLE_COMPONENTS): Json {
  const props = mergedProps()
  const componentEnum = allowed.length ? allowed : RENDERABLE_COMPONENTS

  return {
    type: 'object',
    additionalProperties: false,
    required: ['pageTitle', 'nodes'],
    properties: {
      pageTitle: { type: 'string' },
      nodes: { type: 'array', items: { $ref: '#/$defs/node' } },
    },
    $defs: {
      node: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'component', 'props', 'children'],
        properties: {
          id: { type: 'string' },
          component: { type: 'string', enum: [...componentEnum] },
          props: {
            type: 'object',
            additionalProperties: false,
            required: props.required,
            properties: props.properties,
          },
          children: nullable({ type: 'array', items: { $ref: '#/$defs/node' } }),
        },
      },
    },
  }
}
