// Template gallery dialog for creating dashboards.
import { useState } from 'react'
import { errorText } from '../../lib/api.ts'
import { createDashboard } from '../../lib/dashboard.ts'
import { DASHBOARD_TEMPLATES, createTemplateSource, type DashboardTemplateMeta } from '../../lib/dashboard-model.ts'
import { Dialog, ErrorBanner, Field, Spinner } from '../ui.tsx'

export function DashboardTemplateDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (dashboardId: string) => void
}) {
  const [selected, setSelected] = useState<DashboardTemplateMeta>(DASHBOARD_TEMPLATES[0]!)
  const [title, setTitle] = useState('新建经营分析看板')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(): Promise<void> {
    const cleanTitle = title.trim()
    if (!cleanTitle || busy) return
    setBusy(true)
    setError('')
    try {
      const desc = description.trim() || selected.subtitle
      const created = await createDashboard({
        title: cleanTitle,
        description: desc,
        source: createTemplateSource(selected, cleanTitle, desc),
        commitMessage: `基于「${selected.title}」模板创建`,
      })
      onCreated(created.dashboard.dashboardId)
    } catch (reason) {
      setError(errorText(reason))
      setBusy(false)
    }
  }

  return (
    <Dialog title="新建仪表盘 · 选择主题模板" onClose={onClose} wide>
      <div className="dialog-body form">
        <div className="dash-template-grid" role="radiogroup" aria-label="主题模板">
          {DASHBOARD_TEMPLATES.map((tpl) => {
            const active = tpl.id === selected.id
            return (
              <button
                key={tpl.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`dash-template-card${active ? ' selected' : ''}`}
                onClick={() => setSelected(tpl)}
              >
                <div className="dash-template-preview" style={{ background: `var(${tpl.swatchBgVar})` }}>
                  {tpl.previewBars.map((h, i) => (
                    <span
                      key={i}
                      className="dash-template-bar"
                      style={{ height: `${h}%`, background: `var(${tpl.accentVar})` }}
                    />
                  ))}
                </div>
                <div className="dash-template-copy">
                  <strong>{tpl.title}</strong>
                  <span>{tpl.subtitle}</span>
                </div>
              </button>
            )
          })}
        </div>

        <Field label="仪表盘标题">
          <input className="input" value={title} maxLength={128} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="描述（可选）">
          <input className="input" value={description} placeholder={selected.subtitle} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {error && <ErrorBanner message={error} />}
      </div>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={onClose}>取消</button>
        <button type="button" className="button button-primary" disabled={busy || !title.trim()} onClick={() => void submit()}>
          {busy && <Spinner size="sm" />}创建并打开
        </button>
      </div>
    </Dialog>
  )
}
