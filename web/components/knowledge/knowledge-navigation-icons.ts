// Icon mapping for knowledge concept kinds.
import {
  ArrowLeftRight,
  Axis3d,
  BookOpen,
  Box,
  Boxes,
  ChartNoAxesCombined,
  CirclePlay,
  Database,
  FileText,
  Filter,
  Folder,
  House,
  Link2,
  Network,
  ShieldCheck,
  Sigma,
  SquareStack,
  Tag,
  Workflow,
  CalendarRange,
  type LucideIcon,
} from 'lucide-react'
import { normalizeOkfKind } from './concept-kind-style.tsx'

export const KNOWLEDGE_WORKSPACE_NAV_ICONS = {
  overview: House,
  wiki: BookOpen,
  documents: FileText,
  semantic: Network,
  entities: Boxes,
  rules: ShieldCheck,
  actions: CirclePlay,
  metrics: ChartNoAxesCombined,
  physical: Database,
} as const satisfies Readonly<Record<string, LucideIcon>>

export const ONTOLOGY_KIND_ICONS: Readonly<Record<string, LucideIcon>> = {
  entity: Box,
  property: Tag,
  relationship: Link2,
  instance: SquareStack,
  binding: ArrowLeftRight,
  rule: ShieldCheck,
  action: CirclePlay,
}

export const KNOWLEDGE_CONCEPT_KIND_ICONS: ReadonlyMap<string, LucideIcon> = new Map<string, LucideIcon>([
  ['entity', Box],
  ['property', Tag],
  ['relationship', Link2],
  ['instance', SquareStack],
  ['binding', ArrowLeftRight],
  ['rule', ShieldCheck],
  ['action', CirclePlay],
  ['domain', Folder],
  ['business_process', Workflow],
  ['dimension', Axis3d],
  ['measure', Sigma],
  ['atomic_metric', ChartNoAxesCombined],
  ['metric', ChartNoAxesCombined],
  ['modifier', Filter],
  ['time_period', CalendarRange],
  ['ods_table', Database],
  ['dim_table', Database],
  ['dwd_table', Database],
  ['dws_table', Database],
  ['wiki', BookOpen],
  ['wiki_page', BookOpen],
  ['document', FileText],
  ['source_document', FileText],
  ['semantic_model', Network],
])

export function conceptIconForKind(kind: string): LucideIcon {
  return KNOWLEDGE_CONCEPT_KIND_ICONS.get(normalizeOkfKind(kind)) ?? Boxes
}
