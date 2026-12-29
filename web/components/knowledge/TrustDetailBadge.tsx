// Interactive ContentTrust pill with anchored popover (mirrors Ada wiki-section-block.tsx DetailBadge).
import { useEffect, useRef, useState } from 'react'
import { trustBadgeInfo, type ContentTrust } from '../../lib/knowledge.ts'

export function TrustDetailBadge({
  trust,
  evidencePaths = [],
}: {
  trust: ContentTrust
  evidencePaths?: readonly string[]
}) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef<HTMLSpanElement>(null)
  const info = trustBadgeInfo(trust)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent): void => {
      if (anchorRef.current && !anchorRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const detailText = evidencePaths.length > 0
    ? `${info.detail}\n依据来源：${evidencePaths.join('、')}`
    : info.detail

  return (
    <span className="ada-popover-anchor" ref={anchorRef}>
      <button
        type="button"
        className={`trust-badge ada-trust-btn ${info.tone}`}
        aria-expanded={open}
        title={detailText}
        onClick={(event) => {
          event.stopPropagation()
          setOpen((prev) => !prev)
        }}
      >
        {info.label}
      </button>
      {open && (
        <div
          className="ada-trust-popover"
          role="dialog"
          aria-label={info.label}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="ada-trust-popover-title">{info.label}</div>
          <p className="ada-trust-popover-body">{detailText}</p>
        </div>
      )}
    </span>
  )
}
