// Structured concept detail reading view.
import { ArrowLeft, ArrowUpRight, PanelLeftOpen } from 'lucide-react'
import { formatIsoTime } from '../../lib/knowledge.ts'
import { MarkdownText } from '../ui.tsx'
import { conceptTitle, domainLabel, type ConceptGraph, type ConceptNode } from './concept-adapter.ts'
import { KindBadge, okfKindLabel } from './concept-kind-style.tsx'
import { conceptIconForKind } from './knowledge-navigation-icons.ts'
import { TrustDetailBadge } from './TrustDetailBadge.tsx'

const SPEC_LABELS: Readonly<Record<string, string>> = {
  Aliases: '别名',
  EntityId: '关联实体',
  PropertyKey: '属性键',
  ValueType: '值类型',
  RuleKind: '规则类型',
  Severity: '严重度',
  AppliesToObjectId: '作用对象',
  TargetEntityId: '目标实体',
  PropertyChanges: '属性变更',
  Grain: '粒度',
  AnchorEntityId: '锚点实体',
  AtomicMetricId: '原子指标',
  ModifierIds: '修饰词',
  TimePeriodId: '时间周期',
  MeasureExpression: '度量表达式',
  BusinessProcessId: '业务过程',
  SourceDwdTableIds: '上游 DWD 表',
  SourceOdsTableIds: '上游 ODS 表',
  TableId: '关联物理表',
  Source: '数据源表',
  AssetUri: '物理资产 URI',
  SourceEntityId: '源实体',
  TargetEntityId_rel: '目标实体',
  Cardinality: '基数',
}

const SLOT_LABELS: Readonly<Record<string, string>> = {
  applies_to_ref: '作用于',
  object_ref: '作用对象',
  entity_ref: '关联实体',
  source: '源实体',
  target: '目标实体',
  changes: '状态变更',
  metric_refs: '关联指标',
  source_table_refs: '来源物理表',
  downstream_table_refs: '下游汇总表',
  process_ref: '业务过程',
  atomic_metric_ref: '原子指标',
  dimension_ref: '关联维度',
  measure_ref: '关联度量',
}

function formatSpecVal(value: unknown, graph: ConceptGraph): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') {
    const ref = graph.byId.get(value)
    return ref ? `${conceptTitle(ref)} (${value})` : value
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return graph.byId.get(item) ? conceptTitle(graph.byId.get(item)!) : item
        if (item && typeof item === 'object') return JSON.stringify(item)
        return String(item)
      })
      .join('、')
  }
  return JSON.stringify(value)
}

export function ConceptReadingView({
  concept,
  graph,
  breadcrumbLabel,
  directoryCollapsed = false,
  onExpandDirectory,
  onBack,
  onSelectConcept,
  onOpenDocument,
}: {
  concept: ConceptNode
  graph: ConceptGraph
  breadcrumbLabel?: string
  directoryCollapsed?: boolean
  onExpandDirectory?: () => void
  onBack?: () => void
  onSelectConcept: (id: string) => void
  onOpenDocument?: (documentId: string, revisionId?: string) => void
}) {
  const Icon = conceptIconForKind(concept.kind)
  const specEntries = concept.rawSpec
    ? Object.entries(concept.rawSpec).filter(([, v]) => v !== undefined && v !== null)
    : []
  const refGroups = Object.entries(concept.refs).filter(([, list]) => list.length > 0)
  const evidencePaths = concept.provenance.Evidence.map((e) => e.Path || e.DocumentId || '').filter(Boolean)

  return (
    <div className="ada-concept-reading" data-concept-document>
      <header className="ada-concept-reading-head">
        {(onBack || (directoryCollapsed && onExpandDirectory)) && (
          <div className="ada-concept-crumb-row">
            {directoryCollapsed && onExpandDirectory && (
              <button type="button" className="ada-icon-btn" aria-label="展开目录" title="展开目录" onClick={onExpandDirectory}>
                <PanelLeftOpen size={15} strokeWidth={1.75} />
              </button>
            )}
            {onBack && (
              <button type="button" className="ada-crumb-back-btn" onClick={onBack}>
                <ArrowLeft size={14} aria-hidden="true" />
                <span>{breadcrumbLabel ?? '返回总览'}</span>
              </button>
            )}
          </div>
        )}
        <div className="ada-concept-title-row">
          <KindBadge kind={concept.kind} icon={Icon} />
          {concept.layer && (
            <span className="badge">{concept.layer === 'PHYSICAL' ? '物理层' : concept.layer === 'ANALYTICAL' ? '分析层' : concept.layer}</span>
          )}
          <TrustDetailBadge trust={concept.trust} evidencePaths={evidencePaths} />
          <h1>{conceptTitle(concept)}</h1>
        </div>
        <div className="ada-wiki-reading-meta">
          <span><code>{concept.slug || concept.id}</code></span>
          {concept.domainId && <span>{domainLabel(concept.domainId)}</span>}
          <span>Release <code>{concept.releaseId.slice(0, 14)}…</code></span>
          {concept.updatedAt && <span>更新于 {formatIsoTime(concept.updatedAt)}</span>}
        </div>
        {concept.tags.length > 0 && (
          <div className="ada-tag-list">
            {concept.tags.map((tag) => (
              <span key={tag} className="ada-wiki-tag">{tag}</span>
            ))}
          </div>
        )}
      </header>

      {concept.description?.trim() && (
        <p className="ada-concept-desc">{concept.description}</p>
      )}

      {specEntries.length > 0 && (
        <section className="ada-concept-section" data-concept-section="overview">
          <h3>概览定义</h3>
          <dl className="ada-spec-dl">
            {specEntries.map(([key, value]) => (
              <div key={key} className="ada-spec-item">
                <dt>{SPEC_LABELS[key] ?? key}</dt>
                <dd><code>{formatSpecVal(value, graph)}</code></dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {refGroups.length > 0 && (
        <section className="ada-concept-section" data-concept-section="related">
          <h3>关联对象</h3>
          <div className="ada-related-groups">
            {refGroups.map(([slot, entries]) => (
              <div key={slot} className="ada-related-slot">
                <h4>{SLOT_LABELS[slot] ?? slot}</h4>
                <ul className="ada-related-chip-list">
                  {entries.map((entry, idx) => {
                    const target = graph.byId.get(entry.ref)
                    const label = target ? conceptTitle(target) : (entry.title || entry.key || entry.ref)
                    const canOpen = Boolean(target)
                    const TargetIcon = target ? conceptIconForKind(target.kind) : undefined
                    return (
                      <li key={`${entry.ref}-${idx}`}>
                        <button
                          type="button"
                          className="ada-ref-chip"
                          disabled={!canOpen}
                          onClick={() => target && onSelectConcept(target.id)}
                        >
                          {target && <KindBadge kind={target.kind} {...(TargetIcon ? { icon: TargetIcon } : {})} />}
                          <span>{label}</span>
                          {entry.to && <span className="ada-change-arrow">→ {entry.to}</span>}
                          {canOpen && <ArrowUpRight size={13} className="muted" aria-hidden="true" />}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {concept.body?.trim() && (
        <section className="ada-concept-section" data-concept-section="body">
          <h3>说明正文</h3>
          <MarkdownText text={concept.body} />
        </section>
      )}

      {(concept.provenance.Evidence.length > 0 || concept.provenance.VerifiedRecords.length > 0 || concept.provenance.Sources.length > 0) && (
        <section className="ada-concept-section" data-concept-section="provenance">
          <details className="ada-tech-details" open={concept.provenance.Evidence.length > 0}>
            <summary>举证来源与核验记录</summary>
            {concept.provenance.Generated && (
              <p className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                生成来源：{concept.provenance.Generated.ActorId} · {formatIsoTime(concept.provenance.Generated.OccurredAt)}
              </p>
            )}
            {concept.provenance.VerifiedRecords.length > 0 && (
              <ul className="ada-docinfo-sources" style={{ marginBottom: 10 }}>
                {concept.provenance.VerifiedRecords.map((rec, i) => (
                  <li key={`${rec.ActorId}-${i}`} className="ada-evidence-card">
                    <div className="ada-evidence-head">
                      <strong>{rec.ActorId}</strong>
                      <span className="badge">{rec.Mode}</span>
                      <span className="muted">{formatIsoTime(rec.VerifiedAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {concept.provenance.Evidence.length > 0 && (
              <ul className="ada-docinfo-sources">
                {concept.provenance.Evidence.map((item, i) => {
                  const withdrawn = item.Status === 'WITHDRAWN'
                  return (
                    <li key={`${item.DocumentId ?? i}-${i}`} className={`ada-evidence-card${withdrawn ? ' withdrawn' : ''}`}>
                      <div className="ada-evidence-head">
                        <KindBadge kind="document" />
                        <span className="truncate mono-sm">{item.Path || item.DocumentId || '未命名文档'}</span>
                        {item.Locator && <span className="muted">· {item.Locator}</span>}
                      </div>
                      {!withdrawn && item.Quote && <blockquote className="ada-evidence-quote">{item.Quote}</blockquote>}
                      {withdrawn ? (
                        <span className="trust-badge warning">原件已撤回（不返回摘录，直接读取返回 410）</span>
                      ) : (
                        item.DocumentId && onOpenDocument && (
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
          </details>
        </section>
      )}

      <section className="ada-concept-section" data-concept-section="additional">
        <details className="ada-tech-details">
          <summary>技术详情</summary>
          <dl className="ada-spec-dl">
            <div className="ada-spec-item"><dt>对象 ID</dt><dd><code>{concept.id}</code></dd></div>
            <div className="ada-spec-item"><dt>类型</dt><dd>{okfKindLabel(concept.kind)} (<code>{concept.kind}</code>)</dd></div>
            <div className="ada-spec-item"><dt>命名空间</dt><dd><code>{concept.namespace}</code></dd></div>
            <div className="ada-spec-item"><dt>Release ID</dt><dd><code>{concept.releaseId}</code></dd></div>
          </dl>
        </details>
      </section>
    </div>
  )
}
