// Local mock implementation of the 7 frozen read-only Ada Knowledge OpenAPIs (Ada/2026-07-01).
// Shapes follow Ada/2026-07-01 read-only Knowledge OpenAPI: ContentTrust, SearchKnowledgeBases Targets/SEMANTIC_MODEL rules,
// mutually exclusive selectors on GetWikiPage/GetKnowledgeDocument, 410 Gone.DocumentWithdrawn, and official-last sorting.
import { randomUUID } from 'node:crypto'
import type { ServerResponse } from 'node:http'

type Json = Record<string, unknown>

export class KnowledgeMockError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const KNOWLEDGE_ACTIONS = new Set([
  'ListKnowledgeBases',
  'QueryKnowledgeBases',
  'SearchKnowledgeBases',
  'GetWikiPage',
  'GetOntologyObject',
  'GetDataModelObject',
  'GetKnowledgeDocument',
])

const VALID_KB_TYPES = new Set(['PERSONAL_DEFAULT', 'DEDICATED', 'OFFICIAL'])
const VALID_VISIBILITIES = new Set(['PRIVATE', 'TENANT', 'OFFICIAL'])
const VALID_SEARCH_TARGETS = new Set(['WIKI', 'ONTOLOGY', 'DATA_MODEL', 'DOCUMENT'])

interface SeedDocument {
  DocumentId: string
  DocumentRevisionId: string
  KnowledgeBaseId: string
  Path: string
  RevisionNumber: number
  Status: 'ACTIVE' | 'WITHDRAWN'
  ContentType: string
  SizeBytes: number
  FileName: string
  Downloadable: boolean
  MockBody: string
  CreatedAt: string
  UpdatedAt: string
}

interface SeedSemanticSnippet {
  ResourceId: string
  SemanticModelRevisionId: string
  Title: string
  Path: string
  Snippet: string
  Keywords: string[]
}

interface SeedKnowledgeBase {
  KnowledgeBaseId: string
  Name: string
  DisplayName: string
  Description: string
  KnowledgeBaseType: 'PERSONAL_DEFAULT' | 'DEDICATED' | 'OFFICIAL'
  Visibility: 'PRIVATE' | 'TENANT' | 'OFFICIAL'
  OutputLanguage: string
  ConnectorIds: string[]
  CurrentReleaseId: string
  Revision: string
  DomainCount: number
  CreatedBy: string
  CreatedAt: string
  UpdatedAt: string
  IndexReady: boolean
  Wikis: Json[]
  OntologyObjects: Json[]
  DataModelObjects: Json[]
  Documents: SeedDocument[]
  SemanticSnippets: SeedSemanticSnippet[]
}

interface DownloadEntry {
  contentType: string
  fileName: string
  body: Buffer
}

function buildMinimalPdf(title: string, lines: string[]): Buffer {
  // Valid minimal single-page PDF so downloads work cleanly as application/pdf in local previews.
  const sanitize = (s: string): string =>
    s.replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '\\$&')
  const streamLines = [
    'BT',
    '/F1 14 Tf',
    '48 760 Td',
    `(${sanitize(title)}) Tj`,
    '/F1 10 Tf',
    ...lines.flatMap((line) => ['0 -18 Td', `(${sanitize(line)}) Tj`]),
    'ET',
  ].join('\n')
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `5 0 obj << /Length ${Buffer.byteLength(streamLines, 'utf8')} >> stream\n${streamLines}\nendstream endobj`,
  ]
  let out = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(out, 'utf8'))
    out += `${obj}\n`
  }
  const xrefPos = Buffer.byteLength(out, 'utf8')
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i += 1) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  out += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`
  return Buffer.from(out, 'utf8')
}

function requestId(): string {
  return randomUUID().toUpperCase()
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function optionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function parseJsonArray(raw: unknown, field: string): string[] | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw) as unknown
    } catch {
      throw new KnowledgeMockError(400, 'InvalidParameter.Format', `${field} must be a valid JSON string array.`)
    }
  }
  if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== 'string' || !item.trim())) {
    throw new KnowledgeMockError(400, 'InvalidParameter.Format', `${field} must be a non-empty array of strings.`)
  }
  if (new Set(parsed).size !== parsed.length) {
    throw new KnowledgeMockError(400, 'InvalidParameter.Format', `${field} must contain unique items.`)
  }
  return parsed as string[]
}

function parseIntInRange(raw: unknown, field: string, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw === null || raw === '') return fallback
  const n = Number(raw)
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new KnowledgeMockError(400, 'InvalidParameter.Format', `${field} must be an integer between ${min} and ${max}.`)
  }
  return n
}

function decodeOffset(token: string | undefined): number {
  if (!token) return 0
  try {
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as { offset?: unknown }
    if (typeof parsed.offset === 'number' && Number.isInteger(parsed.offset) && parsed.offset >= 0) {
      return parsed.offset
    }
  } catch {
    // Fall through to contract error below.
  }
  throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'NextToken is invalid.')
}

function encodeOffset(offset: number): string {
  return Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64url')
}

function tokenizeQuery(raw: string): string[] {
  const lower = raw.toLowerCase().trim()
  if (!lower || lower === '*') return []
  const parts = lower.split(/[\s,，。？?、;；:：/]+/).filter((part) => part.length > 0)
  const grams = new Set<string>(parts)
  // Add short 2-char CJK bi-grams so natural Chinese questions match titles and snippets smoothly.
  for (const part of parts) {
    if (/[\u4e00-\u9fff]/.test(part) && part.length >= 2) {
      for (let i = 0; i <= part.length - 2; i += 1) {
        grams.add(part.slice(i, i + 2))
      }
    }
  }
  return [...grams]
}

function scoreMatch(query: string, tokens: string[], haystack: string, title = ''): number {
  const lower = query.toLowerCase().trim()
  if (!lower || lower === '*') return 0.5
  const textLower = haystack.toLowerCase()
  const titleLower = title.toLowerCase()
  let score = 0
  if (titleLower.includes(lower)) score += 0.65
  else if (textLower.includes(lower)) score += 0.48
  if (tokens.length > 0) {
    let matched = 0
    for (const token of tokens) {
      if (titleLower.includes(token)) matched += 1.4
      else if (textLower.includes(token)) matched += 1
    }
    score += Math.min(0.6, (matched / tokens.length) * 0.45)
  }
  return Number(Math.min(0.99, score).toFixed(3))
}

function seedData(): { knowledgeBases: SeedKnowledgeBase[]; downloads: Map<string, DownloadEntry> } {
  const tradeKbId = 'kb_01J9KB00000000000000000001'
  const tradeRelId = 'rel_01J9RE00000000000000000001'
  const opsKbId = 'kb_01J9KB00000000000000000002'
  const opsRelId = 'rel_01J9RE00000000000000000002'
  const personalKbId = 'kb_01J9KB00000000000000000003'
  const personalRelId = 'rel_01J9RE00000000000000000003'
  const officialKbId = 'kb_01J9KB00000000000000000004'
  const officialRelId = 'rel_01J9RE00000000000000000004'

  const tradeDocs: SeedDocument[] = [
    {
      DocumentId: 'doc_01J9DC00000000000000000001',
      DocumentRevisionId: 'docr_01J9DR00000000000000000001',
      KnowledgeBaseId: tradeKbId,
      Path: 'policies/trade-gmv-spec-2026.pdf',
      RevisionNumber: 2,
      Status: 'ACTIVE',
      ContentType: 'application/pdf',
      SizeBytes: 245760,
      FileName: 'trade-gmv-spec-2026.pdf',
      Downloadable: true,
      MockBody: 'Trade GMV Specification 2026 — Section 3.2 Monthly APP Paid Amount.',
      CreatedAt: '2026-12-20T08:00:00Z',
      UpdatedAt: '2026-12-25T10:30:00Z',
    },
    {
      DocumentId: 'doc_01J9DC00000000000000000002',
      DocumentRevisionId: 'docr_01J9DR00000000000000000002',
      KnowledgeBaseId: tradeKbId,
      Path: 'policies/finance-reconciliation-internal.docx',
      RevisionNumber: 1,
      Status: 'ACTIVE',
      ContentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      SizeBytes: 128400,
      FileName: 'finance-reconciliation-internal.docx',
      Downloadable: false, // Simulates missing ada:DownloadFile permission: 200 metadata without Download.
      MockBody: 'Internal finance reconciliation policy (download denied in mock).',
      CreatedAt: '2026-12-21T09:00:00Z',
      UpdatedAt: '2026-12-24T11:20:00Z',
    },
    {
      DocumentId: 'doc_01J9DC00000000000000000003',
      DocumentRevisionId: 'docr_01J9DR00000000000000000003',
      KnowledgeBaseId: tradeKbId,
      Path: 'policies/legacy-gmv-2024.pdf',
      RevisionNumber: 1,
      Status: 'WITHDRAWN',
      ContentType: 'application/pdf',
      SizeBytes: 198200,
      FileName: 'legacy-gmv-2024.pdf',
      Downloadable: false,
      MockBody: '',
      CreatedAt: '2025-01-10T06:00:00Z',
      UpdatedAt: '2026-12-23T14:00:00Z',
    },
    {
      DocumentId: 'doc_01J9DC00000000000000000004',
      DocumentRevisionId: 'docr_01J9DR00000000000000000004',
      KnowledgeBaseId: tradeKbId,
      Path: 'sops/monthly-close-checklist.md',
      RevisionNumber: 2,
      Status: 'ACTIVE',
      ContentType: 'text/markdown; charset=utf-8',
      SizeBytes: 14280,
      FileName: 'monthly-close-checklist.md',
      Downloadable: true,
      MockBody: '# 交易月结对账核对清单\n\n1. 确认 `dws_trade_app_pay_1m` 已完成自然月最后一日 T+1 刷新。\n2. 拉取跨自然月退款明细，对比 `Refund_Lag_Adjustment` 差异项。\n3. 确认内部测试账号与全额退款订单均已剔除。\n4. 财务复核签字后锁定当月对外经营报表口径。\n',
      CreatedAt: '2026-12-22T07:30:00Z',
      UpdatedAt: '2026-12-27T18:10:00Z',
    },
  ]

  const opsDocs: SeedDocument[] = [
    {
      DocumentId: 'doc_01J9DC00000000000000000011',
      DocumentRevisionId: 'docr_01J9DR00000000000000000011',
      KnowledgeBaseId: opsKbId,
      Path: 'sops/customer-retention-sop.md',
      RevisionNumber: 3,
      Status: 'ACTIVE',
      ContentType: 'text/markdown; charset=utf-8',
      SizeBytes: 18420,
      FileName: 'customer-retention-sop.md',
      Downloadable: true,
      MockBody: '# 客户留存运营 SOP（2026 版）\n\n## 高流失风险分层\n- 近 30 天未下单且历史客单价高于 ¥300 的会员标记为高价值预警。\n- 触发“发放挽回权益券”行动后 7 日内回访转化。\n',
      CreatedAt: '2026-12-22T09:00:00Z',
      UpdatedAt: '2026-12-27T15:00:00Z',
    },
  ]

  const personalDocs: SeedDocument[] = [
    {
      DocumentId: 'doc_01J9DC00000000000000000021',
      DocumentRevisionId: 'docr_01J9DR00000000000000000021',
      KnowledgeBaseId: personalKbId,
      Path: 'notes/weekly-analysis-notes.md',
      RevisionNumber: 1,
      Status: 'ACTIVE',
      ContentType: 'text/markdown; charset=utf-8',
      SizeBytes: 9420,
      FileName: 'weekly-analysis-notes.md',
      Downloadable: true,
      MockBody: '# 个人周度分析笔记\n\n- 渠道大类划分为 APP、小程序、Web 三档。\n- 复核退款剔除逻辑时请先查看交易分析知识库中的《自然月 APP 支付金额》指标。\n',
      CreatedAt: '2026-12-24T11:30:00Z',
      UpdatedAt: '2026-12-28T08:40:00Z',
    },
  ]

  const knowledgeBases: SeedKnowledgeBase[] = [
    {
      KnowledgeBaseId: tradeKbId,
      Name: 'trade-analytics-kb',
      DisplayName: '交易分析知识库',
      Description: '沉淀交易域核心 GMV 指标口径、订单退款规则、数仓 DWS 映射与财务对账规范，供分析专家与业务问答引用。',
      KnowledgeBaseType: 'DEDICATED',
      Visibility: 'TENANT',
      OutputLanguage: 'zh-CN',
      ConnectorIds: ['conn_01J9CN00000000000000000001'],
      CurrentReleaseId: tradeRelId,
      Revision: 'rev_kb_01J9KB0000000000000001',
      DomainCount: 2,
      CreatedBy: 'human:trade-owner',
      CreatedAt: '2026-12-20T08:00:00Z',
      UpdatedAt: '2026-12-28T10:30:00Z',
      IndexReady: true,
      Wikis: [
        {
          WikiPageId: 'wp_01J9WP00000000000000000000',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Path: 'index.md',
          Title: '交易分析知识库首页',
          Category: 'OVERVIEW',
          DomainId: 'dom_trade',
          Markdown: [
            '# 交易分析知识库首页',
            '',
            '## 覆盖业务域',
            '本知识库聚焦交易域（`dom_trade`）的实付成交、退款回冲、渠道拆分与月结财务对账口径，为数据分析师与智能体提供统一可信语义。',
            '',
            '## 核心指标口径',
            '- **自然月 APP 支付金额**：扣除全额与部分退款后的净实付口径，锚定 `dws_trade_app_pay_1m`。',
            '- **支付渠道维度**：统一枚举 `APP`、`MINIPROGRAM`、`WEB`、`H5`。',
            '',
            '## 使用说明',
            '1. 在左侧目录按「数据域 → 指标 / 维度 / 指引」浏览口径文档。',
            '2. 涉及跨月退款差异时，优先查阅「问答沉淀」与财务对账指引。',
            '3. 所有引用均可追溯至原始资料修订版，已撤回原件不再返回摘录。',
          ].join('\n'),
          Sections: [
            {
              SectionKey: 'coverage',
              Title: '覆盖业务域',
              Content: '本知识库聚焦交易域（`dom_trade`）的实付成交、退款回冲、渠道拆分与月结财务对账口径，为数据分析师与智能体提供统一可信语义。',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'AI', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-28T09:00:00Z' },
              DependentObjectIds: ['entity:01J9EN00000000000000000001', 'entity:01J9EN00000000000000000002'],
              UpdatedBy: 'process:ada-wiki-builder',
              UpdatedAt: '2026-12-28T09:00:00Z',
            },
            {
              SectionKey: 'core_metrics',
              Title: '核心指标口径',
              Content: '- **自然月 APP 支付金额**：扣除全额与部分退款后的净实付口径，锚定 `dws_trade_app_pay_1m`。\n- **支付渠道维度**：统一枚举 `APP`、`MINIPROGRAM`、`WEB`、`H5`。',
              ManagedBy: 'HUMAN',
              Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-28T10:00:00Z' },
              DependentObjectIds: ['metric:01J9MT00000000000000000001', 'dimension:01J9DM00000000000000000001'],
              UpdatedBy: 'human:trade-owner',
              UpdatedAt: '2026-12-28T10:00:00Z',
            },
            {
              SectionKey: 'usage',
              Title: '使用说明',
              Content: '1. 在左侧目录按「数据域 → 指标 / 维度 / 指引」浏览口径文档。\n2. 涉及跨月退款差异时，优先查阅「问答沉淀」与财务对账指引。\n3. 所有引用均可追溯至原始资料修订版，已撤回原件不再返回摘录。',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'AI', VerificationLevel: 'BATCH', VerifiedAt: '2026-12-27T18:00:00Z' },
              DependentObjectIds: [],
              UpdatedBy: 'process:ada-wiki-builder',
              UpdatedAt: '2026-12-27T18:00:00Z',
            },
          ],
          Evidence: [
            {
              Status: 'KNOWN',
              DocumentId: 'doc_01J9DC00000000000000000001',
              DocumentRevisionId: 'docr_01J9DR00000000000000000001',
              Path: 'policies/trade-gmv-spec-2026.pdf',
              Locator: '全文目录',
              Quote: '交易域核心指标规范与对账标准。',
            },
          ],
          Revision: 'rev_wp_01J9WP0000000000000000',
          UpdatedAt: '2026-12-28T10:00:00Z',
        },
        {
          WikiPageId: 'wp_01J9WP00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Path: 'domains/trade/metrics/monthly-app-gmv.md',
          Title: '自然月 APP 支付金额',
          Category: 'CONCEPT_NOTE',
          DomainId: 'dom_trade',
          LinkedObject: {
            TargetNamespace: 'DATA_MODEL',
            TargetKind: 'METRIC',
            TargetId: 'metric:01J9MT00000000000000000001',
            TargetTitle: '自然月 APP 支付金额',
          },
          Markdown: [
            '# 自然月 APP 支付金额',
            '',
            '## 统计口径',
            '按自然月（`Asia/Shanghai`）统计 APP 渠道成功支付订单的实付金额总和，不含已全额退款订单与内部测试账号订单。',
            '',
            '## 业务口径补充与除外规则',
            '- 预售订单按尾款支付完成时间归入当月。\n- 部分退款订单扣减实际退回金额，与财务月结报表对齐。\n- 历史 2024 年口径文档已撤回，禁止继续引用。',
            '',
            '## 上游表与刷新说明',
            '主汇总表为 `dws_trade_app_pay_1m`，每日 06:30 完成 T+1 刷新。',
          ].join('\n'),
          Sections: [
            {
              SectionKey: 'caliber',
              Title: '统计口径',
              Content: '按自然月（`Asia/Shanghai`）统计 APP 渠道成功支付订单的实付金额总和，不含已全额退款订单与内部测试账号订单。\n\n```sql\nSELECT\n  DATE_TRUNC(\'month\', paid_at) AS biz_month,\n  SUM(paid_amount - refund_amount) AS app_gmv\nFROM trade_dw.dws_trade_app_pay_1m\nWHERE channel = \'APP\'\nGROUP BY 1;\n```',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'AI', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-25T10:30:00Z' },
              DependentObjectIds: ['metric:01J9MT00000000000000000001', 'rule:01J9RL00000000000000000001'],
              UpdatedBy: 'process:ada-wiki-builder',
              UpdatedAt: '2026-12-25T10:30:00Z',
            },
            {
              SectionKey: 'boundary',
              Title: '业务口径补充与除外规则',
              Content: '- 预售订单按尾款支付完成时间归入当月。\n- 部分退款订单扣减实际退回金额，与财务月结报表对齐。\n- 历史 2024 年口径文档已撤回，禁止继续引用。',
              ManagedBy: 'HUMAN',
              Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-26T09:15:00Z' },
              DependentObjectIds: ['entity:01J9EN00000000000000000001'],
              UpdatedBy: 'human:trade-owner',
              UpdatedAt: '2026-12-26T09:15:00Z',
            },
            {
              SectionKey: 'source_lineage',
              Title: '上游表与刷新说明',
              Content: '主汇总表为 `dws_trade_app_pay_1m`，每日 06:30 完成 T+1 刷新。上游 DWD 新增了跨境子渠道字段，本段将在下轮 Wiki 构建时自动重写。',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'AI', VerificationLevel: 'UNVERIFIED', PendingRefresh: true },
              DependentObjectIds: ['dws_table:01J9DW00000000000000000001'],
              UpdatedBy: 'process:ada-wiki-builder',
              UpdatedAt: '2026-12-27T02:00:00Z',
            },
          ],
          Evidence: [
            {
              Status: 'KNOWN',
              DocumentId: 'doc_01J9DC00000000000000000001',
              DocumentRevisionId: 'docr_01J9DR00000000000000000001',
              Path: 'policies/trade-gmv-spec-2026.pdf',
              Locator: '第 3.2 节',
              Quote: 'APP 渠道自然月支付金额应剔除全额退款订单、异常风控拦截单及内部测试账号。',
            },
            {
              Status: 'WITHDRAWN',
              DocumentId: 'doc_01J9DC00000000000000000003',
              DocumentRevisionId: 'docr_01J9DR00000000000000000003',
              Path: 'policies/legacy-gmv-2024.pdf',
              Locator: '第 2.1 节',
            },
          ],
          Revision: 'rev_wp_01J9WP0000000000000001',
          UpdatedAt: '2026-12-27T02:00:00Z',
        },
        {
          WikiPageId: 'wp_01J9WP00000000000000000002',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Path: 'domains/trade/guides/refund-caliber.md',
          Title: '退款与财务对账指引',
          Category: 'GUIDE',
          DomainId: 'dom_trade',
          Markdown: '# 退款与财务对账指引\n\n当支付月与退款月跨自然月时，业务看板按支付发生月回冲，财务实收月报按退款入账月扣减，二者差异需结合内部对账说明解释。',
          Sections: [
            {
              SectionKey: 'reconciliation',
              Title: '跨月退款处理口径',
              Content: '当支付月与退款月跨自然月时，业务看板按**支付发生月**回冲，财务实收月报按**退款入账月**扣减。',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'AI', VerificationLevel: 'BATCH', VerifiedAt: '2026-12-24T16:40:00Z' },
              DependentObjectIds: ['rule:01J9RL00000000000000000001'],
              UpdatedBy: 'human:finance-reviewer',
              UpdatedAt: '2026-12-24T16:40:00Z',
            },
          ],
          Evidence: [
            {
              Status: 'KNOWN',
              DocumentId: 'doc_01J9DC00000000000000000002',
              DocumentRevisionId: 'docr_01J9DR00000000000000000002',
              Path: 'policies/finance-reconciliation-internal.docx',
              Locator: '第 1.4 节',
              Quote: '跨月退款差异在月结对账单中单独列示为 Refund_Lag_Adjustment。',
            },
          ],
          Revision: 'rev_wp_01J9WP0000000000000002',
          UpdatedAt: '2026-12-24T16:40:00Z',
        },
        {
          WikiPageId: 'wp_01J9WP00000000000000000003',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Path: 'domains/trade/overview.md',
          Title: '交易域数据域说明',
          Category: 'OVERVIEW',
          DomainId: 'dom_trade',
          Markdown: '# 交易域数据域说明\n\n## 域边界与核心实体\n覆盖会员（`member`）下单（`order`）、支付、退款及月结对账全链路。\n\n## 上下游数据资产\n- 明细层：`dwd_trade_order_pay_di`\n- 维度层：`dim_member_profile_df`\n- 汇总层：`dws_trade_app_pay_1m`',
          Sections: [
            {
              SectionKey: 'boundary',
              Title: '域边界与核心实体',
              Content: '覆盖会员（`member`）下单（`order`）、支付、退款及月结对账全链路。',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'AI', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-26T10:00:00Z' },
              DependentObjectIds: ['entity:01J9EN00000000000000000001', 'entity:01J9EN00000000000000000002'],
              UpdatedBy: 'process:ada-wiki-builder',
              UpdatedAt: '2026-12-26T10:00:00Z',
            },
            {
              SectionKey: 'assets',
              Title: '上下游数据资产',
              Content: '- 明细层：`dwd_trade_order_pay_di`\n- 维度层：`dim_member_profile_df`\n- 汇总层：`dws_trade_app_pay_1m`',
              ManagedBy: 'SYSTEM',
              Trust: { Origin: 'SYSTEM', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-26T11:00:00Z' },
              DependentObjectIds: ['dwd_table:01J9DD00000000000000000001', 'dim_table:01J9DT00000000000000000001', 'dws_table:01J9DW00000000000000000001'],
              UpdatedBy: 'system:connector-sync',
              UpdatedAt: '2026-12-26T11:00:00Z',
            },
          ],
          Evidence: [],
          Revision: 'rev_wp_01J9WP0000000000000003',
          UpdatedAt: '2026-12-26T11:00:00Z',
        },
        {
          WikiPageId: 'wp_01J9WP00000000000000000004',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Path: 'domains/trade/dimensions/payment-channel.md',
          Title: '支付渠道维度口径',
          Category: 'CONCEPT_NOTE',
          DomainId: 'dom_trade',
          LinkedObject: {
            TargetNamespace: 'DATA_MODEL',
            TargetKind: 'DIMENSION',
            TargetId: 'dimension:01J9DM00000000000000000001',
            TargetTitle: '支付渠道',
          },
          Markdown: '# 支付渠道维度口径\n\n## 标准枚举值\n- `APP`：iOS / Android 官方客户端\n- `MINIPROGRAM`：微信 / 支付宝小程序\n- `WEB`：桌面端官网\n- `H5`：移动端浏览器',
          Sections: [
            {
              SectionKey: 'enums',
              Title: '标准枚举值',
              Content: '- `APP`：iOS / Android 官方客户端\n- `MINIPROGRAM`：微信 / 支付宝小程序\n- `WEB`：桌面端官网\n- `H5`：移动端浏览器',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'AI', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-25T16:00:00Z' },
              DependentObjectIds: ['dimension:01J9DM00000000000000000001'],
              UpdatedBy: 'process:ada-wiki-builder',
              UpdatedAt: '2026-12-25T16:00:00Z',
            },
          ],
          Evidence: [],
          Revision: 'rev_wp_01J9WP0000000000000004',
          UpdatedAt: '2026-12-25T16:00:00Z',
        },
        {
          WikiPageId: 'wp_01J9WP00000000000000000005',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Path: 'qa/why-app-gmv-differs-from-finance.md',
          Title: '为什么看板 APP 支付金额与财务实收不一致？',
          Category: 'QA_NOTE',
          DomainId: 'dom_trade',
          QaContent: {
            Question: '为什么看板上的自然月 APP 支付金额与财务月结实收报表存在差异？',
            Answer: '核心原因在于**跨自然月退款**的归账月份不同：\n\n1. 经营看板按订单**支付发生月**回冲退款，确保转化漏斗与活动复盘口径一致。\n2. 财务实收月报按**退款入账月**扣减当期收入。\n\n对齐二者时请查看月结对账清单中的 `Refund_Lag_Adjustment` 调整项。',
            SuggestedModelingNote: '建议在「核对跨月退款差异」行动说明中补充差异容忍阈值，并绑定财务复核签字规则。',
          },
          Markdown: '# 为什么看板 APP 支付金额与财务实收不一致？\n\n核心原因在于跨自然月退款的归账月份不同。',
          Sections: [],
          Evidence: [
            {
              Status: 'KNOWN',
              DocumentId: 'doc_01J9DC00000000000000000004',
              DocumentRevisionId: 'docr_01J9DR00000000000000000004',
              Path: 'sops/monthly-close-checklist.md',
              Locator: '第 2 步',
              Quote: '拉取跨自然月退款明细，对比 Refund_Lag_Adjustment 差异项。',
            },
          ],
          Revision: 'rev_wp_01J9WP0000000000000005',
          UpdatedAt: '2026-12-27T19:00:00Z',
        },
      ],
      OntologyObjects: [
        {
          OntologyObjectId: 'entity:01J9EN00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_ent_01J9EN0000000000000001',
          Kind: 'ENTITY',
          DomainId: 'dom_trade',
          Slug: 'member',
          Title: '会员',
          Description: '完成手机号或邮箱认证并具备下单资格的交易主体，是订单、退款与留存指标的共同锚点实体。',
          Tags: ['核心实体', '交易域'],
          Body: '会员实体按租户内唯一 `member_id` 标识。内部测试账号通过 `is_internal_test = true` 标注，在正式 GMV 口径中自动排除。',
          EntitySpec: { Aliases: ['客户', '买家', '注册会员'] },
          ResolvedReferences: [
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'RULE',
              TargetId: 'rule:01J9RL00000000000000000001',
              TargetTitle: '退款订单不计入实付口径',
              RelationSlot: 'APPLIES_TO_REF',
            },
            {
              TargetNamespace: 'DATA_MODEL',
              TargetKind: 'METRIC',
              TargetId: 'metric:01J9MT00000000000000000001',
              TargetTitle: '自然月 APP 支付金额',
              RelationSlot: 'METRIC_REFS',
            },
          ],
          Trust: { Origin: 'AI', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-25T10:30:00Z' },
          Provenance: {
            Generated: { ActorId: 'process:ada-modeler', OccurredAt: '2026-12-22T09:10:00Z' },
            VerifiedRecords: [
              { ActorId: 'human:trade-owner', VerifiedAt: '2026-12-25T10:30:00Z', Mode: 'CONFIRMED' },
            ],
            Sources: [
              { RefId: 'src_member_doc', Resource: 'policies/trade-gmv-spec-2026.pdf', Title: '2026 交易 GMV 指标规范', Author: '交易数据组', LastModifiedAt: '2026-12-25T10:00:00Z' },
            ],
            Evidence: [
              {
                Status: 'KNOWN',
                DocumentId: 'doc_01J9DC00000000000000000001',
                DocumentRevisionId: 'docr_01J9DR00000000000000000001',
                Path: 'policies/trade-gmv-spec-2026.pdf',
                Locator: '第 1.2 节',
                Quote: '有效交易会员须完成实名认证且非内部压测/测试账号。',
              },
            ],
          },
          UpdatedAt: '2026-12-25T10:30:00Z',
        },
        {
          OntologyObjectId: 'rule:01J9RL00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_rul_01J9RL0000000000000001',
          Kind: 'RULE',
          DomainId: 'dom_trade',
          Slug: 'exclude-refunded-orders',
          Title: '退款订单不计入实付口径',
          Description: '全额退款订单从实付 GMV 中整单剔除；部分退款订单按实付金额减去已成功退款金额计算净支付金额。',
          Tags: ['核心规则', '口径约束'],
          Body: '适用于所有对外经营报表与分析专家生成的 SQL 模板。\n\n- `order_status = \'FULL_REFUNDED\'`：直接排除。\n- `refund_amount > 0`：净额口径使用 `paid_amount - refund_amount`。',
          RuleSpec: {
            RuleKind: 'FILTER',
            Severity: 'HARD',
            AppliesToObjectId: 'entity:01J9EN00000000000000000001',
            Aliases: ['退款剔除规则', '净支付规则'],
          },
          ResolvedReferences: [
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'ENTITY',
              TargetId: 'entity:01J9EN00000000000000000001',
              TargetTitle: '会员',
              RelationSlot: 'APPLIES_TO_REF',
            },
            {
              TargetNamespace: 'DATA_MODEL',
              TargetKind: 'METRIC',
              TargetId: 'metric:01J9MT00000000000000000001',
              TargetTitle: '自然月 APP 支付金额',
              RelationSlot: 'METRIC_REFS',
            },
          ],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-26T09:00:00Z' },
          Provenance: {
            Generated: { ActorId: 'human:trade-owner', OccurredAt: '2026-12-23T14:00:00Z' },
            VerifiedRecords: [
              { ActorId: 'human:trade-owner', VerifiedAt: '2026-12-26T09:00:00Z', Mode: 'CONFIRMED' },
            ],
            Sources: [
              { RefId: 'src_finance', Resource: 'policies/finance-reconciliation-internal.docx', Title: '财务月结对账说明', Author: '财务BP', LastModifiedAt: '2026-12-24T11:20:00Z' },
            ],
            Evidence: [
              {
                Status: 'KNOWN',
                DocumentId: 'doc_01J9DC00000000000000000002',
                DocumentRevisionId: 'docr_01J9DR00000000000000000002',
                Path: 'policies/finance-reconciliation-internal.docx',
                Locator: '第 1.4 节',
                Quote: '跨月退款差异在月结对账单中单独列示为 Refund_Lag_Adjustment。',
              },
            ],
          },
          UpdatedAt: '2026-12-26T09:00:00Z',
        },
        {
          OntologyObjectId: 'action:01J9AC00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_act_01J9AC0000000000000001',
          Kind: 'ACTION',
          DomainId: 'dom_trade',
          Slug: 'reconcile-cross-month-refund',
          Title: '核对跨月退款差异',
          Description: '月结时针对跨自然月支付与退款订单生成差异清单，对齐业务看板净 GMV 与财务实收报表。',
          Tags: ['财务对账', '运营动作'],
          Body: '当发现业务看板与财务月报的 APP 实付金额存在偏差时，触发该核对动作并输出 `Refund_Lag_Adjustment` 调整项明细。',
          ActionSpec: {
            TargetEntityId: 'entity:01J9EN00000000000000000001',
            PropertyChanges: [{ PropertyKey: 'reconciliation_status', Operation: 'SET', Value: 'VERIFIED' }],
            Aliases: ['跨月退款对账', '月结差异核对'],
          },
          ResolvedReferences: [
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'ENTITY',
              TargetId: 'entity:01J9EN00000000000000000001',
              TargetTitle: '会员',
              RelationSlot: 'APPLIES_TO_REF',
            },
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'RULE',
              TargetId: 'rule:01J9RL00000000000000000001',
              TargetTitle: '退款订单不计入实付口径',
              RelationSlot: 'APPLIES_TO_REF',
            },
          ],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-26T15:20:00Z' },
          Provenance: {
            Generated: { ActorId: 'human:finance-reviewer', OccurredAt: '2026-12-24T17:00:00Z' },
            VerifiedRecords: [{ ActorId: 'human:finance-reviewer', VerifiedAt: '2026-12-26T15:20:00Z', Mode: 'CONFIRMED' }],
            Sources: [
              { RefId: 'src_finance_action', Resource: 'policies/finance-reconciliation-internal.docx', Title: '财务月结对账说明', Author: '财务BP', LastModifiedAt: '2026-12-24T11:20:00Z' },
            ],
            Evidence: [
              {
                Status: 'KNOWN',
                DocumentId: 'doc_01J9DC00000000000000000002',
                DocumentRevisionId: 'docr_01J9DR00000000000000000002',
                Path: 'policies/finance-reconciliation-internal.docx',
                Locator: '第 1.4 节',
                Quote: '跨月退款差异在月结对账单中单独列示为 Refund_Lag_Adjustment。',
              },
            ],
          },
          UpdatedAt: '2026-12-26T15:20:00Z',
        },
        {
          OntologyObjectId: 'entity:01J9EN00000000000000000002',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_ent_01J9EN0000000000000002',
          Kind: 'ENTITY',
          DomainId: 'dom_trade',
          Slug: 'order',
          Title: '订单',
          Description: '会员下单并进入支付/履约/退款状态机的交易单据实体，承载实付金额与渠道属性。',
          Tags: ['核心实体', '交易域'],
          Body: '主键 `order_id`，关联下单会员 `member_id`。全额退款订单在 GMV 统计中剔除，部分退款按净实付金额计入。',
          EntitySpec: { Aliases: ['交易订单', '支付订单'] },
          ResolvedReferences: [
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'ENTITY',
              TargetId: 'entity:01J9EN00000000000000000001',
              TargetTitle: '会员',
              RelationSlot: 'ENTITY_REF',
            },
            {
              TargetNamespace: 'DATA_MODEL',
              TargetKind: 'METRIC',
              TargetId: 'metric:01J9MT00000000000000000001',
              TargetTitle: '自然月 APP 支付金额',
              RelationSlot: 'METRIC_REFS',
            },
            {
              TargetNamespace: 'DATA_MODEL',
              TargetKind: 'DWS_TABLE',
              TargetId: 'dws_table:01J9DW00000000000000000001',
              TargetTitle: 'dws_trade_app_pay_1m',
              RelationSlot: 'SOURCE_TABLE_REFS',
            },
          ],
          Trust: { Origin: 'AI', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-26T08:00:00Z' },
          Provenance: {
            Generated: { ActorId: 'process:ada-modeler', OccurredAt: '2026-12-22T09:20:00Z' },
            VerifiedRecords: [{ ActorId: 'human:trade-owner', VerifiedAt: '2026-12-26T08:00:00Z', Mode: 'CERTIFIED' }],
            Sources: [{ RefId: 'src_order_spec', Resource: 'policies/trade-gmv-spec-2026.pdf', Title: '2026 交易 GMV 指标规范' }],
            Evidence: [
              {
                Status: 'KNOWN',
                DocumentId: 'doc_01J9DC00000000000000000001',
                DocumentRevisionId: 'docr_01J9DR00000000000000000001',
                Path: 'policies/trade-gmv-spec-2026.pdf',
                Locator: '第 2.1 节',
                Quote: '每笔有效支付订单均具有唯一 order_id 并归属一个认证会员。',
              },
            ],
          },
          UpdatedAt: '2026-12-26T08:00:00Z',
        },
        {
          OntologyObjectId: 'property:01J9PR00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_pr_01J9PR0000000000000001',
          Kind: 'PROPERTY',
          DomainId: 'dom_trade',
          Slug: 'paid_amount',
          Title: '实付金额',
          Description: '订单在优惠券与满减抵扣后实际完成支付的人民币金额。',
          Tags: ['金额属性', '交易域'],
          Body: '精度 `DECIMAL(18,2)`，单位 CNY。',
          PropertySpec: { EntityId: 'entity:01J9EN00000000000000000002', PropertyKey: 'paid_amount', ValueType: 'DECIMAL(18,2)' },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000002', TargetTitle: '订单', RelationSlot: 'ENTITY_REF' },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-25T11:00:00Z' },
          Provenance: { Generated: { ActorId: 'system:connector-sync', OccurredAt: '2026-12-24T10:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-25T11:00:00Z',
        },
        {
          OntologyObjectId: 'property:01J9PR00000000000000000002',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_pr_01J9PR0000000000000002',
          Kind: 'PROPERTY',
          DomainId: 'dom_trade',
          Slug: 'order_status',
          Title: '订单状态',
          Description: '订单当前所处的生命周期枚举状态：PAID / COMPLETED / REFUNDED。',
          Tags: ['状态属性', '交易域'],
          Body: '全额退款回冲或人工审核退款完成后流转为 `REFUNDED`。',
          PropertySpec: { EntityId: 'entity:01J9EN00000000000000000002', PropertyKey: 'order_status', ValueType: 'ENUM' },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000002', TargetTitle: '订单', RelationSlot: 'ENTITY_REF' },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-25T11:00:00Z' },
          Provenance: { Generated: { ActorId: 'system:connector-sync', OccurredAt: '2026-12-24T10:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-25T11:00:00Z',
        },
        {
          OntologyObjectId: 'property:01J9PR00000000000000000003',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_pr_01J9PR0000000000000003',
          Kind: 'PROPERTY',
          DomainId: 'dom_trade',
          Slug: 'reconciliation_status',
          Title: '对账状态',
          Description: '会员维度月结差异核对结果标记：PENDING / VERIFIED。',
          Tags: ['对账属性', '财务'],
          PropertySpec: { EntityId: 'entity:01J9EN00000000000000000001', PropertyKey: 'reconciliation_status', ValueType: 'ENUM' },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000001', TargetTitle: '会员', RelationSlot: 'ENTITY_REF' },
          ],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-26T14:00:00Z' },
          Provenance: { Generated: { ActorId: 'human:finance-reviewer', OccurredAt: '2026-12-26T14:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-26T14:00:00Z',
        },
        {
          OntologyObjectId: 'relationship:01J9RE00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_rel_01J9RE0000000000000001',
          Kind: 'RELATIONSHIP',
          DomainId: 'dom_trade',
          Slug: 'member_places_order',
          Title: '下单',
          Description: '一名认证会员可创建多笔交易订单，每笔订单唯一归属一名会员。',
          Tags: ['核心关系', '交易域'],
          RelationshipSpec: {
            SourceEntityId: 'entity:01J9EN00000000000000000001',
            TargetEntityId: 'entity:01J9EN00000000000000000002',
            Cardinality: '1:N',
          },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000001', TargetTitle: '会员', RelationSlot: 'SOURCE_ENTITY_REF' },
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000002', TargetTitle: '订单', RelationSlot: 'TARGET_ENTITY_REF' },
          ],
          Trust: { Origin: 'AI', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-26T08:30:00Z' },
          Provenance: { Generated: { ActorId: 'process:ada-modeler', OccurredAt: '2026-12-23T09:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-26T08:30:00Z',
        },
        {
          OntologyObjectId: 'binding:01J9BD00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_bd_01J9BD0000000000000001',
          Kind: 'BINDING',
          DomainId: 'dom_trade',
          Slug: 'order_to_dws_app_pay',
          Title: '订单 ↔ dws_trade_app_pay_1m',
          Description: '将订单实体与汇总表 `trade_dw.dws_trade_app_pay_1m` 绑定，用于自动指标取数。',
          Tags: ['数据映射', 'DWS'],
          BindingSpec: {
            EntityId: 'entity:01J9EN00000000000000000002',
            TableId: 'dws_table:01J9DW00000000000000000001',
            Source: 'trade_dw.dws_trade_app_pay_1m',
          },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000002', TargetTitle: '订单', RelationSlot: 'ENTITY_REF' },
            { TargetNamespace: 'DATA_MODEL', TargetKind: 'DWS_TABLE', TargetId: 'dws_table:01J9DW00000000000000000001', TargetTitle: 'dws_trade_app_pay_1m', RelationSlot: 'SOURCE_TABLE_REFS' },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-26T09:10:00Z' },
          Provenance: { Generated: { ActorId: 'system:connector-sync', OccurredAt: '2026-12-26T09:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-26T09:10:00Z',
        },
        {
          OntologyObjectId: 'rule:01J9RL00000000000000000002',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_rul_01J9RL0000000000000002',
          Kind: 'RULE',
          DomainId: 'dom_trade',
          Slug: 'exclude-test-orders',
          Title: '测试账号订单不计入经营指标',
          Description: '标记为内部压测或测试账号产生的订单必须在分析层过滤，避免污染 GMV 与客单价。',
          Tags: ['数据质量', '口径约束'],
          Body: '过滤条件：`is_internal_test = false`。',
          RuleSpec: {
            RuleKind: 'DATA',
            Severity: 'WARN',
            AppliesToObjectId: 'entity:01J9EN00000000000000000002',
            Aliases: ['压测单过滤'],
          },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000002', TargetTitle: '订单', RelationSlot: 'APPLIES_TO_REF' },
          ],
          Trust: { Origin: 'AI', VerificationLevel: 'BATCH', VerifiedAt: '2026-12-25T14:00:00Z' },
          Provenance: { Generated: { ActorId: 'process:ada-modeler', OccurredAt: '2026-12-24T12:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-25T14:00:00Z',
        },
        {
          OntologyObjectId: 'rule:01J9RL00000000000000000003',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_rul_01J9RL0000000000000003',
          Kind: 'RULE',
          DomainId: 'dom_trade',
          Slug: 'finance-signoff-for-cross-month',
          Title: '跨月差异需经财务复核签字',
          Description: '执行跨月退款差异核对并标记 VERIFIED 前，必须完成财务 BP 复核签字。',
          Tags: ['财务内控', '审批前置'],
          RuleSpec: {
            RuleKind: 'BUSINESS',
            Severity: 'BLOCK',
            AppliesToObjectId: 'action:01J9AC00000000000000000001',
          },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ACTION', TargetId: 'action:01J9AC00000000000000000001', TargetTitle: '核对跨月退款差异', RelationSlot: 'APPLIES_TO_REF' },
          ],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-27T09:00:00Z' },
          Provenance: { Generated: { ActorId: 'human:finance-reviewer', OccurredAt: '2026-12-26T16:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-27T09:00:00Z',
        },
        {
          OntologyObjectId: 'rule:01J9RL00000000000000000004',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_rul_01J9RL0000000000000004',
          Kind: 'RULE',
          DomainId: 'dom_trade',
          Slug: 'verify-channel-receipt-on-refund',
          Title: '全额退款需校验支付渠道回执',
          Description: '全额退款回冲操作前必须确认第三方支付渠道返回 SUCCESS 退款回执单号。',
          Tags: ['风控规则', '退款'],
          RuleSpec: {
            RuleKind: 'BUSINESS',
            Severity: 'BLOCK',
            AppliesToObjectId: 'action:01J9AC00000000000000000002',
          },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ACTION', TargetId: 'action:01J9AC00000000000000000002', TargetTitle: '全额退款订单回冲', RelationSlot: 'APPLIES_TO_REF' },
          ],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-27T11:30:00Z' },
          Provenance: { Generated: { ActorId: 'human:trade-owner', OccurredAt: '2026-12-26T17:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-27T11:30:00Z',
        },
        {
          OntologyObjectId: 'action:01J9AC00000000000000000002',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_act_01J9AC0000000000000002',
          Kind: 'ACTION',
          DomainId: 'dom_trade',
          Slug: 'full-refund-chargeback',
          Title: '全额退款订单回冲',
          Description: '收到支付渠道全额退款回调后，自动将订单状态更新为 REFUNDED 并从 GMV 汇总剔除。',
          Tags: ['退款', '自动化动作'],
          ActionSpec: {
            TargetEntityId: 'entity:01J9EN00000000000000000002',
            PropertyChanges: [{ PropertyId: 'property:01J9PR00000000000000000002', PropertyKey: 'order_status', Operation: 'SET', Value: 'REFUNDED' }],
          },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000002', TargetTitle: '订单', RelationSlot: 'OBJECT_REF' },
          ],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-27T10:00:00Z' },
          Provenance: { Generated: { ActorId: 'human:trade-owner', OccurredAt: '2026-12-25T16:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-27T10:00:00Z',
        },
        {
          OntologyObjectId: 'action:01J9AC00000000000000000003',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_act_01J9AC0000000000000003',
          Kind: 'ACTION',
          DomainId: 'dom_trade',
          Slug: 'manual-refund-review',
          Title: '人工审核触发退款',
          Description: '针对客诉或异常风控单由客服主管人工审批后将订单状态更新为 REFUNDED。',
          Tags: ['退款', '人工动作'],
          ActionSpec: {
            TargetEntityId: 'entity:01J9EN00000000000000000002',
            PropertyChanges: [{ PropertyId: 'property:01J9PR00000000000000000002', PropertyKey: 'order_status', Operation: 'SET', Value: 'REFUNDED' }],
          },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000002', TargetTitle: '订单', RelationSlot: 'OBJECT_REF' },
          ],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'UNVERIFIED' },
          Provenance: { Generated: { ActorId: 'human:ops-lead', OccurredAt: '2026-12-27T13:00:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-27T13:00:00Z',
        },
      ],
      DataModelObjects: [
        {
          DataModelObjectId: 'dimension:01J9DM00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_dim_01J9DM0000000000000001',
          Layer: 'ANALYTICAL',
          Kind: 'DIMENSION',
          DomainId: 'dom_trade',
          Slug: 'payment_channel',
          Title: '支付渠道',
          Description: '记录订单完成支付的终端渠道枚举，区分 APP、小程序、Web 与 H5 入口。',
          Tags: ['维度', '交易域'],
          Body: '常用取值：`APP`、`MINIPROGRAM`、`WEB`、`H5`。用于拆解自然月 APP 支付金额及各渠道转化率。',
          DimensionSpec: {
            Grain: 'channel_code',
            AnchorEntityId: 'entity:01J9EN00000000000000000001',
          },
          ResolvedReferences: [
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'ENTITY',
              TargetId: 'entity:01J9EN00000000000000000001',
              TargetTitle: '会员',
              RelationSlot: 'ENTITY_REF',
            },
            {
              TargetNamespace: 'DATA_MODEL',
              TargetKind: 'METRIC',
              TargetId: 'metric:01J9MT00000000000000000001',
              TargetTitle: '自然月 APP 支付金额',
              RelationSlot: 'METRIC_REFS',
            },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-24T17:30:00Z' },
          Provenance: {
            Generated: { ActorId: 'system:connector-sync', OccurredAt: '2026-12-24T17:20:00Z' },
            VerifiedRecords: [{ ActorId: 'human:trade-owner', VerifiedAt: '2026-12-24T17:30:00Z', Mode: 'CONFIRMED' }],
            Sources: [],
            Evidence: [],
          },
          UpdatedAt: '2026-12-24T17:30:00Z',
        },
        {
          DataModelObjectId: 'metric:01J9MT00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_mtr_01J9MT0000000000000001',
          Layer: 'ANALYTICAL',
          Kind: 'METRIC',
          DomainId: 'dom_trade',
          Slug: 'monthly-app-gmv',
          Title: '自然月 APP 支付金额',
          Description: '自然月内 APP 渠道成功支付且扣除退款后的实付金额总和，为交易域北极星经营指标。',
          Tags: ['核心指标', 'GMV'],
          Body: '统计单位为元（CNY），保留两位小数。默认查询表 `trade_dw.dws_trade_app_pay_1m`，时区固定东八区 `Asia/Shanghai`。',
          MetricSpec: {
            AtomicMetricId: 'atomic_metric:01J9AM00000000000000000001',
            ModifierIds: ['modifier:01J9MD00000000000000000001'],
            TimePeriodId: 'time_period:01J9TP00000000000000000001',
          },
          ResolvedReferences: [
            {
              TargetNamespace: 'DATA_MODEL',
              TargetKind: 'DWS_TABLE',
              TargetId: 'dws_table:01J9DW00000000000000000001',
              TargetTitle: 'dws_trade_app_pay_1m',
              RelationSlot: 'SOURCE_TABLE_REFS',
            },
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'ENTITY',
              TargetId: 'entity:01J9EN00000000000000000001',
              TargetTitle: '会员',
              RelationSlot: 'ENTITY_REF',
            },
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'RULE',
              TargetId: 'rule:01J9RL00000000000000000001',
              TargetTitle: '退款订单不计入实付口径',
              RelationSlot: 'APPLIES_TO_REF',
            },
          ],
          Trust: { Origin: 'AI', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-25T10:30:00Z' },
          Provenance: {
            Generated: { ActorId: 'process:ada-modeler', OccurredAt: '2026-12-21T12:00:00Z' },
            VerifiedRecords: [
              { ActorId: 'human:trade-owner', VerifiedAt: '2026-12-25T10:30:00Z', Mode: 'CERTIFIED' },
            ],
            Sources: [
              { RefId: 'src_gmv_2026', Resource: 'policies/trade-gmv-spec-2026.pdf', Title: '2026 交易 GMV 指标规范', Author: '交易数据组', LastModifiedAt: '2026-12-25T10:00:00Z' },
            ],
            Evidence: [
              {
                Status: 'KNOWN',
                DocumentId: 'doc_01J9DC00000000000000000001',
                DocumentRevisionId: 'docr_01J9DR00000000000000000001',
                Path: 'policies/trade-gmv-spec-2026.pdf',
                Locator: '第 3.2 节',
                Quote: 'APP 渠道自然月支付金额应剔除全额退款订单、异常风控拦截单及内部测试账号。',
              },
              {
                Status: 'WITHDRAWN',
                DocumentId: 'doc_01J9DC00000000000000000003',
                DocumentRevisionId: 'docr_01J9DR00000000000000000003',
                Path: 'policies/legacy-gmv-2024.pdf',
                Locator: '第 2.1 节',
              },
            ],
          },
          UpdatedAt: '2026-12-25T10:30:00Z',
        },
        {
          DataModelObjectId: 'dws_table:01J9DW00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_dws_01J9DW0000000000000001',
          Layer: 'PHYSICAL',
          Kind: 'DWS_TABLE',
          DomainId: 'dom_trade',
          Slug: 'dws_trade_app_pay_1m',
          Title: 'dws_trade_app_pay_1m',
          Description: '按自然月 × 渠道 × 会员等级聚合的支付与退款汇总表，支撑 GMV 与客单价查询。',
          Tags: ['物理表', 'DWS'],
          Body: '主键粒度：`(biz_month, channel, member_tier)`。\n\n核心度量列：`paid_amount`、`refund_amount`、`order_cnt`、`paid_member_cnt`。',
          DwsTableSpec: {
            Grain: 'natural_month × channel × member_tier',
            SourceDwdTableIds: ['dwd_table:01J9DD00000000000000000001'],
            AssetUri: 'odps://trade_dw/dws_trade_app_pay_1m',
          },
          ResolvedReferences: [
            {
              TargetNamespace: 'DATA_MODEL',
              TargetKind: 'METRIC',
              TargetId: 'metric:01J9MT00000000000000000001',
              TargetTitle: '自然月 APP 支付金额',
              RelationSlot: 'METRIC_REFS',
            },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-24T18:00:00Z' },
          Provenance: {
            Generated: { ActorId: 'system:connector-sync', OccurredAt: '2026-12-24T17:50:00Z' },
            VerifiedRecords: [
              { ActorId: 'human:data-engineer', VerifiedAt: '2026-12-24T18:00:00Z', Mode: 'CONFIRMED' },
            ],
            Sources: [],
            Evidence: [],
          },
          UpdatedAt: '2026-12-24T18:00:00Z',
        },
        {
          DataModelObjectId: 'business_process:01J9BP00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_bp_01J9BP0000000000000001',
          Layer: 'ANALYTICAL',
          Kind: 'BUSINESS_PROCESS',
          DomainId: 'dom_trade',
          Slug: 'order_payment',
          Title: '订单支付',
          Description: '记录会员在各终端完成订单实付结算的核心业务过程。',
          Tags: ['业务过程', '交易域'],
          BusinessProcessSpec: { EntityId: 'entity:01J9EN00000000000000000002', Grain: 'order_id' },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000002', TargetTitle: '订单', RelationSlot: 'ENTITY_REF' },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-24T18:00:00Z' },
          Provenance: { Generated: { ActorId: 'system:connector-sync', OccurredAt: '2026-12-24T17:40:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-24T18:00:00Z',
        },
        {
          DataModelObjectId: 'atomic_metric:01J9AM00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_am_01J9AM0000000000000001',
          Layer: 'ANALYTICAL',
          Kind: 'ATOMIC_METRIC',
          DomainId: 'dom_trade',
          Slug: 'net_paid_amount',
          Title: '支付金额',
          Description: '扣除已成功退款后的净实付金额原子度量，支撑多时间周期与渠道衍生指标。',
          Tags: ['原子指标', 'GMV'],
          AtomicMetricSpec: { BusinessProcessId: 'business_process:01J9BP00000000000000000001', MeasureExpression: 'SUM(paid_amount - refund_amount)' },
          ResolvedReferences: [
            { TargetNamespace: 'DATA_MODEL', TargetKind: 'BUSINESS_PROCESS', TargetId: 'business_process:01J9BP00000000000000000001', TargetTitle: '订单支付', RelationSlot: 'PROCESS_REF' },
            { TargetNamespace: 'DATA_MODEL', TargetKind: 'METRIC', TargetId: 'metric:01J9MT00000000000000000001', TargetTitle: '自然月 APP 支付金额', RelationSlot: 'METRIC_REFS' },
          ],
          Trust: { Origin: 'AI', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-25T10:30:00Z' },
          Provenance: { Generated: { ActorId: 'process:ada-modeler', OccurredAt: '2026-12-24T18:30:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-25T10:30:00Z',
        },
        {
          DataModelObjectId: 'dwd_table:01J9DD00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_dwd_01J9DD0000000000000001',
          Layer: 'PHYSICAL',
          Kind: 'DWD_TABLE',
          DomainId: 'dom_trade',
          Slug: 'dwd_trade_order_pay_di',
          Title: 'dwd_trade_order_pay_di',
          Description: '按日增量同步的交易订单支付事实明细表，是 DWS 汇总表直接上游。',
          Tags: ['物理表', 'DWD'],
          Body: '主键粒度：`order_id`；分区字段：`ds`（`yyyymmdd`）。包含 `is_internal_test` 与 `refund_amount` 列。',
          DwdTableSpec: { Grain: 'order_id', AssetUri: 'odps://trade_dw/dwd_trade_order_pay_di' },
          ResolvedReferences: [
            { TargetNamespace: 'DATA_MODEL', TargetKind: 'DWS_TABLE', TargetId: 'dws_table:01J9DW00000000000000000001', TargetTitle: 'dws_trade_app_pay_1m', RelationSlot: 'DOWNSTREAM_TABLE_REFS' },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-24T18:00:00Z' },
          Provenance: { Generated: { ActorId: 'system:connector-sync', OccurredAt: '2026-12-24T17:50:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-24T18:00:00Z',
        },
        {
          DataModelObjectId: 'dim_table:01J9DT00000000000000000001',
          KnowledgeBaseId: tradeKbId,
          ReleaseId: tradeRelId,
          Revision: 'rev_dimt_01J9DT0000000000000001',
          Layer: 'PHYSICAL',
          Kind: 'DIM_TABLE',
          DomainId: 'dom_trade',
          Slug: 'dim_member_profile_df',
          Title: 'dim_member_profile_df',
          Description: '全量快照会员维表，记录会员等级、注册渠道与内部测试账号标识。',
          Tags: ['物理表', 'DIM'],
          Body: '主键粒度：`member_id`；分区字段：`ds`。',
          DimTableSpec: { Grain: 'member_id', AssetUri: 'odps://trade_dw/dim_member_profile_df' },
          ResolvedReferences: [
            { TargetNamespace: 'ONTOLOGY', TargetKind: 'ENTITY', TargetId: 'entity:01J9EN00000000000000000001', TargetTitle: '会员', RelationSlot: 'ENTITY_REF' },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-24T18:00:00Z' },
          Provenance: { Generated: { ActorId: 'system:connector-sync', OccurredAt: '2026-12-24T17:50:00Z' }, VerifiedRecords: [], Sources: [], Evidence: [] },
          UpdatedAt: '2026-12-24T18:00:00Z',
        },
      ],
      Documents: tradeDocs,
      SemanticSnippets: [
        {
          ResourceId: 'sm_01J9SM00000000000000000001',
          SemanticModelRevisionId: 'smr_01J9SM00000000000000000003',
          Title: 'sales.orders 语义定义片段',
          Path: 'semantic/sales.yaml#datasets.orders.columns.paid_amount',
          Snippet: 'orders.paid_amount（DECIMAL(18,2)）：订单实付金额，与自然月 APP 支付金额指标绑定；退款金额见 orders.refund_amount。仅在省略 Targets 参数时召回该语义片段。',
          Keywords: ['gmv', '支付', '订单', 'paid_amount', 'app', 'refund', '语义', 'orders'],
        },
      ],
    },
    {
      KnowledgeBaseId: opsKbId,
      Name: 'customer-ops-kb',
      DisplayName: '客户运营与留存知识库',
      Description: '涵盖会员分层模型、流失预警规则、挽回权益券动作与 30 日留存率指标口径。',
      KnowledgeBaseType: 'DEDICATED',
      Visibility: 'TENANT',
      OutputLanguage: 'zh-CN',
      ConnectorIds: ['conn_01J9CN00000000000000000002'],
      CurrentReleaseId: opsRelId,
      Revision: 'rev_kb_01J9KB0000000000000002',
      DomainCount: 1,
      CreatedBy: 'human:ops-lead',
      CreatedAt: '2026-12-22T09:00:00Z',
      UpdatedAt: '2026-12-27T16:20:00Z',
      IndexReady: true,
      Wikis: [
        {
          WikiPageId: 'wp_01J9WP00000000000000000011',
          KnowledgeBaseId: opsKbId,
          ReleaseId: opsRelId,
          Path: 'domains/ops/member-tiering.md',
          Title: '会员分层与流失预警指南',
          Category: 'GUIDE',
          DomainId: 'dom_ops',
          Markdown: '# 会员分层与流失预警指南\n\n按 RFM 分值将活跃会员划分为黑钻、黄金、成长与沉睡四层。黑钻会员超过 30 天未复购自动进入流失预警队列。',
          Sections: [
            {
              SectionKey: 'tier_rule',
              Title: '四层会员定义',
              Content: '- **黑钻会员**：近 90 天实付 ≥ ¥5,000\n- **黄金会员**：近 90 天实付 ¥1,500–¥4,999\n- **成长会员**：近 90 天有下单\n- **沉睡会员**：超过 90 天未复购',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'AI', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-26T12:00:00Z' },
              DependentObjectIds: ['action:01J9AC00000000000000000011'],
              UpdatedBy: 'human:ops-lead',
              UpdatedAt: '2026-12-26T12:00:00Z',
            },
          ],
          Evidence: [
            {
              Status: 'KNOWN',
              DocumentId: 'doc_01J9DC00000000000000000011',
              DocumentRevisionId: 'docr_01J9DR00000000000000000011',
              Path: 'sops/customer-retention-sop.md',
              Locator: '高流失风险分层',
              Quote: '近 30 天未下单且历史客单价高于 ¥300 的会员标记为高价值预警。',
            },
          ],
          Revision: 'rev_wp_01J9WP0000000000000011',
          UpdatedAt: '2026-12-26T12:00:00Z',
        },
      ],
      OntologyObjects: [
        {
          OntologyObjectId: 'action:01J9AC00000000000000000011',
          KnowledgeBaseId: opsKbId,
          ReleaseId: opsRelId,
          Revision: 'rev_act_01J9AC0000000000000011',
          Kind: 'ACTION',
          DomainId: 'dom_ops',
          Slug: 'issue-retention-coupon',
          Title: '发放挽回权益券',
          Description: '面向高流失风险黑钻/黄金会员自动发放满减券，并写入触达状态与有效期。',
          Tags: ['运营动作', '留存'],
          Body: '每个会员每自然月最多触发一次，避免权益过度补贴。',
          ActionSpec: {
            TargetEntityId: 'entity:01J9EN00000000000000000001',
            PropertyChanges: [{ PropertyKey: 'retention_coupon_status', Operation: 'SET', Value: 'ISSUED' }],
            Aliases: ['挽回发券', '流失召回'],
          },
          ResolvedReferences: [
            {
              TargetNamespace: 'DATA_MODEL',
              TargetKind: 'METRIC',
              TargetId: 'metric:01J9MT00000000000000000011',
              TargetTitle: '30 日留存率',
              RelationSlot: 'METRIC_REFS',
            },
          ],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-26T14:00:00Z' },
          Provenance: {
            Generated: { ActorId: 'human:ops-lead', OccurredAt: '2026-12-23T10:00:00Z' },
            VerifiedRecords: [{ ActorId: 'human:ops-lead', VerifiedAt: '2026-12-26T14:00:00Z', Mode: 'CONFIRMED' }],
            Sources: [],
            Evidence: [],
          },
          UpdatedAt: '2026-12-26T14:00:00Z',
        },
      ],
      DataModelObjects: [
        {
          DataModelObjectId: 'metric:01J9MT00000000000000000011',
          KnowledgeBaseId: opsKbId,
          ReleaseId: opsRelId,
          Revision: 'rev_mtr_01J9MT0000000000000011',
          Layer: 'ANALYTICAL',
          Kind: 'METRIC',
          DomainId: 'dom_ops',
          Slug: 'retention-rate-30d',
          Title: '30 日留存率',
          Description: '首购会员在首次支付后第 1–30 日内再次产生有效支付的人数占比。',
          Tags: ['留存', '核心指标'],
          Body: '分子为 30 日内复购去重会员数，分母为同期首购会员数。',
          MetricSpec: { AtomicMetricId: 'atomic_metric:01J9AM00000000000000000011', ModifierIds: [], TimePeriodId: 'time_period:30d' },
          ResolvedReferences: [],
          Trust: { Origin: 'AI', VerificationLevel: 'BATCH', VerifiedAt: '2026-12-25T15:00:00Z' },
          Provenance: {
            Generated: { ActorId: 'process:ada-modeler', OccurredAt: '2026-12-24T12:00:00Z' },
            VerifiedRecords: [{ ActorId: 'human:ops-lead', VerifiedAt: '2026-12-25T15:00:00Z', Mode: 'BATCH' }],
            Sources: [],
            Evidence: [],
          },
          UpdatedAt: '2026-12-25T15:00:00Z',
        },
      ],
      Documents: opsDocs,
      SemanticSnippets: [],
    },
    {
      KnowledgeBaseId: personalKbId,
      Name: 'personal-default-kb',
      DisplayName: '我的默认知识库',
      Description: '个人日常分析草稿、临时口径问答与维度笔记，仅创建者本人可见。',
      KnowledgeBaseType: 'PERSONAL_DEFAULT',
      Visibility: 'PRIVATE',
      OutputLanguage: 'zh-CN',
      ConnectorIds: [],
      CurrentReleaseId: personalRelId,
      Revision: 'rev_kb_01J9KB0000000000000003',
      DomainCount: 1,
      CreatedBy: 'human:demo-user',
      CreatedAt: '2026-12-24T11:30:00Z',
      UpdatedAt: '2026-12-28T09:00:00Z',
      IndexReady: true,
      Wikis: [
        {
          WikiPageId: 'wp_01J9WP00000000000000000021',
          KnowledgeBaseId: personalKbId,
          ReleaseId: personalRelId,
          Path: 'qa/channel-grouping.md',
          Title: '渠道大类如何区分 APP 与小程序？',
          Category: 'QA_NOTE',
          DomainId: 'dom_personal',
          QaContent: {
            Question: '渠道大类字段里 APP 和小程序怎么映射？',
            Answer: '`client_platform IN ("ios", "android")` 归为 APP；`miniprogram_*` 归为小程序；其余浏览器流量归为 Web。',
            SuggestedModelingNote: '后续可沉淀为企业交易域公共维度 `channel_group`。',
          },
          Markdown: '# 渠道大类如何区分 APP 与小程序？\n\n`client_platform IN ("ios", "android")` 归为 APP；`miniprogram_*` 归为小程序；其余浏览器流量归为 Web。',
          Sections: [
            {
              SectionKey: 'answer',
              Title: '结论',
              Content: '`client_platform IN ("ios", "android")` 归为 APP；`miniprogram_*` 归为小程序；其余浏览器流量归为 Web。',
              ManagedBy: 'HUMAN',
              Trust: { Origin: 'HUMAN', VerificationLevel: 'CONFIRMED', VerifiedAt: '2026-12-28T09:00:00Z' },
              DependentObjectIds: ['dimension:01J9DM00000000000000000021'],
              UpdatedBy: 'human:demo-user',
              UpdatedAt: '2026-12-28T09:00:00Z',
            },
          ],
          Evidence: [
            {
              Status: 'KNOWN',
              DocumentId: 'doc_01J9DC00000000000000000021',
              DocumentRevisionId: 'docr_01J9DR00000000000000000021',
              Path: 'notes/weekly-analysis-notes.md',
              Locator: '渠道划分',
              Quote: '渠道大类划分为 APP、小程序、Web 三档。',
            },
          ],
          Revision: 'rev_wp_01J9WP0000000000000021',
          UpdatedAt: '2026-12-28T09:00:00Z',
        },
      ],
      OntologyObjects: [],
      DataModelObjects: [
        {
          DataModelObjectId: 'dimension:01J9DM00000000000000000021',
          KnowledgeBaseId: personalKbId,
          ReleaseId: personalRelId,
          Revision: 'rev_dim_01J9DM0000000000000021',
          Layer: 'ANALYTICAL',
          Kind: 'DIMENSION',
          DomainId: 'dom_personal',
          Slug: 'channel_group',
          Title: '渠道大类',
          Description: '统一划分 APP、小程序、Web 三类终端入口，用于跨报表对齐流量与 GMV。',
          Tags: ['维度', '个人笔记'],
          Body: '枚举值：`APP`、`MINIPROGRAM`、`WEB`。',
          DimensionSpec: { Grain: 'channel_code', AnchorEntityId: 'entity:01J9EN00000000000000000001' },
          ResolvedReferences: [],
          Trust: { Origin: 'HUMAN', VerificationLevel: 'UNVERIFIED' },
          Provenance: {
            Generated: { ActorId: 'human:demo-user', OccurredAt: '2026-12-28T08:45:00Z' },
            VerifiedRecords: [],
            Sources: [],
            Evidence: [],
          },
          UpdatedAt: '2026-12-28T08:45:00Z',
        },
      ],
      Documents: personalDocs,
      SemanticSnippets: [],
    },
    {
      KnowledgeBaseId: officialKbId,
      Name: 'ada-official-retail-kb',
      DisplayName: '零售电商标准知识库',
      Description: 'Ada 官方预置的零售电商行业参考模型，提供标准商品、订单与客单价（ATV）指标口径模板。',
      KnowledgeBaseType: 'OFFICIAL',
      Visibility: 'OFFICIAL',
      OutputLanguage: 'zh-CN',
      ConnectorIds: [],
      CurrentReleaseId: officialRelId,
      Revision: 'rev_kb_01J9KB0000000000000004',
      DomainCount: 1,
      CreatedBy: 'system:ada-official',
      // Intentionally newest CreatedAt to verify ListKnowledgeBases places OFFICIAL after non-official KBs.
      CreatedAt: '2026-12-28T12:00:00Z',
      UpdatedAt: '2026-12-28T12:00:00Z',
      IndexReady: true,
      Wikis: [
        {
          WikiPageId: 'wp_01J9WP00000000000000000031',
          KnowledgeBaseId: officialKbId,
          ReleaseId: officialRelId,
          Path: 'standards/retail-atv.md',
          Title: '零售行业客单价（ATV）标准定义',
          Category: 'OVERVIEW',
          DomainId: 'dom_retail',
          Markdown: '# 零售行业客单价（ATV）标准定义\n\n客单价（Average Transaction Value）= 净支付金额 / 有效支付订单数。不包含零元赠品单。',
          Sections: [
            {
              SectionKey: 'definition',
              Title: '标准定义',
              Content: '客单价（ATV）= 净支付金额 / 有效支付订单数。不包含零元赠品单。',
              ManagedBy: 'MODEL',
              Trust: { Origin: 'SYSTEM', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-28T12:00:00Z' },
              DependentObjectIds: ['metric:01J9MT00000000000000000031'],
              UpdatedBy: 'system:ada-official',
              UpdatedAt: '2026-12-28T12:00:00Z',
            },
          ],
          Evidence: [],
          Revision: 'rev_wp_01J9WP0000000000000031',
          UpdatedAt: '2026-12-28T12:00:00Z',
        },
      ],
      OntologyObjects: [
        {
          OntologyObjectId: 'entity:01J9EN00000000000000000031',
          KnowledgeBaseId: officialKbId,
          ReleaseId: officialRelId,
          Revision: 'rev_ent_01J9EN0000000000000031',
          Kind: 'ENTITY',
          DomainId: 'dom_retail',
          Slug: 'sku',
          Title: '商品 SKU',
          Description: '最小库存与价格核算单元，对应具体规格（颜色、尺码等）。',
          Tags: ['官方标准', '商品域'],
          Body: '每个 SKU 归属于唯一 SPU，用于库存扣减与毛利分析。',
          EntitySpec: { Aliases: ['单品', '库存单元'] },
          ResolvedReferences: [],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-28T12:00:00Z' },
          Provenance: {
            Generated: { ActorId: 'system:ada-official', OccurredAt: '2026-12-28T12:00:00Z' },
            VerifiedRecords: [{ ActorId: 'system:ada-official', VerifiedAt: '2026-12-28T12:00:00Z', Mode: 'CERTIFIED' }],
            Sources: [],
            Evidence: [],
          },
          UpdatedAt: '2026-12-28T12:00:00Z',
        },
      ],
      DataModelObjects: [
        {
          DataModelObjectId: 'metric:01J9MT00000000000000000031',
          KnowledgeBaseId: officialKbId,
          ReleaseId: officialRelId,
          Revision: 'rev_mtr_01J9MT0000000000000031',
          Layer: 'ANALYTICAL',
          Kind: 'METRIC',
          DomainId: 'dom_retail',
          Slug: 'retail_atv',
          Title: '客单价 ATV',
          Description: '净支付金额除以有效支付订单数，衡量单笔订单平均交易额。',
          Tags: ['官方标准', '客单价'],
          Body: '公式：`SUM(paid_amount - refund_amount) / COUNT(DISTINCT valid_order_id)`。',
          MetricSpec: { AtomicMetricId: 'atomic_metric:01J9AM00000000000000000031', ModifierIds: [], TimePeriodId: 'time_period:month' },
          ResolvedReferences: [
            {
              TargetNamespace: 'ONTOLOGY',
              TargetKind: 'ENTITY',
              TargetId: 'entity:01J9EN00000000000000000031',
              TargetTitle: '商品 SKU',
              RelationSlot: 'ENTITY_REF',
            },
          ],
          Trust: { Origin: 'SYSTEM', VerificationLevel: 'CERTIFIED', VerifiedAt: '2026-12-28T12:00:00Z' },
          Provenance: {
            Generated: { ActorId: 'system:ada-official', OccurredAt: '2026-12-28T12:00:00Z' },
            VerifiedRecords: [{ ActorId: 'system:ada-official', VerifiedAt: '2026-12-28T12:00:00Z', Mode: 'CERTIFIED' }],
            Sources: [],
            Evidence: [],
          },
          UpdatedAt: '2026-12-28T12:00:00Z',
        },
      ],
      Documents: [],
      SemanticSnippets: [],
    },
  ]

  const downloads = new Map<string, DownloadEntry>()
  for (const kb of knowledgeBases) {
    for (const doc of kb.Documents) {
      if (!doc.Downloadable) continue
      const body = doc.ContentType === 'application/pdf'
        ? buildMinimalPdf('Trade GMV Specification 2026 (Local Mock)', [
            'Document ID: doc_01J9DC00000000000000000001',
            'Path: policies/trade-gmv-spec-2026.pdf',
            'Revision: 2 (ACTIVE)',
            '',
            'Section 3.2 - Monthly APP Paid Amount:',
            'Exclude full-refund orders, risk-intercepted orders, and internal test accounts.',
            'This file is served locally by OpenADA mock mode.',
          ])
        : Buffer.from(doc.MockBody, 'utf8')
      downloads.set(doc.FileName, {
        contentType: doc.ContentType,
        fileName: doc.FileName,
        body,
      })
    }
  }

  return { knowledgeBases, downloads }
}

function summarizeKb(kb: SeedKnowledgeBase): Json {
  return {
    KnowledgeBaseId: kb.KnowledgeBaseId,
    Name: kb.Name,
    DisplayName: kb.DisplayName,
    Description: kb.Description,
    KnowledgeBaseType: kb.KnowledgeBaseType,
    Visibility: kb.Visibility,
    OutputLanguage: kb.OutputLanguage,
    ConnectorIds: kb.ConnectorIds,
    CurrentReleaseId: kb.CurrentReleaseId,
    Revision: kb.Revision,
    Stats: {
      DomainCount: kb.DomainCount,
      ConnectorBindingCount: kb.ConnectorIds.length,
      DocumentCount: kb.Documents.filter((doc) => doc.Status === 'ACTIVE').length,
      SemanticModelCount: kb.SemanticSnippets.length,
      OntologyObjectCount: kb.OntologyObjects.length,
      DataModelObjectCount: kb.DataModelObjects.length,
      WikiPageCount: kb.Wikis.length,
    },
    CreatedBy: kb.CreatedBy,
    CreatedAt: kb.CreatedAt,
    UpdatedAt: kb.UpdatedAt,
  }
}

export interface KnowledgeMock {
  handleAction: (action: string, input: Json) => Json
  handleDownload: (pathname: string, res: ServerResponse) => boolean
}

export function createKnowledgeMock(baseUrl: () => string): KnowledgeMock {
  const { knowledgeBases, downloads } = seedData()
  const byName = new Map(knowledgeBases.map((kb) => [kb.Name, kb]))

  function requireKb(nameRaw: unknown): SeedKnowledgeBase {
    const name = optionalText(nameRaw)
    if (!name) throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'KnowledgeBaseName is required.')
    const kb = byName.get(name)
    if (!kb) throw new KnowledgeMockError(404, 'NotFound.KnowledgeBase', `Knowledge base not found: ${name}`)
    return kb
  }

  function handleList(input: Json): Json {
    const name = optionalText(input.Name)
    const keyword = optionalText(input.Keyword)?.toLowerCase()
    const kbType = optionalText(input.KnowledgeBaseType)
    const visibility = optionalText(input.Visibility)
    if (kbType && !VALID_KB_TYPES.has(kbType)) {
      throw new KnowledgeMockError(400, 'InvalidParameter.Format', `Invalid KnowledgeBaseType: ${kbType}`)
    }
    if (visibility && !VALID_VISIBILITIES.has(visibility)) {
      throw new KnowledgeMockError(400, 'InvalidParameter.Format', `Invalid Visibility: ${visibility}`)
    }
    const maxResults = parseIntInRange(input.MaxResults, 'MaxResults', 20, 1, 100)
    const offset = decodeOffset(optionalText(input.NextToken))

    const filtered = knowledgeBases
      .filter((kb) => {
        if (name && kb.Name !== name) return false
        if (kbType && kb.KnowledgeBaseType !== kbType) return false
        if (visibility && kb.Visibility !== visibility) return false
        if (keyword) {
          const hay = `${kb.Name} ${kb.DisplayName} ${kb.Description}`.toLowerCase()
          if (!hay.includes(keyword)) return false
        }
        return true
      })
      .sort((a, b) => {
        // Non-official KBs come first ordered by CreatedAt DESC; OFFICIAL KBs always sort last.
        const aOfficial = a.KnowledgeBaseType === 'OFFICIAL' || a.Visibility === 'OFFICIAL' ? 1 : 0
        const bOfficial = b.KnowledgeBaseType === 'OFFICIAL' || b.Visibility === 'OFFICIAL' ? 1 : 0
        if (aOfficial !== bOfficial) return aOfficial - bOfficial
        const timeDiff = b.CreatedAt.localeCompare(a.CreatedAt)
        return timeDiff !== 0 ? timeDiff : b.KnowledgeBaseId.localeCompare(a.KnowledgeBaseId)
      })

    const page = filtered.slice(offset, offset + maxResults).map(summarizeKb)
    const nextOffset = offset + page.length
    return {
      Items: page,
      MaxResults: maxResults,
      ...(nextOffset < filtered.length ? { NextToken: encodeOffset(nextOffset) } : {}),
      TotalCount: filtered.length,
      RequestId: requestId(),
    }
  }

  function handleQuery(input: Json): Json {
    const query = optionalText(input.Query)
    if (!query) throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'Query is required.')
    const names = parseJsonArray(input.KnowledgeBaseNames, 'KnowledgeBaseNames')
    const maxResults = parseIntInRange(input.MaxResults, 'MaxResults', 5, 1, 20)
    const pool = names
      ? names.map((name) => requireKb(name))
      : knowledgeBases.slice(0, 50)
    const tokens = tokenizeQuery(query)

    const candidates = pool
      .map((kb) => {
        const assets = [
          ...kb.Wikis.map((w) => ({ title: text(w.Title), body: text(w.Markdown) })),
          ...kb.OntologyObjects.map((o) => ({ title: text(o.Title), body: `${text(o.Description)} ${text(o.Body)}` })),
          ...kb.DataModelObjects.map((d) => ({ title: text(d.Title), body: `${text(d.Description)} ${text(d.Body)}` })),
          ...kb.Documents.filter((d) => d.Status === 'ACTIVE').map((d) => ({ title: d.Path, body: d.MockBody })),
        ]
        const kbScore = scoreMatch(query, tokens, `${kb.Name} ${kb.DisplayName} ${kb.Description}`, kb.DisplayName)
        const matched = assets
          .map((asset) => ({ title: asset.title, score: scoreMatch(query, tokens, `${asset.title} ${asset.body}`, asset.title) }))
          .filter((item) => item.score > 0.15)
          .sort((a, b) => b.score - a.score)
        const bestAsset = matched[0]?.score ?? 0
        const combined = Number(Math.min(0.99, Math.max(kbScore, bestAsset) + (matched.length > 1 ? 0.08 : 0)).toFixed(3))
        return {
          KnowledgeBaseId: kb.KnowledgeBaseId,
          Name: kb.Name,
          DisplayName: kb.DisplayName,
          RelevanceScore: combined,
          MatchedTitles: [...new Set(matched.map((m) => m.title))].slice(0, 3),
        }
      })
      .sort((a, b) => b.RelevanceScore - a.RelevanceScore)
      .slice(0, maxResults)

    return { Query: query, Candidates: candidates, RequestId: requestId() }
  }

  function handleSearch(input: Json): Json {
    const query = optionalText(input.Query)
    if (!query) throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'Query is required.')
    const names = parseJsonArray(input.KnowledgeBaseNames, 'KnowledgeBaseNames')
    if (!names || names.length === 0 || names.length > 20) {
      throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'KnowledgeBaseNames must contain 1-20 unique names.')
    }
    const targets = parseJsonArray(input.Targets, 'Targets')
    if (targets) {
      if (targets.length === 0) throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'Targets cannot be empty when specified.')
      for (const target of targets) {
        if (!VALID_SEARCH_TARGETS.has(target)) {
          throw new KnowledgeMockError(400, 'InvalidParameter.Format', `Invalid target: ${target}. Allowed: WIKI, ONTOLOGY, DATA_MODEL, DOCUMENT.`)
        }
      }
    }
    const maxResults = parseIntInRange(input.MaxResults, 'MaxResults', 10, 1, 50)
    const targetSet = targets ? new Set(targets) : undefined
    // Critical contract: SEMANTIC_MODEL snippets are ONLY searched when Targets is omitted.
    const includeSemantic = targetSet === undefined
    const tokens = tokenizeQuery(query)
    const browseAll = query.trim() === '*'

    const kbs = names.map((name) => requireKb(name))
    const allReady = kbs.some((kb) => kb.IndexReady)
    if (!allReady) {
      throw new KnowledgeMockError(422, 'PreconditionFailed.IndexNotReady', 'Knowledge base index is not ready.')
    }

    const hitMap = new Map<string, number>()
    const rawHits: { score: number; snippet: string; citation: Json }[] = []

    for (const kb of kbs) {
      if (!kb.IndexReady) continue
      let count = 0

      if (!targetSet || targetSet.has('WIKI')) {
        for (const wiki of kb.Wikis) {
          const sections = Array.isArray(wiki.Sections) ? (wiki.Sections as Json[]) : []
          const firstSection = sections[0]
          const hay = `${text(wiki.Title)} ${text(wiki.Path)} ${text(wiki.Markdown)} ${sections.map((s) => text(s.Content)).join(' ')}`
          const score = scoreMatch(query, tokens, hay, text(wiki.Title))
          if (!browseAll && score <= 0.1) continue
          const snippet = firstSection ? text(firstSection.Content).slice(0, 220) : text(wiki.Markdown).slice(0, 220)
          const trust = (firstSection?.Trust as Json | undefined) ?? { Origin: 'AI', VerificationLevel: 'UNVERIFIED' }
          rawHits.push({
            score: browseAll ? 0.92 : score,
            snippet,
            citation: {
              KnowledgeBaseId: kb.KnowledgeBaseId,
              KnowledgeBaseName: kb.Name,
              TargetType: 'WIKI',
              ResourceId: wiki.WikiPageId,
              ReleaseId: wiki.ReleaseId,
              Title: wiki.Title,
              Path: wiki.Path,
              ...(firstSection ? { SectionKey: firstSection.SectionKey } : {}),
              EvidenceStatus: 'KNOWN',
              Trust: trust,
            },
          })
          count += 1
        }
      }

      if (!targetSet || targetSet.has('ONTOLOGY')) {
        for (const obj of kb.OntologyObjects) {
          const hay = `${text(obj.Title)} ${text(obj.Slug)} ${text(obj.Description)} ${text(obj.Body)} ${JSON.stringify(obj.Tags ?? [])}`
          const score = scoreMatch(query, tokens, hay, text(obj.Title))
          if (!browseAll && score <= 0.1) continue
          rawHits.push({
            score: browseAll ? 0.85 : score,
            snippet: text(obj.Description) || text(obj.Body).slice(0, 220),
            citation: {
              KnowledgeBaseId: kb.KnowledgeBaseId,
              KnowledgeBaseName: kb.Name,
              TargetType: 'ONTOLOGY',
              ResourceId: obj.OntologyObjectId,
              ReleaseId: obj.ReleaseId,
              Title: obj.Title,
              EvidenceStatus: 'KNOWN',
              Trust: obj.Trust,
            },
          })
          count += 1
        }
      }

      if (!targetSet || targetSet.has('DATA_MODEL')) {
        for (const obj of kb.DataModelObjects) {
          const hay = `${text(obj.Title)} ${text(obj.Slug)} ${text(obj.Description)} ${text(obj.Body)} ${JSON.stringify(obj.Tags ?? [])}`
          const score = scoreMatch(query, tokens, hay, text(obj.Title))
          if (!browseAll && score <= 0.1) continue
          rawHits.push({
            score: browseAll ? 0.89 : score,
            snippet: text(obj.Description) || text(obj.Body).slice(0, 220),
            citation: {
              KnowledgeBaseId: kb.KnowledgeBaseId,
              KnowledgeBaseName: kb.Name,
              TargetType: 'DATA_MODEL',
              ResourceId: obj.DataModelObjectId,
              ReleaseId: obj.ReleaseId,
              Title: obj.Title,
              EvidenceStatus: 'KNOWN',
              Trust: obj.Trust,
            },
          })
          count += 1
        }
      }

      if (!targetSet || targetSet.has('DOCUMENT')) {
        for (const doc of kb.Documents) {
          if (doc.Status !== 'ACTIVE') continue
          const hay = `${doc.Path} ${doc.FileName} ${doc.MockBody}`
          const score = scoreMatch(query, tokens, hay, doc.FileName)
          if (!browseAll && score <= 0.1) continue
          rawHits.push({
            score: browseAll ? 0.78 : score,
            snippet: doc.Downloadable
              ? doc.MockBody.slice(0, 220)
              : '内部文档元数据可见（模拟无 ada:DownloadFile 权限，点击可查看元数据说明）。',
            citation: {
              KnowledgeBaseId: kb.KnowledgeBaseId,
              KnowledgeBaseName: kb.Name,
              TargetType: 'DOCUMENT',
              ResourceId: doc.DocumentId,
              DocumentRevisionId: doc.DocumentRevisionId,
              Title: doc.FileName,
              Path: doc.Path,
              EvidenceStatus: 'KNOWN',
              Trust: { Origin: 'ORIGINAL', VerificationLevel: 'UNVERIFIED' },
            },
          })
          count += 1
        }
      }

      if (includeSemantic) {
        for (const sem of kb.SemanticSnippets) {
          const hay = `${sem.Title} ${sem.Path} ${sem.Snippet} ${sem.Keywords.join(' ')}`
          const score = scoreMatch(query, tokens, hay, sem.Title)
          if (!browseAll && score <= 0.1) continue
          rawHits.push({
            score: browseAll ? 0.75 : score,
            snippet: sem.Snippet,
            citation: {
              KnowledgeBaseId: kb.KnowledgeBaseId,
              KnowledgeBaseName: kb.Name,
              TargetType: 'SEMANTIC_MODEL',
              ResourceId: sem.ResourceId,
              SemanticModelRevisionId: sem.SemanticModelRevisionId,
              Title: sem.Title,
              Path: sem.Path,
              EvidenceStatus: 'KNOWN',
              Trust: { Origin: 'SYSTEM', VerificationLevel: 'UNVERIFIED' },
            },
          })
          count += 1
        }
      }

      hitMap.set(kb.KnowledgeBaseId, count)
    }

    const hits = rawHits
      .sort((a, b) => b.score - a.score)
      .slice(0, maxResults)
      .map((item, idx) => ({
        Rank: idx + 1,
        RelevanceScore: item.score,
        Snippet: item.snippet,
        Citation: item.citation,
      }))

    const searched = kbs.map((kb) => ({
      KnowledgeBaseId: kb.KnowledgeBaseId,
      KnowledgeBaseName: kb.Name,
      EffectiveReleaseId: kb.CurrentReleaseId,
      IndexSnapshotVersion: `${kb.CurrentReleaseId}:3`,
      Status: kb.IndexReady ? 'SEARCHED' : 'INDEX_NOT_READY',
      HitCount: hitMap.get(kb.KnowledgeBaseId) ?? 0,
    }))

    return {
      Query: query,
      SearchedKnowledgeBases: searched,
      Hits: hits,
      RequestId: requestId(),
    }
  }

  function handleGetWiki(input: Json): Json {
    const kb = requireKb(input.KnowledgeBaseName)
    const wikiPageId = optionalText(input.WikiPageId)
    const pagePath = optionalText(input.Path)
    const releaseId = optionalText(input.ReleaseId)
    if (Boolean(wikiPageId) === Boolean(pagePath)) {
      throw new KnowledgeMockError(400, 'InvalidParameter.MutuallyExclusive', 'Exactly one of WikiPageId or Path must be provided.')
    }
    if (releaseId && releaseId !== kb.CurrentReleaseId) {
      throw new KnowledgeMockError(404, 'NotFound.KnowledgeRelease', `Knowledge release not found: ${releaseId}`)
    }
    const page = kb.Wikis.find((w) => (wikiPageId ? w.WikiPageId === wikiPageId : w.Path === pagePath))
    if (!page) {
      throw new KnowledgeMockError(404, 'NotFound.WikiPage', `Wiki page not found: ${wikiPageId ?? pagePath}`)
    }
    return { WikiPage: page, RequestId: requestId() }
  }

  function handleGetOntology(input: Json): Json {
    const kb = requireKb(input.KnowledgeBaseName)
    const objectId = optionalText(input.OntologyObjectId)
    const releaseId = optionalText(input.ReleaseId)
    if (!objectId) throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'OntologyObjectId is required.')
    if (releaseId && releaseId !== kb.CurrentReleaseId) {
      throw new KnowledgeMockError(404, 'NotFound.KnowledgeRelease', `Knowledge release not found: ${releaseId}`)
    }
    const obj = kb.OntologyObjects.find((item) => item.OntologyObjectId === objectId)
    if (!obj) throw new KnowledgeMockError(404, 'NotFound.OntologyObject', `Ontology object not found: ${objectId}`)
    return { OntologyObject: obj, RequestId: requestId() }
  }

  function handleGetDataModel(input: Json): Json {
    const kb = requireKb(input.KnowledgeBaseName)
    const objectId = optionalText(input.DataModelObjectId)
    const releaseId = optionalText(input.ReleaseId)
    if (!objectId) throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'DataModelObjectId is required.')
    if (releaseId && releaseId !== kb.CurrentReleaseId) {
      throw new KnowledgeMockError(404, 'NotFound.KnowledgeRelease', `Knowledge release not found: ${releaseId}`)
    }
    const obj = kb.DataModelObjects.find((item) => item.DataModelObjectId === objectId)
    if (!obj) throw new KnowledgeMockError(404, 'NotFound.DataModelObject', `Data model object not found: ${objectId}`)
    return { DataModelObject: obj, RequestId: requestId() }
  }

  function handleGetDocument(input: Json): Json {
    const kb = requireKb(input.KnowledgeBaseName)
    const documentId = optionalText(input.DocumentId)
    const docPath = optionalText(input.Path)
    const revisionId = optionalText(input.DocumentRevisionId)
    if (documentId && docPath) {
      throw new KnowledgeMockError(400, 'InvalidParameter.MutuallyExclusive', 'DocumentId and Path are mutually exclusive.')
    }
    if (!documentId && !docPath && !revisionId) {
      throw new KnowledgeMockError(400, 'InvalidParameter.Format', 'Provide DocumentId, Path, or DocumentRevisionId.')
    }
    const doc = kb.Documents.find((item) => {
      if (documentId && item.DocumentId !== documentId) return false
      if (docPath && item.Path !== docPath) return false
      if (revisionId && item.DocumentRevisionId !== revisionId) return false
      return true
    })
    if (!doc) {
      throw new KnowledgeMockError(404, 'NotFound.KnowledgeDocument', `Knowledge document not found: ${documentId ?? docPath ?? revisionId}`)
    }
    if (doc.Status === 'WITHDRAWN') {
      throw new KnowledgeMockError(410, 'Gone.DocumentWithdrawn', 'The requested knowledge document has been withdrawn.')
    }
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()
    return {
      KnowledgeDocument: {
        DocumentId: doc.DocumentId,
        DocumentRevisionId: doc.DocumentRevisionId,
        KnowledgeBaseId: doc.KnowledgeBaseId,
        Path: doc.Path,
        RevisionNumber: doc.RevisionNumber,
        Status: doc.Status,
        ContentType: doc.ContentType,
        SizeBytes: doc.SizeBytes,
        ...(doc.Downloadable
          ? {
              Download: {
                DownloadUrl: `${baseUrl()}/mock-downloads/${encodeURIComponent(doc.FileName)}`,
                FileName: doc.FileName,
                ContentType: doc.ContentType,
                SizeBytes: doc.SizeBytes,
                ExpiresAt: expiresAt,
              },
            }
          : {}),
        CreatedAt: doc.CreatedAt,
        UpdatedAt: doc.UpdatedAt,
      },
      RequestId: requestId(),
    }
  }

  return {
    handleAction(action, input) {
      switch (action) {
        case 'ListKnowledgeBases': return handleList(input)
        case 'QueryKnowledgeBases': return handleQuery(input)
        case 'SearchKnowledgeBases': return handleSearch(input)
        case 'GetWikiPage': return handleGetWiki(input)
        case 'GetOntologyObject': return handleGetOntology(input)
        case 'GetDataModelObject': return handleGetDataModel(input)
        case 'GetKnowledgeDocument': return handleGetDocument(input)
        default: throw new KnowledgeMockError(404, 'InvalidAction.NotFound', `Specified api is not found: ${action}`)
      }
    },
    handleDownload(pathname, res) {
      if (!pathname.startsWith('/mock-downloads/')) return false
      const name = decodeURIComponent(pathname.slice('/mock-downloads/'.length))
      const entry = downloads.get(name)
      if (!entry) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('Mock download not found.\n')
        return true
      }
      res.writeHead(200, {
        'content-type': entry.contentType,
        'content-length': String(entry.body.length),
        'content-disposition': `attachment; filename="${entry.fileName}"`,
        'cache-control': 'no-store',
      })
      res.end(entry.body)
      return true
    },
  }
}
