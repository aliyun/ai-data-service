import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ConfigStatus } from '../server/config.ts'
import { SessionSidebar } from './components/layout/SessionSidebar.tsx'
import { ConfirmDialog, ErrorBanner, Spinner } from './components/ui.tsx'
import { deleteSession, listAgents, listSessions, type AgentSummary, type SessionSummary } from './lib/ada.ts'
import { BRAND_LOCKUP_PNG, HEADER_REGION_URL } from './lib/ada-assets.ts'
import { errorText, getConfig, saveRegion } from './lib/api.ts'
import { disposeAllControllers, disposeController } from './lib/controllers.ts'
import { navigate, useRoute } from './lib/route.ts'
import { AgentsView } from './views/AgentsView.tsx'
import { ChatView } from './views/ChatView.tsx'
import { DashboardsView } from './views/DashboardsView.tsx'
import { KnowledgeView } from './views/KnowledgeView.tsx'
import { SettingsView } from './views/SettingsView.tsx'
import { SkillsView } from './views/SkillsView.tsx'

const REGION_NAMES: Readonly<Record<string, string>> = {
  'cn-hangzhou': '华东1（杭州）',
  'cn-shanghai': '华东2（上海）',
  'cn-beijing': '华北2（北京）',
}

const SIDEBAR_STORAGE_KEY = 'openada.sidebar.collapsed'

export function App() {
  const [config, setConfig] = useState<ConfigStatus>()
  const [error, setError] = useState('')

  useEffect(() => {
    getConfig().then(setConfig).catch((reason: unknown) => setError(errorText(reason)))
  }, [])

  if (error) return <div className="center-page"><ErrorBanner message={error} /></div>
  if (!config) return <div className="center-page"><Spinner /></div>
  if (!config.configured) {
    return (
      <div className="setup-page">
        <SettingsView config={config} onChange={setConfig} firstRun />
      </div>
    )
  }
  return <Shell config={config} onConfig={setConfig} />
}

function Shell({ config, onConfig }: { config: ConfigStatus; onConfig: (config: ConfigStatus) => void }) {
  const route = useRoute()
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [agents, setAgents] = useState<AgentSummary[]>([])
  const [nextToken, setNextToken] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<SessionSummary>()
  const [regionError, setRegionError] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const refresh = useCallback(async () => {
    try {
      const page = await listSessions()
      setSessions(page.sessions)
      setNextToken(page.nextToken)
      setListError('')
    } catch (reason) {
      setListError(errorText(reason))
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshAgents = useCallback(async () => {
    try {
      setAgents(await listAgents())
    } catch {
      // Sidebar falls back to raw agentName if ListAgents fails.
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    void refresh()
    void refreshAgents()
  }, [refresh, refreshAgents, config.region])

  const agentsByName = useMemo(
    () => new Map(agents.map((agent) => [agent.name, agent])),
    [agents],
  )

  function toggleSidebar(): void {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors in restricted contexts.
      }
      return next
    })
  }

  async function loadMore(): Promise<void> {
    if (!nextToken) return
    try {
      const page = await listSessions(nextToken)
      setSessions((current) => [...current, ...page.sessions])
      setNextToken(page.nextToken)
    } catch (reason) {
      setListError(errorText(reason))
    }
  }

  async function changeRegion(region: string): Promise<void> {
    try {
      const next = await saveRegion(region)
      disposeAllControllers()
      onConfig(next)
      setRegionError('')
      navigate({ name: 'chat' })
    } catch (reason) {
      setRegionError(errorText(reason))
    }
  }

  async function confirmDelete(session: SessionSummary): Promise<void> {
    await deleteSession(session.sessionId)
    disposeController(session.sessionId)
    setSessions((current) => current.filter((item) => item.sessionId !== session.sessionId))
    if (route.name === 'chat' && route.sessionId === session.sessionId) navigate({ name: 'chat' })
  }

  return (
    <div className="shell">
      <header className="app-header">
        <div className="ada-header-left">
          <a className="ada-brand-lockup" href="#/chat" aria-label="Ada">
            <span className="ada-brand-icon-crop" aria-hidden="true">
              <img src={BRAND_LOCKUP_PNG} alt="" draggable={false} />
            </span>
            {!sidebarCollapsed && (
              <span className="ada-brand-wordmark-crop" aria-hidden="true">
                <img src={BRAND_LOCKUP_PNG} alt="" draggable={false} />
              </span>
            )}
          </a>
        </div>
        <div className="header-right">
          <label className="ada-region-pill">
            <img className="ada-region-icon" src={HEADER_REGION_URL} alt="" aria-hidden="true" />
            <span className="sr-only">地域</span>
            <select value={config.region} onChange={(event) => void changeRegion(event.target.value)} aria-label="地域">
              {config.regions.map((region) => (
                <option key={region} value={region}>{REGION_NAMES[region] ?? region}</option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <div className="app-body">
        <SessionSidebar
          route={route}
          sessions={sessions}
          agentsByName={agentsByName}
          loading={loading}
          listError={listError}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebar}
          {...(nextToken ? { nextToken } : {})}
          onLoadMore={() => void loadMore()}
          onRequestDelete={setPendingDelete}
        />
        <main className="content" key={config.region}>
          {regionError && <ErrorBanner message={regionError} />}
          {route.name === 'chat' && (
            <ChatView
              {...(route.sessionId ? { sessionId: route.sessionId } : {})}
              {...(route.agent ? { initialAgent: route.agent } : {})}
              {...(route.prompt ? { initialPrompt: route.prompt } : {})}
              onSessionsChanged={refresh}
            />
          )}
          {route.name === 'agents' && (
            <AgentsView
              {...(route.agent ? { agentName: route.agent } : {})}
              {...(route.mode ? { mode: route.mode } : {})}
              onAgentsChanged={refreshAgents}
            />
          )}
          {route.name === 'dashboards' && (
            <DashboardsView {...(route.dashboardId ? { dashboardId: route.dashboardId } : {})} />
          )}
          {route.name === 'skills' && <SkillsView />}
          {route.name === 'knowledge' && (
            <KnowledgeView
              {...(route.kb ? { kbName: route.kb } : {})}
              {...(route.tab ? { tab: route.tab } : {})}
              {...(route.item ? { itemId: route.item } : {})}
            />
          )}
          {route.name === 'settings' && <SettingsView config={config} onChange={onConfig} />}
        </main>
      </div>
      {pendingDelete && (
        <ConfirmDialog
          title="删除会话"
          message={`确定删除“${pendingDelete.title || '未命名会话'}”吗？执行中的会话需要先停止。已经发生的外部操作不会被撤销。`}
          confirmLabel="删除"
          onCancel={() => setPendingDelete(undefined)}
          onConfirm={async () => {
            await confirmDelete(pendingDelete)
            setPendingDelete(undefined)
          }}
        />
      )}
    </div>
  )
}
