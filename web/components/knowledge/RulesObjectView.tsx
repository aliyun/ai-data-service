// Entity-scoped rules view (read-only).
import { ArrowUpRight, Box, Folder, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { conceptTitle, type ConceptGraph, type ConceptNode } from './concept-adapter.ts'
import {
  actionsForObjectGroup,
  conceptAliases,
  RULES_OTHER_GROUP_ID,
  rulesForObjectGroup,
} from './rules-actions-model.ts'
import {
  AnchorGlyph,
  formatRuleAnchorLabel,
  resolveRuleVisualTone,
  ruleToneLabel,
} from './RulesFlowOverview.tsx'
import { normalizeSearchText } from './wiki-directory-model.ts'

export function RulesObjectView({
  graph,
  entity,
  groupId,
  onBackToAll,
  onSelectRule,
  onOpenEntity,
  onOpenEntityActions,
}: {
  graph: ConceptGraph
  entity: ConceptNode | null
  groupId: string
  onBackToAll: () => void
  onSelectRule: (ruleId: string) => void
  onOpenEntity: (entityId: string) => void
  onOpenEntityActions: (entityId: string) => void
}) {
  const [kindFilter, setKindFilter] = useState<'all' | 'business' | 'data'>('all')
  const [sevFilter, setSevFilter] = useState<'all' | 'block' | 'warn'>('all')
  const [query, setQuery] = useState('')

  const entries = useMemo(() => rulesForObjectGroup(graph, groupId), [graph, groupId])
  const actionCount = useMemo(() => (entity ? actionsForObjectGroup(graph, entity.id).length : 0), [entity, graph])

  const stats = useMemo(() => ({
    total: entries.length,
    block: entries.filter((e) => e.severity === 'block').length,
    business: entries.filter((e) => e.ruleKind === 'business').length,
    data: entries.filter((e) => e.ruleKind === 'data').length,
  }), [entries])

  const filtered = useMemo(() => {
    const needle = normalizeSearchText(query)
    return entries.filter((entry) => {
      if (kindFilter !== 'all' && entry.ruleKind !== kindFilter) return false
      if (sevFilter !== 'all' && entry.severity !== sevFilter) return false
      if (needle) {
        const hay = `${conceptTitle(entry.rule)} ${conceptAliases(entry.rule).join(' ')} ${entry.rule.description ?? ''} ${formatRuleAnchorLabel(entry)}`
        if (!normalizeSearchText(hay).includes(needle)) return false
      }
      return true
    })
  }, [entries, kindFilter, sevFilter, query])

  const isOther = groupId === RULES_OTHER_GROUP_ID || !entity
  const title = entity ? conceptTitle(entity) : '其他（过程 / 指标）'

  return (
    <section className="ada-object-view" data-testid="rules-object-view">
      <header className="ada-object-view-head">
        <div className="ada-object-view-top">
          <div>
            <div className="ada-object-crumb">
              <button type="button" onClick={onBackToAll}>规则总览</button>
              <span aria-hidden="true">/</span>
              <strong>{title}</strong>
            </div>
            <div className="ada-object-title-row">
              {isOther
                ? <Folder size={16} style={{ color: 'var(--aw-okf-onto-teal-fg)' }} aria-hidden="true" />
                : <Box size={16} style={{ color: 'var(--aw-okf-entity)' }} aria-hidden="true" />}
              <h2>{title} · 全部规则</h2>
              <span className={`ada-object-badge${isOther ? ' teal' : ' indigo'}`}>{isOther ? '跨对象' : '业务对象'}</span>
              <span className="muted" style={{ fontSize: 12 }}>{stats.total} 条</span>
            </div>
          </div>
          <div className="ada-object-actions">
            {entity && actionCount > 0 && (
              <button type="button" className="button button-small" onClick={() => onOpenEntityActions(entity.id)}>
                查看该对象行动 ({actionCount})<ArrowUpRight size={13} />
              </button>
            )}
            {entity && (
              <button type="button" className="button button-small" onClick={() => onOpenEntity(entity.id)}>
                查看对象<ArrowUpRight size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="ada-object-filter-bar">
          <div className="ada-object-filter-group">
            <div className="ada-dock-segment">
              {([
                ['all', `全部 (${stats.total})`],
                ['business', `业务约束 (${stats.business})`],
                ['data', `数据注意 (${stats.data})`],
              ] as const).map(([v, label]) => (
                <button key={v} type="button" className={kindFilter === v ? 'active' : ''} onClick={() => setKindFilter(v)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="ada-dock-segment">
              {([
                ['all', '全部级别'],
                ['block', '必须遵守'],
                ['warn', '提醒'],
              ] as const).map(([v, label]) => (
                <button key={v} type="button" className={sevFilter === v ? 'active' : ''} onClick={() => setSevFilter(v)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="ada-wiki-dir-search" style={{ width: 220 }}>
            <Search size={13} aria-hidden="true" />
            <input value={query} placeholder={`筛选「${title}」的规则…`} onChange={(event) => setQuery(event.target.value)} />
            {query && (
              <button type="button" className="ada-icon-btn small" aria-label="清空" onClick={() => setQuery('')}>
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="ada-object-view-body">
        <div className="ada-object-stats-bar">
          <span>必须遵守：<strong style={{ color: 'var(--aw-okf-onto-rose-fg)' }}>{stats.block}</strong></span>
          <span>业务约束：<strong>{stats.business}</strong></span>
          <span>数据注意：<strong>{stats.data}</strong></span>
        </div>

        {filtered.length === 0 ? (
          <div className="ada-empty-state"><p className="muted">没有符合条件的业务规则。</p></div>
        ) : (
          <div className="ada-flow-list-card">
            <div className="ada-flow-list-head object-rules">
              <span>适用目标</span>
              <span>业务规则</span>
              <span style={{ textAlign: 'right' }}>类型</span>
            </div>
            {filtered.map((entry) => {
              const tone = resolveRuleVisualTone(entry)
              return (
                <button
                  key={entry.rule.id}
                  type="button"
                  className="ada-flow-list-row object-rules"
                  onClick={() => onSelectRule(entry.rule.id)}
                >
                  <span className="ada-inline-icon-text truncate">
                    <AnchorGlyph kind={entry.anchorKind} />
                    <span className="truncate">{formatRuleAnchorLabel(entry)}</span>
                  </span>
                  <span className="ada-flow-list-main">
                    <span className="ada-inline-icon-text">
                      <span className={`ada-tone-tag ${tone}`}>{ruleToneLabel(tone)}</span>
                      <span style={{ fontWeight: 500 }}>{conceptTitle(entry.rule)}</span>
                    </span>
                    {entry.rule.description && <span className="muted" style={{ fontSize: 12 }}>{entry.rule.description}</span>}
                  </span>
                  <span className="muted" style={{ textAlign: 'right', fontSize: 12 }}>
                    {entry.ruleKind === 'business' ? '业务约束' : '数据注意'}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
