import { useModalFocus } from './useModalFocus'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  adminEndpoints,
  ApiError,
  INQUIRY_ANSWER_MAX,
  INQUIRY_CATEGORY_LABELS,
  INQUIRY_STATUS_LABELS,
  INQUIRY_STATUSES,
  isForbidden,
  safeHttpUrl,
  type InquiryItem,
  type InquiryStatus,
} from './adminApi'
import { fmtDateTime } from './liveFormat'
import { useSession } from './sessionContext'
import { Badge, useTitle, useToast } from './ui'

const PAGE_SIZE = 20
const ROLE_LABEL = { USER: '이용자', PROVIDER: '공간 제공자' } as const
const MEMBER_STATUS_LABEL = { ACTIVE: '정상', SUSPENDED: '정지됨', WITHDRAWN: '탈퇴' } as const

function errorText(e: unknown, fallback: string): string {
  if (isForbidden(e)) return '1:1 문의를 처리할 권한이 없어요.'
  if (!(e instanceof ApiError)) return fallback
  // 상태를 바꾸는 요청이 서버에서 처리됐는지 모를 때는 다시 보내라고 하지 않고 목록으로 확인하게 한다.
  return e.outcomeUnknown ? `${e.message} 처리됐을 수 있으니 목록을 새로고침해 확인해 주세요.` : e.message
}

// 상세 조회로 사진 임시 주소를 받아 보여주고, 대기 중이면 답변 양식을 함께 연다.
function InquiryDialog({ id, onClose, onAnswered }: {
  id: number
  onClose: () => void
  onAnswered: (item: InquiryItem) => void
}) {
  const session = useSession()
  const [item, setItem] = useState<InquiryItem | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const answerId = useId()

  const load = useCallback((signal?: AbortSignal) => {
    setLoadError(null)
    adminEndpoints(session.request).inquiry(id, signal)
      .then(setItem)
      .catch((e) => { if (!signal?.aborted) setLoadError(errorText(e, '문의를 불러오지 못했어요.')) })
  }, [session, id])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  // 모달 동안 앱 루트를 inert로 막고, 닫히면 연 버튼으로 포커스를 돌려준다.
  useModalFocus()
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button, textarea')?.focus()
  }, [])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !submitting) return onClose()
    if (e.key !== 'Tab') return
    const focusable = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), a[href]')]
    if (!focusable.length) return e.preventDefault()
    const first = focusable[0], last = focusable[focusable.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || !item) return
    const text = answer.trim()
    if (!text) return setFormError('답변 내용을 입력해 주세요.')
    if (text.length > INQUIRY_ANSWER_MAX) return setFormError(`답변은 ${INQUIRY_ANSWER_MAX}자까지 쓸 수 있어요.`)
    setSubmitting(true)
    setFormError(null)
    try {
      const updated = await adminEndpoints(session.request).answerInquiry(item.id, text)
      setItem(updated)
      onAnswered(updated)
    } catch (err) {
      setFormError(errorText(err, '답변을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.'))
      // 다른 관리자가 먼저 답했다면 상세를 다시 받아 등록된 답변을 보여준다.
      if (err instanceof ApiError && err.code === 'INQUIRY_ALREADY_ANSWERED') load()
    } finally {
      setSubmitting(false)
    }
  }

  const waiting = item?.status === 'WAITING'

  return createPortal(
    <div className="scrim" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !submitting) onClose() }}>
      <div ref={ref} className="card dialog report-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
        <header className="page-head row">
          <div>
            <h2 id={titleId} className="display">1:1 문의 #{id}</h2>
            {item && <p className="sub">접수 {fmtDateTime(item.createdAt)}</p>}
          </div>
          <button className="btn secondary sm" onClick={onClose} disabled={submitting} aria-label="닫기">✕</button>
        </header>

        {!item && !loadError && <p className="sub" role="status">문의를 불러오는 중이에요…</p>}
        {loadError && (
          <div className="error-panel" role="alert">
            <p>{loadError}</p>
            <button className="btn secondary sm" onClick={() => load()}>다시 시도</button>
          </div>
        )}

        {item && (
          <div className="report-detail-body">
            <section className="report-section card">
              <div className="report-meta-row">
                <span className="reason-pill">{INQUIRY_CATEGORY_LABELS[item.category]}</span>
                <span className="sub">
                  {item.memberName} (#{item.memberId}) · {ROLE_LABEL[item.memberRole]}
                  <span className={`status-pill ${item.memberStatus.toLowerCase()}`}>{MEMBER_STATUS_LABEL[item.memberStatus]}</span>
                </span>
              </div>
              <div className="report-detail-text"><p>{item.content}</p></div>
              {item.photos && item.photos.length > 0 && (
                <div className="report-photos">
                  <small className="sub">첨부 사진 ({item.photos.length}장)</small>
                  <div className="photos-grid">
                    {item.photos.map((p) => {
                      const url = safeHttpUrl(p.url)
                      return url && (
                        <a key={p.id} className="photo-thumb-btn" href={url} target="_blank" rel="noopener noreferrer" title="새 탭에서 크게 보기">
                          <img src={url} alt={`첨부 사진 ${p.id}`} className="photo-thumb" />
                        </a>
                      )
                    })}
                  </div>
                </div>
              )}
            </section>

            {!waiting && (
              <section className="report-section card resolution-card">
                <h3 className="section-title">답변</h3>
                <div className="admin-note-box">
                  <small className="sub">{item.answeredAt ? `${fmtDateTime(item.answeredAt)} 등록` : '등록됨'}</small>
                  <p>{item.answer}</p>
                </div>
              </section>
            )}

            {waiting && (
              <form onSubmit={submit} className="report-resolve-form card" noValidate>
                <h3 className="section-title">답변 작성</h3>
                <p className="sub">답변은 한 번만 등록할 수 있고, 등록하면 문의한 회원에게 알림이 가요.</p>
                {formError && <div className="error-banner" role="alert">{formError}</div>}
                <div className="field">
                  <label htmlFor={answerId}>답변 내용</label>
                  <textarea id={answerId} rows={6} value={answer} maxLength={INQUIRY_ANSWER_MAX} disabled={submitting}
                    onChange={(e) => setAnswer(e.target.value)} placeholder="문의한 회원이 바로 이해할 수 있게 구체적으로 적어 주세요." />
                  <div className="char-count">{answer.length} / {INQUIRY_ANSWER_MAX}자</div>
                </div>
                <div className="dialog-actions">
                  <button type="button" className="btn secondary" onClick={onClose} disabled={submitting}>닫기</button>
                  <button type="submit" className="btn primary" disabled={submitting} aria-busy={submitting}>
                    {submitting ? '등록 중…' : '답변 등록'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

export function LiveInquiries() {
  useTitle('1:1 문의')
  const session = useSession()
  const { toast, region } = useToast()
  const [tab, setTab] = useState<InquiryStatus | 'ALL'>('WAITING')
  const [items, setItems] = useState<InquiryItem[]>([])
  const [paging, setPaging] = useState({ next: 0, hasNext: false, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const requestSeq = useRef(0)

  // 탭을 바꾸거나 새로고침하면 첫 페이지부터, "더 보기"면 이어서 붙인다. 늦게 온 이전 응답은 버린다.
  const load = useCallback((pageNo: number, status: InquiryStatus | 'ALL') => {
    const seq = ++requestSeq.current
    setLoading(true)
    setError(null)
    adminEndpoints(session.request)
      .inquiries({ status: status === 'ALL' ? undefined : status, page: pageNo, size: PAGE_SIZE })
      .then((p) => {
        if (seq !== requestSeq.current) return
        setItems((prev) => (pageNo === 0 ? p.content : [...prev, ...p.content]))
        setPaging({ next: p.page + 1, hasNext: p.hasNext, total: p.totalElements })
        setLoading(false)
      })
      .catch((e) => {
        if (seq !== requestSeq.current) return
        setError(errorText(e, '문의 목록을 불러오지 못했어요.'))
        setLoading(false)
      })
  }, [session])

  useEffect(() => {
    setItems([])
    load(0, tab)
    return () => { requestSeq.current++ }
  }, [load, tab])

  const onAnswered = () => {
    toast('답변을 등록했어요.')
    // 답변으로 서버 offset이 이동하므로 첫 페이지부터 다시 읽는다.
    setPaging({ next: 0, hasNext: false, total: 0 })
    load(0, tab)
  }

  const tabs: { key: InquiryStatus | 'ALL'; label: string }[] = [
    { key: 'WAITING', label: INQUIRY_STATUS_LABELS.WAITING },
    ...INQUIRY_STATUSES.filter((s) => s !== 'WAITING').map((s) => ({ key: s, label: INQUIRY_STATUS_LABELS[s] })),
    { key: 'ALL', label: '전체' },
  ]

  return (
    <>
      <header className="page-head row">
        <div>
          <h1 className="display">1:1 문의</h1>
          <p className="sub">이용자와 공간 제공자가 운영팀에 보낸 문의를 확인하고 답변해요.</p>
        </div>
      </header>

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="문의 상태 필터">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'tab active' : 'tab'} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        <span className="sub">{loading && items.length === 0 ? '불러오는 중…' : `총 ${paging.total}건`}</span>
      </div>

      {loading && items.length === 0 && <div className="card loading-panel"><p>문의 목록을 불러오는 중이에요…</p></div>}

      {error && (
        <div className="card error-panel" role="alert">
          <p>{error}</p>
          <button className="btn secondary sm" onClick={() => load(items.length === 0 ? 0 : paging.next, tab)}>다시 시도</button>
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="card empty-panel">
          <p>{tab === 'WAITING' ? '답변을 기다리는 문의가 없어요.' : '문의가 없어요.'}</p>
        </div>
      )}

      {items.length > 0 && (
        <div className="reports-list">
          {items.map((i) => (
            <article key={i.id} className={`card report-card ${i.status === 'WAITING' ? 'pending' : 'resolved'}`}>
              <div className="report-card-head">
                <div className="report-card-title-area">
                  <span className="badge">{INQUIRY_CATEGORY_LABELS[i.category]}</span>
                  <h2 className="report-target-title">
                    {i.memberName}
                    <small className="target-id-sub">#{i.memberId} · {ROLE_LABEL[i.memberRole]}</small>
                  </h2>
                </div>
                <div className="report-status-badge">
                  {i.status === 'WAITING' ? <Badge warn>답변 대기</Badge> : <Badge>답변 완료</Badge>}
                </div>
              </div>
              <div className="report-card-body">
                <p className="report-summary-text">{i.content}</p>
              </div>
              <div className="report-card-footer">
                <div className="report-meta-info">
                  <span>접수 {fmtDateTime(i.createdAt)}</span>
                  {i.photoCount > 0 && <><span className="divider">·</span><span title={`첨부 사진 ${i.photoCount}장`}>📷 {i.photoCount}</span></>}
                  {i.memberStatus !== 'ACTIVE' && <><span className="divider">·</span><span className="status-suspended-badge">{MEMBER_STATUS_LABEL[i.memberStatus]}</span></>}
                </div>
                <div className="report-card-actions">
                  <button type="button" className={`btn sm ${i.status === 'WAITING' ? 'primary' : 'secondary'}`} onClick={() => setOpenId(i.id)}>
                    {i.status === 'WAITING' ? '답변하기' : '상세 보기'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {paging.hasNext && !error && (
        <div className="dialog-actions">
          <button className="btn secondary" onClick={() => load(paging.next, tab)} disabled={loading} aria-busy={loading}>
            {loading ? '불러오는 중…' : '더 보기'}
          </button>
        </div>
      )}

      {openId !== null && <InquiryDialog id={openId} onClose={() => setOpenId(null)} onAnswered={onAnswered} />}
      {region}
    </>
  )
}
