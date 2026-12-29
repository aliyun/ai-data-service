// Local mock implementation of the 13 @visibility("Public") Ada Dashboard OpenAPIs (Ada/2026-07-01).
// Wire shapes follow Ada/2026-07-01 Public Dashboard OpenAPI: cursor pagination, ExpectedRevision optimistic locking,
// READ-only guards for shared dashboards, version history, and async/reused query execution.
import { randomBytes, randomUUID } from 'node:crypto'

type Json = Record<string, unknown>

export class DashboardMockError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const DASHBOARD_ACTIONS = new Set([
  'ListDashboards',
  'GetDashboard',
  'CreateDashboard',
  'UpdateDashboard',
  'DeleteDashboard',
  'CreateDashboardSourceUpload',
  'ListDashboardVersions',
  'PublishDashboardVersion',
  'RestoreDashboardVersion',
  'ExecuteDashboardQueries',
  'GetDashboardExecution',
  'GetDashboardExecutionResult',
  'CancelDashboardExecution',
])

type DashboardPermission = 'OWNER' | 'EDIT' | 'READ'
type DashboardThemeId =
  | 'operating-ledger'
  | 'pop-collage'
  | 'prism-product'
  | 'night-signal'
  | 'editorial-ledger'
  | 'domain-atelier'
  | 'command-screen'

interface DashboardFilterOption {
  label: string
  value: string
}

interface DashboardFilterDef {
  filterId: string
  label: string
  kind: 'SINGLE_SELECT' | 'DATE_RANGE'
  defaultValue: string
  options: DashboardFilterOption[]
}

interface DashboardQueryDef {
  queryId: string
  title: string
  connectorId: string
  dialect: string
  sql: string
  visualization: 'kpi' | 'trend' | 'bar' | 'table'
  pinnedExecutionId: string | null
  pinnedFinishedAt: number | null
}

interface DashboardColumn {
  Name: string
  Type: 'STRING' | 'INTEGER' | 'DECIMAL' | 'DATE'
  Nullable: boolean
}

interface DashboardVersionRecord {
  version: string
  title: string
  description: string
  themeId: DashboardThemeId
  colorMode: 'LIGHT' | 'DARK'
  viewMode: 'SNAPSHOT' | 'LIVE'
  refreshPolicy: 'INTERVAL' | 'ON_OPEN' | 'MANUAL'
  refreshIntervalSeconds: number
  timeZone: string
  insightMarkdown: string
  filters: DashboardFilterDef[]
  filterValues: Record<string, string>
  queries: DashboardQueryDef[]
  source: Json
  commitMessage: string
  changeOrigin: 'MANUAL' | 'AI'
  restoredFromVersion: string | null
  gmtCreate: number
}

interface DashboardRecord {
  dashboardId: string
  name: string
  title: string
  description: string
  permission: DashboardPermission
  latestVersion: string
  publishedVersion: string | null
  revision: string
  gmtCreate: number
  gmtModified: number
  versions: DashboardVersionRecord[]
}

interface ExecutionRecord {
  executionId: string
  dashboardId: string
  queryId: string
  version: string
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED'
  autoPinStatus: 'NONE' | 'PINNED' | 'SKIPPED'
  columns: DashboardColumn[]
  rows: (string | number | null)[][]
  gmtCreate: number
  finishedAt: number | null
  deadlineAt: number
  error: Json | null
}

function requestId(): string {
  return randomUUID().toUpperCase()
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function parseJsonObject(raw: unknown): Json | undefined {
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) return raw as Json
  if (typeof raw !== 'string' || !raw.trim()) return undefined
  try {
    const parsed = JSON.parse(raw) as unknown
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Json) : undefined
  } catch {
    return undefined
  }
}

function parseStringArray(raw: unknown): string[] | undefined {
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string')
  if (typeof raw !== 'string' || !raw.trim()) return undefined
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : undefined
  } catch {
    return undefined
  }
}

function rangeFactor(dateRange: string | undefined): number {
  if (dateRange === '7d') return 0.25
  if (dateRange === '90d') return 2.85
  return 1
}

function channelFactor(channel: string | undefined): number {
  if (channel === 'APP') return 0.48
  if (channel === 'MINI') return 0.31
  if (channel === 'B2B') return 0.21
  return 1
}

function segmentFactor(segment: string | undefined): number {
  if (segment === 'NEW') return 0.42
  if (segment === 'VIP') return 0.28
  if (segment === 'ACTIVE') return 0.56
  return 1
}

function round(n: number, digits = 0): number {
  const m = 10 ** digits
  return Math.round(n * m) / m
}

function buildQueryDataset(
  dashboardId: string,
  queryId: string,
  filterValues: Record<string, string>,
): { columns: DashboardColumn[]; rows: (string | number | null)[][] } {
  const rf = rangeFactor(filterValues.date_range)
  const cf = channelFactor(filterValues.channel)
  const sf = segmentFactor(filterValues.segment)
  const days = filterValues.date_range === '7d' ? 7 : filterValues.date_range === '90d' ? 12 : 10

  if (dashboardId === 'dash_trade_overview') {
    if (queryId === 'kpi_summary') {
      const gmv = round(1862300 * rf * cf)
      const orders = round(12408 * rf * cf)
      const aov = orders > 0 ? round(gmv / orders, 1) : 0
      const conv = round(3.6 + (filterValues.channel === 'APP' ? 0.8 : filterValues.channel === 'MINI' ? 0.3 : 0), 2)
      return {
        columns: [
          { Name: 'metric', Type: 'STRING', Nullable: false },
          { Name: 'value', Type: 'DECIMAL', Nullable: false },
          { Name: 'delta', Type: 'STRING', Nullable: false },
          { Name: 'unit', Type: 'STRING', Nullable: true },
        ],
        rows: [
          ['总成交额 (GMV)', gmv, filterValues.date_range === '7d' ? '+11.4%' : '+8.9%', 'CNY'],
          ['有效订单量', orders, filterValues.date_range === '7d' ? '+7.8%' : '+6.2%', '单'],
          ['客单价 (AOV)', aov, '+2.5%', 'CNY'],
          ['支付转化率', conv, '+0.4pp', '%'],
        ],
      }
    }
    if (queryId === 'daily_gmv_trend') {
      const rows: (string | number)[][] = []
      const baseDate = Date.now() - days * 86_400_000
      for (let i = 0; i < days; i += 1) {
        const dt = new Date(baseDate + i * 86_400_000)
        const label = `${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
        const wave = 1 + 0.18 * Math.sin(i * 1.1) + (i % 7 >= 5 ? 0.2 : 0)
        rows.push([
          label,
          round((1860000 / days) * rf * cf * wave),
          round((12400 / days) * rf * cf * wave),
        ])
      }
      return {
        columns: [
          { Name: 'dt', Type: 'DATE', Nullable: false },
          { Name: 'gmv', Type: 'DECIMAL', Nullable: false },
          { Name: 'orders', Type: 'INTEGER', Nullable: false },
        ],
        rows,
      }
    }
    if (queryId === 'channel_breakdown') {
      const all: [string, number, number, string][] = [
        ['App 客户端', round(893900 * rf), round(5820 * rf), '48.0%'],
        ['微信小程序', round(577300 * rf), round(4190 * rf), '31.0%'],
        ['企业采购 (B2B)', round(391100 * rf), round(2398 * rf), '21.0%'],
      ]
      const filtered = filterValues.channel === 'APP'
        ? [all[0]!]
        : filterValues.channel === 'MINI'
          ? [all[1]!]
          : filterValues.channel === 'B2B'
            ? [all[2]!]
            : all
      return {
        columns: [
          { Name: 'channel', Type: 'STRING', Nullable: false },
          { Name: 'gmv', Type: 'DECIMAL', Nullable: false },
          { Name: 'orders', Type: 'INTEGER', Nullable: false },
          { Name: 'share', Type: 'STRING', Nullable: false },
        ],
        rows: filtered,
      }
    }
  }

  if (dashboardId === 'dash_user_funnel') {
    if (queryId === 'growth_kpis') {
      return {
        columns: [
          { Name: 'metric', Type: 'STRING', Nullable: false },
          { Name: 'value', Type: 'DECIMAL', Nullable: false },
          { Name: 'delta', Type: 'STRING', Nullable: false },
          { Name: 'unit', Type: 'STRING', Nullable: true },
        ],
        rows: [
          ['活跃访客 (UV)', round(184200 * rf * sf), '+12.1%', '人'],
          ['新增注册用户', round(24860 * rf * sf), '+9.4%', '人'],
          ['首单转化率', round(26.8 + (filterValues.segment === 'VIP' ? 8.2 : 0), 1), '+1.2pp', '%'],
          ['次周留存率', round(43.5 + (filterValues.segment === 'VIP' ? 14.0 : 0), 1), '+2.1pp', '%'],
        ],
      }
    }
    if (queryId === 'funnel_stages') {
      const base = round(184200 * rf * sf)
      return {
        columns: [
          { Name: 'stage', Type: 'STRING', Nullable: false },
          { Name: 'users', Type: 'INTEGER', Nullable: false },
          { Name: 'conversion', Type: 'STRING', Nullable: false },
        ],
        rows: [
          ['1. 访问落地页', base, '100%'],
          ['2. 浏览商品详情', round(base * 0.64), '64.0%'],
          ['3. 加入购物车', round(base * 0.27), '27.0%'],
          ['4. 发起结算', round(base * 0.14), '14.0%'],
          ['5. 支付成功', round(base * 0.068), '6.8%'],
        ],
      }
    }
    if (queryId === 'weekly_retention') {
      return {
        columns: [
          { Name: 'dt', Type: 'DATE', Nullable: false },
          { Name: 'retention_pct', Type: 'DECIMAL', Nullable: false },
          { Name: 'active_users', Type: 'INTEGER', Nullable: false },
        ],
        rows: [
          ['W1', 100, round(24860 * sf)],
          ['W2', round(52.4 + (filterValues.segment === 'VIP' ? 9 : 0), 1), round(13026 * sf)],
          ['W3', round(43.8 + (filterValues.segment === 'VIP' ? 8 : 0), 1), round(10888 * sf)],
          ['W4', round(38.1 + (filterValues.segment === 'VIP' ? 7 : 0), 1), round(9471 * sf)],
          ['W5', round(35.0 + (filterValues.segment === 'VIP' ? 6 : 0), 1), round(8701 * sf)],
          ['W6', round(33.2 + (filterValues.segment === 'VIP' ? 6 : 0), 1), round(8253 * sf)],
        ],
      }
    }
  }

  if (dashboardId === 'dash_ops_sla') {
    if (queryId === 'sla_health') {
      return {
        columns: [
          { Name: 'metric', Type: 'STRING', Nullable: false },
          { Name: 'value', Type: 'DECIMAL', Nullable: false },
          { Name: 'delta', Type: 'STRING', Nullable: false },
          { Name: 'unit', Type: 'STRING', Nullable: true },
        ],
        rows: [
          ['核心任务准点率', 99.42, '+0.18pp', '%'],
          ['当日调度作业数', 1842, '+36', '个'],
          ['延迟告警数', 3, '-2', '次'],
          ['P95 运行耗时', 14.6, '-1.8s', '分'],
        ],
      }
    }
    if (queryId === 'job_latency_top') {
      return {
        columns: [
          { Name: 'job_name', Type: 'STRING', Nullable: false },
          { Name: 'duration_min', Type: 'DECIMAL', Nullable: false },
          { Name: 'sla_target_min', Type: 'DECIMAL', Nullable: false },
          { Name: 'status', Type: 'STRING', Nullable: false },
        ],
        rows: [
          ['dwd_trade_order_di', 28.4, 30.0, '正常'],
          ['dws_member_profile_1d', 22.1, 20.0, '超时'],
          ['ads_finance_close_dm', 19.6, 25.0, '正常'],
          ['dim_product_sku_df', 12.8, 15.0, '正常'],
          ['dwd_click_stream_hi', 11.4, 15.0, '正常'],
        ],
      }
    }
  }

  if (dashboardId === 'dash_finance_close') {
    if (queryId === 'margin_kpis') {
      return {
        columns: [
          { Name: 'metric', Type: 'STRING', Nullable: false },
          { Name: 'value', Type: 'DECIMAL', Nullable: false },
          { Name: 'delta', Type: 'STRING', Nullable: false },
          { Name: 'unit', Type: 'STRING', Nullable: true },
        ],
        rows: [
          ['确认收入', round(1748000 * rf), '+7.4%', 'CNY'],
          ['综合毛利率', 34.8, '+0.9pp', '%'],
          ['退款冲减额', round(31500 * rf), '-4.2%', 'CNY'],
          ['经营净利润', round(342600 * rf), '+10.6%', 'CNY'],
        ],
      }
    }
    if (queryId === 'department_pnl') {
      return {
        columns: [
          { Name: 'department', Type: 'STRING', Nullable: false },
          { Name: 'revenue', Type: 'DECIMAL', Nullable: false },
          { Name: 'gross_profit', Type: 'DECIMAL', Nullable: false },
          { Name: 'margin_pct', Type: 'STRING', Nullable: false },
        ],
        rows: [
          ['零售业务部', round(980000 * rf), round(348880 * rf), '35.6%'],
          ['企业服务部', round(520000 * rf), round(187200 * rf), '36.0%'],
          ['新渠道增长部', round(248000 * rf), round(72168 * rf), '29.1%'],
        ],
      }
    }
  }

  // Fallback generic dataset for newly created custom dashboards.
  return {
    columns: [
      { Name: 'metric', Type: 'STRING', Nullable: false },
      { Name: 'value', Type: 'DECIMAL', Nullable: false },
      { Name: 'delta', Type: 'STRING', Nullable: false },
      { Name: 'unit', Type: 'STRING', Nullable: true },
    ],
    rows: [
      ['核心指标示例', 100, '+0.0%', '项'],
      ['待绑定数据源', 0, '—', '条'],
    ],
  }
}

function makeSourceEnvelope(version: DashboardVersionRecord): Json {
  return {
    schemaVersion: 2,
    changeOrigin: version.changeOrigin,
    descriptor: {
      metadata: {
        title: version.title,
        description: version.description,
        timeZone: version.timeZone,
        viewMode: version.viewMode.toLowerCase(),
      },
      theme: {
        themeId: version.themeId,
        themeVersion: 1,
        colorMode: version.colorMode,
      },
      filters: version.filters,
      queries: version.queries.map((q) => ({
        queryId: q.queryId,
        title: q.title,
        connectorId: q.connectorId,
        dialect: q.dialect,
        sql: q.sql,
        visualization: q.visualization,
      })),
      insightMarkdown: version.insightMarkdown,
    },
  }
}

function buildRenderContent(record: DashboardRecord, version: DashboardVersionRecord): Json {
  return {
    protocolVersion: 1,
    viewMode: version.viewMode.toLowerCase(),
    revisionId: record.revision,
    design: {
      themeId: version.themeId,
      colorMode: version.colorMode,
    },
    insightMarkdown: version.insightMarkdown,
    cards: version.queries.map((q) => ({
      queryId: q.queryId,
      title: q.title,
      visualization: q.visualization,
    })),
  }
}

function parseVersionInput(source: Json | undefined, fallback: { title: string; description: string }): {
  title: string
  description: string
  themeId: DashboardThemeId
  colorMode: 'LIGHT' | 'DARK'
  insightMarkdown: string
  filters: DashboardFilterDef[]
  queries: DashboardQueryDef[]
} {
  const descriptor = (source?.descriptor ?? {}) as Json
  const metadata = (descriptor.metadata ?? {}) as Json
  const theme = (descriptor.theme ?? {}) as Json
  const title = text(metadata.title) || fallback.title
  const description = text(metadata.description) || fallback.description
  const rawTheme = text(theme.themeId)
  const validThemes = new Set<DashboardThemeId>([
    'operating-ledger', 'pop-collage', 'prism-product', 'night-signal',
    'editorial-ledger', 'domain-atelier', 'command-screen',
  ])
  const themeId: DashboardThemeId = validThemes.has(rawTheme as DashboardThemeId)
    ? (rawTheme as DashboardThemeId)
    : 'operating-ledger'
  const colorMode: 'LIGHT' | 'DARK' = theme.colorMode === 'DARK' || themeId === 'night-signal' || themeId === 'command-screen'
    ? 'DARK'
    : 'LIGHT'
  const insightMarkdown = text(descriptor.insightMarkdown)
  const filters = Array.isArray(descriptor.filters) ? (descriptor.filters as DashboardFilterDef[]) : []
  const rawQueries = Array.isArray(descriptor.queries) ? (descriptor.queries as Json[]) : []
  const queries: DashboardQueryDef[] = rawQueries
    .map((q, idx) => ({
      queryId: text(q.queryId) || `query_${idx + 1}`,
      title: text(q.title) || text(q.queryId) || `查询 ${idx + 1}`,
      connectorId: text(q.connectorId) || 'conn_holo_prod',
      dialect: text(q.dialect) || 'postgresql',
      sql: text(q.sql) || 'SELECT 1 AS value;',
      visualization: (['kpi', 'trend', 'bar', 'table'].includes(text(q.visualization))
        ? text(q.visualization)
        : 'table') as DashboardQueryDef['visualization'],
      pinnedExecutionId: null,
      pinnedFinishedAt: null,
    }))
  return { title, description, themeId, colorMode, insightMarkdown, filters, queries }
}

export function createDashboardMock() {
  const dashboards = new Map<string, DashboardRecord>()
  const executions = new Map<string, ExecutionRecord>()
  const uploads = new Map<string, Json>()

  const now = Date.now()
  const day = 86_400_000

  function pinSeedQueries(dashboardId: string, version: DashboardVersionRecord, finishedAt: number): void {
    for (const q of version.queries) {
      const execId = `dqe_${dashboardId}_${version.version}_${q.queryId}`
      const dataset = buildQueryDataset(dashboardId, q.queryId, version.filterValues)
      executions.set(execId, {
        executionId: execId,
        dashboardId,
        queryId: q.queryId,
        version: version.version,
        status: 'SUCCEEDED',
        autoPinStatus: 'PINNED',
        columns: dataset.columns,
        rows: dataset.rows,
        gmtCreate: finishedAt - 1200,
        finishedAt,
        deadlineAt: finishedAt + 60_000,
        error: null,
      })
      q.pinnedExecutionId = execId
      q.pinnedFinishedAt = finishedAt
    }
  }

  function seed(): void {
    // 1. Trade Revenue Overview (OWNER, v3 latest / v2 published -> 有新草稿)
    const tradeFilters: DashboardFilterDef[] = [
      {
        filterId: 'date_range',
        label: '时间范围',
        kind: 'DATE_RANGE',
        defaultValue: '30d',
        options: [
          { label: '近 7 天', value: '7d' },
          { label: '近 30 天', value: '30d' },
          { label: '近 90 天', value: '90d' },
        ],
      },
      {
        filterId: 'channel',
        label: '成交渠道',
        kind: 'SINGLE_SELECT',
        defaultValue: 'ALL',
        options: [
          { label: '全部渠道', value: 'ALL' },
          { label: 'App 客户端', value: 'APP' },
          { label: '微信小程序', value: 'MINI' },
          { label: '企业采购 (B2B)', value: 'B2B' },
        ],
      },
    ]
    const tradeV1: DashboardVersionRecord = {
      version: '1',
      title: '营收与成交总览看板',
      description: '跟踪核心交易渠道的日度成交额、订单量与支付转化率。',
      themeId: 'operating-ledger',
      colorMode: 'LIGHT',
      viewMode: 'SNAPSHOT',
      refreshPolicy: 'ON_OPEN',
      refreshIntervalSeconds: 300,
      timeZone: 'Asia/Shanghai',
      insightMarkdown: '### 初始观察\n\nApp 端贡献近半成交额，建议重点关注周末流量峰值承接。',
      filters: tradeFilters,
      filterValues: { date_range: '30d', channel: 'ALL' },
      queries: [
        { queryId: 'kpi_summary', title: '核心交易指标', connectorId: 'conn_holo_trade', dialect: 'postgresql', sql: 'SELECT metric, value, delta, unit FROM ads_trade_kpi_summary WHERE dt_range = :date_range AND channel = :channel;', visualization: 'kpi', pinnedExecutionId: null, pinnedFinishedAt: null },
        { queryId: 'daily_gmv_trend', title: '日度 GMV 与订单趋势', connectorId: 'conn_holo_trade', dialect: 'postgresql', sql: 'SELECT dt, SUM(gmv) AS gmv, COUNT(DISTINCT order_id) AS orders FROM dws_trade_order_1d WHERE dt_range = :date_range GROUP BY dt ORDER BY dt;', visualization: 'trend', pinnedExecutionId: null, pinnedFinishedAt: null },
      ],
      source: {},
      commitMessage: '初始化营收总览看板',
      changeOrigin: 'MANUAL',
      restoredFromVersion: null,
      gmtCreate: now - 6 * day,
    }
    tradeV1.source = makeSourceEnvelope(tradeV1)
    pinSeedQueries('dash_trade_overview', tradeV1, now - 6 * day)

    const tradeV2: DashboardVersionRecord = {
      ...tradeV1,
      version: '2',
      queries: [
        ...tradeV1.queries.map((q) => ({ ...q })),
        { queryId: 'channel_breakdown', title: '渠道成交占比', connectorId: 'conn_holo_trade', dialect: 'postgresql', sql: 'SELECT channel, SUM(gmv) AS gmv, COUNT(*) AS orders, share FROM dws_trade_channel_1d GROUP BY channel;', visualization: 'bar', pinnedExecutionId: null, pinnedFinishedAt: null },
      ],
      commitMessage: '新增渠道成交占比分析模块',
      changeOrigin: 'MANUAL',
      gmtCreate: now - 2 * day,
    }
    tradeV2.source = makeSourceEnvelope(tradeV2)
    pinSeedQueries('dash_trade_overview', tradeV2, now - 2 * day)

    const tradeV3: DashboardVersionRecord = {
      ...tradeV2,
      version: '3',
      queries: tradeV2.queries.map((q) => ({ ...q })),
      insightMarkdown: '### AI 经营洞察\n\n- **周末高峰显著**：周六、周日 GMV 均值较工作日高出 **27%**，主要由 App 客户端会员复购拉动。\n- **转化率改善**：本期支付转化率达 **3.6%**（环比 `+0.4pp`），微信小程序新客贡献提升明显。\n- **行动建议**：在周五晚间前置配置满减券触达，并监控 B2B 渠道回款周期。',
      commitMessage: 'AI 补全渠道归因与行动建议洞察卡片',
      changeOrigin: 'AI',
      gmtCreate: now - 2 * 3_600_000,
    }
    tradeV3.source = makeSourceEnvelope(tradeV3)
    pinSeedQueries('dash_trade_overview', tradeV3, now - 2 * 3_600_000)

    dashboards.set('dash_trade_overview', {
      dashboardId: 'dash_trade_overview',
      name: 'trade-revenue-overview',
      title: tradeV3.title,
      description: tradeV3.description,
      permission: 'OWNER',
      latestVersion: '3',
      publishedVersion: '2',
      revision: 'dash_trade_overview.3',
      gmtCreate: now - 6 * day,
      gmtModified: now - 2 * 3_600_000,
      versions: [tradeV1, tradeV2, tradeV3],
    })

    // 2. User Growth Funnel (OWNER, v2/v2 published -> 已发布)
    const funnelFilters: DashboardFilterDef[] = [
      {
        filterId: 'date_range',
        label: '时间范围',
        kind: 'DATE_RANGE',
        defaultValue: '30d',
        options: [
          { label: '近 7 天', value: '7d' },
          { label: '近 30 天', value: '30d' },
          { label: '近 90 天', value: '90d' },
        ],
      },
      {
        filterId: 'segment',
        label: '用户分层',
        kind: 'SINGLE_SELECT',
        defaultValue: 'ALL',
        options: [
          { label: '全部用户', value: 'ALL' },
          { label: '新注册用户', value: 'NEW' },
          { label: '高价值 VIP', value: 'VIP' },
          { label: '近 30 日活跃', value: 'ACTIVE' },
        ],
      },
    ]
    const funnelV1: DashboardVersionRecord = {
      version: '1',
      title: '用户增长与转化漏斗',
      description: '从访问落地页到支付成功的全链路转化与留存趋势监控。',
      themeId: 'prism-product',
      colorMode: 'LIGHT',
      viewMode: 'LIVE',
      refreshPolicy: 'INTERVAL',
      refreshIntervalSeconds: 600,
      timeZone: 'Asia/Shanghai',
      insightMarkdown: '### 漏斗诊断\n\n「浏览商品 → 加入购物车」流失率最高，建议优化 SKU 组合推荐与运费提示。',
      filters: funnelFilters,
      filterValues: { date_range: '30d', segment: 'ALL' },
      queries: [
        { queryId: 'growth_kpis', title: '增长核心指标', connectorId: 'conn_mc_growth', dialect: 'odps', sql: 'SELECT metric, value, delta, unit FROM ads_user_growth_kpi WHERE segment = :segment;', visualization: 'kpi', pinnedExecutionId: null, pinnedFinishedAt: null },
        { queryId: 'funnel_stages', title: '全链路转化漏斗', connectorId: 'conn_mc_growth', dialect: 'odps', sql: 'SELECT stage, users, conversion FROM ads_user_funnel_stage WHERE dt_range = :date_range;', visualization: 'bar', pinnedExecutionId: null, pinnedFinishedAt: null },
      ],
      source: {},
      commitMessage: '创建增长漏斗看板',
      changeOrigin: 'MANUAL',
      restoredFromVersion: null,
      gmtCreate: now - 10 * day,
    }
    funnelV1.source = makeSourceEnvelope(funnelV1)
    pinSeedQueries('dash_user_funnel', funnelV1, now - 10 * day)

    const funnelV2: DashboardVersionRecord = {
      ...funnelV1,
      version: '2',
      queries: [
        ...funnelV1.queries.map((q) => ({ ...q })),
        { queryId: 'weekly_retention', title: '周度留存曲线', connectorId: 'conn_mc_growth', dialect: 'odps', sql: 'SELECT dt, retention_pct, active_users FROM ads_user_retention_cohort ORDER BY dt;', visualization: 'trend', pinnedExecutionId: null, pinnedFinishedAt: null },
      ],
      commitMessage: '补充 Cohort 周度留存曲线并发布',
      changeOrigin: 'AI',
      gmtCreate: now - 1 * day,
    }
    funnelV2.source = makeSourceEnvelope(funnelV2)
    pinSeedQueries('dash_user_funnel', funnelV2, now - 1 * day)

    dashboards.set('dash_user_funnel', {
      dashboardId: 'dash_user_funnel',
      name: 'user-growth-funnel',
      title: funnelV2.title,
      description: funnelV2.description,
      permission: 'OWNER',
      latestVersion: '2',
      publishedVersion: '2',
      revision: 'dash_user_funnel.2',
      gmtCreate: now - 10 * day,
      gmtModified: now - 1 * day,
      versions: [funnelV1, funnelV2],
    })

    // 3. Ops SLA Monitor (OWNER, v1 draft, dark theme)
    const opsV1: DashboardVersionRecord = {
      version: '1',
      title: '数据链路 SLA 监控大盘',
      description: '核心数仓批任务准点率、延迟告警与耗时 Top 榜单。',
      themeId: 'night-signal',
      colorMode: 'DARK',
      viewMode: 'LIVE',
      refreshPolicy: 'INTERVAL',
      refreshIntervalSeconds: 60,
      timeZone: 'Asia/Shanghai',
      insightMarkdown: '### 告警提示\n\n`dws_member_profile_1d` 当前耗时 `22.1m`（超过 SLA 阈值 `20.0m`），建议排查倾斜分区。',
      filters: [],
      filterValues: {},
      queries: [
        { queryId: 'sla_health', title: '链路健康度', connectorId: 'conn_holo_ops', dialect: 'postgresql', sql: 'SELECT metric, value, delta, unit FROM ads_pipeline_sla_health;', visualization: 'kpi', pinnedExecutionId: null, pinnedFinishedAt: null },
        { queryId: 'job_latency_top', title: '耗时 Top 调度作业', connectorId: 'conn_holo_ops', dialect: 'postgresql', sql: 'SELECT job_name, duration_min, sla_target_min, status FROM ads_pipeline_job_latency ORDER BY duration_min DESC LIMIT 5;', visualization: 'table', pinnedExecutionId: null, pinnedFinishedAt: null },
      ],
      source: {},
      commitMessage: '初始创建 SLA 夜间监控大盘草稿',
      changeOrigin: 'MANUAL',
      restoredFromVersion: null,
      gmtCreate: now - 5 * 3_600_000,
    }
    opsV1.source = makeSourceEnvelope(opsV1)
    pinSeedQueries('dash_ops_sla', opsV1, now - 5 * 3_600_000)

    dashboards.set('dash_ops_sla', {
      dashboardId: 'dash_ops_sla',
      name: 'ops-sla-monitor',
      title: opsV1.title,
      description: opsV1.description,
      permission: 'OWNER',
      latestVersion: '1',
      publishedVersion: null,
      revision: 'dash_ops_sla.1',
      gmtCreate: now - 5 * 3_600_000,
      gmtModified: now - 5 * 3_600_000,
      versions: [opsV1],
    })

    // 4. Finance Monthly Close (READ shared, v4/v4 published)
    const finFilters: DashboardFilterDef[] = [
      {
        filterId: 'date_range',
        label: '核算周期',
        kind: 'DATE_RANGE',
        defaultValue: '30d',
        options: [
          { label: '当周快照', value: '7d' },
          { label: '本月累计', value: '30d' },
          { label: '季度累计', value: '90d' },
        ],
      },
    ]
    const finV4: DashboardVersionRecord = {
      version: '4',
      title: '财务月结与毛利看板（共享）',
      description: '由财务分析团队共享，只读查看各业务部收入、退款冲减与综合毛利。',
      themeId: 'editorial-ledger',
      colorMode: 'LIGHT',
      viewMode: 'SNAPSHOT',
      refreshPolicy: 'MANUAL',
      refreshIntervalSeconds: 0,
      timeZone: 'Asia/Shanghai',
      insightMarkdown: '### 月结摘要\n\n综合毛利率稳定在 **34.8%**，零售与企业服务部门均超过预算基准。',
      filters: finFilters,
      filterValues: { date_range: '30d' },
      queries: [
        { queryId: 'margin_kpis', title: '财务月结核心指标', connectorId: 'conn_fin_dw', dialect: 'postgresql', sql: 'SELECT metric, value, delta, unit FROM ads_finance_close_kpi;', visualization: 'kpi', pinnedExecutionId: null, pinnedFinishedAt: null },
        { queryId: 'department_pnl', title: '业务部毛利结构', connectorId: 'conn_fin_dw', dialect: 'postgresql', sql: 'SELECT department, revenue, gross_profit, margin_pct FROM ads_finance_dept_pnl;', visualization: 'table', pinnedExecutionId: null, pinnedFinishedAt: null },
      ],
      source: {},
      commitMessage: '发布本月正式月结快照',
      changeOrigin: 'MANUAL',
      restoredFromVersion: null,
      gmtCreate: now - 3 * day,
    }
    finV4.source = makeSourceEnvelope(finV4)
    pinSeedQueries('dash_finance_close', finV4, now - 3 * day)

    dashboards.set('dash_finance_close', {
      dashboardId: 'dash_finance_close',
      name: 'finance-monthly-close',
      title: finV4.title,
      description: finV4.description,
      permission: 'READ',
      latestVersion: '4',
      publishedVersion: '4',
      revision: 'dash_finance_close.4',
      gmtCreate: now - 20 * day,
      gmtModified: now - 3 * day,
      versions: [finV4],
    })
  }

  seed()

  function summary(record: DashboardRecord): Json {
    return {
      DashboardId: record.dashboardId,
      Name: record.name,
      Title: record.title,
      Description: record.description,
      LatestVersion: record.latestVersion,
      PublishedVersion: record.publishedVersion,
      Permission: record.permission,
      Revision: record.revision,
      GmtCreate: record.gmtCreate,
      GmtModified: record.gmtModified,
    }
  }

  function findDashboard(input: Json): DashboardRecord {
    const id = text(input.DashboardId)
    const name = text(input.Name)
    if (id && name) throw new DashboardMockError(400, 'InvalidParameter', 'DashboardId and Name are mutually exclusive.')
    const record = id
      ? dashboards.get(id)
      : name
        ? [...dashboards.values()].find((item) => item.name === name)
        : undefined
    if (!record) throw new DashboardMockError(404, 'Dashboard.NotFound', 'The specified Dashboard does not exist.')
    return record
  }

  function requireEditable(record: DashboardRecord): void {
    if (record.permission === 'READ') {
      throw new DashboardMockError(403, 'Forbidden.Dashboard', 'Caller has read-only permission on this Dashboard.')
    }
  }

  function checkRevision(record: DashboardRecord, expected: unknown): void {
    const rev = text(expected)
    if (rev && rev !== record.revision) {
      throw new DashboardMockError(409, 'Conflict.ResourceVersion', 'Dashboard revision has changed. Reload and retry.')
    }
  }

  function handleAction(action: string, input: Json): Json {
    switch (action) {
      case 'ListDashboards': {
        const nameFilter = text(input.Name).trim()
        const keyword = text(input.Keyword).trim().toLowerCase()
        const sortBy = text(input.SortBy) === 'CREATED_AT' ? 'CREATED_AT' : 'UPDATED_AT'
        const sortOrder = text(input.SortOrder) === 'ASC' ? 'ASC' : 'DESC'
        const list = [...dashboards.values()]
          .filter((item) => {
            if (item.permission === 'READ' && !item.publishedVersion) return false
            if (nameFilter && item.name !== nameFilter) return false
            if (keyword && !`${item.title} ${item.name} ${item.description}`.toLowerCase().includes(keyword)) return false
            return true
          })
          .sort((a, b) => {
            const ta = sortBy === 'CREATED_AT' ? a.gmtCreate : a.gmtModified
            const tb = sortBy === 'CREATED_AT' ? b.gmtCreate : b.gmtModified
            return sortOrder === 'ASC' ? ta - tb : tb - ta
          })
        return {
          Dashboards: list.map(summary),
          MaxResults: Number(input.MaxResults) || 20,
          NextToken: '',
          RequestId: requestId(),
        }
      }

      case 'GetDashboard': {
        const record = findDashboard(input)
        const includeContent = input.IncludeContent === true || input.IncludeContent === 'true'
        if (!includeContent) {
          return { Dashboard: summary(record), RequestId: requestId() }
        }
        const requestedVersion = text(input.DashboardVersion)
        let targetVersionNumber = requestedVersion
        if (!targetVersionNumber) {
          targetVersionNumber = record.permission === 'READ'
            ? (record.publishedVersion ?? '')
            : record.latestVersion
        }
        if (record.permission === 'READ' && targetVersionNumber !== record.publishedVersion) {
          throw new DashboardMockError(403, 'Forbidden.Dashboard', 'Read-only callers may only access the published version.')
        }
        const version = record.versions.find((v) => v.version === targetVersionNumber) ?? record.versions.at(-1)!
        return {
          Dashboard: summary(record),
          Version: version.version,
          Permission: record.permission,
          Content: JSON.stringify(buildRenderContent(record, version)),
          ViewMode: version.viewMode,
          RefreshPolicy: version.refreshPolicy,
          RefreshIntervalSeconds: version.refreshIntervalSeconds,
          TimeZone: version.timeZone,
          Filters: JSON.stringify(version.filters),
          InsightSlots: JSON.stringify(version.insightMarkdown ? [{ slotId: 'main-insight', markdown: version.insightMarkdown }] : []),
          HasUnpublishedChanges: record.permission !== 'READ' && record.publishedVersion !== record.latestVersion,
          PublishedVersion: record.publishedVersion,
          DataUpdateTime: record.gmtModified,
          Queries: version.queries.map((q) => ({
            QueryId: q.queryId,
            Title: q.title,
            ConnectorId: q.connectorId,
            Dialect: q.dialect,
            Sql: q.sql,
            Visualization: q.visualization,
            PinnedExecutionId: q.pinnedExecutionId,
            PinnedFinishedAt: q.pinnedFinishedAt,
            DataUpdateTime: q.pinnedFinishedAt,
          })),
          ...(record.permission !== 'READ' ? { Source: JSON.stringify(version.source) } : {}),
          FilterValues: JSON.stringify(version.filterValues),
          CommitMessage: version.commitMessage,
          ChangeOrigin: version.changeOrigin,
          RestoredFromVersion: version.restoredFromVersion,
          GmtCreate: version.gmtCreate,
          RequestId: requestId(),
        }
      }

      case 'CreateDashboardSourceUpload': {
        const sizeBytes = Number(input.SizeBytes)
        if (!Number.isFinite(sizeBytes) || sizeBytes < 1 || sizeBytes > 2_097_152) {
          throw new DashboardMockError(400, 'InvalidParameter', 'SizeBytes must be between 1 and 2097152.')
        }
        const uploadId = `dsu_${randomBytes(12).toString('hex')}`
        uploads.set(uploadId, {})
        return {
          UploadId: uploadId,
          ExpiresAt: Date.now() + 15 * 60_000,
          UploadUrl: `http://127.0.0.1/mock-upload/${uploadId}`,
          FormFields: { key: uploadId },
          RequestId: requestId(),
        }
      }

      case 'CreateDashboard': {
        const title = text(input.Title).trim()
        if (!title) throw new DashboardMockError(400, 'InvalidParameter', 'Title is required.')
        const dashboardId = `dash_${randomBytes(8).toString('hex')}`
        const name = text(input.Name).trim() || dashboardId
        const description = text(input.Description).trim() || title
        const sourceObj = parseJsonObject(input.Source) ?? (text(input.SourceUploadId) ? uploads.get(text(input.SourceUploadId)) : undefined)
        const parsed = parseVersionInput(sourceObj, { title, description })
        const filterValues = (parseJsonObject(input.FilterValues) ?? {}) as Record<string, string>
        const ts = Date.now()
        const version: DashboardVersionRecord = {
          version: '1',
          title: parsed.title,
          description: parsed.description,
          themeId: parsed.themeId,
          colorMode: parsed.colorMode,
          viewMode: 'SNAPSHOT',
          refreshPolicy: 'ON_OPEN',
          refreshIntervalSeconds: 300,
          timeZone: 'Asia/Shanghai',
          insightMarkdown: parsed.insightMarkdown,
          filters: parsed.filters,
          filterValues,
          queries: parsed.queries,
          source: {},
          commitMessage: text(input.CommitMessage).trim() || '创建仪表盘',
          changeOrigin: 'MANUAL',
          restoredFromVersion: null,
          gmtCreate: ts,
        }
        version.source = makeSourceEnvelope(version)
        const record: DashboardRecord = {
          dashboardId,
          name,
          title: version.title,
          description: version.description,
          permission: 'OWNER',
          latestVersion: '1',
          publishedVersion: null,
          revision: `${dashboardId}.1`,
          gmtCreate: ts,
          gmtModified: ts,
          versions: [version],
        }
        pinSeedQueries(dashboardId, version, ts)
        dashboards.set(dashboardId, record)
        return { Dashboard: summary(record), Version: '1', RequestId: requestId() }
      }

      case 'UpdateDashboard': {
        const record = findDashboard(input)
        requireEditable(record)
        checkRevision(record, input.ExpectedRevision)
        const latest = record.versions.at(-1)!
        const ts = Date.now()
        const nextNum = String(Number(record.latestVersion) + 1)
        const sourceObj = parseJsonObject(input.Source) ?? (text(input.SourceUploadId) ? uploads.get(text(input.SourceUploadId)) : undefined)
        const parsed = sourceObj
          ? parseVersionInput(sourceObj, { title: text(input.Title) || latest.title, description: text(input.Description) || latest.description })
          : {
              title: text(input.Title) || latest.title,
              description: input.Description !== undefined ? text(input.Description) : latest.description,
              themeId: latest.themeId,
              colorMode: latest.colorMode,
              insightMarkdown: latest.insightMarkdown,
              filters: latest.filters,
              queries: latest.queries.map((q) => ({ ...q })),
            }
        const nextFilterValues = (parseJsonObject(input.FilterValues) ?? latest.filterValues) as Record<string, string>
        const nextVersion: DashboardVersionRecord = {
          ...latest,
          version: nextNum,
          title: parsed.title,
          description: parsed.description,
          themeId: parsed.themeId,
          colorMode: parsed.colorMode,
          insightMarkdown: parsed.insightMarkdown,
          filters: parsed.filters,
          filterValues: nextFilterValues,
          queries: parsed.queries,
          source: {},
          commitMessage: text(input.CommitMessage).trim() || '保存草稿更新',
          changeOrigin: 'MANUAL',
          restoredFromVersion: null,
          gmtCreate: ts,
        }
        nextVersion.source = makeSourceEnvelope(nextVersion)
        pinSeedQueries(record.dashboardId, nextVersion, ts)
        record.versions.push(nextVersion)
        record.name = text(input.Name).trim() || record.name
        record.title = nextVersion.title
        record.description = nextVersion.description
        record.latestVersion = nextNum
        record.revision = `${record.dashboardId}.${nextNum}`
        record.gmtModified = ts
        return {
          Dashboard: summary(record),
          Version: nextNum,
          Revision: record.revision,
          RequestId: requestId(),
        }
      }

      case 'DeleteDashboard': {
        const record = findDashboard(input)
        requireEditable(record)
        checkRevision(record, input.ExpectedRevision)
        dashboards.delete(record.dashboardId)
        return { RequestId: requestId() }
      }

      case 'ListDashboardVersions': {
        const record = findDashboard(input)
        const versions = [...record.versions].reverse().map((v) => ({
          Version: v.version,
          RestoredFromVersion: v.restoredFromVersion,
          GmtCreate: v.gmtCreate,
          CommitMessage: v.commitMessage,
          ChangeOrigin: v.changeOrigin,
        }))
        return {
          Versions: versions,
          MaxResults: Number(input.MaxResults) || 20,
          NextToken: '',
          RequestId: requestId(),
        }
      }

      case 'PublishDashboardVersion': {
        const record = findDashboard(input)
        requireEditable(record)
        checkRevision(record, input.ExpectedRevision)
        const target = text(input.DashboardVersion) || record.latestVersion
        if (!record.versions.some((v) => v.version === target)) {
          throw new DashboardMockError(404, 'Dashboard.VersionNotFound', 'The specified Dashboard version does not exist.')
        }
        record.publishedVersion = target
        const bump = String(Date.now()).slice(-6)
        record.revision = `${record.dashboardId}.${record.latestVersion}.pub${bump}`
        record.gmtModified = Date.now()
        return { Revision: record.revision, RequestId: requestId() }
      }

      case 'RestoreDashboardVersion': {
        const record = findDashboard(input)
        requireEditable(record)
        checkRevision(record, input.ExpectedRevision)
        const targetNum = text(input.DashboardVersion)
        const sourceVersion = record.versions.find((v) => v.version === targetNum)
        if (!sourceVersion) {
          throw new DashboardMockError(404, 'Dashboard.VersionNotFound', 'The specified Dashboard version does not exist.')
        }
        const ts = Date.now()
        const nextNum = String(Number(record.latestVersion) + 1)
        const restored: DashboardVersionRecord = {
          ...sourceVersion,
          version: nextNum,
          queries: sourceVersion.queries.map((q) => ({ ...q })),
          source: {},
          commitMessage: `从 v${targetNum} 还原`,
          changeOrigin: 'MANUAL',
          restoredFromVersion: targetNum,
          gmtCreate: ts,
        }
        restored.source = makeSourceEnvelope(restored)
        pinSeedQueries(record.dashboardId, restored, ts)
        record.versions.push(restored)
        record.title = restored.title
        record.description = restored.description
        record.latestVersion = nextNum
        record.revision = `${record.dashboardId}.${nextNum}`
        record.gmtModified = ts
        return { Version: nextNum, Revision: record.revision, RequestId: requestId() }
      }

      case 'ExecuteDashboardQueries': {
        const record = findDashboard(input)
        const versionNum = text(input.DashboardVersion) || (record.permission === 'READ' ? (record.publishedVersion ?? record.latestVersion) : record.latestVersion)
        const version = record.versions.find((v) => v.version === versionNum) ?? record.versions.at(-1)!
        const filterValues = (parseJsonObject(input.FilterValues) ?? version.filterValues) as Record<string, string>
        const requestedIds = parseStringArray(input.QueryIds)
        const queries = requestedIds?.length
          ? version.queries.filter((q) => requestedIds.includes(q.queryId))
          : version.queries
        const reuse = input.ReuseSucceededResults === true || input.ReuseSucceededResults === 'true'
        const autoPin = input.AutoPin === true || input.AutoPin === 'true'
        const ts = Date.now()
        const execReceipts: Json[] = []
        for (const q of queries) {
          const execId = `dqe_${randomBytes(6).toString('hex')}`
          const dataset = buildQueryDataset(record.dashboardId, q.queryId, filterValues)
          executions.set(execId, {
            executionId: execId,
            dashboardId: record.dashboardId,
            queryId: q.queryId,
            version: version.version,
            status: 'SUCCEEDED',
            autoPinStatus: autoPin ? 'PINNED' : 'NONE',
            columns: dataset.columns,
            rows: dataset.rows,
            gmtCreate: ts,
            finishedAt: ts,
            deadlineAt: ts + 60_000,
            error: null,
          })
          if (autoPin) {
            q.pinnedExecutionId = execId
            q.pinnedFinishedAt = ts
          }
          execReceipts.push({
            QueryId: q.queryId,
            ExecutionId: execId,
            Status: reuse && q.pinnedExecutionId ? 'REUSED' : 'QUEUED',
          })
        }
        return { Executions: execReceipts, RequestId: requestId() }
      }

      case 'GetDashboardExecution': {
        const record = findDashboard(input)
        const exec = executions.get(text(input.ExecutionId))
        if (!exec || exec.dashboardId !== record.dashboardId) {
          throw new DashboardMockError(404, 'Dashboard.ExecutionNotFound', 'The specified execution does not exist.')
        }
        return {
          ExecutionId: exec.executionId,
          QueryId: exec.queryId,
          Version: exec.version,
          Status: exec.status,
          AutoPinStatus: exec.autoPinStatus,
          DeadlineAt: exec.deadlineAt,
          FinishedAt: exec.finishedAt,
          GmtCreate: exec.gmtCreate,
          Error: exec.error,
          RequestId: requestId(),
        }
      }

      case 'GetDashboardExecutionResult': {
        const record = findDashboard(input)
        const exec = executions.get(text(input.ExecutionId))
        if (!exec || exec.dashboardId !== record.dashboardId) {
          throw new DashboardMockError(404, 'Dashboard.ExecutionNotFound', 'The specified execution does not exist.')
        }
        return {
          Columns: exec.columns,
          Rows: exec.rows,
          TotalCount: exec.rows.length,
          NextToken: '',
          RequestId: requestId(),
        }
      }

      case 'CancelDashboardExecution': {
        const record = findDashboard(input)
        const exec = executions.get(text(input.ExecutionId))
        if (!exec || exec.dashboardId !== record.dashboardId) {
          throw new DashboardMockError(404, 'Dashboard.ExecutionNotFound', 'The specified execution does not exist.')
        }
        const alreadyDone = exec.status === 'SUCCEEDED' || exec.status === 'FAILED' || exec.status === 'CANCELLED'
        if (!alreadyDone) {
          exec.status = 'CANCELLED'
          exec.finishedAt = Date.now()
        }
        return {
          Status: alreadyDone ? 'ALREADY_FINISHED' : 'CANCELLED',
          RequestId: requestId(),
        }
      }

      default:
        throw new DashboardMockError(404, 'InvalidAction.NotFound', `Unknown dashboard action: ${action}`)
    }
  }

  return { handleAction }
}
