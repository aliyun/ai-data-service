// Ada assistant message rendering with code cards, actions, and follow-up suggestions.
// Security preserved: raw HTML stays disabled and remote images render as links.
import { ArrowUpRight, Check, Copy, RefreshCw } from 'lucide-react'
import { isValidElement, useMemo, useState, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { splitAnalysisActions } from '../../lib/chat-stream-model.ts'

function CodeCard({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false)
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard may be unavailable outside secure context.
    }
  }
  return (
    <div className="aw-code-card">
      <div className="aw-code-card-head">
        <span className="aw-code-card-lang">{language || 'text'}</span>
        <button type="button" className="aw-code-card-copy" onClick={() => void copy()}>
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  )
}

function extractCode(children: ReactNode): { language: string; code: string } {
  if (isValidElement<{ className?: string; children?: ReactNode }>(children)) {
    const className = children.props.className ?? ''
    const match = /language-([\w-]+)/.exec(className)
    const raw = String(children.props.children ?? '').replace(/\n$/, '')
    return { language: match?.[1] ?? 'text', code: raw }
  }
  return { language: 'text', code: String(children ?? '') }
}

export function AssistantMessage({
  text,
  active,
  onRegenerate,
  onSelectQuestion,
}: {
  text: string
  active: boolean
  onRegenerate?: () => void
  onSelectQuestion?: (question: string) => void
}) {
  const [copied, setCopied] = useState(false)
  const { content, questions } = useMemo(() => splitAnalysisActions(text, active), [text, active])

  async function copyAll(): Promise<void> {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard may be unavailable outside secure context.
    }
  }

  return (
    <div className="aw-assistant-msg">
      <div className="markdown">
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
            img: ({ src, alt }) => (typeof src === 'string' ? <a href={src} target="_blank" rel="noopener noreferrer">{alt || src}</a> : null),
            pre: ({ children }) => {
              const { language, code } = extractCode(children)
              return <CodeCard language={language} code={code} />
            },
          }}
        >
          {content}
        </Markdown>
      </div>

      {!active && content.trim() && (
        <div className="aw-assistant-toolbar" aria-label="回复操作">
          <button
            type="button"
            className="aw-msg-icon-btn"
            aria-label="复制回复"
            title="复制回复"
            onClick={() => void copyAll()}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? '已复制' : '复制'}</span>
          </button>
          {onRegenerate && (
            <button
              type="button"
              className="aw-msg-icon-btn"
              aria-label="重新生成"
              title="重新生成"
              onClick={onRegenerate}
            >
              <RefreshCw size={13} />
              <span>重新生成</span>
            </button>
          )}
        </div>
      )}

      {!active && questions.length > 0 && (
        <div className="aw-followup-list" aria-label="推荐追问">
          {questions.map((question) => (
            <button
              key={question}
              type="button"
              className="aw-followup-chip"
              disabled={!onSelectQuestion}
              onClick={() => onSelectQuestion?.(question)}
            >
              <span className="aw-followup-text">{question}</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
