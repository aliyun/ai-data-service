// Pure conversation-stream helpers (step summary, process title, tool action classification).
// Asset-free so Node tests import this directly.

export type ToolActionKey =
  | 'analyze'
  | 'execute'
  | 'delegate'
  | 'read'
  | 'edit'
  | 'write'
  | 'search'
  | 'fetch'
  | 'query'
  | 'skill'
  | 'delete'
  | 'process'

const INPUT_FIELDS = [
  'command',
  'sql',
  'file_path',
  'absolute_path',
  'path',
  'pattern',
  'query',
  'table',
  'url',
  'prompt',
  'description',
  'name',
  'skill',
  'text',
] as const

const SUBAGENT_TITLE_RE =
  /\bsub-?agents?\b|\bdelegat|\bagents?\s*[:(（]|\b(?:run|launch|dispatch|spawn)\w*(?:\s+\S+){0,2}\s+agents?\b(?!-)/i

const ACTION_LABELS: Readonly<Record<ToolActionKey, string>> = {
  analyze: '分析',
  execute: '执行命令',
  delegate: '子智能体协同',
  read: '读取',
  edit: '编辑',
  write: '写入',
  search: '检索',
  fetch: '获取网页',
  query: '数据查询',
  skill: '调用技能',
  delete: '删除',
  process: '处理步骤',
}

/** First non-empty line with leading Markdown markers and inline emphasis stripped. */
export function firstLineSummary(text: string): string {
  const line = text.split('\n').map((item) => item.trim()).find(Boolean) ?? ''
  return line
    .replace(/^(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s+)/, '')
    .replace(/[*_`]+/g, '')
    .trim()
}

/** First line of a tool call's input, for the collapsed one-line summary. */
export function toolInputSummary(rawInput: unknown): string {
  if (typeof rawInput === 'string') {
    return rawInput.split('\n').map((item) => item.trim()).find(Boolean) ?? ''
  }
  if (rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)) {
    const record = rawInput as Record<string, unknown>
    for (const field of INPUT_FIELDS) {
      const value = record[field]
      if (typeof value === 'string') {
        const line = value.split('\n').map((item) => item.trim()).find(Boolean) ?? ''
        if (line) return line
      }
    }
  }
  return ''
}

/** "Shell: pwd && ls -la (Check current directory)" → "Shell: Check current directory". */
export function parseToolTitle(raw: string): string {
  const colonIdx = raw.indexOf(':')
  if (colonIdx === -1) return raw.length > 60 ? `${raw.slice(0, 57)}…` : raw
  const prefix = raw.slice(0, colonIdx).trim()
  const rest = raw.slice(colonIdx + 1).trim()
  const parenMatch = rest.match(/\(([^)]+)\)\s*$/)
  if (parenMatch?.[1]) return `${prefix}: ${parenMatch[1]}`
  return rest.length > 60 ? `${prefix}: ${rest.slice(0, 57)}…` : raw
}

export function isSubagentToolCall(item: { title: string; kind: string }): boolean {
  return item.kind === 'think' || SUBAGENT_TITLE_RE.test(item.title)
}

export function resolveToolAction(item: { title: string; kind: string }): { key: ToolActionKey; label: string } {
  const titleLower = item.title.toLocaleLowerCase()
  let key: ToolActionKey = 'process'
  if (isSubagentToolCall(item)) {
    key = item.kind === 'think' ? 'analyze' : 'delegate'
  } else if (/sql|query|查询|汇总|指标|表|table|orders|gmv/i.test(item.title)) {
    key = 'query'
  } else if (/skill|技能/i.test(item.title)) {
    key = 'skill'
  } else if (item.kind === 'search' || /search|grep|glob|检索|知识库/i.test(titleLower)) {
    key = 'search'
  } else if (item.kind === 'execute' || /shell|bash|execute|执行|扫描/i.test(titleLower)) {
    key = 'execute'
  } else if (item.kind === 'read' || /read_file|读取/i.test(titleLower)) {
    key = 'read'
  } else if (item.kind === 'edit' || /edit|replace|编辑|修改/i.test(titleLower)) {
    key = 'edit'
  } else if (item.kind === 'delete' || /delete|drop|删除/i.test(titleLower)) {
    key = 'delete'
  } else if (item.kind === 'fetch' || /fetch|http|网页/i.test(titleLower)) {
    key = 'fetch'
  } else if (/write|写入|生成/i.test(titleLower)) {
    key = 'write'
  }
  return { key, label: ACTION_LABELS[key] }
}

/** Strip trailing provider qualifier like `economy(openai)` -> `economy` for catalog matching. */
export function normalizeBaseModelId(modelId: string): string {
  return modelId.replace(/\([^)]*\)$/, '').trim()
}

const ANALYSIS_ACTIONS_RE = /```analysis-actions\s*\r?\n([\s\S]*?)\r?\n```/g
const UNCLOSED_ANALYSIS_ACTIONS_RE = /\r?\n?```analysis-actions[\s\S]*$/

/** Extract trailing `analysis-actions` follow-up questions while stripping the raw fenced JSON block. */
export function splitAnalysisActions(text: string, streaming = false): { content: string; questions: string[] } {
  const seen = new Set<string>()
  const questions: string[] = []
  let content = text.replace(ANALYSIS_ACTIONS_RE, (_match, rawJson: string) => {
    try {
      const parsed = JSON.parse(rawJson) as { questions?: unknown }
      if (Array.isArray(parsed.questions)) {
        for (const entry of parsed.questions) {
          const candidate = typeof entry === 'string'
            ? entry
            : entry && typeof entry === 'object' && 'text' in entry && typeof entry.text === 'string'
              ? entry.text
              : ''
          const trimmed = candidate.trim()
          if (trimmed && !seen.has(trimmed)) {
            seen.add(trimmed)
            questions.push(trimmed)
          }
        }
      }
    } catch {
      // Malformed JSON block is stripped cleanly without crashing message rendering.
    }
    return ''
  })
  if (streaming) {
    content = content.replace(UNCLOSED_ANALYSIS_ACTIONS_RE, '')
  }
  return { content: content.trimEnd(), questions }
}

export interface ProcessSummaryInputItem {
  type: 'thought' | 'tool' | 'plan'
  title?: string
  kind?: string
  status?: string
}

export function resolveProcessSummary(
  items: readonly ProcessSummaryInputItem[],
  state: { active: boolean; waiting?: boolean; failed?: boolean },
): { statusLabel: string; detailLabel: string; stepCount: number; hasError: boolean } {
  const tools = items.filter((item) => item.type === 'tool')
  const hasError = Boolean(state.failed) || tools.some((item) => item.status === 'failed')
  const stepCount = tools.length

  if (state.active) {
    if (state.waiting) {
      return { statusLabel: '等待回复', detailLabel: stepCount > 0 ? `等待回复 · ${stepCount} 个步骤` : '等待回复', stepCount, hasError }
    }
    const activeTool = [...tools].reverse().find((item) => item.status === 'in_progress')
    if (activeTool?.title) {
      const action = resolveToolAction({ title: activeTool.title, kind: activeTool.kind ?? '' })
      return { statusLabel: `正在${action.label}…`, detailLabel: activeTool.title, stepCount, hasError }
    }
    return { statusLabel: '处理中…', detailLabel: stepCount > 0 ? `处理中 · ${stepCount} 个步骤` : '处理中…', stepCount, hasError }
  }

  if (hasError) {
    return { statusLabel: stepCount > 0 ? `执行异常 · ${stepCount} 个步骤` : '执行异常', detailLabel: '含失败步骤', stepCount, hasError }
  }
  if (stepCount === 0) {
    return { statusLabel: '已完成思考', detailLabel: '已分析', stepCount: 0, hasError: false }
  }
  if (stepCount === 1 && tools[0]?.title) {
    const action = resolveToolAction({ title: tools[0].title, kind: tools[0].kind ?? '' })
    return { statusLabel: `${action.label} · 1 个步骤`, detailLabel: tools[0].title, stepCount: 1, hasError: false }
  }
  return { statusLabel: `已处理 · ${stepCount} 个步骤`, detailLabel: `已完成 ${stepCount} 个步骤`, stepCount, hasError: false }
}
