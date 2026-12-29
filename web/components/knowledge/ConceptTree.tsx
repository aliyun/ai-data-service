// Collapsible concept tree with search for ontology and data-model tabs.
import {
  Box,
  ChevronRight,
  Folder,
  LayoutDashboard,
  PanelLeftClose,
  Search,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { conceptTitle, type ConceptNode } from './concept-adapter.ts'
import { KindDot, conceptKindToken } from './concept-kind-style.tsx'
import { ONTOLOGY_KIND_ICONS } from './knowledge-navigation-icons.ts'
import { normalizeSearchText } from './wiki-directory-model.ts'

export interface ModelingTreeNode {
  key: string
  label: string
  role: 'overview' | 'domain' | 'kind' | 'group' | 'concept'
  kind?: string
  count?: number
  meta?: string
  defaultOpen?: boolean
  targetId?: string
  children?: ModelingTreeNode[]
}

export interface ModelingSearchHit {
  concept: ConceptNode
  context: string
}

function findNodePath(nodes: readonly ModelingTreeNode[], targetKey: string): string[] {
  const visit = (node: ModelingTreeNode, trail: string[]): string[] | null => {
    const next = [...trail, node.key]
    if (node.key === targetKey) return next
    for (const child of node.children ?? []) {
      const found = visit(child, next)
      if (found) return found
    }
    return null
  }
  for (const node of nodes) {
    const found = visit(node, [])
    if (found) return found
  }
  return []
}

function NodeGlyph({ node }: { node: ModelingTreeNode }) {
  if (node.role === 'overview') return <LayoutDashboard size={14} strokeWidth={1.75} className="muted" aria-hidden="true" />
  if (node.role === 'domain') {
    return <Folder size={14} strokeWidth={1.75} style={{ color: 'var(--aw-okf-domain)' }} aria-hidden="true" />
  }
  if (node.role === 'group' && !node.kind) {
    return <Folder size={14} strokeWidth={1.75} className="muted" aria-hidden="true" />
  }
  if (!node.kind) return null
  const color = `var(${conceptKindToken(node.kind)})`
  if (node.role === 'kind' || node.role === 'group' || node.kind === 'entity') {
    const Icon = ONTOLOGY_KIND_ICONS[node.kind]
    if (Icon) return <Icon size={14} strokeWidth={1.75} style={{ color }} aria-hidden="true" />
  }
  if (node.kind === 'entity') return <Box size={14} strokeWidth={1.75} style={{ color }} aria-hidden="true" />
  return <KindDot kind={node.kind} />
}

export function ConceptTree({
  title,
  count,
  nodes,
  selectedKey,
  searchPlaceholder = '搜索概念或别名…',
  searchHits,
  onSelect,
  onCollapse,
}: {
  title: string
  count: number
  nodes: readonly ModelingTreeNode[]
  selectedKey: string
  searchPlaceholder?: string
  searchHits: readonly ModelingSearchHit[]
  onSelect: (key: string) => void
  onCollapse?: () => void
}) {
  const [search, setSearch] = useState('')
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>({})

  const selectedPath = useMemo(() => findNodePath(nodes, selectedKey), [nodes, selectedKey])

  useEffect(() => {
    if (selectedPath.length === 0) return
    setOpenOverrides((prev) => {
      let changed = false
      const next = { ...prev }
      for (const key of selectedPath) {
        if (!next[key]) {
          next[key] = true
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [selectedPath])

  const needle = normalizeSearchText(search)
  const searching = needle.length > 0
  const filteredHits = useMemo(() => {
    if (!searching) return []
    return searchHits.filter((hit) => {
      const aliases = Array.isArray(hit.concept.fields.aliases) ? hit.concept.fields.aliases.join(' ') : ''
      const hay = `${conceptTitle(hit.concept)} ${hit.concept.slug} ${hit.concept.description ?? ''} ${aliases} ${hit.context}`
      return normalizeSearchText(hay).includes(needle)
    })
  }, [searchHits, needle, searching])

  const isOpen = (node: ModelingTreeNode): boolean => openOverrides[node.key] ?? node.defaultOpen ?? false
  const toggle = (node: ModelingTreeNode): void => {
    setOpenOverrides((prev) => ({ ...prev, [node.key]: !isOpen(node) }))
  }

  const renderNode = (node: ModelingTreeNode, depth: number) => {
    const children = node.children ?? []
    const expandable = children.length > 0
    const open = expandable && isOpen(node)
    const selected = node.key === selectedKey
    return (
      <li key={node.key}>
        <div
          className={`ada-tree-row${selected ? ' selected' : ''}${node.role === 'overview' ? ' overview' : ''}`}
          style={{ paddingLeft: depth * 12 + 8 }}
        >
          {expandable ? (
            <button
              type="button"
              className="ada-tree-chevron-btn"
              aria-expanded={open}
              aria-label={open ? '收起' : '展开'}
              onClick={() => toggle(node)}
            >
              <ChevronRight size={13} className={`ada-dir-chevron${open ? ' expanded' : ''}`} aria-hidden="true" />
            </button>
          ) : (
            <span className="ada-tree-chevron-spacer" aria-hidden="true" />
          )}
          <button
            type="button"
            aria-current={selected ? 'true' : undefined}
            className="ada-tree-label-btn"
            onClick={() => {
              onSelect(node.key)
              if (expandable && !open) toggle(node)
            }}
          >
            <NodeGlyph node={node} />
            <span className="truncate ada-tree-text" title={node.label}>{node.label}</span>
            {node.meta && <span className="ada-tree-meta">{node.meta}</span>}
            {node.count !== undefined && !node.meta && <span className="ada-tree-count">{node.count}</span>}
          </button>
        </div>
        {open && (
          <ul className="ada-tree-list">
            {children.map((child) => renderNode(child, depth + 1))}
          </ul>
        )}
      </li>
    )
  }

  return (
    <nav className="ada-concept-tree" aria-label={title} data-testid="concept-tree">
      <div className="ada-tree-head">
        <div className="ada-wiki-dir-titles">
          <span className="ada-wiki-dir-title">{title}</span>
          <span className="ada-wiki-dir-count">{count}</span>
        </div>
        {onCollapse && (
          <button type="button" className="ada-icon-btn" aria-label="收起目录" title="收起目录" onClick={onCollapse}>
            <PanelLeftClose size={15} strokeWidth={1.75} />
          </button>
        )}
      </div>
      <div className="ada-wiki-dir-search-row">
        <div className="ada-wiki-dir-search">
          <Search size={13} aria-hidden="true" />
          <input
            value={search}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            onChange={(event) => setSearch(event.target.value)}
          />
          {searching && (
            <button type="button" className="ada-icon-btn small" aria-label="清空搜索" onClick={() => setSearch('')}>
              <X size={12} />
            </button>
          )}
        </div>
      </div>
      <div className="ada-tree-scroll">
        {searching ? (
          <div>
            <div className="ada-tree-search-head">
              <span>搜索结果</span>
              <span className="ada-tree-count">{filteredHits.length}</span>
            </div>
            {filteredHits.length === 0 ? (
              <p className="ada-wiki-dir-empty">没有匹配的概念</p>
            ) : (
              <ul className="ada-tree-list">
                {filteredHits.map((hit) => {
                  const active = hit.concept.id === selectedKey
                  return (
                    <li key={hit.concept.id}>
                      <button
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        className={`ada-tree-hit${active ? ' selected' : ''}`}
                        onClick={() => onSelect(hit.concept.id)}
                      >
                        <KindDot kind={hit.concept.kind} />
                        <span className="ada-tree-hit-body">
                          <span className="truncate ada-tree-hit-title">{conceptTitle(hit.concept)}</span>
                          <span className="truncate ada-tree-hit-ctx">{hit.context}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        ) : (
          <ul className="ada-tree-list">
            {nodes.map((node) => renderNode(node, 0))}
          </ul>
        )}
      </div>
    </nav>
  )
}
