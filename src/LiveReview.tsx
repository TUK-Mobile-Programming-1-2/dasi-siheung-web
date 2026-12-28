// ADM-02 공간 검수 상세 (실서버 전용).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ApiError,
  CHECKLIST_KEYS,
  isForbidden,
  safeHttpUrl,
  type Checklist,
  type ReviewDecision,
  type SpaceDetail,
} from './adminApi'
import { DECISIONS, REASON_MAX_LENGTH, validateReason, type Decision } from './data'
import { ErrorCard, Skeleton, useRequiredLive } from './LiveContext'
import {
  BUILDING_USE_LABEL,
  COMMERCIAL_THEME_LABEL,
  DECISION_EFFECT,
  fmtBytes,
  fmtDate,
  fmtDateTime,
  label,
  parseSpaceId,
  PROOF_LABEL,
  proofFileName,
  REGION_LABEL,
  reviewedContentKey,
  STATUS_LABEL,
} from './liveFormat'
import { ConfirmDialog, NotFound, useTitle } from './ui'

const PROOF_URL_TTL_MS = 10 * 60 * 1000 // 서버: 증빙 열람용 임시 주소는 10분 뒤 만료
const LEGACY: Record<ReviewDecision, Decision> = { APPROVE: 'approve', REQUEST_REVISION: 'request', HOLD: 'hold' }
const DECISION_ORDER: ReviewDecision[] = ['APPROVE', 'REQUEST_REVISION', 'HOLD']
const EMPTY_CHECKS: Checklist = {
  authorityVerified: false,
  addressMatched: false,
  buildingUnitMatched: false,
  areaMatched: false,
  usageMatched: false,
}

export function LiveReviewRoute() {
  const { id } = useParams()
  const spaceId = parseSpaceId(id)
  if (spaceId === null) return <NotFound inShell />
  return <LiveReview key={spaceId} id={spaceId} />
}

function submitMessage(e: unknown): { message: string; stale: boolean; refresh: boolean; reasonField?: string } {
  if (!(e instanceof ApiError)) return { message: '처리하지 못했어요. 다시 시도해 주세요.', stale: false, refresh: false }
  if (e.outcomeUnknown) {
    return {
      message: '요청이 서버에서 처리됐는지 확인하지 못했어요. 중복 처리를 막으려고 자동으로 다시 보내지 않았어요. 상세를 새로고침해 현재 상태를 확인한 뒤 다시 시도해 주세요.',
      stale: true,
      refresh: true,
    }
  }
  if (isForbidden(e)) return { message: '관리자 권한이 없어 처리하지 못했어요. 다른 계정으로 다시 로그인해 주세요.', stale: false, refresh: false }
  if (e.code === 'INVALID_SPACE_STATUS') {
    return { message: '이미 처리됐거나 검수 대기 상태가 아니라 처리하지 못했어요. 최신 상태를 확인한 뒤 다시 진행해 주세요.', stale: true, refresh: true }
  }
  if (e.code === 'SPACE_NOT_FOUND') return { message: '공간을 찾을 수 없어요. 삭제됐거나 주소가 바뀌었을 수 있어요.', stale: true, refresh: true }
  const fields = e.fieldErrors.map((f) => `${f.field}: ${f.reason}`).join(' · ')
  return {
    message: fields ? `${e.message} (${fields})` : e.message,
    stale: false,
    refresh: e.code === 'SPACE_PROOF_REQUIRED',
    reasonField: e.fieldErrors.find((f) => f.field === 'reason')?.reason,
  }
}

// 상권 테마 보정. 검수 상태와 무관하게 언제든 바꿀 수 있고 다시 검수하지 않는다. 서버 값이 바뀌면 key로 초안을 버린다.
function ThemePanel({ id, current, disabled, onSaved }: { id: number; current: string | null; disabled: boolean; onSaved: () => void }) {
  const { api, toast } = useRequiredLive()
  const [value, setValue] = useState(current ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const options = current && !(current in COMMERCIAL_THEME_LABEL) ? [...Object.keys(COMMERCIAL_THEME_LABEL), current] : Object.keys(COMMERCIAL_THEME_LABEL)
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await api.theme(id, value || null)
      toast(value ? `상권 테마를 '${label(COMMERCIAL_THEME_LABEL, value)}'(으)로 바꿨어요` : '상권 테마를 비웠어요')
      onSaved()
    } catch (e) {
      setError(isForbidden(e) ? '관리자 권한이 없어 저장하지 못했어요.' : e instanceof ApiError ? e.message : '저장하지 못했어요. 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card panel">
      <h2 className="title">상권 테마 보정</h2>
      <div className="field">
        <label htmlFor="theme">상권 테마</label>
        <select id="theme" value={value} disabled={disabled || busy} onChange={(e) => setValue(e.target.value)}>
          <option value="">지정 안 함</option>
          {options.map((t) => <option key={t} value={t}>{label(COMMERCIAL_THEME_LABEL, t)}</option>)}
        </select>
      </div>
      <p className="caption sub">추천·목적 검색 품질을 위한 보정이에요. 저장해도 다시 검수하지 않아요.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn secondary block" onClick={() => void save()} disabled={disabled || busy || value === (current ?? '')} aria-busy={busy}>
        {busy ? '저장 중…' : '테마 저장'}
      </button>
    </section>
  )
}

function LiveReview({ id }: { id: number }) {
  const { api, invalidate, toast } = useRequiredLive()
  const navigate = useNavigate()
  const [detail, setDetail] = useState<SpaceDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [requestedAt, setRequestedAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const [checksReset, setChecksReset] = useState(false)
  const detailRef = useRef<SpaceDetail | null>(null)

  const [decision, setDecision] = useState<ReviewDecision>('APPROVE')
  const [reason, setReason] = useState('')
  const [checks, setChecks] = useState<Checklist>(EMPTY_CHECKS)
  const [touched, setTouched] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [photoFailed, setPhotoFailed] = useState(false)
  const inFlight = useRef(false)
  const mounted = useRef(true)
  const seq = useRef(0)
  const ctrlRef = useRef<AbortController | null>(null)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(t)
  }, [])

  // 상세 조회·새로고침. 증빙 임시 주소는 조회할 때마다 새로 발급되므로 새로고침이 곧 주소 갱신이다.
  const fetchDetail = useCallback(async () => {
    ctrlRef.current?.abort()
    const ctrl = new AbortController()
    ctrlRef.current = ctrl
    const mine = ++seq.current
    const started = Date.now()
    setLoading(true)
    setLoadError(null)
    try {
      const d = await api.space(id, ctrl.signal)
      if (mine !== seq.current) return
      // 검수자가 확인한 내용이 바뀌었다면 이전 체크는 더 이상 유효하지 않다. 임시 URL만 갱신됐으면 유지한다.
      const prev = detailRef.current
      if (prev && reviewedContentKey(prev) !== reviewedContentKey(d)) {
        setChecks(EMPTY_CHECKS)
        setConfirming(false)
        setChecksReset(true)
      }
      detailRef.current = d
      setDetail(d)
      setRequestedAt(started) // 발급 시각 이전인 요청 시작 시각을 기준으로 잡아 만료를 늦게 판단하지 않는다
      setNow(Date.now())
      setNeedsRefresh(false)
      setPhotoFailed(false)
    } catch (e) {
      if (mine === seq.current && !ctrl.signal.aborted) setLoadError(e)
    } finally {
      if (mine === seq.current) setLoading(false)
    }
  }, [api, id])
  useEffect(() => {
    void fetchDetail()
    return () => { ctrlRef.current?.abort(); seq.current++ }
  }, [fetchDetail])

  const pending = detail?.space.status === 'PENDING_REVIEW'
  useEffect(() => { if (detail && !pending) setConfirming(false) }, [detail, pending])
  useTitle(detail ? `${detail.space.title} 검수` : '공간 검수 상세')

  if (loadError instanceof ApiError && loadError.status === 404) return <NotFound inShell />
  if (!detail) {
    if (loading) return <Skeleton />
    return <ErrorCard error={loadError} onRetry={fetchDetail} />
  }

  const { space, provider } = detail
  const proofs = space.proofs
  const allChecked = CHECKLIST_KEYS.every((k) => checks[k])
  const reasonError = decision === 'APPROVE' ? null : validateReason(LEGACY[decision], reason)
  const approveError = decision !== 'APPROVE' ? null
    : proofs.length === 0 ? '제출된 증빙이 없는 공간은 공개 승인할 수 없어요. 공개 보류나 수정 요청을 선택해 주세요.'
      : !allChecked ? '다섯 항목을 모두 확인해야 공개 승인할 수 있어요.' : null
  const blocking = reasonError ?? approveError
  const expiresAt = requestedAt + PROOF_URL_TTL_MS
  const expired = now >= expiresAt
  const minutesLeft = Math.max(1, Math.ceil((expiresAt - now) / 60_000))
  const photo = [...space.photos].sort((a, b) => a.sortOrder - b.sortOrder)[0]
  const photoUrl = photo && !photoFailed ? safeHttpUrl(photo.url) : null
  const checkedCount = CHECKLIST_KEYS.filter((k) => checks[k]).length
  const registered: { key: keyof Checklist; item: string; value: string }[] = [
    { key: 'authorityVerified', item: '제공 권한', value: `제공자 ${provider.name}` },
    { key: 'addressMatched', item: '주소', value: space.address },
    { key: 'buildingUnitMatched', item: '건물·호실', value: [space.buildingName, space.unitNumber].filter(Boolean).join(' ') || '입력 없음' },
    { key: 'areaMatched', item: '면적', value: `${space.areaSqm}㎡` },
    { key: 'usageMatched', item: '용도', value: label(BUILDING_USE_LABEL, space.buildingUse) },
  ]

  const submit = () => {
    setTouched(true)
    if (blocking) return
    setSubmitError(null)
    setConfirming(true)
  }
  const confirm = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    let succeeded = false
    try {
      await api.review(id, { decision, checklist: { ...checks }, ...(decision === 'APPROVE' ? {} : { reason: reason.trim() }) })
      succeeded = true
      invalidate() // 목록·집계 갱신
      if (!mounted.current) return
      toast(`${space.title}: ${DECISION_EFFECT[decision].label} 처리했어요`)
      navigate('/reviews')
    } catch (e) {
      const m = submitMessage(e)
      if (m.stale) invalidate()
      if (!mounted.current) return
      setSubmitError(m.message)
      setConfirming(false)
      // 서버 상태가 달라졌음이 확실하거나 결과를 모르면, 현재 상세를 다시 불러오는 데 성공하기 전까지 제출을 잠근다.
      // 후속 GET이 실패해도 잠금은 유지되고, 성공한 응답만 잠금을 푼다.
      if (m.stale) setNeedsRefresh(true)
      if (m.refresh && !(e instanceof ApiError && e.outcomeUnknown)) void fetchDetail()
    } finally {
      // 성공하면 화면을 떠나므로 잠금을 풀지 않는다(그 사이의 더블 클릭도 막는다).
      if (!succeeded) {
        inFlight.current = false
        if (mounted.current) setBusy(false)
      }
    }
  }

  const formLocked = busy || loading || needsRefresh
  return (
    <>
      <header className="page-head row">
        <div>
          <p className="caption sub"><Link to="/reviews">공간 검수</Link> › {STATUS_LABEL[space.status]} · 등록 {fmtDate(space.createdAt)}</p>
          <h1 className="display">{space.title}</h1>
        </div>
        <button className="btn secondary" onClick={() => void fetchDetail()} disabled={loading || busy} aria-busy={loading}>
          {loading ? '불러오는 중…' : '새로고침'}
        </button>
      </header>
      {checksReset && <p className="caption" role="status">공간 정보나 증빙이 바뀌어 확인 체크를 모두 지웠어요. 바뀐 내용을 다시 확인해 주세요.</p>}
      {loadError !== null && <p className="error" role="alert">{loadError instanceof ApiError ? loadError.message : '새로고침하지 못했어요.'} 화면의 정보는 이전에 불러온 내용이에요.</p>}
      <div className="review-grid">
        <div className="side">
          <section className="card panel">
            <h2 className="title">등록 정보와 증빙 자료 확인</h2>
            <p className="caption sub">서버는 증빙을 자동으로 대조하지 않아요. 아래 증빙 파일을 직접 열어 확인한 뒤, 다섯 항목이 등록 정보와 맞으면 체크해 주세요.</p>
            <div className="table-wrap">
              <table>
                <thead><tr><th>항목</th><th>등록 정보</th><th>증빙과 일치</th></tr></thead>
                <tbody>
                  {registered.map((r) => (
                    <tr key={r.key}>
                      <td className="sub">{r.item}</td>
                      <td className="strong">{r.value}</td>
                      <td>
                        <input
                          type="checkbox"
                          className="check"
                          checked={checks[r.key]}
                          disabled={!pending || formLocked}
                          aria-label={`${r.item}이(가) 증빙과 일치함`}
                          onChange={(e) => { setChecksReset(false); setChecks({ ...checks, [r.key]: e.target.checked }) }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card panel" aria-labelledby="proofs-title">
            <div className="panel-head">
              <h2 id="proofs-title" className="title">제출한 증빙 {proofs.length}건</h2>
              {expired && <button className="btn secondary sm" onClick={() => void fetchDetail()} disabled={loading}>증빙 주소 새로고침</button>}
            </div>
            {proofs.length ? (
              <>
                <ul className="proofs">
                  {proofs.map((p) => {
                    const href = safeHttpUrl(p.url)
                    const file = proofFileName(p)
                    const name = `${label(PROOF_LABEL, p.proofType)} ${file.name}`
                    return (
                      <li key={p.id}>
                        <span><b>{label(PROOF_LABEL, p.proofType)}</b><small className="sub">{file.name}{file.missing ? ' (파일명 없음)' : ''} · {p.contentType} · {fmtBytes(p.fileSize)} · {fmtDateTime(p.createdAt)} 업로드</small></span>
                        {href && !expired
                          ? <a className="btn secondary sm" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${name} 열기`}>열기</a>
                          : <button className="btn secondary sm" disabled aria-label={`${name} ${expired ? '주소 만료됨' : '열 수 없음'}`}>{expired ? '주소 만료' : '열 수 없음'}</button>}
                      </li>
                    )
                  })}
                </ul>
                <p className="caption sub" role={expired ? 'status' : undefined}>
                  {expired ? '증빙 임시 주소가 만료됐어요. 새로고침해 새 주소를 받아 주세요.' : `증빙 임시 주소는 약 ${minutesLeft}분 뒤 만료돼요. 만료되면 새로고침해 주세요.`}
                </p>
              </>
            ) : <p className="empty">제출된 증빙이 없어요. 공개 승인은 할 수 없어요.</p>}
          </section>
          <section className="card panel">
            <h2 className="title">공식 정보 조회 (보조 자료)</h2>
            <div className="evidence-actions">
              {detail.referenceLinks.flatMap((l) => {
                const href = safeHttpUrl(l.url)
                return href ? [<a key={l.name} className="btn secondary" href={href} target="_blank" rel="noopener noreferrer">{l.name}</a>] : []
              })}
            </div>
            <p className="caption sub">외부 사이트로 이동해요. 공식 정보는 보조 자료이며 검수 기준이 아니에요.</p>
          </section>
          <section className="card panel">
            <h2 className="title">검수 이력</h2>
            {detail.reviews.length ? (
              <ul className="history">
                {detail.reviews.map((r) => (
                  <li key={r.id}>
                    <b>{DECISION_EFFECT[r.decision].label}</b>
                    <small className="sub">{r.adminName} · {fmtDateTime(r.reviewedAt)} · 확인 항목 {CHECKLIST_KEYS.filter((k) => r.checklist[k]).length}/5</small>
                    {r.reason && <p>{r.reason}</p>}
                  </li>
                ))}
              </ul>
            ) : <p className="empty">아직 검수 이력이 없어요.</p>}
          </section>
        </div>
        <div className="side">
          <section className="card panel">
            <h2 className="title">대표 사진</h2>
            {photoUrl
              ? <img className="photo" src={photoUrl} alt="대표 사진" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} />
              : <div className="photo" role="img" aria-label={photo ? '대표 사진을 불러오지 못했어요' : '등록된 사진 없음'} />}
            <p className="caption sub">제공자 {provider.name} · {label(REGION_LABEL, space.region)} · {space.areaSqm}㎡ · 1일 {space.dailyPrice.toLocaleString('ko-KR')}원</p>
          </section>
          <section className="card panel">
            <h2 className="title">제공자</h2>
            <dl className="provider">
              <dt className="sub">회원 ID</dt><dd>#{provider.id}</dd>
              <dt className="sub">이름</dt><dd>{provider.name}</dd>
              <dt className="sub">이메일</dt><dd>{provider.email}</dd>
              <dt className="sub">휴대폰</dt><dd>{provider.phone ?? '등록 안 됨'}</dd>
            </dl>
          </section>
          <ThemePanel key={`${space.id}:${space.commercialTheme}`} id={id} current={space.commercialTheme} disabled={busy || loading} onSaved={() => void fetchDetail()} />
          {pending ? (
            <section className="card panel">
              <fieldset disabled={formLocked}>
                <legend className="title">처리 결과</legend>
                {DECISION_ORDER.map((d) => (
                  <label key={d} className={decision === d ? 'option selected' : 'option'}>
                    <input type="radio" name="decision" value={d} checked={decision === d} onChange={() => setDecision(d)} />
                    <span><b>{DECISIONS[LEGACY[d]].label}</b><small className="sub">{DECISIONS[LEGACY[d]].desc}</small></span>
                  </label>
                ))}
              </fieldset>
              {decision !== 'APPROVE' && (
                <div className="field">
                  <label htmlFor="reason">처리 사유 (제공자에게 그대로 보여요)</label>
                  <textarea
                    id="reason"
                    rows={4}
                    value={reason}
                    maxLength={REASON_MAX_LENGTH}
                    disabled={formLocked}
                    onChange={(e) => setReason(e.target.value)}
                    onBlur={() => setTouched(true)}
                    aria-invalid={touched && !!reasonError}
                    aria-describedby={touched && reasonError ? 'reason-err' : undefined}
                  />
                  {touched && reasonError && <small id="reason-err" className="error">{reasonError}</small>}
                </div>
              )}
              <p className="caption sub">확인한 항목 {checkedCount}/5 · 이 결과는 실제 서버에 반영돼요.</p>
              {touched && approveError && <p id="approve-err" className="error">{approveError}</p>}
              {submitError && <p className="error" role="alert">{submitError}</p>}
              {needsRefresh && <button className="btn secondary block" onClick={() => void fetchDetail()} disabled={loading}>상세 새로고침</button>}
              <button className="btn primary block" onClick={submit} disabled={formLocked} aria-describedby={touched && approveError ? 'approve-err' : undefined}>
                {DECISION_EFFECT[decision].label}
              </button>
            </section>
          ) : (
            <section className="card panel">
              <h2 className="title">처리 결과</h2>
              <p className="sub">이 공간은 지금 '{STATUS_LABEL[space.status]}' 상태예요. 검수 결과는 '검수 대기' 상태에서만 등록할 수 있어요.</p>
              {submitError && <p className="error" role="alert">{submitError}</p>}
              {space.reviewComment && <p className="caption sub">최근 사유: {space.reviewComment}</p>}
            </section>
          )}
        </div>
      </div>
      {confirming && pending && (
        <ConfirmDialog
          title={`${DECISION_EFFECT[decision].label}할까요?`}
          body={
            <>
              <p>{space.title} · 제공자 {provider.name}</p>
              <p>{DECISION_EFFECT[decision].effect}</p>
              {decision !== 'APPROVE' && <p>사유: {reason.trim()}</p>}
              <p>확인한 항목 {checkedCount}/5 · 실제 서버에 반영돼요. 데모가 아니에요.</p>
            </>
          }
          confirmLabel={DECISION_EFFECT[decision].label}
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={confirm}
        />
      )}
    </>
  )
}
