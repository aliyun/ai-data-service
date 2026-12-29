// Collapsible Wiki directory tree.
import { ChevronRight, FileText, Folder, PanelLeftClose, Pin, Search, X } from 'lucide-react'
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import {
  buildWikiDocTree,
  DEFAULT_WIKI_GROUP_LABELS,
  flattenWikiDocLeaves,
  filterWikiTree,
  normalizeWikiPath,
  wikiDocSearchResultLabel,
  wikiTreeAncestors,
  type WikiDocRecord,
  type WikiDocTreeNode,
} from './wiki-directory-model.ts'

interface VisibleTreeItem {
  key: string
  depth: number
  node: WikiDocTreeNode
  parentKey: string | null
}

function wikiTreeNodeKey(node: WikiDocTreeNode): string {
  return `${node.path}:${node.doc ? 'doc' : 'dir'}`
}

function wikiDocKey(path: string): string {
  return `${normalizeWikiPath(path)}:doc`
}

function flattenVisibleTree(
  nodes: readonly WikiDocTreeNode[],
  expanded: ReadonlySet<string>,
): VisibleTreeItem[] {
  const items: VisibleTreeItem[] = []
  const visit = (node: WikiDocTreeNode, depth: number, parentKey: string | null): void => {
    const key = wikiTreeNodeKey(node)
    items.push({ key, depth, node, parentKey })
    if (!node.doc && expanded.has(node.path)) {
      for (const child of node.children) visit(child, depth + 1, key)
    }
  }
  for (const node of nodes) visit(node, 0, null)
  return items
}

export function WikiDirectory({
  docs,
  selectedPath,
  pinned,
  header,
  emptyMessage,
  onPinnedChange,
  onSelectDoc,
}: {
  docs: readonly WikiDocRecord[]
  selectedPath: string | null
  pinned: boolean
  header?: ReactNode
  emptyMessage?: string
  onPinnedChange: (pinned: boolean) => void
  onSelectDoc: (doc: WikiDocRecord) => void
}) {
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(['domains']))
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())

  const tree = useMemo(() => buildWikiDocTree(docs, DEFAULT_WIKI_GROUP_LABELS), [docs])
  const query = search.trim()
  const searching = query.length > 0
  const results = useMemo(
    () => (searching ? flattenWikiDocLeaves(filterWikiTree(tree, query)) : []),
    [tree, query, searching],
  )
  const visibleItems = useMemo(
    () => (searching ? [] : flattenVisibleTree(tree, expanded)),
    [tree, expanded, searching],
  )

  const selected = selectedPath ? normalizeWikiPath(selectedPath) : null
  const selectedKey = selected ? wikiDocKey(selected) : null
  const selectedAncestors = useMemo(
    () => (selected ? wikiTreeAncestors(tree, selected) : []),
    [tree, selected],
  )

  // Auto-expand ancestor folders when selecting a new document (without fighting later manual collapse).
  const lastSelectedRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (lastSelectedRef.current === selected || !selected) return
    lastSelectedRef.current = selected
    if (selectedAncestors.length === 0) return
    setExpanded((prev) => {
      const missing = selectedAncestors.filter((p) => !prev.has(p))
      if (missing.length === 0) return prev
      const next = new Set(prev)
      for (const p of missing) next.add(p)
      return next
    })
  }, [selected, selectedAncestors])

  const resultKeys = useMemo(
    () => results.map((doc) => ({ key: wikiDocKey(doc.path), doc })),
    [results],
  )

  const activeKey = focusedKey
    ?? (searching ? (resultKeys[0]?.key ?? null) : (selectedKey ?? visibleItems[0]?.key ?? null))

  const registerRow = (key: string) => (el: HTMLButtonElement | null) => {
    if (el) rowRefs.current.set(key, el)
    else rowRefs.current.delete(key)
  }

  const focusItem = (key: string): void => {
    setFocusedKey(key)
    rowRefs.current.get(key)?.focus()
  }

  const toggleExpanded = (path: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const expandPaths = (paths: readonly string[]): void => {
    if (paths.length === 0) return
    setExpanded((prev) => {
      const next = new Set(prev)
      for (const p of paths) next.add(p)
      return next
    })
  }

  const handleTreeKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (searching) {
      if (resultKeys.length === 0) return
      const idx = resultKeys.findIndex((item) => item.key === activeKey)
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const next = resultKeys[event.key === 'ArrowDown'
          ? Math.min(resultKeys.length - 1, idx + 1)
          : Math.max(0, idx - 1)]
        if (next) focusItem(next.key)
      }
      return
    }
    if (visibleItems.length === 0) return
    const idx = visibleItems.findIndex((item) => item.key === activeKey)
    const current = visibleItems[idx]
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault()
        const next = visibleItems[event.key === 'ArrowDown'
          ? Math.min(visibleItems.length - 1, idx + 1)
          : Math.max(0, idx - 1)]
        if (next) focusItem(next.key)
        break
      }
      case 'ArrowRight': {
        if (!current || current.node.doc) break
        event.preventDefault()
        if (!expanded.has(current.node.path)) {
          expandPaths([current.node.path])
        } else {
          const child = visibleItems[idx + 1]
          if (child && child.parentKey === current.key) focusItem(child.key)
        }
        break
      }
      case 'ArrowLeft': {
        if (!current) break
        event.preventDefault()
        if (!current.node.doc && expanded.has(current.node.path)) {
          toggleExpanded(current.node.path)
        } else if (current.parentKey) {
          focusItem(current.parentKey)
        }
        break
      }
    }
  }

  return (
    <div className="ada-wiki-dir">
      <div className="ada-wiki-dir-head">
        <div className="ada-wiki-dir-titles">
          <span className="ada-wiki-dir-title">目录</span>
          <span className="ada-wiki-dir-count">{docs.length} 篇</span>
        </div>
        <button
          type="button"
          className="ada-icon-btn"
          aria-label={pinned ? '收起目录' : '固定目录'}
          title={pinned ? '收起目录' : '固定目录'}
          aria-pressed={pinned}
          onClick={() => onPinnedChange(!pinned)}
        >
          {pinned ? <PanelLeftClose size={15} strokeWidth={1.75} /> : <Pin size={14} strokeWidth={1.75} />}
        </button>
      </div>

      <div className="ada-wiki-dir-search-row">
        <div className="ada-wiki-dir-search">
          <Search size={13} aria-hidden="true" />
          <input
            ref={searchInputRef}
            value={search}
            placeholder="搜索标题或路径…"
            aria-label="搜索 Wiki 目录"
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                const hit = event.key === 'ArrowDown' ? resultKeys[0] : resultKeys.at(-1)
                if (hit) {
                  event.preventDefault()
                  focusItem(hit.key)
                }
              }
            }}
          />
          {searching && (
            <button
              type="button"
              className="ada-icon-btn small"
              aria-label="清空搜索"
              onClick={() => {
                setSearch('')
                searchInputRef.current?.focus()
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {header && <div className="ada-wiki-dir-filter">{header}</div>}

      <div className="ada-wiki-dir-scroll" onKeyDown={handleTreeKeyDown}>
        {searching ? (
          resultKeys.length > 0 ? (
            <div role="listbox" aria-label="Wiki 搜索结果" className="ada-wiki-dir-list">
              {resultKeys.map(({ key, doc }) => {
                const isSelected = selectedKey === key
                return (
                  <button
                    key={key}
                    ref={registerRow(key)}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={activeKey === key ? 0 : -1}
                    className={`ada-dir-row search-result${isSelected ? ' selected' : ''}`}
                    onClick={() => {
                      setFocusedKey(key)
                      expandPaths(wikiTreeAncestors(tree, doc.path))
                      onSelectDoc(doc)
                    }}
                  >
                    <span className="ada-dir-search-title">
                      <FileText size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">{wikiDocSearchResultLabel(doc, DEFAULT_WIKI_GROUP_LABELS)}</span>
                    </span>
                    <span className="ada-dir-search-path truncate" title={doc.path}>{doc.path}</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="ada-wiki-dir-empty">没有匹配的文档</p>
          )
        ) : tree.length === 0 ? (
          <p className="ada-wiki-dir-empty">{emptyMessage ?? '暂无 Wiki 文档'}</p>
        ) : (
          <div role="tree" aria-label="Wiki 文档目录" className="ada-wiki-dir-list">
            {visibleItems.map((item) => {
              const { node, depth, key } = item
              const isFolder = !node.doc
              const isExpanded = expanded.has(node.path)
              const isSelected = selectedKey === key
              const containsCurrent = isFolder && !isExpanded && selectedAncestors.includes(node.path)
              return (
                <button
                  key={key}
                  ref={registerRow(key)}
                  type="button"
                  role="treeitem"
                  aria-expanded={isFolder ? isExpanded : undefined}
                  aria-selected={isSelected}
                  aria-level={depth + 1}
                  tabIndex={activeKey === key ? 0 : -1}
                  style={{ paddingLeft: 8 + depth * 14 }}
                  title={node.path}
                  className={`ada-dir-row${isSelected ? ' selected' : ''}`}
                  onClick={() => {
                    setFocusedKey(key)
                    if (node.doc) onSelectDoc(node.doc)
                    else toggleExpanded(node.path)
                  }}
                >
                  {isFolder ? (
                    <ChevronRight
                      size={14}
                      strokeWidth={1.75}
                      className={`ada-dir-chevron${isExpanded ? ' expanded' : ''}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="ada-dir-spacer" aria-hidden="true" />
                  )}
                  {isFolder ? (
                    <Folder size={14} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <FileText size={14} strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span className="truncate ada-dir-name">{node.name}</span>
                  {containsCurrent && <span className="ada-dir-active-dot" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
