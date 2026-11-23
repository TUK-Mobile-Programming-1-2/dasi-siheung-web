import { useModalFocus } from './useModalFocus'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  adminEndpoints,
  ApiError,
  isForbidden,
  REPORT_ACTION_LABELS,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_TYPE_LABELS,
  REPORT_TARGET_TYPES,
  safeHttpUrl,
  type ReportAction,
  type ReportItem,
  type ReportResolveBody,
  type ReportStatus,
  type ReportTargetType,
} from './adminApi'
import { mockApi } from './data'
import { useLive } from './Live'
import { useSession } from './sessionContext'
import { Badge, Icon, useTitle, useToast } from './ui'

interface ReportDetailModalProps {
  report: ReportItem
  busy: boolean
  onClose: () => void
  onResolve?: (body: ReportResolveBody) => Promise<void>
}

export function ReportDetailModal({ report, busy, onClose, onResolve }: ReportDetailModalProps) {
  const isPending = report.status === 'PENDING'
  const isMemberTarget = report.targetType === 'MEMBER'

  // 회원 신고는 HIDE 및 HIDE_AND_SUSPEND가 불가능하므로 DISMISS 또는 SUSPEND만 허용
  const defaultAction: ReportAction = isMemberTarget ? 'SUSPEND' : 'HIDE'
  const [action, setAction] = useState<ReportAction>(defaultAction)
  const [suspendDays, setSuspendDays] = useState<number>(7)
  const [note, setNote] = useState<string>('')
  const [formError, setFormError] = useState<string | null>(null)
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  const titleId = useId()
  const noteId = useId()
  const daysId = useId()

  const requiresSuspendDays = action === 'SUSPEND' || action === 'HIDE_AND_SUSPEND'

  // 포커스 트랩 & inert
  useModalFocus()
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button, input, select, textarea')?.focus()
  }, [])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) {
      if (selectedPhoto) setSelectedPhoto(null)
      else onClose()
      return
    }
    if (e.key !== 'Tab') return
    const focusable = [
      ...ref.current!.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)',
      ),
    ]
    if (!focusable.length) return e.preventDefault()
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!onResolve) return
    setFormError(null)

    // 검증: 회원 대상일 때 HIDE 금지
    if (isMemberTarget && (action === 'HIDE' || action === 'HIDE_AND_SUSPEND')) {
      setFormError('회원 대상 신고는 숨김 조치를 할 수 없습니다. 이용 정지 또는 기각을 선택해 주세요.')
      return
    }

    try {
      const body: ReportResolveBody = {
        action,
        suspendDays: requiresSuspendDays ? suspendDays : undefined,
        note: note.trim() || undefined,
      }
      await onResolve(body)
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message)
      } else if (err instanceof Error) {
        setFormError(err.message)
      } else {
        setFormError('조치를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.')
      }
    }
  }

  const formatDate = (iso: string | null) => {
    if (!iso) return '-'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  return createPortal(
    <div className="scrim" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div
        ref={ref}
        className="card dialog report-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
      >
        <header className="page-head row">
          <div>
            <h2 id={titleId} className="display">
              신고 상세 {isPending ? '및 조치' : ''} #{report.id}
            </h2>
            <p className="sub">접수일시: {formatDate(report.createdAt)} · 접수자: {report.reporterName}</p>
          </div>
          <button className="btn secondary sm" onClick={onClose} disabled={busy} aria-label="닫기">
            ✕
          </button>
        </header>

        <div className="report-detail-body">
          {/* 1. 대상 정보 */}
          <section className="report-section card">
            <h3 className="section-title">
              <span className="badge">{REPORT_TARGET_TYPE_LABELS[report.targetType]}</span>
              {report.targetSummary}
            </h3>
            <div className="report-grid">
              <div>
                <small className="sub">대상 식별자</small>
                <b>#{report.targetId}</b>
              </div>
              <div>
                <small className="sub">현재 노출 상태</small>
                <b>{report.targetVisible ? '공개 중' : '숨김(비공개)'}</b>
              </div>
              <div>
                <small className="sub">피신고자 (소유자/작성자)</small>
                <b>
                  {report.ownerName} (#{report.ownerId})
                  <span className={`status-pill ${report.ownerStatus.toLowerCase()}`}>
                    {report.ownerStatus === 'ACTIVE' ? '정상' : report.ownerStatus === 'SUSPENDED' ? '정지됨' : '탈퇴'}
                  </span>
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
              <p>{report.detail}</p>
            </div>

            {/* 증거 사진 목록 */}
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
                  <b>{formatDate(report.resolvedAt)}</b>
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
              {formError && (
                <div className="error-banner" role="alert">
                  {formError}
                </div>
              )}

              <fieldset className="field">
                <legend className="sub">조치 선택</legend>
                <div className="action-radios">
                  {/* 기각 */}
                  <label className={`action-radio-option ${action === 'DISMISS' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="reportAction"
                      value="DISMISS"
                      checked={action === 'DISMISS'}
                      onChange={() => setAction('DISMISS')}
                      disabled={busy}
                    />
                    <div>
                      <b>기각 (조치 없음)</b>
                      <small className="sub">문제가 없거나 허위 신고인 경우 기각 처리해요</small>
                    </div>
                  </label>

                  {/* 대상 숨김 (회원일 때는 비활성화) */}
                  <label
                    className={`action-radio-option ${action === 'HIDE' ? 'selected' : ''} ${isMemberTarget ? 'disabled' : ''}`}
                  >
                    <input
                      type="radio"
                      name="reportAction"
                      value="HIDE"
                      checked={action === 'HIDE'}
                      onChange={() => setAction('HIDE')}
                      disabled={busy || isMemberTarget}
                    />
                    <div>
                      <b>대상 숨김 {isMemberTarget && <span className="pill-muted">회원 대상 불가</span>}</b>
                      <small className="sub">게시글·댓글·공간을 비공개 처리해요</small>
                    </div>
                  </label>

                  {/* 회원 이용 정지 */}
                  <label className={`action-radio-option ${action === 'SUSPEND' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="reportAction"
                      value="SUSPEND"
                      checked={action === 'SUSPEND'}
                      onChange={() => setAction('SUSPEND')}
                      disabled={busy}
                    />
                    <div>
                      <b>회원 이용 정지</b>
                      <small className="sub">피신고자의 계정을 정지해 로그인과 토큰을 차단해요</small>
                    </div>
                  </label>

                  {/* 대상 숨김 + 이용 정지 */}
                  <label
                    className={`action-radio-option ${action === 'HIDE_AND_SUSPEND' ? 'selected' : ''} ${isMemberTarget ? 'disabled' : ''}`}
                  >
                    <input
                      type="radio"
                      name="reportAction"
                      value="HIDE_AND_SUSPEND"
                      checked={action === 'HIDE_AND_SUSPEND'}
                      onChange={() => setAction('HIDE_AND_SUSPEND')}
                      disabled={busy || isMemberTarget}
                    />
                    <div>
                      <b>대상 숨김 + 회원 이용 정지 {isMemberTarget && <span className="pill-muted">회원 대상 불가</span>}</b>
                      <small className="sub">대상을 즉시 비공개하고 회원도 함께 정지해요</small>
                    </div>
                  </label>
                </div>
              </fieldset>

              {/* 이용 정지 기간 선택 (정지 관련 액션 선택 시) */}
              {requiresSuspendDays && (
                <div className="field">
                  <label htmlFor={daysId}>이용 정지 일수</label>
                  <select
                    id={daysId}
                    value={suspendDays}
                    onChange={(e) => setSuspendDays(Number(e.target.value))}
                    disabled={busy}
                  >
                    <option value={7}>7일 (1주일)</option>
                    <option value={14}>14일 (2주일)</option>
                    <option value={30}>30일 (1개월)</option>
                    <option value={90}>90일 (3개월)</option>
                    <option value={365}>365일 (1년)</option>
                  </select>
                </div>
              )}

              {/* 관리자 메모 */}
              <div className="field">
                <label htmlFor={noteId}>처리 사유 / 관리자 메모</label>
                <textarea
                  id={noteId}
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="예: 허위 사진 확인되어 1주 정지 및 대상 숨김 조치"
                  maxLength={300}
                  disabled={busy}
                />
                <div className="char-count">{note.length} / 300자</div>
              </div>

              <div className="dialog-actions">
                <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>
                  취소
                </button>
                <button type="submit" className="btn primary" disabled={busy}>
                  {busy ? '처리 중...' : '조치 확정'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 확대 사진 모달 */}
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

// ---------- ReportsView (UI 렌더링 프레젠테이션 컴포넌트) ----------

interface ReportsViewProps {
  reports: ReportItem[]
  loading: boolean
  error: string | null
  onReload: () => void
  onResolveReport: (id: number, body: ReportResolveBody) => Promise<void>
  busyId: number | null
  onFilterChange?: (status: 'ALL' | ReportStatus, target: 'ALL' | ReportTargetType) => void
  onOpenReportDetail?: (id: number) => Promise<ReportItem | null>
}

export function ReportsView({
  reports,
  loading,
  error,
  onReload,
  onResolveReport,
  busyId,
  onOpenReportDetail,
  onFilterChange,
}: ReportsViewProps) {
  useTitle('신고 센터')
  const [statusTab, setStatusTab] = useState<'ALL' | ReportStatus>('PENDING')
  const [targetTypeFilter, setTargetTypeFilter] = useState<'ALL' | ReportTargetType>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeModalReport, setActiveModalReport] = useState<ReportItem | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [fetchingDetail, setFetchingDetail] = useState(false)

  // 상단 통계
  const stats = useMemo(() => {
    let pending = 0
    let resolved = 0
    let dismissed = 0
    for (const r of reports) {
      if (r.status === 'PENDING') pending++
      else if (r.status === 'RESOLVED') resolved++
      else if (r.status === 'DISMISSED') dismissed++
    }
    return { pending, resolved, dismissed, total: reports.length }
  }, [reports])

  // 필터링
  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return reports.filter((r) => {
      if (statusTab !== 'ALL' && r.status !== statusTab) return false
      if (targetTypeFilter !== 'ALL' && r.targetType !== targetTypeFilter) return false
      if (q) {
        const matchesSummary = r.targetSummary.toLowerCase().includes(q)
        const matchesOwner = r.ownerName.toLowerCase().includes(q)
        const matchesReporter = r.reporterName.toLowerCase().includes(q)
        const matchesDetail = r.detail.toLowerCase().includes(q)
        const matchesReason = REPORT_REASON_LABELS[r.reason].toLowerCase().includes(q)
        if (!matchesSummary && !matchesOwner && !matchesReporter && !matchesDetail && !matchesReason) return false
      }
      return true
    })
  }, [reports, statusTab, targetTypeFilter, searchQuery])

  const handleOpenReport = async (report: ReportItem) => {
    if (onOpenReportDetail) {
      setFetchingDetail(true)
      try {
        const full = await onOpenReportDetail(report.id)
        if (!full) throw new Error('Missing detail')
        setActiveModalReport(full)
        setDetailError(null)
      } catch {
        setDetailError('신고 상세를 불러오지 못했어요. 다시 조회한 뒤 조치해 주세요.')
      } finally {
        setFetchingDetail(false)
      }
    } else {
      setActiveModalReport(report)
    }
  }

  const handleResolve = async (body: ReportResolveBody) => {
    if (!activeModalReport) return
    await onResolveReport(activeModalReport.id, body)
    setActiveModalReport(null)
  }

  const formatDate = (iso: string) => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  }

  return (
    <>
      <header className="page-head row">
        <div>
          <h1 className="display">신고 센터</h1>
          <p className="sub">접수된 신고 내역을 검토하고 대상 숨김 및 회원 이용 정지를 조치해요.</p>
        </div>
      </header>

      {detailError && <p role="alert" className="error">{detailError}</p>}
      {/* KPI 지표 카드 */}
      <section className="kpis" aria-label="신고 처리 현황">
        <div className="card kpi">
          <span className="sub">처리 대기</span>
          <b className={stats.pending > 0 ? 'danger' : ''}>{stats.pending}</b>
          <small className="sub">빠른 검토가 필요한 접수 건</small>
        </div>
        <div className="card kpi">
          <span className="sub">조치 완료</span>
          <b>{stats.resolved}</b>
          <small className="sub">숨김 및 정지 조치 완료</small>
        </div>
        <div className="card kpi">
          <span className="sub">기각</span>
          <b>{stats.dismissed}</b>
          <small className="sub">허위 또는 이상 없음</small>
        </div>
        <div className="card kpi">
          <span className="sub">전체 접수</span>
          <b>{stats.total}</b>
          <small className="sub">표시된 신고 건수</small>
        </div>
      </section>

      {/* 검색 및 필터 툴바 */}
      <div className="toolbar">
        {/* 상태 탭 */}
        <div className="tabs" role="tablist" aria-label="신고 상태 필터">
          <button
            role="tab"
            aria-selected={statusTab === 'ALL'}
            className={statusTab === 'ALL' ? 'tab active' : 'tab'}
            onClick={() => { setStatusTab('ALL'); onFilterChange?.('ALL', targetTypeFilter) }}
          >
            전체 ({stats.total})
          </button>
          <button
            role="tab"
            aria-selected={statusTab === 'PENDING'}
            className={statusTab === 'PENDING' ? 'tab active' : 'tab'}
            onClick={() => { setStatusTab('PENDING'); onFilterChange?.('PENDING', targetTypeFilter) }}
          >
            처리 대기 {stats.pending > 0 && <span className="count-badge warn">{stats.pending}</span>}
          </button>
          <button
            role="tab"
            aria-selected={statusTab === 'RESOLVED'}
            className={statusTab === 'RESOLVED' ? 'tab active' : 'tab'}
            onClick={() => { setStatusTab('RESOLVED'); onFilterChange?.('RESOLVED', targetTypeFilter) }}
          >
            조치 완료 ({stats.resolved})
          </button>
          <button
            role="tab"
            aria-selected={statusTab === 'DISMISSED'}
            className={statusTab === 'DISMISSED' ? 'tab active' : 'tab'}
            onClick={() => { setStatusTab('DISMISSED'); onFilterChange?.('DISMISSED', targetTypeFilter) }}
          >
            기각 ({stats.dismissed})
          </button>
        </div>

        {/* 검색 및 대상 필터 */}
        <div className="filter-controls">
          <select
            className="select-filter"
            value={targetTypeFilter}
            onChange={(e) => { const target = e.target.value as 'ALL' | ReportTargetType; setTargetTypeFilter(target); onFilterChange?.(statusTab, target) }}
            aria-label="신고 대상 종류 필터"
          >
            <option value="ALL">전체 대상</option>
            {REPORT_TARGET_TYPES.map((t) => (
              <option key={t} value={t}>
                {REPORT_TARGET_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <div className="search-wrap">
            <Icon name="search" />
            <input
              type="search"
              placeholder="신고 내용, 대상 또는 작성자·신고자 검색"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="신고 검색"
            />
            {searchQuery && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => setSearchQuery('')}
                aria-label="검색어 지우기"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 상태별 화면 안내 */}
      {loading && (
        <div className="card loading-panel">
          <p>신고 목록을 불러오는 중이에요...</p>
        </div>
      )}

      {error && !loading && (
        <div className="card error-panel" role="alert">
          <p>{error}</p>
          <button className="btn secondary sm" onClick={onReload}>
            다시 시도
          </button>
        </div>
      )}

      {!loading && !error && filteredReports.length === 0 && (
        <div className="card empty-panel">
          <p>
            {searchQuery || targetTypeFilter !== 'ALL' || statusTab !== 'ALL'
              ? '조건에 맞는 신고 내역이 없어요.'
              : '접수된 신고가 없습니다.'}
          </p>
        </div>
      )}

      {/* 신고 카드 목록 */}
      {!loading && !error && filteredReports.length > 0 && (
        <div className="reports-list">
          {filteredReports.map((report) => {
            const isPending = report.status === 'PENDING'
            const isBusy = busyId === report.id

            return (
              <article key={report.id} className={`card report-card ${report.status.toLowerCase()}`}>
                <div className="report-card-head">
                  <div className="report-card-title-area">
                    <span className="badge">{REPORT_TARGET_TYPE_LABELS[report.targetType]}</span>
                    <h2 className="report-target-title">
                      {report.targetSummary}
                      <small className="target-id-sub">
                        #{report.targetId} · {report.targetVisible ? '공개 중' : '비공개'}
                      </small>
                    </h2>
                  </div>
                  <div className="report-status-badge">
                    {isPending ? (
                      <Badge warn>처리 대기</Badge>
                    ) : report.status === 'RESOLVED' ? (
                      <Badge>조치 완료</Badge>
                    ) : (
                      <span className="pill-muted">기각</span>
                    )}
                  </div>
                </div>

                <div className="report-card-body">
                  <div className="report-reason-badge">
                    <span className="reason-pill">{REPORT_REASON_LABELS[report.reason]}</span>
                    {report.photoCount > 0 && (
                      <span className="photo-count-pill" title={`첨부 사진 ${report.photoCount}장`}>
                        📷 {report.photoCount}
                      </span>
                    )}
                  </div>
                  <p className="report-summary-text">{report.detail}</p>
                </div>

                <div className="report-card-footer">
                  <div className="report-meta-info">
                    <span>
                      피신고자: <b>{report.ownerName}</b> (#{report.ownerId})
                      {report.ownerStatus === 'SUSPENDED' && <span className="status-suspended-badge">정지됨</span>}
                    </span>
                    <span className="divider">·</span>
                    <span>신고자: {report.reporterName}</span>
                    <span className="divider">·</span>
                    <span>접수: {formatDate(report.createdAt)}</span>
                    {report.action && (
                      <>
                        <span className="divider">·</span>
                        <span className="action-tag">조치: {REPORT_ACTION_LABELS[report.action]}</span>
                      </>
                    )}
                  </div>

                  <div className="report-card-actions">
                    <button
                      type="button"
                      className={`btn sm ${isPending ? 'primary' : 'secondary'}`}
                      onClick={() => handleOpenReport(report)}
                      disabled={isBusy || fetchingDetail}
                    >
                      {isPending ? '검토 및 조치' : '상세 보기'}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* 모달 */}
      {activeModalReport && (
        <ReportDetailModal
          report={activeModalReport}
          busy={busyId === activeModalReport.id}
          onClose={() => setActiveModalReport(null)}
          onResolve={activeModalReport.status === 'PENDING' ? handleResolve : undefined}
        />
      )}
    </>
  )
}

// ---------- LiveReports (실서버 연동 컨테이너) ----------

export function LiveReports({ onInvalidate }: { onInvalidate?: () => void } = {}) {
  const session = useSession()
  const live = useLive()
  const { toast, region } = useToast()
  const [query, setQuery] = useState<{page: number; status: 'ALL' | ReportStatus; target: 'ALL' | ReportTargetType}>({page:0,status:'PENDING',target:'ALL'})
  const [paging, setPaging] = useState({hasNext:false,total:0})
  const [reports, setReports] = useState<ReportItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const loadReports = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true)
      setError(null)
      const api = adminEndpoints(session.request)
      api
        .reports({ page: query.page, size: 50, status: query.status === 'ALL' ? undefined : query.status, targetType: query.target === 'ALL' ? undefined : query.target }, signal)
        .then((page) => {
          if (signal?.aborted) return
          setPaging({hasNext:page.hasNext,total:page.totalElements})
          setReports(page.content)
          setLoading(false)
        })
        .catch((err) => {
          if (signal?.aborted) return
          if (isForbidden(err)) {
            setError('신고 내역을 조회할 권한이 없어요.')
          } else if (err instanceof ApiError) {
            setError(err.message)
          } else {
            setError('신고 목록을 불러오지 못했어요.')
          }
          setLoading(false)
        })
    },
    [session, query],
  )

  useEffect(() => {
    const controller = new AbortController()
    loadReports(controller.signal)
    return () => controller.abort()
  }, [loadReports])

  const handleResolve = async (id: number, body: ReportResolveBody) => {
    setBusyId(id)
    try {
      const api = adminEndpoints(session.request)
      const updated = await api.resolveReport(id, body)
      setReports((prev) => prev.map((r) => (r.id === id ? updated : r)))
      // 상태 필터에서 빠진 신고가 서버 offset을 이동시키므로 첫 페이지부터 다시 읽는다.
      setQuery(q => ({ ...q, page: 0 }))
      toast(body.action === 'DISMISS' ? '신고를 기각 처리했어요.' : '신고 조치를 완료했어요.')
      live?.invalidate()
      onInvalidate?.()
    } finally {
      setBusyId(null)
    }
  }

  const handleGetDetail = async (id: number) => {
    const api = adminEndpoints(session.request)
    return await api.report(id)
  }

  return (
    <>
      <p className="sub">서버 필터 결과 총 {paging.total}건 · {query.page + 1}페이지. 아래 상태별 건수와 검색은 현재 페이지 기준이에요.</p>
      <div className="toolbar"><button className="btn secondary" disabled={loading || query.page === 0} onClick={() => setQuery(q => ({...q,page:q.page-1}))}>이전 페이지</button><button className="btn secondary" disabled={loading || !paging.hasNext} onClick={() => setQuery(q => ({...q,page:q.page+1}))}>다음 페이지</button></div>
      <ReportsView
        onFilterChange={(status, target) => setQuery({page:0,status,target})}
        reports={reports}
        loading={loading}
        error={error}
        onReload={() => loadReports()}
        onResolveReport={handleResolve}
        busyId={busyId}
        onOpenReportDetail={handleGetDetail}
      />
      {region}
    </>
  )
}

// ---------- DemoReports (데모 모드 컨테이너) ----------

export function DemoReports() {
  const { toast, region } = useToast()
  const [reports, setReports] = useState<ReportItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const loadReports = useCallback(() => {
    setLoading(true)
    setError(null)
    mockApi
      .listReports()
      .then((data) => {
        setReports(data)
        setLoading(false)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : '신고 목록을 불러오지 못했어요.')
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    loadReports()
  }, [loadReports])

  const handleResolve = async (id: number, body: ReportResolveBody) => {
    setBusyId(id)
    try {
      const updated = await mockApi.resolveReport(id, body)
      setReports((prev) => prev.map((r) => (r.id === id ? updated : r)))
      toast(body.action === 'DISMISS' ? '신고를 기각 처리했어요 (데모).' : '신고 조치를 완료했어요 (데모).')
    } finally {
      setBusyId(null)
    }
  }

  const handleGetDetail = async (id: number) => {
    return await mockApi.getReport(id)
  }

  return (
    <>
      <ReportsView
        reports={reports}
        loading={loading}
        error={error}
        onReload={loadReports}
        onResolveReport={handleResolve}
        busyId={busyId}
        onOpenReportDetail={handleGetDetail}
      />
      {region}
    </>
  )
}
