// Typed client and Ada-aligned display helpers for the 7 frozen read-only Knowledge OpenAPIs (Ada/2026-07-01).
import { callAda } from './api.ts'
import { asArray, asObject, asObjects, asOptionalNumber, asText, pageToken, type Json } from './wire.ts'

export type KnowledgeBaseType = 'PERSONAL_DEFAULT' | 'DEDICATED' | 'OFFICIAL' | (string & {})
export type KnowledgeBaseVisibility = 'PRIVATE' | 'TENANT' | 'OFFICIAL' | (string & {})
export type KnowledgeSearchTarget = 'WIKI' | 'ONTOLOGY' | 'DATA_MODEL' | 'DOCUMENT'
export type KnowledgeCitationTargetType = KnowledgeSearchTarget | 'SEMANTIC_MODEL' | (string & {})
export type ContentOrigin = 'ORIGINAL' | 'SYSTEM' | 'HUMAN' | 'AI' | (string & {})
export type VerificationLevel = 'CERTIFIED' | 'CONFIRMED' | 'BATCH' | 'UNVERIFIED' | (string & {})

export interface ContentTrust {
  Origin: ContentOrigin
  VerificationLevel: VerificationLevel
  VerifiedAt?: string
  PendingRefresh?: boolean
}

export interface KnowledgeBaseStats {
  DomainCount: number
  ConnectorBindingCount: number
  DocumentCount: number
  SemanticModelCount: number
  OntologyObjectCount: number
  DataModelObjectCount: number
  WikiPageCount: number
}

export interface KnowledgeBaseSummary {
  KnowledgeBaseId: string
  Name: string
  DisplayName?: string
  Description?: string
  KnowledgeBaseType: KnowledgeBaseType
  Visibility: KnowledgeBaseVisibility
  OutputLanguage?: string
  ConnectorIds: string[]
  CurrentReleaseId: string
  Revision: string
  Stats: KnowledgeBaseStats
  CreatedBy: string
  CreatedAt: string
  UpdatedAt: string
}

export interface KnowledgeBaseCandidate {
  KnowledgeBaseId: string
  Name: string
  DisplayName?: string
  RelevanceScore: number
  MatchedTitles: string[]
}

export interface SearchedKnowledgeBaseResult {
  KnowledgeBaseId: string
  KnowledgeBaseName: string
  EffectiveReleaseId: string
  IndexSnapshotVersion: string
  Status: string
  HitCount: number
}

export interface KnowledgeCitation {
  KnowledgeBaseId: string
  KnowledgeBaseName: string
  TargetType: KnowledgeCitationTargetType
  ResourceId: string
  ReleaseId?: string
  DocumentRevisionId?: string
  SemanticModelRevisionId?: string
  Title: string
  Path?: string
  SectionKey?: string
  EvidenceStatus: string
  Trust: ContentTrust
}

export interface SearchHit {
  Rank: number
  RelevanceScore: number
  Snippet: string
  Citation: KnowledgeCitation
}

export interface SearchKnowledgeBasesResponse {
  Query: string
  SearchedKnowledgeBases: SearchedKnowledgeBaseResult[]
  Hits: SearchHit[]
  RequestId: string
}

export interface EvidenceItem {
  Status: string
  DocumentId?: string
  DocumentRevisionId?: string
  Path?: string
  Locator?: string
  Quote?: string
}

export interface WikiSection {
  SectionKey: string
  Title: string
  Content: string
  ManagedBy: string
  Trust: ContentTrust
  DependentObjectIds: string[]
  UpdatedBy?: string
  UpdatedAt?: string
}

export interface ModelObjectRef {
  TargetNamespace: string
  TargetKind: string
  TargetId: string
  TargetTitle?: string
}

export interface WikiQaContent {
  Question?: string
  Answer?: string
  SuggestedModelingNote?: string
}

export interface WikiPage {
  WikiPageId: string
  KnowledgeBaseId: string
  ReleaseId: string
  Path: string
  Title: string
  Category: string
  DomainId?: string
  LinkedObject?: ModelObjectRef
  QaContent?: WikiQaContent
  Markdown: string
  Sections: WikiSection[]
  Evidence: EvidenceItem[]
  Revision: string
  UpdatedAt: string
}

export interface TypedObjectRef {
  TargetNamespace: string
  TargetKind: string
  TargetId: string
  TargetTitle?: string
  RelationSlot: string
}

export interface VerificationRecord {
  ActorId: string
  VerifiedAt: string
  Mode: string
}

export interface SourceReference {
  RefId: string
  Resource: string
  Title?: string
  Author?: string
  LastModifiedAt?: string
}

export interface ActorTimestamp {
  ActorId: string
  OccurredAt: string
}

export interface ObjectProvenance {
  Generated?: ActorTimestamp
  VerifiedRecords: VerificationRecord[]
  Sources: SourceReference[]
  Evidence: EvidenceItem[]
}

export interface OntologyObject {
  OntologyObjectId: string
  KnowledgeBaseId: string
  ReleaseId: string
  Revision: string
  Kind: string
  DomainId?: string
  Slug: string
  Title: string
  Description?: string
  Tags: string[]
  Body?: string
  EntitySpec?: Json
  PropertySpec?: Json
  RelationshipSpec?: Json
  InstanceSpec?: Json
  BindingSpec?: Json
  RuleSpec?: Json
  ActionSpec?: Json
  ResolvedReferences: TypedObjectRef[]
  Trust: ContentTrust
  Provenance: ObjectProvenance
  UpdatedAt: string
}

export interface DataModelObject {
  DataModelObjectId: string
  KnowledgeBaseId: string
  ReleaseId: string
  Revision: string
  Layer: string
  Kind: string
  DomainId?: string
  Slug: string
  Title: string
  Description?: string
  Tags: string[]
  Body?: string
  BusinessProcessSpec?: Json
  DimensionSpec?: Json
  MeasureSpec?: Json
  AtomicMetricSpec?: Json
  MetricSpec?: Json
  OdsTableSpec?: Json
  DimTableSpec?: Json
  DwdTableSpec?: Json
  DwsTableSpec?: Json
  ResolvedReferences: TypedObjectRef[]
  Trust: ContentTrust
  Provenance: ObjectProvenance
  UpdatedAt: string
}

export interface DownloadDescriptor {
  DownloadUrl: string
  FileName: string
  ContentType: string
  SizeBytes: number
  ExpiresAt: string
}

export interface KnowledgeDocument {
  DocumentId: string
  DocumentRevisionId: string
  KnowledgeBaseId: string
  Path: string
  RevisionNumber: number
  Status: string
  ContentType: string
  SizeBytes: number
  Download?: DownloadDescriptor
  CreatedAt: string
  UpdatedAt: string
}

function decodeTrust(raw: unknown): ContentTrust {
  const obj = asObject(raw)
  const verifiedAt = asText(obj.VerifiedAt)
  return {
    Origin: asText(obj.Origin) || 'AI',
    VerificationLevel: asText(obj.VerificationLevel) || 'UNVERIFIED',
    ...(verifiedAt ? { VerifiedAt: verifiedAt } : {}),
    ...(obj.PendingRefresh === true ? { PendingRefresh: true } : {}),
  }
}

function decodeStats(raw: unknown): KnowledgeBaseStats {
  const obj = asObject(raw)
  return {
    DomainCount: asOptionalNumber(obj.DomainCount) ?? 0,
    ConnectorBindingCount: asOptionalNumber(obj.ConnectorBindingCount) ?? 0,
    DocumentCount: asOptionalNumber(obj.DocumentCount) ?? 0,
    SemanticModelCount: asOptionalNumber(obj.SemanticModelCount) ?? 0,
    OntologyObjectCount: asOptionalNumber(obj.OntologyObjectCount) ?? 0,
    DataModelObjectCount: asOptionalNumber(obj.DataModelObjectCount) ?? 0,
    WikiPageCount: asOptionalNumber(obj.WikiPageCount) ?? 0,
  }
}

function decodeKbSummary(raw: Json): KnowledgeBaseSummary {
  const displayName = asText(raw.DisplayName)
  const description = asText(raw.Description)
  const outputLanguage = asText(raw.OutputLanguage)
  return {
    KnowledgeBaseId: asText(raw.KnowledgeBaseId),
    Name: asText(raw.Name),
    ...(displayName ? { DisplayName: displayName } : {}),
    ...(description ? { Description: description } : {}),
    KnowledgeBaseType: asText(raw.KnowledgeBaseType) || 'DEDICATED',
    Visibility: asText(raw.Visibility) || 'PRIVATE',
    ...(outputLanguage ? { OutputLanguage: outputLanguage } : {}),
    ConnectorIds: asArray(raw.ConnectorIds).map(asText).filter(Boolean),
    CurrentReleaseId: asText(raw.CurrentReleaseId),
    Revision: asText(raw.Revision),
    Stats: decodeStats(raw.Stats),
    CreatedBy: asText(raw.CreatedBy),
    CreatedAt: asText(raw.CreatedAt),
    UpdatedAt: asText(raw.UpdatedAt),
  }
}

function decodeEvidence(raw: unknown): EvidenceItem[] {
  return asObjects(raw).map((item) => {
    const documentId = asText(item.DocumentId)
    const documentRevisionId = asText(item.DocumentRevisionId)
    const path = asText(item.Path)
    const locator = asText(item.Locator)
    const quote = asText(item.Quote)
    return {
      Status: asText(item.Status) || 'KNOWN',
      ...(documentId ? { DocumentId: documentId } : {}),
      ...(documentRevisionId ? { DocumentRevisionId: documentRevisionId } : {}),
      ...(path ? { Path: path } : {}),
      ...(locator ? { Locator: locator } : {}),
      ...(quote ? { Quote: quote } : {}),
    }
  })
}

function decodeRefs(raw: unknown): TypedObjectRef[] {
  return asObjects(raw).map((item) => {
    const title = asText(item.TargetTitle)
    return {
      TargetNamespace: asText(item.TargetNamespace),
      TargetKind: asText(item.TargetKind),
      TargetId: asText(item.TargetId),
      ...(title ? { TargetTitle: title } : {}),
      RelationSlot: asText(item.RelationSlot),
    }
  })
}

function decodeProvenance(raw: unknown): ObjectProvenance {
  const obj = asObject(raw)
  const generated = asObject(obj.Generated)
  const genActor = asText(generated.ActorId)
  const genAt = asText(generated.OccurredAt)
  return {
    ...(genActor && genAt ? { Generated: { ActorId: genActor, OccurredAt: genAt } } : {}),
    VerifiedRecords: asObjects(obj.VerifiedRecords).map((r) => ({
      ActorId: asText(r.ActorId),
      VerifiedAt: asText(r.VerifiedAt),
      Mode: asText(r.Mode),
    })),
    Sources: asObjects(obj.Sources).map((s) => {
      const title = asText(s.Title)
      const author = asText(s.Author)
      const modified = asText(s.LastModifiedAt)
      return {
        RefId: asText(s.RefId),
        Resource: asText(s.Resource),
        ...(title ? { Title: title } : {}),
        ...(author ? { Author: author } : {}),
        ...(modified ? { LastModifiedAt: modified } : {}),
      }
    }),
    Evidence: decodeEvidence(obj.Evidence),
  }
}

export async function listKnowledgeBases(params: {
  Name?: string
  Keyword?: string
  KnowledgeBaseType?: string
  Visibility?: string
  MaxResults?: number
  NextToken?: string
} = {}): Promise<{ items: KnowledgeBaseSummary[]; totalCount: number; nextToken?: string }> {
  const response = await callAda('ListKnowledgeBases', params)
  const token = pageToken(response.NextToken)
  const items = asObjects(response.Items).map(decodeKbSummary).filter((kb) => kb.Name)
  return {
    items,
    totalCount: asOptionalNumber(response.TotalCount) ?? items.length,
    ...(token ? { nextToken: token } : {}),
  }
}

export async function listAllKnowledgeBases(): Promise<KnowledgeBaseSummary[]> {
  const all: KnowledgeBaseSummary[] = []
  let token: string | undefined
  for (let page = 0; page < 50; page += 1) {
    const res = await listKnowledgeBases({ MaxResults: 100, ...(token ? { NextToken: token } : {}) })
    all.push(...res.items)
    token = res.nextToken
    if (!token) break
  }
  return all
}

export async function queryKnowledgeBases(params: {
  Query: string
  KnowledgeBaseNames?: string[]
  MaxResults?: number
}): Promise<{ query: string; candidates: KnowledgeBaseCandidate[]; requestId: string }> {
  const response = await callAda('QueryKnowledgeBases', {
    Query: params.Query,
    ...(params.KnowledgeBaseNames && params.KnowledgeBaseNames.length > 0
      ? { KnowledgeBaseNames: params.KnowledgeBaseNames }
      : {}),
    ...(params.MaxResults !== undefined ? { MaxResults: params.MaxResults } : {}),
  })
  return {
    query: asText(response.Query) || params.Query,
    candidates: asObjects(response.Candidates).map((item) => {
      const displayName = asText(item.DisplayName)
      return {
        KnowledgeBaseId: asText(item.KnowledgeBaseId),
        Name: asText(item.Name),
        ...(displayName ? { DisplayName: displayName } : {}),
        RelevanceScore: asOptionalNumber(item.RelevanceScore) ?? 0,
        MatchedTitles: asArray(item.MatchedTitles).map(asText).filter(Boolean),
      }
    }),
    requestId: asText(response.RequestId),
  }
}

export async function searchKnowledgeBases(params: {
  KnowledgeBaseNames: string[]
  Query: string
  Targets?: KnowledgeSearchTarget[]
  MaxResults?: number
}): Promise<SearchKnowledgeBasesResponse> {
  const response = await callAda('SearchKnowledgeBases', {
    KnowledgeBaseNames: params.KnowledgeBaseNames,
    Query: params.Query,
    ...(params.Targets && params.Targets.length > 0 ? { Targets: params.Targets } : {}),
    ...(params.MaxResults !== undefined ? { MaxResults: params.MaxResults } : {}),
  })
  return {
    Query: asText(response.Query) || params.Query,
    SearchedKnowledgeBases: asObjects(response.SearchedKnowledgeBases).map((item) => ({
      KnowledgeBaseId: asText(item.KnowledgeBaseId),
      KnowledgeBaseName: asText(item.KnowledgeBaseName),
      EffectiveReleaseId: asText(item.EffectiveReleaseId),
      IndexSnapshotVersion: asText(item.IndexSnapshotVersion),
      Status: asText(item.Status),
      HitCount: asOptionalNumber(item.HitCount) ?? 0,
    })),
    Hits: asObjects(response.Hits).map((hit, index) => {
      const citation = asObject(hit.Citation)
      const releaseId = asText(citation.ReleaseId)
      const documentRevisionId = asText(citation.DocumentRevisionId)
      const semanticModelRevisionId = asText(citation.SemanticModelRevisionId)
      const path = asText(citation.Path)
      const sectionKey = asText(citation.SectionKey)
      return {
        Rank: asOptionalNumber(hit.Rank) ?? index + 1,
        RelevanceScore: asOptionalNumber(hit.RelevanceScore) ?? 0,
        Snippet: asText(hit.Snippet),
        Citation: {
          KnowledgeBaseId: asText(citation.KnowledgeBaseId),
          KnowledgeBaseName: asText(citation.KnowledgeBaseName),
          TargetType: asText(citation.TargetType) || 'UNKNOWN',
          ResourceId: asText(citation.ResourceId),
          ...(releaseId ? { ReleaseId: releaseId } : {}),
          ...(documentRevisionId ? { DocumentRevisionId: documentRevisionId } : {}),
          ...(semanticModelRevisionId ? { SemanticModelRevisionId: semanticModelRevisionId } : {}),
          Title: asText(citation.Title),
          ...(path ? { Path: path } : {}),
          ...(sectionKey ? { SectionKey: sectionKey } : {}),
          EvidenceStatus: asText(citation.EvidenceStatus) || 'KNOWN',
          Trust: decodeTrust(citation.Trust),
        },
      }
    }),
    RequestId: asText(response.RequestId),
  }
}

export async function getWikiPage(params: {
  KnowledgeBaseName: string
  WikiPageId?: string
  Path?: string
  ReleaseId?: string
}): Promise<WikiPage> {
  const response = await callAda('GetWikiPage', params)
  const raw = asObject(response.WikiPage)
  const domainId = asText(raw.DomainId)
  const linkedRaw = asObject(raw.LinkedObject)
  const linkedTitle = asText(linkedRaw.TargetTitle)
  const qaRaw = asObject(raw.QaContent)
  const qaQuestion = asText(qaRaw.Question)
  const qaAnswer = asText(qaRaw.Answer)
  const qaNote = asText(qaRaw.SuggestedModelingNote)
  return {
    WikiPageId: asText(raw.WikiPageId),
    KnowledgeBaseId: asText(raw.KnowledgeBaseId),
    ReleaseId: asText(raw.ReleaseId),
    Path: asText(raw.Path),
    Title: asText(raw.Title),
    Category: asText(raw.Category) || 'CONCEPT_NOTE',
    ...(domainId ? { DomainId: domainId } : {}),
    ...(asText(linkedRaw.TargetId)
      ? {
          LinkedObject: {
            TargetNamespace: asText(linkedRaw.TargetNamespace),
            TargetKind: asText(linkedRaw.TargetKind),
            TargetId: asText(linkedRaw.TargetId),
            ...(linkedTitle ? { TargetTitle: linkedTitle } : {}),
          },
        }
      : {}),
    ...(qaQuestion || qaAnswer || qaNote
      ? {
          QaContent: {
            ...(qaQuestion ? { Question: qaQuestion } : {}),
            ...(qaAnswer ? { Answer: qaAnswer } : {}),
            ...(qaNote ? { SuggestedModelingNote: qaNote } : {}),
          },
        }
      : {}),
    Markdown: asText(raw.Markdown),
    Sections: asObjects(raw.Sections).map((section) => {
      const updatedBy = asText(section.UpdatedBy)
      const updatedAt = asText(section.UpdatedAt)
      return {
        SectionKey: asText(section.SectionKey),
        Title: asText(section.Title),
        Content: asText(section.Content),
        ManagedBy: asText(section.ManagedBy),
        Trust: decodeTrust(section.Trust),
        DependentObjectIds: asArray(section.DependentObjectIds).map(asText).filter(Boolean),
        ...(updatedBy ? { UpdatedBy: updatedBy } : {}),
        ...(updatedAt ? { UpdatedAt: updatedAt } : {}),
      }
    }),
    Evidence: decodeEvidence(raw.Evidence),
    Revision: asText(raw.Revision),
    UpdatedAt: asText(raw.UpdatedAt),
  }
}

export async function getOntologyObject(params: {
  KnowledgeBaseName: string
  OntologyObjectId: string
  ReleaseId?: string
}): Promise<OntologyObject> {
  const response = await callAda('GetOntologyObject', params)
  const raw = asObject(response.OntologyObject)
  const domainId = asText(raw.DomainId)
  const description = asText(raw.Description)
  const body = asText(raw.Body)
  const optionalSpec = (key: string): Json | undefined => {
    const obj = asObject(raw[key])
    return Object.keys(obj).length > 0 ? obj : undefined
  }
  const entitySpec = optionalSpec('EntitySpec')
  const propertySpec = optionalSpec('PropertySpec')
  const relationshipSpec = optionalSpec('RelationshipSpec')
  const instanceSpec = optionalSpec('InstanceSpec')
  const bindingSpec = optionalSpec('BindingSpec')
  const ruleSpec = optionalSpec('RuleSpec')
  const actionSpec = optionalSpec('ActionSpec')
  return {
    OntologyObjectId: asText(raw.OntologyObjectId),
    KnowledgeBaseId: asText(raw.KnowledgeBaseId),
    ReleaseId: asText(raw.ReleaseId),
    Revision: asText(raw.Revision),
    Kind: asText(raw.Kind) || 'UNKNOWN',
    ...(domainId ? { DomainId: domainId } : {}),
    Slug: asText(raw.Slug),
    Title: asText(raw.Title),
    ...(description ? { Description: description } : {}),
    Tags: asArray(raw.Tags).map(asText).filter(Boolean),
    ...(body ? { Body: body } : {}),
    ...(entitySpec ? { EntitySpec: entitySpec } : {}),
    ...(propertySpec ? { PropertySpec: propertySpec } : {}),
    ...(relationshipSpec ? { RelationshipSpec: relationshipSpec } : {}),
    ...(instanceSpec ? { InstanceSpec: instanceSpec } : {}),
    ...(bindingSpec ? { BindingSpec: bindingSpec } : {}),
    ...(ruleSpec ? { RuleSpec: ruleSpec } : {}),
    ...(actionSpec ? { ActionSpec: actionSpec } : {}),
    ResolvedReferences: decodeRefs(raw.ResolvedReferences),
    Trust: decodeTrust(raw.Trust),
    Provenance: decodeProvenance(raw.Provenance),
    UpdatedAt: asText(raw.UpdatedAt),
  }
}

export async function getDataModelObject(params: {
  KnowledgeBaseName: string
  DataModelObjectId: string
  ReleaseId?: string
}): Promise<DataModelObject> {
  const response = await callAda('GetDataModelObject', params)
  const raw = asObject(response.DataModelObject)
  const domainId = asText(raw.DomainId)
  const description = asText(raw.Description)
  const body = asText(raw.Body)
  const optionalSpec = (key: string): Json | undefined => {
    const obj = asObject(raw[key])
    return Object.keys(obj).length > 0 ? obj : undefined
  }
  const businessProcessSpec = optionalSpec('BusinessProcessSpec')
  const dimensionSpec = optionalSpec('DimensionSpec')
  const measureSpec = optionalSpec('MeasureSpec')
  const atomicMetricSpec = optionalSpec('AtomicMetricSpec')
  const metricSpec = optionalSpec('MetricSpec')
  const odsTableSpec = optionalSpec('OdsTableSpec')
  const dimTableSpec = optionalSpec('DimTableSpec')
  const dwdTableSpec = optionalSpec('DwdTableSpec')
  const dwsTableSpec = optionalSpec('DwsTableSpec')
  return {
    DataModelObjectId: asText(raw.DataModelObjectId),
    KnowledgeBaseId: asText(raw.KnowledgeBaseId),
    ReleaseId: asText(raw.ReleaseId),
    Revision: asText(raw.Revision),
    Layer: asText(raw.Layer) || 'ANALYTICAL',
    Kind: asText(raw.Kind) || 'UNKNOWN',
    ...(domainId ? { DomainId: domainId } : {}),
    Slug: asText(raw.Slug),
    Title: asText(raw.Title),
    ...(description ? { Description: description } : {}),
    Tags: asArray(raw.Tags).map(asText).filter(Boolean),
    ...(body ? { Body: body } : {}),
    ...(businessProcessSpec ? { BusinessProcessSpec: businessProcessSpec } : {}),
    ...(dimensionSpec ? { DimensionSpec: dimensionSpec } : {}),
    ...(measureSpec ? { MeasureSpec: measureSpec } : {}),
    ...(atomicMetricSpec ? { AtomicMetricSpec: atomicMetricSpec } : {}),
    ...(metricSpec ? { MetricSpec: metricSpec } : {}),
    ...(odsTableSpec ? { OdsTableSpec: odsTableSpec } : {}),
    ...(dimTableSpec ? { DimTableSpec: dimTableSpec } : {}),
    ...(dwdTableSpec ? { DwdTableSpec: dwdTableSpec } : {}),
    ...(dwsTableSpec ? { DwsTableSpec: dwsTableSpec } : {}),
    ResolvedReferences: decodeRefs(raw.ResolvedReferences),
    Trust: decodeTrust(raw.Trust),
    Provenance: decodeProvenance(raw.Provenance),
    UpdatedAt: asText(raw.UpdatedAt),
  }
}

export async function getKnowledgeDocument(params: {
  KnowledgeBaseName: string
  DocumentId?: string
  Path?: string
  DocumentRevisionId?: string
}): Promise<KnowledgeDocument> {
  const response = await callAda('GetKnowledgeDocument', params)
  const raw = asObject(response.KnowledgeDocument)
  const downloadRaw = asObject(raw.Download)
  const downloadUrl = asText(downloadRaw.DownloadUrl)
  return {
    DocumentId: asText(raw.DocumentId),
    DocumentRevisionId: asText(raw.DocumentRevisionId),
    KnowledgeBaseId: asText(raw.KnowledgeBaseId),
    Path: asText(raw.Path),
    RevisionNumber: asOptionalNumber(raw.RevisionNumber) ?? 1,
    Status: asText(raw.Status) || 'ACTIVE',
    ContentType: asText(raw.ContentType),
    SizeBytes: asOptionalNumber(raw.SizeBytes) ?? 0,
    ...(downloadUrl
      ? {
          Download: {
            DownloadUrl: downloadUrl,
            FileName: asText(downloadRaw.FileName),
            ContentType: asText(downloadRaw.ContentType),
            SizeBytes: asOptionalNumber(downloadRaw.SizeBytes) ?? 0,
            ExpiresAt: asText(downloadRaw.ExpiresAt),
          },
        }
      : {}),
    CreatedAt: asText(raw.CreatedAt),
    UpdatedAt: asText(raw.UpdatedAt),
  }
}

// ---- Ada-aligned display helpers ----

export type TrustTone = 'certified' | 'confirmed' | 'batch' | 'warning' | 'neutral'

export interface TrustBadgeInfo {
  label: string
  tone: TrustTone
  detail: string
}

/** Matches Ada wiki-markdown-pane.tsx contentTrustToBadge priority order. */
export function trustBadgeInfo(trust: ContentTrust): TrustBadgeInfo {
  const verified = trust.VerifiedAt ? `（核验于 ${formatIsoTime(trust.VerifiedAt)}）` : ''
  if (trust.PendingRefresh === true) {
    return { label: '将更新', tone: 'warning', detail: '上游依赖已变更，等待下轮 Wiki 构建重写。' }
  }
  if (trust.VerificationLevel === 'CERTIFIED') {
    return { label: '已认证', tone: 'certified', detail: `来源：${originLabel(trust.Origin)} · 官方认证${verified}` }
  }
  if (trust.VerificationLevel === 'CONFIRMED') {
    return { label: '已确认', tone: 'confirmed', detail: `来源：${originLabel(trust.Origin)} · 人工逐项确认${verified}` }
  }
  if (trust.VerificationLevel === 'BATCH') {
    return { label: '批量确认', tone: 'batch', detail: `来源：${originLabel(trust.Origin)} · 批量确认${verified}` }
  }
  if (trust.Origin === 'HUMAN') {
    return { label: '人工编写', tone: 'confirmed', detail: '由人工直接编写，尚未标记核验级别。' }
  }
  if (trust.Origin === 'SYSTEM') {
    return { label: '系统事实', tone: 'neutral', detail: '来自系统元数据或语义定义的客观事实。' }
  }
  if (trust.Origin === 'ORIGINAL') {
    return { label: '原件', tone: 'neutral', detail: '来自用户上传的原始文档。' }
  }
  return { label: 'AI 生成', tone: 'neutral', detail: '由模型抽取或生成，尚未经人工核验。' }
}

function originLabel(origin: ContentOrigin): string {
  switch (origin) {
    case 'ORIGINAL': return '上传原件'
    case 'SYSTEM': return '系统事实'
    case 'HUMAN': return '人工编写'
    case 'AI': return 'AI 生成'
    default: return origin
  }
}

export interface AssetKindMeta {
  label: string
  tone: 'wiki' | 'document' | 'entity' | 'rule' | 'metric' | 'dimension' | 'table' | 'semantic' | 'unknown'
}

export function targetTypeMeta(targetType: string): AssetKindMeta {
  switch (targetType) {
    case 'WIKI': return { label: 'Wiki', tone: 'wiki' }
    case 'ONTOLOGY': return { label: '业务本体', tone: 'entity' }
    case 'DATA_MODEL': return { label: '数据模型', tone: 'metric' }
    case 'DOCUMENT': return { label: '业务文档', tone: 'document' }
    case 'SEMANTIC_MODEL': return { label: '语义片段', tone: 'semantic' }
    default: return { label: targetType, tone: 'unknown' }
  }
}

export function conceptKindMeta(kind: string): AssetKindMeta {
  switch (kind) {
    case 'ENTITY': return { label: '业务实体', tone: 'entity' }
    case 'PROPERTY': return { label: '属性', tone: 'entity' }
    case 'RELATIONSHIP': return { label: '关系', tone: 'entity' }
    case 'INSTANCE': return { label: '实例', tone: 'entity' }
    case 'BINDING': return { label: '数据映射', tone: 'entity' }
    case 'RULE': return { label: '业务规则', tone: 'rule' }
    case 'ACTION': return { label: '业务行动', tone: 'rule' }
    case 'BUSINESS_PROCESS': return { label: '业务过程', tone: 'dimension' }
    case 'DIMENSION': return { label: '维度', tone: 'dimension' }
    case 'MEASURE': return { label: '度量', tone: 'metric' }
    case 'ATOMIC_METRIC': return { label: '原子指标', tone: 'metric' }
    case 'MODIFIER': return { label: '修饰词', tone: 'semantic' }
    case 'TIME_PERIOD': return { label: '时间周期', tone: 'dimension' }
    case 'METRIC': return { label: '指标', tone: 'metric' }
    case 'ODS_TABLE': return { label: 'ODS 表', tone: 'table' }
    case 'DIM_TABLE': return { label: 'DIM 表', tone: 'table' }
    case 'DWD_TABLE': return { label: 'DWD 表', tone: 'table' }
    case 'DWS_TABLE': return { label: 'DWS 表', tone: 'table' }
    default: return { label: kind, tone: 'unknown' }
  }
}

export function wikiCategoryLabel(category: string): string {
  switch (category) {
    case 'CONCEPT_NOTE': return '概念说明'
    case 'GUIDE': return '指引文档'
    case 'QA_NOTE': return '问答沉淀'
    case 'OVERVIEW': return '总览'
    case 'SOURCE_NOTE': return '来源说明'
    default: return category
  }
}

export function visibilityLabel(visibility: string): string {
  switch (visibility) {
    case 'PRIVATE': return '个人'
    case 'TENANT': return '企业'
    case 'OFFICIAL': return '官方'
    default: return visibility
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatIsoTime(iso: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
