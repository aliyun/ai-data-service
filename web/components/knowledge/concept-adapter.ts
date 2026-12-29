// Adapts the 7 frozen read-only Knowledge OpenAPI responses (OntologyObject, DataModelObject)
// into Ada's internal ConceptGraph/ConceptNode shape so Ada's rules, actions, entity, and tree components
// work faithfully without any private graph APIs.
import type {
  ContentTrust,
  DataModelObject,
  ObjectProvenance,
  OntologyObject,
} from '../../lib/knowledge.ts'

export interface ConceptRefEntry {
  ref: string
  title?: string
  to?: string
  key?: string
  operation?: string
}

export interface ConceptNode {
  id: string
  namespace: 'ONTOLOGY' | 'DATA_MODEL'
  kind: string
  layer?: string
  domainId?: string
  slug: string
  title: string
  description?: string
  tags: string[]
  body?: string
  fields: Record<string, unknown>
  refs: Record<string, ConceptRefEntry[]>
  trust: ContentTrust
  provenance: ObjectProvenance
  updatedAt: string
  releaseId: string
  rawSpec?: Record<string, unknown>
}

export interface ConceptGraph {
  concepts: ConceptNode[]
  byId: ReadonlyMap<string, ConceptNode>
  domainLabel: (domainId: string) => string
}

const KNOWN_DOMAIN_LABELS: Readonly<Record<string, string>> = {
  dom_trade: '交易域',
  dom_ops: '客户运营域',
  dom_retail: '零售通用域',
}

export function domainLabel(domainId: string | undefined): string {
  if (!domainId) return '未分域'
  return KNOWN_DOMAIN_LABELS[domainId] ?? domainId
}

export function conceptTitle(concept: Pick<ConceptNode, 'title' | 'slug' | 'id'>): string {
  return concept.title || concept.slug || concept.id
}

export function firstRefId(concept: Pick<ConceptNode, 'refs'>, slot: string): string | undefined {
  return concept.refs[slot]?.[0]?.ref
}

function asRec(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function asStr(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

function pushRef(refs: Record<string, ConceptRefEntry[]>, slot: string, entry: ConceptRefEntry): void {
  const list = refs[slot] ?? []
  const exists = list.some((item) => item.ref === entry.ref && item.to === entry.to && item.key === entry.key)
  if (!exists) {
    list.push(entry)
    refs[slot] = list
  }
}

function mergeResolvedRefs(
  refs: Record<string, ConceptRefEntry[]>,
  resolved: OntologyObject['ResolvedReferences'],
): void {
  for (const r of resolved) {
    const slot = r.RelationSlot.toLowerCase()
    const normalizedSlot = slot === 'source_entity_ref' ? 'source'
      : slot === 'target_entity_ref' ? 'target'
      : slot
    pushRef(refs, normalizedSlot, {
      ref: r.TargetId,
      ...(r.TargetTitle ? { title: r.TargetTitle } : {}),
    })
  }
}

function pickOntologySpec(obj: OntologyObject): Record<string, unknown> | undefined {
  return obj.EntitySpec
    ?? obj.PropertySpec
    ?? obj.RelationshipSpec
    ?? obj.InstanceSpec
    ?? obj.BindingSpec
    ?? obj.RuleSpec
    ?? obj.ActionSpec
}

function pickDataModelSpec(obj: DataModelObject): Record<string, unknown> | undefined {
  return obj.MetricSpec
    ?? obj.AtomicMetricSpec
    ?? obj.DimensionSpec
    ?? obj.MeasureSpec
    ?? obj.BusinessProcessSpec
    ?? obj.OdsTableSpec
    ?? obj.DimTableSpec
    ?? obj.DwdTableSpec
    ?? obj.DwsTableSpec
}

export function adaptOntologyObject(obj: OntologyObject): ConceptNode {
  const kind = obj.Kind.trim().toLowerCase()
  const fields: Record<string, unknown> = {}
  const refs: Record<string, ConceptRefEntry[]> = {}

  const entitySpec = asRec(obj.EntitySpec)
  if (entitySpec && Array.isArray(entitySpec.Aliases)) {
    fields.aliases = entitySpec.Aliases
  }

  const propertySpec = asRec(obj.PropertySpec)
  if (propertySpec) {
    const entityId = asStr(propertySpec.EntityId)
    if (entityId) pushRef(refs, 'entity_ref', { ref: entityId })
    if (propertySpec.PropertyKey !== undefined) fields.property_key = propertySpec.PropertyKey
    if (propertySpec.ValueType !== undefined) fields.value_type = propertySpec.ValueType
  }

  const relSpec = asRec(obj.RelationshipSpec)
  if (relSpec) {
    const src = asStr(relSpec.SourceEntityId)
    const tgt = asStr(relSpec.TargetEntityId)
    if (src) pushRef(refs, 'source', { ref: src })
    if (tgt) pushRef(refs, 'target', { ref: tgt })
    if (relSpec.Cardinality !== undefined) fields.cardinality = relSpec.Cardinality
  }

  const bindingSpec = asRec(obj.BindingSpec)
  if (bindingSpec) {
    const entityId = asStr(bindingSpec.EntityId)
    const tableId = asStr(bindingSpec.TableId)
    if (entityId) pushRef(refs, 'entity_ref', { ref: entityId })
    if (tableId) pushRef(refs, 'source_table_refs', { ref: tableId })
    if (bindingSpec.Source !== undefined) fields.source = bindingSpec.Source
  }

  const ruleSpec = asRec(obj.RuleSpec)
  if (ruleSpec) {
    const rawKind = asStr(ruleSpec.RuleKind)?.toUpperCase()
    fields.rule_kind = rawKind === 'DATA' ? 'data' : 'business'
    const rawSev = asStr(ruleSpec.Severity)?.toUpperCase()
    fields.severity = rawSev === 'HARD' || rawSev === 'BLOCK' ? 'block' : 'warn'
    if (Array.isArray(ruleSpec.Aliases)) fields.aliases = ruleSpec.Aliases
    const appliesTo = asStr(ruleSpec.AppliesToObjectId)
    if (appliesTo) pushRef(refs, 'applies_to_ref', { ref: appliesTo })
  }

  const actionSpec = asRec(obj.ActionSpec)
  if (actionSpec) {
    if (Array.isArray(actionSpec.Aliases)) fields.aliases = actionSpec.Aliases
    const targetEntity = asStr(actionSpec.TargetEntityId)
    if (targetEntity) pushRef(refs, 'object_ref', { ref: targetEntity })
    if (Array.isArray(actionSpec.PropertyChanges)) {
      for (const rawChange of actionSpec.PropertyChanges) {
        const change = asRec(rawChange)
        if (!change) continue
        const propId = asStr(change.PropertyId)
        const propKey = asStr(change.PropertyKey)
        const ref = propId ?? propKey
        if (!ref) continue
        const val = change.Value
        const to = typeof val === 'string'
          ? val
          : typeof val === 'number' || typeof val === 'boolean'
            ? String(val)
            : undefined
        const op = asStr(change.Operation)
        pushRef(refs, 'changes', {
          ref,
          ...(propKey ? { key: propKey } : {}),
          ...(to !== undefined ? { to } : {}),
          ...(op ? { operation: op } : {}),
        })
      }
    }
  }

  mergeResolvedRefs(refs, obj.ResolvedReferences)
  const rawSpec = pickOntologySpec(obj)

  return {
    id: obj.OntologyObjectId,
    namespace: 'ONTOLOGY',
    kind,
    ...(obj.DomainId ? { domainId: obj.DomainId } : {}),
    slug: obj.Slug,
    title: obj.Title,
    ...(obj.Description ? { description: obj.Description } : {}),
    tags: obj.Tags,
    ...(obj.Body ? { body: obj.Body } : {}),
    fields,
    refs,
    trust: obj.Trust,
    provenance: obj.Provenance,
    updatedAt: obj.UpdatedAt,
    releaseId: obj.ReleaseId,
    ...(rawSpec ? { rawSpec } : {}),
  }
}

export function adaptDataModelObject(obj: DataModelObject): ConceptNode {
  const kind = obj.Kind.trim().toLowerCase()
  const fields: Record<string, unknown> = {}
  const refs: Record<string, ConceptRefEntry[]> = {}

  const bpSpec = asRec(obj.BusinessProcessSpec)
  if (bpSpec) {
    const entityId = asStr(bpSpec.EntityId)
    if (entityId) pushRef(refs, 'entity_ref', { ref: entityId })
    if (bpSpec.Grain !== undefined) fields.grain = bpSpec.Grain
  }

  const dimSpec = asRec(obj.DimensionSpec)
  if (dimSpec) {
    const entityId = asStr(dimSpec.AnchorEntityId)
    if (entityId) pushRef(refs, 'entity_ref', { ref: entityId })
    if (dimSpec.Grain !== undefined) fields.grain = dimSpec.Grain
  }

  const amSpec = asRec(obj.AtomicMetricSpec)
  if (amSpec) {
    const bpId = asStr(amSpec.BusinessProcessId)
    if (bpId) pushRef(refs, 'process_ref', { ref: bpId })
    if (amSpec.MeasureExpression !== undefined) fields.measure_expression = amSpec.MeasureExpression
  }

  const metricSpec = asRec(obj.MetricSpec)
  if (metricSpec) {
    const amId = asStr(metricSpec.AtomicMetricId)
    if (amId) pushRef(refs, 'atomic_metric_ref', { ref: amId })
  }

  mergeResolvedRefs(refs, obj.ResolvedReferences)
  const rawSpec = pickDataModelSpec(obj)

  return {
    id: obj.DataModelObjectId,
    namespace: 'DATA_MODEL',
    kind,
    layer: obj.Layer,
    ...(obj.DomainId ? { domainId: obj.DomainId } : {}),
    slug: obj.Slug,
    title: obj.Title,
    ...(obj.Description ? { description: obj.Description } : {}),
    tags: obj.Tags,
    ...(obj.Body ? { body: obj.Body } : {}),
    fields,
    refs,
    trust: obj.Trust,
    provenance: obj.Provenance,
    updatedAt: obj.UpdatedAt,
    releaseId: obj.ReleaseId,
    ...(rawSpec ? { rawSpec } : {}),
  }
}

export function buildConceptGraph(concepts: readonly ConceptNode[]): ConceptGraph {
  const list = [...concepts]
  const byId = new Map(list.map((c) => [c.id, c]))
  return {
    concepts: list,
    byId,
    domainLabel,
  }
}

export function entityOwnershipMap(graph: ConceptGraph): Map<string, string[]> {
  const owners = new Map<string, string[]>()
  const add = (childId: string, entityId: string): void => {
    const target = graph.byId.get(entityId)
    if (target?.kind !== 'entity') return
    const list = owners.get(childId) ?? []
    if (!list.includes(entityId)) {
      list.push(entityId)
      owners.set(childId, list)
    }
  }
  for (const concept of graph.concepts) {
    if (concept.kind === 'property' || concept.kind === 'binding' || concept.kind === 'instance') {
      const entityId = firstRefId(concept, 'entity_ref')
      if (entityId) add(concept.id, entityId)
    } else if (concept.kind === 'relationship') {
      const src = firstRefId(concept, 'source')
      const tgt = firstRefId(concept, 'target')
      if (src) add(concept.id, src)
      if (tgt) add(concept.id, tgt)
    }
  }
  return owners
}

export interface EntityFacetItem {
  slot: string
  concept?: ConceptNode
  ref: string
  title: string
  extra?: string
}

export function buildEntityFacets(graph: ConceptGraph, entity: ConceptNode): {
  properties: EntityFacetItem[]
  relationships: EntityFacetItem[]
  bindings: EntityFacetItem[]
  rules: EntityFacetItem[]
  actions: EntityFacetItem[]
  usage: EntityFacetItem[]
} {
  const properties: EntityFacetItem[] = []
  const relationships: EntityFacetItem[] = []
  const bindings: EntityFacetItem[] = []
  const rules: EntityFacetItem[] = []
  const actions: EntityFacetItem[] = []
  const usage: EntityFacetItem[] = []
  const seenUsage = new Set<string>()

  for (const c of graph.concepts) {
    if (c.id === entity.id) continue
    if (c.kind === 'property' && firstRefId(c, 'entity_ref') === entity.id) {
      const key = typeof c.fields.property_key === 'string' ? c.fields.property_key : ''
      const vt = typeof c.fields.value_type === 'string' ? c.fields.value_type : ''
      const extra = [key, vt].filter(Boolean).join(' · ')
      properties.push({ slot: 'by:property', concept: c, ref: c.id, title: conceptTitle(c), ...(extra ? { extra } : {}) })
      continue
    }
    if (c.kind === 'relationship') {
      const src = firstRefId(c, 'source')
      const tgt = firstRefId(c, 'target')
      if (src === entity.id || tgt === entity.id) {
        const card = typeof c.fields.cardinality === 'string' ? c.fields.cardinality : ''
        const peerId = src === entity.id ? tgt : src
        const peer = peerId ? graph.byId.get(peerId) : undefined
        const direction = src === entity.id ? `→ ${peer ? conceptTitle(peer) : peerId ?? ''}` : `← ${peer ? conceptTitle(peer) : peerId ?? ''}`
        const extra = [direction, card].filter(Boolean).join(' · ')
        relationships.push({ slot: 'by:relationship', concept: c, ref: c.id, title: conceptTitle(c), ...(extra ? { extra } : {}) })
      }
      continue
    }
    if (c.kind === 'binding' && firstRefId(c, 'entity_ref') === entity.id) {
      const src = typeof c.fields.source === 'string' ? c.fields.source : ''
      bindings.push({ slot: 'by:binding', concept: c, ref: c.id, title: conceptTitle(c), ...(src ? { extra: src } : {}) })
      continue
    }
    if (c.kind === 'action' && firstRefId(c, 'object_ref') === entity.id) {
      actions.push({ slot: 'by:action', concept: c, ref: c.id, title: conceptTitle(c) })
      continue
    }
    if (c.kind === 'rule' && firstRefId(c, 'applies_to_ref') === entity.id) {
      rules.push({ slot: 'by:rule', concept: c, ref: c.id, title: conceptTitle(c) })
      continue
    }
    // Any analytical/data-model reference pointing to this entity counts as usage.
    const refsEntity = Object.values(c.refs).some((list) => list.some((entry) => entry.ref === entity.id))
    if (refsEntity && !seenUsage.has(c.id)) {
      seenUsage.add(c.id)
      usage.push({
        slot: 'usage',
        concept: c,
        ref: c.id,
        title: conceptTitle(c),
        ...(c.domainId ? { extra: domainLabel(c.domainId) } : {}),
      })
    }
  }

  return { properties, relationships, bindings, rules, actions, usage }
}
