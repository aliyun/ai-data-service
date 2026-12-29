// Ada-styled Skills catalog view with category-grouped cards.
import { Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ManagementShell, OfficialBadge, OwnerBadge } from '../components/shared/ManagementShell.tsx'
import { SkillDetailDialog } from '../components/skills/SkillDetailDialog.tsx'
import { SkillIconTile } from '../components/skills/SkillIconTile.tsx'
import { ConfirmDialog, Dialog, ErrorBanner, Field, Spinner } from '../components/ui.tsx'
import {
  createSkill,
  deleteSkill,
  listSkills,
  updateSkill,
  type SkillDetail,
  type SkillSource,
  type SkillSummary,
} from '../lib/ada.ts'
import { errorText } from '../lib/api.ts'
import { buildSkillCategoryGroups, resolveSkillCategory } from '../lib/skill-category.ts'

type Tab = 'all' | 'custom' | 'official'

export function SkillsView() {
  const [skills, setSkills] = useState<SkillSummary[]>()
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [query, setQuery] = useState('')
  const [viewing, setViewing] = useState<string>()
  const [editing, setEditing] = useState<SkillDetail | 'new'>()
  const [removing, setRemoving] = useState<SkillDetail>()

  const refresh = useCallback(async () => {
    try {
      setSkills(await listSkills())
      setError('')
    } catch (reason) {
      setError(errorText(reason))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const counts = useMemo(() => {
    const list = skills ?? []
    const official = list.filter((s) => s.official).length
    return { all: list.length, official, custom: list.length - official }
  }, [skills])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase()
    return (skills ?? []).filter((skill) => {
      if (tab === 'official' && !skill.official) return false
      if (tab === 'custom' && skill.official) return false
      if (!keyword) return true
      return `${skill.name} ${skill.displayName ?? ''} ${skill.description}`.toLocaleLowerCase().includes(keyword)
    })
  }, [skills, tab, query])

  const groups = useMemo(() => buildSkillCategoryGroups(filtered), [filtered])

  return (
    <ManagementShell<Tab>
      title="技能"
      subtitle="按业务领域浏览并管理可复用的技能包，支持 Markdown 与 ZIP 两种来源"
      tabs={[
        { value: 'all', label: '全部', count: counts.all },
        { value: 'custom', label: '我的', count: counts.custom },
        { value: 'official', label: '官方', count: counts.official },
      ]}
      tabValue={tab}
      onTabChange={setTab}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="搜索技能名称或描述"
      rightActions={
        <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
          <Plus size={16} />新建技能
        </button>
      }
    >
      {error && <ErrorBanner message={error} />}
      {!skills && !error && <div className="page-loading"><Spinner /></div>}
      {skills && groups.length === 0 && <div className="empty">没有符合条件的技能</div>}

      <div className="aw-skill-groups">
        {groups.map((group) => (
          <section key={group.key} className="aw-skill-group">
            <div className="aw-skill-group-head">
              <h2>{group.label}</h2>
              <span className="aw-skill-group-count">{group.skills.length}</span>
            </div>
            <div className="aw-skill-grid">
              {group.skills.map((skill) => {
                const category = resolveSkillCategory(skill)
                return (
                  <button
                    key={skill.name}
                    type="button"
                    className="aw-resource-card"
                    onClick={() => setViewing(skill.name)}
                  >
                    <SkillIconTile category={category} />
                    <span className="aw-resource-card-body">
                      <span className="aw-resource-card-top">
                        <span className="aw-resource-card-title">{skill.displayName || skill.name}</span>
                        {skill.official ? <OfficialBadge /> : <OwnerBadge label={skill.visibility === 'tenant' ? '共享' : '私有'} />}
                      </span>
                      <span className="aw-resource-card-meta">
                        {skill.name} · {skill.version || 'v1.0'}
                      </span>
                      <span className="aw-resource-card-desc">{skill.description || '暂无描述'}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      {viewing && (
        <SkillDetailDialog
          name={viewing}
          onClose={() => setViewing(undefined)}
          onEdit={(skill) => {
            setViewing(undefined)
            setEditing(skill)
          }}
          onDelete={(skill) => {
            setViewing(undefined)
            setRemoving(skill)
          }}
        />
      )}
      {editing && (
        <SkillEditor
          {...(editing === 'new' ? {} : { current: editing })}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined)
            void refresh()
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="删除技能"
          message={`确定删除“${removing.displayName || removing.name}”吗？删除后不能恢复，但可以重新创建同名技能。`}
          confirmLabel="删除"
          onCancel={() => setRemoving(undefined)}
          onConfirm={async () => {
            await deleteSkill(removing.name)
            setRemoving(undefined)
            await refresh()
          }}
        />
      )}
    </ManagementShell>
  )
}

type SourceKind = 'skillMd' | 'bundleUrl'

function SkillEditor({ current, onClose, onSaved }: { current?: SkillDetail; onClose: () => void; onSaved: () => void }) {
  const isBundle = Boolean(current && !current.skillMd)
  const [name, setName] = useState(current?.name ?? '')
  const [description, setDescription] = useState(current?.description ?? '')
  const [visibility, setVisibility] = useState(current?.visibility ?? 'user')
  const [kind, setKind] = useState<SourceKind>(isBundle ? 'bundleUrl' : 'skillMd')
  const [skillMd, setSkillMd] = useState(current?.skillMd ?? '')
  const [bundleUrl, setBundleUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const nameValid = /^[A-Za-z0-9_-]{1,64}$/.test(name)
  const bundleValid = /^https:\/\/\S+$/.test(bundleUrl.trim())
  const source: SkillSource | undefined =
    kind === 'skillMd'
      ? skillMd.trim() && skillMd !== current?.skillMd ? { skillMd } : undefined
      : bundleValid ? { bundleUrl: bundleUrl.trim() } : undefined
  const canSave = nameValid && Boolean(description.trim()) && (current ? kind === 'skillMd' ? Boolean(skillMd.trim()) || isBundle : !bundleUrl.trim() || bundleValid : Boolean(source))

  async function save(): Promise<void> {
    setBusy(true)
    setError('')
    try {
      if (current) {
        await updateSkill(current.name, {
          ...(description !== current.description ? { description } : {}),
          ...(visibility !== current.visibility ? { visibility } : {}),
          ...(source ? { source, extraMetadata: current.extraMetadata } : {}),
        })
      } else if (source) {
        await createSkill({ name, description, visibility, source })
      }
      onSaved()
    } catch (reason) {
      setError(errorText(reason))
      setBusy(false)
    }
  }

  return (
    <Dialog title={current ? `编辑 ${current.displayName || current.name}` : '新建技能'} onClose={onClose} wide>
      <div className="dialog-body form">
        <Field label="名称" hint="创建后不可修改。只能使用英文字母、数字、下划线和连字符，最多 64 个字符。">
          <input className="input" value={name} disabled={Boolean(current)} maxLength={64} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="描述"><input className="input" value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
        <div className="field" role="radiogroup" aria-label="内容来源">
          <span className="field-label">内容来源</span>
          <div className="segmented segmented-inline">
            <button type="button" role="radio" aria-checked={kind === 'skillMd'} className={kind === 'skillMd' ? 'selected' : ''} onClick={() => setKind('skillMd')}>Markdown</button>
            <button type="button" role="radio" aria-checked={kind === 'bundleUrl'} className={kind === 'bundleUrl' ? 'selected' : ''} onClick={() => setKind('bundleUrl')}>ZIP 链接</button>
          </div>
        </div>
        {kind === 'skillMd' ? (
          <Field label="Skill 正文" hint="直接填写 Markdown 正文，无需 YAML 头部。">
            <textarea className="input textarea textarea-code" rows={10} value={skillMd} onChange={(event) => setSkillMd(event.target.value)} />
          </Field>
        ) : (
          <Field label="ZIP 直链" hint={current ? '留空表示不更换内容。仅支持公网 HTTPS 直链，不跟随跳转，大小不超过 10 MiB。' : '仅支持公网 HTTPS 直链，不跟随跳转，大小不超过 10 MiB。'}>
            <input className="input" value={bundleUrl} placeholder="https://example.com/skill.zip" onChange={(event) => setBundleUrl(event.target.value)} />
          </Field>
        )}
        <Field label="可见范围">
          <select className="input" value={visibility} onChange={(event) => setVisibility(event.target.value)}>
            <option value="user">仅自己可见</option>
            <option value="tenant">租户内可见</option>
          </select>
        </Field>
        {error && <ErrorBanner message={error} />}
      </div>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={onClose}>取消</button>
        <button type="button" className="button button-primary" disabled={busy || !canSave} onClick={() => void save()}>
          {busy && <Spinner size="sm" />}保存
        </button>
      </div>
    </Dialog>
  )
}
