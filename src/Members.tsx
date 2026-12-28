import { useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ApiError } from './adminApi'
import { mockApi, type AdminMemberItem } from './data'
import { fmtDate, SUSPEND_DAY_OPTIONS } from './liveFormat'
import { LiveMembers } from './LiveMembers'
import { Badge, ConfirmDialog, Icon, useTitle, useToast } from './ui'
import { useLoader } from './useLoader'
import { useModalDialog } from './useModalFocus'

export { LiveMembers }

// ---------- 이용 정지 설정 모달 ----------

interface MemberSuspendModalProps {
  memberId: number
  memberName: string
  busy: boolean
  onClose: () => void
  onSubmit: (days: number) => Promise<void>
}

export function MemberSuspendModal({
  memberId,
  memberName,
  busy,
  onClose,
  onSubmit,
}: MemberSuspendModalProps) {
  const [days, setDays] = useState<number>(7)
  const [error, setError] = useState<string | null>(null)
  const [unknownOutcome, setUnknownOutcome] = useState(false)
  const inFlight = useRef(false)
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const daysId = useId()

  const { onKeyDown } = useModalDialog(ref, {
    busy,
    lockFocus: unknownOutcome,
    onClose,
    initialFocusSelector: 'select:not(:disabled), button:not(:disabled)',
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || unknownOutcome || inFlight.current) return
    inFlight.current = true
    setError(null)
    try {
      await onSubmit(days)
    } catch (err) {
      if (err instanceof ApiError && err.outcomeUnknown) {
        setUnknownOutcome(true)
        setError('처리 결과를 확인할 수 없어요. 중복 처리를 막으려고 다시 보내지 않았어요.')
      } else if (err instanceof ApiError || err instanceof Error) {
        setError(err.message)
      } else {
        setError('이용 정지를 처리하지 못했어요.')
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
        className="card dialog member-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <header className="page-head">
          <h2 id={titleId} className="display">
            회원 이용 정지
          </h2>
          <p className="sub">
            대상: <b>{memberName}</b> (회원 ID: #{memberId})
          </p>
        </header>

        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="field-group">
          <div className="field">
            <label htmlFor={daysId}>정지 기간 선택</label>
            <select
              id={daysId}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              disabled={busy || unknownOutcome}
            >
              {SUSPEND_DAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="warn-box">
            <small>
              이용 정지 시 해당 회원은 즉시 로그인이 차단되며 (403 ACCOUNT_SUSPENDED), 새 토큰 발급 및 서비스 이용이 중단됩니다.
            </small>
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>
              취소
            </button>
            <button type="submit" className="btn primary" disabled={busy || unknownOutcome} aria-busy={busy}>
              {busy ? '처리 중...' : `${days}일 정지 적용`}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}

// ---------- DemoMembersView (데모 모드 프레젠테이션) ----------

interface DemoMembersViewProps {
  members: AdminMemberItem[]
  loading: boolean
  error: string | null
  onReload: () => void
  onSuspend: (memberId: number, days: number) => Promise<void>
  onUnsuspend: (memberId: number) => Promise<void>
  busyId: number | null
}

export function DemoMembersView({
  members,
  loading,
  error,
  onReload,
  onSuspend,
  onUnsuspend,
  busyId,
}: DemoMembersViewProps) {
  useTitle('회원 관리')
  const [roleFilter, setRoleFilter] = useState<'all' | 'USER' | 'PROVIDER' | 'ADMIN'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'SUSPENDED' | 'WITHDRAWN'>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const [suspendingMember, setSuspendingMember] = useState<AdminMemberItem | null>(null)
  const [unsuspendingMember, setUnsuspendingMember] = useState<AdminMemberItem | null>(null)
  const [unsuspendError, setUnsuspendError] = useState<string | null>(null)
  const [unsuspendUnknown, setUnsuspendUnknown] = useState(false)

  const stats = useMemo(() => {
    let users = 0
    let providers = 0
    let suspended = 0
    for (const m of members) {
      if (m.role === 'USER') users++
      if (m.role === 'PROVIDER') providers++
      if (m.status === 'SUSPENDED') suspended++
    }
    return { users, providers, suspended, total: members.length }
  }, [members])

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false
      if (statusFilter !== 'all' && m.status !== statusFilter) return false
      if (q) {
        const matchName = m.name.toLowerCase().includes(q)
        const matchEmail = m.email.toLowerCase().includes(q)
        const matchId = String(m.id).includes(q)
        if (!matchName && !matchEmail && !matchId) return false
      }
      return true
    })
  }, [members, roleFilter, statusFilter, searchQuery])

  const handleConfirmUnsuspend = async () => {
    if (!unsuspendingMember || unsuspendUnknown) return
    setUnsuspendError(null)
    try {
      await onUnsuspend(unsuspendingMember.id)
      setUnsuspendingMember(null)
    } catch (err) {
      if (err instanceof ApiError && err.outcomeUnknown) {
        setUnsuspendUnknown(true)
        setUnsuspendError('처리 결과를 확인할 수 없어요. 중복 처리를 막으려고 다시 보내지 않았어요.')
      } else if (err instanceof Error) {
        setUnsuspendError(err.message)
      } else {
        setUnsuspendError('이용 정지 해제에 실패했어요.')
      }
    }
  }

  return (
    <>
      <header className="page-head row">
        <div>
          <h1 className="display">회원 관리</h1>
          <p className="sub">회원 목록을 확인하고, 비정상 활동 회원의 이용 정지 및 해제를 관리해요.</p>
        </div>
      </header>

      <section className="kpis" aria-label="회원 통계">
        <div className="card kpi">
          <span className="sub">전체 회원</span>
          <b>{stats.total}</b>
          <small className="sub">등록된 계정 수</small>
        </div>
        <div className="card kpi">
          <span className="sub">공간 제공자</span>
          <b>{stats.providers}</b>
          <small className="sub">호스트 회원</small>
        </div>
        <div className="card kpi">
          <span className="sub">일반 이용자</span>
          <b>{stats.users}</b>
          <small className="sub">대관 및 커뮤니티 이용</small>
        </div>
        <div className="card kpi">
          <span className="sub">이용 정지 회원</span>
          <b className={stats.suspended > 0 ? 'danger' : ''}>{stats.suspended}</b>
          <small className="sub">활동 제한 계정</small>
        </div>
      </section>

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="회원 역할 필터">
          <button
            role="tab"
            aria-selected={roleFilter === 'all'}
            className={roleFilter === 'all' ? 'tab active' : 'tab'}
            onClick={() => setRoleFilter('all')}
          >
            전체 ({members.length})
          </button>
          <button
            role="tab"
            aria-selected={roleFilter === 'PROVIDER'}
            className={roleFilter === 'PROVIDER' ? 'tab active' : 'tab'}
            onClick={() => setRoleFilter('PROVIDER')}
          >
            공간 제공자 ({stats.providers})
          </button>
          <button
            role="tab"
            aria-selected={roleFilter === 'USER'}
            className={roleFilter === 'USER' ? 'tab active' : 'tab'}
            onClick={() => setRoleFilter('USER')}
          >
            일반 이용자 ({stats.users})
          </button>
          <button
            role="tab"
            aria-selected={roleFilter === 'ADMIN'}
            className={roleFilter === 'ADMIN' ? 'tab active' : 'tab'}
            onClick={() => setRoleFilter('ADMIN')}
          >
            관리자
          </button>
        </div>

        <div className="filter-controls">
          <select
            className="select-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            aria-label="회원 상태 필터"
          >
            <option value="all">전체 상태</option>
            <option value="ACTIVE">정상 활동</option>
            <option value="SUSPENDED">이용 정지</option>
            <option value="WITHDRAWN">탈퇴</option>
          </select>

          <div className="search-wrap">
            <Icon name="search" />
            <input
              type="search"
              placeholder="회원 이름, 이메일, 회원 ID 검색"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="회원 검색"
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
          <p>회원 목록을 불러오는 중이에요...</p>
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

      {!loading && !error && filteredMembers.length === 0 && (
        <div className="card empty-panel">
          <p>검색 조건에 맞는 회원이 없어요.</p>
        </div>
      )}

      {!loading && !error && filteredMembers.length > 0 && (
        <div className="members-list">
          {filteredMembers.map((member) => {
            const isSuspended = member.status === 'SUSPENDED'
            const isWithdrawn = member.status === 'WITHDRAWN'
            const isAdmin = member.role === 'ADMIN'
            const isBusy = busyId === member.id

            return (
              <article key={member.id} className={`card member-card ${member.status.toLowerCase()}`}>
                <div className="member-card-main">
                  <div className="member-avatar" aria-hidden="true">
                    {member.name.slice(0, 1)}
                  </div>
                  <div className="member-info">
                    <div className="member-name-row">
                      <b className="member-name">{member.name}</b>
                      <span className="member-id-tag">#{member.id}</span>
                      <span className={`role-badge ${member.role.toLowerCase()}`}>
                        {member.role === 'ADMIN' ? '관리자' : member.role === 'PROVIDER' ? '제공자' : '이용자'}
                      </span>
                      {isSuspended ? (
                        <Badge warn>이용 정지</Badge>
                      ) : isWithdrawn ? (
                        <span className="pill-muted">탈퇴</span>
                      ) : (
                        <span className="status-active-badge">정상</span>
                      )}
                    </div>
                    <div className="member-sub-info">
                      <span>{member.email}</span>
                      <span className="divider">·</span>
                      <span>가입일: {fmtDate(member.createdAt)}</span>
                      {member.role === 'PROVIDER' && member.spaceCount !== undefined && (
                        <>
                          <span className="divider">·</span>
                          <span>등록 공간: {member.spaceCount}개</span>
                        </>
                      )}
                      {member.reportCount !== undefined && member.reportCount > 0 && (
                        <>
                          <span className="divider">·</span>
                          <span className="danger-text">신고 접수: {member.reportCount}건</span>
                        </>
                      )}
                    </div>
                    {isSuspended && member.suspendedUntil && (
                      <div className="suspended-notice">
                        정지 기한: <b>{fmtDate(member.suspendedUntil)}</b>까지 (로그인 차단 중)
                      </div>
                    )}
                  </div>
                </div>

                <div className="member-card-actions">
                  {isAdmin ? (
                    <span className="admin-protected-text">관리자 계정</span>
                  ) : isWithdrawn ? (
                    <span className="pill-muted">탈퇴한 회원</span>
                  ) : isSuspended ? (
                    <button
                      type="button"
                      className="btn primary sm"
                      onClick={() => {
                        setUnsuspendError(null)
                        setUnsuspendUnknown(false)
                        setUnsuspendingMember(member)
                      }}
                      disabled={isBusy}
                    >
                      {isBusy ? '처리 중...' : '정지 해제'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn secondary sm warn-btn"
                      onClick={() => setSuspendingMember(member)}
                      disabled={isBusy}
                    >
                      {isBusy ? '처리 중...' : '이용 정지'}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {suspendingMember && (
        <MemberSuspendModal
          memberId={suspendingMember.id}
          memberName={suspendingMember.name}
          busy={busyId === suspendingMember.id}
          onClose={() => setSuspendingMember(null)}
          onSubmit={async (days) => {
            await onSuspend(suspendingMember.id, days)
            setSuspendingMember(null)
          }}
        />
      )}

      {unsuspendingMember && (
        <ConfirmDialog
          title={`${unsuspendingMember.name} 회원의 정지를 해제할까요?`}
          body={
            <div>
              {unsuspendError && (
                <div className="error-banner" role="alert">
                  {unsuspendError}
                </div>
              )}
              <p>
                정지 상태를 해제하면 해당 회원은 즉시 정상적으로 로그인 및 서비스를 이용할 수 있습니다.
              </p>
            </div>
          }
          confirmLabel="정지 해제"
          busy={busyId === unsuspendingMember.id}
          confirmDisabled={unsuspendUnknown}
          onCancel={() => {
            setUnsuspendingMember(null)
            setUnsuspendError(null)
            setUnsuspendUnknown(false)
          }}
          onConfirm={() => void handleConfirmUnsuspend()}
        />
      )}
    </>
  )
}

// ---------- DemoMembers (데모 모드 컨테이너) ----------

export function DemoMembers() {
  const { toast, region } = useToast()
  const [busyId, setBusyId] = useState<number | null>(null)
  const { state, reload, setData } = useLoader(() => mockApi.listMembers(), [])

  const loading = state.status === 'loading'
  const error =
    state.status === 'error'
      ? state.error instanceof Error
        ? state.error.message
        : '회원 목록을 불러오지 못했어요.'
      : null
  const members = state.status === 'ready' ? state.data : []

  const handleSuspend = async (memberId: number, days: number) => {
    setBusyId(memberId)
    try {
      const res = await mockApi.suspendMember(memberId, days)
      setData((prev) =>
        prev.map((m) =>
          m.id === memberId
            ? { ...m, status: 'SUSPENDED', suspendedUntil: res.suspendedUntil }
            : m,
        ),
      )
      toast(`${res.name} 회원을 ${days}일간 이용 정지했어요 (데모).`)
    } finally {
      setBusyId(null)
    }
  }

  const handleUnsuspend = async (memberId: number) => {
    setBusyId(memberId)
    try {
      const res = await mockApi.unsuspendMember(memberId)
      setData((prev) =>
        prev.map((m) =>
          m.id === memberId
            ? { ...m, status: 'ACTIVE', suspendedUntil: null }
            : m,
        ),
      )
      toast(`${res.name} 회원의 이용 정지를 해제했어요 (데모).`)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <DemoMembersView
        members={members}
        loading={loading}
        error={error}
        onReload={reload}
        onSuspend={handleSuspend}
        onUnsuspend={handleUnsuspend}
        busyId={busyId}
      />
      {region}
    </>
  )
}
