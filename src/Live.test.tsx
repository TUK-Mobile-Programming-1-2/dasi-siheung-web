import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { DEFAULT_API_BASE_URL } from './systemApi'
import { clone, deferred, fx, FakeServer, json, pageOf, pending25 } from './testSupport'

const LOGIN = 'POST /api/v1/auth/login'
const REFRESH = 'POST /api/v1/auth/refresh'
const LOGOUT = 'POST /api/v1/auth/logout'
const DASH = 'GET /api/v1/admin/dashboard'
const SPACES = 'GET /api/v1/admin/spaces'
const DETAIL = 'GET /api/v1/admin/spaces/101'
const REVIEW = 'POST /api/v1/admin/spaces/101/reviews'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  localStorage.clear()
})

/** 로그인·대시보드·목록·상세·검수 등록을 실제 직렬화 모양으로 흉내 내는 백엔드. 대기열 25건을 page/size대로 정직하게 나눠 주고,
 *  review가 성공하면 101이 대기열에서 빠진다. */
function backend() {
  const state = { approved: false, pending: pending25() }
  const server = new FakeServer()
    .on(LOGIN, json(fx.loginAdmin))
    .on(LOGOUT, json(fx.logoutOk))
    .on(DASH, () => {
      const d = clone(fx.dashboard)
      d.data.pendingReviewCount = state.pending.length
      d.data.spacesByStatus.PENDING_REVIEW = state.pending.length
      if (state.approved) d.data.spacesByStatus.PUBLISHED = 49
      return json(d)
    })
    .on(SPACES, (r) => {
      const status = r.query.get('status')
      if (status === 'ON_HOLD') return json(pageOf(fx.spacesOnHold.data.content, r.query))
      if (status !== 'PENDING_REVIEW') return json(pageOf([], r.query))
      return json(pageOf(state.pending, r.query))
    })
    .on(DETAIL, () => json(state.approved ? fx.reviewApproved : fx.detailPending))
    .on(REVIEW, () => { state.approved = true; state.pending = state.pending.filter((p) => p.id !== 101); return json(fx.reviewApproved) })
  return { server, state }
}

function renderApp(server: FakeServer, path = '/login') {
  server.install()
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}
const setup = () => userEvent.setup()
async function signIn(user: ReturnType<typeof setup>, email = 'admin@fixture.invalid', password = 'pw-secret') {
  await user.type(await screen.findByLabelText('이메일'), email)
  await user.type(screen.getByLabelText('비밀번호'), password)
  await user.click(screen.getByRole('button', { name: '로그인' }))
}
const kpis = () => screen.getByRole('region', { name: '운영 지표' })

describe('login', () => {
  test('success: posts email/password once, lands on the live dashboard, stores no secret anywhere, never enters demo', async () => {
    const user = setup()
    const { server } = backend()
    renderApp(server)
    await signIn(user)
    expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument()
    expect(server.to(LOGIN)).toHaveLength(1)
    expect(server.to(LOGIN)[0].body).toEqual({ email: 'admin@fixture.invalid', password: 'pw-secret' })
    expect(screen.getByText(/실서버 연결/)).toBeInTheDocument()
    expect(screen.queryByText(/데모 모드/)).toBeNull()
    expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
    const stored = JSON.stringify({ ...localStorage, ...sessionStorage })
    expect(stored).not.toMatch(/pw-secret|fixture-access|fixture-refresh|admin@fixture/)
    expect(document.body.innerHTML).not.toMatch(/pw-secret|fixture-access|fixture-refresh/)
  })

  test('visiting a protected URL first returns there after login (including detail)', async () => {
    const user = setup()
    const { server } = backend()
    renderApp(server, '/reviews/101')
    await signIn(user)
    expect(await screen.findByRole('heading', { name: '정왕역 인근 1층 코너 상가' })).toBeInTheDocument()
  })

  test('direct inquiries URL survives login', async () => {
    const user = setup()
    const { server } = backend()
    server.on('GET /api/v1/admin/inquiries', json({success:true,data:{content:[],page:0,size:20,totalElements:0,totalPages:0,hasNext:false}}))
    renderApp(server, '/inquiries')
    await signIn(user)
    expect(await screen.findByRole('heading', {name:'1:1 문의'})).toBeInTheDocument()
  })

  test('rejected credentials show the server cause, clear the password, and stay on the login form', async () => {
    const user = setup()
    const { server } = backend()
    server.on(LOGIN, json(fx.errInvalidCredentials, 401))
    renderApp(server)
    await signIn(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('이메일 또는 비밀번호가 올바르지 않아요.')
    expect(screen.getByLabelText('비밀번호')).toHaveValue('')
    expect(screen.getByLabelText('이메일')).toHaveValue('admin@fixture.invalid')
    expect(screen.queryByRole('heading', { name: '대시보드' })).toBeNull()
  })

  test('server 400 fieldErrors land on the matching inputs', async () => {
    const user = setup()
    const { server } = backend()
    server.on(LOGIN, json({ success: false, error: { code: 'INVALID_INPUT', message: '요청 값이 올바르지 않습니다.', fieldErrors: [{ field: 'email', reason: '공백일 수 없습니다' }, { field: 'password', reason: '공백일 수 없습니다' }] } }, 400))
    renderApp(server)
    await signIn(user)
    expect(await screen.findByLabelText('이메일')).toHaveAccessibleDescription('이메일: 공백일 수 없습니다')
    expect(screen.getByLabelText('비밀번호')).toHaveAccessibleDescription('비밀번호: 공백일 수 없습니다')
  })

  test('suspended account and non-admin accounts are refused with clear copy', async () => {
    const user = setup()
    const { server } = backend()
    server.on(LOGIN, json(fx.errSuspended, 403), json(fx.loginUser))
    server.on(LOGOUT, json(fx.logoutOk))
    renderApp(server)
    await signIn(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('이용이 정지된 계정이에요')
    await user.type(screen.getByLabelText('비밀번호'), 'pw')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('관리자 권한이 없는 계정이에요'))
    expect(screen.queryByRole('heading', { name: '대시보드' })).toBeNull()
  })

  test('a network failure never falls back to the demo: no demo flag, no demo banner, still on login', async () => {
    const user = setup()
    const server = new FakeServer() // LOGIN unhandled -> network error
    renderApp(server)
    await signIn(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('데모 모드로 자동 전환되지도 않아요')
    expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
    expect(screen.queryByText(/데모 모드 · 예시 데이터/)).toBeNull()
    expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled()
  })

  test('double-submitting sends one request and disables the form while pending', async () => {
    const user = setup()
    const gate = deferred<Response>()
    const { server } = backend()
    server.on(LOGIN, () => gate.promise)
    renderApp(server)
    await user.type(await screen.findByLabelText('이메일'), 'admin@fixture.invalid')
    await user.type(screen.getByLabelText('비밀번호'), 'pw')
    const button = screen.getByRole('button', { name: '로그인' })
    await user.dblClick(button)
    expect(screen.getByRole('button', { name: '로그인 중…' })).toBeDisabled()
    expect(server.to(LOGIN)).toHaveLength(1)
    await act(async () => { gate.resolve(json(fx.loginAdmin)); await gate.promise })
    expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument()
    expect(server.to(LOGIN)).toHaveLength(1)
  })

  test('leaving the login page while the request is pending ends the attempt without creating a session', async () => {
    const user = setup()
    const gate = deferred<Response>()
    const { server } = backend()
    server.on(LOGIN, () => gate.promise)
    const view = renderApp(server)
    await user.type(await screen.findByLabelText('이메일'), 'a@b.test')
    await user.type(screen.getByLabelText('비밀번호'), 'pw')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    view.unmount()
    // the pending request is aborted; a response that still arrives creates no session and triggers no admin call
    expect(server.to(LOGIN)[0].signal?.aborted).toBe(true)
    gate.resolve(json(fx.loginAdmin))
    await Promise.resolve()
    expect(server.to(DASH)).toHaveLength(0)
    expect(sessionStorage.length + localStorage.length).toBe(0)
  })
})

describe('dashboard', () => {
  test('shows real server counts, with nothing fabricated from demo data', async () => {
    const user = setup()
    const { server } = backend()
    renderApp(server)
    await signIn(user)
    await screen.findByRole('heading', { name: '대시보드' })
    const k = await waitFor(() => { const r = kpis(); expect(r).toHaveTextContent('48'); return r })
    expect(k).toHaveTextContent('검수 대기25')
    expect(k).toHaveTextContent('공개 중인 공간48')
    expect(k).toHaveTextContent('정왕동 21 · 거북섬 8 · 배곧 19')
    expect(k).toHaveTextContent('검토 중인 이용 신청5')
    expect(k).toHaveTextContent('처리 대기 신고1')
    expect(document.body).not.toHaveTextContent(/평균 대기|이번 주 확정 예약|예시 48/)
    expect(await screen.findByRole('link', { name: '공간 검수 25건' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '신고 센터 1건' })).toBeInTheDocument()
    expect(screen.getByText(/신고 상세 목록은 신고 센터에서 확인할 수 있어요/)).toBeInTheDocument()
    expect(screen.queryByText(/신고 목록은 이번 API에 없어/)).toBeNull()
    expect(screen.getAllByText('최근 등록된 공간').length).toBeGreaterThan(0)
    expect(server.to(SPACES)[0].query.get('status')).toBe('PENDING_REVIEW')
    expect(server.to(SPACES)[0].query.get('size')).toBe('3')
    expect(screen.getAllByRole('link', { name: /검수하기/ })).toHaveLength(3) // dashboard preview honors size=3
  })

  test('403 shows an access-denied state with logout, not data', async () => {
    const user = setup()
    const { server } = backend()
    server.on(DASH, json(fx.errForbidden, 403))
    renderApp(server)
    await signIn(user)
    expect((await screen.findAllByText('접근 권한이 없어요'))[0]).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '운영 지표' })).toBeNull()
    expect(screen.getAllByRole('button', { name: '로그아웃' }).length).toBeGreaterThan(0)
  })

  test('a failed load shows the error and a retry; it never shows example data', async () => {
    const user = setup()
    const { server } = backend()
    server.on(DASH, () => { throw new TypeError('offline') }, json(fx.dashboard))
    renderApp(server)
    await signIn(user)
    expect(await screen.findByText(/서버에 연결하지 못했어요/)).toBeInTheDocument()
    expect(screen.getAllByText(/예시 데이터로 바꾸지 않아요/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('region', { name: '운영 지표' })).toBeNull()
    await user.click(screen.getAllByRole('button', { name: '다시 시도' })[0])
    expect(await screen.findByRole('region', { name: '운영 지표' })).toBeInTheDocument()
  })

  test('401 + failed refresh sends the user to login with an expired notice (no demo fallback)', async () => {
    const user = setup()
    const { server } = backend()
    server.on(SPACES, json(fx.errExpiredToken, 401)).on(DASH, json(fx.errExpiredToken, 401)).on(REFRESH, json(fx.errInvalidRefresh, 401))
    renderApp(server)
    await signIn(user)
    expect(await screen.findByText('로그인이 만료됐어요. 다시 로그인해 주세요.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '다시, 시흥 관리자' })).toBeInTheDocument()
    expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
    expect(server.to(REFRESH)).toHaveLength(1) // concurrent 401s shared one refresh
  })
})

describe('queue', () => {
  test('is server-paged by status: size 20 over 25 records, page 2 holds the remaining 5, no search box, no fake totals', async () => {
    const user = setup()
    const { server } = backend()
    renderApp(server, '/reviews')
    await signIn(user)
    expect(await screen.findByRole('button', { name: '검수 대기 25' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('link', { name: /검수하기/ })).toHaveLength(20)
    expect(screen.getByText('페이지 1 / 2 · 전체 25건')).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.getByText(/키워드 검색을 지원하지 않아/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /보완 제출/ })).toBeNull()
    const first = server.to(SPACES).find((c) => c.query.get('size') === '20')!
    expect(Object.fromEntries(first.query)).toEqual({ status: 'PENDING_REVIEW', page: '0', size: '20' })
    expect(screen.getByRole('button', { name: '이전' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText('페이지 2 / 2 · 전체 25건')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /검수하기/ })).toHaveLength(5)
    expect(screen.getByRole('button', { name: '다음' })).toBeDisabled()
    const second = server.to(SPACES).find((c) => c.query.get('page') === '1')!
    expect(Object.fromEntries(second.query)).toEqual({ status: 'PENDING_REVIEW', page: '1', size: '20' })
    await user.click(screen.getByRole('button', { name: '이전' }))
    expect(await screen.findByText('페이지 1 / 2 · 전체 25건')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /검수하기/ })).toHaveLength(20)
  })

  test('status tabs filter on the server and non-pending rows open read-only details', async () => {
    const user = setup()
    const { server } = backend()
    renderApp(server, '/reviews')
    await signIn(user)
    await screen.findByRole('button', { name: '검수 대기 25' })
    await user.click(screen.getByRole('button', { name: '공개 보류' }))
    expect(await screen.findByRole('button', { name: '공개 보류 1' })).toHaveAttribute('aria-pressed', 'true')
    expect(server.to(SPACES).some((c) => c.query.get('status') === 'ON_HOLD' && c.query.get('page') === '0')).toBe(true)
    expect(screen.getByRole('link', { name: '정왕 원룸촌 1층 공실 상세 보기' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '수정 요청' }))
    expect(await screen.findByText("'수정 요청' 상태의 공간이 없어요.")).toBeInTheDocument()
  })

  test('shows the empty state and the server error without a mock fallback', async () => {
    const user = setup()
    const { server } = backend()
    server.on(SPACES, json(fx.spacesEmpty))
    renderApp(server, '/reviews')
    await signIn(user)
    expect(await screen.findByText('검수할 공간이 없어요.')).toBeInTheDocument()
    expect(screen.getByText('페이지 1 / 1 · 전체 0건')).toBeInTheDocument()
    server.on(SPACES, json(fx.errForbidden, 403))
    await user.click(screen.getByRole('button', { name: '수정 요청' }))
    expect((await screen.findAllByText('접근 권한이 없어요'))[0]).toBeInTheDocument()
  })

  test('a late response for a tab the user already left is ignored (stale request protection)', async () => {
    const user = setup()
    const slow = deferred<Response>()
    const { server } = backend()
    const all = pending25()
    server.on(SPACES, (r) => {
      if (r.query.get('status') === 'ON_HOLD') return slow.promise
      return json(pageOf(all, r.query))
    })
    renderApp(server, '/reviews')
    await signIn(user)
    await screen.findByRole('button', { name: '검수 대기 25' })
    await user.click(screen.getByRole('button', { name: '공개 보류' })) // parks on `slow`
    await user.click(screen.getByRole('button', { name: '검수 대기' }))
    await screen.findByRole('button', { name: '검수 대기 25' })
    await act(async () => { slow.resolve(json(fx.spacesOnHold)); await Promise.resolve() })
    expect(screen.queryByText('정왕 원룸촌 1층 공실')).toBeNull()
    expect(screen.getByText('페이지 1 / 2 · 전체 25건')).toBeInTheDocument()
  })
})

describe('review detail and decision', () => {
  async function openDetail(user: ReturnType<typeof setup>, server: FakeServer) {
    renderApp(server, '/reviews/101')
    await signIn(user)
    return screen.findByRole('heading', { name: '정왕역 인근 1층 코너 상가' })
  }
  const checkAll = async (user: ReturnType<typeof setup>) => {
    for (const item of ['제공 권한', '주소', '건물·호실', '면적', '용도']) await user.click(screen.getByRole('checkbox', { name: `${item}이(가) 증빙과 일치함` }))
  }

  test('renders server data only: registered info, provider, proofs (safe external links), reference links, history', async () => {
    const user = setup()
    const { server } = backend()
    await openDetail(user, server)
    expect(screen.getByText('경기도 시흥시 정왕동 1234')).toBeInTheDocument()
    expect(screen.getByText('○○빌딩 1층 101호')).toBeInTheDocument()
    expect(screen.getByText('66㎡')).toBeInTheDocument()
    expect(screen.getByText('제2종 근린생활시설')).toBeInTheDocument()
    expect(screen.getByText('회원 ID')).toBeInTheDocument()
    expect(screen.getByText('#5')).toBeInTheDocument()
    expect(screen.getByText('provider@fixture.invalid')).toBeInTheDocument()
    expect(screen.getByText('등록 안 됨')).toBeInTheDocument() // phone: null
    const remote = screen.getByRole('link', { name: '등기사항증명서 등기사항증명서.pdf 열기' })
    expect(remote).toHaveAttribute('href', 'https://fixture.invalid/proofs/21.pdf?X-Expires=600&X-Signature=fixture')
    expect(remote).toHaveAttribute('target', '_blank')
    expect(remote.getAttribute('rel')).toMatch(/noopener/)
    expect(remote.getAttribute('rel')).toMatch(/noreferrer/)
    expect(screen.getByRole('link', { name: '임대차계약서 임대차계약서.png 열기' })).toHaveAttribute('href', `${DEFAULT_API_BASE_URL}/local-storage/proofs/22.png`)
    expect(screen.getByRole('link', { name: '건축물대장 열람 (정부24)' })).toHaveAttribute('href', 'https://www.gov.kr/')
    expect(screen.getByText(/서버는 증빙을 자동으로 대조하지 않아요/)).toBeInTheDocument()
    expect(screen.getByText('호실이 증빙과 다릅니다.')).toBeInTheDocument()
    expect(screen.getByText(/확인 항목 4\/5/)).toBeInTheDocument()
    expect(screen.queryByText('확인 필요')).toBeNull() // no demo comparison table
    expect(screen.queryByRole('button', { name: '임시 저장' })).toBeNull()
    expect(screen.getByText(/증빙 임시 주소는 약 10분 뒤 만료돼요/)).toBeInTheDocument()
  })

  test('unsafe server URLs are not rendered as links', async () => {
    const user = setup()
    const { server } = backend()
    const bad = clone(fx.detailPending)
    bad.data.space.proofs[0].url = 'javascript:alert(1)'
    bad.data.referenceLinks[0].url = 'data:text/html,<b>x</b>'
    server.on(DETAIL, json(bad))
    await openDetail(user, server)
    expect(screen.queryByRole('link', { name: /등기사항증명서.pdf 열기/ })).toBeNull()
    expect(screen.getByRole('button', { name: /등기사항증명서.pdf 열 수 없음/ })).toBeDisabled()
    expect(screen.queryByRole('link', { name: '건축물대장 열람 (정부24)' })).toBeNull()
  })

  test('approve needs all five human checks; the confirmation states the real server effect; body matches the contract; list and counts refresh', async () => {
    const user = setup()
    const { server } = backend()
    await openDetail(user, server)
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    expect(screen.getByText('다섯 항목을 모두 확인해야 공개 승인할 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    await checkAll(user)
    expect(screen.getByText(/확인한 항목 5\/5/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent("공간 상태가 '공개'로 바뀌어 이용자의 지도·목록에 바로 보여요")
    expect(dialog).toHaveTextContent('실제 서버에 반영돼요. 데모가 아니에요.')
    expect(server.to(REVIEW)).toHaveLength(0)
    const dashBefore = server.to(DASH).length
    await user.dblClick(within(dialog).getByRole('button', { name: '공개 승인' }))
    expect(await screen.findByRole('heading', { name: '공간 검수 대기' })).toBeInTheDocument()
    expect(server.to(REVIEW)).toHaveLength(1)
    expect(server.to(REVIEW)[0].body).toEqual({
      decision: 'APPROVE',
      checklist: { authorityVerified: true, addressMatched: true, buildingUnitMatched: true, areaMatched: true, usageMatched: true },
    })
    expect(screen.getByText(/정왕역 인근 1층 코너 상가: 공개 승인 처리했어요/)).toBeInTheDocument()
    await waitFor(() => expect(server.to(DASH).length).toBeGreaterThan(dashBefore))
    expect(await screen.findByRole('link', { name: '공간 검수 24건' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '검수 대기 24' })).toBeInTheDocument()
  })

  test('approving a space without proofs is blocked locally with an explanation', async () => {
    const user = setup()
    const { server } = backend()
    const noProof = clone(fx.detailPending)
    noProof.data.space.proofs = []
    server.on(DETAIL, json(noProof))
    await openDetail(user, server)
    await checkAll(user)
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    expect(screen.getByText(/제출된 증빙이 없는 공간은 공개 승인할 수 없어요/)).toBeInTheDocument()
    expect(screen.getByText('제출된 증빙이 없어요. 공개 승인은 할 수 없어요.')).toBeInTheDocument()
    expect(server.to(REVIEW)).toHaveLength(0)
  })

  test('request-revision and hold need a reason (max 1000, no minimum); the trimmed reason and the unchecked items are sent', async () => {
    const user = setup()
    const { server } = backend()
    await openDetail(user, server)
    await user.click(screen.getByRole('radio', { name: /수정 요청/ }))
    expect(screen.getByLabelText(/처리 사유/)).toHaveAttribute('maxlength', '1000')
    await user.click(screen.getByRole('button', { name: '수정 요청' }))
    expect(screen.getByText('처리 사유를 입력해 주세요.')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: '주소이(가) 증빙과 일치함' }))
    await user.type(screen.getByLabelText(/처리 사유/), '  호실 확인 필요  ')
    await user.click(screen.getByRole('button', { name: '수정 요청' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent("공간 상태가 '수정 요청'으로 바뀌고 아래 사유가 제공자에게 그대로 보여요")
    expect(dialog).toHaveTextContent('사유: 호실 확인 필요')
    await user.click(within(dialog).getByRole('button', { name: '수정 요청' }))
    await screen.findByRole('heading', { name: '공간 검수 대기' })
    expect(server.to(REVIEW)[0].body).toEqual({
      decision: 'REQUEST_REVISION', reason: '호실 확인 필요',
      checklist: { authorityVerified: false, addressMatched: true, buildingUnitMatched: false, areaMatched: false, usageMatched: false },
    })
  })

  test('hold confirmation describes the hold effect', async () => {
    const user = setup()
    const { server } = backend()
    await openDetail(user, server)
    await user.click(screen.getByRole('radio', { name: /공개 보류/ }))
    await user.type(screen.getByLabelText(/처리 사유/), '증빙 부족')
    await user.click(screen.getByRole('button', { name: '공개 보류' }))
    expect(screen.getByRole('dialog')).toHaveTextContent("공간 상태가 '공개 보류'로 바뀌어 비공개로 유지")
  })

  test('theme correction: PUTs the chosen code (empty means null), reloads the detail, and shows server errors', async () => {
    const user = setup()
    const { server } = backend()
    const before = clone(fx.detailPending)
    before.data.space.commercialTheme = 'FOOD_ALLEY'
    const after = clone(fx.detailPending)
    after.data.space.commercialTheme = 'CAFE_STREET'
    const THEME = 'PUT /api/v1/admin/spaces/101/theme'
    server.on(DETAIL, json(before), json(after))
    server.on(THEME, json(after), json(fx.errInvalidStatus, 409))
    await openDetail(user, server)
    const select = screen.getByLabelText('상권 테마')
    expect(select).toHaveValue('FOOD_ALLEY')
    expect(screen.getByRole('button', { name: '테마 저장' })).toBeDisabled() // unchanged
    await user.selectOptions(select, 'CAFE_STREET')
    await user.click(screen.getByRole('button', { name: '테마 저장' }))
    expect(await screen.findByText("상권 테마를 '카페거리'(으)로 바꿨어요")).toBeInTheDocument()
    expect(server.to(THEME)[0].body).toEqual({ commercialTheme: 'CAFE_STREET' })
    await waitFor(() => expect(server.to(DETAIL)).toHaveLength(2))
    await waitFor(() => expect(screen.getByLabelText('상권 테마')).toHaveValue('CAFE_STREET'))
    await user.selectOptions(screen.getByLabelText('상권 테마'), '')
    await user.click(screen.getByRole('button', { name: '테마 저장' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('검수 대기 중인 공간만 검수할 수 있습니다.')
    expect(server.to(THEME)[1].body).toEqual({ commercialTheme: null })
    expect(screen.getByRole('button', { name: '테마 저장' })).toBeEnabled() // editable again after an error
  })

  test('theme save unlocks when reload returns unchanged detail', async () => {
    const user = setup()
    const { server } = backend()
    server.on('PUT /api/v1/admin/spaces/101/theme', json(fx.detailPending))
    await openDetail(user, server)
    await user.selectOptions(screen.getByLabelText('상권 테마'), 'CAFE_STREET')
    await user.click(screen.getByRole('button', { name: '테마 저장' }))
    await waitFor(() => expect(server.to(DETAIL)).toHaveLength(2))
    expect(screen.getByRole('button', { name: '테마 저장' })).toBeEnabled()
  })

  test('409 state change: explains, reloads the current detail and replaces the form', async () => {
    const user = setup()
    const { server } = backend()
    server.on(REVIEW, json(fx.errInvalidStatus, 409))
    server.on(DETAIL, json(fx.detailPending), json(fx.reviewApproved))
    await openDetail(user, server)
    await checkAll(user)
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공개 승인' }))
    expect(await screen.findByText(/이미 처리됐거나 검수 대기 상태가 아니라 처리하지 못했어요/)).toBeInTheDocument()
    expect(await screen.findByText(/지금 '공개' 상태예요/)).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /공개 승인/ })).toBeNull()
    expect(server.to(DETAIL)).toHaveLength(2)
    expect(server.to(REVIEW)).toHaveLength(1)
  })

  test('400 validation from the server is shown; the form stays editable', async () => {
    const user = setup()
    const { server } = backend()
    server.on(REVIEW, json(fx.errChecklist, 400))
    await openDetail(user, server)
    await checkAll(user)
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공개 승인' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('검수 항목 5개를 모두 확인해야 공개 승인할 수 있습니다.')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: '공개 승인' })).toBeEnabled()
  })

  test('unknown outcome (network): never auto-retried, submit locked until the detail is refreshed', async () => {
    const user = setup()
    const { server } = backend()
    server.on(REVIEW, () => { throw new TypeError('offline') })
    await openDetail(user, server)
    await checkAll(user)
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공개 승인' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('자동으로 다시 보내지 않았어요')
    expect(server.to(REVIEW)).toHaveLength(1)
    expect(screen.getByRole('button', { name: '공개 승인' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '상세 새로고침' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '공개 승인' })).toBeEnabled())
    expect(server.to(REVIEW)).toHaveLength(1)
  })

  test('submit while an expired token is rejected by the server filter refreshes once and sends one effective review', async () => {
    const user = setup()
    const { server } = backend()
    server.on(REVIEW, (r) => (r.headers.Authorization === 'Bearer fixture-access-1' ? json(fx.errExpiredToken, 401) : json(fx.reviewApproved)))
    server.on(REFRESH, json(fx.refreshRotated))
    await openDetail(user, server)
    await checkAll(user)
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공개 승인' }))
    await screen.findByRole('heading', { name: '공간 검수 대기' })
    expect(server.to(REFRESH)).toHaveLength(1)
    expect(server.to(REVIEW).map((c) => c.headers.Authorization)).toEqual(['Bearer fixture-access-1', 'Bearer fixture-access-2'])
  })

  test('proof URLs expire after 10 minutes: links turn into a disabled state and a refresh brings fresh ones', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    const user = userEvent.setup({ delay: null })
    const { server } = backend()
    await openDetail(user, server)
    expect(screen.getByRole('link', { name: /등기사항증명서.pdf 열기/ })).toBeInTheDocument()
    await act(async () => { vi.advanceTimersByTime(11 * 60 * 1000) })
    expect(screen.queryByRole('link', { name: /등기사항증명서.pdf 열기/ })).toBeNull()
    expect(screen.getByRole('button', { name: /등기사항증명서.pdf 주소 만료됨/ })).toBeDisabled()
    expect(screen.getByText(/증빙 임시 주소가 만료됐어요/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '증빙 주소 새로고침' }))
    expect(await screen.findByRole('link', { name: /등기사항증명서.pdf 열기/ })).toBeInTheDocument()
    expect(server.to(DETAIL)).toHaveLength(2)
  })

  test('refreshing keeps the checks the reviewer already made', async () => {
    const user = setup()
    const { server } = backend()
    await openDetail(user, server)
    await user.click(screen.getByRole('checkbox', { name: '면적이(가) 증빙과 일치함' }))
    await user.click(screen.getByRole('button', { name: '새로고침' }))
    await waitFor(() => expect(server.to(DETAIL)).toHaveLength(2))
    expect(screen.getByRole('checkbox', { name: '면적이(가) 증빙과 일치함' })).toBeChecked()
  })

  test('a non-numeric id is a 404 without any request; SPACE_NOT_FOUND is a 404 page', async () => {
    const user = setup()
    const { server } = backend()
    renderApp(server, '/reviews/abc')
    await signIn(user)
    expect(await screen.findByText('페이지를 찾을 수 없어요.')).toBeInTheDocument()
    expect(server.to('GET /api/v1/admin/spaces/abc')).toHaveLength(0)
    cleanup()
    const second = backend()
    second.server.on(DETAIL, json(fx.errNotFound, 404))
    renderApp(second.server, '/reviews/101')
    await signIn(setup())
    expect(await screen.findByText('페이지를 찾을 수 없어요.')).toBeInTheDocument()
  })
})

describe('space overview (ADM-05)', () => {
  test('"전체" omits status, chip counts come from the dashboard, rows link to the detail, filters query the server', async () => {
    const user = setup()
    const { server } = backend()
    server.on(SPACES, (r) => json(pageOf(r.query.has('status') ? [] : fx.spacesOnHold.data.content, r.query)))
    renderApp(server, '/spaces')
    await signIn(user)
    expect(await screen.findByRole('heading', { name: '공간 등록 현황' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: '정왕 원룸촌 1층 공실' })).toHaveAttribute('href', '/reviews/90')
    const first = server.to(SPACES)[0].query
    expect(first.has('status')).toBe(false)
    expect([first.get('page'), first.get('size')]).toEqual(['0', '20'])
    const filters = screen.getByRole('group', { name: '상태 필터' })
    await waitFor(() => expect(within(filters).getByRole('button', { name: '전체 76' })).toHaveAttribute('aria-pressed', 'true'))
    for (const name of ['공개 48', '수정 요청 1', '공개 보류 2']) expect(within(filters).getByRole('button', { name })).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('공개 보류')).toHaveClass('badge', 'danger')
    expect(screen.getByText('10.25')).toBeInTheDocument() // updatedAt
    await user.click(within(filters).getByRole('button', { name: '공개 48' }))
    expect(await screen.findByText("'공개' 상태의 공간이 없어요.")).toBeInTheDocument()
    expect(server.to(SPACES).at(-1)!.query.get('status')).toBe('PUBLISHED')
  })
})

describe('logout and modes', () => {
  test('logout returns to login, revokes the refresh token and a later protected visit asks to log in again', async () => {
    const user = setup()
    const { server } = backend()
    renderApp(server)
    await signIn(user)
    await screen.findByRole('heading', { name: '대시보드' })
    await user.click(screen.getByRole('button', { name: '로그아웃' }))
    expect(await screen.findByRole('heading', { name: '다시, 시흥 관리자' })).toBeInTheDocument()
    await waitFor(() => expect(server.to(LOGOUT)).toHaveLength(1))
    expect(server.to(LOGOUT)[0].body).toEqual({ refreshToken: 'fixture-refresh-1' })
    expect(screen.getByText('로그아웃했어요.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '운영 지표' })).toBeNull()
  })

  test('demo mode makes no API call at all and is not available as a fallback inside a live session', async () => {
    const user = setup()
    const server = new FakeServer()
    server.install()
    sessionStorage.setItem('dasi-admin-demo', '1')
    render(<MemoryRouter initialEntries={['/reviews']}><App /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: '전체 12' })).toBeInTheDocument()
    expect(screen.getByText(/데모 모드 · 예시 데이터/)).toBeInTheDocument()
    expect(server.calls).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: '로그아웃' }))
    expect(server.calls).toHaveLength(0)
    expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
  })

  test('logging in live clears a leftover demo flag; the live shell has no demo banner', async () => {
    const user = setup()
    const { server } = backend()
    sessionStorage.setItem('dasi-admin-demo', '1')
    renderApp(server, '/login')
    await signIn(user)
    await screen.findByRole('heading', { name: '대시보드' })
    expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
    expect(screen.queryByText(/데모 모드 · 예시 데이터/)).toBeNull()
    expect(await screen.findByRole('region', { name: '운영 지표' })).toHaveTextContent('48')
  })
})

// ---------- 독립 리뷰(review.md) R1–R4 회귀 + HOLD 요청 본문 ----------

describe('review corrections', () => {
  const ITEMS = ['제공 권한', '주소', '건물·호실', '면적', '용도']
  const checked = () => screen.getAllByRole('checkbox').filter((c) => (c as HTMLInputElement).checked).length
  async function openChecked(server: FakeServer) {
    const user = setup()
    renderApp(server, '/reviews/101')
    await signIn(user)
    await screen.findByRole('heading', { name: '정왕역 인근 1층 코너 상가' })
    for (const item of ITEMS) await user.click(screen.getByRole('checkbox', { name: `${item}이(가) 증빙과 일치함` }))
    expect(checked()).toBe(5)
    return user
  }
  const reload = async (user: ReturnType<typeof setup>, server: FakeServer, calls: number) => {
    await user.click(screen.getByRole('button', { name: '새로고침' }))
    await waitFor(() => expect(server.to(DETAIL)).toHaveLength(calls))
    await act(async () => { await Promise.resolve() })
  }
  const approve = async (user: ReturnType<typeof setup>) => {
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공개 승인' }))
  }

  type Edit = [string, (d: any) => void]
  const contentChanges: Edit[] = [
    ['address', (d) => { d.data.space.address = '경기도 시흥시 정왕동 9999' }],
    ['area', (d) => { d.data.space.areaSqm = 120 }],
    ['building unit', (d) => { d.data.space.unitNumber = '2층 202호' }],
    ['building use', (d) => { d.data.space.buildingUse = 'SALES' }],
    ['provider identity', (d) => { d.data.provider.id = 6; d.data.provider.name = '박제공' }],
    ['proof replaced (new id and file)', (d) => { d.data.space.proofs = [{ ...d.data.space.proofs[0], id: 900, originalName: '새로운등기.pdf', url: 'https://fixture.invalid/new-proof.pdf' }] }],
    ['proof metadata (same id, new size)', (d) => { d.data.space.proofs[0].fileSize = 999 }],
    ['proof metadata (same id, new filename)', (d) => { d.data.space.proofs[0].originalName = '바뀐이름.pdf' }],
    ['proof removed', (d) => { d.data.space.proofs.pop() }],
  ]
  test.each(contentChanges)('R1: a refresh that changes %s clears all five checks, explains why, and re-blocks approval', async (_n, edit) => {
    const changed = clone(fx.detailPending)
    edit(changed)
    const { server } = backend()
    server.on(DETAIL, json(fx.detailPending), json(changed))
    const user = await openChecked(server)
    await reload(user, server, 2)
    expect(checked()).toBe(0)
    expect(screen.getByText(/확인 체크를 모두 지웠어요/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    expect(screen.getByText('다섯 항목을 모두 확인해야 공개 승인할 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(server.to(REVIEW)).toHaveLength(0)
    for (const item of ITEMS) await user.click(screen.getByRole('checkbox', { name: `${item}이(가) 증빙과 일치함` }))
    expect(screen.queryByText(/확인 체크를 모두 지웠어요/)).toBeNull() // notice goes away once the reviewer re-checks
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  const preserved: Edit[] = [
    ['only the signed proof URLs renew', (d) => { for (const p of d.data.space.proofs) p.url = `${p.url}&renewed=1` }],
    ['only updatedAt and unreviewed fields change', (d) => { d.data.space.updatedAt = '2026-11-04T11:00:00'; d.data.space.description = '소개 수정'; d.data.space.dailyPrice = 40000 }],
  ]
  test.each(preserved)('R1 control: checks stay when %s', async (_n, edit) => {
    const same = clone(fx.detailPending)
    edit(same)
    const { server } = backend()
    server.on(DETAIL, json(fx.detailPending), json(same))
    const user = await openChecked(server)
    await reload(user, server, 2)
    expect(checked()).toBe(5)
    expect(screen.queryByText(/확인 체크를 모두 지웠어요/)).toBeNull()
  })

  test('R2: after a 409 whose detail reload fails, submission stays locked (and the message does not claim a reload)', async () => {
    const { server } = backend()
    server.on(DETAIL, json(fx.detailPending), () => { throw new TypeError('offline during reload') }, () => { throw new TypeError('still offline') }, json(fx.detailPending))
    server.on(REVIEW, json(fx.errInvalidStatus, 409), json(fx.reviewApproved))
    const user = await openChecked(server)
    await approve(user)
    await screen.findByText(/화면의 정보는 이전에 불러온 내용이에요/)
    expect(server.to(DETAIL)).toHaveLength(2)
    expect(screen.getByText(/이미 처리됐거나 검수 대기 상태가 아니라/)).toBeInTheDocument()
    expect(screen.queryByText(/다시 불러왔어요/)).toBeNull()
    const submit = () => screen.getByRole('button', { name: '공개 승인' })
    expect(submit()).toBeDisabled()
    expect(screen.getByRole('radio', { name: /수정 요청/ })).toBeDisabled()
    expect(checked()).toBe(5)
    // a second failed reload keeps the lock too
    await user.click(screen.getByRole('button', { name: '상세 새로고침' }))
    await waitFor(() => expect(server.to(DETAIL)).toHaveLength(3))
    await act(async () => { await Promise.resolve() })
    expect(submit()).toBeDisabled()
    expect(server.to(REVIEW)).toHaveLength(1)
    // only a successful current detail unlocks, and unchanged content keeps the reviewer's checks
    await user.click(screen.getByRole('button', { name: '상세 새로고침' }))
    await waitFor(() => expect(submit()).toBeEnabled())
    expect(checked()).toBe(5)
    expect(screen.queryByRole('button', { name: '상세 새로고침' })).toBeNull()
    await user.click(submit())
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공개 승인' }))
    await screen.findByRole('heading', { name: '공간 검수 대기' })
    expect(server.to(REVIEW)).toHaveLength(2)
  })

  test('R2: a conflict reload that succeeds still shows the explanation with the current (non-pending) state and no form', async () => {
    const { server } = backend()
    server.on(DETAIL, json(fx.detailPending), json(fx.reviewApproved))
    server.on(REVIEW, json(fx.errInvalidStatus, 409))
    const user = await openChecked(server)
    await approve(user)
    expect(await screen.findByText(/지금 '공개' 상태예요/)).toBeInTheDocument()
    expect(screen.getByText(/이미 처리됐거나 검수 대기 상태가 아니라/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '공개 승인' })).toBeNull()
  })

  test('R2: a vanished space (SPACE_NOT_FOUND) locks submission when the reload fails and shows 404 once the reload reports it', async () => {
    const { server } = backend()
    server.on(DETAIL, json(fx.detailPending), () => { throw new TypeError('offline') }, json(fx.errNotFound, 404))
    server.on(REVIEW, json(fx.errNotFound, 404))
    const user = await openChecked(server)
    await approve(user)
    await screen.findByText(/화면의 정보는 이전에 불러온 내용이에요/)
    expect(screen.getByRole('button', { name: '공개 승인' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '상세 새로고침' }))
    expect(await screen.findByText('페이지를 찾을 수 없어요.')).toBeInTheDocument()
    expect(server.to(REVIEW)).toHaveLength(1)
  })

  test('R4: a proof with a null or missing filename stays reviewable with a stable visible and accessible name', async () => {
    const { server } = backend()
    const blank = clone(fx.detailNullProofName)
    server.on(DETAIL, json(blank))
    const user = setup()
    renderApp(server, '/reviews/101')
    await signIn(user)
    await screen.findByRole('heading', { name: '정왕역 인근 1층 코너 상가' })
    expect(screen.getByRole('link', { name: '등기사항증명서 증빙 #21 열기' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '임대차계약서 증빙 #22 열기' })).toBeInTheDocument()
    expect(screen.getByText(/증빙 #21 \(파일명 없음\)/)).toBeInTheDocument()
    expect(screen.getByText(/증빙 #22 \(파일명 없음\)/)).toBeInTheDocument()
    expect(screen.queryByText(/null|undefined/)).toBeNull()
    for (const item of ITEMS) await user.click(screen.getByRole('checkbox', { name: `${item}이(가) 증빙과 일치함` }))
    await user.click(screen.getByRole('button', { name: '공개 승인' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  test('R4: a blank (whitespace-only) filename also falls back to the proof ID', async () => {
    const { server } = backend()
    const blank = clone(fx.detailPending)
    blank.data.space.proofs[0].originalName = '   '
    server.on(DETAIL, json(blank))
    renderApp(server, '/reviews/101')
    await signIn(setup())
    expect(await screen.findByRole('link', { name: '등기사항증명서 증빙 #21 열기' })).toBeInTheDocument()
  })

  test('hold: the submitted POST body carries decision HOLD, the trimmed reason and exactly the checks the reviewer set', async () => {
    const { server } = backend()
    const user = setup()
    renderApp(server, '/reviews/101')
    await signIn(user)
    await screen.findByRole('heading', { name: '정왕역 인근 1층 코너 상가' })
    await user.click(screen.getByRole('checkbox', { name: '제공 권한이(가) 증빙과 일치함' }))
    await user.click(screen.getByRole('checkbox', { name: '주소이(가) 증빙과 일치함' }))
    await user.click(screen.getByRole('radio', { name: /공개 보류/ }))
    await user.type(screen.getByLabelText(/처리 사유/), '  증빙 부족으로 보류  ')
    await user.click(screen.getByRole('button', { name: '공개 보류' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent("공간 상태가 '공개 보류'로 바뀌어 비공개로 유지")
    await user.dblClick(within(dialog).getByRole('button', { name: '공개 보류' }))
    await screen.findByRole('heading', { name: '공간 검수 대기' })
    expect(server.to(REVIEW)).toHaveLength(1)
    expect(server.to(REVIEW)[0].body).toEqual({
      decision: 'HOLD', reason: '증빙 부족으로 보류',
      checklist: { authorityVerified: true, addressMatched: true, buildingUnitMatched: false, areaMatched: false, usageMatched: false },
    })
    expect(screen.getByText(/정왕역 인근 1층 코너 상가: 공개 보류 처리했어요/)).toBeInTheDocument()
  })
})
