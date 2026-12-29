// Kind badge styling and labels for ontology and data-model concepts.
// and concept-kind-badge.tsx.
import type { CSSProperties } from 'react'
import type { LucideIcon } from 'lucide-react'
import { conceptKindMeta } from '../../lib/knowledge.ts'

export function normalizeOkfKind(kind: string): string {
  return kind.trim().toLowerCase()
}

export function conceptKindToken(kind: string): string {
  switch (normalizeOkfKind(kind)) {
    case 'domain':
      return '--aw-okf-domain'
    case 'entity':
    case 'property':
    case 'relationship':
    case 'instance':
    case 'binding':
    case 'rule':
    case 'action':
      return '--aw-okf-entity'
    case 'business_process':
      return '--aw-okf-process'
    case 'dimension':
      return '--aw-okf-dimension'
    case 'measure':
      return '--aw-okf-measure'
    case 'atomic_metric':
      return '--aw-okf-atomic-metric'
    case 'modifier':
      return '--aw-okf-modifier'
    case 'time_period':
      return '--aw-okf-time-period'
    case 'metric':
      return '--aw-okf-metric'
    case 'ods_table':
      return '--aw-okf-ods-table'
    case 'dim_table':
      return '--aw-okf-dim-table'
    case 'dwd_table':
      return '--aw-okf-dwd-table'
    case 'dws_table':
      return '--aw-okf-dws-table'
    case 'wiki':
    case 'wiki_page':
      return '--aw-okf-wiki'
    case 'document':
    case 'source_document':
      return '--aw-okf-document'
    case 'semantic_model':
      return '--aw-okf-semantic'
    default:
      return '--aw-okf-unknown'
  }
}

export function kindBadgeStyle(kind: string, emphasizeText = false): CSSProperties {
  const color = `var(${conceptKindToken(kind)})`
  return {
    color: emphasizeText ? `color-mix(in srgb, ${color}, var(--text-strong) 35%)` : color,
    background: `color-mix(in srgb, ${color} 12%, transparent)`,
  }
}

export function okfKindLabel(kind: string): string {
  const norm = normalizeOkfKind(kind)
  if (norm === 'domain') return '数据域'
  if (norm === 'wiki' || norm === 'wiki_page') return 'Wiki'
  if (norm === 'document' || norm === 'source_document') return '原始资料'
  if (norm === 'semantic_model') return '语义片段'
  return conceptKindMeta(norm.toUpperCase()).label
}

export function KindDot({ kind }: { kind: string }) {
  return (
    <span
      aria-hidden="true"
      className="ada-kind-dot"
      style={{ background: `var(${conceptKindToken(kind)})` }}
    />
  )
}

export function KindBadge({
  kind,
  label,
  icon: Icon,
  emphasize = false,
  className = '',
}: {
  kind: string
  label?: string
  icon?: LucideIcon
  emphasize?: boolean
  className?: string
}) {
  return (
    <span
      className={`ada-kind-badge${Icon ? ' has-icon' : ''}${className ? ` ${className}` : ''}`}
      style={kindBadgeStyle(kind, emphasize || Boolean(Icon))}
    >
      {Icon && <Icon size={12} aria-hidden="true" />}
      <span>{label ?? okfKindLabel(kind)}</span>
    </span>
  )
}
