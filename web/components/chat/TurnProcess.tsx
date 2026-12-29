// Ada conversation turn-process timeline, thinking bubble, trace rail, and tool-call cards.
import {
  Bot,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  Copy,
  Database,
  FilePenLine,
  FileText,
  Globe,
  Loader2,
  ScanSearch,
  Search,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react'
import { useState } from 'react'
import { agentMascotUrl } from '../../lib/ada-assets.ts'
import type { AgentLogoIdentity } from '../../lib/agent-logo.ts'
import { resolveAgentDisplayName } from '../../lib/agent-selection.ts'
import {
  firstLineSummary,
  isSubagentToolCall,
  parseToolTitle,
  resolveProcessSummary,
  resolveToolAction,
  toolInputSummary,
  type ToolActionKey,
} from '../../lib/chat-stream-model.ts'
import type { ChatItem, DisplayBlock } from '../../lib/session-state.ts'

export type ProcessItem = Extract<DisplayBlock, { kind: 'process' }>['items'][number]

function actionIcon(key: ToolActionKey) {
  switch (key) {
    case 'query': return <Database size={14} />
    case 'search': return <Search size={14} />
    case 'execute': return <Terminal size={14} />
    case 'delegate': return <Bot size={14} />
    case 'read': return <FileText size={14} />
    case 'edit':
    case 'write': return <FilePenLine size={14} />
    case 'fetch': return <Globe size={14} />
    case 'delete': return <Trash2 size={14} />
    case 'analyze': return <ScanSearch size={14} />
    default: return <Wrench size={14} />
  }
}

function StatusGlyph({ status }: { status: string }) {
  if (status === 'completed') return <CircleCheck size={13} className="status-ok" aria-label="已完成" />
  if (status === 'failed') return <CircleAlert size={13} className="status-failed" aria-label="失败" />
  if (status === 'in_progress') return <Loader2 size={13} className="spinner" aria-label="进行中" />
  return <Clock size={13} className="status-pending" aria-label="等待中" />
}

function CopyableBlock({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false)
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard may be unavailable outside secure context.
    }
  }
  return (
    <div className="aw-code-card" style={{ margin: 0 }}>
      <div className="aw-code-card-head">
        <span className="aw-code-card-lang">{label}</span>
        <button type="button" className="aw-code-card-copy" onClick={() => void copy()}>
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre>{text}</pre>
    </div>
  )
}

function ToolTraceRow({ item }: { item: Extract<ChatItem, { type: 'tool' }> }) {
  const [open, setOpen] = useState(false)
  const action = resolveToolAction(item)
  const parsedTitle = parseToolTitle(item.title)
  const summary = toolInputSummary(item.rawInput)
  const subagent = isSubagentToolCall(item)
  const hasDetail = item.rawInput !== undefined || Boolean(item.output)

  return (
    <div className="aw-trace-row">
      <button
        type="button"
        className="aw-trace-line-btn"
        aria-expanded={open}
        disabled={!hasDetail}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="aw-trace-icon">{actionIcon(action.key)}</span>
        <span className="aw-trace-title">{parsedTitle}</span>
        {subagent && <span className="aw-trace-subagent-pill">协同</span>}
        {summary && <span className="aw-trace-summary">{summary}</span>}
        <StatusGlyph status={item.status} />
        {hasDetail && <ChevronRight size={13} className={`aw-turn-chevron${open ? ' open' : ''}`} />}
      </button>
      {open && (
        <div className="aw-trace-rail-content">
          {item.rawInput !== undefined && (
            <CopyableBlock label="输入" text={JSON.stringify(item.rawInput, null, 2)} />
          )}
          {item.output && <CopyableBlock label="输出" text={item.output} />}
        </div>
      )}
    </div>
  )
}

function ThoughtTraceRow({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const preview = firstLineSummary(text)
  return (
    <div className="aw-trace-row">
      <button
        type="button"
        className="aw-trace-line-btn"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="aw-trace-icon"><ScanSearch size={14} /></span>
        <span className="aw-trace-title">思考过程</span>
        {!open && preview && <span className="aw-trace-summary">{preview}</span>}
        <ChevronRight size={13} className={`aw-turn-chevron${open ? ' open' : ''}`} />
      </button>
      {open && (
        <div className="aw-trace-rail-content">
          <div className="aw-thought-prose">{text}</div>
        </div>
      )}
    </div>
  )
}

function PlanTraceCard({ entries }: { entries: readonly { content: string; status: string }[] }) {
  const done = entries.filter((entry) => entry.status === 'completed').length
  return (
    <div className="aw-plan-card">
      <div className="aw-plan-head">
        <span>执行计划</span>
        <span className="aw-plan-progress">{done} / {entries.length}</span>
      </div>
      <ul className="aw-plan-list">
        {entries.map((entry, idx) => (
          <li key={idx} className={`aw-plan-item${entry.status === 'completed' ? ' is-completed' : ''}`}>
            {entry.status === 'completed' ? (
              <CircleCheck size={14} className="status-ok" />
            ) : entry.status === 'in_progress' ? (
              <Loader2 size={14} className="spinner" />
            ) : (
              <CircleDashed size={14} className="status-pending" />
            )}
            <span>{entry.content}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function TurnProcess({
  items,
  active,
  waiting = false,
  agent,
}: {
  items: readonly ProcessItem[]
  active: boolean
  waiting?: boolean
  agent?: AgentLogoIdentity
}) {
  const [userOpen, setUserOpen] = useState<boolean>()
  const open = userOpen ?? active
  const summary = resolveProcessSummary(
    items.map((item) => ({
      type: item.type,
      ...(item.type === 'tool' ? { title: item.title, kind: item.kind, status: item.status } : {}),
    })),
    { active, waiting },
  )
  const resolvedAgent: AgentLogoIdentity = agent ?? { name: 'ada', displayName: 'Ada', official: true }
  const agentLabel = resolveAgentDisplayName(resolvedAgent, 'Ada')

  return (
    <div className="aw-trace">
      <button
        type="button"
        className="aw-turn-process-trigger"
        aria-expanded={open}
        aria-busy={active}
        onClick={() => setUserOpen(!open)}
      >
        <span className="aw-turn-process-leading">
          <img className="aw-turn-agent-avatar" src={agentMascotUrl(resolvedAgent)} alt="" />
          <span className="aw-turn-agent-name">{agentLabel}</span>
          <span
            className={`aw-turn-status-text${active && !waiting ? ' is-running' : ''}${summary.hasError && !active ? ' is-error' : ''}`}
            title={summary.detailLabel}
          >
            {summary.statusLabel}
          </span>
        </span>
        <ChevronRight size={15} className={`aw-turn-chevron${open ? ' open' : ''}`} />
      </button>

      {open && (
        <div className="aw-turn-process-body">
          {items.map((item) => {
            if (item.type === 'tool') return <ToolTraceRow key={item.id} item={item} />
            if (item.type === 'thought') return <ThoughtTraceRow key={item.id} text={item.text} />
            return <PlanTraceCard key={item.id} entries={item.entries} />
          })}
        </div>
      )}
    </div>
  )
}

export function ThinkingBubble({ agent, label = '处理中…' }: { agent?: AgentLogoIdentity; label?: string }) {
  const resolvedAgent: AgentLogoIdentity = agent ?? { name: 'ada', displayName: 'Ada', official: true }
  return (
    <div className="aw-trace">
      <button type="button" className="aw-turn-process-trigger" disabled aria-busy="true">
        <span className="aw-turn-process-leading">
          <img className="aw-turn-agent-avatar" src={agentMascotUrl(resolvedAgent)} alt="" />
          <span className="aw-turn-agent-name">{resolveAgentDisplayName(resolvedAgent, 'Ada')}</span>
          <span className="aw-turn-status-text is-running">{label}</span>
        </span>
      </button>
    </div>
  )
}
