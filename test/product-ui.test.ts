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
import { resolveAgentLogoFile, resolveAgentLogoTheme } from '../web/lib/agent-logo.ts'
import {
  firstLineSummary,
  isSubagentToolCall,
  normalizeBaseModelId,
  parseToolTitle,
  resolveProcessSummary,
  resolveToolAction,
  splitAnalysisActions,
  toolInputSummary,
} from '../web/lib/chat-stream-model.ts'
import { filterAndRankAgents, pickDefaultAgentName } from '../web/lib/agent-selection.ts'
import {
  DASHBOARD_TEMPLATES,
  createTemplateSource,
  dashboardPublicationBadge,
  filterAndSortDashboards,
  resolveVisualizationKind,
} from '../web/lib/dashboard-model.ts'
import { parseRoute, routeHash } from '../web/lib/route.ts'
import {
  buildAgentSessionGroups,
  buildSessionGroups,
  classifyTimeBucket,
  formatRelativeTime,
} from '../web/lib/session-grouping.ts'
import { buildSkillCategoryGroups, resolveSkillCategory } from '../web/lib/skill-category.ts'

function listen(server: Server, port = 0): Promise<number> {
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)))
}

function reservePort(): Promise<number> {
  return new Promise((resolve) => {
    const probe = createMockAda()
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo
      probe.close(() => resolve(port))
    })
  })
}

let mock: Server
let gateway: Server
let demoMock: Server
let demoGateway: Server
let port: number
let demoPort: number
let staticDir: string

before(async () => {
  staticDir = mkdtempSync(path.join(tmpdir(), 'open-ada-static-'))
  writeFileSync(path.join(staticDir, 'sample.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]))

  mock = createMockAda({ chunkDelayMs: 1 })
  const mockPort = await listen(mock)
  const envFile = path.join(mkdtempSync(path.join(tmpdir(), 'open-ada-dash-test-')), '.env.local')
  port = await reservePort()
  gateway = createApp({
    config: new ConfigStore(envFile, {
      ALIBABA_CLOUD_ACCESS_KEY_ID: MOCK_ACCESS_KEY_ID,
      ALIBABA_CLOUD_ACCESS_KEY_SECRET: MOCK_ACCESS_KEY_SECRET,
      ADA_REGION: 'cn-hangzhou',
    }),
    staticDir,
    port,
    endpointOverride: new URL(`http://127.0.0.1:${mockPort}/`),
  })
  await listen(gateway, port)

  demoMock = createMockAda({ chunkDelayMs: 1, seedDemoSessions: true })
  const demoMockPort = await listen(demoMock)
  const demoEnvFile = path.join(mkdtempSync(path.join(tmpdir(), 'open-ada-demo-test-')), '.env.local')
  demoPort = await reservePort()
  demoGateway = createApp({
    config: new ConfigStore(demoEnvFile, {
      ALIBABA_CLOUD_ACCESS_KEY_ID: MOCK_ACCESS_KEY_ID,
      ALIBABA_CLOUD_ACCESS_KEY_SECRET: MOCK_ACCESS_KEY_SECRET,
      ADA_REGION: 'cn-hangzhou',
    }),
    staticDir,
    port: demoPort,
    endpointOverride: new URL(`http://127.0.0.1:${demoMockPort}/`),
  })
  await listen(demoGateway, demoPort)
})

after(() => {
  for (const s of [gateway, mock, demoGateway, demoMock]) {
    s.closeAllConnections()
    s.close()
  }
})

function post(targetPort: number, pathname: string, body: object): Promise<Response> {
  return fetch(`http://127.0.0.1:${targetPort}${pathname}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${targetPort}` },
    body: JSON.stringify(body),
  })
}

test('session-grouping classifies buckets, defaults earlier collapsed, and groups by agent', () => {
  const now = new Date(2026, 11, 29, 15, 0, 0).getTime()
  const day = 86_400_000
  assert.equal(classifyTimeBucket(now - 30_000, now), 'today')
  assert.equal(classifyTimeBucket(now - day, now), 'yesterday')
  assert.equal(classifyTimeBucket(now - 40 * day, now), 'earlier')

  const sessions = [
    { sessionId: 's1', title: '今天', agentName: 'ada-assistant', updatedAt: now - 5 * 60_000 },
    { sessionId: 's2', title: '昨天', agentName: 'data-analyst-agent', updatedAt: now - day },
    { sessionId: 's3', title: '很久前', agentName: 'ada-assistant', updatedAt: now - 45 * day },
  ]
  const timeGroups = buildSessionGroups(sessions, now)
  assert.deepEqual(timeGroups.map((g) => g.bucket), ['today', 'yesterday', 'earlier'])
  assert.equal(timeGroups[0]?.defaultCollapsed, false)
  assert.equal(timeGroups[2]?.defaultCollapsed, true)

  const agentGroups = buildAgentSessionGroups(sessions, (name) => (name === 'ada-assistant' ? 'Ada 助手' : name))
  assert.equal(agentGroups.length, 2)
  assert.equal(agentGroups[0]?.label, 'Ada 助手')
  assert.equal(agentGroups[0]?.sessions.length, 2)

  assert.equal(formatRelativeTime(now - 20_000, now), '刚刚')
  assert.equal(formatRelativeTime(now - 10 * 60_000, now), '10 分钟前')
})

test('filterAndRankAgents ranks displayName above description and ignores shared affixes', () => {
  const agents = [
    { agentId: 'agent_1', name: 'helper-bot', displayName: '通用助手', description: '擅长数据分析任务' },
    { agentId: 'agent_2', name: 'ada-data-analysis-agent', displayName: '数据分析专家', description: '核心 BI' },
    { agentId: 'agent_3', name: 'custom-bi', displayName: '数据分析', description: '精确匹配' },
  ]
  const ranked = filterAndRankAgents(agents, '数据分析')
  assert.deepEqual(ranked.map((a) => a.name), ['custom-bi', 'ada-data-analysis-agent', 'helper-bot'])

  // Query solely matching shared affix "ada-" or "agent_" must not hit every agent.
  assert.equal(filterAndRankAgents(agents, 'ada').length, 0)
  assert.equal(filterAndRankAgents(agents, 'agent_').length, 0)
})

test('resolveAgentLogoFile maps product keywords and defaults custom agents cleanly', () => {
  assert.equal(resolveAgentLogoFile({ name: 'data-analyst-agent', official: true }), 'data-analysis.png')
  assert.equal(resolveAgentLogoFile({ name: 'ada-hologres-agent', official: true }), 'holo.png')
  assert.equal(resolveAgentLogoFile({ name: 'my-helper', official: false }), 'custom.png')
  assert.equal(resolveAgentLogoTheme({ name: 'ada-assistant', official: true }), 'violet')
  assert.equal(resolveAgentLogoTheme({ name: 'data-analyst-agent', official: true }), 'cyan')
})

test('skill-category groups skills in Ada fixed category order with fallback inference', () => {
  const skills = [
    { name: 'z-report', displayName: '日报', description: '输出报告', category: 'report' },
    { name: 'a-sql', displayName: 'SQL 助手', description: '优化查询' },
    { name: 'kb-search', displayName: '知识检索', description: 'Wiki 语义', category: 'knowledge' },
  ]
  assert.equal(resolveSkillCategory(skills[1]!), 'dataInsight')
  const groups = buildSkillCategoryGroups(skills)
  assert.deepEqual(groups.map((g) => g.key), ['dataInsight', 'report', 'knowledge'])
})

test('dashboard-model filters, sorts, builds template source, and picks badge/viz', () => {
  assert.equal(dashboardPublicationBadge({ permission: 'READ', latestVersion: '4', publishedVersion: '4' }).label, '仅查看')
  assert.equal(dashboardPublicationBadge({ permission: 'OWNER', latestVersion: '3', publishedVersion: '2' }).label, '有新草稿')
  assert.equal(dashboardPublicationBadge({ permission: 'OWNER', latestVersion: '1', publishedVersion: null }).label, '草稿')
  assert.equal(dashboardPublicationBadge({ permission: 'OWNER', latestVersion: '2', publishedVersion: '2' }).label, '已发布')

  const list = [
    { dashboardId: 'd1', name: 'a', title: '营收', description: '', latestVersion: '1', publishedVersion: '1', permission: 'OWNER' as const, revision: 'r1', gmtCreate: 100, gmtModified: 500 },
    { dashboardId: 'd2', name: 'b', title: '共享财务', description: '', latestVersion: '1', publishedVersion: '1', permission: 'READ' as const, revision: 'r2', gmtCreate: 200, gmtModified: 900 },
  ]
  assert.deepEqual(filterAndSortDashboards(list, { scope: 'OWNED', search: '', sort: 'UPDATED_AT_DESC' }).map((d) => d.dashboardId), ['d1'])
  assert.deepEqual(filterAndSortDashboards(list, { scope: 'SHARED', search: '', sort: 'UPDATED_AT_DESC' }).map((d) => d.dashboardId), ['d2'])

  const tpl = createTemplateSource(DASHBOARD_TEMPLATES[0]!, '测试看板', '描述')
  assert.equal(tpl.schemaVersion, 2)
  assert.equal(typeof tpl.html, 'string')
  assert.match(tpl.html as string, /cdn\.tailwindcss\.com/)
  assert.deepEqual((tpl.descriptor as Record<string, unknown>).queries, [])
  assert.deepEqual((tpl.descriptor as Record<string, unknown>).analysis, { modules: [] })
  assert.deepEqual((tpl.descriptor as Record<string, unknown>).insightSlots, [])
  assert.equal('insightMarkdown' in (tpl.descriptor as Record<string, unknown>), false)
  assert.equal(resolveVisualizationKind('kpi', [{ name: 'm', type: 'STRING', nullable: false }, { name: 'v', type: 'DECIMAL', nullable: false }], [['a', 1]]), 'kpi')
  // Live-cloud auto visualization inference (omitted Visualization field)
  assert.equal(
    resolveVisualizationKind(
      'auto',
      [
        { name: 'total_gmv', type: 'DECIMAL', nullable: true },
        { name: 'total_order_cnt', type: 'INTEGER', nullable: true },
        { name: 'paid_rate', type: 'DECIMAL', nullable: true },
      ],
      [['27550918686.91', 21967381, '0.9199']],
    ),
    'kpi',
  )
  assert.equal(
    resolveVisualizationKind(
      'auto',
      [
        { name: 'stat_date', type: 'DATE', nullable: false },
        { name: 'gmv', type: 'DECIMAL', nullable: true },
      ],
      [
        ['2026-09-09', '160496291.51'],
        ['2026-09-10', '541914148.1'],
      ],
    ),
    'trend',
  )
  assert.equal(
    resolveVisualizationKind(
      'auto',
      [
        { name: 'category', type: 'STRING', nullable: true },
        { name: 'gmv', type: 'DECIMAL', nullable: true },
      ],
      [
        ['手机数码', '3450664736.04'],
        ['图书文娱', '3446867898.41'],
      ],
    ),
    'bar',
  )
  assert.equal(
    resolveVisualizationKind(
      'auto',
      [
        { name: 'a', type: 'STRING', nullable: true },
        { name: 'b', type: 'STRING', nullable: true },
      ],
      [['x', 'y'], ['z', 'w']],
    ),
    'table',
  )
})

test('live chat helpers normalize model ids, pick Ada default agent, and split analysis-actions', () => {
  assert.equal(normalizeBaseModelId('economy(openai)'), 'economy')
  assert.equal(normalizeBaseModelId('performance'), 'performance')

  assert.equal(
    pickDefaultAgentName([
      { name: 'ada-embodied-agent', displayName: '具身数据专家', official: true },
      { name: 'ada-super-agent', displayName: 'Ada', official: true },
    ]),
    'ada-super-agent',
  )
  assert.equal(
    pickDefaultAgentName([
      { name: 'ada-embodied-agent', displayName: '具身数据专家', official: true },
      { name: 'custom-ada', displayName: 'Ada', official: true },
    ]),
    'custom-ada',
  )

  const parsed = splitAnalysisActions(
    '分析结论如下。\n\n```analysis-actions\n{"questions":[{"text":"追问 1"},{"text":"追问 2"},{"text":"追问 1"}]}\n```',
    false,
  )
  assert.equal(parsed.content, '分析结论如下。')
  assert.deepEqual(parsed.questions, ['追问 1', '追问 2'])

  const streaming = splitAnalysisActions('分析结论。\n```analysis-actions\n{"questions":[{"text":"未完', true)
  assert.equal(streaming.content, '分析结论。')
  assert.deepEqual(streaming.questions, [])

  const malformed = splitAnalysisActions('正文。\n\n```analysis-actions\n{not json}\n```', false)
  assert.equal(malformed.content, '正文。')
  assert.deepEqual(malformed.questions, [])
})

test('route parsing supports agents detail/new and dashboards detail routes', () => {
  assert.deepEqual(parseRoute('#/agents'), { name: 'agents' })
  assert.deepEqual(parseRoute('#/agents/new'), { name: 'agents', mode: 'new' })
  assert.deepEqual(parseRoute('#/agents/data-analyst-agent'), { name: 'agents', agent: 'data-analyst-agent' })
  assert.deepEqual(parseRoute('#/dashboards'), { name: 'dashboards' })
  assert.deepEqual(parseRoute('#/dashboards/dash_trade_overview'), { name: 'dashboards', dashboardId: 'dash_trade_overview' })
  assert.equal(routeHash({ name: 'agents', mode: 'new' }), '#/agents/new')
  assert.equal(routeHash({ name: 'dashboards', dashboardId: 'd-1' }), '#/dashboards/d-1')
  assert.deepEqual(
    parseRoute('#/chat?agent=data-analyst-agent&prompt=%E5%88%86%E6%9E%90+GMV'),
    { name: 'chat', agent: 'data-analyst-agent', prompt: '分析 GMV' },
  )
  assert.equal(
    routeHash({ name: 'chat', agent: 'data-analyst-agent', prompt: '分析 GMV' }),
    '#/chat?agent=data-analyst-agent&prompt=%E5%88%86%E6%9E%90+GMV',
  )
})

test('gateway serves .jpg static files with image/jpeg and keeps CSP img-src self data:', async () => {
  const res = await fetch(`http://127.0.0.1:${port}/sample.jpg`)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'image/jpeg')
  assert.match(res.headers.get('content-security-policy') ?? '', /img-src 'self' data:/)
})

test('mock-ada seeds multi-bucket demo sessions only when seedDemoSessions is true', async () => {
  const emptyRes = await post(port, '/api/ada/ListAgentSessions', { Jsonrpc: '2.0', Id: '1', Params: JSON.stringify({ MaxResults: 50 }) })
  const emptyBody = (await emptyRes.json()) as { JsonRpcResponse: { Result: { SessionList: string } } }
  assert.equal(JSON.parse(emptyBody.JsonRpcResponse.Result.SessionList).length, 0)

  const seededRes = await post(demoPort, '/api/ada/ListAgentSessions', { Jsonrpc: '2.0', Id: '2', Params: JSON.stringify({ MaxResults: 50 }) })
  const seededBody = (await seededRes.json()) as { JsonRpcResponse: { Result: { SessionList: string } } }
  const seededList = JSON.parse(seededBody.JsonRpcResponse.Result.SessionList) as { sessionId: string }[]
  assert.equal(seededList.length, 4)
})

test('all 13 Dashboard Public OpenAPIs work end-to-end with optimistic locking and READ guard', async () => {
  const listRes = await post(port, '/api/ada/ListDashboards', { MaxResults: 20 })
  assert.equal(listRes.status, 200)
  const listed = (await listRes.json()) as { Dashboards: { DashboardId: string; Permission: string }[] }
  assert.equal(listed.Dashboards.length, 4)

  // READ shared dashboard rejects write & unpublished access.
  const deniedUpdate = await post(port, '/api/ada/UpdateDashboard', { DashboardId: 'dash_finance_close', Title: 'hacked' })
  assert.equal(deniedUpdate.status, 403)

  // Create -> Get -> Update (conflict + success) -> Versions -> Publish -> Restore -> Execute/Poll/Result/Cancel -> Upload -> Delete.
  const uploadRes = await post(port, '/api/ada/CreateDashboardSourceUpload', { SizeBytes: 128, Endpoint: 'PUBLIC' })
  assert.equal(uploadRes.status, 200)

  const createRes = await post(port, '/api/ada/CreateDashboard', {
    Title: '集成测试看板',
    Description: '测试用',
    Source: JSON.stringify(createTemplateSource(DASHBOARD_TEMPLATES[0]!, '集成测试看板', '测试用')),
  })
  assert.equal(createRes.status, 200)
  const created = (await createRes.json()) as { Dashboard: { DashboardId: string; Revision: string } }
  const id = created.Dashboard.DashboardId

  const conflictRes = await post(port, '/api/ada/UpdateDashboard', {
    DashboardId: id,
    ExpectedRevision: 'stale-rev',
    Title: '冲突标题',
  })
  assert.equal(conflictRes.status, 409)

  const updateRes = await post(port, '/api/ada/UpdateDashboard', {
    DashboardId: id,
    ExpectedRevision: created.Dashboard.Revision,
    Title: '集成测试看板 v2',
    CommitMessage: '更新标题',
  })
  assert.equal(updateRes.status, 200)
  const updated = (await updateRes.json()) as { Version: string; Revision: string }
  assert.equal(updated.Version, '2')

  const versionsRes = await post(port, '/api/ada/ListDashboardVersions', { DashboardId: id })
  assert.equal(versionsRes.status, 200)
  assert.equal(((await versionsRes.json()) as { Versions: unknown[] }).Versions.length, 2)

  const pubRes = await post(port, '/api/ada/PublishDashboardVersion', {
    DashboardId: id,
    DashboardVersion: '2',
    ExpectedRevision: updated.Revision,
  })
  assert.equal(pubRes.status, 200)
  const pubRev = ((await pubRes.json()) as { Revision: string }).Revision

  const restoreRes = await post(port, '/api/ada/RestoreDashboardVersion', {
    DashboardId: id,
    DashboardVersion: '1',
    ExpectedRevision: pubRev,
  })
  assert.equal(restoreRes.status, 200)
  const restored = (await restoreRes.json()) as { Version: string; Revision: string }
  assert.equal(restored.Version, '3')

  const execRes = await post(port, '/api/ada/ExecuteDashboardQueries', {
    DashboardId: 'dash_trade_overview',
    DashboardVersion: '3',
    FilterValues: JSON.stringify({ date_range: '7d' }),
  })
  assert.equal(execRes.status, 200)
  const execId = ((await execRes.json()) as { Executions: { ExecutionId: string }[] }).Executions[0]!.ExecutionId

  const statusRes = await post(port, '/api/ada/GetDashboardExecution', { DashboardId: 'dash_trade_overview', ExecutionId: execId })
  assert.equal(statusRes.status, 200)
  assert.equal(((await statusRes.json()) as { Status: string }).Status, 'SUCCEEDED')

  const resultRes = await post(port, '/api/ada/GetDashboardExecutionResult', { DashboardId: 'dash_trade_overview', ExecutionId: execId })
  assert.equal(resultRes.status, 200)
  assert.ok(((await resultRes.json()) as { Rows: unknown[] }).Rows.length > 0)

  const cancelRes = await post(port, '/api/ada/CancelDashboardExecution', { DashboardId: 'dash_trade_overview', ExecutionId: execId })
  assert.equal(cancelRes.status, 200)
  assert.equal(((await cancelRes.json()) as { Status: string }).Status, 'ALREADY_FINISHED')

  const getRes = await post(port, '/api/ada/GetDashboard', { DashboardId: id, IncludeContent: true })
  assert.equal(getRes.status, 200)

  const delRes = await post(port, '/api/ada/DeleteDashboard', { DashboardId: id, ExpectedRevision: restored.Revision })
  assert.equal(delRes.status, 200)
})

test('chat-stream-model summarizes thoughts, tool inputs, titles, delegation, and turn status', () => {
  assert.equal(firstLineSummary('\n## **GMV** 汇总结论\n下一行'), 'GMV 汇总结论')
  assert.equal(toolInputSummary({ table: 'orders', query: 'SELECT * FROM orders' }), 'SELECT * FROM orders')
  assert.equal(toolInputSummary('ls -la\npwd'), 'ls -la')
  assert.equal(parseToolTitle('Shell: pwd && ls -la (Check dir)'), 'Shell: Check dir')
  assert.equal(isSubagentToolCall({ title: 'delegate to analyst', kind: 'other' }), true)
  assert.equal(isSubagentToolCall({ title: 'run query for agent-service', kind: 'search' }), false)
  assert.equal(resolveToolAction({ title: '查询订单表 orders', kind: 'search' }).key, 'query')
  assert.equal(resolveToolAction({ title: 'delegate task', kind: 'other' }).key, 'delegate')

  assert.equal(resolveProcessSummary([], { active: true, waiting: true }).statusLabel, '等待回复')
  assert.equal(
    resolveProcessSummary([{ type: 'tool', title: '查询订单表 orders', kind: 'search', status: 'in_progress' }], { active: true }).statusLabel,
    '正在数据查询…',
  )
  assert.equal(
    resolveProcessSummary([{ type: 'tool', title: '查询订单表 orders', kind: 'search', status: 'completed' }], { active: false }).statusLabel,
    '数据查询 · 1 个步骤',
  )
  assert.equal(
    resolveProcessSummary([
      { type: 'tool', title: '查询', kind: 'search', status: 'completed' },
      { type: 'tool', title: '汇总', kind: 'other', status: 'failed' },
    ], { active: false }).statusLabel,
    '执行异常 · 2 个步骤',
  )
})
