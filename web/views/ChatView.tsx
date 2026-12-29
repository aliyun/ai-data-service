// Ada Welcome stage + Conversation view.
import { ArrowDown, ArrowLeftRight, BadgeCheck, Check, Plus, RefreshCw, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Composer } from '../components/Composer.tsx'
import { InteractionCard } from '../components/InteractionCard.tsx'
import { MessageBlock } from '../components/Messages.tsx'
import { ModelSelector } from '../components/chat/ModelSelector.tsx'
import { ThinkingBubble } from '../components/chat/TurnProcess.tsx'
import { TypewriterText } from '../components/chat/TypewriterText.tsx'
import { WelcomeAgentDeck } from '../components/chat/WelcomeAgentDeck.tsx'
import { WelcomeGuideScroller } from '../components/chat/WelcomeGuideScroller.tsx'
import { Dialog, ErrorBanner, Spinner } from '../components/ui.tsx'
import {
  createSession,
  getSession,
  getSessionModel,
  listAgents,
  listModels,
  setSessionModel,
  type AgentSummary,
  type ModelInfo,
  type SessionModel,
} from '../lib/ada.ts'
import { agentMascotBgVar, agentMascotUrl } from '../lib/ada-assets.ts'
import { filterAndRankAgents, pickDefaultAgentName, resolveAgentDisplayName } from '../lib/agent-selection.ts'
import { errorText } from '../lib/api.ts'
import { normalizeBaseModelId } from '../lib/chat-stream-model.ts'
import { getController } from '../lib/controllers.ts'
import { navigate } from '../lib/route.ts'
import { toDisplayBlocks } from '../lib/session-state.ts'

export function ChatView({ sessionId, initialAgent, initialPrompt, onSessionsChanged }: {
  sessionId?: string
  initialAgent?: string
  initialPrompt?: string
  onSessionsChanged: () => Promise<void>
}) {
  return sessionId
    ? <Conversation key={sessionId} sessionId={sessionId} onSessionsChanged={onSessionsChanged} />
    : <Welcome {...(initialAgent ? { initialAgent } : {})} {...(initialPrompt ? { initialPrompt } : {})} onSessionsChanged={onSessionsChanged} />
}

const DEMO_SCENARIOS = [
  { label: '审批演示', prompt: '请演示工具审批流程：审批删除临时表' },
  { label: '提问演示', prompt: '请先向我提问确认分析范围' },
  { label: '断流恢复', prompt: '请演示断流自动续传恢复' },
  { label: '长输出停止', prompt: '请输出一段很慢很长的内容方便测试停止' },
]

function Welcome({ initialAgent, initialPrompt, onSessionsChanged }: { initialAgent?: string; initialPrompt?: string; onSessionsChanged: () => Promise<void> }) {
  const [agents, setAgents] = useState<AgentSummary[]>()
  const [models, setModels] = useState<ModelInfo[]>([])
  const [agentName, setAgentName] = useState(initialAgent ?? '')
  const [modelId, setModelId] = useState('')
  const [approvalMode, setApprovalMode] = useState<'default' | 'yolo'>('default')
  const [deckOpen, setDeckOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [draft, setDraft] = useState(initialPrompt ?? '')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const stageRef = useRef<HTMLElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const addRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (initialAgent) setAgentName(initialAgent)
  }, [initialAgent])

  useEffect(() => {
    if (initialPrompt !== undefined) setDraft(initialPrompt)
  }, [initialPrompt])

  useEffect(() => {
    let live = true
    listAgents()
      .then((list) => {
        if (!live) return
        setAgents(list)
        setAgentName((current) => current || pickDefaultAgentName(list))
      })
      .catch((reason: unknown) => live && setError(errorText(reason)))
    listModels().then((list) => live && setModels(list)).catch(() => undefined)
    return () => {
      live = false
    }
  }, [])

  // Sync composer frame height so the guide strip shifts down dynamically when text wraps.
  useEffect(() => {
    const frame = frameRef.current
    const stage = stageRef.current
    if (!frame || !stage || typeof ResizeObserver === 'undefined') return
    const sync = () => stage.style.setProperty('--aw-welcome-composer-height', `${frame.offsetHeight}px`)
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(frame)
    return () => {
      observer.disconnect()
      stage.style.removeProperty('--aw-welcome-composer-height')
    }
  }, [])

  useEffect(() => {
    if (!addOpen) return
    function onDocClick(event: MouseEvent): void {
      if (!addRef.current?.contains(event.target as Node)) setAddOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [addOpen])

  const agent = agents?.find((item) => item.name === agentName)
  const displayName = resolveAgentDisplayName(agent, 'Ada')

  async function sendText(rawText: string): Promise<void> {
    const text = rawText.trim()
    if (!text || !agentName || sending) return
    setSending(true)
    setError('')
    try {
      const sessionId = await createSession(agentName, approvalMode)
      if (modelId) await setSessionModel(sessionId, modelId)
      const controller = getController(sessionId, () => void onSessionsChanged())
      controller.prompt(text)
      navigate({ name: 'chat', sessionId })
      void onSessionsChanged()
    } catch (reason) {
      setError(errorText(reason))
      setSending(false)
    }
  }

  return (
    <div className="aw-welcome-viewport">
      <section ref={stageRef} className="aw-welcome-stage" data-agent-deck-open={deckOpen || undefined}>
        <WelcomeAgentDeck
          activeAgent={agent}
          agents={agents ?? []}
          open={deckOpen}
          onOpenChange={setDeckOpen}
          onSelect={(name) => setAgentName(name)}
          onOpenPicker={() => setPicking(true)}
          disabled={!agents?.length || sending}
        />

        <h2 className="aw-welcome-heading-page">
          <span className="aw-welcome-title">
            <TypewriterText text={`Hello, 我是 ${displayName}`} speedMs={42} />
          </span>
          <span className="aw-welcome-subtitle">{agent?.description?.trim() || '多智能体协同完成复杂数据任务'}</span>
        </h2>

        <div ref={frameRef} className="aw-welcome-composer-frame">
          <Composer
            variant="home"
            value={draft}
            onChange={setDraft}
            onSend={() => void sendText(draft)}
            canSend={Boolean(draft.trim() && agentName && !sending)}
            running={false}
            placeholder={`@${displayName},`}
            leftSlot={
              <>
                <div className="aw-composer-add-wrap" ref={addRef}>
                  <button
                    type="button"
                    className="aw-composer-add-btn"
                    aria-label="更多操作与演示场景"
                    aria-expanded={addOpen}
                    onClick={() => setAddOpen((prev) => !prev)}
                  >
                    <Plus size={18} strokeWidth={1.6} />
                  </button>
                  {addOpen && (
                    <div className="aw-composer-add-popover" role="menu">
                      <span className="aw-composer-add-section">审批模式</span>
                      <button
                        type="button"
                        className="aw-composer-add-item"
                        onClick={() => { setApprovalMode('default'); setAddOpen(false) }}
                      >
                        <span>操作前询问</span>
                        {approvalMode === 'default' && <Check size={13} />}
                      </button>
                      <button
                        type="button"
                        className="aw-composer-add-item"
                        onClick={() => { setApprovalMode('yolo'); setAddOpen(false) }}
                      >
                        <span>自动批准操作</span>
                        {approvalMode === 'yolo' && <Check size={13} />}
                      </button>
                      <div className="aw-composer-add-sep" />
                      <span className="aw-composer-add-section">本地演示场景</span>
                      {DEMO_SCENARIOS.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          className="aw-composer-add-item"
                          onClick={() => {
                            setAddOpen(false)
                            setDraft(item.prompt)
                            void sendText(item.prompt)
                          }}
                        >
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="aw-composer-agent-chip"
                  disabled={!agents?.length}
                  onClick={() => setPicking(true)}
                >
                  <span
                    className="aw-composer-agent-mark"
                    style={{ background: agentMascotBgVar(agent ?? { name: agentName || 'ada', official: true }) }}
                  >
                    <img src={agentMascotUrl(agent ?? { name: agentName || 'ada', official: true })} alt="" draggable={false} />
                  </span>
                  <span className="aw-composer-agent-label">{displayName}</span>
                  <ArrowLeftRight size={13} className="aw-composer-agent-switch-glyph" aria-hidden="true" />
                </button>
              </>
            }
            rightSlot={
              models.length > 0 ? (
                <ModelSelector
                  variant="ghost"
                  models={models}
                  selectedModelId={modelId}
                  allowDefault
                  disabled={sending}
                  onChange={(nextId) => setModelId(nextId)}
                />
              ) : null
            }
          />
        </div>

        {(sending || error || approvalMode === 'yolo') && (
          <div className="aw-welcome-status-slot">
            {sending && <div className="welcome-status"><Spinner size="sm" />正在创建会话…</div>}
            {!sending && error && <ErrorBanner message={error} />}
            {!sending && !error && approvalMode === 'yolo' && (
              <span className="welcome-warning" style={{ width: 'auto' }}>当前已开启自动批准模式</span>
            )}
          </div>
        )}

        <WelcomeGuideScroller
          disabled={!agentName || sending}
          onPickPrompt={(prompt) => {
            setDraft(prompt)
            void sendText(prompt)
          }}
        />
      </section>

      {picking && agents && (
        <AgentPicker
          agents={agents}
          selected={agentName}
          onSelect={(name) => {
            setAgentName(name)
            setPicking(false)
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  )
}

function AgentPicker({ agents, selected, onSelect, onClose }: {
  agents: AgentSummary[]
  selected: string
  onSelect: (name: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => filterAndRankAgents(agents, query), [agents, query])
  return (
    <Dialog title="选择智能体" onClose={onClose}>
      <div className="dialog-body">
        <div className="search-box">
          <Search size={16} />
          <input value={query} placeholder="按名称、ID 或描述搜索智能体" aria-label="搜索智能体" onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div className="picker-list">
          {filtered.map((agent) => (
            <button key={agent.name} type="button" className={`picker-item${agent.name === selected ? ' selected' : ''}`} onClick={() => onSelect(agent.name)}>
              <img
                className="aw-agent-card-logo"
                style={{ width: 38, height: 38, borderRadius: 999 }}
                src={agentMascotUrl(agent)}
                alt=""
              />
              <span className="picker-text" style={{ flex: 1 }}>
                <span className="picker-name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="truncate">{resolveAgentDisplayName(agent)}</span>
                  {agent.official && (
                    <span className="aw-official-badge"><BadgeCheck size={12} />官方</span>
                  )}
                </span>
                <span className="picker-description">{agent.description || agent.name}</span>
              </span>
            </button>
          ))}
          {filtered.length === 0 && <div className="empty">没有匹配的智能体</div>}
        </div>
      </div>
    </Dialog>
  )
}

function Conversation({ sessionId, onSessionsChanged }: { sessionId: string; onSessionsChanged: () => Promise<void> }) {
  const controller = useMemo(() => getController(sessionId, () => void onSessionsChanged()), [sessionId, onSessionsChanged])
  const view = useSyncExternalStore(controller.subscribe, controller.getView)
  const [draft, setDraft] = useState('')
  const [title, setTitle] = useState('')
  const [sessionAgentName, setSessionAgentName] = useState('')
  const [agents, setAgents] = useState<AgentSummary[]>([])
  const [models, setModels] = useState<ModelInfo[]>([])
  const [model, setModel] = useState<SessionModel>()
  const [modelError, setModelError] = useState('')
  const [showScrollBottom, setShowScrollBottom] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)

  useEffect(() => {
    if (controller.getView().phase === 'loading' || controller.getView().phase === 'idle') controller.open()
  }, [controller])

  const running = view.phase === 'running' || view.phase === 'cancelling' || view.phase === 'reconnecting'
  const idle = view.phase === 'idle'

  useEffect(() => {
    let live = true
    getSession(sessionId)
      .then((session) => {
        if (!live) return
        setTitle(session.title)
        setSessionAgentName(session.agentName)
      })
      .catch(() => undefined)
    getSessionModel(sessionId).then((value) => live && setModel(value)).catch(() => undefined)
    listModels().then((list) => live && setModels(list)).catch(() => undefined)
    listAgents().then((list) => live && setAgents(list)).catch(() => undefined)
    return () => {
      live = false
    }
  }, [sessionId, idle])

  useEffect(() => {
    if (view.restoredDraft) setDraft(view.restoredDraft)
  }, [view.restoredDraft])

  useEffect(() => {
    const element = scroller.current
    if (element && pinned.current) element.scrollTop = element.scrollHeight
  }, [view.items, view.interactions])

  const blocks = useMemo(() => toDisplayBlocks(view.items), [view.items])
  const lastBlock = blocks.at(-1)
  const awaitingInput = view.interactions.length > 0
  const boundAgent = agents.find((a) => a.name === sessionAgentName)
  const agentIdentity = boundAgent ?? { name: sessionAgentName || 'ada', ...(sessionAgentName ? {} : { displayName: 'Ada' }), official: true }
  const lastUserText = useMemo(() => {
    const idx = view.items.findLastIndex((item) => item.type === 'user')
    const item = idx >= 0 ? view.items[idx] : undefined
    return item?.type === 'user' ? item.text : ''
  }, [view.items])

  function send(): void {
    const text = draft.trim()
    if (!text || !idle || awaitingInput) return
    pinned.current = true
    setDraft('')
    controller.prompt(text)
  }

  async function changeModel(modelId: string, thinkingLevel?: string): Promise<void> {
    setModelError('')
    try {
      setModel(await setSessionModel(sessionId, modelId, thinkingLevel))
    } catch (reason) {
      setModelError(errorText(reason))
      getSessionModel(sessionId).then(setModel).catch(() => undefined)
    }
  }

  const modelOptions = model && !models.some((item) => item.id === model.modelId || item.id === normalizeBaseModelId(model.modelId))
    ? [{ id: model.modelId, displayName: model.modelId }, ...models]
    : models

  return (
    <div className="conversation">
      <div className="aw-conversation-head">
        <div className="aw-conversation-identity">
          <img
            className="aw-conversation-logo"
            src={agentMascotUrl(boundAgent ?? { name: sessionAgentName || 'ada', official: true })}
            alt=""
          />
          <div className="aw-conversation-title-wrap">
            <h1 className="aw-conversation-title">{title || '会话'}</h1>
            {sessionAgentName && (
              <button
                type="button"
                className="aw-conversation-agent-link"
                onClick={() => navigate({ name: 'agents', agent: sessionAgentName })}
              >
                {resolveAgentDisplayName(boundAgent, sessionAgentName)}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="aw-scroll-wrap">
      <div
        className="conversation-scroll"
        ref={scroller}
        onScroll={(event) => {
          const element = event.currentTarget
          const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 80
          pinned.current = nearBottom
          setShowScrollBottom(!nearBottom)
        }}
      >
        <div className="conversation-column">
          {view.phase === 'loading' && view.items.length === 0 && <div className="conversation-loading"><Spinner /></div>}
          {blocks.map((block, index) => {
            const isLastAgent = idle && !awaitingInput && block.kind === 'item' && block.item.type === 'agent' && index === blocks.length - 1
            return (
              <MessageBlock
                key={block.kind === 'process' ? block.id : block.item.id}
                block={block}
                active={running && block === lastBlock}
                waiting={awaitingInput && block === lastBlock}
                agent={agentIdentity}
                {...(isLastAgent && lastUserText ? { onRegenerate: () => { pinned.current = true; controller.prompt(lastUserText) } } : {})}
                {...(isLastAgent ? { onSelectQuestion: (question: string) => { pinned.current = true; controller.prompt(question) } } : {})}
              />
            )
          })}
          {view.interactions.map((interaction, index) => (
            <InteractionCard
              key={interaction.requestId}
              interaction={interaction}
              queuePosition={index + 1}
              queueTotal={view.interactions.length}
              onReply={(reply) => controller.reply(reply)}
            />
          ))}
          {(() => {
            const lastIsAgent = lastBlock?.kind === 'item' && lastBlock.item.type === 'agent'
            const lastIsProcess = lastBlock?.kind === 'process'
            if (!running || awaitingInput) return null
            if (view.phase === 'reconnecting' || view.phase === 'cancelling') {
              return <ThinkingBubble agent={agentIdentity} label={statusText(view.phase)} />
            }
            if (!lastIsProcess && !lastIsAgent) {
              return <ThinkingBubble agent={agentIdentity} label={statusText(view.phase)} />
            }
            return null
          })()}
          {view.waitingForDelegation && idle && (
            <ThinkingBubble agent={agentIdentity} label="任务已派发给其他智能体，结果回来后会自动显示…" />
          )}
          {view.phase === 'lost' && (
            <div className="turn-status">
              <button type="button" className="button" onClick={() => controller.reconnect()}><RefreshCw size={14} />重新连接</button>
            </div>
          )}
        </div>
      </div>
      {showScrollBottom && (
        <button
          type="button"
          className="aw-scroll-bottom-btn"
          aria-label="回到底部"
          title="回到底部"
          onClick={() => {
            const el = scroller.current
            if (el) {
              pinned.current = true
              el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
              setShowScrollBottom(false)
            }
          }}
        >
          <ArrowDown size={15} />
        </button>
      )}
      </div>

      <div className="conversation-composer">
        {modelError && <ErrorBanner message={modelError} />}
        {view.composerNotice && <div className="banner banner-info" role="status">{view.composerNotice}</div>}
        <Composer
          variant="session"
          value={draft}
          onChange={setDraft}
          onSend={send}
          onStop={() => void controller.cancel()}
          canSend={Boolean(draft.trim()) && idle && !awaitingInput}
          running={running}
          placeholder={awaitingInput ? '请先处理上方的确认' : '继续追问…'}
          leftSlot={
            sessionAgentName ? (
              <span className="aw-composer-agent-chip" style={{ background: 'transparent', paddingLeft: 0 }}>
                <span
                  className="aw-composer-agent-mark"
                  style={{ background: agentMascotBgVar(boundAgent ?? { name: sessionAgentName }) }}
                >
                  <img src={agentMascotUrl(boundAgent ?? { name: sessionAgentName })} alt="" draggable={false} />
                </span>
                <span className="aw-composer-agent-label">{resolveAgentDisplayName(boundAgent, sessionAgentName)}</span>
              </span>
            ) : null
          }
          rightSlot={
            model && modelOptions.length > 0 ? (
              <ModelSelector
                variant="ghost"
                models={modelOptions}
                selectedModelId={model.modelId}
                thinkingLevel={model.thinkingLevel}
                thinkingLevels={model.thinkingLevels}
                disabled={!idle}
                onChange={(nextModel, nextThinking) => void changeModel(nextModel, nextThinking)}
              />
            ) : null
          }
        />
        <p className="composer-note">以上内容由 AI 生成</p>
      </div>
    </div>
  )
}

function statusText(phase: string): string {
  if (phase === 'cancelling') return '正在停止…'
  if (phase === 'reconnecting') return '连接中断，正在恢复读取…'
  return '处理中…'
}
