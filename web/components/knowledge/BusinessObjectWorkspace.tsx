// Business object workspace (read-only).
// and entity-overview-tab.tsx (read-only).
import { ArrowRight, Box, LayoutDashboard, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MarkdownText } from '../ui.tsx'
import {
  buildEntityFacets,
  conceptTitle,
  domainLabel,
  firstRefId,
  type ConceptGraph,
  type ConceptNode,
  type EntityFacetItem,
} from './concept-adapter.ts'
import { KindBadge } from './concept-kind-style.tsx'
import { conceptIconForKind } from './knowledge-navigation-icons.ts'
import { ConceptReadingView } from './ConceptReadingView.tsx'
import { EntityEgoGraphCard } from './EntityEgoGraphCard.tsx'
import { TrustDetailBadge } from './TrustDetailBadge.tsx'
import { normalizeSearchText } from './wiki-directory-model.ts'

type EntityTabKey = 'overview' | 'by:property' | 'by:relationship' | 'by:binding' | 'rules_actions' | 'usage'

function FacetList({
  items,
  emptyText,
  onSelect,
}: {
  items: readonly EntityFacetItem[]
  emptyText: string
  onSelect: (id: string) => void
}) {
  if (items.length === 0) return <p className="muted" style={{ fontSize: 13 }}>{emptyText}</p>
  return (
    <div className="ada-facet-table">
      {items.map((item, idx) => {
        const c = item.concept
        const Icon = c ? conceptIconForKind(c.kind) : undefined
        return (
          <button
            key={`${item.slot}:${item.ref}:${idx}`}
            type="button"
            className="ada-facet-row"
            disabled={!c}
            onClick={() => c && onSelect(c.id)}
          >
            {c && <KindBadge kind={c.kind} {...(Icon ? { icon: Icon } : {})} />}
            <span className="ada-facet-title truncate">{item.title}</span>
            {item.extra && <span className="ada-facet-extra truncate">{item.extra}</span>}
            {c?.description && <span className="ada-facet-desc truncate">{c.description}</span>}
            {c && <ArrowRight size={14} className="muted" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

export function BusinessObjectWorkspace({
  graph,
  selectedId,
  onSelectId,
  onOpenObject,
  onOpenDocument,
}: {
  graph: ConceptGraph
  selectedId?: string
  onSelectId: (id?: string) => void
  onOpenObject: (id: string) => void
  onOpenDocument: (documentId: string, revisionId?: string) => void
}) {
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [entityTab, setEntityTab] = useState<EntityTabKey>('overview')

  const entities = useMemo(
    () => graph.concepts.filter((c) => c.kind === 'entity').sort((a, b) => conceptTitle(a).localeCompare(conceptTitle(b), 'zh-Hans-CN')),
    [graph.concepts],
  )

  const relCountByEntity = useMemo(() => {
    const counts = new Map<string, number>()
    for (const c of graph.concepts) {
      if (c.kind !== 'relationship') continue
      const src = firstRefId(c, 'source')
      const tgt = firstRefId(c, 'target')
      if (src) counts.set(src, (counts.get(src) ?? 0) + 1)
      if (tgt && tgt !== src) counts.set(tgt, (counts.get(tgt) ?? 0) + 1)
    }
    return counts
  }, [graph.concepts])

  const needle = normalizeSearchText(search)
  const matchingEntities = useMemo(() => {
    if (!needle) return entities
    return entities.filter((item) => {
      const aliases = Array.isArray(item.fields.aliases) ? item.fields.aliases.join(' ') : ''
      return normalizeSearchText(`${conceptTitle(item)} ${item.slug} ${aliases}`).includes(needle)
    })
  }, [entities, needle])

  const selectedConcept = selectedId ? graph.byId.get(selectedId) : undefined
  const activeEntity: ConceptNode | undefined = selectedConcept?.kind === 'entity' ? selectedConcept : undefined
  const childConcept: ConceptNode | undefined = selectedConcept && selectedConcept.kind !== 'entity' ? selectedConcept : undefined

  const facets = useMemo(
    () => (activeEntity ? buildEntityFacets(graph, activeEntity) : null),
    [activeEntity, graph],
  )

  const renderMain = () => {
    if (childConcept) {
      return (
        <div className="ada-ws-canvas-scroll">
          <ConceptReadingView
            concept={childConcept}
            graph={graph}
            breadcrumbLabel="返回对象总览"
            directoryCollapsed={collapsed}
            onExpandDirectory={() => setCollapsed(false)}
            onBack={() => onSelectId(undefined)}
            onSelectConcept={onOpenObject}
            onOpenDocument={onOpenDocument}
          />
        </div>
      )
    }

    if (activeEntity && facets) {
      const activityCount = facets.rules.length + facets.actions.length + facets.usage.length
      const summaryCards: { key: EntityTabKey; label: string; count: number; hint: string }[] = [
        { key: 'by:property', label: '属性', count: facets.properties.length, hint: facets.properties.length > 0 ? '查看详情' : '暂无属性' },
        { key: 'by:relationship', label: '关系', count: facets.relationships.length, hint: facets.relationships.length > 0 ? '查看详情' : '暂无关系' },
        { key: 'by:binding', label: '数据映射', count: facets.bindings.length, hint: facets.bindings.length > 0 ? '查看详情' : '暂无映射' },
        { key: 'rules_actions', label: '规则与行动', count: activityCount, hint: `${facets.rules.length} 规则 · ${facets.actions.length} 行动 · ${facets.usage.length} 引用` },
      ]

      return (
        <div className="ada-ws-canvas-scroll">
          <div className="ada-entity-detail">
            <header className="ada-concept-reading-head">
              {collapsed && (
                <div className="ada-concept-crumb-row">
                  <button type="button" className="ada-icon-btn" aria-label="展开目录" onClick={() => setCollapsed(false)}>
                    <PanelLeftOpen size={15} strokeWidth={1.75} />
                  </button>
                </div>
              )}
              <div className="ada-concept-title-row">
                <KindBadge kind="entity" icon={Box} />
                <TrustDetailBadge trust={activeEntity.trust} evidencePaths={activeEntity.provenance.Evidence.map((e) => e.Path || '').filter(Boolean)} />
                <h1>{conceptTitle(activeEntity)}</h1>
              </div>
              <div className="ada-wiki-reading-meta">
                <span><code>{activeEntity.slug}</code></span>
                {activeEntity.domainId && <span>{domainLabel(activeEntity.domainId)}</span>}
                {Array.isArray(activeEntity.fields.aliases) && activeEntity.fields.aliases.length > 0 && (
                  <span>别名：{(activeEntity.fields.aliases as string[]).join('、')}</span>
                )}
              </div>
              {activeEntity.description && <p className="ada-concept-desc">{activeEntity.description}</p>}
            </header>

            <div className="ada-entity-tabs" role="tablist" aria-label="对象分面">
              {([
                ['overview', '概览'],
                ['by:property', `属性 (${facets.properties.length})`],
                ['by:relationship', `关系 (${facets.relationships.length})`],
                ['by:binding', `数据映射 (${facets.bindings.length})`],
                ['rules_actions', `规则与行动 (${facets.rules.length + facets.actions.length})`],
                ['usage', `被引用 (${facets.usage.length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={entityTab === key}
                  className={`ada-entity-tab${entityTab === key ? ' active' : ''}`}
                  onClick={() => setEntityTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {entityTab === 'overview' && (
              <div className="ada-entity-overview">
                <div className="ada-completeness-grid">
                  {summaryCards.map((card) => (
                    <button
                      key={card.key}
                      type="button"
                      className="ada-summary-card"
                      onClick={() => setEntityTab(card.key)}
                    >
                      <span className="ada-summary-label">{card.label}</span>
                      <span className={`ada-summary-num${card.count === 0 ? ' zero' : ''}`}>{card.count}</span>
                      <span className="ada-summary-hint">{card.hint}</span>
                    </button>
                  ))}
                </div>

                <div className="ada-entity-split">
                  <EntityEgoGraphCard
                    entity={activeEntity}
                    graph={graph}
                    relationships={facets.relationships}
                    rules={facets.rules}
                    actions={facets.actions}
                    usage={facets.usage}
                    onSelect={onOpenObject}
                    onViewAllRelationships={() => setEntityTab('by:relationship')}
                  />
                  <div className="ada-ov-card">
                    <div className="ada-ov-card-head">
                      <h2>对象说明</h2>
                    </div>
                    {activeEntity.body ? (
                      <MarkdownText text={activeEntity.body} />
                    ) : (
                      <p className="muted" style={{ fontSize: 13 }}>暂无补充正文说明。</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {entityTab === 'by:property' && (
              <FacetList items={facets.properties} emptyText="该对象暂未定义属性。" onSelect={onOpenObject} />
            )}
            {entityTab === 'by:relationship' && (
              <FacetList items={facets.relationships} emptyText="该对象暂未定义关系。" onSelect={onOpenObject} />
            )}
            {entityTab === 'by:binding' && (
              <FacetList items={facets.bindings} emptyText="该对象暂未绑定物理表。" onSelect={onOpenObject} />
            )}
            {entityTab === 'rules_actions' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <section>
                  <h3 className="ada-sub-heading">业务规则（{facets.rules.length}）</h3>
                  <FacetList items={facets.rules} emptyText="暂未挂接直接规则。" onSelect={onOpenObject} />
                </section>
                <section>
                  <h3 className="ada-sub-heading">业务行动（{facets.actions.length}）</h3>
                  <FacetList items={facets.actions} emptyText="暂未定义业务行动。" onSelect={onOpenObject} />
                </section>
              </div>
            )}
            {entityTab === 'usage' && (
              <FacetList items={facets.usage} emptyText="暂无其他概念引用该对象。" onSelect={onOpenObject} />
            )}
          </div>
        </div>
      )
    }

    // Overview grid on Ada's subtle dotted ontology canvas.
    return (
      <div className="ada-onto-canvas">
        <div className="ada-onto-canvas-head">
          <div>
            <h2>业务对象总览</h2>
            <p>选择任一业务对象查看其属性、关系网络、数据映射与关联规则行动。</p>
          </div>
          {collapsed && (
            <button type="button" className="button button-small" onClick={() => setCollapsed(false)}>
              <PanelLeftOpen size={14} />展开目录
            </button>
          )}
        </div>
        {entities.length === 0 ? (
          <div className="ada-empty-state"><p className="muted">当前知识库还没有业务对象。</p></div>
        ) : (
          <div className="ada-entity-card-grid">
            {entities.map((ent) => {
              const f = buildEntityFacets(graph, ent)
              const aliases = Array.isArray(ent.fields.aliases) ? (ent.fields.aliases as string[]) : []
              return (
                <button
                  key={ent.id}
                  type="button"
                  className="ada-entity-overview-card"
                  onClick={() => {
                    setEntityTab('overview')
                    onSelectId(ent.id)
                  }}
                >
                  <div className="ada-entity-overview-head">
                    <span className="ada-ego-center-icon" aria-hidden="true"><Box size={15} strokeWidth={1.85} /></span>
                    <div className="min-w-0">
                      <div className="ada-entity-overview-title">{conceptTitle(ent)}</div>
                      <div className="ada-entity-overview-slug">{ent.slug}</div>
                    </div>
                  </div>
                  {ent.description && <p className="ada-entity-overview-desc">{ent.description}</p>}
                  {aliases.length > 0 && (
                    <div className="ada-tag-list">
                      {aliases.slice(0, 3).map((a) => <span key={a} className="ada-wiki-tag">{a}</span>)}
                    </div>
                  )}
                  <div className="ada-entity-overview-stats">
                    <span>属性 {f.properties.length}</span>
                    <span>关系 {f.relationships.length}</span>
                    <span>规则 {f.rules.length}</span>
                    <span>行动 {f.actions.length}</span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="ada-modeling-shell" data-menu="entities">
      {!collapsed && (
        <aside className="ada-modeling-dir" aria-label="业务对象目录">
          <div className="ada-tree-head">
            <div className="ada-wiki-dir-titles">
              <span className="ada-wiki-dir-title">对象</span>
              <span className="ada-wiki-dir-count">{entities.length}</span>
            </div>
            <button type="button" className="ada-icon-btn" aria-label="收起目录" onClick={() => setCollapsed(true)}>
              <PanelLeftClose size={15} strokeWidth={1.75} />
            </button>
          </div>
          <div className="ada-wiki-dir-search-row">
            <div className="ada-wiki-dir-search">
              <Search size={13} aria-hidden="true" />
              <input
                value={search}
                placeholder="搜索对象或别名…"
                aria-label="搜索业务对象"
                onChange={(event) => setSearch(event.target.value)}
              />
              {search && (
                <button type="button" className="ada-icon-btn small" aria-label="清空" onClick={() => setSearch('')}>
                  <X size={12} />
                </button>
              )}
            </div>
          </div>
          <div className="ada-tree-scroll">
            <button
              type="button"
              className={`ada-tree-item-btn${!activeEntity && !childConcept ? ' selected' : ''}`}
              aria-current={!activeEntity && !childConcept ? 'page' : undefined}
              onClick={() => onSelectId(undefined)}
            >
              <LayoutDashboard size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>总览</span>
            </button>
            <div className="ada-tree-section-count">共 {matchingEntities.length} 个对象</div>
            {matchingEntities.map((ent) => {
              const active = activeEntity?.id === ent.id
              const relCount = relCountByEntity.get(ent.id) ?? 0
              return (
                <button
                  key={ent.id}
                  type="button"
                  className={`ada-tree-item-btn${active ? ' selected' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setEntityTab('overview')
                    onSelectId(ent.id)
                  }}
                >
                  <Box size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate spacer" style={{ textAlign: 'left' }}>{conceptTitle(ent)}</span>
                  {relCount > 0 && <span className="ada-tree-meta">{relCount}</span>}
                </button>
              )
            })}
          </div>
        </aside>
      )}
      <div className="ada-modeling-main">{renderMain()}</div>
    </div>
  )
}
