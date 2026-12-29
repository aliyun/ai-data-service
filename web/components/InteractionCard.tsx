// Ada inline permission confirmation bar and step-by-step multi-question card.
import { ChevronDown, ShieldAlert, X } from 'lucide-react'
import { useState } from 'react'
import type { ReplyInput } from '../lib/session-controller.ts'
import type { Interaction, Question } from '../lib/session-state.ts'
import { Spinner } from './ui.tsx'

function isAllowOnce(kind: string): boolean {
  return kind === 'allow_once'
}

function isPersistentAllow(kind: string): boolean {
  return kind.startsWith('allow') && !isAllowOnce(kind)
}

function MultiQuestionStepper({
  interaction,
  queuePosition,
  queueTotal,
  onReply,
}: {
  interaction: Interaction
  queuePosition: number
  queueTotal: number
  onReply: (reply: ReplyInput) => Promise<void>
}) {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string[]>>({})
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const questions = interaction.questions
  const current = questions[step] as Question
  const total = questions.length
  const selected = answers[current.key] ?? []
  const custom = customInputs[current.key] ?? ''

  function updateAnswer(question: Question, nextSelected: string[], nextCustom: string): void {
    const trimmed = nextCustom.trim()
    const merged = question.multiSelect
      ? [...nextSelected, ...(trimmed ? [trimmed] : [])]
      : trimmed
        ? [trimmed]
        : nextSelected
    setAnswers((prev) => ({ ...prev, [question.key]: merged }))
  }

  function toggleOption(optionLabel: string): void {
    const known = current.options.map((o) => o.label)
    const pureSelected = selected.filter((v) => known.includes(v))
    if (current.multiSelect) {
      const next = pureSelected.includes(optionLabel)
        ? pureSelected.filter((v) => v !== optionLabel)
        : [...pureSelected, optionLabel]
      updateAnswer(current, next, custom)
    } else {
      setCustomInputs((prev) => ({ ...prev, [current.key]: '' }))
      updateAnswer(current, [optionLabel], '')
    }
  }

  const allAnswered = questions.every((q) => (answers[q.key]?.length ?? 0) > 0)
  const isLast = step === total - 1

  async function submit(outcome: ReplyInput['outcome']): Promise<void> {
    setBusy(true)
    try {
      const encoded: Record<string, string> = {}
      for (const q of questions) {
        const vals = answers[q.key]
        if (vals?.length) encoded[q.key] = vals.join(', ')
      }
      await onReply({
        requestId: interaction.requestId,
        outcome,
        ...(outcome.outcome === 'selected' ? { answers: encoded } : {}),
      })
    } finally {
      setBusy(false)
    }
  }

  const allowOpt = interaction.options.find((o) => isAllowOnce(o.kind)) ?? interaction.options[0]

  return (
    <section className="aw-questionnaire" aria-label="需要你回答">
      <div className="aw-q-head">
        <span className="aw-q-progress">问题 {step + 1} / {total}</span>
        {queueTotal > 1 && <span className="aw-perm-queue-badge">{queuePosition} / {queueTotal}</span>}
      </div>

      <h3 className="aw-q-title">{current.question}</h3>
      <p className="aw-q-subtitle">
        {current.header ? `${current.header} · ` : ''}
        {current.multiSelect ? '可多选' : '单选'}
      </p>

      <div className="aw-q-choices">
        {current.options.map((opt) => {
          const isChecked = selected.includes(opt.label)
          return (
            <label key={opt.label} className={`aw-q-choice${isChecked ? ' selected' : ''}`}>
              <input
                type={current.multiSelect ? 'checkbox' : 'radio'}
                name={current.key}
                checked={isChecked}
                onChange={() => toggleOption(opt.label)}
              />
              <span>
                <span className="question-label">{opt.label}</span>
                {opt.description && <span className="question-description">{opt.description}</span>}
              </span>
            </label>
          )
        })}
        <input
          className="input"
          placeholder={current.options.length > 0 ? '或输入其他回答…' : '请输入回答…'}
          aria-label={`${current.question}：其他回答`}
          value={custom}
          onChange={(event) => {
            const val = event.target.value
            setCustomInputs((prev) => ({ ...prev, [current.key]: val }))
            const known = current.options.map((o) => o.label)
            const pureSelected = current.multiSelect ? selected.filter((v) => known.includes(v)) : []
            updateAnswer(current, pureSelected, val)
          }}
        />
      </div>

      <div className="aw-q-actions">
        <div>
          {step > 0 && (
            <button type="button" className="button button-small" disabled={busy} onClick={() => setStep((s) => s - 1)}>
              上一题
            </button>
          )}
        </div>
        <div className="aw-q-actions-right">
          {busy && <Spinner size="sm" />}
          <button type="button" className="button button-small" disabled={busy} onClick={() => void submit({ outcome: 'cancelled' })}>
            忽略
          </button>
          {!isLast ? (
            <button type="button" className="button button-small button-primary" disabled={busy} onClick={() => setStep((s) => s + 1)}>
              下一题
            </button>
          ) : (
            <button
              type="button"
              className="button button-small button-primary"
              disabled={busy || !allAnswered || !allowOpt}
              onClick={() => allowOpt && void submit({ outcome: 'selected', optionId: allowOpt.optionId })}
            >
              {allowOpt?.name || '提交回答'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

export function InteractionCard({
  interaction,
  onReply,
  queuePosition = 1,
  queueTotal = 1,
}: {
  interaction: Interaction
  onReply: (reply: ReplyInput) => Promise<void>
  queuePosition?: number
  queueTotal?: number
}) {
  const [detailOpen, setDetailOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  if (interaction.questions.length > 0) {
    return (
      <MultiQuestionStepper
        interaction={interaction}
        queuePosition={queuePosition}
        queueTotal={queueTotal}
        onReply={onReply}
      />
    )
  }

  const persistent = interaction.options.filter((opt) => isPersistentAllow(opt.kind))
  const allowOptions = interaction.options.filter((opt) => opt.kind.startsWith('allow'))
  const rejectOptions = interaction.options.filter((opt) => !opt.kind.startsWith('allow'))
  const hasDetail = interaction.rawInput !== undefined

  async function submit(outcome: ReplyInput['outcome']): Promise<void> {
    setBusy(true)
    try {
      await onReply({ requestId: interaction.requestId, outcome })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="aw-perm-wrap" aria-label="需要你确认">
      <div className="aw-perm-item">
        <span className="aw-perm-media" aria-hidden="true"><ShieldAlert size={17} /></span>
        <div className="aw-perm-content">
          <div className="aw-perm-title">
            <span>操作权限确认</span>
            {queueTotal > 1 && <span className="aw-perm-queue-badge">{queuePosition} / {queueTotal}</span>}
          </div>
          {interaction.title && <div className="aw-perm-desc">{interaction.title}</div>}
        </div>
        <div className="aw-perm-actions">
          {busy && <Spinner size="sm" />}
          {hasDetail && (
            <button
              type="button"
              className="icon-button"
              aria-expanded={detailOpen}
              aria-label="展开操作详情"
              onClick={() => setDetailOpen((prev) => !prev)}
            >
              <ChevronDown size={15} className={`aw-turn-chevron${detailOpen ? ' open' : ''}`} />
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label="取消"
            title="取消本次确认"
            disabled={busy}
            onClick={() => void submit({ outcome: 'cancelled' })}
          >
            <X size={15} />
          </button>
          {rejectOptions.map((opt) => (
            <button
              key={opt.optionId}
              type="button"
              className="button button-small"
              disabled={busy}
              onClick={() => void submit({ outcome: 'selected', optionId: opt.optionId })}
            >
              {opt.name}
            </button>
          ))}
          {allowOptions.map((opt) => (
            <button
              key={opt.optionId}
              type="button"
              className={`button button-small${isAllowOnce(opt.kind) ? ' button-primary' : ''}`}
              disabled={busy}
              onClick={() => void submit({ outcome: 'selected', optionId: opt.optionId })}
            >
              {opt.name}
            </button>
          ))}
        </div>
      </div>

      {detailOpen && hasDetail && (
        <pre className="interaction-input">{JSON.stringify(interaction.rawInput, null, 2)}</pre>
      )}
      {persistent.length > 0 && (
        <p className="interaction-note">长期授权选项会对后续同类请求生效，请谨慎选择。</p>
      )}
    </section>
  )
}
