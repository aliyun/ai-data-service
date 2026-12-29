// Full-page Agent Detail & Editor view.
import {
  ArrowLeft,
  BookOpen,
  Info,
  Lock,
  MessageSquare,
  Save,
  Sparkles,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createAgent,
  deleteAgent,
  getAgent,
  listSkills,
  updateAgent,
  type AgentDetail,
  type AgentInput,
  type SkillSummary,
} from '../../lib/ada.ts'
import { errorText } from '../../lib/api.ts'
import { listAllKnowledgeBases, visibilityLabel, type KnowledgeBaseSummary } from '../../lib/knowledge.ts'
import { navigate } from '../../lib/route.ts'
import { ConfirmDialog, ErrorBanner, Field, Spinner, splitNames } from '../ui.tsx'
import { AgentDetailHero, type AgentHeroResourceItem, type AgentHeroStat } from './AgentDetailHero.tsx'

type SectionKey = 'identity' | 'prompt' | 'tools' | 'skills' | 'knowledgeBase'

const VISIBILITY_LABELS: Readonly<Record<string, string>> = {
  user: '仅自己可见',
  tenant: '租户内可见',
  system: '平台官方',
}

export function AgentDetailPage({
  agentName,
  mode,
  onChanged,
}: {
  agentName?: string
  mode: 'new' | 'detail'
  onChanged: () => Promise<void>
}) {
  const isNew = mode === 'new'
  const [current, setCurrent] = useState<AgentDetail | null>(null)
  const [loading, setLoading] = useState(!isNew)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [savedNotice, setSavedNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [activeSection, setActiveSection] = useState<SectionKey>('identity')

  const [name, setName] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [description, setDescription] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [visibility, setVisibility] = useState('user')
  const [skills, setSkills] = useState<string[]>([])
  const [mcpServers, setMcpServers] = useState('')
  const [connectors, setConnectors] = useState('')
  const [knowledgeBase, setKnowledgeBase] = useState('')

  const [skillCatalog, setSkillCatalog] = useState<SkillSummary[]>([])
  const [kbCatalog, setKbCatalog] = useState<KnowledgeBaseSummary[] | null>(null)
  const sectionRefs = useRef<Partial<Record<SectionKey, HTMLElement | null>>>({})

  useEffect(() => {
    listSkills().then(setSkillCatalog).catch(() => undefined)
    listAllKnowledgeBases().then(setKbCatalog).catch(() => setKbCatalog(null))
  }, [])

  useEffect(() => {
    if (isNew || !agentName) {
      setCurrent(null)
      setLoading(false)
      setName('')
      setDisplayName('')
      setDescription('')
      setSystemPrompt('')
      setVisibility('user')
      setSkills([])
      setMcpServers('ada-official')
      setConnectors('')
      setKnowledgeBase('')
      return
    }
    let live = true
    setLoading(true)
    setLoadError('')
    getAgent(agentName)
      .then((agent) => {
        if (!live) return
        setCurrent(agent)
        setName(agent.name)
        setDisplayName(agent.displayName)
        setDescription(agent.description)
        setSystemPrompt(agent.systemPrompt)
        setVisibility(agent.visibility)
        setSkills(agent.skills)
        setMcpServers(agent.mcpServers.join(', '))
        setConnectors(agent.connectors.join(', '))
        setKnowledgeBase(agent.knowledgeBase)
      })
      .catch((reason: unknown) => {
        if (live) setLoadError(errorText(reason))
      })
      .finally(() => {
        if (live) setLoading(false)
      })
    return () => {
      live = false
    }
  }, [agentName, isNew])

  const readOnly = !isNew && Boolean(current && (current.official || !current.canModify))
  const parsedMcp = useMemo(() => splitNames(mcpServers), [mcpServers])
  const parsedConn = useMemo(() => splitNames(connectors), [connectors])
  const nameValid = /^[A-Za-z0-9_-]{1,128}$/.test(name.trim())

  function scrollTo(section: SectionKey): void {
    setActiveSection(section)
    sectionRefs.current[section]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const heroStats: AgentHeroStat[] = [
    { key: 'skills', label: '技能', count: skills.length, onActivate: () => scrollTo('skills') },
    { key: 'mcp', label: 'MCP', count: parsedMcp.length, onActivate: () => scrollTo('tools') },
    { key: 'connectors', label: '连接器', count: parsedConn.length, onActivate: () => scrollTo('tools') },
    { key: 'kb', label: '知识库', count: knowledgeBase.trim() ? 1 : 0, onActivate: () => scrollTo('knowledgeBase') },
  ]

  const heroResources: AgentHeroResourceItem[] = [
    ...skills.map((s) => ({ kind: 'skills' as const, name: s })),
    ...parsedMcp.map((m) => ({ kind: 'mcp' as const, name: m })),
    ...parsedConn.map((c) => ({ kind: 'connectors' as const, name: c })),
    ...(knowledgeBase.trim() ? [{ kind: 'knowledgeBase' as const, name: knowledgeBase.trim() }] : []),
  ]

  const skillOptions = [...new Set([...skillCatalog.map((s) => s.name), ...skills])]

  async function save(): Promise<void> {
    if (readOnly || !nameValid) return
    setSaving(true)
    setSaveError('')
    setSavedNotice('')
    const input: AgentInput = {
      displayName: displayName.trim(),
      description: description.trim(),
      systemPrompt,
      visibility,
      skills,
      mcpServers: parsedMcp,
      connectors: parsedConn,
      knowledgeBase: knowledgeBase.trim(),
    }
    try {
      if (isNew) {
        const cleanName = name.trim()
        await createAgent(cleanName, input)
        await onChanged()
        navigate({ name: 'agents', agent: cleanName })
      } else if (current) {
        await updateAgent(current, input)
        const refreshed = await getAgent(current.name)
        setCurrent(refreshed)
        setSavedNotice('已保存智能体配置。')
        await onChanged()
      }
    } catch (reason) {
      setSaveError(errorText(reason))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="page"><div className="page-loading"><Spinner /></div></div>
  if (loadError) {
    return (
      <div className="page">
        <div className="aw-agent-page-bar">
          <button type="button" className="button button-small" onClick={() => navigate({ name: 'agents' })}>
            <ArrowLeft size={14} />返回列表
          </button>
        </div>
        <ErrorBanner message={loadError} />
      </div>
    )
  }

  const sections: { key: SectionKey; label: string; icon: typeof Info }[] = [
    { key: 'identity', label: '基本信息', icon: Info },
    { key: 'prompt', label: '系统提示词', icon: Terminal },
    { key: 'tools', label: '工具与连接器', icon: Wrench },
    { key: 'skills', label: '技能', icon: Sparkles },
    { key: 'knowledgeBase', label: '知识库', icon: BookOpen },
  ]

  return (
    <div className="page">
      <div className="aw-agent-page-bar">
        <button type="button" className="button button-small" onClick={() => navigate({ name: 'agents' })}>
          <ArrowLeft size={14} />返回智能体列表
        </button>
        <div className="aw-agent-page-actions">
          {!isNew && current?.canDelete && (
            <button type="button" className="button button-small button-danger-quiet" onClick={() => setDeleting(true)}>
              <Trash2 size={14} />删除
            </button>
          )}
          {!isNew && (
            <button type="button" className="button button-small" onClick={() => navigate({ name: 'chat', agent: name })}>
              <MessageSquare size={14} />发起对话
            </button>
          )}
          {!readOnly && (
            <button type="button" className="button button-small button-primary" disabled={saving || !nameValid} onClick={() => void save()}>
              {saving ? <Spinner size="sm" /> : <Save size={14} />}
              {isNew ? '创建智能体' : '保存变更'}
            </button>
          )}
        </div>
      </div>

      <AgentDetailHero
        name={name}
        displayName={displayName}
        description={description}
        official={Boolean(current?.official)}
        visibilityLabel={VISIBILITY_LABELS[visibility] ?? visibility}
        stats={heroStats}
        resources={heroResources}
        suggestedQuestions={current?.suggestedQuestions ?? (isNew ? [] : ['总结核心指标表现', '排查近期异常波动'])}
      />

      {readOnly && (
        <div className="banner banner-info" style={{ marginBottom: 16 }}>
          <Lock size={15} />
          <span>{current?.official ? '官方预置智能体为只读状态，可直接发起对话体验。' : '当前账号对此智能体仅具有只读权限。'}</span>
        </div>
      )}
      {saveError && <div style={{ marginBottom: 16 }}><ErrorBanner message={saveError} /></div>}
      {savedNotice && <div className="banner banner-success" role="status" style={{ marginBottom: 16 }}>{savedNotice}</div>}

      <div className="aw-agent-editor-layout">
        <nav className="aw-agent-section-nav" aria-label="配置分区">
          {sections.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              className={`aw-agent-section-link${activeSection === key ? ' active' : ''}`}
              onClick={() => scrollTo(key)}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>

        <div className="aw-agent-sections">
          <section
            className="aw-agent-section-card"
            ref={(el) => { sectionRefs.current.identity = el }}
          >
            <div className="aw-agent-section-head">
              <h2><Info size={16} />基本信息</h2>
            </div>
            <Field label="资源名称" hint="创建后不可修改。仅支持英文字母、数字、下划线和连字符。">
              <input className="input" placeholder="例如：sales-analyst-agent" value={name} disabled={!isNew || readOnly} maxLength={128} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="展示名称">
              <input className="input" placeholder="例如：销售归因分析助手" value={displayName} disabled={readOnly} onChange={(e) => setDisplayName(e.target.value)} />
            </Field>
            <Field label="描述">
              <input className="input" placeholder="简要说明该智能体擅长的业务任务" value={description} disabled={readOnly} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <Field label="可见范围">
              <select className="input" value={visibility} disabled={readOnly} onChange={(e) => setVisibility(e.target.value)}>
                {visibility === 'system' && <option value="system">平台官方</option>}
                <option value="user">仅自己可见</option>
                <option value="tenant">租户内可见</option>
              </select>
            </Field>
          </section>

          <section
            className="aw-agent-section-card"
            ref={(el) => { sectionRefs.current.prompt = el }}
          >
            <div className="aw-agent-section-head">
              <h2><Terminal size={16} />系统提示词</h2>
            </div>
            {readOnly ? (
              <pre className="prompt-preview">{systemPrompt || '未配置系统提示词'}</pre>
            ) : (
              <textarea className="input textarea" rows={7} placeholder="描述智能体的角色设定、分析口径与输出规范…" value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} />
            )}
          </section>

          <section
            className="aw-agent-section-card"
            ref={(el) => { sectionRefs.current.tools = el }}
          >
            <div className="aw-agent-section-head">
              <h2><Wrench size={16} />工具与连接器</h2>
            </div>
            <Field label="MCP Server" hint="多个用逗号分隔；保存时会保留已有项的扩展字段。">
              <input className="input" placeholder="例如：ada-official" value={mcpServers} disabled={readOnly} onChange={(e) => setMcpServers(e.target.value)} />
            </Field>
            <Field label="Connector" hint="填写可用的数据连接器名称，多个用逗号分隔。">
              <input className="input" placeholder="例如：conn_holo_trade" value={connectors} disabled={readOnly} onChange={(e) => setConnectors(e.target.value)} />
            </Field>
          </section>

          <section
            className="aw-agent-section-card"
            ref={(el) => { sectionRefs.current.skills = el }}
          >
            <div className="aw-agent-section-head">
              <h2><Sparkles size={16} />技能 ({skills.length})</h2>
            </div>
            <div className="checkbox-grid">
              {skillOptions.map((skill) => (
                <label key={skill} className="checkbox">
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={skills.includes(skill)}
                    onChange={(event) => setSkills(event.target.checked ? [...skills, skill] : skills.filter((item) => item !== skill))}
                  />
                  <span>{skill}</span>
                </label>
              ))}
              {skillOptions.length === 0 && <span className="muted">暂无可用技能</span>}
            </div>
          </section>

          <section
            className="aw-agent-section-card"
            ref={(el) => { sectionRefs.current.knowledgeBase = el }}
          >
            <div className="aw-agent-section-head">
              <h2><BookOpen size={16} />知识库</h2>
              {knowledgeBase.trim() && (
                <button
                  type="button"
                  className="kb-link-inline"
                  onClick={() => navigate({ name: 'knowledge', kb: knowledgeBase.trim() })}
                >
                  打开知识库 {knowledgeBase.trim()}
                </button>
              )}
            </div>
            {readOnly ? (
              <p className={knowledgeBase ? '' : 'muted'}>{knowledgeBase || '未绑定知识库'}</p>
            ) : kbCatalog ? (
              <Field label="绑定知识库" hint="每个智能体最多绑定一个知识库。">
                <select className="input" value={knowledgeBase} onChange={(e) => setKnowledgeBase(e.target.value)}>
                  <option value="">不绑定知识库</option>
                  {knowledgeBase && !kbCatalog.some((kb) => kb.Name === knowledgeBase) && (
                    <option value={knowledgeBase}>{knowledgeBase}（当前已绑定）</option>
                  )}
                  {kbCatalog.map((kb) => (
                    <option key={kb.Name} value={kb.Name}>
                      {kb.DisplayName || kb.Name}（{kb.Name} · {visibilityLabel(kb.Visibility)}）
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field label="绑定知识库" hint="每个智能体最多绑定一个知识库。">
                <input className="input" value={knowledgeBase} onChange={(e) => setKnowledgeBase(e.target.value)} />
              </Field>
            )}
          </section>
        </div>
      </div>

      {deleting && current && (
        <ConfirmDialog
          title="删除智能体"
          message={`确定删除“${current.displayName || current.name}”吗？删除后它不能再被查询、更新或运行。`}
          confirmLabel="删除"
          onCancel={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteAgent(current.name)
            await onChanged()
            navigate({ name: 'agents' })
          }}
        />
      )}
    </div>
  )
}
