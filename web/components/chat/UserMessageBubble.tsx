// Ada user message bubble with expand toggle and copy action.
import { Check, ChevronDown, ChevronUp, Copy } from 'lucide-react'
import { useState } from 'react'

const COLLAPSE_THRESHOLD = 240

export function UserMessageBubble({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)
  const long = text.length > COLLAPSE_THRESHOLD
  const shown = long && !expanded ? `${text.slice(0, COLLAPSE_THRESHOLD)}…` : text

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
    <div className="aw-user-msg">
      <div className="aw-user-bubble">
        <div>{shown}</div>
        {long && (
          <button
            type="button"
            className="aw-user-expand-btn"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {expanded ? '收起' : '展开全部'}
          </button>
        )}
      </div>
      <div className="aw-user-msg-actions" aria-label="用户消息操作">
        <button
          type="button"
          className="aw-msg-icon-btn"
          aria-label="复制消息"
          title="复制消息"
          onClick={() => void copy()}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>
      </div>
    </div>
  )
}
