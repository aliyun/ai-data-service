// Read-only source documents file browser.
// and knowledge-files-view.tsx (read-only, powered by SearchKnowledgeBases + GetKnowledgeDocument).
import {
  ChevronRight,
  Download,
  FileText,
  Folder,
  Info,
  Lock,
  Search,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ApiError, errorText } from '../../lib/api.ts'
import {
  formatBytes,
  formatIsoTime,
  getKnowledgeDocument,
  type KnowledgeDocument,
  type SearchHit,
} from '../../lib/knowledge.ts'
import { ErrorBanner, Spinner } from '../ui.tsx'
import { normalizeSearchText } from './wiki-directory-model.ts'

export function KnowledgeFilesBrowser({
  kbName,
  documentHits,
  loading,
  selectedItemId,
  onSelectItem,
}: {
  kbName: string
  documentHits: readonly SearchHit[]
  loading: boolean
  selectedItemId?: string
  onSelectItem: (docId?: string) => void
}) {
  const [dir, setDir] = useState('')
  const [query, setQuery] = useState('')
  const [previewWidth, setPreviewWidth] = useState(420)
  const [docState, setDocState] = useState<
    | { kind: 'idle' }
    | { kind: 'loading' }
    | { kind: 'withdrawn'; message: string }
    | { kind: 'error'; message: string }
    | { kind: 'ready'; doc: KnowledgeDocument }
  >({ kind: 'idle' })

  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)

  useEffect(() => {
    setDir('')
    setQuery('')
  }, [kbName])

  useEffect(() => {
    if (!selectedItemId) {
      setDocState({ kind: 'idle' })
      return
    }
    let cancelled = false
    setDocState({ kind: 'loading' })
    getKnowledgeDocument({ KnowledgeBaseName: kbName, DocumentId: selectedItemId })
      .then((doc) => {
        if (!cancelled) setDocState({ kind: 'ready', doc })
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        if (reason instanceof ApiError && reason.status === 410) {
          setDocState({ kind: 'withdrawn', message: errorText(reason) })
        } else {
          setDocState({ kind: 'error', message: errorText(reason) })
        }
      })
    return () => {
      cancelled = true
    }
  }, [kbName, selectedItemId])

  const crumbs = useMemo(() => (dir ? dir.split('/').filter(Boolean) : []), [dir])

  const { folders, files } = useMemo(() => {
    const needle = normalizeSearchText(query)
    if (needle) {
      const matched = documentHits.filter((hit) =>
        normalizeSearchText(`${hit.Citation.Title} ${hit.Citation.Path ?? ''} ${hit.Snippet}`).includes(needle),
      )
      return { folders: [] as { name: string; path: string; count: number }[], files: matched }
    }
    const prefix = dir ? `${dir}/` : ''
    const folderCounts = new Map<string, number>()
    const directFiles: SearchHit[] = []
    for (const hit of documentHits) {
      const p = hit.Citation.Path ?? hit.Citation.Title
      if (!p.startsWith(prefix)) continue
      const rest = p.slice(prefix.length)
      const slash = rest.indexOf('/')
      if (slash > 0) {
        const folderName = rest.slice(0, slash)
        folderCounts.set(folderName, (folderCounts.get(folderName) ?? 0) + 1)
      } else {
        directFiles.push(hit)
      }
    }
    const folderList = [...folderCounts.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'zh-Hans-CN'))
      .map(([name, count]) => ({ name, path: prefix ? `${prefix}${name}` : name, count }))
    return { folders: folderList, files: directFiles }
  }, [dir, documentHits, query])

  const onResizeStart = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: previewWidth }
    event.currentTarget.setPointerCapture(event.pointerId)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

  const onResizeMove = (event: PointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const next = Math.round(Math.min(Math.max(drag.startWidth - (event.clientX - drag.startX), 300), 680))
    setPreviewWidth(next)
  }

  const stopResize = (event?: PointerEvent<HTMLDivElement>): void => {
    if (event && dragRef.current?.pointerId === event.pointerId) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    dragRef.current = null
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }

  return (
    <div className="ada-files-shell">
      <div className="ada-files-main">
        <div className="ada-files-toolbar">
          <div className="ada-files-heading">
            <h1>原始资料</h1>
            <span className="ada-wiki-dir-count">{documentHits.length} 份</span>
          </div>
          <div className="ada-wiki-dir-search" style={{ width: 240 }}>
            <Search size={13} aria-hidden="true" />
            <input
              value={query}
              placeholder="搜索文档路径或内容…"
              aria-label="搜索原始资料"
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button type="button" className="ada-icon-btn small" aria-label="清空" onClick={() => setQuery('')}>
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <nav className="ada-files-breadcrumbs" aria-label="目录面包屑">
          <button type="button" className={crumbs.length === 0 ? 'current' : ''} onClick={() => setDir('')}>
            知识库根目录
          </button>
          {crumbs.map((seg, idx) => {
            const path = crumbs.slice(0, idx + 1).join('/')
            const last = idx === crumbs.length - 1
            return (
              <span key={path} className="ada-files-crumb-seg">
                <ChevronRight size={13} className="muted" aria-hidden="true" />
                <button type="button" className={last ? 'current' : ''} onClick={() => setDir(path)}>
                  {seg}
                </button>
              </span>
            )
          })}
        </nav>

        {loading && documentHits.length === 0 ? (
          <div className="page-loading"><Spinner /></div>
        ) : folders.length === 0 && files.length === 0 ? (
          <div className="ada-empty-state"><p className="muted">没有匹配的原始文档。</p></div>
        ) : (
          <div className="ada-file-list-card" role="table" aria-label="原始资料列表">
            <div className="ada-file-grid-head" role="row">
              <span role="columnheader">名称</span>
              <span role="columnheader">路径与修订</span>
              <span role="columnheader">状态</span>
              <span role="columnheader" style={{ textAlign: 'right' }}>操作</span>
            </div>
            {folders.map((folder) => (
              <div
                key={folder.path}
                role="button"
                tabIndex={0}
                className="ada-file-grid-row folder"
                onClick={() => setDir(folder.path)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.target === e.currentTarget) setDir(folder.path)
                }}
              >
                <span className="ada-file-cell-name">
                  <Folder size={15} strokeWidth={1.75} style={{ color: 'var(--aw-status-info-fg)' }} aria-hidden="true" />
                  <span className="truncate">{folder.name}</span>
                </span>
                <span className="muted" style={{ fontSize: 12 }}>{folder.count} 份文件</span>
                <span className="muted">—</span>
                <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <ChevronRight size={14} className="muted" aria-hidden="true" />
                </span>
              </div>
            ))}
            {files.map((hit) => {
              const active = selectedItemId === hit.Citation.ResourceId
              const withdrawn = hit.Citation.EvidenceStatus === 'WITHDRAWN'
              return (
                <div
                  key={hit.Citation.ResourceId}
                  role="button"
                  tabIndex={0}
                  aria-current={active ? 'true' : undefined}
                  className={`ada-file-grid-row${active ? ' selected' : ''}`}
                  onClick={() => onSelectItem(hit.Citation.ResourceId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.target === e.currentTarget) onSelectItem(hit.Citation.ResourceId)
                  }}
                >
                  <span className="ada-file-cell-name">
                    <FileText size={15} strokeWidth={1.75} className="muted" aria-hidden="true" />
                    <span className="truncate">{hit.Citation.Title}</span>
                  </span>
                  <span className="ada-file-cell-path truncate">
                    {hit.Citation.Path || '-'}
                  </span>
                  <span>
                    <span className={`badge${withdrawn ? '' : ' badge-official'}`}>
                      {withdrawn ? 'WITHDRAWN' : 'ACTIVE'}
                    </span>
                  </span>
                  <span className="ada-file-row-actions">
                    <button
                      type="button"
                      className="ada-icon-btn small"
                      aria-label={`查看 ${hit.Citation.Title}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectItem(hit.Citation.ResourceId)
                      }}
                    >
                      <Info size={14} />
                    </button>
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {selectedItemId && (
        <>
          <div
            role="separator"
            tabIndex={0}
            aria-label="调整文档详情宽度"
            aria-orientation="vertical"
            className="ada-resize-divider"
            onPointerDown={onResizeStart}
            onPointerMove={onResizeMove}
            onPointerUp={stopResize}
            onPointerCancel={stopResize}
            onLostPointerCapture={() => stopResize()}
          />
          <aside className="ada-files-preview" style={{ width: previewWidth, flexBasis: previewWidth }}>
            <div className="ada-files-preview-bar">
              <span>文档详情</span>
              <button type="button" className="ada-icon-btn" aria-label="关闭预览" onClick={() => onSelectItem(undefined)}>
                <X size={15} />
              </button>
            </div>
            <div className="ada-files-preview-body">
              {docState.kind === 'loading' && <div className="page-loading"><Spinner /></div>}
              {docState.kind === 'withdrawn' && (
                <div className="banner banner-info">
                  <Info size={16} />
                  <span>该文档已撤回（410 Gone.DocumentWithdrawn）：{docState.message}</span>
                </div>
              )}
              {docState.kind === 'error' && <ErrorBanner message={docState.message} />}
              {docState.kind === 'ready' && (
                <div className="ada-doc-preview-content">
                  <div className="ada-concept-title-row">
                    <FileText size={18} className="muted" aria-hidden="true" />
                    <h2 style={{ fontSize: 16 }}>{docState.doc.Download?.FileName || docState.doc.Path.split('/').pop() || docState.doc.DocumentId}</h2>
                  </div>
                  <div className="ada-wiki-reading-meta">
                    <span className="badge badge-official">{docState.doc.Status}</span>
                    <span>修订 #{docState.doc.RevisionNumber}</span>
                    <span>{formatBytes(docState.doc.SizeBytes)}</span>
                  </div>
                  <dl className="ada-spec-dl">
                    <div className="ada-spec-item"><dt>逻辑路径</dt><dd><code>{docState.doc.Path}</code></dd></div>
                    <div className="ada-spec-item"><dt>文档 ID</dt><dd><code>{docState.doc.DocumentId}</code></dd></div>
                    <div className="ada-spec-item"><dt>修订 ID</dt><dd><code>{docState.doc.DocumentRevisionId}</code></dd></div>
                    <div className="ada-spec-item"><dt>MIME 类型</dt><dd><code>{docState.doc.ContentType}</code></dd></div>
                    <div className="ada-spec-item"><dt>创建时间</dt><dd>{formatIsoTime(docState.doc.CreatedAt)}</dd></div>
                    <div className="ada-spec-item"><dt>更新时间</dt><dd>{formatIsoTime(docState.doc.UpdatedAt)}</dd></div>
                  </dl>
                  {docState.doc.Download ? (
                    <div className="ada-doc-dl-box">
                      <span className="muted" style={{ fontSize: 12 }}>
                        限时下载链接有效至 {formatIsoTime(docState.doc.Download.ExpiresAt)}（本地 Mock 模拟文件）
                      </span>
                      <a
                        className="button button-primary button-small"
                        href={docState.doc.Download.DownloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Download size={14} />下载原件
                      </a>
                    </div>
                  ) : (
                    <div className="banner banner-info">
                      <Lock size={15} />
                      <span>
                        当前仅返回元数据（未签发 <code>Download</code> 链接），模拟线上缺少 <code>ada:DownloadFile</code> 独立权限时的契约表现。
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  )
}
