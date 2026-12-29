// The browser can only reach the actions listed here, and only with the listed parameters. This keeps the
// local gateway from turning into a general purpose signing service for the configured AccessKey.
// Parameter placement follows the public metadata:
// https://api.aliyun.com/meta/v1/products/Ada/versions/2026-07-01/api-docs.json
export const API_VERSION = '2026-07-01'

export const REGIONS = ['cn-hangzhou', 'cn-shanghai', 'cn-beijing'] as const
export type Region = (typeof REGIONS)[number]

export function isRegion(value: unknown): value is Region {
  return typeof value === 'string' && (REGIONS as readonly string[]).includes(value)
}

export interface ActionSpec {
  method: 'GET' | 'POST'
  query: readonly string[]
  form: readonly string[]
  stream?: true
}

const RPC = ['Jsonrpc', 'Id', 'Params'] as const
const AGENT_FIELDS = ['DisplayName', 'Description', 'SystemPrompt', 'Tools', 'Skills', 'KnowledgeBases', 'Visibility'] as const
const LIST_FILTERS = ['MaxResults', 'NextToken', 'PageNumber', 'PageSize', 'CreatorId', 'Q', 'Visibility', 'Scope'] as const

const rpcForm: ActionSpec = { method: 'POST', query: [], form: RPC }
const rpcQuery: ActionSpec = { method: 'POST', query: RPC, form: [] }
const rpcStream: ActionSpec = { method: 'POST', query: [], form: RPC, stream: true }

export const ACTIONS: Readonly<Record<string, ActionSpec>> = {
  CreateAgent: { method: 'POST', query: [], form: ['Name', ...AGENT_FIELDS] },
  GetAgent: { method: 'POST', query: ['Name'], form: [] },
  ListAgents: { method: 'POST', query: [...LIST_FILTERS, 'RequiredRuntime'], form: [] },
  UpdateAgent: { method: 'POST', query: ['Name'], form: ['ExpectedVersion', ...AGENT_FIELDS] },
  DeleteAgent: { method: 'POST', query: ['Name'], form: [] },

  CreateAgentSession: rpcForm,
  ListAgentSessions: rpcForm,
  GetAgentSession: rpcQuery,
  DeleteAgentSession: rpcForm,
  PromptAgentSession: rpcStream,
  LoadAgentSession: rpcStream,
  ReplyAgentSession: rpcForm,
  CancelAgentSession: rpcForm,

  ListModels: { method: 'POST', query: ['MaxResults', 'NextToken', 'PageNumber', 'PageSize', 'ModelType'], form: [] },
  GetAgentSessionModel: rpcQuery,
  SetAgentSessionModel: rpcForm,

  CreateSkill: { method: 'POST', query: [], form: ['Name', 'Description', 'Metadata', 'Visibility'] },
  GetSkill: { method: 'POST', query: ['Name', 'SkillVersion', 'Network'], form: [] },
  ListSkills: { method: 'POST', query: LIST_FILTERS, form: [] },
  UpdateSkill: { method: 'POST', query: ['Name'], form: ['ExpectedVersion', 'Description', 'Metadata', 'Visibility'] },
  DeleteSkill: { method: 'POST', query: ['Name'], form: [] },

  // Knowledge base read-only OpenAPI (Ada/2026-07-01 OpenAPI contract).
  ListKnowledgeBases: { method: 'POST', query: [], form: ['Name', 'Keyword', 'KnowledgeBaseType', 'Visibility', 'MaxResults', 'NextToken'] },
  QueryKnowledgeBases: { method: 'POST', query: [], form: ['Query', 'KnowledgeBaseNames', 'MaxResults'] },
  SearchKnowledgeBases: { method: 'POST', query: [], form: ['KnowledgeBaseNames', 'Query', 'Targets', 'MaxResults'] },
  GetWikiPage: { method: 'POST', query: [], form: ['KnowledgeBaseName', 'WikiPageId', 'Path', 'ReleaseId'] },
  GetOntologyObject: { method: 'POST', query: [], form: ['KnowledgeBaseName', 'OntologyObjectId', 'ReleaseId'] },
  GetDataModelObject: { method: 'POST', query: [], form: ['KnowledgeBaseName', 'DataModelObjectId', 'ReleaseId'] },
  GetKnowledgeDocument: { method: 'POST', query: [], form: ['KnowledgeBaseName', 'DocumentId', 'Path', 'DocumentRevisionId'] },

  // Dashboard Public OpenAPI (Ada/2026-07-01 Public OpenAPI contract).
  ListDashboards: { method: 'POST', query: [], form: ['NextToken', 'MaxResults', 'Name', 'Keyword', 'SortBy', 'SortOrder'] },
  GetDashboard: { method: 'POST', query: [], form: ['DashboardId', 'Name', 'DashboardVersion', 'IncludeContent'] },
  CreateDashboard: { method: 'POST', query: [], form: ['Name', 'Title', 'Description', 'FilterValues', 'CommitMessage', 'Source', 'SourceUploadId'] },
  UpdateDashboard: { method: 'POST', query: [], form: ['DashboardId', 'Name', 'Title', 'Description', 'ExpectedRevision', 'Source', 'SourceUploadId', 'Patch', 'FilterValues', 'CommitMessage'] },
  DeleteDashboard: { method: 'POST', query: [], form: ['DashboardId', 'ExpectedRevision'] },
  CreateDashboardSourceUpload: { method: 'POST', query: [], form: ['SizeBytes', 'Endpoint'] },
  ListDashboardVersions: { method: 'POST', query: [], form: ['DashboardId', 'NextToken', 'MaxResults'] },
  PublishDashboardVersion: { method: 'POST', query: [], form: ['DashboardId', 'DashboardVersion', 'ExpectedRevision'] },
  RestoreDashboardVersion: { method: 'POST', query: [], form: ['DashboardId', 'DashboardVersion', 'ExpectedRevision'] },
  ExecuteDashboardQueries: { method: 'POST', query: [], form: ['DashboardId', 'DashboardVersion', 'FilterValues', 'QueryIds', 'ReuseSucceededResults', 'AutoPin'] },
  GetDashboardExecution: { method: 'POST', query: [], form: ['DashboardId', 'ExecutionId'] },
  GetDashboardExecutionResult: { method: 'POST', query: [], form: ['DashboardId', 'ExecutionId', 'NextToken', 'MaxResults'] },
  CancelDashboardExecution: { method: 'POST', query: [], form: ['DashboardId', 'ExecutionId'] },
}

export function getAction(name: string): ActionSpec | undefined {
  return Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : undefined
}
