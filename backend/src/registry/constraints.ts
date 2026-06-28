import type { LayoutNode, LayoutSchema } from './types'

/**
 * Design Constraint Engine (deterministic).
 *
 * Two jobs, both rule-based — no LLM:
 *  1. `DESIGN_GUIDELINES` is injected into generation prompts as *guidance*
 *     (the "Design Constraint" context the model should respect).
 *  2. `applyDesignConstraints` runs after assembly as *enforcement* — it checks
 *     whole-page rules the per-section generator can't see (a page starts with a
 *     Navbar, ends with a Footer, has a Hero, no empty Sections, one banner),
 *     auto-fixes what's safe to fix, and reports the rest as warnings.
 *
 * Pairing deterministic constraints (here) with the deterministic renderer keeps
 * the creative LLM bracketed by rules on both sides.
 */

export const DESIGN_GUIDELINES = [
  'Open with a Navbar and close with a Footer.',
  'Include exactly one Hero near the top.',
  'Every Section must contain real content — a Grid of Cards, a Timeline, an Accordion, Text, Stats or a CTA. Never a heading on its own.',
  'Use Alert ONLY for a genuine warning, status or important notice — never as a container for ordinary paragraph text. For normal copy use Text.',
  'Image and Gallery render placeholder photos automatically — use them for visual, portfolio, case-study or screenshot content (you do not need real image URLs; any src is replaced with a dummy image).',
  'For a closing "get in touch" / "work with us" / "contact" section, use a CTA (heading + button) or ContactInfo so there is a clear action — not a single sentence.',
  'Use a VARIETY of components across the page — do NOT make every section a Grid of Cards. Match the component to the section purpose: Timeline for how-it-works, Stat for metrics, Testimonial for reviews, PricingCard for plans, TeamMember for the team, Accordion for FAQ, LogoStrip for "trusted by", CTA or Newsletter for conversion, ContactInfo for contact.',
  'Keep copy concise and specific to the brief; no lorem ipsum.',
  'Use at most one NotificationBanner, near the top.',
  'Section backgrounds are limited to white, light, or accent; use accent only for a hero or a CTA band.',
  'Design for mobile as well as desktop: prefer Grids of 2–3 columns (they stack to a single column on small screens), keep Navbar links to 4–6 short labels, and keep headings and copy short so they wrap cleanly on narrow viewports.',
].join(' ')

export interface ConstraintResult {
  layout: LayoutSchema
  fixes: string[]
  warnings: string[]
}

const CONTAINERS = new Set(['Section', 'Grid'])

/**
 * Recursively drop empty containers. A Grid with no Cards renders as blank
 * space; a Section whose only child is that empty Grid would otherwise show a
 * bare heading over a gap. Pruning depth-first means an empty Grid is removed,
 * which can in turn leave its Section empty, which is then removed too.
 */
function pruneEmpty(node: LayoutNode): LayoutNode | null {
  let next = node
  if (node.children && node.children.length) {
    const kids = node.children
      .map(pruneEmpty)
      .filter((n): n is LayoutNode => n !== null)
    next = { ...node, children: kids }
  }
  if (CONTAINERS.has(next.component) && (!next.children || next.children.length === 0)) {
    return null
  }
  return next
}

/** Enforce whole-page design rules, auto-fixing what is safe. */
export function applyDesignConstraints(input: LayoutSchema): ConstraintResult {
  const fixes: string[] = []
  const warnings: string[] = []
  let nodes = [...input.nodes]

  // Rule: recursively drop empty containers (empty Grid, or a Section left with
  // no real content) — this prevents a heading floating over a blank gap.
  const beforeEmpty = nodes.length
  nodes = nodes.map(pruneEmpty).filter((n): n is LayoutNode => n !== null)
  if (nodes.length !== beforeEmpty) fixes.push(`Removed ${beforeEmpty - nodes.length} empty section(s)`)

  // Rule: structural/singleton components appear at most once (keep the first).
  // This is what catches a page that generated two Navbars (or two Heroes/Footers).
  const SINGLETONS = ['Navbar', 'Hero', 'Footer', 'NotificationBanner']
  const seen = new Set<string>()
  nodes = nodes.filter((n) => {
    if (!SINGLETONS.includes(n.component)) return true
    if (seen.has(n.component)) {
      fixes.push(`Removed a duplicate ${n.component}`)
      return false
    }
    seen.add(n.component)
    return true
  })

  // Rule: Navbar must be first. Move it if present, else just warn.
  const navIdx = nodes.findIndex((n) => n.component === 'Navbar')
  if (navIdx > 0) {
    const [nav] = nodes.splice(navIdx, 1)
    nodes.unshift(nav)
    fixes.push('Moved Navbar to the top')
  } else if (navIdx === -1) {
    warnings.push('No Navbar — page has no navigation')
  }

  // Rule: Footer must be last. Move it if present, else append a default.
  const footerIdx = nodes.findIndex((n) => n.component === 'Footer')
  if (footerIdx >= 0 && footerIdx !== nodes.length - 1) {
    const [footer] = nodes.splice(footerIdx, 1)
    nodes.push(footer)
    fixes.push('Moved Footer to the bottom')
  } else if (footerIdx === -1) {
    nodes.push({
      id: 'footer-auto',
      component: 'Footer',
      props: { brand: input.pageTitle, copyright: `${new Date().getFullYear()} ${input.pageTitle}` },
    })
    fixes.push('Appended a missing Footer')
  }

  // Rule: a Hero should exist (warn only — we never fabricate a hero).
  if (!nodes.some((n) => n.component === 'Hero')) warnings.push('No Hero section')

  // Visual rhythm: alternate content Section backgrounds white/light down the
  // page so consecutive sections don't blur into one flat style. Accent bands
  // (deliberate emphasis, e.g. a CTA) are left untouched.
  let band = 0
  nodes = nodes.map((n) => {
    if (n.component !== 'Section') return n
    if (n.props.background === 'accent') return n
    const background = band % 2 === 0 ? 'white' : 'light'
    band++
    return { ...n, props: { ...n.props, background } }
  })

  return { layout: { pageTitle: input.pageTitle, nodes }, fixes, warnings }
}
