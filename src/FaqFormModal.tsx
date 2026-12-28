import { useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  ApiError,
  FAQ_CATEGORIES,
  FAQ_CATEGORY_LABELS,
  type FaqCategory,
  type FaqCreateBody,
  type FaqItem,
} from './adminApi'
import { useModalDialog } from './useModalFocus'

interface FaqFormModalProps {
  initial: FaqItem | null
  busy: boolean
  onClose: () => void
  onSubmit: (body: FaqCreateBody) => Promise<void>
}

export function FaqFormModal({ initial, busy, onClose, onSubmit }: FaqFormModalProps) {
  const [category, setCategory] = useState<FaqCategory>(initial?.category ?? 'ACCOUNT')
  const [question, setQuestion] = useState(initial?.question ?? '')
  const [answer, setAnswer] = useState(initial?.answer ?? '')
  const [touched, setTouched] = useState({ question: false, answer: false })
  const [unknownOutcome, setUnknownOutcome] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  const titleId = useId()
  const questionErrId = useId()
  const answerErrId = useId()

  const questionTrimmed = question.trim()
  const answerTrimmed = answer.trim()

  const questionError = touched.question && !questionTrimmed ? '질문을 입력해 주세요.' : null
  const answerError = touched.answer && !answerTrimmed ? '답변을 입력해 주세요.' : null

  const { onKeyDown } = useModalDialog(ref, {
    busy,
    lockFocus: unknownOutcome,
    onClose,
    initialFocusSelector: 'input:not(:disabled), select:not(:disabled), textarea:not(:disabled)',
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || unknownOutcome) return
    setTouched({ question: true, answer: true })
    if (!questionTrimmed || !answerTrimmed) return
    setFormError(null)
    try {
      await onSubmit({
        category,
        question: questionTrimmed,
        answer: answerTrimmed,
      })
    } catch (err) {
      if (err instanceof ApiError && err.outcomeUnknown) {
        setUnknownOutcome(true)
        setFormError('처리 결과를 확인할 수 없어요. 닫고 목록을 새로고침해 반영 여부를 확인해 주세요.')
      } else if (err instanceof ApiError) {
        if (err.status === 400 && err.fieldErrors.length > 0) {
          setFormError(err.fieldErrors.map((f) => `${f.field}: ${f.reason}`).join(', '))
        } else {
          setFormError(err.message)
        }
      } else if (err instanceof Error) {
        setFormError(err.message)
      } else {
        setFormError('저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
      }
    }
  }

  const titleText = initial ? '자주 묻는 질문 수정' : '자주 묻는 질문 추가'
  const submitText = initial ? '수정 완료' : '추가하기'

  return createPortal(
    <div className="scrim" onClick={busy ? undefined : onClose}>
      <div
        ref={ref}
        className="dialog card faq-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <h2 id={titleId} className="title">
          {titleText}
        </h2>
        <form onSubmit={handleSubmit} noValidate className="panel" style={{ padding: 0 }}>
          <div className="field">
            <label htmlFor="faq-category">분류</label>
            <select
              id="faq-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as FaqCategory)}
              disabled={busy}
            >
              {FAQ_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {FAQ_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="faq-question">질문 (최대 200자)</label>
            <input
              id="faq-question"
              type="text"
              value={question}
              maxLength={200}
              placeholder="자주 묻는 질문을 입력해 주세요"
              onChange={(e) => setQuestion(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, question: true }))}
              aria-invalid={!!questionError}
              aria-describedby={questionError ? questionErrId : undefined}
              disabled={busy}
            />
            <div className="char-count">{question.length} / 200자</div>
            {questionError && (
              <small id={questionErrId} className="error">
                {questionError}
              </small>
            )}
          </div>

          <div className="field">
            <label htmlFor="faq-answer">답변 (최대 2000자, 줄바꿈 가능)</label>
            <textarea
              id="faq-answer"
              rows={6}
              value={answer}
              maxLength={2000}
              placeholder="답변 내용을 입력해 주세요"
              onChange={(e) => setAnswer(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, answer: true }))}
              aria-invalid={!!answerError}
              aria-describedby={answerError ? answerErrId : undefined}
              disabled={busy}
            />
            <div className="char-count">{answer.length} / 2000자</div>
            {answerError && (
              <small id={answerErrId} className="error">
                {answerError}
              </small>
            )}
          </div>

          {formError && (
            <p className="error" role="alert">
              {formError}
            </p>
          )}

          <div className="dialog-actions">
            <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>
              취소
            </button>
            <button type="submit" className="btn primary" disabled={busy || unknownOutcome} aria-busy={busy}>
              {busy ? '저장 중…' : submitText}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
