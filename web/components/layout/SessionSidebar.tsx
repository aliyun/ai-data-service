// Exact Ada AppShell + session-list-region.tsx layout (quiet flat history list + hover toolbar + footer collapse).
import {
  Bolt,
  Check,
  ChevronRight,
  FileChartPie,
  MessageCircleMore,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AgentSummary, SessionSummary } from '../../lib/ada.ts'
import { resolveAgentDisplayName } from '../../lib/agent-selection.ts'
import { navigate, type Route } from '../../lib/route.ts'
import {
  buildAgentSessionGroups,
  buildSessionGroups,
  type SessionGroupMode,
} from '../../lib/session-grouping.ts'
import { Spinner } from '../ui.tsx'
import { HatGlasses, KnowledgeNavigationIcon } from './AdaNavIcons.tsx'

type LocalGroupMode = 'none' | SessionGroupMode

const GROUP_OPTIONS: readonly { value: LocalGroupMode; label: string }[] = [
  { value: 'none', label: '不分组' },
  { value: 'time', label: '按时间' },
  { value: 'agent', label: '按智能体' },
]

export function SessionSidebar({
  route,
  sessions,
  agentsByName,
  loading,
  listError,
  nextToken,
  collapsed,
  onToggleCollapse,
  onLoadMore,
  onRequestDelete,
}: {
  route: Route
  sessions: readonly SessionSummary[]
  agentsByName: ReadonlyMap<string, AgentSummary>
  loading: boolean
  listError: string
  nextToken?: string
  collapsed: boolean
  onToggleCollapse: () => void
  onLoadMore: () => void
  onRequestDelete: (session: SessionSummary) => void
}) {
  const [groupMode, setGroupMode] = useState<LocalGroupMode>('none')
  const [searchOpen, setSearchOpen] = useState(false)
  const [groupMenuOpen, setGroupMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [toggledGroups, setToggledGroups] = useState<Readonly<Record<string, boolean>>>({})
  const groupMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!groupMenuOpen) return
    function onDocClick(event: MouseEvent): void {
      if (!groupMenuRef.current?.contains(event.target as Node)) setGroupMenuOpen(false)
    }
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setGroupMenuOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [groupMenuOpen])

  const activeSessionId = route.name === 'chat' ? route.sessionId : undefined

  const nav = [
    { label: '新任务', icon: MessageCircleMore, active: route.name === 'chat' && !route.sessionId, go: () => navigate({ name: 'chat' }) },
    { label: '智能体', icon: HatGlasses, active: route.name === 'agents', go: () => navigate({ name: 'agents' }) },
    { label: '语义知识', icon: KnowledgeNavigationIcon, active: route.name === 'knowledge', go: () => navigate({ name: 'knowledge' }) },
    { label: '仪表盘', icon: FileChartPie, active: route.name === 'dashboards', go: () => navigate({ name: 'dashboards' }) },
    { label: '技能', icon: Sparkles, active: route.name === 'skills', go: () => navigate({ name: 'skills' }) },
  ]

  const filtered = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase()
    if (!keyword) return sessions
    return sessions.filter((session) => {
      const agentLabel = resolveAgentDisplayName(agentsByName.get(session.agentName), session.agentName)
      return `${session.title} ${agentLabel}`.toLocaleLowerCase().includes(keyword)
    })
  }, [sessions, query, agentsByName])

  const groups = useMemo(() => {
    if (groupMode === 'time') return buildSessionGroups(filtered)
    if (groupMode === 'agent') {
      return buildAgentSessionGroups(filtered, (name) => resolveAgentDisplayName(agentsByName.get(name), name))
    }
    return []
  }, [filtered, groupMode, agentsByName])

  function isGroupOpen(key: string, defaultCollapsed: boolean, hasActive: boolean): boolean {
    if (query.trim() || hasActive) return true
    const explicit = toggledGroups[key]
    return explicit !== undefined ? explicit : !defaultCollapsed
  }

  function renderSessionRow(session: SessionSummary) {
    const isActive = activeSessionId === session.sessionId
    const title = session.title || '未命名会话'
    return (
      <div key={session.sessionId} className={`ada-session-row${isActive ? ' active' : ''}`}>
        <button
          type="button"
          className="ada-session-link"
          title={title}
          onClick={() => navigate({ name: 'chat', sessionId: session.sessionId })}
        >
          {title}
        </button>
        <button
          type="button"
          className="icon-button ada-session-delete"
          aria-label={`删除会话 ${title}`}
          onClick={() => onRequestDelete(session)}
        >
          <Trash2 size={13} />
        </button>
      </div>
    )
  }

  return (
    <aside className={`ada-sidebar${collapsed ? ' is-collapsed' : ''}`} aria-label="主导航">
      <nav className="ada-nav-group">
        {nav.map(({ label, icon: Icon, active, go }) => (
          <button
            key={label}
            type="button"
            className={`ada-nav-item${active ? ' active' : ''}`}
            title={collapsed ? label : undefined}
            aria-label={label}
            onClick={go}
          >
            <Icon size={16} />
            {!collapsed && <span className="ada-nav-label">{label}</span>}
          </button>
        ))}
      </nav>

      {!collapsed ? (
        <div className="ada-chats-region">
          <div className="ada-chats-head" ref={groupMenuRef}>
            <span className="ada-chats-title">历史记录</span>
            <div className="ada-chats-actions" data-open={searchOpen || groupMenuOpen || undefined}>
              <button
                type="button"
                className="ada-chats-icon-btn"
                aria-label="搜索会话"
                title="搜索会话"
                onClick={() => {
                  setSearchOpen((prev) => {
                    if (prev) setQuery('')
                    return !prev
                  })
                }}
              >
                <Search size={13} />
              </button>
              <button
                type="button"
                className="ada-chats-icon-btn"
                aria-label="分组方式"
                aria-expanded={groupMenuOpen}
                title="分组方式"
                onClick={() => setGroupMenuOpen((prev) => !prev)}
              >
                <SlidersHorizontal size={13} />
              </button>
            </div>
            {groupMenuOpen && (
              <div className="ada-chats-group-menu" role="menu">
                {GROUP_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`ada-chats-group-opt${groupMode === opt.value ? ' active' : ''}`}
                    onClick={() => {
                      setGroupMode(opt.value)
                      setGroupMenuOpen(false)
                    }}
                  >
                    <span>{opt.label}</span>
                    {groupMode === opt.value && <Check size={12} />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {searchOpen && (
            <div className="ada-chats-search">
              <Search size={12} aria-hidden="true" />
              <input
                autoFocus
                value={query}
                placeholder="搜索历史记录…"
                aria-label="搜索历史记录"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setQuery('')
                    setSearchOpen(false)
                  }
                }}
              />
            </div>
          )}

          <div className="ada-chats-scroll">
            {loading && <div className="history-empty"><Spinner size="sm" /></div>}
            {listError && <div className="history-empty error-text">{listError}</div>}
            {!loading && !listError && filtered.length === 0 && (
              <div className="history-empty">{query.trim() ? '无匹配记录' : '还没有会话'}</div>
            )}

            {groupMode === 'none'
              ? filtered.map(renderSessionRow)
              : groups.map((group) => {
                  const hasActive = Boolean(activeSessionId && group.sessions.some((s) => s.sessionId === activeSessionId))
                  const open = isGroupOpen(group.key, group.defaultCollapsed, hasActive)
                  return (
                    <div key={group.key} className="ada-session-group">
                      <button
                        type="button"
                        className="ada-session-group-header"
                        aria-expanded={open}
                        onClick={() => setToggledGroups((prev) => ({ ...prev, [group.key]: !open }))}
                      >
                        <ChevronRight size={12} className={`ada-session-group-chevron${open ? ' open' : ''}`} />
                        <span className="truncate">{group.label}</span>
                      </button>
                      {open && group.sessions.map(renderSessionRow)}
                    </div>
                  )
                })}

            {nextToken && (
              <button type="button" className="link-button history-more" onClick={onLoadMore}>
                加载更多
              </button>
            )}
          </div>
        </div>
      ) : (
        <span className="spacer" />
      )}

      <div className="ada-sidebar-footer">
        <button
          type="button"
          className={`ada-nav-item${route.name === 'settings' ? ' active' : ''}`}
          style={{ flex: collapsed ? undefined : 1 }}
          title={collapsed ? '设置' : undefined}
          aria-label="设置"
          onClick={() => navigate({ name: 'settings' })}
        >
          <Bolt size={16} />
          {!collapsed && <span className="ada-nav-label">设置</span>}
        </button>
        <button
          type="button"
          className="ada-footer-collapse-btn"
          aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
          title={collapsed ? '展开侧边栏' : '收起侧边栏'}
          onClick={onToggleCollapse}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>
    </aside>
  )
}
