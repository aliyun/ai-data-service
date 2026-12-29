// Ada-faithful Knowledge Center & read-only Workspace backed strictly by the 7 frozen public-bound APIs.
// Ports Ada's authentic list backdrop, ResourceTile cards, workspace rail, Wiki tree/reader/TOC,
// Entity ego graph, Rules 1-to-N flow, Actions N-to-1 convergence, ConceptTree, and File browser.
import {
  ArrowLeft,
  ChevronRight,
  Database,
  Eye,
  Info,
  Network,
  PanelLeftOpen,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import listBackground from '../assets/knowledge/list-background.png'
import { ActionsFlowOverview } from '../components/knowledge/ActionsFlowOverview.tsx'
import { ActionsObjectView } from '../components/knowledge/ActionsObjectView.tsx'
import { BusinessObjectWorkspace } from '../components/knowledge/BusinessObjectWorkspace.tsx'
import { conceptTitle, domainLabel, type ConceptGraph, type ConceptNode } from '../components/knowledge/concept-adapter.ts'
import { KindBadge, okfKindLabel } from '../components/knowledge/concept-kind-style.tsx'
import { ConceptReadingView } from '../components/knowledge/ConceptReadingView.tsx'
import { ConceptTree, type ModelingSearchHit, type ModelingTreeNode } from '../components/knowledge/ConceptTree.tsx'
import { KnowledgeBaseCard } from '../components/knowledge/KnowledgeBaseCard.tsx'
import { KnowledgeFilesBrowser } from '../components/knowledge/KnowledgeFilesBrowser.tsx'
import { KnowledgeOverview } from '../components/knowledge/KnowledgeOverview.tsx'
import { KnowledgeWorkspaceNav, type WorkspaceTab } from '../components/knowledge/KnowledgeWorkspaceNav.tsx'
import {
  buildActionOverviewModel,
  buildRuleObjectGroups,
  RULES_OTHER_GROUP_ID,
} from '../components/knowledge/rules-actions-model.ts'
import { RulesFlowOverview } from '../components/knowledge/RulesFlowOverview.tsx'
import { RulesObjectView } from '../components/knowledge/RulesObjectView.tsx'
import { TrustDetailBadge } from '../components/knowledge/TrustDetailBadge.tsx'
import { useKnowledgeWorkspaceData } from '../components/knowledge/use-kb-graph.ts'
import { type OverviewKnowledgeKind } from '../components/knowledge/wiki-directory-model.ts'
import { WikiServingBrowser } from '../components/knowledge/WikiServingBrowser.tsx'
import { Dialog, ErrorBanner, MarkdownText, Spinner } from '../components/ui.tsx'
import { errorText } from '../lib/api.ts'
import {
  listAllKnowledgeBases,
  listKnowledgeBases,
  queryKnowledgeBases,
  searchKnowledgeBases,
  visibilityLabel,
  type KnowledgeBaseCandidate,
  type KnowledgeBaseSummary,
  type KnowledgeCitation,
  type KnowledgeSearchTarget,
  type SearchHit,
  type SearchKnowledgeBasesResponse,
} from '../lib/knowledge.ts'
import { navigate } from '../lib/route.ts'

const VALID_TABS = new Set<string>([
  'overview',
  'wiki',
  'entities',
  'rules',
  'actions',
  'metrics',
  'physical',
  'semantic',
  'documents',
])

const TABLE_KINDS = new Set(['ods_table', 'dim_table', 'dwd_table', 'dws_table'])
const METRIC_KINDS = new Set(['business_process', 'atomic_metric', 'metric', 'dimension', 'measure', 'modifier', 'time_period'])

function normalizeTab(raw: string | undefined): WorkspaceTab {
  return raw && VALID_TABS.has(raw) ? (raw as WorkspaceTab) : 'overview'
}

function tabForCitation(c: KnowledgeCitation): WorkspaceTab {
  switch (c.TargetType) {
    case 'WIKI':
      return 'wiki'
    case 'DOCUMENT':
      return 'documents'
    case 'SEMANTIC_MODEL':
      return 'semantic'
    case 'ONTOLOGY':
      if (c.ResourceId.startsWith('rule:')) return 'rules'
      if (c.ResourceId.startsWith('action:')) return 'actions'
      return 'entities'
    case 'DATA_MODEL':
      if (['ods_table:', 'dim_table:', 'dwd_table:', 'dws_table:'].some((p) => c.ResourceId.startsWith(p))) return 'physical'
      return 'metrics'
    default:
      return 'overview'
  }
}

function tabForConcept(concept: ConceptNode): WorkspaceTab {
  if (concept.kind === 'rule') return 'rules'
  if (concept.kind === 'action') return 'actions'
  if (concept.namespace === 'ONTOLOGY') return 'entities'
  if (TABLE_KINDS.has(concept.kind)) return 'physical'
  return 'metrics'
}

const SEARCH_TARGET_OPTIONS: readonly { id: KnowledgeSearchTarget; label: string }[] = [
  { id: 'WIKI', label: 'Wiki' },
  { id: 'ONTOLOGY', label: '业务本体' },
  { id: 'DATA_MODEL', label: '数据模型' },
  { id: 'DOCUMENT', label: '业务文档' },
]

const EXAMPLE_QUERIES = [
  '自然月 APP 支付金额如何计算',
  '退款订单口径',
  '30 天流失预警',
  'paid_amount 支付',
]

export function KnowledgeView({
  kbName,
  tab,
  itemId,
}: {
  kbName?: string
  tab?: string
  itemId?: string
}) {
  if (kbName) {
    return (
      <KnowledgeWorkspacePage
        kbName={kbName}
        activeTab={normalizeTab(tab)}
        {...(itemId ? { requestedItemId: itemId } : {})}
      />
    )
  }
  return <KnowledgeListPage />
}

// ---- A. List Page (Ada KnowledgeView + masked list-background.png + ResourceTile) ----

function KnowledgeListPage() {
  const [items, setItems] = useState<KnowledgeBaseSummary[]>()
  const [error, setError] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    listAllKnowledgeBases()
      .then((list) => {
        if (!cancelled) {
          setItems(list)
          setError('')
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(errorText(reason))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const groups = useMemo(() => {
    const list = items ?? []
    return [
      { key: 'personal', label: '个人', items: list.filter((kb) => kb.Visibility === 'PRIVATE') },
      { key: 'enterprise', label: '企业', items: list.filter((kb) => kb.Visibility === 'TENANT') },
      { key: 'official', label: '官方', items: list.filter((kb) => kb.Visibility === 'OFFICIAL' || kb.KnowledgeBaseType === 'OFFICIAL') },
    ].filter((g) => g.items.length > 0)
  }, [items])

  return (
    <div className="ada-kb-list-page">
      <img aria-hidden="true" src={listBackground} alt="" className="ada-kb-list-bg" />
      <div className="ada-kb-list-inner">
        <header className="ada-kb-list-head">
          <div>
            <h1>语义知识</h1>
            <p className="ada-kb-list-subtitle">持续进化的语义知识，把业务知识变成智能体的可信上下文</p>
          </div>
          <button type="button" className="button button-small" onClick={() => setSearchOpen(true)}>
            <Search size={14} aria-hidden="true" />检索知识
          </button>
        </header>

        {error && <ErrorBanner message={error} />}
        {!items && !error && <div className="page-loading"><Spinner /></div>}
        {items && items.length === 0 && <div className="empty">还没有语义知识</div>}

        <div className="ada-kb-groups">
          {groups.map((group) => (
            <section key={group.key} className="ada-kb-group" aria-label={group.label}>
              <h2 className="ada-kb-group-title">
                <span>{group.label}</span>
                <span className="ada-kb-group-count">{group.items.length}</span>
              </h2>
              <div className="ada-kb-grid">
                {group.items.map((kb) => (
                  <KnowledgeBaseCard
                    key={kb.Name}
                    kb={kb}
                    onOpen={(name) => navigate({ name: 'knowledge', kb: name })}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      {searchOpen && (
        <KnowledgeSearchDialog allKbs={items ?? []} onClose={() => setSearchOpen(false)} />
      )}
    </div>
  )
}

// ---- B. Single-KB Workspace (Ada KnowledgeBaseDetailView) ----

function KnowledgeWorkspacePage({
  kbName,
  activeTab,
  requestedItemId,
}: {
  kbName: string
  activeTab: WorkspaceTab
  requestedItemId?: string
}) {
  const [kb, setKb] = useState<KnowledgeBaseSummary>()
  const [kbLoaded, setKbLoaded] = useState(false)
  const [kbError, setKbError] = useState('')
  const [metaOpen, setMetaOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [overviewWikiKind, setOverviewWikiKind] = useState<OverviewKnowledgeKind | undefined>(undefined)
  const metaRef = useRef<HTMLDivElement>(null)

  const workspace = useKnowledgeWorkspaceData(kbName, kb, kbLoaded)

  useEffect(() => {
    setMetaOpen(false)
    setOverviewWikiKind(undefined)
  }, [kbName])

  useEffect(() => {
    if (activeTab !== 'wiki') setOverviewWikiKind(undefined)
  }, [activeTab])

  useEffect(() => {
    let cancelled = false
    setKbLoaded(false)
    listKnowledgeBases({ Name: kbName, MaxResults: 1 })
      .then((res) => {
        if (cancelled) return
        setKb(res.items[0])
        setKbError(res.items[0] ? '' : `未找到知识库：${kbName}`)
        setKbLoaded(true)
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setKbError(errorText(reason))
          setKbLoaded(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [kbName])

  useEffect(() => {
    if (!metaOpen) return
    const onDown = (event: MouseEvent): void => {
      if (metaRef.current && !metaRef.current.contains(event.target as Node)) setMetaOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMetaOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [metaOpen])

  const goTab = useCallback((nextTab: WorkspaceTab, nextItem?: string) => {
    navigate({
      name: 'knowledge',
      kb: kbName,
      tab: nextTab,
      ...(nextItem ? { item: nextItem } : {}),
    })
  }, [kbName])

  const openConceptById = useCallback((id: string) => {
    const concept = workspace.graph.byId.get(id)
    if (concept) {
      goTab(tabForConcept(concept), concept.id)
      return
    }
    if (id.startsWith('rule:')) goTab('rules', id)
    else if (id.startsWith('action:')) goTab('actions', id)
    else if (['ods_table:', 'dim_table:', 'dwd_table:', 'dws_table:'].some((p) => id.startsWith(p))) goTab('physical', id)
    else if (['metric:', 'atomic_metric:', 'dimension:', 'business_process:'].some((p) => id.startsWith(p))) goTab('metrics', id)
    else goTab('entities', id)
  }, [goTab, workspace.graph.byId])

  const openObjectFromNamespace = useCallback((namespace: string, objectId: string) => {
    if (workspace.graph.byId.has(objectId)) {
      openConceptById(objectId)
      return
    }
    if (namespace === 'ONTOLOGY') goTab(objectId.startsWith('rule:') ? 'rules' : objectId.startsWith('action:') ? 'actions' : 'entities', objectId)
    else goTab(['ods_table:', 'dim_table:', 'dwd_table:', 'dws_table:'].some((p) => objectId.startsWith(p)) ? 'physical' : 'metrics', objectId)
  }, [goTab, openConceptById, workspace.graph.byId])

  const openDocument = useCallback((documentId: string) => {
    goTab('documents', documentId)
  }, [goTab])

  const displayName = kb?.DisplayName || kbName
  const official = kb?.Visibility === 'OFFICIAL' || kb?.KnowledgeBaseType === 'OFFICIAL'

  return (
    <div className="ada-ws">
      <header className="ada-ws-header">
        <div className="ada-ws-header-left">
          <button
            type="button"
            className="ada-icon-btn"
            aria-label="返回语义知识列表"
            title="返回语义知识列表"
            onClick={() => navigate({ name: 'knowledge' })}
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <nav className="ada-ws-breadcrumb" aria-label="面包屑">
            <button type="button" className="ada-ws-crumb-link" onClick={() => navigate({ name: 'knowledge' })}>
              语义知识
            </button>
            <ChevronRight size={14} className="ada-ws-crumb-sep" aria-hidden="true" />
            <div className="ada-popover-anchor" ref={metaRef}>
              <button
                type="button"
                className="ada-ws-crumb-current"
                aria-expanded={metaOpen}
                onClick={() => setMetaOpen((open) => !open)}
              >
                <span className="truncate">{displayName}</span>
              </button>
              {metaOpen && kb && (
                <div className="ada-ws-meta-popover" role="dialog" aria-label="知识库元信息">
                  <div className="ada-ws-meta-title-row">
                    <strong>{displayName}</strong>
                    <span className={`ada-kb-meta-pill${official ? ' official' : ''}`}>{visibilityLabel(kb.Visibility)}</span>
                  </div>
                  <div className="ada-ov-slug">{kb.Name}</div>
                  <p className="ada-ws-meta-desc">{kb.Description || '暂无描述'}</p>
                  <div className="ada-ws-meta-kv">
                    <span>语言：{kb.OutputLanguage || '-'}</span>
                    <span>Release：{kb.CurrentReleaseId.slice(0, 14)}…</span>
                  </div>
                </div>
              )}
            </div>
          </nav>
          <span className="ada-ws-readonly-badge" title="当前接入 7 个只读知识库 OpenAPI，仅支持浏览与检索。">
            <Eye size={12} aria-hidden="true" />
            只读
          </span>
        </div>
        <div className="ada-ws-header-right">
          <button type="button" className="button button-small" onClick={() => setSearchOpen(true)}>
            <Search size={14} aria-hidden="true" />检索
          </button>
        </div>
      </header>

      <div className="ada-ws-body">
        <KnowledgeWorkspaceNav activeTab={activeTab} onSelectTab={(nextTab) => goTab(nextTab)} />

        <div className="ada-ws-main">
          {kbError && !kb && <div className="ada-ws-pad"><ErrorBanner message={kbError} /></div>}
          {!kb && !kbError && <div className="page-loading"><Spinner /></div>}
          {workspace.error && kb && <div className="ada-ws-pad"><ErrorBanner message={workspace.error} /></div>}

          {kb && activeTab === 'overview' && (
            <KnowledgeOverview
              kb={kb}
              wikiDocs={workspace.wikiDocs}
              documentHits={workspace.documentHits}
              semanticCount={workspace.semanticHits.length}
              loading={workspace.loading}
              onNavigate={goTab}
              onOpenWikiKind={(kind) => {
                setOverviewWikiKind(kind)
                goTab('wiki')
              }}
            />
          )}

          {kb && activeTab === 'wiki' && (
            <WikiServingBrowser
              kbName={kb.Name}
              docs={workspace.wikiDocs}
              loading={workspace.loading}
              {...(requestedItemId ? { selectedItemId: requestedItemId } : {})}
              {...(overviewWikiKind ? { overviewKind: overviewWikiKind } : {})}
              onClearOverviewKind={() => setOverviewWikiKind(undefined)}
              onSelectDoc={(doc) => goTab('wiki', doc.wikiPageId)}
              onOpenObject={openObjectFromNamespace}
              onOpenDocument={openDocument}
            />
          )}

          {kb && activeTab === 'entities' && (
            workspace.loading && workspace.graph.concepts.length === 0 ? (
              <div className="page-loading"><Spinner /></div>
            ) : (
              <BusinessObjectWorkspace
                graph={workspace.graph}
                {...(requestedItemId ? { selectedId: requestedItemId } : {})}
                onSelectId={(id) => goTab('entities', id)}
                onOpenObject={openConceptById}
                onOpenDocument={openDocument}
              />
            )
          )}

          {kb && activeTab === 'rules' && (
            workspace.loading && workspace.graph.concepts.length === 0 ? (
              <div className="page-loading"><Spinner /></div>
            ) : (
              <RulesWorkspaceTab
                graph={workspace.graph}
                {...(requestedItemId ? { selectedId: requestedItemId } : {})}
                onSelectId={(id) => goTab('rules', id)}
                onOpenObject={openConceptById}
                onOpenEntityActions={(entityId) => goTab('actions', `group:${entityId}`)}
                onOpenDocument={openDocument}
              />
            )
          )}

          {kb && activeTab === 'actions' && (
            workspace.loading && workspace.graph.concepts.length === 0 ? (
              <div className="page-loading"><Spinner /></div>
            ) : (
              <ActionsWorkspaceTab
                graph={workspace.graph}
                {...(requestedItemId ? { selectedId: requestedItemId } : {})}
                onSelectId={(id) => goTab('actions', id)}
                onOpenObject={openConceptById}
                onOpenEntityRules={(entityId) => goTab('rules', `group:${entityId}`)}
                onOpenDocument={openDocument}
              />
            )
          )}

          {kb && activeTab === 'metrics' && (
            workspace.loading && workspace.graph.concepts.length === 0 ? (
              <div className="page-loading"><Spinner /></div>
            ) : (
              <ModelingCatalogTab
                title="指标"
                searchPlaceholder="搜索指标、维度或业务过程…"
                overviewTitle="语义与指标总览"
                overviewDesc="按业务域与概念类型组织业务过程、原子指标、派生指标与维度。"
                graph={workspace.graph}
                kinds={METRIC_KINDS}
                {...(requestedItemId ? { selectedId: requestedItemId } : {})}
                onSelectId={(id) => goTab('metrics', id)}
                onOpenObject={openConceptById}
                onOpenDocument={openDocument}
              />
            )
          )}

          {kb && activeTab === 'physical' && (
            workspace.loading && workspace.graph.concepts.length === 0 ? (
              <div className="page-loading"><Spinner /></div>
            ) : (
              <ModelingCatalogTab
                title="数据"
                searchPlaceholder="搜索物理表名或粒度…"
                overviewTitle="物理数据层总览"
                overviewDesc="按 ODS / DIM / DWD / DWS 分层展示物理数据表与粒度映射。"
                graph={workspace.graph}
                kinds={TABLE_KINDS}
                {...(requestedItemId ? { selectedId: requestedItemId } : {})}
                onSelectId={(id) => goTab('physical', id)}
                onOpenObject={openConceptById}
                onOpenDocument={openDocument}
              />
            )
          )}

          {kb && activeTab === 'semantic' && (
            <SemanticSnippetsTab
              hits={workspace.semanticHits}
              loading={workspace.loading}
              {...(requestedItemId ? { selectedId: requestedItemId } : {})}
              onSelectId={(id) => goTab('semantic', id)}
            />
          )}

          {kb && activeTab === 'documents' && (
            <KnowledgeFilesBrowser
              kbName={kb.Name}
              documentHits={workspace.documentHits}
              loading={workspace.loading}
              {...(requestedItemId ? { selectedItemId: requestedItemId } : {})}
              onSelectItem={(id) => goTab('documents', id)}
            />
          )}
        </div>
      </div>

      {searchOpen && (
        <KnowledgeSearchDialog
          allKbs={kb ? [kb] : []}
          defaultScopeKb={kbName}
          onClose={() => setSearchOpen(false)}
        />
      )}
    </div>
  )
}

// ---- Rules tab (ConceptTree + RulesFlowOverview / RulesObjectView / ConceptReadingView) ----

function RulesWorkspaceTab({
  graph,
  selectedId,
  onSelectId,
  onOpenObject,
  onOpenEntityActions,
  onOpenDocument,
}: {
  graph: ConceptGraph
  selectedId?: string
  onSelectId: (id?: string) => void
  onOpenObject: (id: string) => void
  onOpenEntityActions: (entityId: string) => void
  onOpenDocument: (documentId: string, revisionId?: string) => void
}) {
  const [collapsed, setCollapsed] = useState(false)
  const groups = useMemo(() => buildRuleObjectGroups(graph), [graph])
  const allRules = useMemo(() => graph.concepts.filter((c) => c.kind === 'rule'), [graph.concepts])

  const treeNodes = useMemo<ModelingTreeNode[]>(() => [
    { key: 'overview', label: '规则总览', role: 'overview', count: allRules.length },
    ...groups.map((g) => ({
      key: `group:${g.groupId}`,
      label: g.entity ? conceptTitle(g.entity) : '其他（过程 / 指标）',
      role: 'group' as const,
      ...(g.entity ? { kind: 'entity' } : {}),
      count: g.entries.length,
      defaultOpen: true,
      children: g.entries.map((entry) => ({
        key: entry.rule.id,
        label: conceptTitle(entry.rule),
        role: 'concept' as const,
        kind: 'rule',
      })),
    })),
  ], [allRules.length, groups])

  const searchHits = useMemo<ModelingSearchHit[]>(
    () => groups.flatMap((g) => g.entries.map((entry) => ({
      concept: entry.rule,
      context: g.entity ? conceptTitle(g.entity) : '其他（过程 / 指标）',
    }))),
    [groups],
  )

  const selectedKey = selectedId ?? 'overview'
  const selectedRule = selectedId && !selectedId.startsWith('group:') ? graph.byId.get(selectedId) : undefined
  const selectedGroupId = selectedId?.startsWith('group:') ? selectedId.slice(6) : undefined
  const selectedGroupEntity = selectedGroupId && selectedGroupId !== RULES_OTHER_GROUP_ID
    ? (graph.byId.get(selectedGroupId) ?? null)
    : null

  return (
    <div className="ada-modeling-shell" data-menu="rules">
      {!collapsed && (
        <aside className="ada-modeling-dir" aria-label="规则目录">
          <ConceptTree
            title="规则"
            count={allRules.length}
            nodes={treeNodes}
            selectedKey={selectedKey}
            searchPlaceholder="搜索规则或归属对象…"
            searchHits={searchHits}
            onSelect={(key) => onSelectId(key === 'overview' ? undefined : key)}
            onCollapse={() => setCollapsed(true)}
          />
        </aside>
      )}
      <div className="ada-modeling-main">
        {collapsed && !selectedRule && (
          <div className="ada-expand-rail-bar">
            <button type="button" className="button button-small" onClick={() => setCollapsed(false)}>
              <PanelLeftOpen size={14} />展开目录
            </button>
          </div>
        )}
        {selectedRule ? (
          <div className="ada-ws-canvas-scroll">
            <ConceptReadingView
              concept={selectedRule}
              graph={graph}
              breadcrumbLabel="返回规则总览"
              directoryCollapsed={collapsed}
              onExpandDirectory={() => setCollapsed(false)}
              onBack={() => onSelectId(undefined)}
              onSelectConcept={onOpenObject}
              onOpenDocument={onOpenDocument}
            />
          </div>
        ) : selectedGroupId ? (
          <RulesObjectView
            graph={graph}
            entity={selectedGroupEntity}
            groupId={selectedGroupId}
            onBackToAll={() => onSelectId(undefined)}
            onSelectRule={(id) => onSelectId(id)}
            onOpenEntity={onOpenObject}
            onOpenEntityActions={onOpenEntityActions}
          />
        ) : (
          <RulesFlowOverview
            graph={graph}
            onSelectRule={(id) => onSelectId(id)}
            onSelectObject={(groupId) => onSelectId(`group:${groupId}`)}
          />
        )}
      </div>
    </div>
  )
}

// ---- Actions tab (ConceptTree + ActionsFlowOverview / ActionsObjectView / ConceptReadingView) ----

function ActionsWorkspaceTab({
  graph,
  selectedId,
  onSelectId,
  onOpenObject,
  onOpenEntityRules,
  onOpenDocument,
}: {
  graph: ConceptGraph
  selectedId?: string
  onSelectId: (id?: string) => void
  onOpenObject: (id: string) => void
  onOpenEntityRules: (entityId: string) => void
  onOpenDocument: (documentId: string, revisionId?: string) => void
}) {
  const [collapsed, setCollapsed] = useState(false)
  const model = useMemo(() => buildActionOverviewModel(graph), [graph])

  const treeNodes = useMemo<ModelingTreeNode[]>(() => [
    { key: 'overview', label: '行动总览', role: 'overview', count: model.totalActions },
    ...model.groups.map((g) => ({
      key: `group:${g.entity.id}`,
      label: conceptTitle(g.entity),
      role: 'group' as const,
      kind: 'entity',
      count: g.entries.length,
      defaultOpen: true,
      children: g.entries.map((entry) => ({
        key: entry.action.id,
        label: conceptTitle(entry.action),
        role: 'concept' as const,
        kind: 'action',
      })),
    })),
  ], [model.groups, model.totalActions])

  const searchHits = useMemo<ModelingSearchHit[]>(
    () => model.groups.flatMap((g) => g.entries.map((entry) => ({
      concept: entry.action,
      context: conceptTitle(g.entity),
    }))),
    [model.groups],
  )

  const selectedKey = selectedId ?? 'overview'
  const selectedAction = selectedId && !selectedId.startsWith('group:') ? graph.byId.get(selectedId) : undefined
  const selectedGroupId = selectedId?.startsWith('group:') ? selectedId.slice(6) : undefined
  const selectedGroupEntity = selectedGroupId ? graph.byId.get(selectedGroupId) : undefined

  return (
    <div className="ada-modeling-shell" data-menu="actions">
      {!collapsed && (
        <aside className="ada-modeling-dir" aria-label="行动目录">
          <ConceptTree
            title="行动"
            count={model.totalActions}
            nodes={treeNodes}
            selectedKey={selectedKey}
            searchPlaceholder="搜索行动或作用对象…"
            searchHits={searchHits}
            onSelect={(key) => onSelectId(key === 'overview' ? undefined : key)}
            onCollapse={() => setCollapsed(true)}
          />
        </aside>
      )}
      <div className="ada-modeling-main">
        {collapsed && !selectedAction && (
          <div className="ada-expand-rail-bar">
            <button type="button" className="button button-small" onClick={() => setCollapsed(false)}>
              <PanelLeftOpen size={14} />展开目录
            </button>
          </div>
        )}
        {selectedAction ? (
          <div className="ada-ws-canvas-scroll">
            <ConceptReadingView
              concept={selectedAction}
              graph={graph}
              breadcrumbLabel="返回行动总览"
              directoryCollapsed={collapsed}
              onExpandDirectory={() => setCollapsed(false)}
              onBack={() => onSelectId(undefined)}
              onSelectConcept={onOpenObject}
              onOpenDocument={onOpenDocument}
            />
          </div>
        ) : selectedGroupEntity ? (
          <ActionsObjectView
            graph={graph}
            entity={selectedGroupEntity}
            onBackToAll={() => onSelectId(undefined)}
            onSelectAction={(id) => onSelectId(id)}
            onSelectRule={onOpenObject}
            onOpenEntity={onOpenObject}
            onOpenEntityRules={onOpenEntityRules}
          />
        ) : (
          <ActionsFlowOverview
            graph={graph}
            onSelectAction={(id) => onSelectId(id)}
            onSelectRule={onOpenObject}
            onSelectObject={(entityId) => onSelectId(`group:${entityId}`)}
            onOpenEntity={onOpenObject}
          />
        )}
      </div>
    </div>
  )
}

// ---- Metrics / Physical catalog tab (ConceptTree + Overview cards + ConceptReadingView) ----

function ModelingCatalogTab({
  title,
  searchPlaceholder,
  overviewTitle,
  overviewDesc,
  graph,
  kinds,
  selectedId,
  onSelectId,
  onOpenObject,
  onOpenDocument,
}: {
  title: string
  searchPlaceholder: string
  overviewTitle: string
  overviewDesc: string
  graph: ConceptGraph
  kinds: ReadonlySet<string>
  selectedId?: string
  onSelectId: (id?: string) => void
  onOpenObject: (id: string) => void
  onOpenDocument: (documentId: string, revisionId?: string) => void
}) {
  const [collapsed, setCollapsed] = useState(false)

  const concepts = useMemo(
    () => graph.concepts.filter((c) => kinds.has(c.kind)),
    [graph.concepts, kinds],
  )

  const byDomain = useMemo(() => {
    const map = new Map<string, ConceptNode[]>()
    for (const c of concepts) {
      const dom = c.domainId ?? 'default'
      const list = map.get(dom) ?? []
      list.push(c)
      map.set(dom, list)
    }
    return [...map.entries()]
  }, [concepts])

  const treeNodes = useMemo<ModelingTreeNode[]>(() => [
    { key: 'overview', label: '总览', role: 'overview', count: concepts.length },
    ...byDomain.map(([dom, items]) => {
      const byKind = new Map<string, ConceptNode[]>()
      for (const item of items) {
        const list = byKind.get(item.kind) ?? []
        list.push(item)
        byKind.set(item.kind, list)
      }
      return {
        key: `domain:${dom}`,
        label: domainLabel(dom === 'default' ? undefined : dom),
        role: 'domain' as const,
        count: items.length,
        defaultOpen: true,
        children: [...byKind.entries()].map(([kind, list]) => ({
          key: `kind:${dom}:${kind}`,
          label: okfKindLabel(kind),
          role: 'kind' as const,
          kind,
          count: list.length,
          defaultOpen: true,
          children: list.map((c) => ({
            key: c.id,
            label: conceptTitle(c),
            role: 'concept' as const,
            kind: c.kind,
          })),
        })),
      }
    }),
  ], [byDomain, concepts.length])

  const searchHits = useMemo<ModelingSearchHit[]>(
    () => concepts.map((c) => ({
      concept: c,
      context: `${domainLabel(c.domainId)} · ${okfKindLabel(c.kind)}`,
    })),
    [concepts],
  )

  const selectedConcept = selectedId ? graph.byId.get(selectedId) : undefined

  return (
    <div className="ada-modeling-shell">
      {!collapsed && (
        <aside className="ada-modeling-dir" aria-label={`${title}目录`}>
          <ConceptTree
            title={title}
            count={concepts.length}
            nodes={treeNodes}
            selectedKey={selectedConcept ? selectedConcept.id : 'overview'}
            searchPlaceholder={searchPlaceholder}
            searchHits={searchHits}
            onSelect={(key) => {
              if (key === 'overview') onSelectId(undefined)
              else if (!key.startsWith('domain:') && !key.startsWith('kind:')) onSelectId(key)
            }}
            onCollapse={() => setCollapsed(true)}
          />
        </aside>
      )}
      <div className="ada-modeling-main">
        {selectedConcept ? (
          <div className="ada-ws-canvas-scroll">
            <ConceptReadingView
              concept={selectedConcept}
              graph={graph}
              breadcrumbLabel={`返回${title}总览`}
              directoryCollapsed={collapsed}
              onExpandDirectory={() => setCollapsed(false)}
              onBack={() => onSelectId(undefined)}
              onSelectConcept={onOpenObject}
              onOpenDocument={onOpenDocument}
            />
          </div>
        ) : (
          <div className="ada-onto-canvas">
            <div className="ada-onto-canvas-head">
              <div>
                <h2>{overviewTitle}</h2>
                <p>{overviewDesc}</p>
              </div>
              {collapsed && (
                <button type="button" className="button button-small" onClick={() => setCollapsed(false)}>
                  <PanelLeftOpen size={14} />展开目录
                </button>
              )}
            </div>
            {concepts.length === 0 ? (
              <div className="ada-empty-state"><p className="muted">当前知识库暂无{title}对象。</p></div>
            ) : (
              <div className="ada-entity-card-grid">
                {concepts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="ada-entity-overview-card"
                    onClick={() => onSelectId(c.id)}
                  >
                    <div className="ada-entity-overview-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                      <KindBadge kind={c.kind} />
                      <TrustDetailBadge trust={c.trust} />
                    </div>
                    <div className="ada-entity-overview-title">{conceptTitle(c)}</div>
                    <div className="ada-entity-overview-slug">{c.slug}</div>
                    {c.description && <p className="ada-entity-overview-desc">{c.description}</p>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ---- Semantic snippets tab ----

function SemanticSnippetsTab({
  hits,
  loading,
  selectedId,
  onSelectId,
}: {
  hits: readonly SearchHit[]
  loading: boolean
  selectedId?: string
  onSelectId: (id: string) => void
}) {
  const active = hits.find((h) => h.Citation.ResourceId === selectedId) ?? hits[0]

  if (loading && hits.length === 0) return <div className="page-loading"><Spinner /></div>

  return (
    <div className="ada-modeling-shell">
      <aside className="ada-modeling-dir" aria-label="语义片段列表">
        <div className="ada-tree-head">
          <div className="ada-wiki-dir-titles">
            <span className="ada-wiki-dir-title">语义片段</span>
            <span className="ada-wiki-dir-count">{hits.length}</span>
          </div>
        </div>
        <div className="ada-tree-note">仅在省略 Targets 时由 SearchKnowledgeBases 召回</div>
        <div className="ada-tree-scroll">
          {hits.length === 0 ? (
            <p className="ada-wiki-dir-empty">暂无语义模型片段</p>
          ) : (
            hits.map((hit) => {
              const selected = active?.Citation.ResourceId === hit.Citation.ResourceId
              return (
                <button
                  key={hit.Citation.ResourceId}
                  type="button"
                  className={`ada-tree-hit${selected ? ' selected' : ''}`}
                  onClick={() => onSelectId(hit.Citation.ResourceId)}
                >
                  <Network size={14} style={{ color: 'var(--aw-okf-semantic)' }} aria-hidden="true" />
                  <span className="ada-tree-hit-body">
                    <span className="truncate ada-tree-hit-title">{hit.Citation.Title}</span>
                    <span className="truncate ada-tree-hit-ctx">{hit.Citation.Path || hit.Citation.ResourceId}</span>
                  </span>
                </button>
              )
            })
          )}
        </div>
      </aside>
      <div className="ada-modeling-main">
        {!active ? (
          <div className="ada-empty-state">
            <Database size={22} className="muted" aria-hidden="true" />
            <p className="muted">当前知识库暂无语义片段。</p>
          </div>
        ) : (
          <div className="ada-ws-canvas-scroll">
            <div className="ada-concept-reading">
              <header className="ada-concept-reading-head">
                <div className="ada-concept-title-row">
                  <KindBadge kind="semantic_model" icon={Network} />
                  <TrustDetailBadge trust={active.Citation.Trust} />
                  <h1>{active.Citation.Title}</h1>
                </div>
                <div className="ada-wiki-reading-meta">
                  {active.Citation.Path && <span><code>{active.Citation.Path}</code></span>}
                  {active.Citation.SemanticModelRevisionId && <span>修订 <code>{active.Citation.SemanticModelRevisionId}</code></span>}
                </div>
              </header>
              <div className="banner banner-info">
                <Info size={15} />
                <span>
                  <code>SEMANTIC_MODEL</code> 命中仅在省略 <code>Targets</code> 时召回；由于 <code>GetSemanticModel</code> 不在首期 7 个公开只读接口内，此处展示检索片段与修订引用。
                </span>
              </div>
              <section className="ada-concept-section">
                <h3>检索片段</h3>
                <MarkdownText text={active.Snippet} />
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ---- C. Search modal (QueryKnowledgeBases + SearchKnowledgeBases) ----

function KnowledgeSearchDialog({
  allKbs,
  defaultScopeKb,
  onClose,
}: {
  allKbs: KnowledgeBaseSummary[]
  defaultScopeKb?: string
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [routingMode, setRoutingMode] = useState<'auto' | 'manual'>(defaultScopeKb ? 'manual' : 'auto')
  const [selectedKbs, setSelectedKbs] = useState<string[]>(defaultScopeKb ? [defaultScopeKb] : [])
  const [targets, setTargets] = useState<KnowledgeSearchTarget[]>([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [candidates, setCandidates] = useState<KnowledgeBaseCandidate[]>([])
  const [result, setResult] = useState<SearchKnowledgeBasesResponse>()

  const runSearch = useCallback(async (override?: string) => {
    const q = (override ?? query).trim()
    if (!q) return
    if (override !== undefined) setQuery(override)
    setSearching(true)
    setError('')
    try {
      let names = selectedKbs
      let nextCandidates: KnowledgeBaseCandidate[] = []
      if (routingMode === 'auto') {
        const routed = await queryKnowledgeBases({ Query: q, MaxResults: 3 })
        nextCandidates = routed.candidates
        names = routed.candidates.slice(0, 3).map((c) => c.Name)
      }
      if (names.length === 0) {
        setCandidates(nextCandidates)
        setResult(undefined)
        setError(routingMode === 'manual' ? '请至少选择一个知识库。' : '未匹配到候选知识库。')
        return
      }
      const res = await searchKnowledgeBases({
        KnowledgeBaseNames: names,
        Query: q,
        ...(targets.length > 0 ? { Targets: targets } : {}),
        MaxResults: 20,
      })
      setCandidates(nextCandidates)
      setResult(res)
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setSearching(false)
    }
  }, [query, routingMode, selectedKbs, targets])

  function onSubmit(event: FormEvent): void {
    event.preventDefault()
    void runSearch()
  }

  function openHit(hit: SearchHit): void {
    onClose()
    navigate({
      name: 'knowledge',
      kb: hit.Citation.KnowledgeBaseName,
      tab: tabForCitation(hit.Citation),
      item: hit.Citation.ResourceId,
    })
  }

  return (
    <Dialog title="检索知识" onClose={onClose} wide>
      <form className="dialog-body ada-search-modal" onSubmit={onSubmit}>
        <div className="kb-search-bar">
          <Search size={15} />
          <input
            autoFocus
            value={query}
            placeholder="输入业务问题或关键词…"
            aria-label="检索知识"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" className="ada-icon-btn small" aria-label="清空" onClick={() => { setQuery(''); setResult(undefined); setCandidates([]) }}>
              <X size={14} />
            </button>
          )}
          <button type="submit" className="button button-primary button-small" disabled={searching || !query.trim()}>
            {searching ? <Spinner size="sm" /> : '检索'}
          </button>
        </div>

        {!defaultScopeKb && (
          <div className="ada-modal-row">
            <div className="segmented" role="tablist" aria-label="选库方式">
              <button type="button" role="tab" aria-selected={routingMode === 'auto'} className={routingMode === 'auto' ? 'selected' : ''} onClick={() => setRoutingMode('auto')}>
                智能选库
              </button>
              <button type="button" role="tab" aria-selected={routingMode === 'manual'} className={routingMode === 'manual' ? 'selected' : ''} onClick={() => setRoutingMode('manual')}>
                指定知识库
              </button>
            </div>
            {routingMode === 'manual' && (
              <div className="kb-chip-row">
                {allKbs.map((kb) => (
                  <button
                    key={kb.Name}
                    type="button"
                    className={`kb-pill${selectedKbs.includes(kb.Name) ? ' active' : ''}`}
                    onClick={() => setSelectedKbs((prev) => (prev.includes(kb.Name) ? prev.filter((x) => x !== kb.Name) : [...prev, kb.Name]))}
                  >
                    {kb.DisplayName || kb.Name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="kb-chip-row">
          <span className="kb-chip-label">范围：</span>
          <button type="button" className={`kb-pill${targets.length === 0 ? ' active' : ''}`} onClick={() => setTargets([])}>
            全部（含语义片段）
          </button>
          {SEARCH_TARGET_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`kb-pill${targets.includes(opt.id) ? ' active' : ''}`}
              onClick={() => setTargets((prev) => (prev.includes(opt.id) ? prev.filter((x) => x !== opt.id) : [...prev, opt.id]))}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {!result && !searching && (
          <div className="kb-chip-row">
            <span className="kb-chip-label">试试：</span>
            {EXAMPLE_QUERIES.map((example) => (
              <button key={example} type="button" className="kb-pill kb-pill-example" onClick={() => void runSearch(example)}>
                {example}
              </button>
            ))}
          </div>
        )}

        {error && <ErrorBanner message={error} />}

        {candidates.length > 0 && (
          <div className="kb-auto-banner">
            <Sparkles size={14} />
            <span>定位候选：</span>
            {candidates.map((cand) => (
              <button
                key={cand.Name}
                type="button"
                className="kb-candidate-chip"
                onClick={() => { onClose(); navigate({ name: 'knowledge', kb: cand.Name }) }}
              >
                <span>{cand.DisplayName || cand.Name}</span>
                <span className="kb-candidate-score">{cand.RelevanceScore.toFixed(2)}</span>
              </button>
            ))}
          </div>
        )}

        {result && (
          <div className="ada-modal-results">
            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
              共命中 {result.Hits.length} 条
              {targets.length === 0 ? '（省略 Targets，含 SEMANTIC_MODEL 片段）' : '（已指定 Targets，排除 SEMANTIC_MODEL）'}
            </div>
            {result.Hits.length === 0 ? (
              <div className="empty" style={{ padding: '24px 0' }}>没有匹配的结果</div>
            ) : (
              <div className="kb-hit-list">
                {result.Hits.map((hit) => (
                  <button
                    key={`${hit.Citation.KnowledgeBaseName}:${hit.Citation.ResourceId}:${hit.Rank}`}
                    type="button"
                    className="kb-hit-card"
                    onClick={() => openHit(hit)}
                  >
                    <div className="kb-hit-meta">
                      <KindBadge kind={hit.Citation.TargetType} />
                      <TrustDetailBadge trust={hit.Citation.Trust} />
                      <span className="muted" style={{ fontSize: 12 }}>{hit.Citation.KnowledgeBaseName}</span>
                      <span className="kb-hit-score">{hit.RelevanceScore.toFixed(2)}</span>
                    </div>
                    <div className="kb-hit-title">{hit.Citation.Title}</div>
                    <div className="kb-hit-snippet">{hit.Snippet}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </form>
    </Dialog>
  )
}
