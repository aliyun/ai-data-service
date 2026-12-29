// Ada Welcome guide card scroller (219x183 cards, edge fade mask, hover arrows, 6 demo cases).
// Preview thumbnails use CSP-safe token-colored inline SVGs matching the pastel lavender Ada design.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

type PreviewKind = 'trend' | 'bars' | 'donut' | 'checklist' | 'scatter' | 'dashboard'

interface GuideCase {
  id: string
  title: string
  description: string
  tags: string[]
  prompt: string
  preview: PreviewKind
}

const GUIDE_CASES: readonly GuideCase[] = [
  {
    id: 'ada-sales-drop',
    title: '销售异动分析',
    description: '找出销售下降最集中的业务环节，给出可执行的跟进建议',
    tags: ['归因分析', '订单经营'],
    prompt: '最近一周销售额为什么下降？帮我找出主要影响因素，并给出下一步建议。',
    preview: 'trend',
  },
  {
    id: 'ada-order-metric-reconcile',
    title: '订单金额口径对齐',
    description: '用实际订单解释总下单金额与已支付金额的差异',
    tags: ['指标口径', '经营分析'],
    prompt: '总下单金额和已支付金额为什么不一样？用这批数据帮我对齐口径。',
    preview: 'bars',
  },
  {
    id: 'ada-weekly-report',
    title: '经营周报生成',
    description: '汇总订单经营表现，生成周报和适合团队阅读的摘要',
    tags: ['经营周报', '团队摘要'],
    prompt: '生成最近一周的经营周报，再整理一段适合发给团队的摘要。',
    preview: 'donut',
  },
  {
    id: 'ada-key-account-brief',
    title: '重点客户晨报预览',
    description: '生成历史客户晨报，并列出每日推送的配置草案',
    tags: ['客户晨报', '调度草案'],
    prompt: '给我生成一份重点客户经营晨报，并列出每天 9 点自动推送的设置方案。',
    preview: 'checklist',
  },
  {
    id: 'ada-account-health',
    title: '大客户健康排查',
    description: '依据使用变化筛选需要优先跟进的重点客户',
    tags: ['使用变化', '重点客户'],
    prompt: '哪些重点客户的使用情况明显变差了？列出需要优先跟进的客户和依据。',
    preview: 'scatter',
  },
  {
    id: 'ada-sales-dashboard',
    title: '经营看板搭建',
    description: '创建可按日期、区域和渠道交互筛选的订单看板',
    tags: ['交互筛选', '经营看板'],
    prompt: '用这批订单数据做一个经营看板，能按区域和渠道查看销售表现。',
    preview: 'dashboard',
  },
]

function GuidePreviewGraphic({ kind }: { kind: PreviewKind }) {
  if (kind === 'trend') {
    return (
      <svg viewBox="0 0 180 82" aria-hidden="true">
        <text x="10" y="18" fontSize="9.5" fill="var(--aw-home-guide-preview-ink)">Date 09/11</text>
        <rect x="10" y="28" width="160" height="8" rx="4" fill="var(--aw-home-guide-preview-bar-soft)" />
        <rect x="10" y="42" width="128" height="8" rx="4" fill="var(--aw-home-guide-preview-bar-soft)" />
        <path d="M10 72 L42 62 L76 66 L112 46 L146 54 L170 36" fill="none" stroke="var(--aw-home-guide-preview-bar)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="112" cy="46" r="4" fill="var(--aw-home-guide-preview-accent)" />
        <circle cx="170" cy="36" r="4" fill="var(--aw-home-guide-preview-bar)" />
      </svg>
    )
  }
  if (kind === 'bars') {
    return (
      <svg viewBox="0 0 180 82" aria-hidden="true">
        <circle cx="14" cy="14" r="7" fill="var(--aw-home-guide-preview-accent)" opacity="0.85" />
        <text x="27" y="17" fontSize="8.5" fill="var(--aw-home-guide-preview-ink)">Available Data Overview</text>
        <rect x="18" y="54" width="14" height="24" rx="4" fill="var(--aw-home-guide-preview-bar-soft)" />
        <rect x="44" y="40" width="14" height="38" rx="4" fill="var(--aw-home-guide-preview-bar)" />
        <rect x="70" y="48" width="14" height="30" rx="4" fill="var(--aw-home-guide-preview-bar-soft)" />
        <rect x="96" y="30" width="14" height="48" rx="4" fill="var(--aw-home-guide-preview-bar)" />
        <rect x="122" y="44" width="14" height="34" rx="4" fill="var(--aw-home-guide-preview-bar-soft)" />
        <rect x="148" y="34" width="14" height="44" rx="4" fill="var(--aw-home-guide-preview-bar)" />
      </svg>
    )
  }
  if (kind === 'donut') {
    return (
      <svg viewBox="0 0 180 82" aria-hidden="true">
        <text x="10" y="16" fontSize="8.5" fill="var(--aw-home-guide-preview-ink)">Business Performance Data</text>
        <rect x="10" y="28" width="68" height="7" rx="3.5" fill="var(--aw-home-guide-preview-bar-soft)" />
        <rect x="10" y="42" width="52" height="7" rx="3.5" fill="var(--aw-home-guide-preview-bar-soft)" />
        <rect x="10" y="56" width="62" height="7" rx="3.5" fill="var(--aw-home-guide-preview-bar-soft)" />
        <circle cx="132" cy="54" r="24" fill="var(--aw-home-guide-preview-bar-soft)" />
        <path d="M132 54 L132 30 A24 24 0 0 1 154 63 Z" fill="var(--aw-home-guide-preview-bar)" />
        <path d="M132 54 L154 63 A24 24 0 0 1 114 70 Z" fill="var(--aw-home-guide-preview-accent)" opacity="0.65" />
      </svg>
    )
  }
  if (kind === 'checklist') {
    return (
      <svg viewBox="0 0 180 82" aria-hidden="true">
        <text x="10" y="16" fontSize="8.5" fill="var(--aw-home-guide-preview-ink)">Morning Brief Schedule</text>
        {[28, 46, 64].map((y, i) => (
          <g key={y}>
            <circle cx="16" cy={y + 4} r="5" fill={i === 1 ? 'var(--aw-home-guide-preview-accent)' : 'var(--aw-home-guide-preview-bar)'} opacity={i === 0 ? 0.55 : 0.85} />
            <rect x="28" y={y} width={i === 1 ? 116 : 94} height="8" rx="4" fill="var(--aw-home-guide-preview-bar-soft)" />
          </g>
        ))}
      </svg>
    )
  }
  if (kind === 'scatter') {
    return (
      <svg viewBox="0 0 180 82" aria-hidden="true">
        <text x="10" y="16" fontSize="8.5" fill="var(--aw-home-guide-preview-ink)">Account Health Matrix</text>
        <line x1="16" y1="68" x2="164" y2="68" stroke="var(--aw-home-guide-preview-bar-soft)" strokeWidth="2" />
        <circle cx="38" cy="54" r="6" fill="var(--aw-home-guide-preview-bar)" opacity="0.6" />
        <circle cx="68" cy="36" r="9" fill="var(--aw-home-guide-preview-accent)" opacity="0.7" />
        <circle cx="106" cy="48" r="7" fill="var(--aw-home-guide-preview-bar-soft)" />
        <circle cx="136" cy="30" r="11" fill="var(--aw-home-guide-preview-bar)" opacity="0.85" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 180 82" aria-hidden="true">
      <rect x="10" y="10" width="76" height="30" rx="6" fill="var(--aw-home-guide-preview-bar-soft)" />
      <rect x="94" y="10" width="76" height="30" rx="6" fill="var(--aw-home-guide-preview-bar-soft)" />
      <rect x="10" y="48" width="160" height="28" rx="6" fill="var(--aw-home-guide-preview-bar)" opacity="0.35" />
      <path d="M18 68 L52 58 L92 63 L130 52 L162 56" fill="none" stroke="var(--aw-home-guide-preview-accent)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

export function WelcomeGuideScroller({ onPickPrompt, disabled }: {
  onPickPrompt: (prompt: string) => void
  disabled?: boolean
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })
  const [hovered, setHovered] = useState(false)

  const measure = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setEdges({
      start: el.scrollLeft <= 1,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
    })
  }, [])

  useEffect(() => {
    measure()
    const el = scrollerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])

  const step = (direction: 1 | -1) => {
    scrollerRef.current?.scrollBy({ left: direction * 236 * 2, behavior: 'smooth' })
  }

  return (
    <div
      className="aw-welcome-task-launcher"
      data-at-start={edges.start || undefined}
      data-at-end={edges.end || undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div ref={scrollerRef} className="aw-welcome-guide-scroller" onScroll={measure}>
        <div className="aw-welcome-guide-track" role="group" aria-label="推荐示例场景">
          {GUIDE_CASES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="aw-welcome-guide-card"
              disabled={disabled}
              onClick={() => onPickPrompt(item.prompt)}
            >
              <span className="aw-welcome-guide-copy">
                <span className="aw-welcome-guide-heading">
                  <span className="aw-welcome-guide-title">{item.title}</span>
                  <span className="aw-welcome-guide-description">{item.description}</span>
                </span>
                <span className="aw-welcome-guide-tags" aria-hidden="true">
                  {item.tags.map((tag) => (
                    <span key={tag} className="aw-welcome-guide-tag">{tag}</span>
                  ))}
                </span>
              </span>
              <span className="aw-welcome-guide-preview" aria-hidden="true">
                <GuidePreviewGraphic kind={item.preview} />
              </span>
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        aria-label="向左滚动"
        data-guide-arrow="prev"
        data-visible={!edges.start && hovered ? 'true' : 'false'}
        className="aw-welcome-guide-arrow"
        onClick={() => step(-1)}
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="向右滚动"
        data-guide-arrow="next"
        data-visible={!edges.end && hovered ? 'true' : 'false'}
        className="aw-welcome-guide-arrow"
        onClick={() => step(1)}
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  )
}
