// Pure asset-free agent logo key and theme resolution.

export interface AgentLogoIdentity {
  agentId?: string
  name: string
  displayName?: string
  official?: boolean
  source?: 'SYSTEM' | 'CUSTOM'
  officialKind?: string
  bizScope?: string
}

export type AgentLogoFile =
  | 'ada.png'
  | 'dlf.png'
  | 'dataworks.png'
  | 'emr-spark.png'
  | 'emr-starrocks.png'
  | 'emr.png'
  | 'elastic-search.png'
  | 'flink.png'
  | 'holo.png'
  | 'max-compute.png'
  | 'milvus.png'
  | 'opensearch.svg'
  | 'oss.png'
  | 'pai.png'
  | 'data-analysis.png'
  | 'custom.png'

export type AgentLogoTheme = 'orange' | 'violet' | 'cyan' | 'teal'

function identityFields(agent: AgentLogoIdentity): string[] {
  return [agent.officialKind, agent.name, agent.displayName, agent.bizScope]
    .filter((value): value is string => Boolean(value?.trim()))
    .map((value) => value.normalize('NFKC').trim().toLocaleLowerCase())
}

export function resolveAgentLogoFile(agent: AgentLogoIdentity): AgentLogoFile {
  const fields = identityFields(agent)
  const identity = fields.join(' ')
  const compact = identity.replace(/[\s_-]+/g, '')

  if (compact.includes('emrspark') || identity.includes('spark')) return 'emr-spark.png'
  if (compact.includes('emrstarrocks') || compact.includes('starrocks')) return 'emr-starrocks.png'
  if (compact.includes('maxcompute') || compact.includes('odps')) return 'max-compute.png'
  if (compact.includes('elasticsearch')) return 'elastic-search.png'
  if (compact.includes('opensearch')) return 'opensearch.svg'
  if (compact.includes('dataworks')) return 'dataworks.png'
  if (compact.includes('dlf')) return 'dlf.png'
  if (compact.includes('flink')) return 'flink.png'
  if (compact.includes('hologres') || compact.includes('holo')) return 'holo.png'
  if (compact.includes('milvus')) return 'milvus.png'
  if (compact.includes('emr')) return 'emr.png'
  if (/\bpai\b/.test(identity.replace(/_/g, ' ')) || compact.includes('机器学习') || compact.includes('人工智能平台')) return 'pai.png'
  if (/\boss\b/.test(identity.replace(/_/g, ' ')) || compact.includes('对象存储')) return 'oss.png'
  if (
    agent.name === 'ada-data-analysis-agent'
    || agent.name === 'data-analyst-agent'
    || identity.includes('数据分析')
    || compact.includes('dataanalyst')
  ) {
    return 'data-analysis.png'
  }
  if (fields.some((value) => value === 'ada') || /\bada\b/.test(identity)) return 'ada.png'

  return agent.official || agent.source === 'SYSTEM' ? 'ada.png' : 'custom.png'
}

export function resolveAgentLogoTheme(agent: AgentLogoIdentity): AgentLogoTheme {
  const logo = resolveAgentLogoFile(agent)
  if (logo === 'ada.png') return 'violet'
  if (logo === 'data-analysis.png') return 'cyan'
  if (logo === 'custom.png') return 'teal'
  return 'orange'
}
