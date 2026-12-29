// Left navigation rail for the Knowledge workspace.
import { KNOWLEDGE_WORKSPACE_NAV_ICONS } from './knowledge-navigation-icons.ts'

export type WorkspaceTab =
  | 'overview'
  | 'wiki'
  | 'entities'
  | 'rules'
  | 'actions'
  | 'metrics'
  | 'physical'
  | 'semantic'
  | 'documents'

interface NavEntry {
  id: WorkspaceTab
  label: string
}

interface NavGroup {
  key: string
  label?: string
  items: readonly NavEntry[]
}

const NAV_GROUPS: readonly NavGroup[] = [
  { key: 'home', items: [{ id: 'overview', label: '概览' }] },
  { key: 'content', label: '知识内容', items: [{ id: 'wiki', label: 'Wiki' }] },
  {
    key: 'ontology',
    label: '本体建模',
    items: [
      { id: 'entities', label: '对象' },
      { id: 'rules', label: '规则' },
      { id: 'actions', label: '行动' },
    ],
  },
  {
    key: 'semantic',
    label: '语义建模',
    items: [
      { id: 'metrics', label: '指标' },
      { id: 'physical', label: '数据' },
      { id: 'semantic', label: '语义片段' },
    ],
  },
  {
    key: 'sources',
    label: '资料来源',
    items: [{ id: 'documents', label: '原始资料' }],
  },
]

export function KnowledgeWorkspaceNav({
  activeTab,
  onSelectTab,
}: {
  activeTab: WorkspaceTab
  onSelectTab: (tab: WorkspaceTab) => void
}) {
  return (
    <aside className="ada-ws-sidebar" aria-label="知识库导航">
      <nav className="ada-ws-nav">
        {NAV_GROUPS.map((group) => (
          <section key={group.key} className="ada-ws-nav-group">
            {group.label && <h2 className="ada-ws-nav-label">{group.label}</h2>}
            <ul className="ada-ws-nav-list">
              {group.items.map((item) => {
                const Icon = KNOWLEDGE_WORKSPACE_NAV_ICONS[item.id]
                const active = activeTab === item.id
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      className={`ada-ws-nav-item${active ? ' active' : ''}`}
                      onClick={() => onSelectTab(item.id)}
                    >
                      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </nav>
    </aside>
  )
}
