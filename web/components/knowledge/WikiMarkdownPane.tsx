// Wiki Markdown reading pane with section badges, TOC scrollspy, and metadata drawer.
// wiki-reading-header.tsx, and wiki-section-block.tsx.
import { ArrowUpRight, Info } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, errorText } from '../../lib/api.ts'
import { formatIsoTime, getWikiPage, wikiCategoryLabel, type WikiPage } from '../../lib/knowledge.ts'
import { ErrorBanner, MarkdownText, Spinner } from '../ui.tsx'
import { domainLabel } from './concept-adapter.ts'
import { KindBadge } from './concept-kind-style.tsx'
import { conceptIconForKind } from './knowledge-navigation-icons.ts'
import { TrustDetailBadge } from './TrustDetailBadge.tsx'
import { WikiDocumentInfo } from './WikiDocumentInfo.tsx'
import { slugWikiHeading, wikiDocLabel, type WikiDocRecord } from './wiki-directory-model.ts'

function stripWikiArtifacts(markdown: string): string {
  return markdown
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
    .replace(/<!--\s*\/?ada:section\b[^>]*-->\r?\n?/g, '')
    .trim()
}

interface OutlineEntry {
  id: string
  title: string
  depth: number
}

export function WikiMarkdownPane({
  kbName,
  selectedDoc,
  allDocs,
  headerStart,
  onSelectDoc,
  onOpenObject,
  onOpenDocument,
}: {
  kbName: string
  selectedDoc: WikiDocRecord | null
  allDocs: readonly WikiDocRecord[]
  headerStart?: ReactNode
  onSelectDoc: (doc: WikiDocRecord) => void
  onOpenObject: (namespace: string, objectId: string) => void
  onOpenDocument: (documentId: string, revisionId?: string) => void
}) {
  const [page, setPage] = useState<WikiPage | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [infoOpen, setInfoOpen] = useState(false)
  const [outline, setOutline] = useState<OutlineEntry[]>([])
  const [activeHeading, setActiveHeading] = useState('')

  const scrollRef = useRef<HTMLDivElement>(null)
  const articleRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setInfoOpen(false)
    if (!selectedDoc) {
      setPage(null)
      setError('')
      return
    }
    let cancelled = false
    setLoading(true)
    setError('')
    getWikiPage({ KnowledgeBaseName: kbName, WikiPageId: selectedDoc.wikiPageId })
      .then((loaded) => {
        if (!cancelled) {
          setPage(loaded)
          setLoading(false)
        }
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setPage(null)
        setError(reason instanceof ApiError && reason.status === 410
          ? `文档已撤回：${errorText(reason)}`
          : errorText(reason))
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [kbName, selectedDoc])

  // Build heading outline from rendered DOM after content updates.
  useLayoutEffect(() => {
    const article = articleRef.current
    if (!article || loading || !page) {
      setOutline([])
      return
    }
    const counts = new Map<string, number>()
    const headings = Array.from(article.querySelectorAll<HTMLElement>('h2, h3'))
      .filter((el) => !el.closest('header') && !el.closest('[data-wiki-document-info]'))
    const entries: OutlineEntry[] = []
    for (const heading of headings) {
      const title = heading.textContent?.trim() ?? ''
      if (!title) continue
      const base = slugWikiHeading(title)
      const count = counts.get(base) ?? 0
      counts.set(base, count + 1)
      const id = count === 0 ? base : `${base}-${count}`
      heading.id = id
      entries.push({ id, title, depth: heading.tagName === 'H3' ? 3 : 2 })
    }
    setOutline(entries)
    setActiveHeading(entries[0]?.id ?? '')
  }, [page, loading])

  // Scrollspy active heading highlight.
  useEffect(() => {
    const root = scrollRef.current
    if (!root || outline.length === 0) return
    const onScroll = (): void => {
      const threshold = root.getBoundingClientRect().top + 64
      let current = outline[0]?.id ?? ''
      for (const entry of outline) {
        const el = document.getElementById(entry.id)
        if (el && el.getBoundingClientRect().top <= threshold) current = entry.id
      }
      if (root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 4) {
        current = outline.at(-1)?.id ?? current
      }
      setActiveHeading(current)
    }
    onScroll()
    root.addEventListener('scroll', onScroll, { passive: true })
    return () => root.removeEventListener('scroll', onScroll)
  }, [outline])

  const relatedDocs = useMemo(() => {
    if (!page) return []
    return allDocs
      .filter((doc) => doc.wikiPageId !== page.WikiPageId)
      .slice(0, 4)
  }, [allDocs, page])

  const evidencePaths = useMemo(
    () => (page ? page.Evidence.map((e) => e.Path || e.DocumentId || '').filter(Boolean) : []),
    [page],
  )

  const scrollToHeading = (id: string): void => {
    const root = scrollRef.current
    const el = document.getElementById(id)
    if (!root || !el) return
    const delta = el.getBoundingClientRect().top - root.getBoundingClientRect().top
    root.scrollTo({ top: Math.max(0, root.scrollTop + delta - 20), behavior: 'smooth' })
    setActiveHeading(id)
  }

  if (!selectedDoc) {
    return (
      <div className="ada-wiki-reader-shell">
        {headerStart && <div className="ada-wiki-empty-bar">{headerStart}</div>}
        <div className="ada-empty-state">
          <p className="ada-empty-title">选择文档</p>
          <p className="muted">通过左侧「目录」选择 Wiki 页面在此阅读。</p>
        </div>
      </div>
    )
  }

  return (
    <div className="ada-wiki-reader-shell">
      <div ref={scrollRef} className="ada-wiki-reader-scroll">
        <div className={`ada-wiki-reader-grid${outline.length > 0 || relatedDocs.length > 0 ? ' has-aside' : ''}`}>
          <div className="ada-wiki-reader-main">
            {loading && <div className="page-loading"><Spinner /></div>}
            {!loading && error && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {headerStart}
                <ErrorBanner message={error} />
              </div>
            )}
            {!loading && !error && page && (
              <article ref={articleRef} className="ada-wiki-article">
                <header className="ada-wiki-reading-header">
                  <div className="ada-wiki-reading-title-row">
                    {headerStart}
                    <h1>{page.Title}</h1>
                    <KindBadge kind="wiki" />
                  </div>
                  <div className="ada-wiki-reading-meta">
                    <span className="badge">{wikiCategoryLabel(page.Category)}</span>
                    {page.DomainId && <span>{domainLabel(page.DomainId)}</span>}
                    <button
                      type="button"
                      className="ada-meta-ghost-btn"
                      aria-expanded={infoOpen}
                      onClick={() => setInfoOpen((prev) => !prev)}
                    >
                      {page.Evidence.length > 0 ? `${page.Evidence.length} 个来源` : '暂无来源'}
                    </button>
                    <button
                      type="button"
                      className="ada-meta-ghost-btn"
                      aria-expanded={infoOpen}
                      onClick={() => setInfoOpen((prev) => !prev)}
                    >
                      文档信息
                      <Info size={13} aria-hidden="true" />
                    </button>
                    {page.UpdatedAt && <span>更新于 {formatIsoTime(page.UpdatedAt)}</span>}
                  </div>
                  {page.LinkedObject && (() => {
                    const linked = page.LinkedObject
                    const Icon = conceptIconForKind(linked.TargetKind)
                    return (
                      <div className="ada-wiki-linked-row">
                        <button
                          type="button"
                          className="ada-ref-chip"
                          onClick={() => onOpenObject(linked.TargetNamespace, linked.TargetId)}
                        >
                          <KindBadge kind={linked.TargetKind} icon={Icon} />
                          <span>{linked.TargetTitle || linked.TargetId}</span>
                          <ArrowUpRight size={13} className="muted" aria-hidden="true" />
                        </button>
                      </div>
                    )
                  })()}
                </header>

                {page.QaContent && (
                  <section className="ada-wiki-qa-card">
                    {page.QaContent.Question && (
                      <div className="ada-wiki-qa-question">问：{page.QaContent.Question}</div>
                    )}
                    {page.QaContent.Answer && <MarkdownText text={page.QaContent.Answer} />}
                    {page.QaContent.SuggestedModelingNote && (
                      <div className="ada-wiki-qa-note">
                        <strong>建模建议：</strong>{page.QaContent.SuggestedModelingNote}
                      </div>
                    )}
                  </section>
                )}

                {page.Sections.length > 0 ? (
                  page.Sections.map((section) => (
                    <section key={section.SectionKey} className="ada-wiki-section" data-wiki-section={section.SectionKey}>
                      <div className="ada-wiki-section-head">
                        <h2>{section.Title}</h2>
                        <TrustDetailBadge trust={section.Trust} evidencePaths={evidencePaths} />
                        <span className="ada-wiki-section-meta">
                          {section.ManagedBy === 'HUMAN' ? '人工维护' : section.ManagedBy === 'SYSTEM' ? '系统生成' : '模型生成'}
                          {section.UpdatedAt ? ` · ${formatIsoTime(section.UpdatedAt)}` : ''}
                        </span>
                      </div>
                      <div className="ada-wiki-section-body">
                        <MarkdownText text={stripWikiArtifacts(section.Content)} />
                      </div>
                    </section>
                  ))
                ) : (
                  <section className="ada-wiki-section">
                    <div className="ada-wiki-section-body">
                      <MarkdownText text={stripWikiArtifacts(page.Markdown)} />
                    </div>
                  </section>
                )}
              </article>
            )}
          </div>

          {!loading && !error && page && (outline.length > 0 || relatedDocs.length > 0) && (
            <aside className="ada-wiki-toc-aside" aria-label="页面导航">
              {outline.length > 0 && (
                <nav aria-label="目录">
                  <p className="ada-wiki-toc-title">目录</p>
                  <ul className="ada-wiki-toc-list">
                    {outline.map((entry) => (
                      <li key={entry.id}>
                        <button
                          type="button"
                          aria-current={activeHeading === entry.id ? 'location' : undefined}
                          className={`ada-wiki-toc-item${entry.depth > 2 ? ' depth-3' : ''}${activeHeading === entry.id ? ' active' : ''}`}
                          onClick={() => scrollToHeading(entry.id)}
                        >
                          {entry.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
              {relatedDocs.length > 0 && (
                <nav className={`ada-wiki-related${outline.length > 0 ? ' with-border' : ''}`} aria-label="相关文档">
                  <p className="ada-wiki-toc-title">相关文档</p>
                  <ul className="ada-wiki-related-list">
                    {relatedDocs.map((doc) => (
                      <li key={doc.wikiPageId}>
                        <button type="button" className="ada-wiki-related-link" onClick={() => onSelectDoc(doc)}>
                          <span className="truncate">{wikiDocLabel(doc)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
            </aside>
          )}
        </div>
      </div>

      {page && (
        <WikiDocumentInfo
          open={infoOpen}
          page={page}
          onClose={() => setInfoOpen(false)}
          onOpenDocument={onOpenDocument}
        />
      )}
    </div>
  )
}
