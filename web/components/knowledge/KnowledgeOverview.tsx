// Knowledge base overview dashboard (read-only).
// (EstablishedKnowledgeOverview + KnowledgeBrowse) backed by the 7 frozen read-only APIs.
import {
  ArrowRight,
  Box,
  ChartNoAxesColumnIncreasing,
  ChevronRight,
  Database,
  FileText,
  Grid2X2,
  Network,
  Plug,
  Search,
} from 'lucide-react'
import { useMemo } from 'react'
import {
  formatIsoTime,
  visibilityLabel,
  type KnowledgeBaseSummary,
  type SearchHit,
} from '../../lib/knowledge.ts'
import type { WorkspaceTab } from './KnowledgeWorkspaceNav.tsx'
import {
  OVERVIEW_KIND_META,
  OVERVIEW_KNOWLEDGE_KINDS,
  overviewKnowledgeKind,
  wikiDocLabel,
  type OverviewKnowledgeKind,
  type WikiDocRecord,
} from './wiki-directory-model.ts'

const KIND_ICONS = {
  concept: FileText,
  metric: ChartNoAxesColumnIncreasing,
  entity: Box,
  dimension: Grid2X2,
  table: Database,
  index: Search,
} as const

export function KnowledgeOverview({
  kb,
  wikiDocs,
  documentHits,
  semanticCount,
  loading,
  onNavigate,
  onOpenWikiKind,
}: {
  kb: KnowledgeBaseSummary
  wikiDocs: readonly WikiDocRecord[]
  documentHits: readonly SearchHit[]
  semanticCount: number
  loading: boolean
  onNavigate: (tab: WorkspaceTab, itemId?: string) => void
  onOpenWikiKind: (kind: OverviewKnowledgeKind) => void
}) {
  const countsByKind = useMemo(() => {
    const counts = new Map<OverviewKnowledgeKind, number>()
    for (const kind of OVERVIEW_KNOWLEDGE_KINDS) counts.set(kind, 0)
    for (const doc of wikiDocs) {
      const kind = overviewKnowledgeKind(doc)
      counts.set(kind, (counts.get(kind) ?? 0) + 1)
    }
    counts.set('index', wikiDocs.length)
    return counts
  }, [wikiDocs])

  const recentDocs = useMemo(() => {
    return [...wikiDocs]
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
      .slice(0, 6)
  }, [wikiDocs])

  const topDocuments = documentHits.slice(0, 3)
  const official = kb.Visibility === 'OFFICIAL' || kb.KnowledgeBaseType === 'OFFICIAL'

  return (
    <div className="ada-ws-scroll" data-testid="knowledge-established-overview">
      <div className="ada-ov-identity">
        <div className="ada-ov-title-row">
          <h1>{kb.DisplayName || kb.Name}</h1>
          <span className={`ada-kb-meta-pill${official ? ' official' : ''}`}>
            {visibilityLabel(kb.Visibility)}
          </span>
          {kb.OutputLanguage && <span className="badge">{kb.OutputLanguage}</span>}
        </div>
        {kb.DisplayName && kb.DisplayName !== kb.Name && (
          <p className="ada-ov-slug">{kb.Name}</p>
        )}
        <p className="ada-ov-desc">{kb.Description?.trim() || '暂无描述'}</p>
      </div>

      <div className="ada-ov-grid">
        <div className="ada-ov-browse">
          <section aria-label="按类别浏览知识">
            <div className="ada-ov-kind-grid">
              {OVERVIEW_KNOWLEDGE_KINDS.map((kind) => {
                const Icon = KIND_ICONS[kind]
                const meta = OVERVIEW_KIND_META[kind]
                const count = countsByKind.get(kind) ?? 0
                return (
                  <button
                    key={kind}
                    type="button"
                    className="ada-ov-kind-card"
                    onClick={() => onOpenWikiKind(kind)}
                  >
                    <Icon size={22} strokeWidth={1.75} className="ada-ov-kind-icon" aria-hidden="true" />
                    <span className="ada-ov-kind-text">
                      <span className="ada-ov-kind-title">
                        {meta.title}
                        {count > 0 && <span className="ada-ov-kind-count">{count}</span>}
                      </span>
                      <span className="ada-ov-kind-desc">{meta.description}</span>
                    </span>
                    <ChevronRight size={16} className="ada-ov-kind-chevron" aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </section>

          <section>
            <h2 className="ada-ov-section-title">最近更新</h2>
            {loading && wikiDocs.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>正在读取知识目录…</p>
            ) : recentDocs.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>当前知识库还没有已发布的 Wiki 页面。</p>
            ) : (
              <ul className="ada-ov-recent-list">
                {recentDocs.map((doc) => (
                  <li key={doc.wikiPageId}>
                    <button
                      type="button"
                      className="ada-ov-recent-row"
                      onClick={() => onNavigate('wiki', doc.wikiPageId)}
                    >
                      <FileText size={15} className="muted" aria-hidden="true" />
                      <span className="ada-ov-recent-title truncate">{wikiDocLabel(doc)}</span>
                      <span className="ada-ov-recent-path truncate">{doc.path}</span>
                      {doc.updatedAt && <time className="ada-ov-recent-time">{formatIsoTime(doc.updatedAt)}</time>}
                      <ChevronRight size={14} className="muted" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="ada-ov-note">
            当前页面基于首批 7 个只读知识库 OpenAPI 构建（本地模拟），支持浏览 Wiki 目录、本体/规则/行动视图、指标与物理表及文档下载。
          </p>
        </div>

        <aside className="ada-ov-aside">
          <div className="ada-ov-card">
            <div className="ada-ov-card-head">
              <h2>资料来源</h2>
            </div>
            <div className="ada-ov-source-sections">
              <section className="ada-ov-source-block">
                <div className="ada-ov-source-head">
                  <h3><FileText size={15} strokeWidth={1.75} aria-hidden="true" />原始资料</h3>
                  <button type="button" className="ada-ov-link" onClick={() => onNavigate('documents')}>
                    查看全部<ArrowRight size={13} aria-hidden="true" />
                  </button>
                </div>
                {topDocuments.length > 0 ? (
                  <ul className="ada-ov-doc-list">
                    {topDocuments.map((doc) => (
                      <li key={doc.Citation.ResourceId}>
                        <button
                          type="button"
                          className="ada-ov-doc-row"
                          onClick={() => onNavigate('documents', doc.Citation.ResourceId)}
                        >
                          <FileText size={14} className="muted" aria-hidden="true" />
                          <span className="truncate" title={doc.Citation.Path || doc.Citation.Title}>
                            {doc.Citation.Path || doc.Citation.Title}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted" style={{ fontSize: 13 }}>共 {kb.Stats.DocumentCount} 份有效文档。</p>
                )}
              </section>
              <section className="ada-ov-source-block">
                <div className="ada-ov-source-head">
                  <h3><Plug size={15} strokeWidth={1.75} aria-hidden="true" />数据连接器</h3>
                  <span className="ada-ov-stat-num">{kb.Stats.ConnectorBindingCount}</span>
                </div>
                <p className="muted" style={{ fontSize: 13 }}>
                  {kb.ConnectorIds.length > 0
                    ? `已绑定：${kb.ConnectorIds.join('、')}`
                    : '尚未绑定外部连接器。'}
                </p>
              </section>
            </div>
          </div>

          <div className="ada-ov-card">
            <div className="ada-ov-card-head">
              <h2 className="ada-ov-card-title-icon">
                <Network size={15} strokeWidth={1.75} aria-hidden="true" />
                语义模型
              </h2>
              <button type="button" className="ada-ov-link" onClick={() => onNavigate('semantic')}>
                查看全部<ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
            {semanticCount === 0 ? (
              <div className="ada-ov-semantic-empty">
                <Network size={22} strokeWidth={1.6} aria-hidden="true" />
                <div>
                  <div className="ada-ov-semantic-empty-title">暂无语义片段</div>
                  <div className="ada-ov-semantic-empty-desc">省略 Targets 检索时会召回关联语义模型片段。</div>
                </div>
              </div>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>
                已收录 {semanticCount} 条语义模型定义片段（通过省略 Targets 参数的 SearchKnowledgeBases 召回）。
              </p>
            )}
          </div>

          <div className="ada-ov-card">
            <div className="ada-ov-card-head">
              <h2>知识资产统计</h2>
            </div>
            <ul className="ada-ov-stat-list">
              {[
                { label: 'Wiki 页面', value: kb.Stats.WikiPageCount, tab: 'wiki' as const },
                { label: '本体对象', value: kb.Stats.OntologyObjectCount, tab: 'entities' as const },
                { label: '数据模型', value: kb.Stats.DataModelObjectCount, tab: 'metrics' as const },
                { label: '业务域', value: kb.Stats.DomainCount, tab: 'metrics' as const },
              ].map((row) => (
                <li key={row.label}>
                  <button type="button" className="ada-ov-stat-row" onClick={() => onNavigate(row.tab)}>
                    <span>{row.label}</span>
                    <span className="spacer" />
                    <span className="ada-ov-stat-num">{row.value}</span>
                    <ChevronRight size={14} className="muted" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="ada-ov-release">
              Release：<code>{kb.CurrentReleaseId}</code>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
