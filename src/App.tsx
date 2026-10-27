import { createPortal } from 'react-dom'
import { ServerConnection } from './ServerConnection'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { DECISIONS, filterQueue, mockApi, RECENT_REPORTS, REASON_MAX_LENGTH, validateReason, type Decision, type QueueItem, type QueueStatus } from './data'

const DEMO_KEY = 'dasi-admin-demo'

function useTitle(name: string) {
  useEffect(() => {
    document.title = `${name} · 다시시흥 관리자`
  }, [name])
}

// Figma 원본 SVG를 그대로 쓴다. 라이트·다크 프레임에서 각각 내려받은 파일을 색 모드에 맞춰 고른다.
const ICON_SIZE: Record<string, number> = { chevron: 16, logout: 18, search: 18, 'flag-sm': 18 }
function Icon({ name }: { name: string }) {
  const size = ICON_SIZE[name.replace('-active', '')] ?? 20
  return (
    <picture className="icon">
      <source media="(prefers-color-scheme: dark)" srcSet={`/icons/dark/${name}.svg`} />
      <img src={`/icons/light/${name}.svg`} width={size} height={size} alt="" />
    </picture>
  )
}
// Figma에 활성(주황) 변형이 있는 아이콘만 바꾼다. 나머지 메뉴는 활성 상태가 그려지지 않았다.
const ACTIVE_ICONS = new Set(['home', 'shield'])

// ---------- 데모 상태 (메모리 전용) ----------

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready' }
interface Store {
  load: Load
  items: QueueItem[]
  drafts: Record<string, { decision: Decision; reason: string }>
  reload: () => void
  approved: number
  resolve: (id: string, decision: Decision) => void
  saveDraft: (id: string, decision: Decision, reason: string) => void
  toast: (msg: string) => void
}
const StoreCtx = createContext<Store | null>(null)
const useStore = () => useContext(StoreCtx)!

function StoreProvider({ children }: { children: ReactNode }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [items, setItems] = useState<QueueItem[]>([])
  const [approved, setApproved] = useState(0)
  const [drafts, setDrafts] = useState<Store['drafts']>({})
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const loadGeneration = useRef(0)
  const reload = useCallback(() => {
    const generation = ++loadGeneration.current
    setLoad({ state: 'loading' })
    mockApi.listQueue().then(
      (data) => {
        if (generation !== loadGeneration.current) return
        setItems(data)
        setLoad({ state: 'ready' })
      },
      (e: Error) => {
        if (generation === loadGeneration.current) setLoad({ state: 'error', message: e.message })
      },
    )
  }, [])
  useEffect(() => {
    reload()
    return () => { loadGeneration.current++ }
  }, [reload])

  useEffect(() => {
    if (!toastMsg) return
    const t = setTimeout(() => setToastMsg(null), 2000)
    return () => clearTimeout(t)
  }, [toastMsg])

  const store: Store = {
    load,
    items,
    drafts,
    reload,
    approved,
    resolve: (id, decision) => {
      setItems((xs) => xs.filter((x) => x.id !== id))
      if (decision === 'approve') setApproved((n) => n + 1)
    },
    saveDraft: (id, decision, reason) => setDrafts((d) => ({ ...d, [id]: { decision, reason } })),
    toast: setToastMsg,
  }
  return (
    <StoreCtx.Provider value={store}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toastMsg && <div className="toast">{toastMsg}</div>}
      </div>
    </StoreCtx.Provider>
  )
}

function LoadGate({ children }: { children: ReactNode }) {
  const { load, reload } = useStore()
  if (load.state === 'loading')
    return (
      <div className="card skeleton-card" aria-busy="true" aria-label="불러오는 중">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" />)}
      </div>
    )
  if (load.state === 'error')
    return (
      <div className="card state" role="alert">
        <p className="state-title">{load.message}</p>
        <p className="sub">잠시 후 다시 시도해 주세요.</p>
        <button className="btn secondary" onClick={reload}>다시 시도</button>
      </div>
    )
  return <>{children}</>
}

// ---------- 레이아웃 ----------

const NAV = [
  { to: '/dashboard', label: '대시보드', icon: 'home' },
  { to: '/reviews', label: '공간 검수', icon: 'shield', count: 'queue' as const },
  { to: '/spaces', label: '공간 등록 현황', icon: 'store' },
  { to: '/reports', label: '신고 센터', icon: 'flag', count: RECENT_REPORTS.length },
  { to: '/members', label: '회원 관리', icon: 'users' },
]

function Shell({ children }: { children: ReactNode }) {
  const { items, load } = useStore()
  const navigate = useNavigate()
  const logout = () => {
    sessionStorage.removeItem(DEMO_KEY)
    navigate('/login')
  }
  return (
    <div className="shell">
      <a className="skip" href="#main">본문으로 건너뛰기</a>
      <aside className="sidebar">
        <div className="brand">
          <span className="mark">다</span>
          <span className="wide">
            <b>다시, 시흥</b>
            <small>운영 관리자</small>
          </span>
        </div>
        <nav aria-label="관리자 메뉴">
          {NAV.map((n) => {
            const count = n.count === 'queue' ? (load.state === 'ready' ? items.length : undefined) : n.count
            const name = count === undefined ? n.label : `${n.label} ${count}건`
            return (
              <NavLink key={n.to} to={n.to} className="nav" aria-label={name} title={name}>
                {({ isActive }) => (
                  <>
                    <Icon name={isActive && ACTIVE_ICONS.has(n.icon) ? `${n.icon}-active` : n.icon} />
                    <span className="wide" aria-hidden="true">{n.label}</span>
                    {count !== undefined && <span className="count" aria-hidden="true">{count}</span>}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>
        <div className="who">
          <span className="avatar" aria-hidden="true">운</span>
          <span className="wide">
            <b>admin_siheung</b>
            <small>Admin · 데모</small>
          </span>
          <button className="icon-btn" onClick={logout} aria-label="로그아웃" title="로그아웃">
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <main id="main" className="main">
        <p className="demo-banner">데모 모드 · 예시 데이터이며 서버와 연결되지 않았어요. 처리 결과는 이 탭에서만 유지돼요.</p>
        {children}
      </main>
    </div>
  )
}

function Badge({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return <span className={warn ? 'badge warn' : 'badge'}>{children}</span>
}

// ---------- ADM-00 로그인 ----------

function Login() {
  useTitle('관리자 로그인')
  const location = useLocation()
  const navigate = useNavigate()
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [errors, setErrors] = useState<{ id?: string; pw?: string; form?: string }>({})
  const [submitting, setSubmitting] = useState(false)
  const loginTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(loginTimer.current), [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!id.trim()) next.id = '아이디를 입력해 주세요.'
    else if (!/^[a-z0-9_]{4,20}$/.test(id.trim())) next.id = '영문 소문자·숫자·밑줄 4~20자로 입력해 주세요.'
    if (!pw) next.pw = '비밀번호를 입력해 주세요.'
    setErrors(next)
    if (next.id || next.pw) return
    setSubmitting(true)
    // 실제 인증 서버가 없으므로 자격 증명을 검사·저장하지 않는다.
    clearTimeout(loginTimer.current)
    loginTimer.current = setTimeout(() => {
      setSubmitting(false)
      setPw('')
      setErrors({ form: '관리자 인증 서버가 아직 연결되지 않았어요. 아래 데모로 둘러보기를 이용해 주세요.' })
    }, 400)
  }
  const demo = () => {
    sessionStorage.setItem(DEMO_KEY, '1')
    const from: unknown = location.state?.from
    const destination = typeof from === 'string' && /^\/(dashboard|reviews(?:\/[^/?#]+)?|spaces|reports|members)(?:[?#].*)?$/.test(from)
      ? from : '/dashboard'
    navigate(destination, { replace: true })
  }

  return (
    <div className="login-page">
      <div className="login-stack">
      <form className="login-card" onSubmit={submit} noValidate aria-labelledby="login-title">
        <div className="logo-row">
          <img src="/logo.png" alt="" width={48} height={48} className="app-icon" />
          <h1 id="login-title" className="title">다시, 시흥 관리자</h1>
        </div>
        <p className="sub">운영 관리자 계정으로 로그인해 주세요.</p>
        <div className="field">
          <label htmlFor="login-id">아이디</label>
          <input id="login-id" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" aria-invalid={!!errors.id} aria-describedby={errors.id ? 'id-err' : undefined} />
          {errors.id && <small id="id-err" className="error">{errors.id}</small>}
        </div>
        <div className="field">
          <label htmlFor="login-pw">비밀번호</label>
          <input id="login-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" aria-invalid={!!errors.pw} aria-describedby={errors.pw ? 'pw-err' : undefined} />
          {errors.pw && <small id="pw-err" className="error">{errors.pw}</small>}
        </div>
        {errors.form && <p className="error" role="alert">{errors.form}</p>}
        <button className="btn primary block" disabled={submitting}>{submitting ? '확인 중…' : '로그인'}</button>
        <button type="button" className="btn secondary block" onClick={demo}>데모로 둘러보기</button>
        <p className="caption sub">관리자 인증 API가 아직 없어 실제 로그인은 할 수 없어요. 로그인 시도 제한(5회 오류 시 10분 잠금)은 인증 연동 후 적용될 예정이며 이 데모에는 없어요.</p>
        <p className="caption sub">데모로 둘러보기는 인증 없이 예시 데이터만 보여 주며, 입력한 아이디·비밀번호는 저장하거나 전송하지 않아요.</p>
      </form>
      <ServerConnection />
      </div>
    </div>
  )
}

// ---------- ADM-01 대시보드 ----------

function QueueTable({ items, full }: { items: QueueItem[]; full?: boolean }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th className="opt">접수일</th>
            <th>공간명</th>
            <th className="opt">지역</th>
            {full ? <><th className="opt">제공자</th><th className="opt">증빙 자료</th></> : <th className="opt">증빙</th>}
            <th>상태</th>
            <th><span className="sr-only">동작</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td className="sub opt">{i.receivedAt}</td>
              <td className="strong">{i.name}</td>
              <td className="sub opt">{i.region}</td>
              {full ? <><td className="sub opt">{i.provider}</td><td className="sub opt">{i.evidenceType}</td></> : <td className="sub opt">{i.evidenceCount}건</td>}
              <td><Badge>{i.status}</Badge></td>
              <td className="right">
                <Link className="btn secondary sm" to={`/reviews/${i.id}`} aria-label={`${i.name} 검수하기`}>검수하기</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Dashboard() {
  useTitle('대시보드')
  const { items, approved } = useStore()
  return (
    <>
      <header className="page-head">
        <h1 className="display">대시보드</h1>
        <p className="sub">2026.10.17 기준 · 시범 운영 지역: 정왕 · 거북섬 · 배곧</p>
      </header>
      <LoadGate>
        <section className="kpis" aria-label="운영 지표">
          <div className="card kpi"><span className="sub">검수 대기</span><b>{items.length}</b><small className="sub">평균 대기 1.8일</small></div>
          <div className="card kpi"><span className="sub">공개 중인 공간</span><b>{48 + approved}</b><small className="sub">{approved ? `예시 48 + 데모 승인 ${approved}건` : '정왕 21 · 배곧 19 · 거북섬 8'}</small></div>
          <div className="card kpi"><span className="sub">이번 주 확정 예약</span><b>9</b><small className="sub">중복 확정 0건 · 고정 예시</small></div>
          <div className="card kpi"><span className="sub">미처리 신고</span><b className="danger">{RECENT_REPORTS.length}</b><small className="sub">오늘 들어온 신고 1건 · 고정 예시</small></div>
        </section>
        <p className="caption sub">검수 대기·공개 중인 공간은 이 탭의 데모 처리 결과를 반영하고, 그 밖의 수치와 최근 신고는 고정 예시예요.</p>
        <div className="dash-grid">
          <section className="card panel">
            <div className="panel-head">
              <div>
                <h2 className="title">검수 대기 목록</h2>
                <p className="caption sub">제출된 제공 권한 증빙을 직접 확인한 뒤 공개 여부를 정해요.</p>
              </div>
              <Link className="link" to="/reviews">전체 보기 <Icon name="chevron" /></Link>
            </div>
            {items.length ? <QueueTable items={items.slice(0, 3)} /> : <p className="empty">검수할 공간이 없어요.</p>}
          </section>
          <section className="card panel">
            <div className="panel-head">
              <h2 className="title">최근 신고</h2>
              <Link className="link" to="/reports">신고 센터 <Icon name="chevron" /></Link>
            </div>
            <ul className="reports">
              {RECENT_REPORTS.map((r) => (
                <li key={r.title}>
                  <span className="report-icon"><Icon name="flag-sm" /></span>
                  <span><b>{r.title}</b><small className="sub">{r.meta}</small></span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </LoadGate>
    </>
  )
}

// ---------- ADM-04 공간 검수 대기 ----------

type Tab = 'all' | QueueStatus
function Queue() {
  useTitle('공간 검수 대기')
  const { items } = useStore()
  const [tab, setTab] = useState<Tab>('all')
  const [query, setQuery] = useState('')
  const shown = filterQueue(items, tab, query)
  const tabs: [Tab, string][] = [['all', '전체'], ['검수 대기', '검수 대기'], ['보완 제출', '보완 제출']]
  return (
    <>
      <header className="page-head">
        <h1 className="display">공간 검수 대기</h1>
        <p className="sub">제공자가 제출한 공간과 권한 증빙을 확인해 공개 여부를 정해요.</p>
      </header>
      <LoadGate>
        <div className="toolbar">
          <div className="chips" role="group" aria-label="상태 필터">
            {tabs.map(([t, label]) => (
              <button key={t} className="chip" aria-pressed={tab === t} onClick={() => setTab(t)}>
                {label} {filterQueue(items, t, '').length}
              </button>
            ))}
          </div>
          <label className="search">
            <Icon name="search" />
            <input type="search" placeholder="공간명·제공자 검색" aria-label="공간명·제공자 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        <section className="card panel">
          {shown.length ? (
            <QueueTable items={shown} full />
          ) : (
            <div className="state">
              <p className="state-title">{items.length ? '조건에 맞는 공간이 없어요.' : '검수할 공간이 없어요.'}</p>
              {items.length > 0 && <button className="btn secondary" onClick={() => { setTab('all'); setQuery('') }}>필터 초기화</button>}
            </div>
          )}
        </section>
      </LoadGate>
    </>
  )
}

// ---------- ADM-02 공간 검수 상세 ----------

// 모달 동안 앱 루트를 inert로 막고, Tab을 대화상자 안에 가두며, 닫히면 연 버튼으로 포커스를 돌려준다.
function ConfirmDialog({ title, body, confirmLabel, onCancel, onConfirm, busy }: {
  title: string; body: ReactNode; confirmLabel: string; onCancel: () => void; onConfirm: () => void; busy: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const root = document.getElementById('root') ?? document.body.firstElementChild
    root?.setAttribute('inert', '')
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    return () => {
      root?.removeAttribute('inert')
      if (opener?.isConnected) opener.focus()
    }
  }, [])
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) return onCancel()
    if (e.key !== 'Tab') return
    const btns = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    if (!btns.length) return e.preventDefault()
    const first = btns[0], last = btns[btns.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  return createPortal(
    <div className="scrim" onClick={busy ? undefined : onCancel}>
      <div ref={ref} className="dialog card" role="dialog" aria-modal="true" aria-labelledby="dlg-title" tabIndex={-1}
        onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <h2 id="dlg-title" className="title">{title}</h2>
        <div className="sub">{body}</div>
        <div className="dialog-actions">
          <button className="btn secondary" onClick={onCancel} disabled={busy}>취소</button>
          <button className="btn primary" onClick={onConfirm} disabled={busy} aria-busy={busy}>{busy ? '처리 중…' : confirmLabel}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function ReviewRoute() {
  const { id } = useParams()
  return <Review key={id} />
}

function Review() {
  const { id } = useParams()
  const { items, load, drafts, resolve, saveDraft, toast } = useStore()
  const navigate = useNavigate()
  const item = items.find((i) => i.id === id)
  useTitle(item ? `${item.name} 검수` : '공간 검수 상세')
  const draft = id ? drafts[id] : undefined
  const [decision, setDecision] = useState<Decision>(draft?.decision ?? 'approve')
  const [reason, setReason] = useState(draft?.reason ?? '')
  const [touched, setTouched] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const inFlight = useRef(false)

  if (load.state !== 'ready') return <LoadGate>{null}</LoadGate>
  if (!item) return <NotFound inShell />

  const reasonError = validateReason(decision, reason)
  const submit = () => {
    setTouched(true)
    if (reasonError) return
    setSubmitError(null)
    setConfirming(true)
  }
  const confirm = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      await mockApi.submitDecision(item.id, decision, reason.trim())
      resolve(item.id, decision)
      toast(`${item.name}: ${DECISIONS[decision].label} 처리했어요 (데모)`)
      navigate('/reviews')
    } catch {
      setSubmitError('처리하지 못했어요. 다시 시도해 주세요.')
      inFlight.current = false
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <>
      <header className="page-head row">
        <div>
          <p className="caption sub"><Link to="/reviews">공간 검수</Link> › {item.status} · 접수 2026.{item.receivedAt}</p>
          <h1 className="display">{item.name}</h1>
        </div>
        <button className="btn secondary" onClick={() => { saveDraft(item.id, decision, reason); toast('임시 저장했어요 (이 탭에서만 유지)') }}>임시 저장</button>
      </header>
      <div className="review-grid">
        <section className="card panel">
          <h2 className="title">등록 정보와 증빙 자료 대조</h2>
          <p className="caption sub">다섯 항목이 제출한 증빙과 맞는지 확인해 주세요.</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>항목</th><th>등록 정보</th><th>증빙 자료 내용</th><th>결과</th></tr></thead>
              <tbody>
                {item.comparisons.map((c) => (
                  <tr key={c.item} className={c.match ? undefined : 'highlight'}>
                    <td className="sub">{c.item}</td>
                    <td className="strong">{c.registered}</td>
                    <td className="sub">{c.evidence}</td>
                    <td><Badge warn={!c.match}>{c.match ? '일치' : '확인 필요'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="evidence-actions">
            {['증빙 자료 미리보기', '건축물대장 조회', '등기사항 조회'].map((l) => (
              <button key={l} className="btn secondary" disabled title="서버 연결 전이라 사용할 수 없어요">{l}</button>
            ))}
          </div>
          <p className="caption sub">증빙 미리보기·공공 데이터 조회는 서버 연동 후 제공돼요.</p>
        </section>
        <div className="side">
          <section className="card panel">
            <h2 className="title">대표 사진</h2>
            <div className="photo" role="img" aria-label="대표 사진 없음 (예시 데이터)" />
            <p className="caption sub">{item.summary}</p>
          </section>
          <section className="card panel">
            <fieldset>
              <legend className="title">처리 결과</legend>
              {(Object.keys(DECISIONS) as Decision[]).map((d) => (
                <label key={d} className={decision === d ? 'option selected' : 'option'}>
                  <input type="radio" name="decision" value={d} checked={decision === d} onChange={() => setDecision(d)} />
                  <span><b>{DECISIONS[d].label}</b><small className="sub">{DECISIONS[d].desc}</small></span>
                </label>
              ))}
            </fieldset>
            {decision !== 'approve' && (
              <div className="field">
                <label htmlFor="reason">처리 사유 (제공자에게 전달돼요)</label>
                <textarea id="reason" rows={4} value={reason} maxLength={REASON_MAX_LENGTH} onChange={(e) => setReason(e.target.value)} onBlur={() => setTouched(true)}
                  aria-invalid={touched && !!reasonError} aria-describedby={touched && reasonError ? 'reason-err' : undefined} />
                {touched && reasonError && <small id="reason-err" className="error">{reasonError}</small>}
              </div>
            )}
            {submitError && <p className="error" role="alert">{submitError}</p>}
            <button className="btn primary block" onClick={submit}>{DECISIONS[decision].label}</button>
          </section>
        </div>
      </div>
      {confirming && (
        <ConfirmDialog
          title={`${DECISIONS[decision].label}할까요?`}
          body={<p>{item.name} · {DECISIONS[decision].desc}{decision !== 'approve' && <><br />사유: {reason.trim()}</>}<br />데모 모드라 실제 서버에는 반영되지 않아요.</p>}
          confirmLabel={DECISIONS[decision].label}
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={confirm}
        />
      )}
    </>
  )
}

// ---------- 미구현 메뉴·404 ----------

function Pending({ name }: { name: string }) {
  useTitle(name)
  return (
    <>
      <header className="page-head"><h1 className="display">{name}</h1></header>
      <div className="card state">
        <p className="state-title">이 화면은 아직 구현되지 않았어요.</p>
        <p className="sub">이번 데모는 로그인·대시보드·공간 검수만 포함해요.</p>
        <Link className="btn secondary" to="/dashboard">대시보드로 가기</Link>
      </div>
    </>
  )
}

function NotFound({ inShell }: { inShell?: boolean }) {
  useTitle('페이지를 찾을 수 없음')
  const navigate = useNavigate()
  return (
    <div className={inShell ? 'card state' : 'login-page'}>
      <div className={inShell ? undefined : 'login-card state'}>
        <p className="display">404</p>
        <p className="state-title">페이지를 찾을 수 없어요.</p>
        <p className="sub">주소가 바뀌었거나 이미 처리된 항목일 수 있어요.</p>
        <div className="dialog-actions">
          <button className="btn secondary" onClick={() => navigate(-1)}>이전 페이지</button>
          <Link className="btn primary" to="/dashboard">대시보드로 가기</Link>
        </div>
      </div>
    </div>
  )
}

function DemoLayout() {
  const location = useLocation()
  if (sessionStorage.getItem(DEMO_KEY) !== '1') return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />
  return <StoreProvider><Shell><Outlet /></Shell></StoreProvider>
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/login" element={<Login />} />
      <Route element={<DemoLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/reviews" element={<Queue />} />
        <Route path="/reviews/:id" element={<ReviewRoute />} />
        <Route path="/spaces" element={<Pending name="공간 등록 현황" />} />
        <Route path="/reports" element={<Pending name="신고 센터" />} />
        <Route path="/members" element={<Pending name="회원 관리" />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
