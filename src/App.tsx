import { ServerConnection } from './ServerConnection'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { DECISIONS, filterQueue, mockApi, RECENT_REPORTS, REASON_MAX_LENGTH, validateReason, type Decision, type QueueItem, type QueueStatus } from './data'
import { ApiError } from './adminApi'
import { useSession, useSessionState, SessionProvider } from './sessionContext'
import { LiveDashboard, LiveLayout, LiveQueue, LiveReviewRoute, LiveSpaces } from './Live'
import { DemoFaqs, LiveFaqs } from './Faqs'
import { DemoReports, LiveReports } from './Reports'
import { DemoMembers, LiveMembers } from './Members'
import { LiveInquiries } from './Inquiries'
import { Badge, ConfirmDialog, Icon, NotFound, Pending, Shell, useTitle, useToast } from './ui'

const DEMO_KEY = 'dasi-admin-demo'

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
  const { toast, region } = useToast()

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
    toast,
  }
  return (
    <StoreCtx.Provider value={store}>
      {children}
      {region}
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

function DemoShell({ children }: { children: ReactNode }) {
  const { items, load } = useStore()
  const navigate = useNavigate()
  const logout = () => {
    sessionStorage.removeItem(DEMO_KEY)
    navigate('/login')
  }
  return (
    <Shell
      counts={{ queue: load.state === 'ready' ? items.length : undefined, reports: RECENT_REPORTS.length }}
      who={{ name: 'admin_siheung', sub: 'Admin · 데모' }}
      onLogout={logout}
      banner={<p className="demo-banner">데모 모드 · 예시 데이터이며 서버와 연결되지 않았어요. 처리 결과는 이 탭에서만 유지돼요.</p>}
    >
      {children}
    </Shell>
  )
}

// ---------- ADM-00 로그인 ----------

type LoginErrors = { email?: string; pw?: string; form?: string }
const SAFE_DESTINATION = /^\/(dashboard|reviews(?:\/[^/?#]+)?|spaces|reports|members|faqs|inquiries)(?:[?#].*)?$/

function loginErrors(e: unknown): LoginErrors {
  if (!(e instanceof ApiError)) return { form: '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.' }
  if (e.kind === 'network' || e.kind === 'timeout') return { form: '서버에 연결하지 못했어요. 입력한 계정 정보는 저장되지 않았고, 데모 모드로 자동 전환되지도 않아요. 잠시 후 다시 시도해 주세요.' }
  if (e.code === 'INVALID_CREDENTIALS') return { form: '이메일 또는 비밀번호가 올바르지 않아요.' }
  if (e.code === 'ACCOUNT_SUSPENDED') return { form: '이용이 정지된 계정이에요. 시흥시 운영팀에 문의해 주세요.' }
  if (e.status === 400 && e.fieldErrors.length) {
    const out: LoginErrors = {}
    for (const f of e.fieldErrors) {
      if (f.field === 'email') out.email = `이메일: ${f.reason}`
      else if (f.field === 'password') out.pw = `비밀번호: ${f.reason}`
      else out.form = `${f.field}: ${f.reason}`
    }
    return out
  }
  return { form: e.message }
}

const NOTICES = {
  expired: '로그인이 만료됐어요. 다시 로그인해 주세요.',
  forbidden: '이 계정은 관리자 화면에 접근할 수 없어요.',
  loggedOut: '로그아웃했어요.',
} as const

function Login() {
  useTitle('관리자 로그인')
  const location = useLocation()
  const navigate = useNavigate()
  const session = useSession()
  const state = useSessionState()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [errors, setErrors] = useState<LoginErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  useEffect(() => () => session.cancelLogin(), [session])

  const from: unknown = location.state?.from
  const destination = typeof from === 'string' && SAFE_DESTINATION.test(from) ? from : '/dashboard'
  if (state.status === 'authenticated') return <Navigate to={destination} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (inFlight.current) return
    const next: LoginErrors = {}
    if (!email.trim()) next.email = '이메일을 입력해 주세요.'
    if (!pw) next.pw = '비밀번호를 입력해 주세요.'
    setErrors(next)
    if (next.email || next.pw) return
    inFlight.current = true
    setSubmitting(true)
    const password = pw
    setPw('') // 입력값은 요청에 넘기는 즉시 지운다. 어디에도 저장하지 않는다.
    try {
      await session.login(email.trim(), password)
      sessionStorage.removeItem(DEMO_KEY) // 실서버 세션과 데모는 함께 쓰지 않는다
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'cancelled') return
      setErrors(loginErrors(err))
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }
  const demo = () => {
    sessionStorage.setItem(DEMO_KEY, '1')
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
        {state.notice && <p className="sub" role="status">{NOTICES[state.notice]}</p>}
        <div className="field">
          <label htmlFor="login-email">이메일</label>
          <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-err' : undefined} />
          {errors.email && <small id="email-err" className="error">{errors.email}</small>}
        </div>
        <div className="field">
          <label htmlFor="login-pw">비밀번호</label>
          <input id="login-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" aria-invalid={!!errors.pw} aria-describedby={errors.pw ? 'pw-err' : undefined} />
          {errors.pw && <small id="pw-err" className="error">{errors.pw}</small>}
        </div>
        {errors.form && <p className="error" role="alert">{errors.form}</p>}
        <button className="btn primary block" disabled={submitting} aria-busy={submitting}>{submitting ? '로그인 중…' : '로그인'}</button>
        <p className="caption sub">실서버 로그인이에요. 로그인 상태는 이 탭의 메모리에만 있어서 새로고침하면 다시 로그인해야 해요. 관리자 계정은 직접 가입할 수 없고, 계정 문의는 시흥시 운영팀에 해 주세요.</p>
        <button type="button" className="btn secondary block" onClick={demo} disabled={submitting}>데모로 둘러보기</button>
        <p className="caption sub">데모로 둘러보기는 서버와 연결하지 않고 예시 데이터만 보여 줘요. 로그인에 실패해도 자동으로 데모로 바뀌지 않아요.</p>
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

// ---------- 라우팅: 실서버 세션과 데모는 서로 섞이지 않는다 ----------

function DemoLayout() {
  return <StoreProvider><DemoShell><Outlet /></DemoShell></StoreProvider>
}

function Protected() {
  const location = useLocation()
  const state = useSessionState()
  if (state.status === 'authenticated') return <LiveLayout member={state.member}><Outlet /></LiveLayout>
  if (sessionStorage.getItem(DEMO_KEY) === '1') return <DemoLayout />
  return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />
}

// Protected가 통과시킨 시점의 모드에 맞는 화면을 고른다.
function Pick({ live, demo }: { live: ReactNode; demo: ReactNode }) {
  return useSessionState().status === 'authenticated' ? live : demo
}

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/login" element={<Login />} />
        <Route element={<Protected />}>
          <Route path="/dashboard" element={<Pick live={<LiveDashboard />} demo={<Dashboard />} />} />
          <Route path="/reviews" element={<Pick live={<LiveQueue />} demo={<Queue />} />} />
          <Route path="/reviews/:id" element={<Pick live={<LiveReviewRoute />} demo={<ReviewRoute />} />} />
          <Route path="/spaces" element={<Pick live={<LiveSpaces />} demo={<Pending name="공간 등록 현황" />} />} />
          <Route path="/reports" element={<Pick live={<LiveReports />} demo={<DemoReports />} />} />
          <Route path="/inquiries" element={<Pick live={<LiveInquiries />} demo={<Pending name="1:1 문의" />} />} />
          <Route path="/members" element={<Pick live={<LiveMembers />} demo={<DemoMembers />} />} />
          <Route path="/faqs" element={<Pick live={<LiveFaqs />} demo={<DemoFaqs />} />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </SessionProvider>
  )
}
