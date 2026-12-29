// Skill detail modal dialog.
import { Download, Lock, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getSkill, type SkillDetail } from '../../lib/ada.ts'
import { errorText } from '../../lib/api.ts'
import { SKILL_CATEGORY_LABELS, resolveSkillCategory } from '../../lib/skill-category.ts'
import { OfficialBadge, OwnerBadge } from '../shared/ManagementShell.tsx'
import { Dialog, ErrorBanner, MarkdownText, Spinner } from '../ui.tsx'
import { SkillIconTile } from './SkillIconTile.tsx'

const VISIBILITY_LABELS: Readonly<Record<string, string>> = {
  user: '仅自己可见',
  tenant: '租户内可见',
  system: '平台官方',
}

export function SkillDetailDialog({
  name,
  onClose,
  onEdit,
  onDelete,
}: {
  name: string
  onClose: () => void
  onEdit: (skill: SkillDetail) => void
  onDelete: (skill: SkillDetail) => void
}) {
  const [skill, setSkill] = useState<SkillDetail>()
  const [error, setError] = useState('')

  useEffect(() => {
    getSkill(name).then(setSkill).catch((reason: unknown) => setError(errorText(reason)))
  }, [name])

  const category = skill ? resolveSkillCategory(skill) : 'other'

  return (
    <Dialog title={skill?.displayName || name} onClose={onClose} wide>
      <div className="dialog-body">
        {error && <ErrorBanner message={error} />}
        {!skill && !error && <div className="page-loading"><Spinner /></div>}
        {skill && (
          <>
            <div className="aw-skill-detail-head">
              <SkillIconTile category={category} />
              <div className="aw-skill-detail-titles">
                <div className="aw-skill-detail-name-row">
                  <h3 className="aw-skill-detail-name">{skill.displayName || skill.name}</h3>
                  {skill.official ? <OfficialBadge /> : <OwnerBadge label={VISIBILITY_LABELS[skill.visibility] ?? skill.visibility} />}
                </div>
                <span className="aw-skill-detail-sub">{skill.name}</span>
              </div>
            </div>

            {skill.official && (
              <div className="banner banner-info">
                <Lock size={14} />
                <span>官方预置技能为只读状态，可在智能体详情页直接挂载使用。</span>
              </div>
            )}

            <div className="aw-skill-meta-row">
              <span className="aw-meta-pill">分类：{SKILL_CATEGORY_LABELS[category]}</span>
              <span className="aw-meta-pill">版本：{skill.version || 'v1.0'}</span>
              {skill.status && <span className="aw-meta-pill">状态：{skill.status}</span>}
              <span className="aw-meta-pill">可见性：{VISIBILITY_LABELS[skill.visibility] ?? skill.visibility}</span>
            </div>

            {skill.description && <p className="dialog-message">{skill.description}</p>}

            {skill.skillMd ? (
              <div className="skill-body"><MarkdownText text={skill.skillMd} /></div>
            ) : (
              <p className="muted">这个技能的内容保存在 Bundle 中。</p>
            )}
          </>
        )}
      </div>
      <div className="dialog-actions">
        {skill?.canDelete && (
          <button type="button" className="button button-danger-quiet" onClick={() => onDelete(skill)}>
            <Trash2 size={14} />删除
          </button>
        )}
        <span className="spacer" />
        {skill?.downloadUrl && (
          <a className="button" href={skill.downloadUrl} target="_blank" rel="noopener noreferrer">
            <Download size={14} />下载 Bundle
          </a>
        )}
        {skill?.canModify && (
          <button type="button" className="button button-primary" onClick={() => onEdit(skill)}>
            <Pencil size={14} />编辑
          </button>
        )}
      </div>
    </Dialog>
  )
}
