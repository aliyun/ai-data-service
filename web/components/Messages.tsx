// Delegates conversation stream blocks to Ada's ported TurnProcess, UserMessageBubble, and AssistantMessage.
import { AlertCircle, Info } from 'lucide-react'
import type { AgentLogoIdentity } from '../lib/agent-logo.ts'
import type { ChatItem, DisplayBlock } from '../lib/session-state.ts'
import { AssistantMessage } from './chat/AssistantMessage.tsx'
import { TurnProcess } from './chat/TurnProcess.tsx'
import { UserMessageBubble } from './chat/UserMessageBubble.tsx'

function Notice({ item }: { item: Extract<ChatItem, { type: 'notice' }> }) {
  return (
    <div className={`notice notice-${item.level}`} role={item.level === 'error' ? 'alert' : 'status'}>
      {item.level === 'error' ? <AlertCircle size={14} /> : <Info size={14} />}
      <div>
        <div>{item.text}</div>
        {(item.code || item.requestId) && (
          <div className="notice-meta">{[item.code, item.requestId && `RequestId: ${item.requestId}`].filter(Boolean).join(' · ')}</div>
        )}
      </div>
    </div>
  )
}

export function MessageBlock({
  block,
  active,
  waiting = false,
  agent,
  onRegenerate,
  onSelectQuestion,
}: {
  block: DisplayBlock
  active: boolean
  waiting?: boolean
  agent?: AgentLogoIdentity
  onRegenerate?: () => void
  onSelectQuestion?: (question: string) => void
}) {
  if (block.kind === 'process') {
    return (
      <TurnProcess
        items={block.items}
        active={active}
        waiting={waiting}
        {...(agent ? { agent } : {})}
      />
    )
  }
  const { item } = block
  switch (item.type) {
    case 'user':
      return <UserMessageBubble text={item.text} />
    case 'agent':
      return (
        <AssistantMessage
          text={item.text}
          active={active}
          {...(onRegenerate ? { onRegenerate } : {})}
          {...(onSelectQuestion ? { onSelectQuestion } : {})}
        />
      )
    case 'notice':
      return <Notice item={item} />
    default:
      return null
  }
}
