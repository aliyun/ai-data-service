// Semantic Lucide icon tile replacing external CDN skill icons (CSP img-src 'self' data: compliant).
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Code2,
  FileSpreadsheet,
  Layers,
  Sparkles,
  Workflow,
} from 'lucide-react'
import { resolveSkillTileTone, type SkillCategoryGroupKey } from '../../lib/skill-category.ts'

export function SkillIconTile({ category }: { category: SkillCategoryGroupKey }) {
  const tone = resolveSkillTileTone(category)
  let Icon = Sparkles
  switch (category) {
    case 'collaboration': Icon = Workflow; break
    case 'dataInsight': Icon = BarChart3; break
    case 'report': Icon = FileSpreadsheet; break
    case 'knowledge': Icon = BookOpen; break
    case 'ops': Icon = Activity; break
    case 'development': Icon = Code2; break
    case 'resource': Icon = Boxes; break
    case 'notification': Icon = Bell; break
    case 'platform': Icon = Layers; break
    default: Icon = Sparkles
  }
  return (
    <span className={`aw-skill-tile aw-skill-tile-${tone}`} aria-hidden="true">
      <Icon size={18} />
    </span>
  )
}
