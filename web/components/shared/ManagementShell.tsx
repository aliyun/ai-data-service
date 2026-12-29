// Shared catalog shell and ownership badges for Agents, Skills, and Dashboards.
import { BadgeCheck, Search } from 'lucide-react'
import type { ReactNode } from 'react'

export interface ManagementTab<T extends string> {
  value: T
  label: string
  count?: number
}

export function OfficialBadge({ label = '官方' }: { label?: string }) {
  return (
    <span className="aw-official-badge">
      <BadgeCheck size={12} aria-hidden="true" />
      {label}
    </span>
  )
}

export function OwnerBadge({ label }: { label: string }) {
  return <span className="aw-owner-badge">{label}</span>
}

export function ManagementShell<T extends string>({
  title,
  subtitle,
  tabs,
  tabValue,
  onTabChange,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchPrefixActions,
  rightActions,
  children,
}: {
  title: string
  subtitle?: string
  tabs?: readonly ManagementTab<T>[]
  tabValue?: T
  onTabChange?: (next: T) => void
  searchValue: string
  onSearchChange: (next: string) => void
  searchPlaceholder: string
  searchPrefixActions?: ReactNode
  rightActions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="page">
      <div className="aw-mgmt-head">
        <div className="aw-mgmt-title-wrap">
          <h1 className="aw-mgmt-title">{title}</h1>
          {subtitle && <p className="aw-mgmt-subtitle">{subtitle}</p>}
        </div>
        {rightActions}
      </div>
      <div className="toolbar" style={{ flexWrap: 'wrap' }}>
        {tabs && tabs.length > 0 && tabValue !== undefined && onTabChange ? (
          <div className="segmented" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={tabValue === tab.value}
                className={tabValue === tab.value ? 'selected' : ''}
                onClick={() => onTabChange(tab.value)}
              >
                {tab.label}
                {tab.count !== undefined && <span className="aw-tab-count">({tab.count})</span>}
              </button>
            ))}
          </div>
        ) : <span />}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {searchPrefixActions}
          <div className="search-box search-box-toolbar">
            <Search size={16} aria-hidden="true" />
            <input
              value={searchValue}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              onChange={(event) => onSearchChange(event.target.value)}
            />
          </div>
        </div>
      </div>
      {children}
    </div>
  )
}
