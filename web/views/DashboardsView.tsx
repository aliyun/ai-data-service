// Ada-styled Dashboard catalog and workspace view.
import { ArrowUpDown, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DashboardTemplateDialog } from '../components/dashboard/DashboardTemplateDialog.tsx'
import { DashboardWorkspace } from '../components/dashboard/DashboardWorkspace.tsx'
import { ManagementShell } from '../components/shared/ManagementShell.tsx'
import { ConfirmDialog, ErrorBanner, Spinner } from '../components/ui.tsx'
import { errorText } from '../lib/api.ts'
import { deleteDashboard, listAllDashboards, type DashboardSummary } from '../lib/dashboard.ts'
import {
  dashboardPublicationBadge,
  filterAndSortDashboards,
  formatDashboardTime,
  type DashboardCatalogSort,
} from '../lib/dashboard-model.ts'
import { navigate } from '../lib/route.ts'

export function DashboardsView({ dashboardId }: { dashboardId?: string }) {
  if (dashboardId) return <DashboardWorkspace key={dashboardId} dashboardId={dashboardId} />
  return <DashboardCatalog />
}

const SORT_OPTIONS: readonly { value: DashboardCatalogSort; label: string; group: 'updated' | 'created' }[] = [
  { value: 'UPDATED_AT_DESC', label: '最近更新', group: 'updated' },
  { value: 'UPDATED_AT_ASC', label: '最早更新', group: 'updated' },
  { value: 'CREATED_AT_DESC', label: '最近创建', group: 'created' },
  { value: 'CREATED_AT_ASC', label: '最早创建', group: 'created' },
]

function DashboardCatalog() {
  const [dashboards, setDashboards] = useState<DashboardSummary[]>()
  const [error, setError] = useState('')
  const [scope, setScope] = useState<'OWNED' | 'SHARED'>('OWNED')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<DashboardCatalogSort>('UPDATED_AT_DESC')
  const [sortOpen, setSortOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<DashboardSummary>()
  const sortRef = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    try {
      setDashboards(await listAllDashboards())
      setError('')
    } catch (reason) {
      setError(errorText(reason))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!sortOpen) return
    function onDocClick(event: MouseEvent): void {
      if (!sortRef.current?.contains(event.target as Node)) setSortOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [sortOpen])

  const counts = useMemo(() => {
    const list = dashboards ?? []
    const shared = list.filter((d) => d.permission === 'READ').length
    return { owned: list.length - shared, shared }
  }, [dashboards])

  const visible = useMemo(
    () => filterAndSortDashboards(dashboards ?? [], { scope, search, sort }),
    [dashboards, scope, search, sort],
  )

  return (
    <ManagementShell<'OWNED' | 'SHARED'>
      title="仪表盘"
      subtitle="创建、筛选、执行 SQL 查询并发布可共享的数据看板（基于 13 个公开 OpenAPI）"
      tabs={[
        { value: 'OWNED', label: '我的仪表盘', count: counts.owned },
        { value: 'SHARED', label: '与我共享', count: counts.shared },
      ]}
      tabValue={scope}
      onTabChange={setScope}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="搜索仪表盘标题或描述"
      searchPrefixActions={
        <div className="dash-sort-wrap" ref={sortRef}>
          <button
            type="button"
            className="dash-sort-btn"
            aria-label="排序方式"
            aria-expanded={sortOpen}
            title="排序方式"
            onClick={() => setSortOpen((prev) => !prev)}
          >
            <ArrowUpDown size={15} />
          </button>
          {sortOpen && (
            <div className="dash-popover" role="menu" aria-label="排序选项">
              <span className="dash-popover-label">按更新时间</span>
              {SORT_OPTIONS.filter((o) => o.group === 'updated').map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`dash-popover-item${sort === opt.value ? ' active' : ''}`}
                  onClick={() => { setSort(opt.value); setSortOpen(false) }}
                >
                  {opt.label}
                </button>
              ))}
              <div className="dash-popover-sep" />
              <span className="dash-popover-label">按创建时间</span>
              {SORT_OPTIONS.filter((o) => o.group === 'created').map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`dash-popover-item${sort === opt.value ? ' active' : ''}`}
                  onClick={() => { setSort(opt.value); setSortOpen(false) }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      }
      rightActions={
        <button type="button" className="button button-primary" onClick={() => setCreating(true)}>
          <Plus size={16} />新建仪表盘
        </button>
      }
    >
      {error && <ErrorBanner message={error} />}
      {!dashboards && !error && <div className="page-loading"><Spinner /></div>}
      {dashboards && visible.length === 0 && (
        <div className="empty">{search.trim() ? '没有匹配的仪表盘' : scope === 'OWNED' ? '还没有仪表盘，点击右上角新建' : '暂无与我共享的仪表盘'}</div>
      )}

      <div className="dash-catalog-grid">
        {visible.map((item) => {
          const badge = dashboardPublicationBadge(item)
          const timeLabel = sort.startsWith('CREATED_AT') ? '创建于' : '更新于'
          const timeValue = sort.startsWith('CREATED_AT') ? item.gmtCreate : item.gmtModified
          return (
            <article key={item.dashboardId} className="dash-catalog-card">
              <button
                type="button"
                className="dash-catalog-main"
                onClick={() => navigate({ name: 'dashboards', dashboardId: item.dashboardId })}
              >
                <div className="dash-catalog-top">
                  <div className="dash-catalog-titles">
                    <h3 className="dash-catalog-title">{item.title || item.name}</h3>
                    <p className="dash-catalog-desc">{item.description || '暂无描述'}</p>
                  </div>
                  <div className="dash-catalog-badges">
                    <span className={`dash-status-badge dash-status-${badge.tone}`}>{badge.label}</span>
                  </div>
                </div>
              </button>
              <div className="dash-catalog-footer">
                <span>{timeLabel} {formatDashboardTime(timeValue)} · v{item.latestVersion}</span>
                {item.permission === 'OWNER' && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`删除仪表盘 ${item.title || item.name}`}
                    onClick={() => setPendingDelete(item)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>

      {creating && (
        <DashboardTemplateDialog
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false)
            navigate({ name: 'dashboards', dashboardId: id })
          }}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          title="删除仪表盘"
          message={`确定删除“${pendingDelete.title || pendingDelete.name}”吗？删除后无法恢复。`}
          confirmLabel="删除"
          onCancel={() => setPendingDelete(undefined)}
          onConfirm={async () => {
            await deleteDashboard(pendingDelete.dashboardId, pendingDelete.revision)
            setPendingDelete(undefined)
            await refresh()
          }}
        />
      )}
    </ManagementShell>
  )
}
