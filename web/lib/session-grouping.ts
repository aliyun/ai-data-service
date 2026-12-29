// Sidebar session grouping and relative-time formatting helpers.
// Pure, asset-free functions testable directly in Node.

export type SessionGroupMode = 'time' | 'agent'
export type TimeBucket = 'today' | 'yesterday' | 'thisWeek' | 'thisMonth' | 'earlier'

export const TIME_BUCKET_ORDER: readonly TimeBucket[] = [
  'today',
  'yesterday',
  'thisWeek',
  'thisMonth',
  'earlier',
]

export const TIME_BUCKET_LABELS: Readonly<Record<TimeBucket, string>> = {
  today: '今天',
  yesterday: '昨天',
  thisWeek: '本周',
  thisMonth: '本月',
  earlier: '更早',
}

export interface GroupableSession {
  sessionId: string
  title: string
  agentName: string
  updatedAt: number
}

export interface SessionGroup<T extends GroupableSession = GroupableSession> {
  key: string
  label: string
  bucket?: TimeBucket
  agentName?: string
  defaultCollapsed: boolean
  sessions: T[]
}

export function classifyTimeBucket(ts: number, now: number): TimeBucket {
  const ref = new Date(now)
  const startOfToday = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()).getTime()
  const startOfYesterday = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 1).getTime()
  const mondayOffset = (new Date(startOfToday).getDay() + 6) % 7
  const startOfWeek = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - mondayOffset).getTime()
  const startOfMonth = new Date(ref.getFullYear(), ref.getMonth(), 1).getTime()

  if (ts >= startOfToday) return 'today'
  if (ts >= startOfYesterday) return 'yesterday'
  if (ts >= startOfWeek) return 'thisWeek'
  if (ts >= startOfMonth) return 'thisMonth'
  return 'earlier'
}

export function buildSessionGroups<T extends GroupableSession>(
  sessions: readonly T[],
  now = Date.now(),
): SessionGroup<T>[] {
  const buckets = new Map<TimeBucket, T[]>()
  for (const session of sessions) {
    const bucket = classifyTimeBucket(session.updatedAt || 0, now)
    const list = buckets.get(bucket)
    if (list) list.push(session)
    else buckets.set(bucket, [session])
  }
  return TIME_BUCKET_ORDER
    .filter((bucket) => (buckets.get(bucket)?.length ?? 0) > 0)
    .map((bucket) => ({
      key: `time:${bucket}`,
      label: TIME_BUCKET_LABELS[bucket],
      bucket,
      defaultCollapsed: bucket === 'earlier',
      sessions: [...(buckets.get(bucket) ?? [])].sort((a, b) => b.updatedAt - a.updatedAt),
    }))
}

export function buildAgentSessionGroups<T extends GroupableSession>(
  sessions: readonly T[],
  labelOf: (agentName: string) => string = (name) => name || '未关联智能体',
): SessionGroup<T>[] {
  const groups = new Map<string, T[]>()
  for (const session of sessions) {
    const key = session.agentName || '__unknown__'
    const list = groups.get(key)
    if (list) list.push(session)
    else groups.set(key, [session])
  }
  return [...groups.entries()]
    .map(([agentName, items]) => {
      const sorted = [...items].sort((a, b) => b.updatedAt - a.updatedAt)
      return {
        key: `agent:${agentName}`,
        agentName: agentName === '__unknown__' ? '' : agentName,
        label: agentName === '__unknown__' ? '未关联智能体' : labelOf(agentName),
        defaultCollapsed: false,
        sessions: sorted,
      }
    })
    .sort((a, b) => (b.sessions[0]?.updatedAt ?? 0) - (a.sessions[0]?.updatedAt ?? 0))
}

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

export function formatRelativeTime(ts: number, now = Date.now()): string {
  if (!Number.isFinite(ts) || ts <= 0) return ''
  const diff = now - ts
  if (diff < MINUTE_MS) return '刚刚'
  if (diff < HOUR_MS) return `${Math.floor(diff / MINUTE_MS)} 分钟前`
  if (diff < DAY_MS) return `${Math.floor(diff / HOUR_MS)} 小时前`
  if (diff < 2 * DAY_MS) return '昨天'
  if (diff < 7 * DAY_MS) return `${Math.floor(diff / DAY_MS)} 天前`
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return d.getFullYear() === new Date(now).getFullYear() ? `${mm}-${dd}` : `${d.getFullYear()}-${mm}-${dd}`
}
