// Pure Wiki directory tree, search, and overview classification helpers.
// overview-knowledge-kind.ts, and wiki-internal-link/protocol.ts (pure functions, zero external deps).

export interface WikiDocRecord {
  wikiPageId: string
  path: string
  title?: string
  category?: string
  domainId?: string
  updatedAt?: string
  snippet?: string
}

export interface WikiDocTreeNode {
  name: string
  path: string
  children: WikiDocTreeNode[]
  doc?: WikiDocRecord
}

export interface WikiDirectoryGroupLabels {
  readonly domains: string
  readonly domainPage: string
  readonly processes: string
  readonly metrics: string
  readonly dimensions: string
  readonly businessObjects: string
  readonly conceptNotes: string
  readonly qaNotes: string
  readonly assets: string
  readonly sources: string
  readonly tables?: string
  readonly views?: string
  readonly concepts?: string
  readonly sql?: string
  readonly relationships?: string
  readonly categories?: string
  readonly home?: string
  readonly index?: string
}

/** Ada's exact zh-CN structural labels from i18n/zh-CN.ts. */
export const DEFAULT_WIKI_GROUP_LABELS: WikiDirectoryGroupLabels = {
  domains: '数据域',
  domainPage: '数据域说明',
  processes: '业务过程',
  metrics: '指标',
  dimensions: '维度',
  businessObjects: '业务对象',
  conceptNotes: '业务定义说明',
  qaNotes: '问答沉淀',
  assets: '数据资产',
  sources: '其他 Wiki 文档',
  tables: '数据表',
  views: '视图',
  concepts: '业务定义',
  sql: 'SQL 查询',
  relationships: '关系',
  categories: '分类',
  home: '首页',
  index: '索引',
}

export const OVERVIEW_KNOWLEDGE_KINDS = ['concept', 'metric', 'entity', 'dimension', 'table', 'index'] as const
export type OverviewKnowledgeKind = typeof OVERVIEW_KNOWLEDGE_KINDS[number]

export const OVERVIEW_KIND_META: Readonly<Record<OverviewKnowledgeKind, { title: string; description: string }>> = {
  concept: { title: '业务定义', description: '相关业务定义与背景知识' },
  metric: { title: '指标口径', description: '指标定义与计算口径' },
  entity: { title: '实体', description: '业务对象及其关系' },
  dimension: { title: '维度', description: '时间、地域与分类' },
  table: { title: '数据表', description: '表结构与字段说明' },
  index: { title: '知识索引', description: '查看全部知识目录' },
}

export function normalizeSearchText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function normalizeWikiPath(path: string): string {
  return path.trim().replace(/^\/+/, '').replace(/\\/g, '/')
}

export function isWikiIndexDoc(doc: WikiDocRecord): boolean {
  const parts = normalizeWikiPath(doc.path).split('/').filter(Boolean)
  return parts.at(-1) === 'index.md'
}

export function wikiDocLabel(doc: WikiDocRecord): string {
  const title = doc.title?.trim()
  if (title) return title
  const parts = normalizeWikiPath(doc.path).split('/').filter(Boolean)
  const last = parts.at(-1) ?? doc.path
  return last.replace(/\.md$/i, '')
}

function wikiDocTreeLabel(doc: WikiDocRecord): string {
  return isWikiIndexDoc(doc) ? 'index' : wikiDocLabel(doc)
}

export function wikiDocSearchResultLabel(doc: WikiDocRecord, groups?: WikiDirectoryGroupLabels): string {
  const title = doc.title?.trim()
  if (title) return title
  if (isWikiIndexDoc(doc)) {
    const path = normalizeWikiPath(doc.path)
    return (path === 'index.md' ? groups?.home : groups?.index) ?? wikiDocTreeLabel(doc)
  }
  return wikiDocLabel(doc)
}

/** Matches Ada overview-knowledge-kind.ts path classification. */
export function overviewKnowledgeKind(doc: WikiDocRecord): OverviewKnowledgeKind {
  const folders = normalizeWikiPath(doc.path).toLowerCase().split('/')
  if (folders.pop() === 'index.md') return 'index'
  if (folders[0] === 'business-objects') return 'entity'

  if (folders[0] === 'concept-notes') {
    switch (folders[1]) {
      case 'atomic_metric':
      case 'metric':
        return 'metric'
      case 'entity':
        return 'entity'
      case 'dimension':
        return 'dimension'
      case 'business_process':
        return 'concept'
    }
  }

  // The domain slug can look like a category; only consider its subfolders.
  const categories = folders[0] === 'domains' ? folders.slice(2) : folders
  if (categories.includes('metrics')) return 'metric'
  if (categories.includes('entities')) return 'entity'
  if (categories.includes('dimensions')) return 'dimension'
  if (categories.includes('tables')) return 'table'
  if (categories.includes('concepts') || categories.includes('processes')) return 'concept'
  return 'index'
}

const TOP_LEVEL = ['domains', 'business-objects', 'concept-notes', 'qa', 'assets', 'sources']
const DOMAIN_GROUPS = ['processes', 'metrics', 'dimensions', 'guides']

function childNode(parent: WikiDocTreeNode, name: string, path: string): WikiDocTreeNode {
  let node = parent.children.find((child) => !child.doc && child.name === name)
  if (!node) {
    node = { name, path, children: [] }
    parent.children.push(node)
  }
  return node
}

/** Only structural positions are translated. A domain named "metrics" stays "metrics". */
function directoryLabel(path: string, groups: WikiDirectoryGroupLabels): string | undefined {
  const parts = path.split('/')
  const top: Record<string, string> = {
    domains: groups.domains,
    'business-objects': groups.businessObjects,
    'concept-notes': groups.conceptNotes,
    qa: groups.qaNotes,
    assets: groups.assets,
    sources: groups.sources,
  }
  if (parts.length === 1) return Object.hasOwn(top, path) ? top[path] : undefined
  const kinds: Record<string, string | undefined> = {
    processes: groups.processes,
    business_process: groups.processes,
    metrics: groups.metrics,
    metric: groups.metrics,
    atomic_metric: groups.metrics,
    dimensions: groups.dimensions,
    dimension: groups.dimensions,
    guides: '指引文档',
    entity: groups.businessObjects,
    entities: groups.businessObjects,
    tables: groups.tables,
    views: groups.views,
    concepts: groups.concepts,
    sql: groups.sql,
    relationships: groups.relationships,
  }
  const last = parts[2]
  if (parts.length === 3 && parts[0] === 'domains' && last !== undefined && DOMAIN_GROUPS.includes(last)) {
    return kinds[last]
  }
  const second = parts[1]
  if (parts.length === 2 && second !== undefined && ['concept-notes', 'sources', 'assets'].includes(parts[0] ?? '')) {
    return Object.hasOwn(kinds, second) ? kinds[second] : undefined
  }
  if (path === 'sources/concepts/categories') return groups.categories
  return undefined
}

function structuralRank(node: WikiDocTreeNode, parent: string): number {
  if (node.doc && isWikiIndexDoc(node.doc)) return -2
  if (/^domains\/[^/]+$/.test(parent)) {
    if (node.doc && node.path === `${parent}/overview.md` && node.doc.domainId) return -1
    const last = node.path.split('/').at(-1)
    const rank = last !== undefined ? DOMAIN_GROUPS.indexOf(last) : -1
    if (!node.doc && rank >= 0) return rank
  }
  if (!parent && !node.doc) {
    const rank = TOP_LEVEL.indexOf(node.path)
    if (rank >= 0) return rank
  }
  return node.doc ? 100 : 50
}

function byName(a: WikiDocTreeNode, b: WikiDocTreeNode): number {
  return a.name.localeCompare(b.name, 'zh-Hans-CN')
}

export function buildWikiDocTree(
  docs: readonly WikiDocRecord[],
  groups: WikiDirectoryGroupLabels = DEFAULT_WIKI_GROUP_LABELS,
): WikiDocTreeNode[] {
  const root: WikiDocTreeNode = { name: '', path: '', children: [] }
  for (const doc of docs) {
    const path = normalizeWikiPath(doc.path)
    const parts = path.split('/').filter(Boolean)
    if (parts.length === 0) continue
    let cursor = root
    parts.slice(0, -1).forEach((part, index) => {
      cursor = childNode(cursor, part, parts.slice(0, index + 1).join('/'))
    })
    const filename = parts.at(-1) ?? ''
    const item: WikiDocTreeNode = { name: wikiDocTreeLabel(doc), path, children: [], doc }
    if (isWikiIndexDoc(doc)) {
      item.name = (path === 'index.md' ? groups.home : groups.index) ?? item.name
    } else if (/^domains\/[^/]+\/overview\.md$/.test(path) && doc.domainId) {
      item.name = groups.domainPage
    } else if (filename.includes('--')) {
      item.name = `${item.name} (${filename.slice(filename.indexOf('--') + 2, -3)})`
    }
    cursor.children.push(item)
  }

  const sortNode = (node: WikiDocTreeNode): void => {
    for (const child of node.children) {
      if (!child.doc) {
        child.name = directoryLabel(child.path, groups) ?? child.name
      }
      sortNode(child)
    }
    node.children.sort((a, b) => structuralRank(a, node.path) - structuralRank(b, node.path) || byName(a, b))
  }
  sortNode(root)
  return root.children
}

function matchesWikiTreeNode(node: WikiDocTreeNode, normalizedQuery: string): boolean {
  return [node.name, node.doc?.title, node.path].some(
    (field) => field !== undefined && field !== '' && normalizeSearchText(field).includes(normalizedQuery),
  )
}

export function filterWikiTree(nodes: readonly WikiDocTreeNode[], query: string): WikiDocTreeNode[] {
  const q = normalizeSearchText(query)
  if (!q) return [...nodes]
  const visit = (node: WikiDocTreeNode): WikiDocTreeNode | null => {
    const selfMatch = matchesWikiTreeNode(node, q)
    if (selfMatch) return node
    const children = node.children.map(visit).filter((n): n is WikiDocTreeNode => n !== null)
    if (children.length === 0) return null
    return { ...node, children }
  }
  return nodes.map(visit).filter((n): n is WikiDocTreeNode => n !== null)
}

export function flattenWikiDocLeaves(nodes: readonly WikiDocTreeNode[], into: WikiDocRecord[] = []): WikiDocRecord[] {
  for (const node of nodes) {
    if (node.doc) into.push(node.doc)
    else flattenWikiDocLeaves(node.children, into)
  }
  return into
}

export function searchWikiDocs(
  docs: readonly WikiDocRecord[],
  query: string,
  groups: WikiDirectoryGroupLabels = DEFAULT_WIKI_GROUP_LABELS,
): WikiDocRecord[] {
  if (!normalizeSearchText(query)) return []
  return flattenWikiDocLeaves(filterWikiTree(buildWikiDocTree(docs, groups), query))
}

export function wikiTreeAncestors(nodes: readonly WikiDocTreeNode[], path: string): string[] {
  const target = normalizeWikiPath(path)
  const visit = (node: WikiDocTreeNode, trail: readonly string[]): string[] | null => {
    if (node.doc) return node.path === target ? [...trail] : null
    for (const child of node.children) {
      const found = visit(child, [...trail, node.path])
      if (found) return found
    }
    return null
  }
  for (const node of nodes) {
    const found = visit(node, [])
    if (found) return found
  }
  return []
}

export function slugWikiHeading(text: string): string {
  const slug = text
    .trim()
    .toLowerCase()
    .replace(/[`~!@#$%^&*()+=[\]{}|;:'",.<>?/\\]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return slug || 'section'
}
