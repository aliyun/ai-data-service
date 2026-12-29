// Ada Agent identity card hero using local bundled textures.
import { BookOpen, Plug, Sparkles, Wrench } from 'lucide-react'
import {
  IDENTITY_CARD_TEXTURES,
  IDENTITY_DATA_ANALYSIS_ICON,
  IDENTITY_LANYARD_CLASP,
  RESOURCE_CARD_TEXTURES,
  agentMascotUrl,
} from '../../lib/ada-assets.ts'
import { resolveAgentLogoFile } from '../../lib/agent-logo.ts'
import { navigate } from '../../lib/route.ts'
import { OfficialBadge, OwnerBadge } from '../shared/ManagementShell.tsx'

export interface AgentHeroStat {
  key: string
  label: string
  count: number
  onActivate: () => void
}

export interface AgentHeroResourceItem {
  kind: 'skills' | 'mcp' | 'connectors' | 'knowledgeBase'
  name: string
}

function identityRoleFor(name: string): string {
  const words = name
    .replace(/^ada[-_]?/i, '')
    .replace(/[-_]?agent$/i, '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => (w.toLowerCase() === 'analysis' ? 'analyst' : w))
  return (words.length > 0 ? words : ['AI', 'agent']).slice(0, 3).join('\n').toUpperCase()
}

function compactText(text: string, maxChars = 28): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  const chars = Array.from(clean)
  return chars.length <= maxChars ? clean : `${chars.slice(0, maxChars).join('')}…`
}

function resourceIcon(kind: AgentHeroResourceItem['kind']) {
  if (kind === 'skills') return <Sparkles size={11} aria-hidden="true" />
  if (kind === 'mcp') return <Wrench size={11} aria-hidden="true" />
  if (kind === 'connectors') return <Plug size={11} aria-hidden="true" />
  return <BookOpen size={11} aria-hidden="true" />
}

export function AgentDetailHero({
  name,
  displayName,
  description,
  official,
  visibilityLabel,
  stats,
  resources,
  suggestedQuestions,
}: {
  name: string
  displayName: string
  description: string
  official: boolean
  visibilityLabel: string
  stats: readonly AgentHeroStat[]
  resources: readonly AgentHeroResourceItem[]
  suggestedQuestions: readonly string[]
}) {
  const tone: 'blue' | 'green' | 'orange' =
    name === 'ada-super-agent' ? 'orange' : official ? 'blue' : 'green'
  const idTexture = IDENTITY_CARD_TEXTURES[tone]
  const resTexture = tone === 'green'
    ? RESOURCE_CARD_TEXTURES.green
    : tone === 'orange'
      ? RESOURCE_CARD_TEXTURES.orange
      : undefined
  const usesDataAnalysisIcon = resolveAgentLogoFile({ name, displayName, official }) === 'data-analysis.png'
  const identityImg = usesDataAnalysisIcon ? IDENTITY_DATA_ANALYSIS_ICON : agentMascotUrl({ name, displayName, official })
  const titleText = displayName || name
  const roleLabel = identityRoleFor(name || 'new-agent')
  const visibleStats = stats.filter((s) => s.count > 0)
  const visibleResources = resources.slice(0, 4)
  const overflow = Math.max(0, resources.length - visibleResources.length)

  const faqRows = [
    suggestedQuestions.slice(0, 2),
    suggestedQuestions.slice(2, 4),
  ].filter((row) => row.length > 0)

  return (
    <section className="aw-agent-hero" data-testid="agent-detail-hero">
      <div className="aw-agent-hero-left">
        <div className="aw-agent-hero-title-row">
          <img className="aw-agent-hero-logo" src={agentMascotUrl({ name, displayName, official })} alt="" />
          <h1 className="aw-agent-hero-title">{titleText}</h1>
          {official ? <OfficialBadge /> : <OwnerBadge label={visibilityLabel} />}
        </div>

        <div className="aw-agent-hero-meta">
          <span>标识：<code>{name || '未命名'}</code></span>
          <span>·</span>
          <span>{visibilityLabel}</span>
        </div>

        <p className="aw-agent-hero-desc">{description || '暂无描述'}</p>

        {visibleStats.length > 0 && (
          <ul className="aw-agent-hero-stats" aria-label="挂载能力统计">
            {visibleStats.map((stat) => (
              <li key={stat.key} className="aw-agent-hero-stat-item">
                <button type="button" className="aw-agent-hero-stat-btn" onClick={stat.onActivate}>
                  <span className="aw-agent-hero-stat-label">{stat.label}</span>
                  <span className="aw-agent-hero-stat-value">{stat.count}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="aw-agent-hero-right">
        {faqRows.length > 0 && (
          <div className="aw-agent-faq-watermarks">
            {faqRows.map((row, rowIdx) => (
              <div key={rowIdx} className="aw-agent-faq-row">
                {row.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="aw-agent-faq-pill"
                    title={`用此问题发起对话：${q}`}
                    onClick={() => navigate({ name: 'chat', agent: name, prompt: q })}
                  >
                    <span className="aw-agent-faq-bullet" aria-hidden="true" />
                    <span>{q}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}

        <div className="aw-hero-stack" tabIndex={0} role="group" aria-label="智能体身份卡与资源卡">
          <img className="aw-hero-lanyard" src={IDENTITY_LANYARD_CLASP} alt="" aria-hidden="true" />

          {visibleResources.length > 0 && (
            <article
              className="aw-hero-resource-card"
              style={resTexture ? { backgroundImage: `url("${resTexture}")` } : undefined}
            >
              <span className="aw-hero-resource-hole" aria-hidden="true" />
              <ul className="aw-hero-resource-list">
                {visibleResources.map((item) => (
                  <li key={`${item.kind}:${item.name}`} className="aw-hero-resource-pill" title={item.name}>
                    {resourceIcon(item.kind)}
                    <span>{item.name}</span>
                  </li>
                ))}
              </ul>
              {overflow > 0 && <span className="aw-hero-resource-overflow">+{overflow}</span>}
            </article>
          )}

          <article
            className="aw-hero-identity-card"
            style={{ backgroundImage: `url("${idTexture}")` }}
          >
            <span className="aw-hero-identity-avatar">
              <img src={identityImg} alt="" />
            </span>
            <p className="aw-hero-identity-role">{roleLabel}</p>
            <span className="aw-hero-identity-rule" aria-hidden="true" />
            <h2 className="aw-hero-identity-name">{titleText}</h2>
            <p className="aw-hero-identity-desc">{compactText(description || '智能数据助手')}</p>
          </article>
        </div>
      </div>
    </section>
  )
}
