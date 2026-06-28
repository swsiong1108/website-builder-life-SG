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

function NavbarComp({ props }: { props: Record<string, unknown> }) {
  const links = Array.isArray(props.links) ? (props.links as string[]) : []
  return (
    <Layout.Section style={{ background: '#fff', borderBottom: '1px solid #e4e7ec' }}>
      <Layout.Container
        type="flex"
        style={{ alignItems: 'center', justifyContent: 'space-between', padding: '1rem 0' }}
      >
        <Typography.HeadingXS>{String(props.brand ?? 'MySite')}</Typography.HeadingXS>
        <nav style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
          {links.map((l) => (
            <Typography.LinkMD key={l} href="#">
              {l}
            </Typography.LinkMD>
          ))}
        </nav>
      </Layout.Container>
    </Layout.Section>
  )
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
  return (
    <Accordion initialDisplay="collapse-all">
      {items.map((item, i) => (
        <Accordion.Item key={i} title={String(item.question ?? '')}>
          <Typography.BodyMD style={{ padding: '0.5rem 0' }}>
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
    case 'Footer':
      return <FooterComp props={node.props} />
    // A bare Grid at top level (no Section wrapper) — render it inside a band.
    case 'Grid':
      return <SectionComp props={{}} children={[node]} />
    default:
      return null
  }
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
