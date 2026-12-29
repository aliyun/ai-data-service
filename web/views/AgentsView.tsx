// Ada-styled Agents catalog and detail view.
import { MessageSquare, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AgentDetailPage } from '../components/agents/AgentDetailPage.tsx'
import { ManagementShell, OfficialBadge, OwnerBadge } from '../components/shared/ManagementShell.tsx'
import { ErrorBanner, Spinner } from '../components/ui.tsx'
import { listAgents, type AgentSummary } from '../lib/ada.ts'
import { agentMascotUrl } from '../lib/ada-assets.ts'
import { filterAndRankAgents, resolveAgentDisplayName } from '../lib/agent-selection.ts'
import { errorText } from '../lib/api.ts'
import { navigate } from '../lib/route.ts'

type Tab = 'all' | 'custom' | 'official'

export function AgentsView({
  agentName,
  mode,
  onAgentsChanged,
}: {
  agentName?: string
  mode?: 'new'
  onAgentsChanged?: () => Promise<void>
}) {
  if (mode === 'new') {
    return <AgentDetailPage mode="new" onChanged={onAgentsChanged ?? (async () => undefined)} />
  }
  if (agentName) {
    return <AgentDetailPage mode="detail" agentName={agentName} onChanged={onAgentsChanged ?? (async () => undefined)} />
  }
  return <AgentsList onAgentsChanged={onAgentsChanged} />
}

function AgentsList({ onAgentsChanged }: { onAgentsChanged?: (() => Promise<void>) | undefined }) {
  const [agents, setAgents] = useState<AgentSummary[]>()
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [query, setQuery] = useState('')

  const refresh = useCallback(async () => {
    try {
      setAgents(await listAgents())
      setError('')
    } catch (reason) {
      setError(errorText(reason))
    }
  }, [])

  useEffect(() => {
    void refresh()
    void onAgentsChanged?.()
  }, [refresh, onAgentsChanged])

  const counts = useMemo(() => {
    const list = agents ?? []
    const official = list.filter((a) => a.official).length
    return { all: list.length, official, custom: list.length - official }
  }, [agents])

  const visible = useMemo(() => {
    const scoped = (agents ?? []).filter((agent) => {
      if (tab === 'official') return agent.official
      if (tab === 'custom') return !agent.official
      return true
    })
    return filterAndRankAgents(scoped, query)
  }, [agents, tab, query])

  return (
    <ManagementShell<Tab>
      title="智能体"
      subtitle="管理个人与官方智能体，点击卡片查看身份档案与挂载能力"
      tabs={[
        { value: 'all', label: '全部', count: counts.all },
        { value: 'custom', label: '我的智能体', count: counts.custom },
        { value: 'official', label: '官方智能体', count: counts.official },
      ]}
      tabValue={tab}
      onTabChange={setTab}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="搜索智能体名称、标识或描述"
      rightActions={
        <button type="button" className="button button-primary" onClick={() => navigate({ name: 'agents', mode: 'new' })}>
          <Plus size={16} />新建智能体
        </button>
      }
    >
      {error && <ErrorBanner message={error} />}
      {!agents && !error && <div className="page-loading"><Spinner /></div>}
      {agents && visible.length === 0 && <div className="empty">没有符合条件的智能体</div>}
      <div className="aw-agent-grid">
        {visible.map((agent) => (
          <article
            key={agent.name}
            className="aw-agent-card"
            role="button"
            tabIndex={0}
            onClick={() => navigate({ name: 'agents', agent: agent.name })}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                navigate({ name: 'agents', agent: agent.name })
              }
            }}
          >
            <div className="aw-agent-card-top">
              <img className="aw-agent-card-logo" src={agentMascotUrl(agent)} alt="" />
              <div className="aw-agent-card-meta">
                <div className="aw-agent-card-name-row">
                  <span className="aw-agent-card-title">{resolveAgentDisplayName(agent)}</span>
                  <div className="aw-agent-card-badge-slot">
                    <span className="aw-agent-card-badge">
                      {agent.official ? <OfficialBadge /> : <OwnerBadge label="我的" />}
                    </span>
                    <button
                      type="button"
                      className="aw-agent-card-chat-btn"
                      onClick={(event) => {
                        event.stopPropagation()
                        navigate({ name: 'chat', agent: agent.name })
                      }}
                    >
                      <MessageSquare size={12} />对话
                    </button>
                  </div>
                </div>
                <span className="aw-agent-card-id">{agent.name}</span>
              </div>
            </div>
            <p className="aw-agent-card-desc">{agent.description || '暂无描述'}</p>
          </article>
        ))}
      </div>
    </ManagementShell>
  )
}
