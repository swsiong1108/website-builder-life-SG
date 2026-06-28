import type { LayoutSchema } from '../lib/types'

/**
 * A fixed, representative layout used to verify the *renderer* deterministically
 * — no LLM, no API key. It exercises every component family the renderer maps:
 * Navbar, Hero, Section → Grid → Card, Section → Accordion, and Footer.
 *
 * Because this is hand-authored and valid, any failure in the render/a11y test
 * points at the renderer or a LifeSG integration issue, not at the model.
 */
export const sampleLayout: LayoutSchema = {
  pageTitle: 'BrewHaus Coffee',
  nodes: [
    {
      id: 'nav',
      component: 'Navbar',
      props: { brand: 'BrewHaus', links: ['Menu', 'About', 'Contact'] },
    },
    {
      id: 'hero',
      component: 'Hero',
      props: {
        title: 'Freshly roasted, locally loved',
        subtitle: 'Artisan coffee in the heart of the city',
        ctaLabel: 'See the menu',
      },
    },
    {
      id: 'sec-features',
      component: 'Section',
      props: { title: 'Why BrewHaus', background: 'light' },
      children: [
        {
          id: 'grid',
          component: 'Grid',
          props: { columns: 3 },
          children: [
            { id: 'c1', component: 'Card', props: { title: 'Single-origin beans', description: 'Sourced directly from growers we know by name.' } },
            { id: 'c2', component: 'Card', props: { title: 'Roasted daily', description: 'Always fresh, never sitting on a shelf.' } },
            { id: 'c3', component: 'Card', props: { title: 'A cosy space', description: 'Fast wifi, comfy seats, good music.' } },
          ],
        },
      ],
    },
    {
      id: 'sec-faq',
      component: 'Section',
      props: { title: 'Frequently asked questions' },
      children: [
        {
          id: 'faq',
          component: 'Accordion',
          props: {
            items: [
              { question: 'Do you offer plant-based milk?', answer: 'Yes — oat, almond and soy at no extra charge.' },
              { question: 'Is there parking nearby?', answer: 'Street parking out front and a small lot behind the shop.' },
            ],
          },
        },
      ],
    },
    {
      id: 'foot',
      component: 'Footer',
      props: { brand: 'BrewHaus', links: ['Privacy', 'Terms'], copyright: '2026 BrewHaus Coffee' },
    },
  ],
}
