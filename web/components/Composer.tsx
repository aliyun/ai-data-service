// Ada Prompt Composer: 2px lilac edge, 20px radius, 32px gradient send orb.
import { ArrowUp, Square } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

export function Composer({
  value,
  onChange,
  onSend,
  onStop,
  canSend,
  running,
  placeholder,
  leftSlot,
  rightSlot,
  footer,
  variant,
}: {
  value: string
  onChange: (value: string) => void
  onSend: () => void
  onStop?: () => void
  canSend: boolean
  running: boolean
  placeholder: string
  leftSlot?: ReactNode
  rightSlot?: ReactNode
  footer?: ReactNode
  variant: 'home' | 'session'
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 240)}px`
  }, [value])

  return (
    <div className={`aw-prompt-composer is-${variant}`}>
      <textarea
        ref={ref}
        rows={variant === 'home' ? 3 : 1}
        value={value}
        placeholder={placeholder}
        aria-label="输入消息"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            if (canSend) onSend()
          }
        }}
      />
      <div className="aw-prompt-footer">
        <div className="aw-prompt-left">{leftSlot ?? footer}</div>
        <div className="aw-prompt-right">
          {rightSlot}
          {running && onStop ? (
            <button type="button" className="aw-prompt-send-orb" aria-label="停止" onClick={onStop}>
              <Square size={12} fill="currentColor" />
            </button>
          ) : (
            <button type="button" className="aw-prompt-send-orb" aria-label="发送" disabled={!canSend} onClick={onSend}>
              <ArrowUp size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
