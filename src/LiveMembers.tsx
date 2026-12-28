import { useRef, useState, type FormEvent } from 'react'
import { adminEndpoints, ApiError, type MemberStatusResponse } from './adminApi'
import { fmtDateOrDash, parsePositiveId, SUSPEND_DAY_OPTIONS } from './liveFormat'
import { useSession } from './sessionContext'
import { Badge, ConfirmDialog, Icon, useTitle, useToast } from './ui'

type PendingMemberAction =
  | { kind: 'suspend'; memberId: number; days: number }
  | { kind: 'unsuspend'; memberId: number }

export function LiveMembers() {
  useTitle('회원 관리')
  const session = useSession()
  const { toast, region } = useToast()

  const [inputMemberId, setInputMemberId] = useState('')
  const [suspendDays, setSuspendDays] = useState<number>(7)
  const [busy, setBusy] = useState(false)
  const [actionResult, setActionResult] = useState<MemberStatusResponse | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingMemberAction | null>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [unknownAction, setUnknownAction] = useState<PendingMemberAction | null>(null)
  const inFlight = useRef(false)

  const handleRequestSuspend = (e: FormEvent) => {
    e.preventDefault()
    if (busy || unknownAction) return
    const id = parsePositiveId(inputMemberId)
    if (!id) {
      setFormError('유효한 회원 ID를 입력해 주세요.')
      return
    }
    setFormError(null)
    setDialogError(null)
    setPendingAction({ kind: 'suspend', memberId: id, days: suspendDays })
  }

  const handleRequestUnsuspend = () => {
    if (busy || unknownAction) return
    const id = parsePositiveId(inputMemberId)
    if (!id) {
      setFormError('정지를 해제할 회원 ID를 입력해 주세요.')
      return
    }
    setFormError(null)
    setDialogError(null)
    setPendingAction({ kind: 'unsuspend', memberId: id })
  }

  const handleConfirmAction = async () => {
    if (!pendingAction || busy || unknownAction || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setDialogError(null)
    const action = pendingAction
    try {
      const api = adminEndpoints(session.request)
      if (action.kind === 'suspend') {
        const res = await api.suspendMember(action.memberId, action.days)
        setActionResult(res)
        setPendingAction(null)
        toast(`${res.name} (#${res.memberId}) 회원을 ${action.days}일간 이용 정지했습니다.`)
      } else {
        const res = await api.unsuspendMember(action.memberId)
        setActionResult(res)
        setPendingAction(null)
        toast(`${res.name} (#${res.memberId}) 회원의 정지를 해제했습니다.`)
      }
    } catch (err) {
      if (err instanceof ApiError && err.outcomeUnknown) {
        setUnknownAction(action)
        setDialogError(
          '요청이 서버에서 처리됐는지 확인하지 못했어요. 중복 처리를 막으려고 다시 보내지 않았어요. 회원 상태를 확인한 뒤 잠금을 해제해 주세요.',
        )
      } else if (action.kind === 'suspend' && err instanceof ApiError && err.status === 409) {
        setDialogError('관리자 또는 이미 탈퇴한 회원은 정지할 수 없습니다. (409 CANNOT_SUSPEND_MEMBER)')
      } else if (err instanceof ApiError || err instanceof Error) {
        setDialogError(err.message)
      } else {
        setDialogError(
          action.kind === 'suspend' ? '회원 이용 정지 요청에 실패했습니다.' : '이용 정지 해제 요청에 실패했습니다.',
        )
      }
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const locked = unknownAction !== null

  return (
    <>
      <header className="page-head row">
        <div>
          <h1 className="display">회원 관리</h1>
          <p className="sub">회원 계정 정지 및 해제 관리</p>
        </div>
      </header>

      {unknownAction && (
        <div role="alert" className="card error-panel">
          <p>
            회원 #{unknownAction.memberId}의 {unknownAction.kind === 'suspend' ? '이용 정지' : '정지 해제'} 처리 결과를
            확인하지 못했어요. 중복 처리를 막으려고 추가 요청을 잠갔어요. 실제 계정 상태를 확인한 뒤 잠금을 해제해 주세요.
          </p>
          <button type="button" className="btn secondary" onClick={() => setUnknownAction(null)}>
            상태 확인 완료 (잠금 해제)
          </button>
        </div>
      )}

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

      <section className="card member-lookup-card">
        <h2 className="section-title">회원 ID 직접 조치</h2>

        {formError && (
          <div className="error-banner" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={handleRequestSuspend} className="lookup-form" noValidate>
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
                disabled={busy || locked}
              />
            </div>

            <div className="field">
              <label htmlFor="suspendDaysSelect">정지 기간</label>
              <select
                id="suspendDaysSelect"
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
          </div>

          <div className="form-actions-row">
            <button
              type="button"
              className="btn secondary"
              onClick={handleRequestUnsuspend}
              disabled={busy || locked || !inputMemberId.trim()}
            >
              정지 즉시 해제
            </button>
            <button
              type="submit"
              className="btn primary"
              disabled={busy || locked || !inputMemberId.trim()}
            >
              {busy ? '처리 중...' : `${suspendDays}일 이용 정지 실행`}
            </button>
          </div>
        </form>
      </section>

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
              <b>{fmtDateOrDash(actionResult.suspendedUntil)}</b>
            </div>
          </div>
        </section>
      )}

      {pendingAction && (
        <ConfirmDialog
          title={
            pendingAction.kind === 'suspend'
              ? `회원 #${pendingAction.memberId}을(를) ${pendingAction.days}일간 이용 정지할까요?`
              : `회원 #${pendingAction.memberId}의 이용 정지를 해제할까요?`
          }
          body={
            <div>
              {dialogError && (
                <div className="error-banner" role="alert">
                  {dialogError}
                </div>
              )}
              {pendingAction.kind === 'suspend' ? (
                <p>
                  이용 정지를 실행하면 해당 회원의 로그인이 즉시 차단되고 리프레시 토큰이 삭제돼요.
                  회원 이름은 처리 완료 뒤에야 확인되므로 회원 ID(#{pendingAction.memberId})를 다시 한 번 확인해 주세요.
                </p>
              ) : (
                <p>
                  정지 해제 API를 호출하면 해당 회원은 즉시 정상 상태가 되며 다시 로그인할 수 있습니다.
                </p>
              )}
            </div>
          }
          confirmLabel={pendingAction.kind === 'suspend' ? '이용 정지 확정' : '정지 해제 실행'}
          busy={busy}
          confirmDisabled={locked}
          onCancel={() => {
            setPendingAction(null)
            setDialogError(null)
          }}
          onConfirm={() => void handleConfirmAction()}
        />
      )}

      {region}
    </>
  )
}
