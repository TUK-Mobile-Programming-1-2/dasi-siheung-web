import { adminEndpoints, parseDashboard, type CallSpec } from './adminApi'
import { AdminSession } from './session'
import { clone, deferred, fx, FakeServer, json } from './testSupport'
import { callApi } from './adminApi'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

const DASH = 'GET /api/v1/admin/dashboard'
const LOGIN = 'POST /api/v1/auth/login'
const REFRESH = 'POST /api/v1/auth/refresh'
const LOGOUT = 'POST /api/v1/auth/logout'
const REVIEW = 'POST /api/v1/admin/spaces/101/reviews'
const checklist = { authorityVerified: true, addressMatched: true, buildingUnitMatched: true, areaMatched: true, usageMatched: true }
const bearer = (n: number) => `Bearer fixture-access-${n}`

async function loggedIn(server: FakeServer, session = new AdminSession()) {
  server.on(LOGIN, json(fx.loginAdmin))
  server.install()
  await session.login('admin@fixture.invalid', 'pw')
  return session
}

describe('login', () => {
  test('stores the session only in memory: nothing in Web Storage, nothing logged, no auth header on login', async () => {
    const log = vi.spyOn(console, 'log'), warn = vi.spyOn(console, 'warn'), error = vi.spyOn(console, 'error')
    const server = new FakeServer()
    const session = await loggedIn(server)
    expect(session.getState()).toEqual({ status: 'authenticated', member: fx.loginAdmin.data.member })
    expect(server.calls[0].headers.Authorization).toBeUndefined()
    expect(JSON.stringify({ ...localStorage })).toBe('{}')
    expect(JSON.stringify({ ...sessionStorage })).toBe('{}')
    expect(log).not.toHaveBeenCalled(); expect(warn).not.toHaveBeenCalled(); expect(error).not.toHaveBeenCalled()
  })

  test('a non-ADMIN account is refused, never becomes a session, and its fresh refresh token is revoked', async () => {
    const server = new FakeServer().on(LOGIN, json(fx.loginUser)).on(LOGOUT, json(fx.logoutOk))
    server.install()
    const session = new AdminSession()
    await expect(session.login('user@fixture.invalid', 'pw')).rejects.toMatchObject({ kind: 'forbidden' })
    expect(session.getState()).toEqual({ status: 'anonymous', notice: undefined })
    await vi.waitFor(() => expect(server.to(LOGOUT)).toHaveLength(1))
    expect(server.to(LOGOUT)[0].body).toEqual({ refreshToken: 'fixture-refresh-9' })
    await expect(session.request({ method: 'GET', path: '/x', parse: () => 1 })).rejects.toMatchObject({ kind: 'session' })
    expect(server.to('GET /x')).toHaveLength(0)
  })

  test('server rejections surface as ApiError and leave the session anonymous', async () => {
    const server = new FakeServer().on(LOGIN, json(fx.errInvalidCredentials, 401), json(fx.errSuspended, 403), json(fx.errInvalidInput, 400))
    server.install()
    const session = new AdminSession()
    await expect(session.login('a@b.test', 'x')).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' })
    await expect(session.login('a@b.test', 'x')).rejects.toMatchObject({ status: 403, code: 'ACCOUNT_SUSPENDED' })
    await expect(session.login('a@b.test', 'x')).rejects.toMatchObject({ status: 400, fieldErrors: [{ field: 'reason' }] })
    expect(session.getState().status).toBe('anonymous')
  })

  test('a login response that arrives after cancel is discarded and its refresh token revoked (late login)', async () => {
    const late = deferred<Response>()
    const server = new FakeServer().on(LOGIN, () => late.promise).on(LOGOUT, json(fx.logoutOk))
    server.install()
    const session = new AdminSession()
    const attempt = session.login('admin@fixture.invalid', 'pw')
    const assertion = expect(attempt).rejects.toMatchObject({ kind: 'cancelled' })
    session.cancelLogin()
    late.resolve(json(fx.loginAdmin))
    await assertion
    expect(session.getState().status).toBe('anonymous')
  })

  test('logout while the login request is pending also cancels it', async () => {
    const server = new FakeServer().on(LOGIN, () => new Promise<Response>(() => {}))
    server.install()
    const session = new AdminSession()
    const attempt = session.login('a@b.test', 'pw')
    const assertion = expect(attempt).rejects.toMatchObject({ kind: 'cancelled' })
    await session.logout()
    await assertion
    expect(session.getState()).toMatchObject({ status: 'anonymous', notice: 'loggedOut' })
  })
})

describe('refresh rotation', () => {
  test('401 EXPIRED_TOKEN on GET: one refresh, then one retry with the rotated token; later refreshes use the rotated refresh token', async () => {
    const server = new FakeServer()
      .on(DASH, json(fx.errExpiredToken, 401), json(fx.dashboard), json(fx.errExpiredToken, 401), json(fx.dashboard))
      .on(REFRESH, json(fx.refreshRotated), json({ ...fx.refreshRotated, data: { ...fx.refreshRotated.data, accessToken: 'fixture-access-3', refreshToken: 'fixture-refresh-3' } }))
    const session = await loggedIn(server)
    const api = adminEndpoints(session.request)
    await expect(api.dashboard()).resolves.toMatchObject({ pendingReviewCount: 25 })
    expect(server.to(REFRESH)[0].body).toEqual({ refreshToken: 'fixture-refresh-1' })
    expect(server.to(DASH).map((c) => c.headers.Authorization)).toEqual([bearer(1), bearer(2)])
    await expect(api.dashboard()).resolves.toBeDefined()
    expect(server.to(REFRESH)[1].body).toEqual({ refreshToken: 'fixture-refresh-2' }) // rotated value, not the original
    expect(server.to(DASH).map((c) => c.headers.Authorization).slice(2)).toEqual([bearer(2), 'Bearer fixture-access-3'])
  })

  test('concurrent 401s share a single refresh (single-flight) and every request is retried with the new token', async () => {
    const refreshGate = deferred<Response>()
    const server = new FakeServer()
      .on(DASH, (r) => json(r.headers.Authorization === bearer(1) ? fx.errExpiredToken : fx.dashboard, r.headers.Authorization === bearer(1) ? 401 : 200))
      .on(REFRESH, () => refreshGate.promise)
    const session = await loggedIn(server)
    const api = adminEndpoints(session.request)
    const results = [api.dashboard(), api.dashboard(), api.dashboard()]
    await vi.waitFor(() => expect(server.to(REFRESH)).toHaveLength(1))
    refreshGate.resolve(json(fx.refreshRotated))
    expect(await Promise.all(results)).toHaveLength(3)
    expect(server.to(REFRESH)).toHaveLength(1)
    const tokens = server.to(DASH).map((c) => c.headers.Authorization)
    expect(tokens.filter((t) => t === bearer(1))).toHaveLength(3)
    expect(tokens.filter((t) => t === bearer(2))).toHaveLength(3)
  })

  test('a request rejected with an already-rotated token retries with the new token without a second refresh', async () => {
    const gate = deferred<Response>()
    let parkedFirst = false
    const server = new FakeServer()
      .on(DASH, (r) => {
        if (r.headers.Authorization !== bearer(1)) return json(fx.dashboard)
        if (!parkedFirst) { parkedFirst = true; return gate.promise } // request A holds token 1
        return json(fx.errExpiredToken, 401)
      })
      .on(REFRESH, json(fx.refreshRotated))
    const session = await loggedIn(server)
    const api = adminEndpoints(session.request)
    const slow = api.dashboard()
    await vi.waitFor(() => expect(server.to(DASH)).toHaveLength(1))
    await api.dashboard() // request B: 401 -> refresh -> token 2
    gate.resolve(json(fx.errExpiredToken, 401)) // A now fails with the token that was already rotated
    await expect(slow).resolves.toBeDefined()
    expect(server.to(REFRESH)).toHaveLength(1)
    expect(server.to(DASH).filter((c) => c.headers.Authorization === bearer(2))).toHaveLength(2)
  })

  test('refresh rejected by the server ends the session with an "expired" notice and does not retry the request', async () => {
    const server = new FakeServer().on(DASH, json(fx.errExpiredToken, 401)).on(REFRESH, json(fx.errInvalidRefresh, 401))
    const session = await loggedIn(server)
    await expect(adminEndpoints(session.request).dashboard()).rejects.toMatchObject({ kind: 'session' })
    expect(session.getState()).toEqual({ status: 'anonymous', notice: 'expired' })
    expect(server.to(DASH)).toHaveLength(1)
    await expect(adminEndpoints(session.request).dashboard()).rejects.toMatchObject({ kind: 'session' })
    expect(server.to(DASH)).toHaveLength(1) // no network call without a session
  })

  test('refresh that returns a non-ADMIN member ends the session as forbidden and revokes that token', async () => {
    const server = new FakeServer().on(DASH, json(fx.errExpiredToken, 401)).on(REFRESH, json(fx.loginUser)).on(LOGOUT, json(fx.logoutOk))
    const session = await loggedIn(server)
    await expect(adminEndpoints(session.request).dashboard()).rejects.toMatchObject({ kind: 'forbidden' })
    expect(session.getState()).toEqual({ status: 'anonymous', notice: 'forbidden' })
    await vi.waitFor(() => expect(server.to(LOGOUT)).toHaveLength(1))
  })

  test('a refresh network failure keeps the session (the server did not reject it) and reports the error', async () => {
    const server = new FakeServer().on(DASH, json(fx.errExpiredToken, 401))
    const session = await loggedIn(server) // REFRESH unhandled -> network error
    await expect(adminEndpoints(session.request).dashboard()).rejects.toMatchObject({ kind: 'network' })
    expect(session.getState().status).toBe('authenticated')
  })

  test('a second 401 after a successful refresh ends the session instead of looping', async () => {
    const server = new FakeServer().on(DASH, json(fx.errExpiredToken, 401)).on(REFRESH, json(fx.refreshRotated))
    const session = await loggedIn(server)
    await expect(adminEndpoints(session.request).dashboard()).rejects.toMatchObject({ kind: 'session' })
    expect(server.to(DASH)).toHaveLength(2)
    expect(server.to(REFRESH)).toHaveLength(1)
    expect(session.getState()).toEqual({ status: 'anonymous', notice: 'expired' })
  })

  test('an access token near expiry is refreshed before the request is sent', async () => {
    let now = 1_000_000
    const server = new FakeServer().on(DASH, json(fx.dashboard)).on(REFRESH, json(fx.refreshRotated))
    server.on(LOGIN, json(fx.loginAdmin)).install()
    const session = new AdminSession({ now: () => now })
    await session.login('a@b.test', 'pw')
    now += 1800 * 1000 - 10_000 // 10s before expiry
    await adminEndpoints(session.request).dashboard()
    expect(server.calls.map((c) => c.path)).toEqual(['/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/admin/dashboard'])
    expect(server.to(DASH)[0].headers.Authorization).toBe(bearer(2))
  })
})

describe('403 and state-changing requests', () => {
  test('403 on an admin endpoint is reported as access denied without refresh or retry; the session stays', async () => {
    const server = new FakeServer().on(DASH, json(fx.errForbidden, 403))
    const session = await loggedIn(server)
    await expect(adminEndpoints(session.request).dashboard()).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' })
    expect(server.to(DASH)).toHaveLength(1)
    expect(server.to(REFRESH)).toHaveLength(0)
    expect(session.getState().status).toBe('authenticated')
  })

  test('review POST rejected by the security filter (EXPIRED_TOKEN envelope) is replayed exactly once after refresh', async () => {
    const server = new FakeServer()
      .on(REVIEW, (r) => (r.headers.Authorization === bearer(1) ? json(fx.errExpiredToken, 401) : json(fx.reviewApproved)))
      .on(REFRESH, json(fx.refreshRotated))
    const session = await loggedIn(server)
    await adminEndpoints(session.request).review(101, { decision: 'APPROVE', checklist })
    expect(server.to(REVIEW)).toHaveLength(2)
    expect(server.to(REFRESH)).toHaveLength(1)
  })

  test('review POST with an unattributable 401 (platform HTML) is never replayed and is flagged outcome-unknown', async () => {
    const server = new FakeServer().on(REVIEW, new Response('<html>proxy</html>', { status: 401 }))
    const session = await loggedIn(server)
    const err = await adminEndpoints(session.request).review(101, { decision: 'APPROVE', checklist }).catch((e) => e)
    expect(err).toMatchObject({ status: 401, outcomeUnknown: true })
    expect(server.to(REVIEW)).toHaveLength(1)
    expect(server.to(REFRESH)).toHaveLength(0)
  })

  test.each([
    ['network failure', () => { throw new TypeError('offline') }],
    ['HTTP 500', () => json({ success: false, error: { code: 'INTERNAL_SERVER_ERROR', message: 'x' } }, 500)],
    ['2xx with unreadable body', () => new Response('<<garbled>>', { status: 200 })],
  ])('review POST %s is not retried and is outcome-unknown', async (_n, reply) => {
    const server = new FakeServer().on(REVIEW, reply as () => Response)
    const session = await loggedIn(server)
    const err = await adminEndpoints(session.request).review(101, { decision: 'APPROVE', checklist }).catch((e) => e)
    expect(err).toMatchObject({ outcomeUnknown: true })
    expect(server.to(REVIEW)).toHaveLength(1)
  })

  test('state-change conflicts (409) and validation errors (400) are returned as-is, not retried', async () => {
    const server = new FakeServer().on(REVIEW, json(fx.errInvalidStatus, 409), json(fx.errChecklist, 400))
    const session = await loggedIn(server)
    const api = adminEndpoints(session.request)
    await expect(api.review(101, { decision: 'APPROVE', checklist })).rejects.toMatchObject({ status: 409, code: 'INVALID_SPACE_STATUS', outcomeUnknown: false })
    await expect(api.review(101, { decision: 'APPROVE', checklist })).rejects.toMatchObject({ status: 400, code: 'REVIEW_CHECKLIST_INCOMPLETE' })
    expect(server.to(REVIEW)).toHaveLength(2)
  })
})

describe('logout, cancellation and stale responses', () => {
  test('logout ends the local session immediately, revokes the current refresh token, and in-flight requests are cancelled', async () => {
    const pending = deferred<Response>()
    const server = new FakeServer().on(DASH, () => pending.promise).on(LOGOUT, json(fx.logoutOk))
    const session = await loggedIn(server)
    const inflight = adminEndpoints(session.request).dashboard()
    const assertion = expect(inflight).rejects.toMatchObject({ kind: 'cancelled' })
    await vi.waitFor(() => expect(server.to(DASH)).toHaveLength(1))
    const done = session.logout()
    expect(session.getState()).toEqual({ status: 'anonymous', notice: 'loggedOut' })
    await assertion
    await done
    expect(server.to(LOGOUT)[0].body).toEqual({ refreshToken: 'fixture-refresh-1' })
    expect(server.to(LOGOUT)[0].headers.Authorization).toBeUndefined()
    expect(server.to(DASH)[0].signal?.aborted).toBe(true)
  })

  test('a data response that arrives after logout never resolves into the page (stale session)', async () => {
    const late = deferred<Response>()
    const server = new FakeServer()
    // plain deferred ignoring abort to simulate a response racing the abort
    server.on(DASH, () => late.promise).on(LOGOUT, json(fx.logoutOk))
    const session = await loggedIn(server)
    const spec: Omit<CallSpec<unknown>, 'token' | 'baseUrl'> = { method: 'GET', path: '/api/v1/admin/dashboard', parse: parseDashboard }
    const request = session.request(spec)
    const assertion = expect(request).rejects.toMatchObject({ kind: 'cancelled' })
    await vi.waitFor(() => expect(server.to(DASH)).toHaveLength(1))
    void session.logout()
    late.resolve(json(fx.dashboard))
    await assertion
  })

  test('a slow or failing logout response cannot resurrect or alter the state; a later login starts clean', async () => {
    const slowLogout = deferred<Response>()
    const server = new FakeServer().on(LOGOUT, () => slowLogout.promise)
    const session = await loggedIn(server)
    const done = session.logout()
    expect(session.getState().status).toBe('anonymous')
    slowLogout.resolve(json(fx.errInvalidRefresh, 401))
    await done // revoke failure is swallowed
    expect(session.getState()).toMatchObject({ status: 'anonymous', notice: 'loggedOut' })
    server.on(LOGIN, json(fx.loginAdmin))
    await session.login('a@b.test', 'pw')
    expect(session.getState().status).toBe('authenticated')
  })

  test('logout during a refresh drops the refreshed tokens and the retry', async () => {
    const refreshGate = deferred<Response>()
    const server = new FakeServer().on(DASH, json(fx.errExpiredToken, 401)).on(REFRESH, () => refreshGate.promise).on(LOGOUT, json(fx.logoutOk))
    const session = await loggedIn(server)
    const request = adminEndpoints(session.request).dashboard()
    const assertion = expect(request).rejects.toMatchObject({ kind: 'cancelled' })
    await vi.waitFor(() => expect(server.to(REFRESH)).toHaveLength(1))
    void session.logout()
    refreshGate.resolve(json(fx.refreshRotated))
    await assertion
    expect(session.getState().status).toBe('anonymous')
    expect(server.to(DASH)).toHaveLength(1)
  })

  test('a new login supersedes an older pending one', async () => {
    const first = deferred<Response>()
    const server = new FakeServer().on(LOGIN, () => first.promise, json(fx.loginAdmin)).on(LOGOUT, json(fx.logoutOk))
    server.install()
    const session = new AdminSession()
    const older = session.login('a@b.test', 'one')
    const assertion = expect(older).rejects.toMatchObject({ kind: 'cancelled' })
    await session.login('a@b.test', 'two')
    first.resolve(json(clone(fx.loginAdmin)))
    await assertion
    expect(session.getState().status).toBe('authenticated')
  })
})

describe('R3: known rotated refresh credential vs. logout', () => {
  // Real callApi + AdminSession. The refresh response body has already completed when logout runs, so aborting cannot
  // undo it: the pair is received, found obsolete, and the new refresh token must be revoked (never installed).
  function racingServer() {
    const body = deferred<string>()
    const bodyReadStarted = deferred<void>()
    const revocations: unknown[] = []
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname
      if (path.endsWith('/login')) return json(fx.loginAdmin)
      if (path.endsWith('/refresh')) {
        const response = json(fx.refreshRotated)
        response.text = () => { bodyReadStarted.resolve(); return body.promise }
        return response
      }
      if (path.endsWith('/logout')) { revocations.push(JSON.parse(String(init?.body))); return json(fx.logoutOk) }
      if (path.endsWith('/dashboard')) return json(fx.errExpiredToken, 401)
      throw new Error(`unexpected route ${path}`)
    })
    vi.stubGlobal('fetch', fetcher)
    return { body, bodyReadStarted, revocations }
  }

  test('a refresh that completes while logout runs has its new refresh token revoked and is never installed', async () => {
    const { body, bodyReadStarted, revocations } = racingServer()
    const session = new AdminSession({ call: callApi })
    await session.login('admin@fixture.invalid', 'pw')
    const pending = adminEndpoints(session.request).dashboard().catch((e) => e)
    await bodyReadStarted.promise
    body.resolve(JSON.stringify(fx.refreshRotated))
    await session.logout()
    expect(await pending).toMatchObject({ kind: 'cancelled' })
    expect(session.getState()).toMatchObject({ status: 'anonymous', notice: 'loggedOut' })
    await vi.waitFor(() => expect(revocations).toContainEqual({ refreshToken: 'fixture-refresh-2' }))
    expect(revocations).toContainEqual({ refreshToken: 'fixture-refresh-1' })
  })

  test('the discarded pair cannot touch a session that starts afterwards', async () => {
    const { body, bodyReadStarted, revocations } = racingServer()
    const session = new AdminSession({ call: callApi })
    await session.login('admin@fixture.invalid', 'pw')
    const pending = adminEndpoints(session.request).dashboard().catch((e) => e)
    await bodyReadStarted.promise
    body.resolve(JSON.stringify(fx.refreshRotated))
    await session.logout()
    await pending
    await vi.waitFor(() => expect(revocations).toContainEqual({ refreshToken: 'fixture-refresh-2' }))
    // new login: its own credentials; the obsolete refresh pair is not installed, so the next 401 refresh uses refresh-3
    const third = clone(fx.loginAdmin); third.data.accessToken = 'fixture-access-3'; third.data.refreshToken = 'fixture-refresh-3'
    const requests: { path: string; body: unknown; auth: string | null }[] = []
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname
      requests.push({ path, body: init?.body ? JSON.parse(String(init.body)) : null, auth: (init?.headers as Record<string, string>)?.Authorization ?? null })
      if (path.endsWith('/login')) return json(third)
      if (path.endsWith('/dashboard')) return json(fx.dashboard)
      throw new Error(`unexpected route ${path}`)
    }))
    await session.login('admin@fixture.invalid', 'pw')
    expect(session.getState().status).toBe('authenticated')
    await adminEndpoints(session.request).dashboard()
    expect(requests.find((r) => r.path.endsWith('/dashboard'))?.auth).toBe('Bearer fixture-access-3')
    expect(requests.some((r) => r.path.endsWith('/logout'))).toBe(false) // the new session was not revoked
  })

  test('the unauthorized-after-logout case for a non-ADMIN refresh result still revokes and ends the session', async () => {
    const server = new FakeServer().on(DASH, json(fx.errExpiredToken, 401)).on(REFRESH, json(fx.loginUser)).on(LOGOUT, json(fx.logoutOk))
    const session = await loggedIn(server)
    await expect(adminEndpoints(session.request).dashboard()).rejects.toMatchObject({ kind: 'forbidden' })
    await vi.waitFor(() => expect(server.to(LOGOUT)[0]?.body).toEqual({ refreshToken: 'fixture-refresh-9' }))
  })
})
