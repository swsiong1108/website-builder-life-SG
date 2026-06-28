import React from 'react'
import type { LayoutNode } from '../lib/types'
import {
  Button,
  Typography,
  Card,
  Alert,
  Layout,
  Footer,
  Accordion,
  NotificationBanner,
  Timeline,
  Tag,
  Avatar,
  Divider,
  Breadcrumb,
  Navbar,
  NavbarProps,
  TextList,
} from '@lifesg/react-design-system'

/**
 * Schema-driven renderer: maps each validated LayoutNode to a real LifeSG
 * Design System component. The LLM never emits JSX — it emits a validated tree,
 * and the structure (Section → Grid → Card) is realised here with LifeSG's
 * Layout grid, Card, Alert, Button and Typography. Custom CSS is limited to
 * section backgrounds and spacing; everything visible is a LifeSG component.
 */

const styleTypeFor = (variant: unknown) =>
  variant === 'secondary' ? 'secondary' : variant === 'outline' ? 'light' : 'default'

// Responsive column spans for a Grid of N columns, using LifeSG's 12-col system.
function gridSpan(columns: number): Record<string, any> {
  switch (columns) {
    case 2:
      return { xxlCols: 6, xlCols: 6, lgCols: 6, mdCols: 6, smCols: [1, -1], xsCols: [1, -1] }
    case 4:
      return { xxlCols: 3, xlCols: 3, lgCols: 3, mdCols: 3, smCols: 4, xsCols: [1, -1] }
    default: // 3
      return { xxlCols: 4, xlCols: 4, lgCols: 4, mdCols: 4, smCols: 4, xsCols: [1, -1] }
  }
}

const FULL_SPAN: Record<string, any> = {
  xxlCols: [1, -1], xlCols: [1, -1], lgCols: [1, -1],
  mdCols: [1, -1], smCols: [1, -1], xsCols: [1, -1],
}

const sectionBg = (background: unknown) =>
  background === 'light' ? '#f4f6f9' : background === 'accent' ? '#e8f0fe' : '#ffffff'

/** Render a Section's child as grid items. A Grid expands into spanned ColDivs;
 *  anything else occupies a full-width row. */
function GridChildren({ node }: { node: LayoutNode }) {
  if (node.component === 'Grid') {
    const span = gridSpan(Number(node.props.columns ?? 3))
    return (
      <>
        {(node.children ?? []).map((child) => (
          <Layout.ColDiv key={child.id} {...span}>
            <RenderNode node={child} />
          </Layout.ColDiv>
        ))}
      </>
    )
  }
  return (
    <Layout.ColDiv {...FULL_SPAN}>
      <RenderNode node={node} />
    </Layout.ColDiv>
  )
}

/**
 * Adapter: map the LLM's simple `{ brand, links: string[] }` onto the real
 * LifeSG `Navbar`'s rich API (structured `items.desktop`, `resources` branding
 * with a logo image). The model never sees this complexity — the adapter fills
 * everything the component requires but the schema doesn't carry: it builds the
 * item objects, mirrors them to mobile, and synthesises a placeholder logo from
 * the brand's initial. This is the pattern for fitting simple schema props onto
 * any complex design-system component.
 */
function brandLogo(brand: string): string {
  const letter = (brand.trim()[0] ?? 'W').toUpperCase()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" rx="8" fill="#1c76d5"/><text x="20" y="27" font-family="sans-serif" font-size="20" fill="#ffffff" text-anchor="middle">${letter}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

function NavbarComp({ props }: { props: Record<string, unknown> }) {
  const brand = String(props.brand ?? 'MySite')
  const links = Array.isArray(props.links) ? (props.links as string[]) : []
  const toItems = (prefix: string) =>
    links.map((label, i) => ({ id: `${prefix}-${i}`, children: label, href: '#' }))

  const navProps: NavbarProps = {
    items: { desktop: toItems('nav'), mobile: toItems('nav-m') },
    resources: { primary: { brandName: brand, logoSrc: brandLogo(brand) } },
  }

  return <Navbar {...navProps} />
}


function HeroComp({ props }: { props: Record<string, unknown> }) {
  return (
    <Layout.Section
      style={{ background: 'linear-gradient(135deg,#e8f0fe 0%,#f4f6f9 100%)', padding: '5rem 0' }}
    >
      <Layout.Container type="flex-column" style={{ alignItems: 'center', textAlign: 'center', gap: '1rem' }}>
        <Typography.HeadingXXL>{String(props.title ?? 'Welcome')}</Typography.HeadingXXL>
        {!!props.subtitle && (
          <Typography.BodyBL style={{ maxWidth: '640px', color: '#475467' }}>
            {String(props.subtitle)}
          </Typography.BodyBL>
        )}
        {!!props.ctaLabel && (
          <div style={{ marginTop: '0.5rem' }}>
            <Button.Default>{String(props.ctaLabel)}</Button.Default>
          </div>
        )}
      </Layout.Container>
    </Layout.Section>
  )
}

function SectionComp({ props, children }: { props: Record<string, unknown>; children?: LayoutNode[] }) {
  return (
    <Layout.Section style={{ background: sectionBg(props.background), padding: '4rem 0' }}>
      {!!props.title && (
        <Layout.Container type="flex-column" style={{ marginBottom: '2rem' }}>
          <Typography.HeadingLG>{String(props.title)}</Typography.HeadingLG>
        </Layout.Container>
      )}
      <Layout.Container type="grid" style={{ rowGap: '1.5rem' }}>
        {(children ?? []).map((child) => (
          <GridChildren key={child.id} node={child} />
        ))}
      </Layout.Container>
    </Layout.Section>
  )
}

function CardComp({ props }: { props: Record<string, unknown> }) {
  return (
    <Card style={{ padding: '1.5rem', height: '100%' }}>
      <Typography.HeadingMD style={{ marginBottom: '0.5rem' }}>
        {String(props.title ?? '')}
      </Typography.HeadingMD>
      {!!props.description && (
        <Typography.BodyMD style={{ color: '#475467' }}>{String(props.description)}</Typography.BodyMD>
      )}
      {!!props.ctaLabel && (
        <div style={{ marginTop: '1rem' }}>
          <Button.Default styleType="link" style={{ padding: 0 }}>
            {String(props.ctaLabel)}
          </Button.Default>
        </div>
      )}
    </Card>
  )
}

function ButtonComp({ props }: { props: Record<string, unknown> }) {
  return <Button.Default styleType={styleTypeFor(props.variant)}>{String(props.label ?? 'Click')}</Button.Default>
}

function TextComp({ props }: { props: Record<string, unknown> }) {
  const content = String(props.content ?? '')
  const variant = String(props.variant ?? 'body')
  if (variant === 'lead') return <Typography.BodyBL weight="semibold">{content}</Typography.BodyBL>
  if (variant === 'caption') return <Typography.BodySM style={{ color: '#667085' }}>{content}</Typography.BodySM>
  return <Typography.BodyMD style={{ lineHeight: 1.7 }}>{content}</Typography.BodyMD>
}

function AlertComp({ props }: { props: Record<string, unknown> }) {
  const type = ['info', 'success', 'warning', 'error'].includes(String(props.type))
    ? (String(props.type) as 'info' | 'success' | 'warning' | 'error')
    : 'info'
  return <Alert type={type}>{String(props.message ?? '')}</Alert>
}

interface FaqItem {
  question?: string
  answer?: string
}

function AccordionComp({ props }: { props: Record<string, unknown> }) {
  const items = Array.isArray(props.items) ? (props.items as FaqItem[]) : []

  // ── FAQ padding knob ───────────────────────────────────────────────
  // Space inside each answer (top/right/bottom/left). Increase for more
  // breathing room, set to '0' to let the Accordion's own spacing apply.
  const ANSWER_PADDING = '0.25rem 0 0.75rem'
  // ───────────────────────────────────────────────────────────────────

  return (
    <Accordion initialDisplay="collapse-all" enableExpandAll={false}>
      {items.map((item, i) => (
        <Accordion.Item key={i} title={String(item.question ?? '')}>
          <Typography.BodyMD style={{ padding: ANSWER_PADDING }}>
            {String(item.answer ?? '')}
          </Typography.BodyMD>
        </Accordion.Item>
      ))}
    </Accordion>
  )
}

function NotificationBannerComp({ props }: { props: Record<string, unknown> }) {
  return <NotificationBanner>{String(props.message ?? '')}</NotificationBanner>
}

interface Step {
  title?: string
  content?: string
}

function TimelineComp({ props }: { props: Record<string, unknown> }) {
  const steps = Array.isArray(props.steps) ? (props.steps as Step[]) : []
  return (
    <Timeline
      title={props.title ? String(props.title) : undefined}
      items={steps.map((s) => ({
        title: String(s.title ?? ''),
        content: String(s.content ?? ''),
        variant: 'numeric' as const,
      }))}
    />
  )
}

function TagsComp({ props }: { props: Record<string, unknown> }) {
  const labels = Array.isArray(props.labels) ? (props.labels as string[]) : []
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
      {labels.map((l, i) => (
        <Tag key={i} type="solid" colorType="primary">
          {l}
        </Tag>
      ))}
    </div>
  )
}

function TestimonialComp({ props }: { props: Record<string, unknown> }) {
  const author = String(props.author ?? '')
  const initials =
    author
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  return (
    <Card style={{ padding: '1.5rem', height: '100%' }}>
      <Typography.BodyMD style={{ fontStyle: 'italic', marginBottom: '1rem' }}>
        “{String(props.quote ?? '')}”
      </Typography.BodyMD>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <Avatar>{initials}</Avatar>
        <div>
          <Typography.BodySM weight="semibold">{author}</Typography.BodySM>
          {!!props.role && (
            <Typography.BodyXS style={{ color: '#667085' }}>{String(props.role)}</Typography.BodyXS>
          )}
        </div>
      </div>
    </Card>
  )
}

function DividerComp() {
  return (
    <div style={{ padding: '0.5rem 0' }}>
      <Divider />
    </div>
  )
}

function CTAComp({ props }: { props: Record<string, unknown> }) {
  return (
    <div style={{ background: '#e8f0fe', borderRadius: '12px', padding: '2.5rem', textAlign: 'center' }}>
      <Typography.HeadingMD style={{ marginBottom: '0.5rem' }}>{String(props.heading ?? '')}</Typography.HeadingMD>
      {!!props.subtitle && (
        <Typography.BodyMD style={{ color: '#475467', marginBottom: '1.25rem' }}>{String(props.subtitle)}</Typography.BodyMD>
      )}
      {!!props.ctaLabel && <Button.Default>{String(props.ctaLabel)}</Button.Default>}
    </div>
  )
}

function StatComp({ props }: { props: Record<string, unknown> }) {
  return (
    <div style={{ textAlign: 'center', padding: '1rem' }}>
      <Typography.HeadingXXL style={{ color: '#1c76d5' }}>{String(props.value ?? '')}</Typography.HeadingXXL>
      <Typography.BodySM style={{ color: '#667085' }}>{String(props.label ?? '')}</Typography.BodySM>
    </div>
  )
}

function PricingCardComp({ props }: { props: Record<string, unknown> }) {
  const features = Array.isArray(props.features) ? (props.features as string[]) : []
  return (
    <Card style={{ padding: '1.5rem', height: '100%' }}>
      <Typography.HeadingSM>{String(props.title ?? '')}</Typography.HeadingSM>
      <div style={{ margin: '0.75rem 0' }}>
        <Typography.HeadingLG style={{ display: 'inline' }}>{String(props.price ?? '')}</Typography.HeadingLG>
        {!!props.period && <Typography.BodySM style={{ display: 'inline', color: '#667085' }}> /{String(props.period)}</Typography.BodySM>}
      </div>
      <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 1rem' }}>
        {features.map((f, i) => (
          <li key={i} style={{ padding: '0.25rem 0' }}>
            <Typography.BodySM>✓ {f}</Typography.BodySM>
          </li>
        ))}
      </ul>
      {!!props.ctaLabel && <Button.Default>{String(props.ctaLabel)}</Button.Default>}
    </Card>
  )
}

function FeatureItemComp({ props }: { props: Record<string, unknown> }) {
  return (
    <div style={{ padding: '1rem' }}>
      {!!props.icon && <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>{String(props.icon)}</div>}
      <Typography.HeadingSM style={{ marginBottom: '0.35rem' }}>{String(props.title ?? '')}</Typography.HeadingSM>
      {!!props.description && <Typography.BodySM style={{ color: '#475467' }}>{String(props.description)}</Typography.BodySM>}
    </div>
  )
}

// Adapter: simple string[] → real LifeSG TextList.Ul. List uses default disc
// bullets; Checklist passes a custom check-mark icon via `bulletType`.
function ListComp({ props }: { props: Record<string, unknown> }) {
  const bullets = Array.isArray(props.bullets) ? (props.bullets as string[]) : []
  return (
    <TextList.Ul>
      {bullets.map((b, i) => (
        <li key={i}>{b}</li>
      ))}
    </TextList.Ul>
  )
}

function ChecklistComp({ props }: { props: Record<string, unknown> }) {
  const checks = Array.isArray(props.checks) ? (props.checks as string[]) : []
  // Render the check inline (not as a flex bullet icon) so the text wraps
  // instead of clipping in narrow grid columns. overflowWrap breaks long words.
  return (
    <TextList.Ul bulletType="none">
      {checks.map((c, i) => (
        <li key={i} style={{ overflowWrap: 'anywhere' }}>
          <span style={{ color: '#2e7d32', fontWeight: 700 }}>✓ </span>
          {c}
        </li>
      ))}
    </TextList.Ul>
  )
}

function QuoteComp({ props }: { props: Record<string, unknown> }) {
  return (
    <blockquote style={{ margin: 0, borderLeft: '4px solid #1c76d5', paddingLeft: '1.25rem' }}>
      <Typography.HeadingSM style={{ fontStyle: 'italic', fontWeight: 400 }}>“{String(props.quote ?? '')}”</Typography.HeadingSM>
      {!!props.attribution && <Typography.BodySM style={{ color: '#667085', marginTop: '0.5rem' }}>— {String(props.attribution)}</Typography.BodySM>}
    </blockquote>
  )
}

function LogoStripComp({ props }: { props: Record<string, unknown> }) {
  const logos = Array.isArray(props.logos) ? (props.logos as string[]) : []
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem', alignItems: 'center', justifyContent: 'center' }}>
      {logos.map((l, i) => (
        <Typography.HeadingXS key={i} style={{ color: '#98a2b3' }}>{l}</Typography.HeadingXS>
      ))}
    </div>
  )
}

function ContactInfoComp({ props }: { props: Record<string, unknown> }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {!!props.email && <Typography.BodyMD>✉️ {String(props.email)}</Typography.BodyMD>}
      {!!props.phone && <Typography.BodyMD>📞 {String(props.phone)}</Typography.BodyMD>}
      {!!props.address && <Typography.BodyMD>📍 {String(props.address)}</Typography.BodyMD>}
    </div>
  )
}

function SocialLinksComp({ props }: { props: Record<string, unknown> }) {
  const platforms = Array.isArray(props.platforms) ? (props.platforms as string[]) : []
  return (
    <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
      {platforms.map((p) => (
        <Typography.LinkMD key={p} href="#">{p}</Typography.LinkMD>
      ))}
    </div>
  )
}

// The LLM can't supply real image files, so every image need uses the bundled
// placeholder (frontend/public/dummy.jpg, served at /dummy.jpg). An inline-SVG
// fallback covers the rare case the file can't load — never a broken image.
const DUMMY_IMAGE = '/dummy.jpg'

const PLACEHOLDER_SVG =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#eef1f5"/><g fill="#b6bfca"><circle cx="220" cy="170" r="42"/><path d="M120 320l110-120 70 70 80-60 100 110z"/></g><text x="300" y="370" font-family="sans-serif" font-size="20" fill="#98a2b3" text-anchor="middle">Image</text></svg>`
  )

function DummyImg({ alt, ratio }: { alt: string; ratio?: string }) {
  return (
    <img
      src={DUMMY_IMAGE}
      alt={alt}
      loading="lazy"
      onError={(e) => {
        e.currentTarget.onerror = null
        e.currentTarget.src = PLACEHOLDER_SVG
      }}
      style={{ width: '100%', borderRadius: '8px', display: 'block', objectFit: 'cover', aspectRatio: ratio }}
    />
  )
}

function ImageComp({ props }: { props: Record<string, unknown> }) {
  const alt = String(props.alt ?? props.caption ?? 'Image')
  return (
    <figure style={{ margin: 0 }}>
      <DummyImg alt={alt} ratio="16 / 9" />
      {!!props.caption && (
        <Typography.BodySM style={{ color: '#667085', marginTop: '0.5rem' }}>{String(props.caption)}</Typography.BodySM>
      )}
    </figure>
  )
}

function GalleryComp({ props }: { props: Record<string, unknown> }) {
  const images = Array.isArray(props.images) ? (props.images as string[]) : []
  const count = images.length || 6
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: '1rem' }}>
      {Array.from({ length: count }).map((_, i) => (
        <DummyImg key={i} alt="" ratio="4 / 3" />
      ))}
    </div>
  )
}

function NewsletterComp({ props }: { props: Record<string, unknown> }) {
  return (
    <div style={{ background: '#f4f6f9', borderRadius: '12px', padding: '2rem', textAlign: 'center' }}>
      <Typography.HeadingSM style={{ marginBottom: '1rem' }}>{String(props.heading ?? '')}</Typography.HeadingSM>
      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <input
          type="email"
          placeholder="you@example.com"
          readOnly
          style={{ padding: '0.6rem 0.9rem', border: '1px solid #d0d5dd', borderRadius: '8px', minWidth: '220px' }}
        />
        <Button.Default>{String(props.ctaLabel ?? 'Subscribe')}</Button.Default>
      </div>
    </div>
  )
}

function TeamMemberComp({ props }: { props: Record<string, unknown> }) {
  const name = String(props.name ?? '')
  const initials =
    name.split(/\s+/).map((w) => w[0]).filter(Boolean).join('').slice(0, 2).toUpperCase() || '?'
  return (
    <Card style={{ padding: '1.5rem', height: '100%', textAlign: 'center' }}>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.75rem' }}>
        <Avatar>{initials}</Avatar>
      </div>
      <Typography.BodyMD weight="semibold">{name}</Typography.BodyMD>
      {!!props.role && <Typography.BodySM style={{ color: '#1c76d5' }}>{String(props.role)}</Typography.BodySM>}
      {!!props.bio && <Typography.BodyXS style={{ color: '#667085', marginTop: '0.5rem' }}>{String(props.bio)}</Typography.BodyXS>}
    </Card>
  )
}

function BreadcrumbComp({ props }: { props: Record<string, unknown> }) {
  const links = Array.isArray(props.links) ? (props.links as string[]) : []
  return <Breadcrumb links={links.map((l) => ({ children: l, href: '#' })) as any} />
}

function FooterComp({ props }: { props: Record<string, unknown> }) {
  const links = Array.isArray(props.links) ? (props.links as string[]) : []
  const year = new Date().getFullYear()
  return (
    <Footer
      hideLogo
      copyrightInfo={String(props.copyright ?? `© ${year} ${props.brand ?? ''}`)}
      links={[links.map((l) => ({ children: l, href: '#' }))] as any}
    />
  )
}

export function RenderNode({ node }: { node: LayoutNode }) {
  switch (node.component) {
    case 'Navbar':
      return <NavbarComp props={node.props} />
    case 'Hero':
      return <HeroComp props={node.props} />
    case 'Section':
      return <SectionComp props={node.props} children={node.children} />
    case 'Card':
      return <CardComp props={node.props} />
    case 'Button':
      return <ButtonComp props={node.props} />
    case 'Text':
      return <TextComp props={node.props} />
    case 'Alert':
      return <AlertComp props={node.props} />
    case 'Accordion':
      return <AccordionComp props={node.props} />
    case 'NotificationBanner':
      return <NotificationBannerComp props={node.props} />
    case 'Timeline':
      return <TimelineComp props={node.props} />
    case 'Tags':
      return <TagsComp props={node.props} />
    case 'Testimonial':
      return <TestimonialComp props={node.props} />
    case 'Divider':
      return <DividerComp />
    case 'CTA':
      return <CTAComp props={node.props} />
    case 'Stat':
      return <StatComp props={node.props} />
    case 'PricingCard':
      return <PricingCardComp props={node.props} />
    case 'FeatureItem':
      return <FeatureItemComp props={node.props} />
    case 'List':
      return <ListComp props={node.props} />
    case 'Checklist':
      return <ChecklistComp props={node.props} />
    case 'Quote':
      return <QuoteComp props={node.props} />
    case 'LogoStrip':
      return <LogoStripComp props={node.props} />
    case 'ContactInfo':
      return <ContactInfoComp props={node.props} />
    case 'SocialLinks':
      return <SocialLinksComp props={node.props} />
    case 'Image':
      return <ImageComp props={node.props} />
    case 'Gallery':
      return <GalleryComp props={node.props} />
    case 'Newsletter':
      return <NewsletterComp props={node.props} />
    case 'TeamMember':
      return <TeamMemberComp props={node.props} />
    case 'Breadcrumb':
      return <BreadcrumbComp props={node.props} />
    case 'Footer':
      return <FooterComp props={node.props} />
    // A bare Grid at top level (no Section wrapper) — render it inside a band.
    case 'Grid':
      return <SectionComp props={{}} children={[node]} />
    default:
      // Exhaustiveness guard: if a ComponentName has no case above, `node.component`
      // is not `never` here and this line fails to compile — making catalog/renderer
      // drift (which renders blank sections) a build error instead of a silent bug.
      return assertNever(node.component)
  }
}

function assertNever(component: never): null {
  console.warn('SchemaRenderer: unhandled component', component)
  return null
}

export default function SchemaRenderer({ nodes }: { nodes: LayoutNode[] }) {
  return (
    <div style={{ background: '#fff', minHeight: '400px' }}>
      {nodes.map((node) => (
        <RenderNode key={node.id} node={node} />
      ))}
    </div>
  )
}
