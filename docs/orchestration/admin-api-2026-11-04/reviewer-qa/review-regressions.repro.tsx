// Independent regression expectations, deliberately fail on the reviewed source.
// All network is replaced by contract-shaped fixtures; no real account or server.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../../../src/App'
import { AdminSession } from '../../../../src/session'
import { adminEndpoints, parseSpaceDetail } from '../../../../src/adminApi'
import { clone, deferred, FakeServer, fx, json } from '../../../../src/testSupport'

const LOGIN = 'POST /api/v1/auth/login'
const REFRESH = 'POST /api/v1/auth/refresh'
const LOGOUT = 'POST /api/v1/auth/logout'
const DETAIL = 'GET /api/v1/admin/spaces/101'
const REVIEW = 'POST /api/v1/admin/spaces/101/reviews'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); sessionStorage.clear(); localStorage.clear() })

async function openDetail(server: FakeServer) {
  const user = userEvent.setup()
  server.on(LOGIN, json(fx.loginAdmin)).on('GET /api/v1/admin/dashboard', json(fx.dashboard)).install()
  render(<MemoryRouter initialEntries={['/reviews/101']}><App /></MemoryRouter>)
  await user.type(await screen.findByLabelText('이메일'), 'admin@fixture.invalid')
  await user.type(screen.getByLabelText('비밀번호'), 'fixture-password')
  await user.click(screen.getByRole('button', { name: '로그인' }))
  await screen.findByRole('heading', { name: fx.detailPending.data.space.title })
  for (const c of screen.getAllByRole('checkbox')) await user.click(c)
  return user
}

test('R1: changed registered information and replaced proofs invalidate prior manual checks', async () => {
  const changed = clone(fx.detailPending)
  changed.data.space.address = '경기도 시흥시 정왕동 9999'
  changed.data.space.areaSqm = 120
  changed.data.space.updatedAt = '2026-11-04T11:00:00'
  changed.data.space.proofs = [{ ...changed.data.space.proofs[0], id: 900, originalName: '새로운등기.pdf', url: 'https://fixture.invalid/new-proof.pdf' }]
  const server = new FakeServer().on(DETAIL, json(fx.detailPending), json(changed))
  const user = await openDetail(server)
  await user.click(screen.getByRole('button', { name: '새로고침' }))
  await screen.findByText('경기도 시흥시 정왕동 9999')
  expect(screen.getByText('120㎡')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /새로운등기.pdf 열기/ })).toBeInTheDocument()
  expect(screen.getAllByRole('checkbox').filter((c) => (c as HTMLInputElement).checked)).toHaveLength(0)
})

test('R2: a confirmed status conflict with a failed detail reload must keep submission locked', async () => {
  const server = new FakeServer()
    .on(DETAIL, json(fx.detailPending), () => { throw new TypeError('offline during reload') })
    .on(REVIEW, json(fx.errInvalidStatus, 409))
  const user = await openDetail(server)
  await user.click(screen.getByRole('button', { name: '공개 승인' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공개 승인' }))
  await screen.findByText(/화면의 정보는 이전에 불러온 내용이에요/)
  expect(server.to(DETAIL)).toHaveLength(2)
  expect(screen.getByRole('button', { name: '공개 승인' })).toBeDisabled()
})

test('R3: logout revokes a known rotated token from a refresh completion racing logout', async () => {
  const body = deferred<string>()
  const bodyReadStarted = deferred<void>()
  const revocations: unknown[] = []
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
    const path = new URL(String(input)).pathname
    if (path.endsWith('/login')) return json(fx.loginAdmin)
    if (path.endsWith('/refresh')) {
      const response = json(fx.refreshRotated)
      // The body has finished reading: resolving its promise cannot be undone
      // by an abort that runs before callApi resumes from await response.text().
      response.text = () => { bodyReadStarted.resolve(); return body.promise }
      return response
    }
    if (path.endsWith('/logout')) {
      revocations.push(JSON.parse(String(init?.body)))
      return json(fx.logoutOk)
    }
    if (path.endsWith('/dashboard')) return json(fx.errExpiredToken, 401)
    throw new Error(`unexpected fixture route: ${path}`)
  }))
  const session = new AdminSession()
  await session.login('admin@fixture.invalid', 'fixture-password')
  const pending = adminEndpoints(session.request).dashboard().catch((e) => e)
  await bodyReadStarted.promise
  body.resolve(JSON.stringify(fx.refreshRotated))
  await session.logout()
  expect(await pending).toMatchObject({ kind: 'cancelled' })
  expect(session.getState()).toMatchObject({ status: 'anonymous', notice: 'loggedOut' })
  expect(revocations).toContainEqual({ refreshToken: 'fixture-refresh-2' })
})

test('control: unchanged content with only renewed proof URLs preserves existing checks', async () => {
  const renewed = clone(fx.detailPending)
  renewed.data.space.proofs[0].url = 'https://fixture.invalid/proofs/21.pdf?new-signature=fixture'
  const server = new FakeServer().on(DETAIL, json(fx.detailPending), json(renewed))
  const user = await openDetail(server)
  await user.click(screen.getByRole('button', { name: '새로고침' }))
  await waitFor(() => expect(server.to(DETAIL)).toHaveLength(2))
  await act(async () => { await Promise.resolve() })
  expect(screen.getAllByRole('checkbox').filter((c) => (c as HTMLInputElement).checked)).toHaveLength(5)
})


test('R4: the detail parser accepts the nullable original filename allowed by backend storage/entity/DTO', () => {
  const nullable = clone(fx.detailPending)
  ;(nullable.data.space.proofs[0] as { originalName: string | null }).originalName = null
  expect(() => parseSpaceDetail(nullable.data)).not.toThrow()
})
