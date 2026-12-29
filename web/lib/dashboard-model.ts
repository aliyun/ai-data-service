// Pure domain model for Ada Dashboard module (templates, publication status, filtering, chart projection).
import type { DashboardColumn, DashboardPermission, DashboardSummary } from './dashboard.ts'

export interface DashboardTemplateMeta {
  id: string
  themeId: string
  title: string
  subtitle: string
  colorMode: 'LIGHT' | 'DARK'
  accentVar: string
  swatchBgVar: string
  previewBars: readonly number[]
}

export const DASHBOARD_TEMPLATES: readonly DashboardTemplateMeta[] = [
  { id: 'business', themeId: 'operating-ledger', title: '经营分析总览', subtitle: '适合 GMV、订单与核心 KPI 监控', colorMode: 'LIGHT', accentVar: '--aw-dash-accent-violet', swatchBgVar: '--aw-dash-tpl-ledger', previewBars: [45, 70, 58, 86, 74] },
  { id: 'commerce', themeId: 'pop-collage', title: '电商交易看板', subtitle: '渠道成交拆分与大促对比', colorMode: 'LIGHT', accentVar: '--aw-dash-accent-rose', swatchBgVar: '--aw-dash-tpl-commerce', previewBars: [60, 82, 54, 92, 68] },
  { id: 'traffic', themeId: 'prism-product', title: '用户增长漏斗', subtitle: '访客留存、转化与人群分层', colorMode: 'LIGHT', accentVar: '--aw-dash-accent-blue', swatchBgVar: '--aw-dash-tpl-traffic', previewBars: [94, 68, 48, 32, 18] },
  { id: 'service', themeId: 'night-signal', title: 'SLA 夜间监控', subtitle: '深色主题 · 批任务准点率与告警', colorMode: 'DARK', accentVar: '--aw-dash-accent-emerald', swatchBgVar: '--aw-dash-dark-canvas', previewBars: [72, 78, 66, 88, 92] },
  { id: 'finance', themeId: 'editorial-ledger', title: '财务月结报告', subtitle: '简约纸感 · 毛利与部门核算', colorMode: 'LIGHT', accentVar: '--aw-dash-accent-amber', swatchBgVar: '--aw-dash-tpl-finance', previewBars: [52, 64, 60, 76, 72] },
  { id: 'portfolio', themeId: 'domain-atelier', title: '专题资产看板', subtitle: '多维专题指标与洞察摘要', colorMode: 'LIGHT', accentVar: '--aw-dash-accent-teal', swatchBgVar: '--aw-dash-tpl-atelier', previewBars: [38, 56, 74, 68, 84] },
  { id: 'screen', themeId: 'command-screen', title: '指挥大屏模板', subtitle: '深色主题 · 多模块密集排布', colorMode: 'DARK', accentVar: '--aw-dash-accent-cyan', swatchBgVar: '--aw-dash-dark-canvas', previewBars: [80, 62, 90, 74, 86] },
]

function escapeHtmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function createTemplateSource(
  template: DashboardTemplateMeta,
  title: string,
  description: string,
): Record<string, unknown> {
  const safeTitle = escapeHtmlText(title)
  return {
    schemaVersion: 2,
    changeOrigin: 'MANUAL',
    html: `<!doctype html><html><head><title>${safeTitle}</title><script src="https://cdn.tailwindcss.com"></script></head><body><main data-ada-node-id="dashboard-root"><h1>${safeTitle}</h1></main></body></html>`,
    descriptor: {
      metadata: { title, description, timeZone: 'Asia/Shanghai', viewMode: 'snapshot' },
      theme: { themeId: template.themeId, themeVersion: 1, colorMode: template.colorMode },
      filters: [],
      queries: [],
      analysis: { modules: [] },
      insightSlots: [],
    },
  }
}

export type DashboardCatalogSort = 'UPDATED_AT_DESC' | 'UPDATED_AT_ASC' | 'CREATED_AT_DESC' | 'CREATED_AT_ASC'

export function filterAndSortDashboards(
  items: readonly DashboardSummary[],
  options: {
    scope: 'OWNED' | 'SHARED'
    search: string
    sort: DashboardCatalogSort
  },
): DashboardSummary[] {
  const term = options.search.trim().toLocaleLowerCase()
  return items
    .filter((item) => (options.scope === 'OWNED' ? item.permission !== 'READ' : item.permission === 'READ'))
    .filter((item) => {
      if (!term) return true
      return `${item.title} ${item.name} ${item.description}`.toLocaleLowerCase().includes(term)
    })
    .sort((a, b) => {
      const useCreated = options.sort.startsWith('CREATED_AT')
      const ta = useCreated ? a.gmtCreate : a.gmtModified
      const tb = useCreated ? b.gmtCreate : b.gmtModified
      return options.sort.endsWith('_DESC') ? tb - ta : ta - tb
    })
}

export interface PublicationBadge {
  label: string
  tone: 'published' | 'newDraft' | 'draft' | 'shared'
}

export function dashboardPublicationBadge(item: {
  permission: DashboardPermission
  latestVersion: string
  publishedVersion: string | null
}): PublicationBadge {
  if (item.permission === 'READ') return { label: '仅查看', tone: 'shared' }
  if (!item.publishedVersion) return { label: '草稿', tone: 'draft' }
  if (item.latestVersion !== item.publishedVersion) return { label: '有新草稿', tone: 'newDraft' }
  return { label: '已发布', tone: 'published' }
}

export function formatDashboardTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export type VisualizationKind = 'kpi' | 'trend' | 'bar' | 'table'

function isNumericCol(
  col: DashboardColumn | undefined,
  sampleCell: string | number | null | undefined,
): boolean {
  if (col?.type === 'DECIMAL' || col?.type === 'INTEGER') return true
  if (typeof sampleCell === 'number') return true
  return typeof sampleCell === 'string' && /^-?\d+(\.\d+)?$/.test(sampleCell.trim())
}

export function resolveVisualizationKind(
  hint: string,
  columns: readonly DashboardColumn[],
  rows: readonly (readonly (string | number | null)[])[],
): VisualizationKind {
  if (hint === 'kpi' && columns.length >= 2 && rows.length > 0) return 'kpi'
  if (hint === 'trend' && columns.length >= 2 && rows.length >= 2) return 'trend'
  if (hint === 'bar' && columns.length >= 2 && rows.length > 0) return 'bar'
  if (hint === 'table') return 'table'

  if (hint === 'auto' || hint === '') {
    const firstRow = rows[0]
    if (rows.length === 1 && columns.length >= 2 && firstRow) {
      const numericCount = columns.filter((col, idx) => isNumericCol(col, firstRow[idx])).length
      if (numericCount >= 2) return 'kpi'
    }
    if (
      rows.length >= 2
      && columns.length >= 2
      && (columns[0]?.type === 'DATE' || columns[0]?.type === 'DATETIME' || /^\d{4}-\d{2}-\d{2}/.test(String(firstRow?.[0] ?? '')))
      && isNumericCol(columns[1], firstRow?.[1])
    ) {
      return 'trend'
    }
    if (
      rows.length >= 2
      && rows.length <= 20
      && columns.length >= 2
      && columns[0]?.type === 'STRING'
      && isNumericCol(columns[1], firstRow?.[1])
    ) {
      return 'bar'
    }
  }
  return 'table'
}
