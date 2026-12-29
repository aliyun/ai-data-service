// Wiki document metadata and provenance drawer.
import { Check, Copy, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatIsoTime, wikiCategoryLabel, type WikiPage } from '../../lib/knowledge.ts'
import { KindBadge } from './concept-kind-style.tsx'

export function WikiDocumentInfo({
  open,
  page,
  onClose,
  onOpenDocument,
}: {
  open: boolean
  page: WikiPage
  onClose: () => void
  onOpenDocument: (documentId: string, revisionId?: string) => void
}) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = window.setTimeout(() => setCopyState('idle'), 2000)
    return () => window.clearTimeout(timer)
  }, [copyState])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const rawMetadata = JSON.stringify({
    WikiPageId: page.WikiPageId,
    Path: page.Path,
    ReleaseId: page.ReleaseId,
    Revision: page.Revision,
    Category: page.Category,
    DomainId: page.DomainId,
    LinkedObject: page.LinkedObject,
    UpdatedAt: page.UpdatedAt,
    EvidenceCount: page.Evidence.length,
    SectionCount: page.Sections.length,
  }, null, 2)

  async function copyRaw(): Promise<void> {
    setCopyState('idle')
    try {
      await navigator.clipboard.writeText(rawMetadata)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <aside className="ada-docinfo-sheet" role="dialog" aria-label="文档信息" data-wiki-document-info>
      <div className="ada-docinfo-head">
        <div>
          <h2>文档信息</h2>
          <p>当前 Wiki 页面的发布元数据、来源举证与原始字段。</p>
        </div>
        <button type="button" className="ada-icon-btn" aria-label="关闭文档信息" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <div className="ada-docinfo-body">
        {page.UpdatedAt && (
          <p className="muted" style={{ fontSize: 13 }}>更新于 {formatIsoTime(page.UpdatedAt)}</p>
        )}
        <dl className="ada-docinfo-dl">
          <dt>逻辑路径</dt>
          <dd><code>{page.Path}</code></dd>
          <dt>Release ID</dt>
          <dd><code>{page.ReleaseId}</code></dd>
          <dt>修订版本</dt>
          <dd><code>{page.Revision}</code></dd>
          <dt>页面类别</dt>
          <dd>{wikiCategoryLabel(page.Category)}</dd>
          {page.DomainId && (
            <>
              <dt>所属业务域</dt>
              <dd>{page.DomainId}</dd>
            </>
          )}
        </dl>

        <section className="ada-docinfo-section">
          <h3>来源举证（{page.Evidence.length}）</h3>
          {page.Evidence.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>暂无绑定来源文档。</p>
          ) : (
            <ul className="ada-docinfo-sources">
              {page.Evidence.map((item, index) => {
                const withdrawn = item.Status === 'WITHDRAWN'
                return (
                  <li key={`${item.DocumentId ?? item.Path ?? index}-${index}`} className={`ada-evidence-card${withdrawn ? ' withdrawn' : ''}`}>
                    <div className="ada-evidence-head">
                      <KindBadge kind="document" />
                      <span className="truncate mono-sm">{item.Path || item.DocumentId || '未命名文档'}</span>
                      {item.Locator && <span className="muted">· {item.Locator}</span>}
                    </div>
                    {!withdrawn && item.Quote && (
                      <blockquote className="ada-evidence-quote">{item.Quote}</blockquote>
                    )}
                    {withdrawn ? (
                      <span className="trust-badge warning">原件已撤回（不返回摘录，直接读取返回 410）</span>
                    ) : (
                      item.DocumentId && (
                        <button
                          type="button"
                          className="ada-inline-link"
                          onClick={() => onOpenDocument(item.DocumentId!, item.DocumentRevisionId)}
                        >
                          查看原文档
                        </button>
                      )
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <details className="ada-tech-details">
          <summary>原始元数据</summary>
          <div className="ada-raw-meta-wrap">
            <button type="button" className="button button-small" onClick={() => void copyRaw()}>
              {copyState === 'copied' ? <Check size={13} /> : <Copy size={13} />}
              {copyState === 'copied' ? '已复制' : copyState === 'failed' ? '复制失败' : '复制 JSON'}
            </button>
            <pre className="ada-raw-meta-pre"><code>{rawMetadata}</code></pre>
          </div>
        </details>
      </div>
    </aside>
  )
}
