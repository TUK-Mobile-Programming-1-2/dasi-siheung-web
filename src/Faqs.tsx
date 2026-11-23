import { useModalFocus } from './useModalFocus'
import { useCallback, useEffect, useLayoutEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  adminEndpoints,
  ApiError,
  FAQ_CATEGORIES,
  FAQ_CATEGORY_LABELS,
  isForbidden,
  type FaqCategory,
  type FaqCreateBody,
  type FaqItem,
  type FaqUpdateBody,
} from './adminApi'
import { mockApi } from './data'
import { useSession } from './sessionContext'
import { Badge, ConfirmDialog, Icon, useTitle, useToast } from './ui'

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

  // 모달 포커스 트랩 및 inert 처리
  useModalFocus()
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
  }, [])

  // 비활성화된 버튼에서 BODY로 빠지는 포커스를 모달 안에 유지한다.
  useLayoutEffect(() => {
    if (!busy && !unknownOutcome) return
    const active = document.activeElement
    if (!ref.current?.contains(active) || active?.matches(':disabled')) ref.current?.focus()
  }, [busy, unknownOutcome])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) return onClose()
    if (e.key !== 'Tab') return
    const focusable = [
      ...ref.current!.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)',
      ),
    ]
    if (!focusable.length) return e.preventDefault()
    const first = focusable[0],
      last = focusable[focusable.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (document.activeElement === last || document.activeElement === ref.current)) {
      e.preventDefault()
      first.focus()
    }
  }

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

interface FaqsViewProps {
  faqs: FaqItem[]
  loading: boolean
  error: unknown | null
  onRetry: () => void
  onCreate: (body: FaqCreateBody) => Promise<void>
  onUpdate: (id: number, body: FaqUpdateBody) => Promise<void>
  onDelete: (id: number) => Promise<void>
  onReorder: (faqIds: number[]) => Promise<void>
}

export function FaqsView({
  faqs,
  loading,
  error,
  onRetry,
  onCreate,
  onUpdate,
  onDelete,
  onReorder,
}: FaqsViewProps) {
  useTitle('자주 묻는 질문 관리')
  const [selectedCategory, setSelectedCategory] = useState<FaqCategory | 'ALL'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [modalItem, setModalItem] = useState<{ open: boolean; item: FaqItem | null }>({
    open: false,
    item: null,
  })
  const [mutationUnknown, setMutationUnknown] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deletingFaq, setDeletingFaq] = useState<FaqItem | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { setMutationUnknown(false); setDeleteError(null) }, [faqs])

  // 카테고리별 개수 카운트
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: faqs.length }
    for (const c of FAQ_CATEGORIES) {
      counts[c] = faqs.filter((f) => f.category === c).length
    }
    return counts
  }, [faqs])

  // 필터링된 목록
  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return faqs.filter((f) => {
      const matchCategory = selectedCategory === 'ALL' || f.category === selectedCategory
      const matchSearch =
        !q || f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q)
      return matchCategory && matchSearch
    })
  }, [faqs, selectedCategory, searchQuery])

  // 순서 변경은 필터나 검색어가 없을 때(전체 보기) 활성화
  const canReorder = selectedCategory === 'ALL' && !searchQuery.trim()

  const handleMove = async (currentIndex: number, direction: -1 | 1) => {
    if (busy || !canReorder) return
    const targetIndex = currentIndex + direction
    if (targetIndex < 0 || targetIndex >= faqs.length) return

    const newOrder = [...faqs]
    const [moved] = newOrder.splice(currentIndex, 1)
    newOrder.splice(targetIndex, 0, moved)

    setBusy(true)
    try {
      await onReorder(newOrder.map((f) => f.id))
    } catch {
      // onReorder 처리기에서 토스트 안내 및 목록 새로고침을 담당
    } finally {
      setBusy(false)
    }
  }

  const handleModalSubmit = async (body: FaqCreateBody) => {
    if (mutationUnknown) return
    setBusy(true)
    try {
      if (modalItem.item) {
        await onUpdate(modalItem.item.id, body)
      } else {
        await onCreate(body)
      }
      setModalItem({ open: false, item: null })
    } catch (err) {
      if (err instanceof ApiError && err.outcomeUnknown) setMutationUnknown(true)
      throw err
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deletingFaq || busy || mutationUnknown) return
    setDeleteError(null)
    setBusy(true)
    try {
      await onDelete(deletingFaq.id)
      setDeletingFaq(null)
    } catch (err) {
      const unknown = err instanceof ApiError && err.outcomeUnknown
      if (unknown) setMutationUnknown(true)
      setDeleteError(unknown ? '처리 결과를 확인할 수 없어요. 닫고 목록을 새로고침해 주세요.' : '삭제하지 못했어요. 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {mutationUnknown && <div role="alert" className="card error-panel"><p>처리 결과를 확인할 수 없어요. 목록을 새로고침해 반영 여부를 확인해 주세요.</p><button className="btn secondary" onClick={() => { setModalItem({open:false,item:null}); setDeletingFaq(null); onRetry() }}>목록 새로고침</button></div>}
      <header className="page-head row">
        <div>
          <h1 className="display">자주 묻는 질문 관리</h1>
          <p className="sub">
            사용자 앱에 표시되는 질문과 답변을 추가, 수정, 삭제하고 순서를 변경할 수 있어요.
          </p>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => setModalItem({ open: true, item: null })}
          disabled={loading || !!error || mutationUnknown}
        >
          새 질문 추가
        </button>
      </header>

      <div className="toolbar">
        <div className="chips" role="tablist" aria-label="질문 분류 필터">
          <button
            type="button"
            role="tab"
            className="chip"
            aria-selected={selectedCategory === 'ALL'}
            aria-pressed={selectedCategory === 'ALL'}
            onClick={() => setSelectedCategory('ALL')}
          >
            전체 {categoryCounts.ALL}
          </button>
          {FAQ_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              className="chip"
              aria-selected={selectedCategory === cat}
              aria-pressed={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
            >
              {FAQ_CATEGORY_LABELS[cat]} {categoryCounts[cat] ?? 0}
            </button>
          ))}
        </div>

        <div className="search">
          <Icon name="search" />
          <input
            type="search"
            role="searchbox"
            placeholder="질문 또는 답변 검색"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="질문 또는 답변 검색"
          />
        </div>
      </div>

      <div className="caption sub">
        {canReorder ? (
          '▲ / ▼ 버튼으로 질문 순서를 변경할 수 있어요. 첫 번째 질문이 앱 맨 위에 표시돼요.'
        ) : (
          <span>
            순서 변경은{' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                setSelectedCategory('ALL')
                setSearchQuery('')
              }}
              style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer' }}
            >
              전체 보기
            </button>
            (검색어 없음)에서 가능해요.
          </span>
        )}
      </div>

      {loading && (
        <div className="card skeleton-card" aria-busy="true" aria-label="자주 묻는 질문 불러오는 중">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="card state" role="alert">
          <p className="state-title">자주 묻는 질문을 불러오지 못했어요.</p>
          <p className="sub">
            {error instanceof ApiError && isForbidden(error)
              ? '접근 권한이 없습니다.'
              : error instanceof Error
                ? error.message
                : '잠시 후 다시 시도해 주세요.'}
          </p>
          <button type="button" className="btn secondary" onClick={onRetry}>
            다시 시도
          </button>
        </div>
      )}

      {!loading && !error && filteredFaqs.length === 0 && (
        <div className="card state">
          <p className="state-title">자주 묻는 질문이 없어요.</p>
          <p className="sub">
            {searchQuery || selectedCategory !== 'ALL'
              ? '조건에 맞는 질문이 없어요. 검색어를 바꾸거나 필터를 초기화해 보세요.'
              : '새 질문을 등록해 사용자가 자주 묻는 내용을 안내해 보세요.'}
          </p>
          {(searchQuery || selectedCategory !== 'ALL') && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                setSelectedCategory('ALL')
                setSearchQuery('')
              }}
            >
              필터 초기화
            </button>
          )}
        </div>
      )}

      {!loading && !error && filteredFaqs.length > 0 && (
        <div className="faq-list">
          {filteredFaqs.map((faq, index) => {
            const isFirst = index === 0
            const isLast = index === filteredFaqs.length - 1
            return (
              <article key={faq.id} className="faq-card card">
                <div className="faq-card-head">
                  <div className="faq-meta">
                    <span className="faq-order-badge" aria-label={`순서 ${index + 1}번`}>
                      #{index + 1}
                    </span>
                    <Badge>{FAQ_CATEGORY_LABELS[faq.category]}</Badge>
                  </div>
                  <div className="faq-actions">
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => handleMove(index, -1)}
                      disabled={!canReorder || isFirst || busy || mutationUnknown}
                      aria-label={`${faq.question} 위로 이동`}
                      title="위로 이동"
                    >
                      ▲ 위로
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => handleMove(index, 1)}
                      disabled={!canReorder || isLast || busy || mutationUnknown}
                      aria-label={`${faq.question} 아래로 이동`}
                      title="아래로 이동"
                    >
                      ▼ 아래로
                    </button>
                    <button
                      type="button"
                      className="btn secondary sm"
                      onClick={() => setModalItem({ open: true, item: faq })}
                      aria-label={`${faq.question} 수정`}
                      disabled={busy || mutationUnknown}
                    >
                      수정
                    </button>
                    <button
                      type="button"
                      className="btn secondary sm danger"
                      onClick={() => setDeletingFaq(faq)}
                      aria-label={`${faq.question} 삭제`}
                      disabled={busy || mutationUnknown}
                    >
                      삭제
                    </button>
                  </div>
                </div>
                <h2 className="title faq-q-text">{faq.question}</h2>
                <div className="faq-a-text">{faq.answer}</div>
              </article>
            )
          })}
        </div>
      )}

      {modalItem.open && (
        <FaqFormModal
          initial={modalItem.item}
          busy={busy}
          onClose={() => setModalItem({ open: false, item: null })}
          onSubmit={handleModalSubmit}
        />
      )}

      {deletingFaq && (
        <ConfirmDialog
          title="자주 묻는 질문을 삭제할까요?"
          body={
            <div>
              {deleteError && <p role="alert" className="error">{deleteError}</p>}
              <p><strong>{deletingFaq.question}</strong>
              <br />
              질문이 삭제되며 복구할 수 없어요. 사용자 앱에서도 즉시 보이지 않게 돼요.
            </p></div>
          }
          confirmLabel="삭제"
          busy={busy}
          confirmDisabled={mutationUnknown}
          onCancel={() => { setDeletingFaq(null); setDeleteError(null) }}
          onConfirm={handleDeleteConfirm}
        />
      )}
    </>
  )
}

export function LiveFaqs() {
  const session = useSession()
  const api = useMemo(() => adminEndpoints(session.request), [session])
  const { toast, region } = useToast()

  const [faqs, setFaqs] = useState<FaqItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  const reload = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true)
    setError(null)
    api
      .faqs(undefined, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) {
          setFaqs(data)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (!ctrl.signal.aborted) {
          setError(err)
          setLoading(false)
        }
      })
    return () => ctrl.abort()
  }, [api, reloadTick])

  const handleCreate = async (body: FaqCreateBody) => {
    try {
      const created = await api.createFaq(body)
      setFaqs((prev) => [...prev, created])
      toast('자주 묻는 질문을 추가했어요.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_INPUT') {
        throw err
      }
      toast('질문 추가에 실패했어요.')
      throw err
    }
  }

  const handleUpdate = async (id: number, body: FaqUpdateBody) => {
    try {
      const updated = await api.updateFaq(id, body)
      setFaqs((prev) => prev.map((f) => (f.id === id ? updated : f)))
      toast('자주 묻는 질문을 수정했어요.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FAQ_NOT_FOUND') {
        toast('이미 삭제된 질문이에요. 목록을 새로고침합니다.')
        reload()
        return
      }
      toast('질문 수정에 실패했어요.')
      throw err
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await api.deleteFaq(id)
      setFaqs((prev) => prev.filter((f) => f.id !== id))
      toast('자주 묻는 질문을 삭제했어요.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FAQ_NOT_FOUND') {
        toast('이미 삭제된 질문이에요. 목록을 새로고침합니다.')
        reload()
        return
      }
      toast('질문 삭제에 실패했어요.')
      throw err
    }
  }

  const handleReorder = async (faqIds: number[]) => {
    try {
      const reordered = await api.reorderFaqs(faqIds)
      setFaqs(reordered)
      toast('질문 순서를 변경했어요.')
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'INVALID_FAQ_ORDER' || err.status === 400)) {
        toast('다른 관리자가 질문을 추가하거나 삭제했어요. 최신 목록을 다시 불러옵니다.')
        reload()
        return
      }
      toast('순서 변경에 실패했어요.')
      reload()
      throw err
    }
  }

  return (
    <>
      <FaqsView
        faqs={faqs}
        loading={loading}
        error={error}
        onRetry={reload}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
        onDelete={handleDelete}
        onReorder={handleReorder}
      />
      {region}
    </>
  )
}

export function DemoFaqs() {
  const { toast, region } = useToast()
  const [faqs, setFaqs] = useState<FaqItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  const reload = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    setLoading(true)
    setError(null)
    mockApi
      .listFaqs()
      .then((data) => {
        setFaqs(data)
        setLoading(false)
      })
      .catch((err: unknown) => {
        setError(err)
        setLoading(false)
      })
  }, [reloadTick])

  const handleCreate = async (body: FaqCreateBody) => {
    const created = await mockApi.createFaq(body)
    setFaqs((prev) => [...prev, created])
    toast('자주 묻는 질문을 추가했어요 (데모 모드).')
  }

  const handleUpdate = async (id: number, body: FaqUpdateBody) => {
    const updated = await mockApi.updateFaq(id, body)
    setFaqs((prev) => prev.map((f) => (f.id === id ? updated : f)))
    toast('자주 묻는 질문을 수정했어요 (데모 모드).')
  }

  const handleDelete = async (id: number) => {
    await mockApi.deleteFaq(id)
    setFaqs((prev) => prev.filter((f) => f.id !== id))
    toast('자주 묻는 질문을 삭제했어요 (데모 모드).')
  }

  const handleReorder = async (faqIds: number[]) => {
    const reordered = await mockApi.reorderFaqs(faqIds)
    setFaqs(reordered)
    toast('질문 순서를 변경했어요 (데모 모드).')
  }

  return (
    <>
      <FaqsView
        faqs={faqs}
        loading={loading}
        error={error}
        onRetry={reload}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
        onDelete={handleDelete}
        onReorder={handleReorder}
      />
      {region}
    </>
  )
}
