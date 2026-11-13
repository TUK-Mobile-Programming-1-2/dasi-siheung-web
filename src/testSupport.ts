// 테스트 전용: 백엔드 모양의 fetch 서버와 계약 픽스처. docs/orchestration/admin-api-2026-11-04/contract-provenance.md 참조.
import loginAdmin from '../docs/orchestration/admin-api-2026-11-04/fixtures/login-admin.json'
import loginUser from '../docs/orchestration/admin-api-2026-11-04/fixtures/login-user-role.json'
import refreshRotated from '../docs/orchestration/admin-api-2026-11-04/fixtures/refresh-rotated.json'
import logoutOk from '../docs/orchestration/admin-api-2026-11-04/fixtures/logout-ok.json'
import dashboard from '../docs/orchestration/admin-api-2026-11-04/fixtures/dashboard.json'
import pendingPage0 from '../docs/orchestration/admin-api-2026-11-04/fixtures/spaces-pending-size20-page0.json'
import pendingPage1 from '../docs/orchestration/admin-api-2026-11-04/fixtures/spaces-pending-size20-page1.json'
import spacesEmpty from '../docs/orchestration/admin-api-2026-11-04/fixtures/spaces-empty.json'
import spacesOnHold from '../docs/orchestration/admin-api-2026-11-04/fixtures/spaces-on-hold.json'
import detailNullProofName from '../docs/orchestration/admin-api-2026-11-04/fixtures/space-detail-null-proof-name.json'
import detailPending from '../docs/orchestration/admin-api-2026-11-04/fixtures/space-detail-pending.json'
import reviewApproved from '../docs/orchestration/admin-api-2026-11-04/fixtures/review-approved.json'
import errInvalidCredentials from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-invalid-credentials.json'
import errSuspended from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-account-suspended.json'
import errInvalidInput from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-invalid-input.json'
import errExpiredToken from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-expired-token.json'
import errInvalidRefresh from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-invalid-refresh-token.json'
import errForbidden from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-forbidden.json'
import errInvalidStatus from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-invalid-space-status.json'
import errChecklist from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-checklist-incomplete.json'
import errNotFound from '../docs/orchestration/admin-api-2026-11-04/fixtures/error-space-not-found.json'

export const fx = {
  loginAdmin, loginUser, refreshRotated, logoutOk, dashboard, pendingPage0, pendingPage1, spacesEmpty, spacesOnHold, detailPending, detailNullProofName, reviewApproved,
  errInvalidCredentials, errSuspended, errInvalidInput, errExpiredToken, errInvalidRefresh, errForbidden, errInvalidStatus, errChecklist, errNotFound,
}

/** 25 pending records in server order (oldest first); ids 101, 102, 103 come first. Page 0 (size 20) + page 1 (size 20) of the fixtures. */
export const pending25 = () => [...clone(pendingPage0.data.content), ...clone(pendingPage1.data.content)]

/** Honest PageResponse for a PageQuery (page, size): the metadata always agrees with the requested size. */
export function pageOf<T>(records: T[], query: URLSearchParams) {
  const page = Number(query.get('page') ?? 0), size = Number(query.get('size') ?? 20)
  const totalPages = Math.ceil(records.length / size)
  return { success: true, data: { content: records.slice(page * size, (page + 1) * size), page, size, totalElements: records.length, totalPages, hasNext: page + 1 < totalPages } }
}

export const clone = <T,>(v: T): T => structuredClone(v)
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
export const html404 = () => new Response('<html><body>platform 404 secret-page</body></html>', { status: 404, headers: { 'Content-Type': 'text/html' } })

export interface Recorded {
  method: string
  path: string
  query: URLSearchParams
  headers: Record<string, string>
  body: unknown
  signal: AbortSignal | null | undefined
}
type Responder = (r: Recorded) => Response | Promise<Response>
type Reply = Response | Responder

/** `METHOD /path` 별 응답 큐. 마지막 응답은 반복된다. 등록되지 않은 호출은 네트워크 오류처럼 거부하고 기록한다. */
export class FakeServer {
  calls: Recorded[] = []
  unhandled: string[] = []
  private routes = new Map<string, Reply[]>()
  fetch = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input))
    const rec: Recorded = {
      method: init?.method ?? 'GET', path: url.pathname, query: url.searchParams,
      headers: { ...(init?.headers as Record<string, string> | undefined) },
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body, signal: init?.signal,
    }
    this.calls.push(rec)
    const key = `${rec.method} ${rec.path}`
    const queue = this.routes.get(key)
    if (!queue) {
      this.unhandled.push(key)
      throw new TypeError(`unhandled ${key}`)
    }
    const reply = queue.length > 1 ? queue.shift()! : queue[0]
    const run = typeof reply === 'function' ? reply(rec) : reply.clone()
    return raceAbort(Promise.resolve(run), init?.signal)
  })
  on(key: string, ...replies: Reply[]) {
    this.routes.set(key, replies)
    return this
  }
  to(key: string) { return this.calls.filter((c) => `${c.method} ${c.path}` === key) }
  install() { vi.stubGlobal('fetch', this.fetch) }
}

function raceAbort<T>(p: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  if (!signal) return p
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(new DOMException('aborted', 'AbortError'))
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort, { once: true })
    p.then(resolve, reject)
  })
}

export function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}
