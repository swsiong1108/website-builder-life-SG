/**
 * Single source of truth for the component set.
 *
 * Every component listed here MUST be renderable by the frontend SchemaRenderer.
 * The generator prompt, the Zod allowlist, and the renderer all derive from this
 * list, so validation can never pass a component the UI would silently drop.
 */

export interface ComponentSpec {
  /** Component name — must match the SchemaRenderer switch + LifeSG naming. */
  name: string
  /** What the component is, shown to the LLM. */
  description: string
  /** Prop guide shown to the LLM (prop: explanation). */
  props: string
  /** Whether this component nests children. */
  container: boolean
}

export const COMPONENT_SPECS: ComponentSpec[] = [
  {
    name: 'Navbar',
    description: 'Top navigation bar. Use exactly one, as the first node.',
    props: 'brand (string, required), links (string[] of menu labels)',
    container: false,
  },
  {
    name: 'Hero',
    description: 'Large banner with a headline and optional call-to-action. Usually the second node.',
    props: 'title (string, required), subtitle (string), ctaLabel (string)',
    container: false,
  },
  {
    name: 'Section',
    description: 'A page section that groups related content. Put Grids, Text, Cards or Alerts inside it via children.',
    props: 'title (string), background ("white" | "light" | "accent")',
    container: true,
  },
  {
    name: 'Grid',
    description: 'Responsive column layout. Place Card children inside it. Must be used inside a Section.',
    props: 'columns (number: 2, 3 or 4)',
    container: true,
  },
  {
    name: 'Card',
    description: 'A content card with a title and description. Lives inside a Grid.',
    props: 'title (string, required), description (string), ctaLabel (string)',
    container: false,
  },
  {
    name: 'Text',
    description: 'A paragraph of text. Use inside a Section.',
    props: 'content (string, required), variant ("body" | "lead" | "caption")',
    container: false,
  },
  {
    name: 'Button',
    description: 'A standalone action button.',
    props: 'label (string, required), variant ("primary" | "secondary" | "outline")',
    container: false,
  },
  {
    name: 'Alert',
    description: 'A coloured callout for an important message. Use inside a Section.',
    props: 'message (string, required), type ("info" | "success" | "warning" | "error")',
    container: false,
  },
  {
    name: 'Footer',
    description: 'Page footer. Use exactly one, as the last node.',
    props: 'brand (string, required), links (string[]), copyright (string)',
    container: false,
  },
]

/** The allowlist: just the names. */
export const RENDERABLE_COMPONENTS: string[] = COMPONENT_SPECS.map((c) => c.name)

/** Human-readable catalog injected into the generator/repair system prompts. */
export function getComponentCatalog(): string {
  return COMPONENT_SPECS.map(
    (c) =>
      `- ${c.name}${c.container ? ' (container — may have children)' : ''}: ${c.description}\n    props: ${c.props}`
  ).join('\n')
}
