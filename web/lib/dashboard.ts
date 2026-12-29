// Typed client for the 13 @visibility("Public") Ada Dashboard OpenAPIs (Ada/2026-07-01).
import { callAda } from './api.ts'
import { asArray, asObject, asObjects, asOptionalNumber, asText, pageToken, type Json } from './wire.ts'

export type DashboardPermission = 'OWNER' | 'EDIT' | 'READ'
export type DashboardSortBy = 'UPDATED_AT' | 'CREATED_AT'
export type DashboardSortOrder = 'DESC' | 'ASC'

export interface DashboardSummary {
  dashboardId: string
  name: string
  title: string
  description: string
  latestVersion: string
  publishedVersion: string | null
  permission: DashboardPermission
  revision: string
  gmtCreate: number
  gmtModified: number
}

export interface DashboardFilterOption {
  label: string
  value: string
}

export interface DashboardFilterDef {
  filterId: string
  label: string
  kind: 'SINGLE_SELECT' | 'DATE_RANGE'
  defaultValue: string
  options: DashboardFilterOption[]
}

export interface DashboardQueryInfo {
  queryId: string
  title: string
  connectorId: string
  dialect: string
  sql: string
  visualization: 'kpi' | 'trend' | 'bar' | 'table' | 'auto'
  pinnedExecutionId: string | null
  pinnedFinishedAt: number | null
}

export interface DashboardDetail {
  dashboard: DashboardSummary
  version: string
  permission: DashboardPermission
  viewMode: string
  refreshPolicy: string
  refreshIntervalSeconds: number
  timeZone: string
  themeId: string
  colorMode: 'LIGHT' | 'DARK'
  insightMarkdown: string
  filters: DashboardFilterDef[]
  filterValues: Record<string, string>
  queries: DashboardQueryInfo[]
  hasUnpublishedChanges: boolean
  publishedVersion: string | null
  commitMessage: string
  changeOrigin: string
  restoredFromVersion: string | null
  source?: Json
  gmtCreate: number
}

export interface DashboardVersionItem {
  version: string
  restoredFromVersion: string | null
  gmtCreate: number
  commitMessage: string
  changeOrigin: string
}

export interface DashboardExecutionReceipt {
  queryId: string
  executionId: string
  status: string
}

export interface DashboardExecutionInfo {
  executionId: string
  queryId: string
  version: string
  status: string
  autoPinStatus: string
  finishedAt: number | null
  error?: Json | null
}

export interface DashboardColumn {
  name: string
  type: string
  nullable: boolean
}

export interface DashboardResult {
  columns: DashboardColumn[]
  rows: (string | number | null)[][]
  totalCount: number
}

function parseJsonOr<T>(raw: unknown, fallback: T): T {
  if (raw !== null && raw !== undefined && typeof raw !== 'string') return raw as T
  if (typeof raw !== 'string' || !raw.trim()) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function normalizeSummary(raw: Json): DashboardSummary {
  const perm = asText(raw.Permission ?? raw.permission)
  const pub = raw.PublishedVersion ?? raw.publishedVersion
  return {
    dashboardId: asText(raw.DashboardId ?? raw.dashboardId),
    name: asText(raw.Name ?? raw.name),
    title: asText(raw.Title ?? raw.title),
    description: asText(raw.Description ?? raw.description),
    latestVersion: asText(raw.LatestVersion ?? raw.latestVersion) || '1',
    publishedVersion: typeof pub === 'string' && pub.trim() ? pub : null,
    permission: perm === 'READ' || perm === 'EDIT' ? perm : 'OWNER',
    revision: asText(raw.Revision ?? raw.revision),
    gmtCreate: asOptionalNumber(raw.GmtCreate ?? raw.gmtCreate) ?? 0,
    gmtModified: asOptionalNumber(raw.GmtModified ?? raw.gmtModified) ?? 0,
  }
}

export async function listAllDashboards(options: {
  keyword?: string
  sortBy?: DashboardSortBy
  sortOrder?: DashboardSortOrder
} = {}): Promise<DashboardSummary[]> {
  const items: DashboardSummary[] = []
  let token: string | undefined
  for (let page = 0; page < 20; page += 1) {
    const response = await callAda('ListDashboards', {
      MaxResults: 100,
      ...(options.keyword?.trim() ? { Keyword: options.keyword.trim() } : {}),
      ...(options.sortBy ? { SortBy: options.sortBy } : {}),
      ...(options.sortOrder ? { SortOrder: options.sortOrder } : {}),
      ...(token ? { NextToken: token } : {}),
    })
    items.push(...asObjects(response.Dashboards).map(normalizeSummary).filter((d) => d.dashboardId))
    token = pageToken(response.NextToken)
    if (!token) break
  }
  return items
}

export async function getDashboard(input: {
  dashboardId: string
  version?: string
  includeContent?: boolean
}): Promise<DashboardDetail> {
  const res = await callAda('GetDashboard', {
    DashboardId: input.dashboardId,
    ...(input.version ? { DashboardVersion: input.version } : {}),
    IncludeContent: input.includeContent ?? true,
  })
  const dashboard = normalizeSummary(asObject(res.Dashboard))
  const content = parseJsonOr<Json>(res.Content, {})
  const design = asObject(content.design)
  const rawFiltersVal = parseJsonOr<unknown>(res.Filters, [])
  const fallbackFiltersVal = rawFiltersVal && typeof rawFiltersVal === 'object'
    ? (Array.isArray(rawFiltersVal) ? rawFiltersVal : Object.keys(rawFiltersVal).length > 0 ? rawFiltersVal : content.filters)
    : content.filters
  const rawFilterEntries: unknown[] = Array.isArray(fallbackFiltersVal)
    ? fallbackFiltersVal
    : fallbackFiltersVal && typeof fallbackFiltersVal === 'object'
      ? Object.entries(fallbackFiltersVal as Record<string, unknown>).map(([key, value]) => ({
          filterId: key,
          ...asObject(value),
        }))
      : []
  const parsedInsights = parseJsonOr<unknown>(res.InsightSlots, [])
  const rawInsights = Array.isArray(parsedInsights) ? (parsedInsights as Json[]) : []
  const insightMarkdown = asText(content.insightMarkdown) || asText(rawInsights[0]?.markdown)
  const rawFilterValues = parseJsonOr<Record<string, unknown>>(res.FilterValues, {})
  const filterValues: Record<string, string> = {}
  for (const [key, value] of Object.entries(rawFilterValues)) {
    if (typeof value === 'string') filterValues[key] = value
  }
  const filters: DashboardFilterDef[] = rawFilterEntries
    .map((item) => {
      const f = asObject(item)
      const optionsObj = asObject(f.options)
      const rawOptions = Array.isArray(f.options)
        ? f.options
        : optionsObj.kind === 'STATIC'
          ? asArray(optionsObj.values)
          : []
      const options = rawOptions
        .map((opt) => {
          const o = asObject(opt)
          const rawVal = o.value
          const value = typeof rawVal === 'number' ? String(rawVal) : asText(rawVal)
          return { label: asText(o.label) || value, value }
        })
        .filter((o) => o.value)
      const kindRaw = asText(f.kind ?? f.type)
      const rawDefault = f.defaultValue
      const defaultObj = asObject(rawDefault)
      const defaultValue = typeof rawDefault === 'string'
        ? rawDefault
        : typeof rawDefault === 'number'
          ? String(rawDefault)
          : asText(defaultObj.value)
      return {
        filterId: asText(f.filterId),
        label: asText(f.label) || asText(f.filterId),
        kind: (kindRaw === 'DATE_RANGE' ? 'DATE_RANGE' : 'SINGLE_SELECT') as DashboardFilterDef['kind'],
        defaultValue,
        options,
      }
    })
    .filter((f) => f.filterId)

  const queries: DashboardQueryInfo[] = asObjects(res.Queries).map((q) => {
    const rawViz = asText(q.Visualization ?? q.visualization)
    const viz: DashboardQueryInfo['visualization'] =
      rawViz === 'kpi' || rawViz === 'trend' || rawViz === 'bar' || rawViz === 'table' ? rawViz : 'auto'
    const pinId = q.PinnedExecutionId ?? q.pinnedExecutionId
    const pinAt = asOptionalNumber(q.PinnedFinishedAt ?? q.pinnedFinishedAt)
    return {
      queryId: asText(q.QueryId ?? q.queryId),
      title: asText(q.Title ?? q.title) || asText(q.QueryId ?? q.queryId),
      connectorId: asText(q.ConnectorId ?? q.connectorId),
      dialect: asText(q.Dialect ?? q.dialect),
      sql: asText(q.Sql ?? q.sql),
      visualization: viz,
      pinnedExecutionId: typeof pinId === 'string' && pinId ? pinId : null,
      pinnedFinishedAt: pinAt ?? null,
    }
  })

  const rawSource = res.Source !== undefined ? parseJsonOr<Json | undefined>(res.Source, undefined) : undefined
  const perm = asText(res.Permission)
  const pub = res.PublishedVersion
  const restored = res.RestoredFromVersion
  return {
    dashboard,
    version: asText(res.Version) || dashboard.latestVersion,
    permission: perm === 'READ' || perm === 'EDIT' ? perm : dashboard.permission,
    viewMode: asText(res.ViewMode) || 'SNAPSHOT',
    refreshPolicy: asText(res.RefreshPolicy) || 'ON_OPEN',
    refreshIntervalSeconds: asOptionalNumber(res.RefreshIntervalSeconds) ?? 300,
    timeZone: asText(res.TimeZone) || 'Asia/Shanghai',
    themeId: asText(design.themeId) || 'operating-ledger',
    colorMode: design.colorMode === 'DARK' ? 'DARK' : 'LIGHT',
    insightMarkdown,
    filters,
    filterValues,
    queries,
    hasUnpublishedChanges: res.HasUnpublishedChanges === true,
    publishedVersion: typeof pub === 'string' && pub.trim() ? pub : null,
    commitMessage: asText(res.CommitMessage),
    changeOrigin: asText(res.ChangeOrigin) || 'MANUAL',
    restoredFromVersion: typeof restored === 'string' && restored.trim() ? restored : null,
    ...(rawSource ? { source: rawSource } : {}),
    gmtCreate: asOptionalNumber(res.GmtCreate) ?? dashboard.gmtModified,
  }
}

export async function createDashboard(input: {
  title: string
  description?: string
  name?: string
  source: Json
  commitMessage?: string
}): Promise<{ dashboard: DashboardSummary; version: string }> {
  const res = await callAda('CreateDashboard', {
    Title: input.title,
    ...(input.name ? { Name: input.name } : {}),
    ...(input.description ? { Description: input.description } : {}),
    ...(input.commitMessage ? { CommitMessage: input.commitMessage } : {}),
    Source: JSON.stringify(input.source),
  })
  return {
    dashboard: normalizeSummary(asObject(res.Dashboard)),
    version: asText(res.Version) || '1',
  }
}

export async function updateDashboard(input: {
  dashboardId: string
  expectedRevision: string
  title?: string
  description?: string
  source?: Json
  patch?: Json
  filterValues?: Record<string, string>
  commitMessage?: string
}): Promise<{ dashboard: DashboardSummary; version: string; revision: string }> {
  const res = await callAda('UpdateDashboard', {
    DashboardId: input.dashboardId,
    ExpectedRevision: input.expectedRevision,
    ...(input.title !== undefined ? { Title: input.title } : {}),
    ...(input.description !== undefined ? { Description: input.description } : {}),
    ...(input.source ? { Source: JSON.stringify(input.source) } : {}),
    ...(input.patch ? { Patch: JSON.stringify(input.patch) } : {}),
    ...(input.filterValues ? { FilterValues: JSON.stringify(input.filterValues) } : {}),
    ...(input.commitMessage ? { CommitMessage: input.commitMessage } : {}),
  })
  const dashboard = normalizeSummary(asObject(res.Dashboard))
  return {
    dashboard,
    version: asText(res.Version) || dashboard.latestVersion,
    revision: asText(res.Revision) || dashboard.revision,
  }
}

export async function deleteDashboard(dashboardId: string, expectedRevision: string): Promise<void> {
  await callAda('DeleteDashboard', { DashboardId: dashboardId, ExpectedRevision: expectedRevision })
}

export async function createDashboardSourceUpload(sizeBytes: number): Promise<{ uploadId: string; uploadUrl: string; expiresAt: number }> {
  const res = await callAda('CreateDashboardSourceUpload', { SizeBytes: sizeBytes, Endpoint: 'PUBLIC' })
  return {
    uploadId: asText(res.UploadId),
    uploadUrl: asText(res.UploadUrl),
    expiresAt: asOptionalNumber(res.ExpiresAt) ?? 0,
  }
}

export async function listDashboardVersions(dashboardId: string): Promise<DashboardVersionItem[]> {
  const res = await callAda('ListDashboardVersions', { DashboardId: dashboardId, MaxResults: 50 })
  return asObjects(res.Versions).map((v) => {
    const restored = v.RestoredFromVersion ?? v.restoredFromVersion
    return {
      version: asText(v.Version ?? v.version),
      restoredFromVersion: typeof restored === 'string' && restored.trim() ? restored : null,
      gmtCreate: asOptionalNumber(v.GmtCreate ?? v.gmtCreate) ?? 0,
      commitMessage: asText(v.CommitMessage ?? v.commitMessage),
      changeOrigin: asText(v.ChangeOrigin ?? v.changeOrigin) || 'MANUAL',
    }
  })
}

export async function publishDashboardVersion(dashboardId: string, dashboardVersion: string, expectedRevision: string): Promise<string> {
  const res = await callAda('PublishDashboardVersion', {
    DashboardId: dashboardId,
    DashboardVersion: dashboardVersion,
    ExpectedRevision: expectedRevision,
  })
  return asText(res.Revision)
}

export async function restoreDashboardVersion(dashboardId: string, dashboardVersion: string, expectedRevision: string): Promise<{ version: string; revision: string }> {
  const res = await callAda('RestoreDashboardVersion', {
    DashboardId: dashboardId,
    DashboardVersion: dashboardVersion,
    ExpectedRevision: expectedRevision,
  })
  return {
    version: asText(res.Version),
    revision: asText(res.Revision),
  }
}

export async function executeDashboardQueries(input: {
  dashboardId: string
  dashboardVersion?: string
  filterValues?: Record<string, string>
  queryIds?: string[]
  reuseSucceededResults?: boolean
  autoPin?: boolean
}): Promise<DashboardExecutionReceipt[]> {
  const res = await callAda('ExecuteDashboardQueries', {
    DashboardId: input.dashboardId,
    ...(input.dashboardVersion ? { DashboardVersion: input.dashboardVersion } : {}),
    ...(input.filterValues ? { FilterValues: JSON.stringify(input.filterValues) } : {}),
    ...(input.queryIds?.length ? { QueryIds: JSON.stringify(input.queryIds) } : {}),
    ...(input.reuseSucceededResults !== undefined ? { ReuseSucceededResults: input.reuseSucceededResults } : {}),
    ...(input.autoPin !== undefined ? { AutoPin: input.autoPin } : {}),
  })
  return asObjects(res.Executions).map((item) => ({
    queryId: asText(item.QueryId ?? item.queryId),
    executionId: asText(item.ExecutionId ?? item.executionId),
    status: asText(item.Status ?? item.status),
  }))
}

export async function getDashboardExecution(dashboardId: string, executionId: string): Promise<DashboardExecutionInfo> {
  const res = await callAda('GetDashboardExecution', { DashboardId: dashboardId, ExecutionId: executionId })
  return {
    executionId: asText(res.ExecutionId),
    queryId: asText(res.QueryId),
    version: asText(res.Version),
    status: asText(res.Status),
    autoPinStatus: asText(res.AutoPinStatus),
    finishedAt: asOptionalNumber(res.FinishedAt) ?? null,
    error: res.Error && typeof res.Error === 'object' ? (res.Error as Json) : null,
  }
}

export async function getDashboardExecutionResult(dashboardId: string, executionId: string): Promise<DashboardResult> {
  const res = await callAda('GetDashboardExecutionResult', {
    DashboardId: dashboardId,
    ExecutionId: executionId,
    MaxResults: 100,
  })
  const parsedCols = parseJsonOr<unknown>(res.Columns, [])
  const columns = asObjects(parsedCols).map((c) => ({
    name: asText(c.Name ?? c.name),
    type: asText(c.Type ?? c.type),
    nullable: (c.Nullable ?? c.nullable) === true,
  }))
  const parsedRows = parseJsonOr<unknown>(res.Rows, [])
  const rawRows = Array.isArray(parsedRows) ? parsedRows : []
  const rows = rawRows.map((row) =>
    Array.isArray(row)
      ? row.map((cell) =>
          typeof cell === 'string' || typeof cell === 'number'
            ? cell
            : typeof cell === 'boolean'
              ? String(cell)
              : null,
        )
      : [],
  )
  return {
    columns,
    rows,
    totalCount: asOptionalNumber(res.TotalCount) ?? rows.length,
  }
}

export async function cancelDashboardExecution(dashboardId: string, executionId: string): Promise<string> {
  const res = await callAda('CancelDashboardExecution', { DashboardId: dashboardId, ExecutionId: executionId })
  return asText(res.Status)
}
