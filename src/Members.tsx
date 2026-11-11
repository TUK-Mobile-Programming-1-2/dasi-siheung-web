import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  adminEndpoints,
  ApiError,
  type MemberStatusResponse,
} from './adminApi'
import { mockApi, type AdminMemberItem } from './data'
import { useSession } from './sessionContext'
import { Badge, ConfirmDialog, Icon, useTitle, useToast } from './ui'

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
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const daysId = useId()

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const root = document.getElementById('root') ?? document.body.firstElementChild
    root?.setAttribute('inert', '')
    ref.current?.querySelector<HTMLElement>('select, button')?.focus()
    return () => {
      root?.removeAttribute('inert')
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) return onClose()
    if (e.key !== 'Tab') return
    const focusable = [
      ...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled)'),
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
    setError(null)
    try {
      await onSubmit(days)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else if (err instanceof Error) {
        setError(err.message)
      } else {
        setError('이용 정지를 처리하지 못했어요.')
      }
    }
  }

  return createPortal(
    <div className="scrim" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div
        ref={ref}
        className="card dialog member-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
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
              disabled={busy}
            >
              <option value={7}>7일 (1주일)</option>
              <option value={14}>14일 (2주일)</option>
              <option value={30}>30일 (1개월)</option>
              <option value={90}>90일 (3개월)</option>
              <option value={365}>365일 (1년)</option>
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
            <button type="submit" className="btn primary" disabled={busy}>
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

  // 모달 상태
  const [suspendingMember, setSuspendingMember] = useState<AdminMemberItem | null>(null)
  const [unsuspendingMember, setUnsuspendingMember] = useState<AdminMemberItem | null>(null)

  // 상단 지표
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

  // 필터링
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

  const formatDate = (iso: string) => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  }

  return (
    <>
      <header className="page-head row">
        <div>
          <h1 className="display">회원 관리</h1>
          <p className="sub">회원 목록을 확인하고, 비정상 활동 회원의 이용 정지 및 해제를 관리해요.</p>
        </div>
      </header>

      {/* KPI 지표 */}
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

      {/* 툴바 */}
      <div className="toolbar">
        {/* 역할 탭 */}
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

        {/* 상태 필터 및 검색 */}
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
          <button className="btn secondary sm" onClick={onReload}>
            다시 시도
          </button>
        </div>
      )}

      {!loading && !error && filteredMembers.length === 0 && (
        <div className="card empty-panel">
          <p>검색 조건에 맞는 회원이 없어요.</p>
        </div>
      )}

      {/* 회원 목록 */}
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
                      <span>가입일: {formatDate(member.createdAt)}</span>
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
                        정지 기한: <b>{formatDate(member.suspendedUntil)}</b>까지 (로그인 차단 중)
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
                      onClick={() => setUnsuspendingMember(member)}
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

      {/* 이용 정지 모달 */}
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

      {/* 정지 해제 확인 다이얼로그 */}
      {unsuspendingMember && (
        <ConfirmDialog
          title={`${unsuspendingMember.name} 회원의 정지를 해제할까요?`}
          body={
            <p>
              정지 상태를 해제하면 해당 회원은 즉시 정상적으로 로그인 및 서비스를 이용할 수 있습니다.
            </p>
          }
          confirmLabel="정지 해제"
          busy={busyId === unsuspendingMember.id}
          onCancel={() => setUnsuspendingMember(null)}
          onConfirm={async () => {
            await onUnsuspend(unsuspendingMember.id)
            setUnsuspendingMember(null)
          }}
        />
      )}
    </>
  )
}

// ---------- LiveMembersView (실서버 모드 화면) ----------

export function LiveMembers() {
  useTitle('회원 관리')
  const session = useSession()
  const { toast, region } = useToast()

  const [inputMemberId, setInputMemberId] = useState('')
  const [suspendDays, setSuspendDays] = useState<number>(7)
  const [busy, setBusy] = useState(false)
  const [actionResult, setActionResult] = useState<MemberStatusResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [confirmUnsuspend, setConfirmUnsuspend] = useState<number | null>(null)

  const handleSuspend = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = inputMemberId.trim()
    const id = /^[1-9]\d{0,15}$/.test(trimmed) ? Number(trimmed) : null
    if (!id || !Number.isSafeInteger(id)) {
      setErrorMessage('유효한 회원 ID를 입력해 주세요.')
      return
    }
    setBusy(true)
    setErrorMessage(null)
    setActionResult(null)

    try {
      const api = adminEndpoints(session.request)
      const res = await api.suspendMember(id, suspendDays)
      setActionResult(res)
      toast(`${res.name} (#${res.memberId}) 회원을 ${suspendDays}일간 이용 정지했습니다.`)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setErrorMessage('관리자 또는 이미 탈퇴한 회원은 정지할 수 없습니다. (409 CANNOT_SUSPEND_MEMBER)')
        } else {
          setErrorMessage(err.message)
        }
      } else if (err instanceof Error) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('회원 이용 정지 요청에 실패했습니다.')
      }
    } finally {
      setBusy(false)
    }
  }

  const handleUnsuspend = async (id: number) => {
    setBusy(true)
    setErrorMessage(null)
    try {
      const api = adminEndpoints(session.request)
      const res = await api.unsuspendMember(id)
      setActionResult(res)
      setConfirmUnsuspend(null)
      toast(`${res.name} (#${res.memberId}) 회원의 정지를 해제했습니다.`)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else if (err instanceof Error) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('이용 정지 해제 요청에 실패했습니다.')
      }
    } finally {
      setBusy(false)
    }
  }

  const formatDate = (iso: string | null) => {
    if (!iso) return '-'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  }

  return (
    <>
      <header className="page-head row">
        <div>
          <h1 className="display">회원 관리</h1>
          <p className="sub">회원 계정 정지 및 해제 관리</p>
        </div>
      </header>

      {/* 안내 카드 */}
      <section className="card info-box">
        <h2 className="section-title">
          <Icon name="shield" />
          실서버 회원 관리 API 안내
        </h2>
        <p className="sub">
          실서버 백엔드 명세(OpenAPI)는 개인정보 및 보안 규정에 따라 전체 회원 목록 조회를 제공하지 않으며,
          회원 ID 기반의 직접 이용 정지(<code>POST /api/v1/admin/members/&#123;memberId&#125;/suspend</code>) 및
          정지 해제(<code>POST /api/v1/admin/members/&#123;memberId&#125;/unsuspend</code>) API를 제공합니다.
        </p>
        <p className="sub">
          신고 센터나 공간 검수 내역에서 확인된 회원 ID를 아래에 입력하여 계정을 관리해 주세요.
        </p>
      </section>

      {/* 직접 관리 폼 */}
      <section className="card member-lookup-card">
        <h2 className="section-title">회원 ID 직접 조치</h2>

        {errorMessage && (
          <div className="error-banner" role="alert">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSuspend} className="lookup-form" noValidate>
          <div className="field-row">
            <div className="field flex-1">
              <label htmlFor="memberIdInput">회원 ID (숫자)</label>
              <input
                id="memberIdInput"
                type="number"
                placeholder="예: 2"
                value={inputMemberId}
                onChange={(e) => setInputMemberId(e.target.value)}
                min={1}
                required
                disabled={busy}
              />
            </div>

            <div className="field">
              <label htmlFor="suspendDaysSelect">정지 기간</label>
              <select
                id="suspendDaysSelect"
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
          </div>

          <div className="form-actions-row">
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
              const trimmed = inputMemberId.trim()
              const id = /^[1-9]\d{0,15}$/.test(trimmed) ? Number(trimmed) : null
              if (id && Number.isSafeInteger(id)) {
                setErrorMessage(null)
                setConfirmUnsuspend(id)
              } else {
                setErrorMessage('정지를 해제할 회원 ID를 입력해 주세요.')
              }
              }}
              disabled={busy || !inputMemberId.trim()}
            >
              정지 즉시 해제
            </button>
            <button
              type="submit"
              className="btn primary"
              disabled={busy || !inputMemberId.trim()}
            >
              {busy ? '처리 중...' : `${suspendDays}일 이용 정지 실행`}
            </button>
          </div>
        </form>
      </section>

      {/* 최근 조치 결과 카드 */}
      {actionResult && (
        <section className="card result-card">
          <h2 className="section-title">최근 조치 완료 결과</h2>
          <div className="report-grid">
            <div>
              <small className="sub">회원 식별자</small>
              <b>#{actionResult.memberId}</b>
            </div>
            <div>
              <small className="sub">회원명</small>
              <b>{actionResult.name}</b>
            </div>
            <div>
              <small className="sub">현재 계정 상태</small>
              <b>
                {actionResult.status === 'SUSPENDED' ? (
                  <Badge warn>이용 정지</Badge>
                ) : (
                  <span className="status-active-badge">정상</span>
                )}
              </b>
            </div>
            <div>
              <small className="sub">정지 만료일</small>
              <b>{formatDate(actionResult.suspendedUntil)}</b>
            </div>
          </div>
        </section>
      )}

      {/* 정지 해제 다이얼로그 */}
      {confirmUnsuspend !== null && (
        <ConfirmDialog
          title={`회원 #${confirmUnsuspend}의 이용 정지를 해제할까요?`}
          body={
            <p>
              정지 해제 API를 호출하면 해당 회원은 즉시 정상 상태가 되며 다시 로그인할 수 있습니다.
            </p>
          }
          confirmLabel="정지 해제 실행"
          busy={busy}
          onCancel={() => setConfirmUnsuspend(null)}
          onConfirm={() => handleUnsuspend(confirmUnsuspend)}
        />
      )}

      {region}
    </>
  )
}

// ---------- DemoMembers (데모 모드 컨테이너) ----------

export function DemoMembers() {
  const { toast, region } = useToast()
  const [members, setMembers] = useState<AdminMemberItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const loadMembers = useCallback(() => {
    setLoading(true)
    setError(null)
    mockApi
      .listMembers()
      .then((data) => {
        setMembers(data)
        setLoading(false)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : '회원 목록을 불러오지 못했어요.')
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    loadMembers()
  }, [loadMembers])

  const handleSuspend = async (memberId: number, days: number) => {
    setBusyId(memberId)
    try {
      const res = await mockApi.suspendMember(memberId, days)
      setMembers((prev) =>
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
      setMembers((prev) =>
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
        onReload={loadMembers}
        onSuspend={handleSuspend}
        onUnsuspend={handleUnsuspend}
        busyId={busyId}
      />
      {region}
    </>
  )
}
