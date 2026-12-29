// Entity-scoped actions view (read-only).
import { ArrowUpRight, Box, Search, ShieldCheck, X, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { conceptTitle, type ConceptGraph, type ConceptNode } from './concept-adapter.ts'
import { actionsForObjectGroup, conceptAliases, rulesForObjectGroup } from './rules-actions-model.ts'
import { ruleChipTone } from './ActionsFlowOverview.tsx'
import { normalizeSearchText } from './wiki-directory-model.ts'

export function ActionsObjectView({
  graph,
  entity,
  onBackToAll,
  onSelectAction,
  onSelectRule,
  onOpenEntity,
  onOpenEntityRules,
}: {
  graph: ConceptGraph
  entity: ConceptNode
  onBackToAll: () => void
  onSelectAction: (actionId: string) => void
  onSelectRule: (ruleId: string) => void
  onOpenEntity: (entityId: string) => void
  onOpenEntityRules: (entityId: string) => void
}) {
  const [query, setQuery] = useState('')
  const entries = useMemo(() => actionsForObjectGroup(graph, entity.id), [graph, entity.id])
  const rulesCount = useMemo(() => rulesForObjectGroup(graph, entity.id).length, [graph, entity.id])
  const changedProps = useMemo(
    () => [...new Set(entries.flatMap((e) => e.changes.map((c) => c.propertyTitle).filter(Boolean)))],
    [entries],
  )
  const boundCount = useMemo(() => entries.filter((e) => e.rules.length > 0).length, [entries])

  const filtered = useMemo(() => {
    const needle = normalizeSearchText(query)
    if (!needle) return entries
    return entries.filter((entry) => {
      const hay = `${conceptTitle(entry.action)} ${conceptAliases(entry.action).join(' ')} ${entry.action.description ?? ''} ${entry.changes.map((c) => `${c.propertyTitle} ${c.to}`).join(' ')}`
      return normalizeSearchText(hay).includes(needle)
    })
  }, [entries, query])

  const title = conceptTitle(entity)

  return (
    <section className="ada-object-view" data-testid="actions-object-view">
      <header className="ada-object-view-head">
        <div className="ada-object-view-top">
          <div>
            <div className="ada-object-crumb">
              <button type="button" onClick={onBackToAll}>行动总览</button>
              <span aria-hidden="true">/</span>
              <strong>{title}</strong>
            </div>
            <div className="ada-object-title-row">
              <Box size={16} style={{ color: 'var(--aw-okf-entity)' }} aria-hidden="true" />
              <h2>{title} · 全部行动</h2>
              <span className="ada-object-badge indigo">业务对象</span>
              <span className="muted" style={{ fontSize: 12 }}>{entries.length} 个</span>
            </div>
          </div>
          <div className="ada-object-actions">
            {rulesCount > 0 && (
              <button type="button" className="button button-small" onClick={() => onOpenEntityRules(entity.id)}>
                查看该对象规则 ({rulesCount})<ArrowUpRight size={13} />
              </button>
            )}
            <button type="button" className="button button-small" onClick={() => onOpenEntity(entity.id)}>
              查看对象<ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        <div className="ada-object-filter-bar">
          <div className="ada-wiki-dir-search" style={{ width: 240 }}>
            <Search size={13} aria-hidden="true" />
            <input value={query} placeholder={`筛选「${title}」的行动…`} onChange={(event) => setQuery(event.target.value)} />
            {query && (
              <button type="button" className="ada-icon-btn small" aria-label="清空" onClick={() => setQuery('')}>
                <X size={12} />
              </button>
            )}
          </div>
          <span className="muted" style={{ fontSize: 12 }}>已配置前置规则 {boundCount} / {entries.length}</span>
        </div>
      </header>

      <div className="ada-object-view-body">
        <div className="ada-object-stats-bar">
          <span>全部行动：<strong>{entries.length}</strong></span>
          <span>变更属性：<strong>{changedProps.length > 0 ? changedProps.join('、') : '—'}</strong></span>
          <span>已配置规则：<strong>{boundCount}</strong></span>
        </div>

        {filtered.length === 0 ? (
          <div className="ada-empty-state"><p className="muted">没有符合条件的业务行动。</p></div>
        ) : (
          <div className="ada-flow-list-card">
            <div className="ada-flow-list-head object-actions">
              <span>行动与说明</span>
              <span>状态变更</span>
              <span style={{ textAlign: 'right' }}>前置规则</span>
            </div>
            {filtered.map((entry) => (
              <div
                key={entry.action.id}
                role="button"
                tabIndex={0}
                className="ada-flow-list-row object-actions"
                onClick={() => onSelectAction(entry.action.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.target === e.currentTarget) onSelectAction(entry.action.id)
                }}
              >
                <span className="ada-flow-list-main">
                  <span className="ada-inline-icon-text">
                    <Zap size={13} style={{ color: entry.rules.length > 0 ? 'var(--aw-okf-onto-emerald-fg)' : 'var(--aw-okf-entity)' }} aria-hidden="true" />
                    <span style={{ fontWeight: 500 }}>{conceptTitle(entry.action)}</span>
                  </span>
                  {entry.action.description && <span className="muted" style={{ fontSize: 12 }}>{entry.action.description}</span>}
                </span>
                <span className="ada-change-chips">
                  {entry.changes.length === 0 ? '—' : entry.changes.map((c, idx) => (
                    <span key={idx} className="ada-change-chip">
                      {c.propertyTitle}{c.to ? ` → ${c.to}` : ''}
                    </span>
                  ))}
                </span>
                <span className="ada-bound-rules-cell">
                  {entry.rules.length === 0 ? (
                    <span className="muted" style={{ fontSize: 12 }}>无</span>
                  ) : (
                    entry.rules.map((rule) => {
                      const tone = ruleChipTone(rule)
                      return (
                        <button
                          key={rule.id}
                          type="button"
                          className={`ada-bound-rule-pill compact ${tone.cls}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelectRule(rule.id)
                          }}
                        >
                          <ShieldCheck size={12} aria-hidden="true" />
                          <span className="truncate">{conceptTitle(rule)}</span>
                        </button>
                      )
                    })
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
