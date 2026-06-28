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
  'Every Section must contain content (a Grid of Cards, Text, an Alert, or an Accordion).',
  'Keep copy concise and specific to the brief; no lorem ipsum.',
  'Use at most one NotificationBanner, near the top.',
  'Section backgrounds are limited to white, light, or accent.',
].join(' ')

export interface ConstraintResult {
  layout: LayoutSchema
  fixes: string[]
  warnings: string[]
}

function isEmptySection(node: LayoutNode): boolean {
  return node.component === 'Section' && (!node.children || node.children.length === 0)
}

/** Enforce whole-page design rules, auto-fixing what is safe. */
export function applyDesignConstraints(input: LayoutSchema): ConstraintResult {
  const fixes: string[] = []
  const warnings: string[] = []
  let nodes = [...input.nodes]

  // Rule: drop empty Sections (the generator occasionally emits a titled shell).
  const beforeEmpty = nodes.length
  nodes = nodes.filter((n) => !isEmptySection(n))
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

  return { layout: { pageTitle: input.pageTitle, nodes }, fixes, warnings }
}
