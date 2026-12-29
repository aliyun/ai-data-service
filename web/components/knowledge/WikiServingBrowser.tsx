// Split-pane Wiki directory and Markdown reader.
import { PanelLeftOpen } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Spinner } from '../ui.tsx'
import { WikiDirectory } from './WikiDirectory.tsx'
import { WikiMarkdownPane } from './WikiMarkdownPane.tsx'
import {
  OVERVIEW_KIND_META,
  overviewKnowledgeKind,
  type OverviewKnowledgeKind,
  type WikiDocRecord,
} from './wiki-directory-model.ts'

const WIKI_DIR_DEFAULT_WIDTH = 224
const WIKI_DIR_MIN_WIDTH = 160
const WIKI_DIR_MAX_WIDTH = 420
const WIKI_DIR_KEY_STEP = 16

export function WikiServingBrowser({
  kbName,
  docs,
  loading,
  selectedItemId,
  overviewKind,
  onClearOverviewKind,
  onSelectDoc,
  onOpenObject,
  onOpenDocument,
}: {
  kbName: string
  docs: readonly WikiDocRecord[]
  loading: boolean
  selectedItemId?: string
  overviewKind?: OverviewKnowledgeKind
  onClearOverviewKind: () => void
  onSelectDoc: (doc: WikiDocRecord) => void
  onOpenObject: (namespace: string, objectId: string) => void
  onOpenDocument: (documentId: string, revisionId?: string) => void
}) {
  const [pinned, setPinned] = useState(true)
  const [dirWidth, setDirWidth] = useState(WIKI_DIR_DEFAULT_WIDTH)
  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)

  const visibleDocs = useMemo(() => {
    if (!overviewKind || overviewKind === 'index') return docs
    return docs.filter((doc) => overviewKnowledgeKind(doc) === overviewKind)
  }, [docs, overviewKind])

  const selectedDoc = useMemo(() => {
    if (visibleDocs.length === 0 && docs.length === 0) return null
    if (selectedItemId) {
      const exact = docs.find((d) => d.wikiPageId === selectedItemId || d.path === selectedItemId)
      if (exact) return exact
    }
    if (overviewKind === 'index') {
      return docs.find((d) => d.path === 'index.md') ?? visibleDocs[0] ?? null
    }
    return visibleDocs[0] ?? docs[0] ?? null
  }, [docs, visibleDocs, selectedItemId, overviewKind])

  const clampWidth = useCallback((value: number): number => {
    return Math.round(Math.min(Math.max(value, WIKI_DIR_MIN_WIDTH), WIKI_DIR_MAX_WIDTH))
  }, [])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: dirWidth }
    event.currentTarget.setPointerCapture(event.pointerId)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    setDirWidth(clampWidth(drag.startWidth + event.clientX - drag.startX))
  }

  const stopDrag = (event?: PointerEvent<HTMLDivElement>): void => {
    if (event && dragRef.current?.pointerId === event.pointerId) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    dragRef.current = null
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }

  useEffect(() => () => {
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }, [])

  const onResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      setDirWidth((w) => clampWidth(w + (event.key === 'ArrowRight' ? WIKI_DIR_KEY_STEP : -WIKI_DIR_KEY_STEP)))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setDirWidth(WIKI_DIR_MIN_WIDTH)
    } else if (event.key === 'End') {
      event.preventDefault()
      setDirWidth(WIKI_DIR_MAX_WIDTH)
    }
  }

  if (loading && docs.length === 0) {
    return <div className="page-loading"><Spinner /></div>
  }

  const filterHeader = overviewKind && overviewKind !== 'index' ? (
    <div className="ada-wiki-filter-bar">
      <span>{OVERVIEW_KIND_META[overviewKind].title}</span>
      <button type="button" className="ada-inline-link" onClick={onClearOverviewKind}>
        查看全部 Wiki
      </button>
    </div>
  ) : undefined

  const expandTrigger = !pinned ? (
    <button
      type="button"
      className="ada-icon-btn"
      aria-label="展开目录"
      title="展开目录"
      onClick={() => setPinned(true)}
    >
      <PanelLeftOpen size={16} strokeWidth={1.75} />
    </button>
  ) : undefined

  return (
    <div className="ada-wiki-frame">
      {pinned && (
        <>
          <aside
            id="wiki-directory-panel"
            className="ada-wiki-dir-aside"
            style={{ width: dirWidth, flexBasis: dirWidth }}
            aria-label="Wiki 文档目录"
          >
            <WikiDirectory
              docs={visibleDocs}
              selectedPath={selectedDoc?.path ?? null}
              pinned={pinned}
              {...(filterHeader ? { header: filterHeader } : {})}
              emptyMessage={docs.length > 0 && visibleDocs.length === 0 ? '该分类下暂无 Wiki 页面' : '暂无 Wiki 文档'}
              onPinnedChange={setPinned}
              onSelectDoc={onSelectDoc}
            />
          </aside>
          <div
            role="separator"
            tabIndex={0}
            aria-label="调整 Wiki 目录宽度"
            aria-orientation="vertical"
            aria-valuemin={WIKI_DIR_MIN_WIDTH}
            aria-valuemax={WIKI_DIR_MAX_WIDTH}
            aria-valuenow={dirWidth}
            aria-controls="wiki-directory-panel"
            className="ada-resize-divider"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onLostPointerCapture={() => stopDrag()}
            onDoubleClick={() => setDirWidth(WIKI_DIR_DEFAULT_WIDTH)}
            onKeyDown={onResizeKeyDown}
          />
        </>
      )}
      <WikiMarkdownPane
        kbName={kbName}
        selectedDoc={selectedDoc}
        allDocs={docs}
        {...(expandTrigger ? { headerStart: expandTrigger } : {})}
        onSelectDoc={onSelectDoc}
        onOpenObject={onOpenObject}
        onOpenDocument={onOpenDocument}
      />
    </div>
  )
}
