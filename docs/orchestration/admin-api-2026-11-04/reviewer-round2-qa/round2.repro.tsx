// Independent round-two checks. No real network, no product-source mutations.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../../../../src/App'
import { adminEndpoints, parseSpaceDetail } from '../../../../src/adminApi'
import { AdminSession } from '../../../../src/session'
import { clone, deferred, FakeServer, fx, json, pageOf, pending25 } from '../../../../src/testSupport'

const DETAIL = 'GET /api/v1/admin/spaces/101'
const REVIEW = 'POST /api/v1/admin/spaces/101/reviews'
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear() })

async function openChecked(server: FakeServer) {
  server.on('POST /api/v1/auth/login', json(fx.loginAdmin)).on('GET /api/v1/admin/dashboard', json(fx.dashboard)).install()
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/reviews/101']}><App /></MemoryRouter>)
  await user.type(await screen.findByLabelText('이메일'), 'admin@fixture.invalid')
  await user.type(screen.getByLabelText('비밀번호'), 'fixture-password')
  await user.click(screen.getByRole('button', { name: '로그인' }))
  await screen.findByRole('heading', { name: fx.detailPending.data.space.title })
  for (const checkbox of screen.getAllByRole('checkbox')) await user.click(checkbox)
  return user
}

type DetailFixture = typeof fx.detailPending
const changes: [string, (d: DetailFixture) => void][] = [
  ['provider ID alone', d => { d.data.provider.id += 1 }],
  ['provider name alone', d => { d.data.provider.name = '다른 제공자' }],
  ['building name alone', d => { d.data.space.buildingName = '다른 건물' }],
  ['title', d => { d.data.space.title = '변경된 공간명' }],
  ['region', d => { d.data.space.region = 'BAEGOT' }],
  ['proof kind alone', d => { d.data.space.proofs[0].proofType = 'POWER_OF_ATTORNEY' }],
  ['proof MIME alone', d => { d.data.space.proofs[0].contentType = 'image/png' }],
  ['proof creation time alone', d => { d.data.space.proofs[0].createdAt = '2026-11-04T10:00:00' }],
  ['proof addition', d => { d.data.space.proofs.push({ ...d.data.space.proofs[0], id: 300 }) }],
]
test.each(changes)('R1 expanded: %s invalidates all checks without a timestamp change', async (_name, change) => {
  const next = clone(fx.detailPending)
  change(next)
  const server = new FakeServer().on(DETAIL, json(fx.detailPending), json(next))
  const user = await openChecked(server)
  await user.click(screen.getByRole('button', { name: '새로고침' }))
  await screen.findByText(/확인 체크를 모두 지웠어요/)
  expect(screen.getAllByRole('checkbox').every(c => !(c as HTMLInputElement).checked)).toBe(true)
  await user.click(screen.getByRole('button', { name: '공개 승인' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(server.to(REVIEW)).toHaveLength(0)
})

test('R1: an evidence-changing load closes an already open confirmation', async () => {
  const next = clone(fx.detailPending)
  next.data.space.address = '검토 후 변경된 주소'
  const gate = deferred<Response>()
  const server = new FakeServer().on(DETAIL, json(fx.detailPending), () => gate.promise)
  const user = await openChecked(server)
  const refresh = screen.getByRole('button', { name: '새로고침' })
  await user.click(screen.getByRole('button', { name: '공개 승인' }))
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  // Deliberately drive the load callback behind the inert modal to test its defensive
  // completion path. This is not a claim that keyboard users can click inert content.
  fireEvent.click(refresh)
  await waitFor(() => expect(server.to(DETAIL)).toHaveLength(2))
  await act(async () => { gate.resolve(json(next)) })
  await screen.findByText('검토 후 변경된 주소')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.querySelector('[inert]')).toBeNull()
  expect(screen.getAllByRole('checkbox').every(c => !(c as HTMLInputElement).checked)).toBe(true)
  expect(server.to(REVIEW)).toHaveLength(0)
})

test('R1 control: proof ordering plus renewed URLs preserves checks', async () => {
  const next = clone(fx.detailPending)
  next.data.space.proofs.reverse()
  for (const proof of next.data.space.proofs) proof.url = `https://fixture.invalid/renewed/${proof.id}?signature=two`
  const server = new FakeServer().on(DETAIL, json(fx.detailPending), json(next))
  const user = await openChecked(server)
  await user.click(screen.getByRole('button', { name: '새로고침' }))
  await waitFor(() => expect(screen.getByRole('link', { name: /등기사항증명서.*열기/ })).toHaveAttribute('href', 'https://fixture.invalid/renewed/21?signature=two'))
  expect(screen.getAllByRole('checkbox').every(c => (c as HTMLInputElement).checked)).toBe(true)
  expect(screen.queryByText(/확인 체크를 모두 지웠어요/)).toBeNull()
})

test('R3: late obsolete-token revocation failure does not alter a new session or its bearer token', async () => {
  const body = deferred<string>(), started = deferred<void>(), cleanupGate = deferred<Response>()
  const third = clone(fx.loginAdmin)
  third.data.accessToken = 'fixture-access-3'; third.data.refreshToken = 'fixture-refresh-3'
  const revocations: string[] = [], auths: string[] = []
  let loginCount = 0
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
    const path = new URL(String(input)).pathname
    if (path.endsWith('/login')) return json(++loginCount === 1 ? fx.loginAdmin : third)
    if (path.endsWith('/refresh')) {
      const r = json(fx.refreshRotated)
      r.text = () => { started.resolve(); return body.promise }
      return r
    }
    if (path.endsWith('/logout')) {
      const token = JSON.parse(String(init?.body)).refreshToken
      revocations.push(token)
      return token === 'fixture-refresh-2' ? cleanupGate.promise : json(fx.logoutOk)
    }
    if (path.endsWith('/dashboard')) {
      const auth = (init?.headers as Record<string, string>).Authorization
      auths.push(auth)
      return auth === 'Bearer fixture-access-1' ? json(fx.errExpiredToken, 401) : json(fx.dashboard)
    }
    throw Error(`unexpected ${path}`)
  }))
  const session = new AdminSession()
  await session.login('admin@fixture.invalid', 'pw')
  const pending = adminEndpoints(session.request).dashboard().catch(e => e)
  await started.promise
  body.resolve(JSON.stringify(fx.refreshRotated))
  const logout = session.logout()
  const login = session.login('admin@fixture.invalid', 'pw')
  await Promise.all([logout, login])
  expect(await pending).toMatchObject({ kind: 'cancelled' })
  await waitFor(() => expect(revocations).toEqual(expect.arrayContaining(['fixture-refresh-1', 'fixture-refresh-2'])))
  expect(revocations).not.toContain('fixture-refresh-3')
  cleanupGate.resolve(json({ success: false, error: { code: 'INTERNAL_SERVER_ERROR', message: 'fixture cleanup failed' } }, 500))
  await act(async () => { await Promise.resolve() })
  expect(session.getState().status).toBe('authenticated')
  await adminEndpoints(session.request).dashboard()
  expect(auths.at(-1)).toBe('Bearer fixture-access-3')
})

test('R4: a successful review response with null/absent filenames remains a known success', async () => {
  const server = new FakeServer().on('POST /api/v1/auth/login', json(fx.loginAdmin))
    .on(REVIEW, json(fx.detailNullProofName))
  server.install()
  const session = new AdminSession()
  await session.login('admin@fixture.invalid', 'pw')
  const result = await adminEndpoints(session.request).review(101, { decision: 'HOLD', reason: '검토 필요', checklist: { authorityVerified: false, addressMatched: false, buildingUnitMatched: false, areaMatched: false, usageMatched: false } })
  expect(result.space.proofs.map(p => p.originalName)).toEqual([null, null])
  expect(server.to(REVIEW)).toHaveLength(1)
  expect(parseSpaceDetail(fx.detailNullProofName.data).space.proofs).toHaveLength(2)
})

test('paging helper follows requested page/size across 25 ordered unique records', () => {
  const records = pending25()
  expect(new Set(records.map(r => r.id)).size).toBe(25)
  expect(records.map(r => r.updatedAt)).toEqual(records.map(r => r.updatedAt).sort())
  for (const [page, size, length, totalPages, hasNext] of [[0, 20, 20, 2, true], [1, 20, 5, 2, false], [0, 3, 3, 9, true], [8, 3, 1, 9, false]] as const) {
    const response = pageOf(records, new URLSearchParams({ page: String(page), size: String(size) }))
    expect(response.data).toMatchObject({ page, size, totalElements: 25, totalPages, hasNext })
    expect(response.data.content).toEqual(records.slice(page * size, page * size + length))
  }
})
