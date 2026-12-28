import { useEffect, useMemo, useRef, useState } from 'react'
import {
  adminEndpoints,
  ApiError,
  isForbidden,
  REPORT_ACTION_LABELS,
  REPORT_REASON_LABELS,
  REPORT_TARGET_TYPE_LABELS,
  REPORT_TARGET_TYPES,
  type ReportItem,
  type ReportResolveBody,
  type ReportStatus,
  type ReportTargetType,
} from './adminApi'
import { mockApi } from './data'
import { useLive } from './LiveContext'
import { fmtDate } from './liveFormat'
import { isDeletedReportTarget, ReportDetailModal, reportDetailText, reportTargetSummary } from './ReportDetailModal'
import { useSession } from './sessionContext'
import { Badge, Icon, useTitle, useToast } from './ui'
import { useLoader } from './useLoader'

export { ReportDetailModal }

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
  const [fetchingDetailId, setFetchingDetailId] = useState<number | null>(null)
  const [mutationUnknown, setMutationUnknown] = useState(false)
  const openingRef = useRef(false)
  const detailSeqRef = useRef(0)
  const modalOpenerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    setMutationUnknown(false)
  }, [reports])

  // 탭·대상 필터가 바뀌거나 언마운트되면 진행 중인 상세 조회 결과를 무시한다.
  useEffect(() => {
    detailSeqRef.current++
    openingRef.current = false
    setFetchingDetailId(null)
    return () => {
      detailSeqRef.current++
      openingRef.current = false
    }
  }, [statusTab, targetTypeFilter])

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

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return reports.filter((r) => {
      if (statusTab !== 'ALL' && r.status !== statusTab) return false
      if (targetTypeFilter !== 'ALL' && r.targetType !== targetTypeFilter) return false
      if (q) {
        const matchesSummary = reportTargetSummary(r).toLowerCase().includes(q)
        const matchesOwner = (r.ownerName ?? '').toLowerCase().includes(q)
        const matchesReporter = r.reporterName.toLowerCase().includes(q)
        const matchesDetail = reportDetailText(r).toLowerCase().includes(q)
        const matchesReason = REPORT_REASON_LABELS[r.reason].toLowerCase().includes(q)
        if (!matchesSummary && !matchesOwner && !matchesReporter && !matchesDetail && !matchesReason) return false
      }
      return true
    })
  }, [reports, statusTab, targetTypeFilter, searchQuery])

  const handleOpenReport = async (report: ReportItem, triggerEl: HTMLElement | null) => {
    if (openingRef.current) return
    modalOpenerRef.current = triggerEl
    if (onOpenReportDetail) {
      openingRef.current = true
      const seq = ++detailSeqRef.current
      setFetchingDetailId(report.id)
      try {
        const full = await onOpenReportDetail(report.id)
        if (seq !== detailSeqRef.current) return
        if (!full) throw new Error('Missing detail')
        setActiveModalReport(full)
        setDetailError(null)
      } catch {
        if (seq === detailSeqRef.current) {
          setDetailError('신고 상세를 불러오지 못했어요. 다시 조회한 뒤 조치해 주세요.')
        }
      } finally {
        if (seq === detailSeqRef.current) {
          openingRef.current = false
          setFetchingDetailId(null)
        }
      }
    } else {
      setActiveModalReport(report)
    }
  }

  const handleResolve = async (body: ReportResolveBody) => {
    if (!activeModalReport || mutationUnknown) return
    try {
      await onResolveReport(activeModalReport.id, body)
      setActiveModalReport(null)
    } catch (err) {
      if (err instanceof ApiError && err.outcomeUnknown) setMutationUnknown(true)
      throw err
    }
  }

  return (
    <>
      <header className="page-head row">
        <div>
          <h1 className="display">신고 센터</h1>
          <p className="sub">접수된 신고 내역을 검토하고 대상 숨김 및 회원 이용 정지를 조치해요.</p>
        </div>
      </header>

      {mutationUnknown && (
        <div role="alert" className="card error-panel">
          <p>신고 조치 결과를 확인하지 못했어요. 중복 처리를 막으려고 목록을 새로고침해 반영 여부를 확인한 뒤 다시 진행해 주세요.</p>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setActiveModalReport(null)
              onReload()
            }}
          >
            목록 새로고침
          </button>
        </div>
      )}

      {detailError && <p role="alert" className="error">{detailError}</p>}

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

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="신고 상태 필터">
          <button
            role="tab"
            aria-selected={statusTab === 'ALL'}
            className={statusTab === 'ALL' ? 'tab active' : 'tab'}
            onClick={() => {
              setStatusTab('ALL')
              onFilterChange?.('ALL', targetTypeFilter)
            }}
          >
            전체 ({stats.total})
          </button>
          <button
            role="tab"
            aria-selected={statusTab === 'PENDING'}
            className={statusTab === 'PENDING' ? 'tab active' : 'tab'}
            onClick={() => {
              setStatusTab('PENDING')
              onFilterChange?.('PENDING', targetTypeFilter)
            }}
          >
            처리 대기 {stats.pending > 0 && <span className="count-badge warn">{stats.pending}</span>}
          </button>
          <button
            role="tab"
            aria-selected={statusTab === 'RESOLVED'}
            className={statusTab === 'RESOLVED' ? 'tab active' : 'tab'}
            onClick={() => {
              setStatusTab('RESOLVED')
              onFilterChange?.('RESOLVED', targetTypeFilter)
            }}
          >
            조치 완료 ({stats.resolved})
          </button>
          <button
            role="tab"
            aria-selected={statusTab === 'DISMISSED'}
            className={statusTab === 'DISMISSED' ? 'tab active' : 'tab'}
            onClick={() => {
              setStatusTab('DISMISSED')
              onFilterChange?.('DISMISSED', targetTypeFilter)
            }}
          >
            기각 ({stats.dismissed})
          </button>
        </div>

        <div className="filter-controls">
          <select
            className="select-filter"
            value={targetTypeFilter}
            onChange={(e) => {
              const target = e.target.value as 'ALL' | ReportTargetType
              setTargetTypeFilter(target)
              onFilterChange?.(statusTab, target)
            }}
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

      {loading && (
        <div className="card loading-panel">
          <p>신고 목록을 불러오는 중이에요...</p>
        </div>
      )}

      {error && !loading && (
        <div className="card error-panel" role="alert">
          <p>{error}</p>
          <button type="button" className="btn secondary sm" onClick={onReload}>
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

      {!loading && !error && filteredReports.length > 0 && (
        <div className="reports-list">
          {filteredReports.map((report) => {
            const isPending = report.status === 'PENDING'
            const isBusy = busyId === report.id
            const isFetching = fetchingDetailId === report.id

            return (
              <article key={report.id} className={`card report-card ${report.status.toLowerCase()}`}>
                <div className="report-card-head">
                  <div className="report-card-title-area">
                    <span className="badge">{REPORT_TARGET_TYPE_LABELS[report.targetType]}</span>
                    <h2 className="report-target-title">
                      {reportTargetSummary(report)}
                      <small className="target-id-sub">
                        #{report.targetId} · {isDeletedReportTarget(report) ? '삭제됨' : report.targetVisible ? '공개 중' : '비공개'}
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
                  <p className="report-summary-text">{reportDetailText(report)}</p>
                </div>

                <div className="report-card-footer">
                  <div className="report-meta-info">
                    <span>
                      피신고자:{' '}
                      {report.ownerName !== null && report.ownerId !== null ? (
                        <>
                          <b>{report.ownerName}</b> (#{report.ownerId})
                          {report.ownerStatus === 'SUSPENDED' && (
                            <span className="status-suspended-badge">정지됨</span>
                          )}
                        </>
                      ) : (
                        <b>삭제된 대상</b>
                      )}
                    </span>
                    <span className="divider">·</span>
                    <span>신고자: {report.reporterName}</span>
                    <span className="divider">·</span>
                    <span>접수: {fmtDate(report.createdAt)}</span>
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
                      onClick={(e) => void handleOpenReport(report, e.currentTarget)}
                      disabled={isBusy || (isPending && mutationUnknown)}
                      aria-busy={isFetching}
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

      {activeModalReport && (
        <ReportDetailModal
          key={activeModalReport.id}
          report={activeModalReport}
          busy={busyId === activeModalReport.id}
          mutationLocked={mutationUnknown}
          returnFocusTo={modalOpenerRef.current}
          onClose={() => setActiveModalReport(null)}
          onResolve={activeModalReport.status === 'PENDING' ? handleResolve : undefined}
        />
      )}
    </>
  )
}

// ---------- LiveReports (실서버 연동 컨테이너) ----------

function reportsErrorText(err: unknown): string {
  if (isForbidden(err)) return '신고 내역을 조회할 권한이 없어요.'
  if (err instanceof ApiError) return err.message
  return '신고 목록을 불러오지 못했어요.'
}

export function LiveReports() {
  const session = useSession()
  const live = useLive()
  const api = useMemo(() => adminEndpoints(session.request), [session])
  const { toast, region } = useToast()
  const [query, setQuery] = useState<{
    page: number
    status: 'ALL' | ReportStatus
    target: 'ALL' | ReportTargetType
  }>({ page: 0, status: 'PENDING', target: 'ALL' })
  const [busyId, setBusyId] = useState<number | null>(null)

  const { state, reload, setData } = useLoader(
    (signal) =>
      api.reports(
        {
          page: query.page,
          size: 50,
          status: query.status === 'ALL' ? undefined : query.status,
          targetType: query.target === 'ALL' ? undefined : query.target,
        },
        signal,
      ),
    [api, query],
  )

  const loading = state.status === 'loading'
  const error = state.status === 'error' ? reportsErrorText(state.error) : null
  const reports = state.status === 'ready' ? state.data.content : []
  const paging = state.status === 'ready' ? { hasNext: state.data.hasNext, total: state.data.totalElements } : { hasNext: false, total: 0 }

  const handleResolve = async (id: number, body: ReportResolveBody) => {
    setBusyId(id)
    try {
      const updated = await api.resolveReport(id, body)
      setData((prev) => ({
        ...prev,
        content: prev.content.map((r) => (r.id === id ? updated : r)),
      }))
      // 상태 필터에서 빠진 신고가 서버 offset을 이동시키므로 첫 페이지부터 다시 읽는다.
      if (query.page === 0) reload()
      else setQuery((q) => ({ ...q, page: 0 }))
      toast(body.action === 'DISMISS' ? '신고를 기각 처리했어요.' : '신고 조치를 완료했어요.')
      live?.invalidate()
    } finally {
      setBusyId(null)
    }
  }

  const handleGetDetail = async (id: number) => {
    return await api.report(id)
  }

  return (
    <>
      <p className="sub">
        서버 필터 결과 총 {paging.total}건 · {query.page + 1}페이지. 아래 상태별 건수와 검색은 현재 페이지 기준이에요.
      </p>
      <div className="toolbar">
        <button
          type="button"
          className="btn secondary"
          disabled={loading || query.page === 0}
          onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}
        >
          이전 페이지
        </button>
        <button
          type="button"
          className="btn secondary"
          disabled={loading || !paging.hasNext}
          onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}
        >
          다음 페이지
        </button>
      </div>
      <ReportsView
        onFilterChange={(status, target) => setQuery({ page: 0, status, target })}
        reports={reports}
        loading={loading}
        error={error}
        onReload={reload}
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
  const [busyId, setBusyId] = useState<number | null>(null)
  const { state, reload, setData } = useLoader(() => mockApi.listReports(), [])

  const loading = state.status === 'loading'
  const error =
    state.status === 'error'
      ? state.error instanceof Error
        ? state.error.message
        : '신고 목록을 불러오지 못했어요.'
      : null
  const reports = state.status === 'ready' ? state.data : []

  const handleResolve = async (id: number, body: ReportResolveBody) => {
    setBusyId(id)
    try {
      const updated = await mockApi.resolveReport(id, body)
      setData((prev) => prev.map((r) => (r.id === id ? updated : r)))
      toast(body.action === 'DISMISS' ? '신고를 기각 처리했어요 (데모).' : '신고 조치를 완료했어요 (데모).')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <ReportsView
        reports={reports}
        loading={loading}
        error={error}
        onReload={reload}
        onResolveReport={handleResolve}
        busyId={busyId}
        onOpenReportDetail={(id) => mockApi.getReport(id)}
      />
      {region}
    </>
  )
}
