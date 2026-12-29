// Agent search filtering, ranking, and default selection helpers.
// Asset-free pure logic testable directly in Node.

export interface AgentSearchTarget {
  agentId?: string
  name: string
  displayName?: string
  description?: string
}

// Shared affixes & ID prefixes are ignored when the query is solely a substring of them,
// preventing "Ada" or "agent" from matching every single agent in the catalog.
const SHARED_NAME_AFFIXES = ['ada-', 'aliyun-', '-agent']
const AGENT_ID_PREFIX = 'agent_'

function normalizeSearchText(value: string): string {
  return value.trim().toLocaleLowerCase()
}

/**
 * Search match rank (smaller = higher priority), or null when unmatched:
 * displayName exact (0) > displayName prefix (1) > displayName contains (2) >
 * name (3) > agentId prefix (4) > description (5).
 */
function getAgentSearchRank(agent: AgentSearchTarget, normalizedQuery: string): number | null {
  if (agent.displayName !== undefined) {
    const displayName = normalizeSearchText(agent.displayName)
    if (displayName === normalizedQuery) return 0
    if (displayName.startsWith(normalizedQuery)) return 1
    if (displayName.includes(normalizedQuery)) return 2
  }
  if (
    !SHARED_NAME_AFFIXES.some((affix) => affix.includes(normalizedQuery))
    && normalizeSearchText(agent.name).includes(normalizedQuery)
  ) {
    return 3
  }
  if (
    agent.agentId
    && !AGENT_ID_PREFIX.startsWith(normalizedQuery)
    && normalizeSearchText(agent.agentId).startsWith(normalizedQuery)
  ) {
    return 4
  }
  if (agent.description !== undefined && normalizeSearchText(agent.description).includes(normalizedQuery)) {
    return 5
  }
  return null
}

export function matchesAgentSearch(agent: AgentSearchTarget, query: string): boolean {
  const q = normalizeSearchText(query)
  if (!q) return true
  return getAgentSearchRank(agent, q) !== null
}

/** Filter and stably rank agents by search relevance. */
export function filterAndRankAgents<T extends AgentSearchTarget>(
  agents: readonly T[],
  query: string,
): T[] {
  const q = normalizeSearchText(query)
  if (!q) return [...agents]
  const ranked: Array<{ agent: T; rank: number }> = []
  for (const agent of agents) {
    const rank = getAgentSearchRank(agent, q)
    if (rank !== null) ranked.push({ agent, rank })
  }
  ranked.sort((a, b) => a.rank - b.rank)
  return ranked.map((item) => item.agent)
}

export function resolveAgentDisplayName(agent: Pick<AgentSearchTarget, 'name' | 'displayName'> | undefined, fallback = ''): string {
  return agent?.displayName?.trim() || agent?.name || fallback
}

export function pickDefaultAgentName(
  agents: readonly { name: string; displayName?: string; official?: boolean }[],
): string {
  return (
    agents.find((a) => a.name === 'ada-super-agent' || a.name === 'ada-assistant')?.name
    ?? agents.find((a) => a.official && a.displayName?.trim().toLowerCase() === 'ada')?.name
    ?? agents.find((a) => a.official)?.name
    ?? agents[0]?.name
    ?? ''
  )
}
