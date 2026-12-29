// Rules and actions graph layout helpers (pure functions, zero DOM deps).
import {
  conceptTitle,
  entityOwnershipMap,
  firstRefId,
  type ConceptGraph,
  type ConceptNode,
} from './concept-adapter.ts'

export const RULES_OTHER_GROUP_ID = '__other__'

export type RuleKindValue = 'business' | 'data'
export type RuleSeverityValue = 'block' | 'warn'
export type RuleAnchorKind =
  | 'self'
  | 'property'
  | 'relationship'
  | 'action'
  | 'process'
  | 'dimension'
  | 'metric'
  | 'unknown'

export interface RuleEntry {
  rule: ConceptNode
  ruleKind: RuleKindValue
  severity: RuleSeverityValue
  target: ConceptNode | null
  targetId: string | null
  anchorKind: RuleAnchorKind
  anchorKey: string
  ownerEntityIds: readonly string[]
  primaryGroupId: string
  primaryEntity: ConceptNode | null
}

export interface RuleObjectGroup {
  groupId: string
  entity: ConceptNode | null
  isOther: boolean
  entries: readonly RuleEntry[]
  blockCount: number
  businessCount: number
  dataCount: number
}

export interface ActionChangeItem {
  propertyId?: string
  propertyTitle: string
  to: string
}

export interface ActionEntry {
  action: ConceptNode
  objectId: string | null
  objectEntity: ConceptNode | null
  changes: readonly ActionChangeItem[]
  rules: readonly ConceptNode[]
}

export interface ActionObjectGroup {
  entity: ConceptNode
  entries: readonly ActionEntry[]
  boundRuleActionCount: number
  changedProperties: readonly string[]
}

function byTitle(a: ConceptNode, b: ConceptNode): number {
  return conceptTitle(a).localeCompare(conceptTitle(b), 'zh-Hans-CN')
}

export function normalizeRuleKind(rule: ConceptNode): RuleKindValue {
  return rule.fields.rule_kind === 'data' ? 'data' : 'business'
}

export function normalizeSeverity(rule: ConceptNode): RuleSeverityValue {
  return rule.fields.severity === 'block' ? 'block' : 'warn'
}

export function conceptAliases(concept: ConceptNode): readonly string[] {
  const raw = concept.fields.aliases
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
}

function classifyAnchorKind(target: ConceptNode | null): RuleAnchorKind {
  if (!target) return 'unknown'
  switch (target.kind) {
    case 'entity':
      return 'self'
    case 'property':
      return 'property'
    case 'relationship':
      return 'relationship'
    case 'action':
      return 'action'
    case 'business_process':
      return 'process'
    case 'dimension':
      return 'dimension'
    case 'atomic_metric':
    case 'metric':
      return 'metric'
    default:
      return 'unknown'
  }
}

export function resolveRuleOwningEntityIds(
  graph: ConceptGraph,
  rule: ConceptNode,
  owners: ReadonlyMap<string, string[]> = entityOwnershipMap(graph),
): readonly string[] {
  const targetId = firstRefId(rule, 'applies_to_ref')
  if (!targetId) return []
  const target = graph.byId.get(targetId)
  if (!target) return []

  const validEntity = (id: string | undefined): readonly string[] =>
    id && graph.byId.get(id)?.kind === 'entity' ? [id] : []

  if (target.kind === 'entity') return [target.id]
  if (target.kind === 'property' || target.kind === 'relationship') {
    return owners.get(target.id) ?? []
  }
  if (target.kind === 'action') {
    return validEntity(firstRefId(target, 'object_ref'))
  }
  if (target.kind === 'business_process' || target.kind === 'dimension') {
    return validEntity(firstRefId(target, 'entity_ref'))
  }
  if (target.kind === 'atomic_metric') {
    const processId = firstRefId(target, 'process_ref')
    const process = processId ? graph.byId.get(processId) : undefined
    return process ? validEntity(firstRefId(process, 'entity_ref')) : []
  }
  if (target.kind === 'metric') {
    const atomicId = firstRefId(target, 'atomic_metric_ref')
    const atomic = atomicId ? graph.byId.get(atomicId) : undefined
    const processId = atomic ? firstRefId(atomic, 'process_ref') : undefined
    const process = processId ? graph.byId.get(processId) : undefined
    return process ? validEntity(firstRefId(process, 'entity_ref')) : []
  }
  return []
}

function compareRuleConcepts(a: ConceptNode, b: ConceptNode): number {
  const sevDiff = Number(normalizeSeverity(b) === 'block') - Number(normalizeSeverity(a) === 'block')
  if (sevDiff !== 0) return sevDiff
  const kindDiff = Number(normalizeRuleKind(b) === 'business') - Number(normalizeRuleKind(a) === 'business')
  if (kindDiff !== 0) return kindDiff
  return byTitle(a, b)
}

function compareRuleEntries(a: RuleEntry, b: RuleEntry): number {
  return compareRuleConcepts(a.rule, b.rule)
}

export function buildRuleEntries(graph: ConceptGraph): RuleEntry[] {
  const owners = entityOwnershipMap(graph)
  const rules = graph.concepts.filter((concept) => concept.kind === 'rule').sort(byTitle)

  return rules.map((rule) => {
    const targetId = firstRefId(rule, 'applies_to_ref') ?? null
    const target = targetId ? (graph.byId.get(targetId) ?? null) : null
    const ownerEntityIds = resolveRuleOwningEntityIds(graph, rule, owners)
    const primaryEntityId = ownerEntityIds[0]
    const primaryEntity = primaryEntityId ? (graph.byId.get(primaryEntityId) ?? null) : null
    const primaryGroupId = primaryEntity ? primaryEntity.id : RULES_OTHER_GROUP_ID
    const anchorKind = classifyAnchorKind(target)
    const anchorKey = target ? `${anchorKind}:${target.id}` : `unknown:${rule.id}`
    return {
      rule,
      ruleKind: normalizeRuleKind(rule),
      severity: normalizeSeverity(rule),
      target,
      targetId,
      anchorKind,
      anchorKey,
      ownerEntityIds,
      primaryGroupId,
      primaryEntity,
    }
  })
}

export function buildRuleObjectGroups(
  graph: ConceptGraph,
  sortBy: 'count' | 'title' = 'count',
  precomputedEntries?: readonly RuleEntry[],
): RuleObjectGroup[] {
  const entries = precomputedEntries ?? buildRuleEntries(graph)
  const grouped = new Map<string, { entity: ConceptNode | null; entries: RuleEntry[] }>()

  const pushToGroup = (groupId: string, entity: ConceptNode | null, entry: RuleEntry): void => {
    const bucket = grouped.get(groupId) ?? { entity, entries: [] }
    bucket.entries.push(entry)
    grouped.set(groupId, bucket)
  }

  for (const entry of entries) {
    if (entry.ownerEntityIds.length === 0) {
      pushToGroup(RULES_OTHER_GROUP_ID, null, entry)
      continue
    }
    for (const entityId of entry.ownerEntityIds) {
      const entity = graph.byId.get(entityId)
      if (entity?.kind === 'entity') pushToGroup(entity.id, entity, entry)
    }
  }

  const out: RuleObjectGroup[] = []
  for (const [groupId, { entity, entries: items }] of grouped) {
    const sorted = [...items].sort(compareRuleEntries)
    out.push({
      groupId,
      entity,
      isOther: groupId === RULES_OTHER_GROUP_ID,
      entries: sorted,
      blockCount: sorted.filter((item) => item.severity === 'block').length,
      businessCount: sorted.filter((item) => item.ruleKind === 'business').length,
      dataCount: sorted.filter((item) => item.ruleKind === 'data').length,
    })
  }

  return out.sort((a, b) => {
    if (a.isOther !== b.isOther) return Number(a.isOther) - Number(b.isOther)
    if (sortBy === 'count') {
      const countDiff = b.entries.length - a.entries.length
      if (countDiff !== 0) return countDiff
    }
    if (a.entity && b.entity) return byTitle(a.entity, b.entity)
    return a.groupId.localeCompare(b.groupId)
  })
}

export function rulesForObjectGroup(graph: ConceptGraph, groupId: string): RuleEntry[] {
  const entries = buildRuleEntries(graph)
  const matched = groupId === RULES_OTHER_GROUP_ID
    ? entries.filter((entry) => entry.primaryGroupId === RULES_OTHER_GROUP_ID)
    : entries.filter((entry) => entry.ownerEntityIds.includes(groupId))
  return matched.sort(compareRuleEntries)
}

function parseActionChanges(action: ConceptNode, graph: ConceptGraph): ActionChangeItem[] {
  const raw = action.refs.changes ?? []
  const out: ActionChangeItem[] = []
  for (const entry of raw) {
    const refId = entry.ref
    const prop = graph.byId.get(refId)
    const propertyTitle = prop ? conceptTitle(prop) : (entry.key ?? refId)
    const to = entry.to?.trim() ?? ''
    if (!propertyTitle && !to) continue
    out.push({
      ...(prop ? { propertyId: prop.id } : refId ? { propertyId: refId } : {}),
      propertyTitle,
      to,
    })
  }
  return out
}

export function buildActionEntries(graph: ConceptGraph): ActionEntry[] {
  const rulesByAction = new Map<string, ConceptNode[]>()
  for (const concept of graph.concepts) {
    if (concept.kind !== 'rule') continue
    const targetId = firstRefId(concept, 'applies_to_ref')
    if (!targetId) continue
    const list = rulesByAction.get(targetId) ?? []
    list.push(concept)
    rulesByAction.set(targetId, list)
  }
  for (const list of rulesByAction.values()) list.sort(compareRuleConcepts)

  return graph.concepts
    .filter((concept) => concept.kind === 'action')
    .sort(byTitle)
    .map((action) => {
      const objectId = firstRefId(action, 'object_ref') ?? null
      const candidate = objectId ? graph.byId.get(objectId) : undefined
      const objectEntity = candidate?.kind === 'entity' ? candidate : null
      return {
        action,
        objectId,
        objectEntity,
        changes: parseActionChanges(action, graph),
        rules: rulesByAction.get(action.id) ?? [],
      }
    })
}

export interface ActionOverviewModel {
  groups: readonly ActionObjectGroup[]
  orphanActions: readonly ActionEntry[]
  staticEntities: readonly ConceptNode[]
  totalActions: number
  unboundActionCount: number
}

export function buildActionOverviewModel(
  graph: ConceptGraph,
  sortBy: 'count' | 'title' = 'count',
): ActionOverviewModel {
  const entries = buildActionEntries(graph)
  const grouped = new Map<string, { entity: ConceptNode; entries: ActionEntry[] }>()
  const orphanActions: ActionEntry[] = []

  for (const entry of entries) {
    if (!entry.objectEntity) {
      orphanActions.push(entry)
      continue
    }
    const bucket = grouped.get(entry.objectEntity.id) ?? {
      entity: entry.objectEntity,
      entries: [],
    }
    bucket.entries.push(entry)
    grouped.set(entry.objectEntity.id, bucket)
  }

  const groups: ActionObjectGroup[] = [...grouped.values()]
    .map(({ entity, entries: items }) => {
      const sorted = [...items].sort((a, b) => {
        const ruleDiff = Number(b.rules.length > 0) - Number(a.rules.length > 0)
        if (ruleDiff !== 0) return ruleDiff
        return byTitle(a.action, b.action)
      })
      const changedProperties = [
        ...new Set(sorted.flatMap((item) => item.changes.map((c) => c.propertyTitle).filter(Boolean))),
      ]
      return {
        entity,
        entries: sorted,
        boundRuleActionCount: sorted.filter((item) => item.rules.length > 0).length,
        changedProperties,
      }
    })
    .sort((a, b) => {
      if (sortBy === 'count') {
        const countDiff = b.entries.length - a.entries.length
        if (countDiff !== 0) return countDiff
      }
      return byTitle(a.entity, b.entity)
    })

  const staticEntities = graph.concepts
    .filter((concept) => concept.kind === 'entity' && !grouped.has(concept.id))
    .sort(byTitle)

  return {
    groups,
    orphanActions,
    staticEntities,
    totalActions: entries.length,
    unboundActionCount: entries.filter((entry) => entry.rules.length === 0).length,
  }
}

export function actionsForObjectGroup(graph: ConceptGraph, entityId: string): ActionEntry[] {
  return buildActionEntries(graph).filter((entry) => entry.objectEntity?.id === entityId)
}

export interface RuleFlowAnchorNode {
  anchorKey: string
  anchorKind: RuleAnchorKind
  target: ConceptNode | null
  centerRow: number
  rowStart: number
  rowEnd: number
}

export interface RuleFlowRow {
  rowIndex: number
  entry: RuleEntry
  anchorKey: string
}

export interface RuleFlowLayout {
  anchors: readonly RuleFlowAnchorNode[]
  rows: readonly RuleFlowRow[]
  hiddenCount: number
}

/** 1-to-N zero-crossing fan-out layout for rules grouped by anchor within an entity zone card. */
export function buildRuleFlowLayout(entries: readonly RuleEntry[], maxRows = 4): RuleFlowLayout {
  const visible = entries.slice(0, maxRows)
  const hiddenCount = Math.max(0, entries.length - visible.length)

  const buckets = new Map<string, RuleEntry[]>()
  for (const entry of visible) {
    const list = buckets.get(entry.anchorKey) ?? []
    list.push(entry)
    buckets.set(entry.anchorKey, list)
  }

  const anchors: RuleFlowAnchorNode[] = []
  const rows: RuleFlowRow[] = []
  let rowIndex = 0
  for (const [anchorKey, list] of buckets) {
    const rowStart = rowIndex
    for (const entry of list) {
      rows.push({ rowIndex, entry, anchorKey })
      rowIndex += 1
    }
    const rowEnd = rowIndex - 1
    const sample = list[0]
    if (!sample) continue
    anchors.push({
      anchorKey,
      anchorKind: sample.anchorKind,
      target: sample.target,
      rowStart,
      rowEnd,
      centerRow: (rowStart + rowEnd) / 2,
    })
  }

  return { anchors, rows, hiddenCount }
}

export interface ActionFlowTargetNode {
  targetKey: string
  propertyId?: string
  propertyTitle: string
  to: string
  convergedCount: number
  isEmpty: boolean
  rowStart: number
  rowEnd: number
  centerRow: number
}

export interface ActionFlowRow {
  rowIndex: number
  entry: ActionEntry
  targetKey: string
  extraChangesCount: number
}

export interface ActionFlowLayout {
  hasAnyRule: boolean
  rows: readonly ActionFlowRow[]
  targets: readonly ActionFlowTargetNode[]
}

/** N-to-1 zero-crossing convergence layout for actions sharing the same target property/value. */
export function buildActionFlowLayout(entries: readonly ActionEntry[]): ActionFlowLayout {
  const hasAnyRule = entries.some((entry) => entry.rules.length > 0)

  const keyOf = (entry: ActionEntry): string => {
    const primary = entry.changes[0]
    if (!primary) return `empty:${entry.action.id}`
    return `change:${primary.propertyId ?? primary.propertyTitle}::${primary.to}`
  }

  const buckets = new Map<string, ActionEntry[]>()
  for (const entry of entries) {
    const key = keyOf(entry)
    const list = buckets.get(key) ?? []
    list.push(entry)
    buckets.set(key, list)
  }

  const rows: ActionFlowRow[] = []
  const targets: ActionFlowTargetNode[] = []
  let rowIndex = 0

  for (const [targetKey, list] of buckets) {
    const rowStart = rowIndex
    for (const entry of list) {
      rows.push({
        rowIndex,
        entry,
        targetKey,
        extraChangesCount: Math.max(0, entry.changes.length - 1),
      })
      rowIndex += 1
    }
    const rowEnd = rowIndex - 1
    const sample = list[0]
    if (!sample) continue
    const primary = sample.changes[0]
    targets.push({
      targetKey,
      ...(primary?.propertyId ? { propertyId: primary.propertyId } : {}),
      propertyTitle: primary?.propertyTitle ?? '',
      to: primary?.to ?? '',
      convergedCount: list.length,
      isEmpty: !primary,
      rowStart,
      rowEnd,
      centerRow: (rowStart + rowEnd) / 2,
    })
  }

  return { hasAnyRule, rows, targets }
}
