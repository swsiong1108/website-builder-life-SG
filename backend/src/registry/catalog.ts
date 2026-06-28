import { z } from 'zod'

/**
 * Single source of truth: the component registry.
 *
 * Every component is registered once with:
 *   - a human description + prop guide (fed to the generating LLM)
 *   - a Zod `props` schema (precise, per-component runtime validation)
 *   - a `jsonProps` fragment (used to build the strict structured-output schema)
 *
 * The frontend SchemaRenderer renders exactly this set, so a layout that
 * validates is always fully renderable. Adding a component is a one-place
 * change here (+ a render branch) — which is why we scale the supported set
 * deliberately to *presentational* components rather than allowlisting every
 * LifeSG export (many are interactive/stateful and need real data + handlers).
 */

/** JSON-schema fragment for one prop, kept strict-mode compatible. */
type JsonProp =
  | { type: 'string' }
  | { type: 'number' }
  | { type: 'string'; enum: string[] }
  | { type: 'array'; items: { type: 'string' } }
  | { type: 'array'; items: { type: 'object'; properties: Record<string, { type: 'string' }>; required: string[]; additionalProperties: false } }

export interface ComponentSpec {
  name: string
  description: string
  props: string
  container: boolean
  /** Retrieval tags — drive both filtering and the embedding text. */
  tags: string[]
  /** Per-component runtime validation. */
  propsSchema: z.ZodTypeAny
  /** Per-prop JSON-schema fragments, merged into the strict response schema. */
  jsonProps: Record<string, JsonProp>
}

const bgEnum = ['white', 'light', 'accent'] as const
const textVariant = ['body', 'lead', 'caption'] as const
const btnVariant = ['primary', 'secondary', 'outline'] as const
const alertType = ['info', 'success', 'warning', 'error'] as const

export const COMPONENT_SPECS: ComponentSpec[] = [
  {
    name: 'Navbar',
    description: 'Top navigation bar. Use exactly one, as the first node.',
    props: 'brand (string, required), links (string[] of menu labels)',
    container: false,
    tags: ['navigation', 'header', 'menu', 'top bar', 'links'],
    propsSchema: z.object({ brand: z.string().min(1), links: z.array(z.string()).optional() }),
    jsonProps: { brand: { type: 'string' }, links: { type: 'array', items: { type: 'string' } } },
  },
  {
    name: 'Hero',
    description: 'Large banner with a headline and optional call-to-action. Usually the second node.',
    props: 'title (string, required), subtitle (string), ctaLabel (string)',
    container: false,
    tags: ['hero', 'banner', 'headline', 'call to action', 'intro', 'landing'],
    propsSchema: z.object({
      title: z.string().min(1),
      subtitle: z.string().optional(),
      ctaLabel: z.string().optional(),
    }),
    jsonProps: { title: { type: 'string' }, subtitle: { type: 'string' }, ctaLabel: { type: 'string' } },
  },
  {
    name: 'Section',
    description: 'A page section grouping related content. Put Grids, Text, Cards, Alerts or Accordions in its children.',
    props: 'title (string), background ("white" | "light" | "accent")',
    container: true,
    tags: ['section', 'content group', 'container', 'band', 'block'],
    propsSchema: z.object({ title: z.string().optional(), background: z.enum(bgEnum).optional() }),
    jsonProps: { title: { type: 'string' }, background: { type: 'string', enum: [...bgEnum] } },
  },
  {
    name: 'Grid',
    description: 'Responsive column layout. Place Card children inside it. Must be used inside a Section.',
    props: 'columns (number: 2, 3 or 4)',
    container: true,
    tags: ['grid', 'columns', 'layout', 'cards row', 'features grid'],
    propsSchema: z.object({ columns: z.number().int().min(2).max(4) }),
    jsonProps: { columns: { type: 'number' } },
  },
  {
    name: 'Card',
    description: 'A content card with a title and description. Lives inside a Grid.',
    props: 'title (string, required), description (string), ctaLabel (string)',
    container: false,
    tags: ['card', 'feature', 'tile', 'content card', 'service', 'pricing'],
    propsSchema: z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      ctaLabel: z.string().optional(),
    }),
    jsonProps: { title: { type: 'string' }, description: { type: 'string' }, ctaLabel: { type: 'string' } },
  },
  {
    name: 'Text',
    description: 'A paragraph of text. Use inside a Section.',
    props: 'content (string, required), variant ("body" | "lead" | "caption")',
    container: false,
    tags: ['text', 'paragraph', 'copy', 'description', 'about'],
    propsSchema: z.object({ content: z.string().min(1), variant: z.enum(textVariant).optional() }),
    jsonProps: { content: { type: 'string' }, variant: { type: 'string', enum: [...textVariant] } },
  },
  {
    name: 'Button',
    description: 'A standalone action button.',
    props: 'label (string, required), variant ("primary" | "secondary" | "outline")',
    container: false,
    tags: ['button', 'action', 'cta', 'call to action', 'link'],
    propsSchema: z.object({ label: z.string().min(1), variant: z.enum(btnVariant).optional() }),
    jsonProps: { label: { type: 'string' }, variant: { type: 'string', enum: [...btnVariant] } },
  },
  {
    name: 'Alert',
    description: 'A coloured callout for an important message. Use inside a Section.',
    props: 'message (string, required), type ("info" | "success" | "warning" | "error")',
    container: false,
    tags: ['alert', 'callout', 'notice', 'message', 'warning', 'info'],
    propsSchema: z.object({ message: z.string().min(1), type: z.enum(alertType).optional() }),
    jsonProps: { message: { type: 'string' }, type: { type: 'string', enum: [...alertType] } },
  },
  {
    name: 'Accordion',
    description: 'Expandable Q&A list — ideal for an FAQ section. Use inside a Section.',
    props: 'title (string), items (array of { question (string), answer (string) })',
    container: false,
    tags: ['accordion', 'faq', 'questions', 'expandable', 'collapse', 'help'],
    propsSchema: z.object({
      title: z.string().optional(),
      items: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) })).min(1),
    }),
    jsonProps: {
      title: { type: 'string' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: { question: { type: 'string' }, answer: { type: 'string' } },
          required: ['question', 'answer'],
          additionalProperties: false,
        },
      },
    },
  },
  {
    name: 'NotificationBanner',
    description: 'A full-width announcement banner. Use at most one, near the top under the Navbar.',
    props: 'message (string, required)',
    container: false,
    tags: ['notification', 'banner', 'announcement', 'alert bar', 'promo'],
    propsSchema: z.object({ message: z.string().min(1) }),
    jsonProps: { message: { type: 'string' } },
  },
  {
    name: 'Footer',
    description: 'Page footer. Use exactly one, as the last node.',
    props: 'brand (string, required), links (string[]), copyright (string)',
    container: false,
    tags: ['footer', 'bottom', 'links', 'copyright', 'site map'],
    propsSchema: z.object({
      brand: z.string().min(1),
      links: z.array(z.string()).optional(),
      copyright: z.string().optional(),
    }),
    jsonProps: {
      brand: { type: 'string' },
      links: { type: 'array', items: { type: 'string' } },
      copyright: { type: 'string' },
    },
  },
]

/** Fast lookup of a spec by component name. */
export const SPEC_BY_NAME: Record<string, ComponentSpec> = Object.fromEntries(
  COMPONENT_SPECS.map((s) => [s.name, s])
)

/** The allowlist: just the names. */
export const RENDERABLE_COMPONENTS: string[] = COMPONENT_SPECS.map((c) => c.name)

/**
 * The composed retrieval document for a component (see §5 of the architecture
 * doc): name + description + tags + prop names. This — not raw source code — is
 * what gets embedded, because it describes what the component is *for*.
 */
export function embedTextFor(spec: ComponentSpec): string {
  const propNames = Object.keys(spec.jsonProps).join(', ')
  return `${spec.name}. ${spec.description} Tags: ${spec.tags.join(', ')}. Props: ${propNames}.`
}

/** Human-readable catalog injected into the generator/repair system prompts.
 *  Optionally filtered to a subset (e.g. the components retrieved for a section). */
export function getComponentCatalog(names?: string[]): string {
  const specs = names ? COMPONENT_SPECS.filter((c) => names.includes(c.name)) : COMPONENT_SPECS
  return specs
    .map(
      (c) =>
        `- ${c.name}${c.container ? ' (container — may have children)' : ''}: ${c.description}\n    props: ${c.props}`
    )
    .join('\n')
}
