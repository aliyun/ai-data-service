// Loads & caches all read-only workspace data for a single KB using strictly the 7 frozen APIs:
// SearchKnowledgeBases (per target + omitted Targets for SEMANTIC_MODEL) + parallel GetOntologyObject / GetDataModelObject hydration.
import { useCallback, useEffect, useState } from 'react'
import { errorText } from '../../lib/api.ts'
import {
  getDataModelObject,
  getOntologyObject,
  getWikiPage,
  searchKnowledgeBases,
  type KnowledgeBaseSummary,
  type SearchHit,
} from '../../lib/knowledge.ts'
import {
  adaptDataModelObject,
  adaptOntologyObject,
  buildConceptGraph,
  type ConceptGraph,
  type ConceptNode,
} from './concept-adapter.ts'
import type { WikiDocRecord } from './wiki-directory-model.ts'

export interface KnowledgeWorkspaceData {
  loading: boolean
  error: string
  graph: ConceptGraph
  wikiDocs: WikiDocRecord[]
  documentHits: SearchHit[]
  semanticHits: SearchHit[]
  refresh: () => void
}

interface CachedWorkspace {
  graph: ConceptGraph
  wikiDocs: WikiDocRecord[]
  documentHits: SearchHit[]
  semanticHits: SearchHit[]
}

const EMPTY_GRAPH: ConceptGraph = buildConceptGraph([])
const workspaceCache = new Map<string, CachedWorkspace>()

function dedupeHits(hits: readonly SearchHit[]): SearchHit[] {
  const seen = new Set<string>()
  const out: SearchHit[] = []
  for (const hit of hits) {
    const key = `${hit.Citation.TargetType}:${hit.Citation.ResourceId}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(hit)
  }
  return out
}

async function fetchWorkspace(kbName: string, kb?: KnowledgeBaseSummary): Promise<CachedWorkspace> {
  // Gate requests by Stats when metadata is loaded so empty asset faces never emit pointless queries.
  const needWiki = !kb || kb.Stats.WikiPageCount > 0
  const needOnto = !kb || kb.Stats.OntologyObjectCount > 0
  const needDm = !kb || kb.Stats.DataModelObjectCount > 0
  const needDoc = !kb || kb.Stats.DocumentCount > 0
  const needSemantic = !kb || kb.Stats.SemanticModelCount > 0
  // Live Alibaba Cloud rejects Query="*" on WIKI, DOCUMENT, and omitted Targets (400 InvalidParameter.Format).
  const seedQuery = '知识'
  const fallbackQuery = kb?.DisplayName?.trim() || '数据'

  type TaggedTask = { tag: 'wiki' | 'onto' | 'dm' | 'doc' | 'all'; promise: Promise<{ Hits: SearchHit[] }> }
  const tasks: TaggedTask[] = []
  if (needWiki) {
    tasks.push({
      tag: 'wiki',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: seedQuery, Targets: ['WIKI'], MaxResults: 50 }),
    })
  }
  if (needOnto) {
    tasks.push({
      tag: 'onto',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: '*', Targets: ['ONTOLOGY'], MaxResults: 50 }),
    })
    tasks.push({
      tag: 'onto',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: '业务', Targets: ['ONTOLOGY'], MaxResults: 50 }),
    })
  }
  if (needDm) {
    tasks.push({
      tag: 'dm',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: '*', Targets: ['DATA_MODEL'], MaxResults: 50 }),
    })
    tasks.push({
      tag: 'dm',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: '数据', Targets: ['DATA_MODEL'], MaxResults: 50 }),
    })
  }
  if (needDoc) {
    tasks.push({
      tag: 'doc',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: seedQuery, Targets: ['DOCUMENT'], MaxResults: 50 }),
    })
  }
  if (needSemantic) {
    // Omitting Targets is required by contract to recall SEMANTIC_MODEL snippets.
    tasks.push({
      tag: 'all',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: seedQuery, MaxResults: 50 }),
    })
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.promise))
  let wikiHits: SearchHit[] = []
  let ontoHits: SearchHit[] = []
  let dmHits: SearchHit[] = []
  let docHits: SearchHit[] = []
  let allHits: SearchHit[] = []
  let succeededCount = 0
  let firstError: unknown

  for (let i = 0; i < tasks.length; i += 1) {
    const task = tasks[i]!
    const res = settled[i]!
    if (res.status === 'fulfilled') {
      succeededCount += 1
      const hits = res.value.Hits
      if (task.tag === 'wiki') wikiHits.push(...hits)
      else if (task.tag === 'onto') ontoHits.push(...hits)
      else if (task.tag === 'dm') dmHits.push(...hits)
      else if (task.tag === 'doc') docHits.push(...hits)
      else allHits.push(...hits)
    } else if (firstError === undefined) {
      firstError = res.reason
    }
  }

  if (tasks.length > 0 && succeededCount === 0 && firstError !== undefined) {
    throw firstError
  }

  // Fallback browse queries for KBs whose assets don't match "知识" (e.g., local demo fixtures or niche terms).
  const retryTasks: TaggedTask[] = []
  if (needWiki && wikiHits.length === 0) {
    retryTasks.push({
      tag: 'wiki',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: fallbackQuery, Targets: ['WIKI'], MaxResults: 50 }),
    })
  }
  if (needDoc && docHits.length === 0) {
    retryTasks.push({
      tag: 'doc',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: fallbackQuery, Targets: ['DOCUMENT'], MaxResults: 50 }),
    })
  }
  if (needSemantic && !allHits.some((h) => h.Citation.TargetType === 'SEMANTIC_MODEL')) {
    retryTasks.push({
      tag: 'all',
      promise: searchKnowledgeBases({ KnowledgeBaseNames: [kbName], Query: fallbackQuery, MaxResults: 50 }),
    })
  }
  if (retryTasks.length > 0) {
    const retrySettled = await Promise.allSettled(retryTasks.map((t) => t.promise))
    for (let i = 0; i < retryTasks.length; i += 1) {
      const task = retryTasks[i]!
      const res = retrySettled[i]!
      if (res.status !== 'fulfilled') continue
      if (task.tag === 'wiki') wikiHits.push(...res.value.Hits)
      else if (task.tag === 'doc') docHits.push(...res.value.Hits)
      else allHits.push(...res.value.Hits)
    }
  }

  wikiHits = dedupeHits(wikiHits)
  ontoHits = dedupeHits(ontoHits)
  dmHits = dedupeHits(dmHits)
  docHits = dedupeHits(docHits)
  allHits = dedupeHits(allHits)

  const wikiDocs: WikiDocRecord[] = wikiHits.map((hit) => ({
    wikiPageId: hit.Citation.ResourceId,
    path: hit.Citation.Path ?? `${hit.Citation.ResourceId}.md`,
    title: hit.Citation.Title,
    ...(hit.Snippet ? { snippet: hit.Snippet } : {}),
  }))

  // Always hydrate index.md if Wiki pages exist and it wasn't returned in search hits.
  if (needWiki && !wikiDocs.some((doc) => doc.path === 'index.md')) {
    try {
      const indexPage = await getWikiPage({ KnowledgeBaseName: kbName, Path: 'index.md' })
      if (indexPage.WikiPageId) {
        wikiDocs.unshift({
          wikiPageId: indexPage.WikiPageId,
          path: indexPage.Path || 'index.md',
          title: indexPage.Title || '知识库概览',
        })
      }
    } catch {
      // Missing index.md is non-fatal.
    }
  }

  const ontoIds = [...new Set(ontoHits.map((h) => h.Citation.ResourceId))]
  const dmIds = [...new Set(dmHits.map((h) => h.Citation.ResourceId))]

  const [ontoSettled, dmSettled] = await Promise.all([
    Promise.allSettled(ontoIds.map((id) => getOntologyObject({ KnowledgeBaseName: kbName, OntologyObjectId: id }))),
    Promise.allSettled(dmIds.map((id) => getDataModelObject({ KnowledgeBaseName: kbName, DataModelObjectId: id }))),
  ])

  const concepts: ConceptNode[] = []
  for (const res of ontoSettled) {
    if (res.status === 'fulfilled') concepts.push(adaptOntologyObject(res.value))
  }
  for (const res of dmSettled) {
    if (res.status === 'fulfilled') concepts.push(adaptDataModelObject(res.value))
  }

  const semanticHits = allHits.filter((hit) => hit.Citation.TargetType === 'SEMANTIC_MODEL')

  return {
    graph: buildConceptGraph(concepts),
    wikiDocs,
    documentHits: docHits,
    semanticHits,
  }
}

export function useKnowledgeWorkspaceData(
  kbName: string,
  kb?: KnowledgeBaseSummary,
  kbReady = true,
): KnowledgeWorkspaceData {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{
    kbName: string
    loading: boolean
    error: string
    data: CachedWorkspace
  }>(() => {
    const cached = workspaceCache.get(kbName)
    return {
      kbName,
      loading: !cached,
      error: '',
      data: cached ?? { graph: EMPTY_GRAPH, wikiDocs: [], documentHits: [], semanticHits: [] },
    }
  })

  useEffect(() => {
    if (!kbReady) return
    let cancelled = false
    const cached = revision === 0 ? workspaceCache.get(kbName) : undefined
    if (cached) {
      setState({ kbName, loading: false, error: '', data: cached })
      return
    }
    setState((prev) => ({
      kbName,
      loading: true,
      error: '',
      data: prev.kbName === kbName ? prev.data : { graph: EMPTY_GRAPH, wikiDocs: [], documentHits: [], semanticHits: [] },
    }))
    fetchWorkspace(kbName, kb)
      .then((data) => {
        workspaceCache.set(kbName, data)
        if (!cancelled) setState({ kbName, loading: false, error: '', data })
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setState({
            kbName,
            loading: false,
            error: errorText(reason),
            data: { graph: EMPTY_GRAPH, wikiDocs: [], documentHits: [], semanticHits: [] },
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [kbName, kb, kbReady, revision])

  const refresh = useCallback(() => {
    workspaceCache.delete(kbName)
    setRevision((n) => n + 1)
  }, [kbName])

  const active = state.kbName === kbName ? state : {
    loading: true,
    error: '',
    data: { graph: EMPTY_GRAPH, wikiDocs: [], documentHits: [], semanticHits: [] },
  }

  return {
    loading: active.loading,
    error: active.error,
    graph: active.data.graph,
    wikiDocs: active.data.wikiDocs,
    documentHits: active.data.documentHits,
    semanticHits: active.data.semanticHits,
    refresh,
  }
}
