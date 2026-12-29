// Rules flow overview graph (read-only).
// Renders object-grouped rule flow cards with deterministic 1-to-N cubic Bézier SVG connectors + floating StageCommandDock.
import {
  Activity,
  Box,
  ChevronRight,
  Folder,
  LayoutGrid,
  Link2,
  List,
  Search,
  Tag,
  X,
  Zap,
} from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { conceptTitle, type ConceptGraph } from './concept-adapter.ts'
import {
  buildRuleEntries,
  buildRuleFlowLayout,
  buildRuleObjectGroups,
  conceptAliases,
  type RuleAnchorKind,
  type RuleEntry,
  type RuleObjectGroup,
} from './rules-actions-model.ts'
import { normalizeSearchText } from './wiki-directory-model.ts'

const ROW_HEIGHT = 36
const ROW_GAP = 8
const ROW_STEP = ROW_HEIGHT + ROW_GAP

export type RuleVisualTone = 'block' | 'biz' | 'data'

export function resolveRuleVisualTone(entry: Pick<RuleEntry, 'severity' | 'ruleKind'>): RuleVisualTone {
  if (entry.severity === 'block') return 'block'
  if (entry.ruleKind === 'data') return 'data'
  return 'biz'
}

export function ruleToneLabel(tone: RuleVisualTone): string {
  if (tone === 'block') return '必须遵守'
  if (tone === 'data') return '数据注意'
  return '业务注意'
}

export function formatRuleAnchorLabel(entry: Pick<RuleEntry, 'anchorKind' | 'target'>): string {
  if (entry.anchorKind === 'self') return '对象本体'
  const title = entry.target ? conceptTitle(entry.target) : ''
  switch (entry.anchorKind) {
    case 'property':
      return `属性 · ${title}`
    case 'relationship':
      return `关系 · ${title}`
    case 'action':
      return `行动 · ${title}`
    case 'process':
      return `过程 · ${title}`
    case 'dimension':
      return `维度 · ${title}`
    case 'metric':
      return `指标 · ${title}`
    default:
      return title || '未指定位置'
  }
}

export function AnchorGlyph({ kind }: { kind: RuleAnchorKind }) {
  switch (kind) {
    case 'self':
      return <Box size={13} style={{ color: 'var(--aw-okf-entity)' }} aria-hidden="true" />
    case 'property':
      return <Tag size={13} style={{ color: 'var(--aw-okf-onto-indigo-fg)' }} aria-hidden="true" />
    case 'relationship':
      return <Link2 size={13} style={{ color: 'var(--aw-okf-onto-blue-fg)' }} aria-hidden="true" />
    case 'action':
      return <Zap size={13} style={{ color: 'var(--aw-okf-onto-emerald-fg)' }} aria-hidden="true" />
    case 'process':
    case 'dimension':
    case 'metric':
      return <Activity size={13} style={{ color: 'var(--aw-okf-onto-teal-fg)' }} aria-hidden="true" />
    default:
      return <Box size={13} className="muted" aria-hidden="true" />
  }
}

function RuleZoneCard({
  group,
  markerPrefix,
  onSelectRule,
  onSelectObject,
}: {
  group: RuleObjectGroup
  markerPrefix: string
  onSelectRule: (ruleId: string) => void
  onSelectObject: (groupId: string) => void
}) {
  const layout = useMemo(() => buildRuleFlowLayout(group.entries, 6), [group.entries])
  const groupTitle = group.entity ? conceptTitle(group.entity) : '其他（过程 / 指标）'
  const stageHeight = Math.max(ROW_HEIGHT, layout.rows.length * ROW_STEP - ROW_GAP)
  const anchorByKey = useMemo(() => new Map(layout.anchors.map((a) => [a.anchorKey, a])), [layout.anchors])

  return (
    <section className={`ada-zone-card${group.isOther ? ' dashed' : ''}`} data-testid={`rules-zone-${group.groupId}`}>
      <div className="ada-zone-head">
        <button type="button" className="ada-zone-title-btn" onClick={() => onSelectObject(group.groupId)}>
          <span className={`ada-zone-icon${group.isOther ? ' teal' : ' indigo'}`} aria-hidden="true">
            {group.isOther ? <Folder size={14} strokeWidth={1.85} /> : <Box size={14} strokeWidth={1.85} />}
          </span>
          <span className="truncate">{groupTitle}</span>
        </button>
        <button type="button" className="ada-zone-enter-btn" onClick={() => onSelectObject(group.groupId)}>
          查看全部 {group.entries.length} 条
          <ChevronRight size={13} aria-hidden="true" />
        </button>
      </div>

      <div className="ada-flow-guide">
        <span className="ada-rule-col-anchor">适用目标</span>
        <span className="ada-flow-svg-gap" />
        <span className="spacer">业务规则</span>
      </div>

      <div className="ada-flow-stage">
        <div className="ada-rule-col-anchor relative" style={{ height: stageHeight }}>
          {layout.anchors.map((anchor) => {
            const top = anchor.centerRow * ROW_STEP
            const label = formatRuleAnchorLabel(anchor)
            const variant = anchor.anchorKind === 'action' ? 'emerald'
              : anchor.anchorKind === 'process' || anchor.anchorKind === 'dimension' || anchor.anchorKind === 'metric' ? 'teal'
              : 'neutral'
            return (
              <div
                key={anchor.anchorKey}
                title={label}
                className={`ada-anchor-pill ${variant}`}
                style={{ top, height: ROW_HEIGHT }}
              >
                <AnchorGlyph kind={anchor.anchorKind} />
                <span className="truncate">{label}</span>
              </div>
            )
          })}
        </div>

        <svg aria-hidden="true" className="ada-flow-svg-gap" width={28} height={stageHeight} viewBox={`0 0 28 ${stageHeight}`}>
          {layout.rows.map((row) => {
            const anchor = anchorByKey.get(row.anchorKey)
            if (!anchor) return null
            const tone = resolveRuleVisualTone(row.entry)
            const stroke = tone === 'block' ? 'var(--aw-okf-onto-rose-fg)'
              : tone === 'data' ? 'var(--aw-okf-onto-teal-fg)'
              : 'var(--aw-okf-onto-indigo-fg)'
            const y1 = anchor.centerRow * ROW_STEP + ROW_HEIGHT / 2
            const y2 = row.rowIndex * ROW_STEP + ROW_HEIGHT / 2
            return (
              <path
                key={row.entry.rule.id}
                d={`M 0 ${y1} C 14 ${y1}, 14 ${y2}, 23 ${y2}`}
                fill="none"
                stroke={stroke}
                strokeWidth={1.25}
                strokeOpacity={0.58}
                markerEnd={`url(#${markerPrefix}-${tone})`}
              />
            )
          })}
        </svg>

        <div className="ada-flow-pills" style={{ gap: ROW_GAP }}>
          {layout.rows.map((row) => {
            const tone = resolveRuleVisualTone(row.entry)
            const title = conceptTitle(row.entry.rule)
            return (
              <button
                key={row.entry.rule.id}
                type="button"
                title={row.entry.rule.description ? `${title}\n${row.entry.rule.description}` : title}
                className={`ada-rule-pill ${tone}`}
                style={{ height: ROW_HEIGHT }}
                onClick={() => onSelectRule(row.entry.rule.id)}
              >
                <span className={`ada-tone-tag ${tone}`}>
                  {tone === 'block' && <span className="ada-tone-dot" aria-hidden="true" />}
                  {ruleToneLabel(tone)}
                </span>
                <span className="truncate ada-rule-pill-title">{title}</span>
              </button>
            )
          })}
        </div>
      </div>

      {layout.hiddenCount > 0 && (
        <button type="button" className="ada-zone-more-btn" onClick={() => onSelectObject(group.groupId)}>
          还有 {layout.hiddenCount} 条规则，点击查看全部 ›
        </button>
      )}
    </section>
  )
}

export function RulesFlowOverview({
  graph,
  onSelectRule,
  onSelectObject,
}: {
  graph: ConceptGraph
  onSelectRule: (ruleId: string) => void
  onSelectObject: (groupId: string) => void
}) {
  const markerPrefix = useId().replace(/:/g, '')
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph')
  const [filter, setFilter] = useState<'all' | 'block' | 'business' | 'data'>('all')
  const [query, setQuery] = useState('')

  const allEntries = useMemo(() => buildRuleEntries(graph), [graph])
  const stats = useMemo(() => ({
    all: allEntries.length,
    block: allEntries.filter((e) => e.severity === 'block').length,
    business: allEntries.filter((e) => e.ruleKind === 'business').length,
    data: allEntries.filter((e) => e.ruleKind === 'data').length,
  }), [allEntries])

  const filteredEntries = useMemo(() => {
    const needle = normalizeSearchText(query)
    return allEntries.filter((entry) => {
      if (filter === 'block' && entry.severity !== 'block') return false
      if (filter === 'business' && entry.ruleKind !== 'business') return false
      if (filter === 'data' && entry.ruleKind !== 'data') return false
      if (needle) {
        const hay = `${conceptTitle(entry.rule)} ${conceptAliases(entry.rule).join(' ')} ${entry.rule.description ?? ''} ${formatRuleAnchorLabel(entry)}`
        if (!normalizeSearchText(hay).includes(needle)) return false
      }
      return true
    })
  }, [allEntries, filter, query])

  const groups = useMemo(() => buildRuleObjectGroups(graph, 'count', filteredEntries), [graph, filteredEntries])

  return (
    <div className="ada-flow-wrap">
      <div className="ada-onto-canvas ada-flow-scroll">
        <div className="ada-onto-canvas-head">
          <div>
            <h2>业务规则全景</h2>
            <p>按归属对象展示规则适用目标与约束定义（适用目标 → 业务规则）。</p>
          </div>
        </div>

        <svg aria-hidden="true" width={0} height={0} style={{ position: 'absolute' }}>
          <defs>
            <marker id={`${markerPrefix}-block`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0.5 L5.5,3 L0,5.5" fill="none" stroke="var(--aw-okf-onto-rose-fg)" strokeWidth="1.2" />
            </marker>
            <marker id={`${markerPrefix}-data`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0.5 L5.5,3 L0,5.5" fill="none" stroke="var(--aw-okf-onto-teal-fg)" strokeWidth="1.2" />
            </marker>
            <marker id={`${markerPrefix}-biz`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0.5 L5.5,3 L0,5.5" fill="none" stroke="var(--aw-okf-onto-indigo-fg)" strokeWidth="1.2" />
            </marker>
          </defs>
        </svg>

        {filteredEntries.length === 0 ? (
          <div className="ada-empty-state"><p className="muted">没有符合条件的业务规则。</p></div>
        ) : viewMode === 'graph' ? (
          <div className="ada-zone-grid">
            {groups.map((group) => (
              <RuleZoneCard
                key={group.groupId}
                group={group}
                markerPrefix={markerPrefix}
                onSelectRule={onSelectRule}
                onSelectObject={onSelectObject}
              />
            ))}
          </div>
        ) : (
          <div className="ada-flow-list-card">
            <div className="ada-flow-list-head rules">
              <span>归属对象</span>
              <span>适用目标</span>
              <span>业务规则</span>
              <span style={{ textAlign: 'right' }}>级别</span>
            </div>
            {filteredEntries.map((entry) => {
              const tone = resolveRuleVisualTone(entry)
              return (
                <button
                  key={entry.rule.id}
                  type="button"
                  className="ada-flow-list-row rules"
                  onClick={() => onSelectRule(entry.rule.id)}
                >
                  <span className="truncate muted">{entry.primaryEntity ? conceptTitle(entry.primaryEntity) : '其他'}</span>
                  <span className="ada-inline-icon-text truncate">
                    <AnchorGlyph kind={entry.anchorKind} />
                    <span className="truncate">{formatRuleAnchorLabel(entry)}</span>
                  </span>
                  <span className="ada-flow-list-main">
                    <span className="truncate" style={{ fontWeight: 500 }}>{conceptTitle(entry.rule)}</span>
                    {entry.rule.description && <span className="truncate muted" style={{ fontSize: 12 }}>{entry.rule.description}</span>}
                  </span>
                  <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <span className={`ada-tone-tag ${tone}`}>{ruleToneLabel(tone)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Floating glass StageCommandDock */}
      <div className="ada-stage-dock" role="toolbar" aria-label="规则图谱工具栏">
        <div className="ada-dock-segment">
          <button type="button" className={viewMode === 'graph' ? 'active' : ''} onClick={() => setViewMode('graph')}>
            <LayoutGrid size={13} aria-hidden="true" />规则图谱
          </button>
          <button type="button" className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')}>
            <List size={13} aria-hidden="true" />列表视图
          </button>
        </div>
        <span className="ada-dock-sep" aria-hidden="true" />
        <button type="button" className={`ada-dock-chip${filter === 'all' ? ' active' : ''}`} onClick={() => setFilter('all')}>
          全部 {stats.all}
        </button>
        <button type="button" className={`ada-dock-chip${filter === 'block' ? ' active rose' : ''}`} onClick={() => setFilter(filter === 'block' ? 'all' : 'block')}>
          必须遵守 {stats.block}
        </button>
        <button type="button" className={`ada-dock-chip${filter === 'business' ? ' active' : ''}`} onClick={() => setFilter(filter === 'business' ? 'all' : 'business')}>
          业务约束 {stats.business}
        </button>
        <button type="button" className={`ada-dock-chip${filter === 'data' ? ' active teal' : ''}`} onClick={() => setFilter(filter === 'data' ? 'all' : 'data')}>
          数据注意 {stats.data}
        </button>
        <span className="ada-dock-sep" aria-hidden="true" />
        <div className="ada-dock-search">
          <Search size={13} aria-hidden="true" />
          <input
            value={query}
            placeholder="定位规则或对象…"
            aria-label="定位规则或对象"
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
