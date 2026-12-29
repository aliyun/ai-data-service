// One-hop entity ego-graph card.
// Pure React + ResizeObserver + cubic Bézier SVG connectors (zero @xyflow/react dependency).
import { ArrowUpRight, Box } from 'lucide-react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { conceptTitle, firstRefId, type ConceptGraph, type ConceptNode, type EntityFacetItem } from './concept-adapter.ts'
import { KindBadge, conceptKindToken } from './concept-kind-style.tsx'

interface EgoNodeItem {
  id: string
  kind: string
  title: string
  edgeLabel?: string
}

interface MeasuredEdge {
  id: string
  side: 'left' | 'right'
  d: string
}

const MAX_LEFT_NODES = 3
const MAX_RIGHT_NODES = 4

export function EntityEgoGraphCard({
  entity,
  graph,
  relationships,
  rules,
  actions,
  usage,
  onSelect,
  onViewAllRelationships,
}: {
  entity: ConceptNode
  graph: ConceptGraph
  relationships: readonly EntityFacetItem[]
  rules: readonly EntityFacetItem[]
  actions: readonly EntityFacetItem[]
  usage: readonly EntityFacetItem[]
  onSelect: (id: string) => void
  onViewAllRelationships: () => void
}) {
  const { leftNodes, rightNodes, overflowCount } = useMemo(() => {
    const incoming: EgoNodeItem[] = []
    const outgoing: EgoNodeItem[] = []
    const seenLeft = new Set<string>()
    const seenRight = new Set<string>()

    for (const item of relationships) {
      const rel = item.concept
      if (!rel) continue
      const srcId = firstRefId(rel, 'source')
      const tgtId = firstRefId(rel, 'target')
      const card = typeof rel.fields.cardinality === 'string' ? rel.fields.cardinality : ''
      const edgeLabel = [conceptTitle(rel), card].filter(Boolean).join(' · ')
      if (tgtId === entity.id && srcId && srcId !== entity.id) {
        const peer = graph.byId.get(srcId)
        if (peer && !seenLeft.has(peer.id)) {
          seenLeft.add(peer.id)
          incoming.push({ id: peer.id, kind: peer.kind, title: conceptTitle(peer), ...(edgeLabel ? { edgeLabel } : {}) })
        }
      } else if (srcId === entity.id && tgtId && tgtId !== entity.id) {
        const peer = graph.byId.get(tgtId)
        if (peer && !seenRight.has(peer.id)) {
          seenRight.add(peer.id)
          outgoing.push({ id: peer.id, kind: peer.kind, title: conceptTitle(peer), ...(edgeLabel ? { edgeLabel } : {}) })
        }
      }
    }

    for (const list of [actions, rules, usage]) {
      for (const item of list) {
        const c = item.concept
        if (!c || seenRight.has(c.id) || seenLeft.has(c.id)) continue
        seenRight.add(c.id)
        outgoing.push({ id: c.id, kind: c.kind, title: conceptTitle(c) })
      }
    }

    const visibleLeft = incoming.slice(0, MAX_LEFT_NODES)
    const visibleRight = outgoing.slice(0, MAX_RIGHT_NODES)
    const total = incoming.length + outgoing.length
    return {
      leftNodes: visibleLeft,
      rightNodes: visibleRight,
      overflowCount: Math.max(0, total - visibleLeft.length - visibleRight.length),
    }
  }, [actions, entity.id, graph.byId, relationships, rules, usage])

  const stageRef = useRef<HTMLDivElement>(null)
  const centerRef = useRef<HTMLDivElement>(null)
  const leftRefs = useRef(new Map<string, HTMLButtonElement>())
  const rightRefs = useRef(new Map<string, HTMLButtonElement>())
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [geometry, setGeometry] = useState<{ width: number; height: number; edges: MeasuredEdge[] }>({
    width: 0,
    height: 0,
    edges: [],
  })

  const measure = useCallback(() => {
    const stage = stageRef.current
    const center = centerRef.current
    if (!stage || !center) return
    const sr = stage.getBoundingClientRect()
    const cr = center.getBoundingClientRect()
    const cxLeft = cr.left - sr.left
    const cxRight = cr.right - sr.left
    const cy = cr.top + cr.height / 2 - sr.top
    const edges: MeasuredEdge[] = []

    for (const node of leftNodes) {
      const el = leftRefs.current.get(node.id)
      if (!el) continue
      const nr = el.getBoundingClientRect()
      const x1 = nr.right - sr.left
      const y1 = nr.top + nr.height / 2 - sr.top
      const mid = (x1 + cxLeft) / 2
      edges.push({ id: `l:${node.id}`, side: 'left', d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${cy}, ${cxLeft} ${cy}` })
    }
    for (const node of rightNodes) {
      const el = rightRefs.current.get(node.id)
      if (!el) continue
      const nr = el.getBoundingClientRect()
      const x2 = nr.left - sr.left
      const y2 = nr.top + nr.height / 2 - sr.top
      const mid = (cxRight + x2) / 2
      edges.push({ id: `r:${node.id}`, side: 'right', d: `M ${cxRight} ${cy} C ${mid} ${cy}, ${mid} ${y2}, ${x2} ${y2}` })
    }
    setGeometry({ width: sr.width, height: sr.height, edges })
  }, [leftNodes, rightNodes])

  useLayoutEffect(() => {
    measure()
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [measure])

  const renderPeer = (node: EgoNodeItem, side: 'left' | 'right') => {
    const token = conceptKindToken(node.kind)
    const refMap = side === 'left' ? leftRefs : rightRefs
    const highlighted = hoveredId === node.id
    return (
      <button
        key={`${side}:${node.id}`}
        ref={(el) => {
          if (el) refMap.current.set(node.id, el)
          else refMap.current.delete(node.id)
        }}
        type="button"
        className={`ada-ego-node${highlighted ? ' active' : ''}`}
        style={{
          borderColor: `color-mix(in srgb, var(${token}) 34%, var(--border))`,
          backgroundColor: `color-mix(in srgb, var(${token}) 5%, var(--surface))`,
        }}
        onMouseEnter={() => setHoveredId(node.id)}
        onMouseLeave={() => setHoveredId(null)}
        onClick={() => onSelect(node.id)}
      >
        <div className="ada-ego-node-top">
          <KindBadge kind={node.kind} />
        </div>
        <span className="ada-ego-node-title truncate" title={node.title}>{node.title}</span>
        {node.edgeLabel && <span className="ada-ego-edge-label truncate" title={node.edgeLabel}>{node.edgeLabel}</span>}
      </button>
    )
  }

  return (
    <section className="ada-ego-card">
      <div className="ada-ego-head">
        <div>
          <h3>一跳关系网络</h3>
          <p>展示直接关联的上下游实体、规则、行动与指标口径。</p>
        </div>
        <button type="button" className="ada-ov-link" onClick={onViewAllRelationships}>
          全部关系<ArrowUpRight size={13} aria-hidden="true" />
        </button>
      </div>

      {leftNodes.length === 0 && rightNodes.length === 0 ? (
        <div className="ada-ego-empty">暂未建立关联关系</div>
      ) : (
        <div ref={stageRef} className="ada-ego-stage">
          <svg
            aria-hidden="true"
            className="ada-ego-svg"
            width={geometry.width}
            height={geometry.height}
          >
            {geometry.edges.map((edge) => {
              const targetId = edge.id.slice(2)
              const active = hoveredId === targetId
              return (
                <path
                  key={edge.id}
                  d={edge.d}
                  fill="none"
                  stroke={active ? 'var(--aw-okf-onto-edge-active)' : 'var(--aw-okf-onto-edge-stroke)'}
                  strokeWidth={active ? 2 : 1.35}
                />
              )
            })}
          </svg>
          <div className="ada-ego-col">
            {leftNodes.map((node) => renderPeer(node, 'left'))}
          </div>
          <div ref={centerRef} className="ada-ego-center">
            <span className="ada-ego-center-icon" aria-hidden="true">
              <Box size={16} strokeWidth={1.85} />
            </span>
            <strong>{conceptTitle(entity)}</strong>
            <span className="ada-ego-center-slug">{entity.slug}</span>
          </div>
          <div className="ada-ego-col">
            {rightNodes.map((node) => renderPeer(node, 'right'))}
          </div>
        </div>
      )}

      {overflowCount > 0 && (
        <div className="ada-ego-footer">
          <button type="button" className="ada-inline-link" onClick={onViewAllRelationships}>
            另外 {overflowCount} 个关联节点，点击查看全部
          </button>
        </div>
      )}
    </section>
  )
}
