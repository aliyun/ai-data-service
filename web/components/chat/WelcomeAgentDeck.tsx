// Ada Welcome agent deck (full-bleed mascot cards + tucked switch badge).
import { ArrowLeftRight } from 'lucide-react'
import { useRef, type CSSProperties } from 'react'
import type { AgentSummary } from '../../lib/ada.ts'
import { agentMascotBgVar, agentMascotUrl } from '../../lib/ada-assets.ts'
import { resolveAgentDisplayName } from '../../lib/agent-selection.ts'

export function WelcomeAgentDeck({
  activeAgent,
  agents,
  open,
  onOpenChange,
  onSelect,
  onOpenPicker,
  disabled = false,
}: {
  activeAgent: AgentSummary | undefined
  agents: readonly AgentSummary[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (agentName: string) => void
  onOpenPicker: () => void
  disabled?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  const fallback: AgentSummary = activeAgent ?? { name: 'ada-assistant', displayName: 'Ada', description: '', official: true }
  const ordered = agents.length
    ? [
        agents.find((candidate) => candidate.name === fallback.name) ?? fallback,
        ...agents.filter((candidate) => candidate.name !== fallback.name),
      ].slice(0, 4)
    : [fallback]
  const interactive = ordered.length > 1 && !disabled
  const backAgent = ordered.find((candidate) => candidate.name !== fallback.name) ?? ordered[0]

  return (
    <div
      ref={root}
      className="aw-welcome-deck"
      data-deck-open={open || undefined}
      role={interactive ? 'group' : undefined}
      aria-label={interactive ? '常用智能体' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onMouseEnter={() => { if (interactive) onOpenChange(true) }}
      onMouseLeave={() => {
        const focused = document.activeElement
        const keyboardFocus = focused instanceof HTMLElement && focused.matches(':focus-visible')
        if (!keyboardFocus || !root.current?.contains(focused)) onOpenChange(false)
      }}
      onFocus={() => { if (interactive) onOpenChange(true) }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onOpenChange(false)
      }}
      onKeyDown={(event) => {
        if (interactive && !open && event.target === event.currentTarget && ['Enter', ' ', 'ArrowDown', 'ArrowRight'].includes(event.key)) {
          event.preventDefault()
          onOpenChange(true)
        }
        if (event.key === 'Escape') {
          event.stopPropagation()
          root.current?.focus()
          onOpenChange(false)
        }
      }}
    >
      <span aria-hidden="true" className="aw-welcome-deck-card aw-welcome-deck-card-front">
        <span className="aw-welcome-deck-art" style={{ background: agentMascotBgVar(fallback) }}>
          <img className="aw-welcome-deck-fill" src={agentMascotUrl(fallback)} alt="" draggable={false} />
        </span>
        <span className="aw-welcome-deck-caption">{resolveAgentDisplayName(fallback)}</span>
      </span>

      {ordered.map((candidate, index) => (
        <button
          key={candidate.name}
          type="button"
          className="aw-welcome-deck-card aw-welcome-deck-choice"
          data-deck-back={candidate === backAgent || undefined}
          aria-label={resolveAgentDisplayName(candidate)}
          aria-pressed={candidate.name === fallback.name}
          tabIndex={open && interactive ? 0 : -1}
          disabled={!interactive}
          style={{ '--aw-deck-index': index, zIndex: ordered.length - index } as CSSProperties}
          onClick={() => {
            onSelect(candidate.name)
            root.current?.focus()
            onOpenChange(false)
          }}
        >
          <span
            className="aw-welcome-deck-art"
            style={candidate === backAgent && !open ? undefined : { background: agentMascotBgVar(candidate) }}
          >
            <img className="aw-welcome-deck-fill" src={agentMascotUrl(candidate)} alt="" draggable={false} />
          </span>
          <span className="aw-welcome-deck-caption">{resolveAgentDisplayName(candidate)}</span>
        </button>
      ))}

      <div className="aw-welcome-agent-selector">
        <button
          type="button"
          className="aw-welcome-switch-badge"
          aria-label="切换智能体"
          title="切换智能体"
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation()
            onOpenPicker()
          }}
        >
          <ArrowLeftRight size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
