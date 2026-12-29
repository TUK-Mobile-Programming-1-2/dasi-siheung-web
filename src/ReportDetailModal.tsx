import { useCallback, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  ApiError,
  REPORT_ACTION_LABELS,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_TYPE_LABELS,
  safeHttpUrl,
  type ReportAction,
  type ReportItem,
  type ReportResolveBody,
} from './adminApi'
import { fmtDateTimeOrDash, MEMBER_STATUS_LABEL, SUSPEND_DAY_OPTIONS } from './liveFormat'
import { useModalDialog } from './useModalFocus'

export function isDeletedReportTarget(
  report: Pick<ReportItem, 'targetSummary' | 'ownerId' | 'ownerName' | 'ownerStatus'>,
): boolean {
  return (
    report.targetSummary === null ||
    report.ownerId === null ||
    report.ownerName === null ||
    report.ownerStatus === null
  )
}

export function reportTargetSummary(report: Pick<ReportItem, 'targetSummary'>): string {
  const trimmed = report.targetSummary?.trim()
  return trimmed ? trimmed : '삭제된 대상'
}

export function reportDetailText(report: Pick<ReportItem, 'detail'>): string {
  const trimmed = report.detail?.trim()
  return trimmed ? trimmed : '내용 없음'
}

interface ReportDetailModalProps {
  report: ReportItem
  busy: boolean
  mutationLocked?: boolean
  returnFocusTo?: HTMLElement | null
  onClose: () => void
  onResolve?: (body: ReportResolveBody) => Promise<void>
}

export function ReportDetailModal({
  report,
  busy,
  mutationLocked = false,
  returnFocusTo,
  onClose,
  onResolve,
}: ReportDetailModalProps) {
  const isPending = report.status === 'PENDING'
  const isDeletedTarget = isDeletedReportTarget(report)
  const isMemberTarget = report.targetType === 'MEMBER'
  const hideDisabled = isDeletedTarget || isMemberTarget
  const suspendDisabled = isDeletedTarget

  // 삭제된 대상은 기각만 허용, 회원 대상은 HIDE / HIDE_AND_SUSPEND 불가
  const defaultAction: ReportAction = isDeletedTarget ? 'DISMISS' : isMemberTarget ? 'SUSPEND' : 'HIDE'
  const [action, setAction] = useState<ReportAction>(defaultAction)
  const [suspendDays, setSuspendDays] = useState<number>(7)
  const [note, setNote] = useState<string>('')
  const [formError, setFormError] = useState<string | null>(null)
  const [unknownOutcome, setUnknownOutcome] = useState(false)
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null)
  const inFlight = useRef(false)
  const ref = useRef<HTMLDivElement>(null)

  const titleId = useId()
  const noteId = useId()
  const noteHintId = useId()
  const daysId = useId()

  const locked = unknownOutcome || mutationLocked
  const requiresSuspendDays = action === 'SUSPEND' || action === 'HIDE_AND_SUSPEND'

  const handleEscape = useCallback(() => {
    if (selectedPhoto) setSelectedPhoto(null)
    else onClose()
  }, [selectedPhoto, onClose])

  const { onKeyDown } = useModalDialog(ref, {
    busy,
    lockFocus: locked,
    onClose,
    onEscape: handleEscape,
    returnFocusTo,
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!onResolve || busy || locked || inFlight.current) return
    setFormError(null)

    if (isDeletedTarget && action !== 'DISMISS') {
      setFormError('대상이 이미 삭제된 신고는 기각만 선택할 수 있어요.')
      return
    }
    if (isMemberTarget && (action === 'HIDE' || action === 'HIDE_AND_SUSPEND')) {
      setFormError('회원 대상 신고는 숨김 조치를 할 수 없습니다. 이용 정지 또는 기각을 선택해 주세요.')
      return
    }

    inFlight.current = true
    try {
      const body: ReportResolveBody = {
        action,
        suspendDays: requiresSuspendDays ? suspendDays : undefined,
        note: note.trim() || undefined,
      }
      await onResolve(body)
    } catch (err) {
      if (err instanceof ApiError && err.outcomeUnknown) {
        setUnknownOutcome(true)
        setFormError('처리 결과를 확인할 수 없어요. 중복 처리를 막으려고 다시 보내지 않았어요. 닫고 목록을 새로고침해 반영 여부를 확인해 주세요.')
      } else if (err instanceof ApiError) {
        setFormError(err.message)
      } else if (err instanceof Error) {
        setFormError(err.message)
      } else {
        setFormError('조치를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.')
      }
    } finally {
      inFlight.current = false
    }
  }

  return createPortal(
    <div
      className="scrim"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div
        ref={ref}
        className="card dialog report-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <header className="page-head row">
          <div>
            <h2 id={titleId} className="display">
              신고 상세 {isPending ? '및 조치' : ''} #{report.id}
            </h2>
            <p className="sub">
              접수일시: {fmtDateTimeOrDash(report.createdAt)} · 접수자: {report.reporterName}
            </p>
          </div>
          <button type="button" className="btn secondary sm" onClick={onClose} disabled={busy} aria-label="닫기">
            ✕
          </button>
        </header>

        <div className="report-detail-body">
          {/* 1. 대상 정보 */}
          <section className="report-section card">
            <h3 className="section-title">
              <span className="badge">{REPORT_TARGET_TYPE_LABELS[report.targetType]}</span>
              {reportTargetSummary(report)}
            </h3>
            <div className="report-grid">
              <div>
                <small className="sub">대상 식별자</small>
                <b>#{report.targetId}</b>
              </div>
              <div>
                <small className="sub">현재 노출 상태</small>
                <b>{isDeletedTarget ? '삭제됨' : report.targetVisible ? '공개 중' : '숨김(비공개)'}</b>
              </div>
              <div>
                <small className="sub">피신고자 (소유자/작성자)</small>
                <b>
                  {report.ownerName !== null && report.ownerId !== null ? (
                    <>
                      {report.ownerName} (#{report.ownerId})
                      {report.ownerStatus && (
                        <span className={`status-pill ${report.ownerStatus.toLowerCase()}`}>
                          {MEMBER_STATUS_LABEL[report.ownerStatus]}
                        </span>
                      )}
                    </>
                  ) : (
                    '삭제된 대상'
                  )}
                </b>
              </div>
            </div>
          </section>

          {/* 2. 신고 사유 및 내용 */}
          <section className="report-section card">
            <div className="report-meta-row">
              <span className="reason-pill">{REPORT_REASON_LABELS[report.reason]}</span>
              <span className="sub">신고자: {report.reporterName}</span>
            </div>
            <div className="report-detail-text">
              <p>{reportDetailText(report)}</p>
            </div>

            {report.photos && report.photos.length > 0 && (
              <div className="report-photos">
                <small className="sub">첨부 증거 사진 ({report.photos.length}장)</small>
                <div className="photos-grid">
                  {report.photos.map((p) => {
                    const url = safeHttpUrl(p.url)
                    if (!url) return null
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className="photo-thumb-btn"
                        onClick={() => setSelectedPhoto(url)}
                        title="사진 크게 보기"
                      >
                        <img src={url} alt={`증거 사진 ${p.id}`} className="photo-thumb" />
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </section>

          {/* 3. 처리 결과 (이미 처리된 경우) */}
          {!isPending && (
            <section className="report-section card resolution-card">
              <h3 className="section-title">처리 내역</h3>
              <div className="report-grid">
                <div>
                  <small className="sub">처리 상태</small>
                  <b>{REPORT_STATUS_LABELS[report.status]}</b>
                </div>
                <div>
                  <small className="sub">조치 구분</small>
                  <b>{report.action ? REPORT_ACTION_LABELS[report.action] : '-'}</b>
                </div>
                <div>
                  <small className="sub">처리 일시</small>
                  <b>{fmtDateTimeOrDash(report.resolvedAt)}</b>
                </div>
              </div>
              {report.adminNote && (
                <div className="admin-note-box">
                  <small className="sub">관리자 처리 메모</small>
                  <p>{report.adminNote}</p>
                </div>
              )}
            </section>
          )}

          {/* 4. 조치 양식 (대기 상태인 경우) */}
          {isPending && onResolve && (
            <form onSubmit={handleSubmit} className="report-resolve-form card">
              <h3 className="section-title">관리자 조치 결정</h3>
              {isDeletedTarget && (
                <p className="caption sub">신고 대상이 이미 삭제되어 기각만 선택할 수 있어요.</p>
              )}
              {formError && (
                <div className="error-banner" role="alert">
                  {formError}
                </div>
              )}

              <fieldset className="field">
                <legend className="sub">조치 선택</legend>
                <div className="action-radios">
                  <label className={`action-radio-option ${action === 'DISMISS' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="reportAction"
                      value="DISMISS"
                      checked={action === 'DISMISS'}
                      onChange={() => setAction('DISMISS')}
                      disabled={busy || locked}
                    />
                    <div>
                      <b>기각 (조치 없음)</b>
                      <small className="sub">문제가 없거나 허위 신고인 경우 기각 처리해요</small>
                    </div>
                  </label>

                  <label
                    className={`action-radio-option ${action === 'HIDE' ? 'selected' : ''} ${hideDisabled ? 'disabled' : ''}`}
                  >
                    <input
                      type="radio"
                      name="reportAction"
                      value="HIDE"
                      checked={action === 'HIDE'}
                      onChange={() => setAction('HIDE')}
                      disabled={busy || locked || hideDisabled}
                    />
                    <div>
                      <b>
                        대상 숨김{' '}
                        {isDeletedTarget ? (
                          <span className="pill-muted">삭제된 대상 불가</span>
                        ) : (
                          isMemberTarget && <span className="pill-muted">회원 대상 불가</span>
                        )}
                      </b>
                      <small className="sub">게시글·댓글·공간을 비공개 처리해요</small>
                    </div>
                  </label>

                  <label
                    className={`action-radio-option ${action === 'SUSPEND' ? 'selected' : ''} ${suspendDisabled ? 'disabled' : ''}`}
                  >
                    <input
                      type="radio"
                      name="reportAction"
                      value="SUSPEND"
                      checked={action === 'SUSPEND'}
                      onChange={() => setAction('SUSPEND')}
                      disabled={busy || locked || suspendDisabled}
                    />
                    <div>
                      <b>
                        회원 이용 정지 {isDeletedTarget && <span className="pill-muted">삭제된 대상 불가</span>}
                      </b>
                      <small className="sub">피신고자의 계정을 정지해 로그인과 토큰을 차단해요</small>
                    </div>
                  </label>

                  <label
                    className={`action-radio-option ${action === 'HIDE_AND_SUSPEND' ? 'selected' : ''} ${hideDisabled ? 'disabled' : ''}`}
                  >
                    <input
                      type="radio"
                      name="reportAction"
                      value="HIDE_AND_SUSPEND"
                      checked={action === 'HIDE_AND_SUSPEND'}
                      onChange={() => setAction('HIDE_AND_SUSPEND')}
                      disabled={busy || locked || hideDisabled}
                    />
                    <div>
                      <b>
                        대상 숨김 + 회원 이용 정지{' '}
                        {isDeletedTarget ? (
                          <span className="pill-muted">삭제된 대상 불가</span>
                        ) : (
                          isMemberTarget && <span className="pill-muted">회원 대상 불가</span>
                        )}
                      </b>
                      <small className="sub">대상을 즉시 비공개하고 회원도 함께 정지해요</small>
                    </div>
                  </label>
                </div>
              </fieldset>

              {requiresSuspendDays && (
                <div className="field">
                  <label htmlFor={daysId}>이용 정지 일수</label>
                  <select
                    id={daysId}
                    value={suspendDays}
                    onChange={(e) => setSuspendDays(Number(e.target.value))}
                    disabled={busy || locked}
                  >
                    {SUSPEND_DAY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="field">
                <label htmlFor={noteId}>처리 사유 / 관리자 메모</label>
                <textarea
                  id={noteId}
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="예: 허위 사진 확인되어 1주 정지 및 대상 숨김 조치"
                  maxLength={300}
                  disabled={busy || locked}
                  aria-describedby={noteHintId}
                />
                <p id={noteHintId} className="caption sub">
                  공간 숨김 조치 시 이 메모가 공간 제공자에게 보일 수 있어요. 내부 참고 내용이나 신고자 정보는 적지 마세요.
                </p>
                <div className="char-count">{note.length} / 300자</div>
              </div>

              <div className="dialog-actions">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>
                  취소
                </button>
                <button type="submit" className="btn primary" disabled={busy || locked} aria-busy={busy}>
                  {busy ? '처리 중...' : '조치 확정'}
                </button>
              </div>
            </form>
          )}
        </div>

        {selectedPhoto && (
          <div className="scrim photo-modal" onClick={() => setSelectedPhoto(null)}>
            <div className="photo-preview-wrap">
              <img src={selectedPhoto} alt="확대 사진" className="photo-large" />
              <button
                type="button"
                className="btn secondary sm close-photo-btn"
                onClick={() => setSelectedPhoto(null)}
              >
                닫기
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
