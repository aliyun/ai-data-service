// Model and thinking-level selector supporting ghost and pill variants.
import { Check, ChevronDown, Cpu } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ModelInfo } from '../../lib/ada.ts'
import { normalizeBaseModelId } from '../../lib/chat-stream-model.ts'

const THINKING_LABELS: Readonly<Record<string, string>> = {
  off: '关闭',
  low: '低',
  medium: '中',
  high: '高',
}

export function ModelSelector({
  models,
  selectedModelId,
  thinkingLevel,
  thinkingLevels,
  allowDefault = false,
  disabled = false,
  variant = 'pill',
  onChange,
}: {
  models: readonly ModelInfo[]
  selectedModelId: string
  thinkingLevel?: string
  thinkingLevels?: readonly string[]
  allowDefault?: boolean
  disabled?: boolean
  variant?: 'ghost' | 'pill'
  onChange: (modelId: string, thinkingLevel?: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDocClick(event: MouseEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const normalizedSelected = normalizeBaseModelId(selectedModelId)
  const currentModel = models.find((m) => m.id === selectedModelId)
    ?? models.find((m) => m.id === normalizedSelected)
  const baseLabel = currentModel?.displayName || (selectedModelId ? selectedModelId : '基础')
  const label = variant === 'ghost' ? baseLabel.replace(/文本模型$/, '') : baseLabel
  const levelText = thinkingLevel && thinkingLevel !== 'off' ? ` · ${THINKING_LABELS[thinkingLevel] ?? thinkingLevel}` : ''

  return (
    <div className="aw-model-selector" ref={rootRef}>
      <button
        type="button"
        className={variant === 'ghost' ? 'aw-model-trigger-ghost' : 'aw-pill-trigger'}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="模型与思考强度"
        onClick={() => setOpen((prev) => !prev)}
      >
        {variant === 'pill' && <Cpu size={13} aria-hidden="true" />}
        <span className="truncate">{label}{levelText}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>

      {open && (
        <div className="aw-model-popover" role="dialog" aria-label="选择模型">
          <div className="aw-model-section-label">模型</div>
          <div className="aw-model-list">
            {allowDefault && (
              <button
                type="button"
                className={`aw-model-option${selectedModelId === '' ? ' selected' : ''}`}
                onClick={() => {
                  onChange('', thinkingLevel)
                  setOpen(false)
                }}
              >
                <span>基础（默认）</span>
                {selectedModelId === '' && <Check size={14} />}
              </button>
            )}
            {models.map((model) => {
              const isSelected = model.id === selectedModelId || (normalizedSelected !== '' && model.id === normalizedSelected)
              return (
              <button
                key={model.id}
                type="button"
                className={`aw-model-option${isSelected ? ' selected' : ''}`}
                onClick={() => {
                  onChange(model.id, thinkingLevel)
                  if (!thinkingLevels?.length) setOpen(false)
                }}
              >
                <span className="truncate">{model.displayName}</span>
                {isSelected && <Check size={14} />}
              </button>
              )
            })}
          </div>

          {thinkingLevels && thinkingLevels.length > 0 && (
            <>
              <div className="aw-model-section-label">思考强度</div>
              <div className="aw-thinking-pills" role="radiogroup" aria-label="思考强度">
                {thinkingLevels.map((level) => (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={thinkingLevel === level}
                    className={`aw-thinking-pill${thinkingLevel === level ? ' selected' : ''}`}
                    onClick={() => {
                      onChange(selectedModelId || models[0]?.id || '', level)
                      setOpen(false)
                    }}
                  >
                    {THINKING_LABELS[level] ?? level}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
