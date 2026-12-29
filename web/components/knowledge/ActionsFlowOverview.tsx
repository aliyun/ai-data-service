// Actions flow overview graph (read-only).
// Renders adaptive 2- or 3-col action causal flow cards with N-to-1 cubic Bézier SVG convergence + StageCommandDock.
import {
  Box,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { conceptTitle, type ConceptGraph, type ConceptNode } from './concept-adapter.ts'
import {
  buildActionFlowLayout,
  buildActionOverviewModel,
  conceptAliases,
  normalizeRuleKind,
  normalizeSeverity,
  type ActionObjectGroup,
} from './rules-actions-model.ts'
import { normalizeSearchText } from './wiki-directory-model.ts'

const ROW_HEIGHT = 36
const ROW_GAP = 8
const ROW_STEP = ROW_HEIGHT + ROW_GAP

function isCodeValue(value: string): boolean {
  return /^[A-Za-z0-9_.:/-]+$/.test(value.trim())
}

export function ruleChipTone(rule: ConceptNode): { isBlock: boolean; cls: 'rose' | 'teal' | 'indigo' } {
  if (normalizeSeverity(rule) === 'block') return { isBlock: true, cls: 'rose' }
  if (normalizeRuleKind(rule) === 'data') return { isBlock: false, cls: 'teal' }
  return { isBlock: false, cls: 'indigo' }
}

function ActionZoneCard({
  group,
  markerPrefix,
  onSelectAction,
  onSelectRule,
  onSelectObject,
}: {
  group: ActionObjectGroup
  markerPrefix: string
  onSelectAction: (actionId: string) => void
  onSelectRule: (ruleId: string) => void
  onSelectObject: (entityId: string) => void
}) {
  const layout = useMemo(() => buildActionFlowLayout(group.entries), [group.entries])
  const entityTitle = conceptTitle(group.entity)
  const stageHeight = Math.max(ROW_HEIGHT, layout.rows.length * ROW_STEP - ROW_GAP)
  const targetByKey = useMemo(() => new Map(layout.targets.map((t) => [t.targetKey, t])), [layout.targets])

  return (
    <section className="ada-zone-card" data-has-rules={layout.hasAnyRule ? 'true' : 'false'}>
      <div className="ada-zone-head">
        <button type="button" className="ada-zone-title-btn" onClick={() => onSelectObject(group.entity.id)}>
          <span className="ada-zone-icon blue" aria-hidden="true"><Box size={14} strokeWidth={1.85} /></span>
          <span className="truncate">{entityTitle}</span>
        </button>
        <button type="button" className="ada-zone-enter-btn" onClick={() => onSelectObject(group.entity.id)}>
          查看全部 {group.entries.length} 个
          <ChevronRight size={13} aria-hidden="true" />
        </button>
      </div>

      <div className="ada-flow-guide">
        {layout.hasAnyRule && (
          <>
            <span className="ada-action-col-rule">前置规则</span>
            <span className="ada-action-rule-gap" />
          </>
        )}
        <span className={layout.hasAnyRule ? 'ada-action-col-action' : 'ada-action-col-action wide'}>业务行动</span>
        <span className="ada-flow-svg-gap" />
        <span className="spacer">状态变更</span>
      </div>

      <div className="ada-flow-stage">
        {layout.hasAnyRule && (
          <>
            <div className="ada-action-col-rule ada-flow-col" style={{ gap: ROW_GAP }}>
              {layout.rows.map((row) => {
                const firstRule = row.entry.rules[0]
                const extra = Math.max(0, row.entry.rules.length - 1)
                if (!firstRule) {
                  return <div key={row.entry.action.id} style={{ height: ROW_HEIGHT }} className="ada-rule-empty-slot">无前置规则</div>
                }
                const tone = ruleChipTone(firstRule)
                return (
                  <button
                    key={row.entry.action.id}
                    type="button"
                    className={`ada-bound-rule-pill ${tone.cls}`}
                    style={{ height: ROW_HEIGHT }}
                    title={conceptTitle(firstRule)}
                    onClick={() => onSelectRule(firstRule.id)}
                  >
                    <ShieldCheck size={13} aria-hidden="true" />
                    {tone.isBlock && <span className="ada-bound-rule-block">阻断</span>}
                    <span className="truncate">{conceptTitle(firstRule)}</span>
                    {extra > 0 && <span>+{extra}</span>}
                  </button>
                )
              })}
            </div>
            <svg aria-hidden="true" className="ada-action-rule-gap" width={20} height={stageHeight} viewBox={`0 0 20 ${stageHeight}`}>
              {layout.rows.map((row) => {
                const firstRule = row.entry.rules[0]
                if (!firstRule) return null
                const tone = ruleChipTone(firstRule)
                const stroke = tone.cls === 'rose' ? 'var(--aw-okf-onto-rose-fg)'
                  : tone.cls === 'teal' ? 'var(--aw-okf-onto-teal-fg)'
                  : 'var(--aw-okf-onto-indigo-fg)'
                const y = row.rowIndex * ROW_STEP + ROW_HEIGHT / 2
                return (
                  <line
                    key={row.entry.action.id}
                    x1={0}
                    y1={y}
                    x2={15}
                    y2={y}
                    stroke={stroke}
                    strokeWidth={1.25}
                    strokeOpacity={0.62}
                    markerEnd={`url(#${markerPrefix}-${tone.cls})`}
                  />
                )
              })}
            </svg>
          </>
        )}

        <div className={`${layout.hasAnyRule ? 'ada-action-col-action' : 'ada-action-col-action wide'} ada-flow-col`} style={{ gap: ROW_GAP }}>
          {layout.rows.map((row) => {
            const hasRules = row.entry.rules.length > 0
            return (
              <button
                key={row.entry.action.id}
                type="button"
                className={`ada-action-pill${hasRules ? ' guarded' : ''}`}
                style={{ height: ROW_HEIGHT }}
                title={row.entry.action.description || conceptTitle(row.entry.action)}
                onClick={() => onSelectAction(row.entry.action.id)}
              >
                <Zap size={13} aria-hidden="true" style={{ color: hasRules ? 'var(--aw-okf-onto-indigo-fg)' : 'var(--aw-okf-entity)' }} />
                <span className="truncate">{conceptTitle(row.entry.action)}</span>
                {row.extraChangesCount > 0 && <span className="ada-tree-meta">+{row.extraChangesCount}</span>}
              </button>
            )
          })}
        </div>

        <svg aria-hidden="true" className="ada-flow-svg-gap" width={28} height={stageHeight} viewBox={`0 0 28 ${stageHeight}`}>
          {layout.rows.map((row) => {
            const target = targetByKey.get(row.targetKey)
            if (!target) return null
            const y1 = row.rowIndex * ROW_STEP + ROW_HEIGHT / 2
            const y2 = target.centerRow * ROW_STEP + ROW_HEIGHT / 2
            const converged = target.convergedCount > 1
            return (
              <path
                key={row.entry.action.id}
                d={`M 0 ${y1} C 14 ${y1}, 14 ${y2}, 23 ${y2}`}
                fill="none"
                stroke={converged ? 'var(--aw-okf-onto-indigo-fg)' : 'var(--aw-okf-onto-edge-strong)'}
                strokeWidth={converged ? 1.45 : 1.2}
                strokeOpacity={0.65}
                markerEnd={`url(#${markerPrefix}-${converged ? 'indigo' : 'slate'})`}
              />
            )
          })}
        </svg>

        <div className="spacer relative" style={{ height: stageHeight }}>
          {layout.targets.map((target) => {
            const top = target.centerRow * ROW_STEP
            const converged = target.convergedCount > 1
            if (target.isEmpty) {
              return (
                <div key={target.targetKey} className="ada-target-pill empty" style={{ top, height: ROW_HEIGHT }}>
                  <span className="truncate">未声明属性变更</span>
                </div>
              )
            }
            return (
              <div
                key={target.targetKey}
                className={`ada-target-pill${converged ? ' converged' : ''}`}
                style={{ top, height: ROW_HEIGHT }}
                title={`${target.propertyTitle} → ${target.to}${converged ? `（${target.convergedCount} 个行动汇聚）` : ''}`}
              >
                <span className="truncate muted">{target.propertyTitle}</span>
                {target.to && (
                  <span className={`ada-target-value${isCodeValue(target.to) ? ' mono' : ''}`}>
                    → {target.to}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function ActionsFlowOverview({
  graph,
  onSelectAction,
  onSelectRule,
  onSelectObject,
  onOpenEntity,
}: {
  graph: ConceptGraph
  onSelectAction: (actionId: string) => void
  onSelectRule: (ruleId: string) => void
  onSelectObject: (entityId: string) => void
  onOpenEntity: (entityId: string) => void
}) {
  const markerPrefix = useId().replace(/:/g, '')
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph')
  const [onlyUnbound, setOnlyUnbound] = useState(false)
  const [staticOpen, setStaticOpen] = useState(false)
  const [query, setQuery] = useState('')

  const model = useMemo(() => buildActionOverviewModel(graph), [graph])

  const filteredGroups = useMemo(() => {
    const needle = normalizeSearchText(query)
    return model.groups
      .map((group) => ({
        ...group,
        entries: group.entries.filter((entry) => {
          if (onlyUnbound && entry.rules.length > 0) return false
          if (needle) {
            const hay = `${conceptTitle(group.entity)} ${conceptTitle(entry.action)} ${conceptAliases(entry.action).join(' ')} ${entry.action.description ?? ''} ${entry.changes.map((c) => `${c.propertyTitle} ${c.to}`).join(' ')}`
            if (!normalizeSearchText(hay).includes(needle)) return false
          }
          return true
        }),
      }))
      .filter((group) => group.entries.length > 0)
  }, [model.groups, onlyUnbound, query])

  const flatEntries = useMemo(
    () => filteredGroups.flatMap((g) => g.entries.map((e) => ({ entity: g.entity, entry: e }))),
    [filteredGroups],
  )

  return (
    <div className="ada-flow-wrap">
      <div className="ada-onto-canvas ada-flow-scroll">
        <div className="ada-onto-canvas-head">
          <div>
            <h2>业务行动全景</h2>
            <p>按作用对象展示前置规则、业务行动与目标属性变更（同目标自动 N-to-1 汇聚）。</p>
          </div>
        </div>

        <svg aria-hidden="true" width={0} height={0} style={{ position: 'absolute' }}>
          <defs>
            <marker id={`${markerPrefix}-rose`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0.5 L5.5,3 L0,5.5" fill="none" stroke="var(--aw-okf-onto-rose-fg)" strokeWidth="1.2" />
            </marker>
            <marker id={`${markerPrefix}-teal`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0.5 L5.5,3 L0,5.5" fill="none" stroke="var(--aw-okf-onto-teal-fg)" strokeWidth="1.2" />
            </marker>
            <marker id={`${markerPrefix}-indigo`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0.5 L5.5,3 L0,5.5" fill="none" stroke="var(--aw-okf-onto-indigo-fg)" strokeWidth="1.2" />
            </marker>
            <marker id={`${markerPrefix}-slate`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0.5 L5.5,3 L0,5.5" fill="none" stroke="var(--aw-okf-onto-edge-strong)" strokeWidth="1.2" />
            </marker>
          </defs>
        </svg>

        {flatEntries.length === 0 ? (
          <div className="ada-empty-state"><p className="muted">没有符合条件的业务行动。</p></div>
        ) : viewMode === 'graph' ? (
          <div className="ada-zone-grid">
            {filteredGroups.map((group) => (
              <ActionZoneCard
                key={group.entity.id}
                group={group}
                markerPrefix={markerPrefix}
                onSelectAction={onSelectAction}
                onSelectRule={onSelectRule}
                onSelectObject={onSelectObject}
              />
            ))}
          </div>
        ) : (
          <div className="ada-flow-list-card">
            <div className="ada-flow-list-head actions">
              <span>作用对象</span>
              <span>行动与说明</span>
              <span>状态变更</span>
              <span style={{ textAlign: 'right' }}>前置规则</span>
            </div>
            {flatEntries.map(({ entity, entry }) => (
              <button
                key={entry.action.id}
                type="button"
                className="ada-flow-list-row actions"
                onClick={() => onSelectAction(entry.action.id)}
              >
                <span className="truncate muted">{conceptTitle(entity)}</span>
                <span className="ada-flow-list-main">
                  <span className="truncate" style={{ fontWeight: 500 }}>{conceptTitle(entry.action)}</span>
                  {entry.action.description && <span className="truncate muted" style={{ fontSize: 12 }}>{entry.action.description}</span>}
                </span>
                <span className="ada-change-chips">
                  {entry.changes.length === 0 ? '—' : entry.changes.map((c, idx) => (
                    <span key={idx} className="ada-change-chip">
                      {c.propertyTitle}{c.to ? ` → ${c.to}` : ''}
                    </span>
                  ))}
                </span>
                <span className="muted" style={{ textAlign: 'right', fontSize: 12 }}>
                  {entry.rules.length > 0 ? `${entry.rules.length} 条规则` : '无'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Floating glass StageCommandDock */}
      <div className="ada-stage-dock" role="toolbar" aria-label="行动图谱工具栏">
        <div className="ada-dock-segment">
          <button type="button" className={viewMode === 'graph' ? 'active' : ''} onClick={() => setViewMode('graph')}>
            <LayoutGrid size={13} aria-hidden="true" />行动图谱
          </button>
          <button type="button" className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')}>
            <List size={13} aria-hidden="true" />列表视图
          </button>
        </div>
        <span className="ada-dock-sep" aria-hidden="true" />
        <button type="button" className={`ada-dock-chip${onlyUnbound ? ' active' : ''}`} onClick={() => setOnlyUnbound((v) => !v)}>
          仅看无前置规则 ({model.unboundActionCount})
        </button>
        {model.staticEntities.length > 0 && (
          <span className="ada-popover-anchor">
            <button type="button" className="ada-dock-chip" onClick={() => setStaticOpen((v) => !v)}>
              未定义行动的对象 {model.staticEntities.length}
            </button>
            {staticOpen && (
              <div className="ada-dock-popover" role="dialog" aria-label="未定义行动的对象">
                <div className="ada-trust-popover-title">未定义行动的对象</div>
                <p className="muted" style={{ fontSize: 12, marginBottom: 8 }}>以下业务对象暂未定义业务行动：</p>
                {model.staticEntities.map((ent) => (
                  <button key={ent.id} type="button" className="ada-tree-item-btn" onClick={() => onOpenEntity(ent.id)}>
                    <Box size={13} aria-hidden="true" />
                    <span>{conceptTitle(ent)}</span>
                  </button>
                ))}
              </div>
            )}
          </span>
        )}
        <span className="ada-dock-sep" aria-hidden="true" />
        <div className="ada-dock-search">
          <Search size={13} aria-hidden="true" />
          <input
            value={query}
            placeholder="搜索行动、对象或属性变更…"
            aria-label="搜索业务行动"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" className="ada-icon-btn small" aria-label="清空" onClick={() => setQuery('')}>
              <X size={12} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
