// Dashboard version history dropdown powered by ListDashboardVersions.
import { ChevronDown, History } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatDashboardTime } from '../../lib/dashboard-model.ts'
import type { DashboardVersionItem } from '../../lib/dashboard.ts'

export function DashboardVersionHistory({
  versions,
  currentVersion,
  latestVersion,
  publishedVersion,
  onSelectVersion,
  onOpen,
}: {
  versions: readonly DashboardVersionItem[]
  currentVersion: string
  latestVersion: string
  publishedVersion: string | null
  onSelectVersion: (version: string) => void
  onOpen: () => void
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

  return (
    <div className="dash-history-wrap" ref={rootRef}>
      <button
        type="button"
        className="button button-small"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) onOpen()
        }}
      >
        <History size={14} />
        v{currentVersion}
        <ChevronDown size={13} />
      </button>

      {open && (
        <div className="dash-history-popover" role="menu" aria-label="版本历史">
          {versions.length === 0 ? (
            <div className="history-empty">暂无历史版本</div>
          ) : versions.map((item) => (
            <button
              key={item.version}
              type="button"
              className={`dash-history-item${item.version === currentVersion ? ' selected' : ''}`}
              onClick={() => {
                onSelectVersion(item.version)
                setOpen(false)
              }}
            >
              <div className="dash-history-item-head">
                <span>v{item.version}</span>
                {item.version === latestVersion && <span className="dash-status-badge dash-status-draft">当前</span>}
                {item.version === publishedVersion && <span className="dash-status-badge dash-status-published">已发布</span>}
                {item.changeOrigin === 'AI' && <span className="dash-status-badge dash-status-ai">AI 变更</span>}
              </div>
              {item.commitMessage && <span className="dash-history-msg">{item.commitMessage}</span>}
              <span className="dash-history-time">
                {formatDashboardTime(item.gmtCreate)}
                {item.restoredFromVersion ? ` · 还原自 v${item.restoredFromVersion}` : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
