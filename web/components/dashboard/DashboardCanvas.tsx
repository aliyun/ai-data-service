// CSP-safe theme-aware dashboard visualization canvas (KPIs, interactive SVG trend chart, bars, tables, AI insight).
import { Code2 } from 'lucide-react'
import { useState } from 'react'
import { resolveVisualizationKind } from '../../lib/dashboard-model.ts'
import type { DashboardQueryInfo, DashboardResult } from '../../lib/dashboard.ts'
import { MarkdownText } from '../ui.tsx'

function formatCell(val: string | number | null | undefined, colType?: string): string {
  if (val === null || val === undefined) return '—'
  const isNumericType = colType === 'DECIMAL' || colType === 'INTEGER'
  if (typeof val === 'number') {
    const maxFrac = Math.abs(val) > 0 && Math.abs(val) < 10 ? 4 : 2
    return val.toLocaleString('zh-CN', { maximumFractionDigits: maxFrac })
  }
  if (typeof val === 'string' && (colType === 'DATETIME' || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val))) {
    const d = new Date(val)
    if (!Number.isNaN(d.getTime())) {
      const pad = (n: number) => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    }
  }
  if (isNumericType && typeof val === 'string' && /^-?\d+(\.\d+)?$/.test(val.trim())) {
    const num = Number(val)
    if (Number.isFinite(num)) {
      const maxFrac = Math.abs(num) > 0 && Math.abs(num) < 10 ? 4 : 2
      return num.toLocaleString('zh-CN', { maximumFractionDigits: maxFrac })
    }
  }
  return val
}

function formatAxisValue(n: number): string {
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(1)}亿`
  if (Math.abs(n) >= 1e4) return `${(n / 1e4).toFixed(0)}万`
  return Math.round(n).toLocaleString('zh-CN')
}

function SvgTrendChart({ result }: { result: DashboardResult }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const width = 760
  const height = 210
  const padL = 64
  const padR = 20
  const padT = 18
  const padB = 28
  const innerW = width - padL - padR
  const innerH = height - padT - padB

  const points = result.rows.map((row) => ({
    label: String(row[0] ?? ''),
    value: typeof row[1] === 'number' ? row[1] : Number(row[1] ?? 0) || 0,
    secondary: row.length > 2 ? row[2] : undefined,
  }))
  const maxVal = Math.max(1, ...points.map((p) => p.value))
  const stepX = points.length > 1 ? innerW / (points.length - 1) : innerW
  const coords = points.map((p, i) => ({
    ...p,
    x: padL + i * stepX,
    y: padT + innerH - (p.value / (maxVal * 1.12)) * innerH,
  }))
  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ')
  const areaPath = coords.length
    ? `${linePath} L ${coords.at(-1)!.x} ${padT + innerH} L ${coords[0]!.x} ${padT + innerH} Z`
    : ''
  const active = hoverIdx !== null ? coords[hoverIdx] : undefined

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="dash-svg-chart" role="img" aria-label="趋势折线图">
        {[0, 0.5, 1].map((tick) => {
          const y = padT + innerH - tick * innerH
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="var(--border)" strokeDasharray="3 3" opacity={0.6} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-subtle)">
                {formatAxisValue(maxVal * 1.12 * tick)}
              </text>
            </g>
          )
        })}
        {areaPath && <path d={areaPath} fill="var(--aw-dash-chart-1)" opacity={0.14} />}
        {linePath && <path d={linePath} fill="none" stroke="var(--aw-dash-chart-1)" strokeWidth="2.5" strokeLinejoin="round" />}
        {coords.map((c, i) => (
          <g key={c.label}>
            <circle
              cx={c.x}
              cy={c.y}
              r={hoverIdx === i ? 5.5 : 3.5}
              fill="var(--aw-dash-chart-1)"
              stroke="var(--surface)"
              strokeWidth="2"
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
            {(i === 0 || i === coords.length - 1 || i % Math.ceil(coords.length / 6) === 0) && (
              <text x={c.x} y={height - 8} textAnchor="middle" fontSize="11" fill="var(--text-subtle)">{c.label}</text>
            )}
          </g>
        ))}
      </svg>
      {active && (
        <div className="aw-skill-meta-row" style={{ marginTop: 4 }}>
          <span className="aw-meta-pill">日期：{active.label}</span>
          <span className="aw-meta-pill">{result.columns[1]?.name ?? '数值'}：{formatCell(active.value, result.columns[1]?.type)}</span>
          {active.secondary !== undefined && (
            <span className="aw-meta-pill">{result.columns[2]?.name ?? '辅助'}：{formatCell(active.secondary, result.columns[2]?.type)}</span>
          )}
        </div>
      )}
    </div>
  )
}

function BarBreakdown({ result }: { result: DashboardResult }) {
  const maxVal = Math.max(1, ...result.rows.map((row) => (typeof row[1] === 'number' ? row[1] : Number(row[1] ?? 0) || 0)))
  const extraIdx = result.columns.length > 3 ? 3 : result.columns.length > 2 ? 2 : -1
  return (
    <div className="dash-bar-list">
      {result.rows.map((row, idx) => {
        const label = String(row[0] ?? '—')
        const value = typeof row[1] === 'number' ? row[1] : Number(row[1] ?? 0) || 0
        const extra = extraIdx >= 0 && row[extraIdx] !== null && row[extraIdx] !== undefined
          ? formatCell(row[extraIdx], result.columns[extraIdx]?.type)
          : ''
        const pct = Math.max(2, Math.round((value / maxVal) * 100))
        return (
          <div key={`${label}-${idx}`} className="dash-bar-row">
            <span className="truncate">{label}</span>
            <div className="dash-bar-track">
              <div
                className="dash-bar-fill"
                style={{
                  width: `${pct}%`,
                  background: `var(--aw-dash-chart-${(idx % 4) + 1})`,
                }}
              />
            </div>
            <span className="dash-bar-value">
              {formatCell(value, result.columns[1]?.type)}{extra && extra !== '—' ? ` (${extra})` : ''}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function ResultTable({ result }: { result: DashboardResult }) {
  return (
    <div className="dash-table-wrap">
      <table className="dash-table">
        <thead>
          <tr>
            {result.columns.map((col) => <th key={col.name}>{col.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, cIdx) => <td key={cIdx}>{formatCell(cell, result.columns[cIdx]?.type)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function DashboardCanvas({
  queries,
  results,
  insightMarkdown,
}: {
  queries: readonly DashboardQueryInfo[]
  results: Readonly<Record<string, DashboardResult>>
  insightMarkdown: string
}) {
  const [openSql, setOpenSql] = useState<Readonly<Record<string, boolean>>>({})

  return (
    <div className="dash-canvas-grid">
      {insightMarkdown.trim() && (
        <article className="dash-insight-card">
          <MarkdownText text={insightMarkdown} />
        </article>
      )}

      {queries.length === 0 && !insightMarkdown.trim() && (
        <article className="dash-panel-card">
          <p className="muted">暂无查询模块与洞察内容，可在右上角点击「编辑」补充说明。</p>
        </article>
      )}

      {queries.map((query) => {
        const result = results[query.queryId]
        const kind = result ? resolveVisualizationKind(query.visualization, result.columns, result.rows) : 'table'
        const sqlShown = Boolean(openSql[query.queryId])
        const hasSql = query.sql.trim().length > 0
        const subMeta = [query.queryId, query.connectorId, hasSql ? query.dialect : ''].filter(Boolean).join(' · ')

        if (kind === 'kpi' && result) {
          const firstRow = result.rows[0]
          const isSingleRowWide = result.rows.length === 1 && firstRow !== undefined && (
            result.columns[0]?.type === 'DECIMAL'
            || result.columns[0]?.type === 'INTEGER'
            || typeof firstRow[0] === 'number'
          )
          if (isSingleRowWide && firstRow) {
            return (
              <div key={query.queryId} className="dash-kpi-grid">
                {result.columns.map((col, idx) => (
                  <article key={col.name} className="dash-kpi-card">
                    <span className="dash-kpi-label">{col.name}</span>
                    <strong className="dash-kpi-value">{formatCell(firstRow[idx], col.type)}</strong>
                  </article>
                ))}
              </div>
            )
          }
          return (
            <div key={query.queryId} className="dash-kpi-grid">
              {result.rows.map((row, idx) => {
                const label = String(row[0] ?? '')
                const value = formatCell(row[1], result.columns[1]?.type)
                const delta = String(row[2] ?? '')
                const unit = String(row[3] ?? '')
                const isNeg = delta.startsWith('-')
                return (
                  <article key={`${label}-${idx}`} className="dash-kpi-card">
                    <span className="dash-kpi-label">{label}</span>
                    <strong className="dash-kpi-value">{value}</strong>
                    <div className="dash-kpi-foot">
                      <span className={delta && delta !== '—' ? (isNeg ? 'dash-kpi-delta-down' : 'dash-kpi-delta-up') : ''}>
                        {delta || '—'}
                      </span>
                      <span>{unit}</span>
                    </div>
                  </article>
                )
              })}
            </div>
          )
        }

        return (
          <article key={query.queryId} className="dash-panel-card">
            <div className="dash-panel-head">
              <div>
                <h3 className="dash-panel-title">{query.title}</h3>
                {subMeta && subMeta !== query.title && <span className="dash-panel-sub">{subMeta}</span>}
              </div>
              {hasSql && (
                <button
                  type="button"
                  className="dash-sql-toggle"
                  onClick={() => setOpenSql((prev) => ({ ...prev, [query.queryId]: !prev[query.queryId] }))}
                >
                  <Code2 size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  {sqlShown ? '隐藏 SQL' : '查看 SQL'}
                </button>
              )}
            </div>
            {hasSql && sqlShown && <pre className="dash-sql-pre">{query.sql}</pre>}
            {!result ? (
              <p className="muted">尚无查询结果，点击右上角「刷新数据」执行。</p>
            ) : kind === 'trend' ? (
              <SvgTrendChart result={result} />
            ) : kind === 'bar' ? (
              <BarBreakdown result={result} />
            ) : (
              <ResultTable result={result} />
            )}
          </article>
        )
      })}
    </div>
  )
}
