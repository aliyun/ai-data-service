// Skill category classification and grouping helpers.
// Pure, asset-free category grouping & semantic icon mapping.

export const SKILL_CATEGORY_KEYS = [
  'collaboration',
  'dataInsight',
  'report',
  'knowledge',
  'ops',
  'development',
  'resource',
  'notification',
  'platform',
] as const

export type SkillCategoryKey = (typeof SKILL_CATEGORY_KEYS)[number]
export const OTHER_CATEGORY_KEY = 'other'
export type SkillCategoryGroupKey = SkillCategoryKey | typeof OTHER_CATEGORY_KEY

export const SKILL_CATEGORY_LABELS: Readonly<Record<SkillCategoryGroupKey, string>> = {
  collaboration: '协同调度',
  dataInsight: '数据洞察',
  report: '报告生成',
  knowledge: '知识库',
  ops: '运维诊断',
  development: '开发研发',
  resource: '资源管理',
  notification: '消息推送',
  platform: '平台能力',
  other: '其他',
}

const SKILL_CATEGORY_KEY_SET: ReadonlySet<string> = new Set(SKILL_CATEGORY_KEYS)

export interface CategorizableSkill {
  name: string
  displayName?: string
  description?: string
  category?: string
}

export function skillCategoryKeyOf(value: string | null | undefined): SkillCategoryKey | null {
  const code = typeof value === 'string' ? value.trim() : ''
  return SKILL_CATEGORY_KEY_SET.has(code) ? (code as SkillCategoryKey) : null
}

/** Prefer backend category enum; fall back to keyword inference when upstream omits `category`. */
export function resolveSkillCategory(skill: CategorizableSkill): SkillCategoryGroupKey {
  const explicit = skillCategoryKeyOf(skill.category)
  if (explicit) return explicit
  const text = `${skill.name} ${skill.displayName ?? ''} ${skill.description ?? ''}`.toLocaleLowerCase()
  if (/knowledge|wiki|ontology|rag|知识/.test(text)) return 'knowledge'
  if (/sql|analysis|insight|metric|bi|data|分析|指标/.test(text)) return 'dataInsight'
  if (/report|summary|brief|digest|报告|日报|周报/.test(text)) return 'report'
  if (/code|review|lint|dev|git|mr|代码|评审/.test(text)) return 'development'
  if (/alert|sla|diag|ops|monitor|troubleshoot|告警|诊断|运维/.test(text)) return 'ops'
  if (/federation|collab|schedule|workflow|协同|调度/.test(text)) return 'collaboration'
  if (/notify|message|slack|ding|webhook|推送|通知/.test(text)) return 'notification'
  if (/resource|connector|table|asset|资源|连接器/.test(text)) return 'resource'
  if (/platform|ada|system|平台/.test(text)) return 'platform'
  return OTHER_CATEGORY_KEY
}

export interface SkillCategoryGroup<T extends CategorizableSkill = CategorizableSkill> {
  key: SkillCategoryGroupKey
  label: string
  skills: T[]
}

export function buildSkillCategoryGroups<T extends CategorizableSkill>(
  skills: readonly T[],
  nameOf: (skill: T) => string = (skill) => skill.displayName?.trim() || skill.name,
): SkillCategoryGroup<T>[] {
  const buckets = new Map<SkillCategoryGroupKey, T[]>()
  for (const skill of skills) {
    const key = resolveSkillCategory(skill)
    const bucket = buckets.get(key)
    if (bucket) bucket.push(skill)
    else buckets.set(key, [skill])
  }
  const orderedKeys: readonly SkillCategoryGroupKey[] = [...SKILL_CATEGORY_KEYS, OTHER_CATEGORY_KEY]
  return orderedKeys
    .filter((key) => (buckets.get(key)?.length ?? 0) > 0)
    .map((key) => ({
      key,
      label: SKILL_CATEGORY_LABELS[key],
      skills: [...(buckets.get(key) ?? [])].sort((a, b) => {
        const byName = nameOf(a).localeCompare(nameOf(b))
        return byName !== 0 ? byName : a.name.localeCompare(b.name)
      }),
    }))
}

export type SkillIconTileTone = 'blue' | 'violet' | 'emerald' | 'amber' | 'cyan' | 'rose' | 'slate'

export function resolveSkillTileTone(category: SkillCategoryGroupKey): SkillIconTileTone {
  switch (category) {
    case 'dataInsight': return 'blue'
    case 'knowledge': return 'cyan'
    case 'development': return 'violet'
    case 'ops': return 'rose'
    case 'report': return 'amber'
    case 'collaboration': return 'emerald'
    default: return 'slate'
  }
}
