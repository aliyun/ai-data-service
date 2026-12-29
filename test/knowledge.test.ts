import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { MOCK_ACCESS_KEY_ID, MOCK_ACCESS_KEY_SECRET, createMockAda } from '../scripts/mock-ada.ts'
import { createApp } from '../server/app.ts'
import { ConfigStore } from '../server/config.ts'
import {
  buildConceptGraph,
  type ConceptNode,
} from '../web/components/knowledge/concept-adapter.ts'
import {
  buildActionFlowLayout,
  buildActionOverviewModel,
  buildRuleFlowLayout,
  buildRuleObjectGroups,
} from '../web/components/knowledge/rules-actions-model.ts'
import {
  buildWikiDocTree,
  overviewKnowledgeKind,
  searchWikiDocs,
  wikiTreeAncestors,
} from '../web/components/knowledge/wiki-directory-model.ts'
import { parseRoute, routeHash } from '../web/lib/route.ts'

function listen(server: Server, port = 0): Promise<number> {
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)))
}

let mock: Server
let gateway: Server
let port: number

before(async () => {
  mock = createMockAda({ chunkDelayMs: 1 })
  const mockPort = await listen(mock)
  const envFile = path.join(mkdtempSync(path.join(tmpdir(), 'open-ada-kb-test-')), '.env.local')
  port = 0
  const config = new ConfigStore(envFile, {
    ALIBABA_CLOUD_ACCESS_KEY_ID: MOCK_ACCESS_KEY_ID,
    ALIBABA_CLOUD_ACCESS_KEY_SECRET: MOCK_ACCESS_KEY_SECRET,
    ADA_REGION: 'cn-hangzhou',
  })
  // Reserve an ephemeral port so Origin/Host checks match the actual listener port.
  const probe = createMockAda()
  port = await listen(probe)
  await new Promise<void>((resolve) => probe.close(() => resolve()))
  gateway = createApp({
    config,
    staticDir: tmpdir(),
    port,
    endpointOverride: new URL(`http://127.0.0.1:${mockPort}/`),
  })
  await listen(gateway, port)
})

after(() => {
  gateway.closeAllConnections()
  mock.closeAllConnections()
  gateway.close()
  mock.close()
})

function call(action: string, body: object = {}): Promise<Response> {
  return fetch(`http://127.0.0.1:${port}/api/ada/${action}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}` },
    body: JSON.stringify(body),
  })
}

test('ListKnowledgeBases filters, paginates, and sorts OFFICIAL last', async () => {
  const allRes = await call('ListKnowledgeBases', { MaxResults: 10 })
  assert.equal(allRes.status, 200)
  const all = (await allRes.json()) as {
    Items: { Name: string; Visibility: string; KnowledgeBaseType: string }[]
    TotalCount: number
  }
  assert.equal(all.TotalCount, 4)
  assert.equal(all.Items.at(-1)?.KnowledgeBaseType, 'OFFICIAL')
  assert.equal(all.Items[0]?.Name, 'personal-default-kb')

  const page1 = (await (await call('ListKnowledgeBases', { MaxResults: 2 })).json()) as {
    Items: { Name: string }[]
    NextToken?: string
    TotalCount: number
  }
  assert.equal(page1.Items.length, 2)
  assert.ok(page1.NextToken)
  const page2 = (await (await call('ListKnowledgeBases', { MaxResults: 2, NextToken: page1.NextToken })).json()) as {
    Items: { Name: string }[]
    NextToken?: string
  }
  assert.equal(page2.Items.length, 2)
  assert.equal(page2.NextToken, undefined)

  const filtered = (await (await call('ListKnowledgeBases', { Keyword: '交易', Visibility: 'TENANT' })).json()) as {
    Items: { Name: string }[]
    TotalCount: number
  }
  assert.equal(filtered.TotalCount, 1)
  assert.equal(filtered.Items[0]?.Name, 'trade-analytics-kb')
})

test('QueryKnowledgeBases routes natural language queries and respects KnowledgeBaseNames', async () => {
  const res = await call('QueryKnowledgeBases', { Query: '自然月 APP 支付金额如何计算', MaxResults: 3 })
  assert.equal(res.status, 200)
  const body = (await res.json()) as {
    Candidates: { Name: string; RelevanceScore: number; MatchedTitles: string[] }[]
  }
  assert.equal(body.Candidates[0]?.Name, 'trade-analytics-kb')
  const titles = body.Candidates[0]?.MatchedTitles ?? []
  assert.ok(titles.length > 0)
  assert.equal(new Set(titles).size, titles.length)

  const scoped = (await (await call('QueryKnowledgeBases', {
    Query: '客单价',
    KnowledgeBaseNames: ['ada-official-retail-kb'],
  })).json()) as { Candidates: { Name: string }[] }
  assert.equal(scoped.Candidates.length, 1)
  assert.equal(scoped.Candidates[0]?.Name, 'ada-official-retail-kb')
})

test('SearchKnowledgeBases recalls SEMANTIC_MODEL only when Targets is omitted', async () => {
  const omitted = (await (await call('SearchKnowledgeBases', {
    KnowledgeBaseNames: ['trade-analytics-kb'],
    Query: 'paid_amount 支付',
  })).json()) as { Hits: { Citation: { TargetType: string; SemanticModelRevisionId?: string } }[] }
  assert.ok(omitted.Hits.some((h) => h.Citation.TargetType === 'SEMANTIC_MODEL' && Boolean(h.Citation.SemanticModelRevisionId)))

  const explicitAll = (await (await call('SearchKnowledgeBases', {
    KnowledgeBaseNames: ['trade-analytics-kb'],
    Query: 'paid_amount 支付',
    Targets: ['WIKI', 'ONTOLOGY', 'DATA_MODEL', 'DOCUMENT'],
  })).json()) as { Hits: { Citation: { TargetType: string } }[] }
  assert.ok(explicitAll.Hits.length > 0)
  assert.equal(explicitAll.Hits.some((h) => h.Citation.TargetType === 'SEMANTIC_MODEL'), false)
})

test('GetWikiPage enforces mutually exclusive selectors and ReleaseId matching', async () => {
  const byId = await call('GetWikiPage', {
    KnowledgeBaseName: 'trade-analytics-kb',
    WikiPageId: 'wp_01J9WP00000000000000000001',
  })
  assert.equal(byId.status, 200)
  const page = (await byId.json()) as {
    WikiPage: { Sections: { Trust: { VerificationLevel?: string; PendingRefresh?: boolean } }[]; Evidence: { Status: string; Quote?: string }[] }
  }
  assert.equal(page.WikiPage.Sections[0]?.Trust.VerificationLevel, 'CERTIFIED')
  assert.equal(page.WikiPage.Sections[2]?.Trust.PendingRefresh, true)
  const withdrawn = page.WikiPage.Evidence.find((e) => e.Status === 'WITHDRAWN')
  assert.ok(withdrawn)
  assert.equal(withdrawn.Quote, undefined)

  const byPath = await call('GetWikiPage', {
    KnowledgeBaseName: 'trade-analytics-kb',
    Path: 'domains/trade/metrics/monthly-app-gmv.md',
  })
  assert.equal(byPath.status, 200)

  const both = await call('GetWikiPage', {
    KnowledgeBaseName: 'trade-analytics-kb',
    WikiPageId: 'wp_01J9WP00000000000000000001',
    Path: 'domains/trade/metrics/monthly-app-gmv.md',
  })
  assert.equal(both.status, 400)
  assert.equal(((await both.json()) as { code: string }).code, 'InvalidParameter.MutuallyExclusive')

  const badRel = await call('GetWikiPage', {
    KnowledgeBaseName: 'trade-analytics-kb',
    WikiPageId: 'wp_01J9WP00000000000000000001',
    ReleaseId: 'rel_missing',
  })
  assert.equal(badRel.status, 404)
})

test('GetOntologyObject and GetDataModelObject return full details and 404 when missing', async () => {
  const ontoRes = await call('GetOntologyObject', {
    KnowledgeBaseName: 'trade-analytics-kb',
    OntologyObjectId: 'entity:01J9EN00000000000000000001',
  })
  assert.equal(ontoRes.status, 200)
  const onto = (await ontoRes.json()) as { OntologyObject: { Kind: string; Trust: { VerificationLevel: string } } }
  assert.equal(onto.OntologyObject.Kind, 'ENTITY')
  assert.equal(onto.OntologyObject.Trust.VerificationLevel, 'CERTIFIED')

  const dmRes = await call('GetDataModelObject', {
    KnowledgeBaseName: 'trade-analytics-kb',
    DataModelObjectId: 'metric:01J9MT00000000000000000001',
  })
  assert.equal(dmRes.status, 200)
  const dm = (await dmRes.json()) as { DataModelObject: { Layer: string; Kind: string; ResolvedReferences: unknown[] } }
  assert.equal(dm.DataModelObject.Layer, 'ANALYTICAL')
  assert.equal(dm.DataModelObject.Kind, 'METRIC')
  assert.ok(dm.DataModelObject.ResolvedReferences.length > 0)

  const missingOnto = await call('GetOntologyObject', {
    KnowledgeBaseName: 'trade-analytics-kb',
    OntologyObjectId: 'entity:missing',
  })
  assert.equal(missingOnto.status, 404)

  const missingDm = await call('GetDataModelObject', {
    KnowledgeBaseName: 'trade-analytics-kb',
    DataModelObjectId: 'metric:missing',
  })
  assert.equal(missingDm.status, 404)
})

test('GetKnowledgeDocument handles downloadable, metadata-only, and withdrawn documents', async () => {
  const okRes = await call('GetKnowledgeDocument', {
    KnowledgeBaseName: 'trade-analytics-kb',
    DocumentId: 'doc_01J9DC00000000000000000001',
  })
  assert.equal(okRes.status, 200)
  const ok = (await okRes.json()) as { KnowledgeDocument: { Download?: { DownloadUrl: string; FileName: string } } }
  assert.ok(ok.KnowledgeDocument.Download?.DownloadUrl)
  const downloadRes = await fetch(ok.KnowledgeDocument.Download.DownloadUrl)
  assert.equal(downloadRes.status, 200)
  const bytes = new Uint8Array(await downloadRes.arrayBuffer())
  assert.ok(bytes.byteLength > 100)
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-')

  const noDlRes = await call('GetKnowledgeDocument', {
    KnowledgeBaseName: 'trade-analytics-kb',
    DocumentId: 'doc_01J9DC00000000000000000002',
  })
  assert.equal(noDlRes.status, 200)
  const noDl = (await noDlRes.json()) as { KnowledgeDocument: { Download?: unknown } }
  assert.equal(noDl.KnowledgeDocument.Download, undefined)

  const withdrawnRes = await call('GetKnowledgeDocument', {
    KnowledgeBaseName: 'trade-analytics-kb',
    DocumentId: 'doc_01J9DC00000000000000000003',
  })
  assert.equal(withdrawnRes.status, 410)
  assert.equal(((await withdrawnRes.json()) as { code: string }).code, 'Gone.DocumentWithdrawn')
})

test('parseRoute and routeHash handle knowledge overview and detail routes', () => {
  assert.deepEqual(parseRoute('#/knowledge'), { name: 'knowledge' })
  assert.deepEqual(parseRoute('#/knowledge/trade-analytics-kb'), { name: 'knowledge', kb: 'trade-analytics-kb' })
  assert.deepEqual(
    parseRoute('#/knowledge/trade-analytics-kb?tab=wiki&item=wp_01J9WP00000000000000000001'),
    { name: 'knowledge', kb: 'trade-analytics-kb', tab: 'wiki', item: 'wp_01J9WP00000000000000000001' },
  )
  assert.equal(routeHash({ name: 'knowledge' }), '#/knowledge')
  assert.equal(routeHash({ name: 'knowledge', kb: 'trade-analytics-kb' }), '#/knowledge/trade-analytics-kb')
  assert.equal(routeHash({ name: 'knowledge', kb: 'trade-analytics-kb', tab: 'overview' }), '#/knowledge/trade-analytics-kb')
  assert.equal(
    routeHash({ name: 'knowledge', kb: 'trade-analytics-kb', tab: 'wiki', item: 'wp_01J9WP00000000000000000001' }),
    '#/knowledge/trade-analytics-kb?tab=wiki&item=wp_01J9WP00000000000000000001',
  )
  assert.equal(routeHash({ name: 'knowledge', kb: 'a/b' }), '#/knowledge/a%2Fb')
})

test('wiki-directory-model builds structural Ada tree, ancestors, search, and overview kinds', () => {
  const docs = [
    { wikiPageId: 'w_idx', path: 'index.md', title: '首页' },
    { wikiPageId: 'w_dom', path: 'domains/trade/overview.md', title: '交易域说明', domainId: 'dom_trade' },
    { wikiPageId: 'w_gmv', path: 'domains/trade/metrics/monthly-app-gmv.md', title: '自然月 APP 支付金额', domainId: 'dom_trade' },
    { wikiPageId: 'w_dim', path: 'domains/trade/dimensions/channel.md', title: '支付渠道', domainId: 'dom_trade' },
    { wikiPageId: 'w_qa', path: 'qa/why-diff.md', title: '为什么口径不一致？' },
  ]
  const tree = buildWikiDocTree(docs)
  assert.equal(tree[0]?.path, 'index.md')
  assert.equal(tree[1]?.name, '数据域')
  assert.equal(tree[2]?.name, '问答沉淀')

  const ancestors = wikiTreeAncestors(tree, 'domains/trade/metrics/monthly-app-gmv.md')
  assert.deepEqual(ancestors, ['domains', 'domains/trade', 'domains/trade/metrics'])

  const hits = searchWikiDocs(docs, 'APP')
  assert.equal(hits.length, 1)
  assert.equal(hits[0]?.wikiPageId, 'w_gmv')

  assert.equal(overviewKnowledgeKind(docs[0]!), 'index')
  assert.equal(overviewKnowledgeKind(docs[2]!), 'metric')
  assert.equal(overviewKnowledgeKind(docs[3]!), 'dimension')
})

test('rules-actions-model groups rules with 1-to-N fan-out and actions with N-to-1 convergence', () => {
  const baseTrust = { Origin: 'HUMAN' as const, VerificationLevel: 'CONFIRMED' as const }
  const baseProv = { VerifiedRecords: [], Sources: [], Evidence: [] }
  const makeNode = (partial: Omit<ConceptNode, 'tags' | 'fields' | 'refs' | 'trust' | 'provenance' | 'updatedAt' | 'releaseId'> & Partial<Pick<ConceptNode, 'fields' | 'refs'>>): ConceptNode => ({
    tags: [],
    fields: {},
    refs: {},
    trust: baseTrust,
    provenance: baseProv,
    updatedAt: '2026-12-28T00:00:00Z',
    releaseId: 'rel_1',
    ...partial,
  })

  const graph = buildConceptGraph([
    makeNode({ id: 'entity:order', namespace: 'ONTOLOGY', kind: 'entity', slug: 'order', title: '订单' }),
    makeNode({ id: 'entity:member', namespace: 'ONTOLOGY', kind: 'entity', slug: 'member', title: '会员' }),
    makeNode({ id: 'property:status', namespace: 'ONTOLOGY', kind: 'property', slug: 'status', title: '订单状态', refs: { entity_ref: [{ ref: 'entity:order' }] } }),
    makeNode({ id: 'rule:1', namespace: 'ONTOLOGY', kind: 'rule', slug: 'r1', title: '规则1', fields: { rule_kind: 'business', severity: 'block' }, refs: { applies_to_ref: [{ ref: 'entity:order' }] } }),
    makeNode({ id: 'rule:2', namespace: 'ONTOLOGY', kind: 'rule', slug: 'r2', title: '规则2', fields: { rule_kind: 'data', severity: 'warn' }, refs: { applies_to_ref: [{ ref: 'entity:order' }] } }),
    makeNode({ id: 'rule:3', namespace: 'ONTOLOGY', kind: 'rule', slug: 'r3', title: '行动前置规则', fields: { rule_kind: 'business', severity: 'block' }, refs: { applies_to_ref: [{ ref: 'action:1' }] } }),
    makeNode({ id: 'action:1', namespace: 'ONTOLOGY', kind: 'action', slug: 'a1', title: '自动退款', refs: { object_ref: [{ ref: 'entity:order' }], changes: [{ ref: 'property:status', to: 'REFUNDED' }] } }),
    makeNode({ id: 'action:2', namespace: 'ONTOLOGY', kind: 'action', slug: 'a2', title: '人工退款', refs: { object_ref: [{ ref: 'entity:order' }], changes: [{ ref: 'property:status', to: 'REFUNDED' }] } }),
  ])

  const ruleGroups = buildRuleObjectGroups(graph)
  assert.equal(ruleGroups.length, 1)
  assert.equal(ruleGroups[0]?.entries.length, 3)
  const ruleLayout = buildRuleFlowLayout(ruleGroups[0]!.entries, 4)
  // Two rules share the entity:order anchor (1-to-N fan-out)
  const selfAnchor = ruleLayout.anchors.find((a) => a.anchorKind === 'self')
  assert.ok(selfAnchor)
  assert.equal(selfAnchor.rowEnd - selfAnchor.rowStart + 1, 2)

  const actionModel = buildActionOverviewModel(graph)
  assert.equal(actionModel.totalActions, 2)
  assert.equal(actionModel.staticEntities.length, 1)
  assert.equal(actionModel.staticEntities[0]?.id, 'entity:member')
  const actionLayout = buildActionFlowLayout(actionModel.groups[0]!.entries)
  assert.equal(actionLayout.hasAnyRule, true)
  // Both actions converge on property:status -> REFUNDED (N-to-1 convergence)
  assert.equal(actionLayout.targets.length, 1)
  assert.equal(actionLayout.targets[0]?.convergedCount, 2)
})

test('static server serves PNG assets with image/png content-type', async () => {
  const staticRoot = mkdtempSync(path.join(tmpdir(), 'open-ada-png-test-'))
  writeFileSync(path.join(staticRoot, 'sample.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  const pngPort = await new Promise<number>((resolve) => {
    const probe = createMockAda()
    probe.listen(0, '127.0.0.1', () => {
      const p = (probe.address() as AddressInfo).port
      probe.close(() => resolve(p))
    })
  })
  const envFile = path.join(mkdtempSync(path.join(tmpdir(), 'open-ada-png-env-')), '.env.local')
  const pngServer = createApp({ config: new ConfigStore(envFile, {}), staticDir: staticRoot, port: pngPort })
  await listen(pngServer, pngPort)
  try {
    const res = await fetch(`http://127.0.0.1:${pngPort}/sample.png`)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'image/png')
  } finally {
    pngServer.closeAllConnections()
    pngServer.close()
  }
})
