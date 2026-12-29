// Interactive Dashboard Workspace for #/dashboards/<dashboardId> backed by all 13 Public Dashboard OpenAPIs.
import { ArrowLeft, Pencil, RefreshCw, RotateCcw, Save, Square, Trash2, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { errorText } from '../../lib/api.ts'
import {
  cancelDashboardExecution,
  deleteDashboard,
  executeDashboardQueries,
  getDashboard,
  getDashboardExecution,
  getDashboardExecutionResult,
  listDashboardVersions,
  publishDashboardVersion,
  restoreDashboardVersion,
  updateDashboard,
  type DashboardDetail,
  type DashboardResult,
  type DashboardVersionItem,
} from '../../lib/dashboard.ts'
import { dashboardPublicationBadge, formatDashboardTime } from '../../lib/dashboard-model.ts'
import { navigate } from '../../lib/route.ts'
import { ConfirmDialog, ErrorBanner, Field, Spinner } from '../ui.tsx'
import { DashboardCanvas } from './DashboardCanvas.tsx'
import { DashboardVersionHistory } from './DashboardVersionHistory.tsx'

export function DashboardWorkspace({ dashboardId }: { dashboardId: string }) {
  const [detail, setDetail] = useState<DashboardDetail | null>(null)
  const [versions, setVersions] = useState<DashboardVersionItem[]>([])
  const [results, setResults] = useState<Record<string, DashboardResult>>({})
  const [filterValues, setFilterValues] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Editable draft fields
  const [draftTitle, setDraftTitle] = useState('')
  const [draftDesc, setDraftDesc] = useState('')
  const [draftInsight, setDraftInsight] = useState('')
  const [draftCommit, setDraftCommit] = useState('')
  const activeExecsRef = useRef<string[]>([])

  const loadResultsFor = useCallback(async (dash: DashboardDetail) => {
    const next: Record<string, DashboardResult> = {}
    await Promise.all(
      dash.queries.map(async (q) => {
        if (!q.pinnedExecutionId) return
        try {
          next[q.queryId] = await getDashboardExecutionResult(dash.dashboard.dashboardId, q.pinnedExecutionId)
        } catch {
          // Missing pinned execution leaves card ready for manual refresh.
        }
      }),
    )
    setResults(next)
  }, [])

  const loadDashboard = useCallback(async (version?: string) => {
    setLoading(true)
    setError('')
    try {
      const data = await getDashboard({ dashboardId, includeContent: true, ...(version ? { version } : {}) })
      setDetail(data)
      setFilterValues(data.filterValues)
      setDraftTitle(data.dashboard.title)
      setDraftDesc(data.dashboard.description)
      setDraftInsight(data.insightMarkdown)
      setDraftCommit('')
      await loadResultsFor(data)
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setLoading(false)
    }
  }, [dashboardId, loadResultsFor])

  const loadVersions = useCallback(async () => {
    try {
      setVersions(await listDashboardVersions(dashboardId))
    } catch {
      // Version list failure is non-fatal on initial view.
    }
  }, [dashboardId])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  useEffect(() => {
    if (detail && detail.permission !== 'READ') {
      void loadVersions()
    } else {
      setVersions([])
    }
  }, [detail?.dashboard.dashboardId, detail?.permission, loadVersions])

  const executeQueries = useCallback(async (overrideFilters?: Record<string, string>) => {
    if (!detail) return
    setRunning(true)
    setError('')
    setNotice('')
    try {
      const fv = overrideFilters ?? filterValues
      const receipts = await executeDashboardQueries({
        dashboardId: detail.dashboard.dashboardId,
        dashboardVersion: detail.version,
        filterValues: fv,
      })
      activeExecsRef.current = receipts.map((r) => r.executionId)
      const nextResults: Record<string, DashboardResult> = { ...results }
      for (const receipt of receipts) {
        let status = await getDashboardExecution(detail.dashboard.dashboardId, receipt.executionId)
        for (let attempt = 0; attempt < 12; attempt += 1) {
          if (activeExecsRef.current.length === 0) break
          if (status.status !== 'QUEUED' && status.status !== 'RUNNING') break
          await new Promise((resolve) => setTimeout(resolve, 700))
          if (activeExecsRef.current.length === 0) break
          status = await getDashboardExecution(detail.dashboard.dashboardId, receipt.executionId)
        }
        if (status.status === 'SUCCEEDED') {
          nextResults[receipt.queryId] = await getDashboardExecutionResult(detail.dashboard.dashboardId, receipt.executionId)
        }
      }
      setResults(nextResults)
      setNotice(`已执行 ${receipts.length} 个查询并刷新视图。`)
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      activeExecsRef.current = []
      setRunning(false)
    }
  }, [detail, filterValues, results])

  async function cancelActive(): Promise<void> {
    if (!detail || activeExecsRef.current.length === 0) return
    await Promise.all(
      activeExecsRef.current.map((id) => cancelDashboardExecution(detail.dashboard.dashboardId, id).catch(() => undefined)),
    )
    activeExecsRef.current = []
    setRunning(false)
    setNotice('已发送取消请求。')
  }

  async function saveDraft(): Promise<void> {
    if (!detail) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const sourceObj = (detail.source ?? { schemaVersion: 2, descriptor: {} }) as Record<string, unknown>
      const isLiveHtmlSource = typeof sourceObj.html === 'string' && sourceObj.html.trim().length > 0
      const desc = (sourceObj.descriptor ?? {}) as Record<string, unknown>
      const meta = (desc.metadata ?? {}) as Record<string, unknown>
      const nextTitle = draftTitle.trim() || detail.dashboard.title
      const nextDesc = draftDesc.trim()
      const commitMessage = draftCommit.trim()
      const updated = isLiveHtmlSource
        ? await updateDashboard({
            dashboardId: detail.dashboard.dashboardId,
            expectedRevision: detail.dashboard.revision,
            title: nextTitle,
            description: nextDesc,
            patch: { meta: { timeZone: detail.timeZone, viewMode: detail.viewMode.toLowerCase() } },
            ...(Object.keys(filterValues).length > 0 ? { filterValues } : {}),
            ...(commitMessage ? { commitMessage } : {}),
          })
        : await updateDashboard({
            dashboardId: detail.dashboard.dashboardId,
            expectedRevision: detail.dashboard.revision,
            title: nextTitle,
            description: nextDesc,
            source: {
              ...sourceObj,
              schemaVersion: 2,
              changeOrigin: 'MANUAL',
              descriptor: {
                ...desc,
                metadata: { ...meta, title: nextTitle, description: nextDesc },
                insightMarkdown: draftInsight,
              },
            },
            ...(Object.keys(filterValues).length > 0 ? { filterValues } : {}),
            commitMessage: commitMessage || '更新仪表盘配置与洞察',
          })
      setEditing(false)
      setNotice(`已保存新草稿 v${updated.version}。`)
      await loadDashboard(updated.version)
      await loadVersions()
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setSaving(false)
    }
  }

  async function publish(): Promise<void> {
    if (!detail) return
    setPublishing(true)
    setError('')
    setNotice('')
    try {
      await publishDashboardVersion(detail.dashboard.dashboardId, detail.version, detail.dashboard.revision)
      setNotice(`已发布版本 v${detail.version}。`)
      await loadDashboard(detail.version)
      await loadVersions()
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setPublishing(false)
    }
  }

  async function restore(version: string): Promise<void> {
    if (!detail) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const restored = await restoreDashboardVersion(detail.dashboard.dashboardId, version, detail.dashboard.revision)
      setNotice(`已从 v${version} 还原为新草稿 v${restored.version}。`)
      await loadDashboard(restored.version)
      await loadVersions()
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setSaving(false)
    }
  }

  if (loading && !detail) return <div className="page"><div className="page-loading"><Spinner /></div></div>
  if (!detail) {
    return (
      <div className="page">
        <button type="button" className="button button-small" onClick={() => navigate({ name: 'dashboards' })}>
          <ArrowLeft size={14} />返回仪表盘列表
        </button>
        <div style={{ marginTop: 16 }}><ErrorBanner message={error || '未找到仪表盘'} /></div>
      </div>
    )
  }

  const editable = detail.permission === 'OWNER' || detail.permission === 'EDIT'
  const viewingOldVersion = editable && detail.version !== detail.dashboard.latestVersion
  const pubBadge = dashboardPublicationBadge({
    permission: detail.permission,
    latestVersion: detail.dashboard.latestVersion,
    publishedVersion: detail.dashboard.publishedVersion,
  })
  const isDark = detail.colorMode === 'DARK'
  const isLiveHtmlSource = typeof detail.source?.html === 'string' && detail.source.html.trim().length > 0

  return (
    <div className="dash-workspace">
      <header className="dash-ws-header">
        <div className="dash-ws-left">
          <button
            type="button"
            className="button button-small"
            aria-label="返回仪表盘列表"
            onClick={() => navigate({ name: 'dashboards' })}
          >
            <ArrowLeft size={14} />
          </button>
          <div className="dash-ws-titles">
            <div className="dash-ws-title-row">
              <h1 className="dash-ws-title">{detail.dashboard.title}</h1>
              <span className={`dash-status-badge dash-status-${pubBadge.tone}`}>{pubBadge.label}</span>
              {viewingOldVersion && <span className="dash-status-badge dash-status-draft">预览历史 v{detail.version}</span>}
            </div>
            <div className="dash-ws-meta">
              <span>{detail.viewMode}</span>
              <span>·</span>
              <span>更新于 {formatDashboardTime(detail.dashboard.gmtModified)}</span>
              {detail.publishedVersion && <span>· 已发布 v{detail.publishedVersion}</span>}
            </div>
          </div>
        </div>

        <div className="dash-ws-actions">
          {editable && (
            <DashboardVersionHistory
              versions={versions}
              currentVersion={detail.version}
              latestVersion={detail.dashboard.latestVersion}
              publishedVersion={detail.dashboard.publishedVersion}
              onOpen={() => void loadVersions()}
              onSelectVersion={(v) => void loadDashboard(v)}
            />
          )}
          {editable && viewingOldVersion && (
            <button type="button" className="button button-small" disabled={saving} onClick={() => void restore(detail.version)}>
              <RotateCcw size={14} />还原此版本
            </button>
          )}
          {running ? (
            <button type="button" className="button button-small" onClick={() => void cancelActive()}>
              <Square size={12} fill="currentColor" />取消执行
            </button>
          ) : detail.queries.length > 0 ? (
            <button type="button" className="button button-small" onClick={() => void executeQueries()}>
              <RefreshCw size={14} />刷新数据
            </button>
          ) : null}
          {editable && !viewingOldVersion && (
            <>
              <button type="button" className="button button-small" onClick={() => setEditing((prev) => !prev)}>
                <Pencil size={14} />{editing ? '收起编辑' : '编辑'}
              </button>
              <button
                type="button"
                className="button button-small button-primary"
                disabled={publishing || detail.publishedVersion === detail.version}
                onClick={() => void publish()}
              >
                {publishing ? <Spinner size="sm" /> : <Upload size={14} />}
                {detail.publishedVersion === detail.version ? '已发布' : '发布版本'}
              </button>
            </>
          )}
          {detail.permission === 'OWNER' && (
            <button type="button" className="button button-small button-danger-quiet" aria-label="删除仪表盘" onClick={() => setDeleting(true)}>
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </header>

      <div className="dash-ws-body">
        <div className={`dash-ws-main${isDark ? ' theme-dark' : ''}`}>
          {error && <ErrorBanner message={error} />}
          {notice && <div className="banner banner-success" role="status">{notice}</div>}

          {detail.filters.length > 0 && (
            <div className="dash-filter-bar" aria-label="筛选条件">
              {detail.filters.map((filter) => (
                <label key={filter.filterId} className="dash-filter-item">
                  <span>{filter.label}</span>
                  <select
                    value={filterValues[filter.filterId] ?? filter.defaultValue}
                    onChange={(event) => {
                      const next = { ...filterValues, [filter.filterId]: event.target.value }
                      setFilterValues(next)
                      void executeQueries(next)
                    }}
                  >
                    {filter.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}

          <DashboardCanvas
            queries={detail.queries}
            results={results}
            insightMarkdown={editing ? draftInsight : detail.insightMarkdown}
          />
        </div>

        {editing && (
          <aside className="dash-inspector" aria-label="编辑仪表盘">
            <h3>编辑仪表盘</h3>
            <Field label="标题">
              <input className="input" value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
            </Field>
            <Field label="描述">
              <input className="input" value={draftDesc} onChange={(e) => setDraftDesc(e.target.value)} />
            </Field>
            {(!isLiveHtmlSource || detail.insightMarkdown.trim().length > 0) && (
              <Field label="AI 洞察摘要（Markdown）">
                <textarea className="input textarea textarea-code" rows={7} value={draftInsight} onChange={(e) => setDraftInsight(e.target.value)} />
              </Field>
            )}
            <Field label="变更说明">
              <input className="input" placeholder="例如：更新渠道归因洞察" value={draftCommit} onChange={(e) => setDraftCommit(e.target.value)} />
            </Field>
            <div className="dash-inspector-actions">
              <button type="button" className="button button-small" onClick={() => setEditing(false)}>取消</button>
              <button type="button" className="button button-small button-primary" disabled={saving} onClick={() => void saveDraft()}>
                {saving ? <Spinner size="sm" /> : <Save size={14} />}保存为新草稿
              </button>
            </div>
          </aside>
        )}
      </div>

      {deleting && (
        <ConfirmDialog
          title="删除仪表盘"
          message={`确定删除“${detail.dashboard.title}”吗？删除后将无法恢复。`}
          confirmLabel="删除"
          onCancel={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteDashboard(detail.dashboard.dashboardId, detail.dashboard.revision)
            navigate({ name: 'dashboards' })
          }}
        />
      )}
    </div>
  )
}
