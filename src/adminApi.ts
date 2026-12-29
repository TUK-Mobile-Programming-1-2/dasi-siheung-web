// Admin API client for the implemented backend contract.
// Source of truth: dasi-siheung-backend controller/DTO/service source at main 57ebad8 (see
// docs/orchestration/admin-api-2026-11-04/contract-provenance.md). The static OpenAPI file is ping-only, so the
// shapes below are hand-written from that source and checked at runtime; nothing here is generated or official.
import { apiBaseUrl, ConnectionError } from './systemApi'
import {
  ApiError,
  type FaqCategory,
  type FaqCreateBody,
  type FaqUpdateBody,
  type FieldError,
  type InquiryStatus,
  type ReportResolveBody,
  type ReportStatus,
  type ReportTargetType,
  type ReviewRequestBody,
  type SpaceStatus,
} from './adminContracts'
import {
  parseDashboard,
  parseFaqItem,
  parseFaqList,
  parseInquiryItem,
  parseMember,
  parseMemberStatus,
  parsePage,
  parseReportItem,
  parseReportPhoto,
  parseSpaceDetail,
  parseSpaceSummary,
  parseTokenPair,
} from './adminParsers'

export * from './adminContracts'
export {
  parseDashboard,
  parseFaqItem,
  parseFaqList,
  parseInquiryItem,
  parseMember,
  parseMemberStatus,
  parsePage,
  parseReportItem,
  parseReportPhoto,
  parseSpaceDetail,
  parseSpaceSummary,
  parseTokenPair,
}

// ---------- HTTP ----------

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

export interface CallSpec<T> {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: string
  query?: Record<string, string | number>
  body?: unknown
  token?: string
  signal?: AbortSignal
  timeoutMs?: number
  parse: (data: unknown) => T
  /** 로그아웃처럼 data 없이 {"success":true}만 오는 응답 */
  emptyData?: boolean
  baseUrl?: string
}

export const REQUEST_TIMEOUT_MS = 15_000

function resolveUrl(spec: { path: string; query?: Record<string, string | number>; baseUrl?: string }): string {
  let base: string
  try { base = apiBaseUrl(spec.baseUrl) } catch (e) {
    throw new ApiError('configuration', e instanceof ConnectionError ? e.message : 'API 기본 주소 설정을 확인해 주세요.')
  }
  const qs = spec.query ? `?${new URLSearchParams(Object.entries(spec.query).map(([k, v]) => [k, String(v)]))}` : ''
  return `${base}${spec.path}${qs}`
}

/**
 * 한 번의 HTTP 호출. 토큰·비밀번호는 URL에 넣지 않고 로그하지 않으며, 오류 메시지에 요청·응답 본문을 싣지 않는다.
 * 재시도·세션 갱신은 하지 않는다(AdminSession 책임).
 */
export async function callApi<T>(spec: CallSpec<T>): Promise<T> {
  const url = resolveUrl(spec)
  const mutating = spec.method !== 'GET'
  const timeoutMs = spec.timeoutMs ?? REQUEST_TIMEOUT_MS
  if (spec.signal?.aborted) throw new ApiError('cancelled', '요청을 취소했어요.')
  const controller = new AbortController()
  let timedOut = false
  const cancel = () => controller.abort()
  spec.signal?.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, timeoutMs)
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (spec.body !== undefined) headers['Content-Type'] = 'application/json'
  if (spec.token) headers.Authorization = `Bearer ${spec.token}`
  try {
    let response: Response
    let text: string
    try {
      response = await fetch(url, {
        method: spec.method, credentials: 'omit', cache: 'no-store', redirect: 'error', headers, signal: controller.signal,
        body: spec.body === undefined ? undefined : JSON.stringify(spec.body),
      })
      text = await response.text()
    } catch {
      if (timedOut) throw new ApiError('timeout', '서버 응답 시간이 초과됐어요.', { outcomeUnknown: mutating })
      if (controller.signal.aborted) throw new ApiError('cancelled', '요청을 취소했어요.', { outcomeUnknown: mutating })
      throw new ApiError('network', '서버에 연결하지 못했어요. 네트워크 또는 서버의 CORS 설정을 확인해 주세요.', { outcomeUnknown: mutating })
    }
    let json: unknown
    try { json = JSON.parse(text) } catch { json = undefined }
    const envelope = isRec(json) && typeof json.success === 'boolean' ? json : null
    if (!response.ok || (envelope && envelope.success === false)) throw httpError(response.status, envelope)
    if (!envelope || envelope.success !== true) {
      throw new ApiError('payload', '서버 응답이 관리자 API 명세와 달라요. (envelope)', { status: response.status, outcomeUnknown: mutating })
    }
    try {
      return spec.emptyData ? spec.parse(undefined) : spec.parse(envelope.data)
    } catch (e) {
      // 2xx인데 읽을 수 없는 응답: 서버는 이미 처리했을 수 있다.
      if (e instanceof ApiError) throw new ApiError(e.kind, e.message, { status: response.status, outcomeUnknown: mutating })
      throw e
    }
  } finally {
    clearTimeout(timer)
    spec.signal?.removeEventListener('abort', cancel)
  }
}

function httpError(status: number, envelope: Rec | null): ApiError {
  const err = envelope && isRec(envelope.error) ? envelope.error : null
  const code = err && typeof err.code === 'string' ? err.code : undefined
  const serverMessage = err && typeof err.message === 'string' && err.message.length <= 300 ? err.message : undefined
  const fieldErrors: FieldError[] = err && Array.isArray(err.fieldErrors)
    ? err.fieldErrors.flatMap((f) => (isRec(f) && typeof f.field === 'string' && typeof f.reason === 'string' ? [{ field: f.field, reason: f.reason }] : []))
    : []
  // 5xx나 봉투가 아닌 본문(플랫폼 HTML 404 등)은 서버 문구를 신뢰하지 않고 상태 코드만 알린다.
  const message = status >= 500 || !serverMessage ? `서버가 HTTP ${status} 오류를 반환했어요.` : serverMessage
  return new ApiError('http', message, { status, code, fieldErrors, outcomeUnknown: status >= 500 })
}

// ---------- 엔드포인트 ----------

/** AdminSession.request와 같은 모양. 테스트는 이 자리에 다른 구현을 넣을 수 있다. */
export type Requester = <T>(spec: Omit<CallSpec<T>, 'token' | 'baseUrl'>) => Promise<T>

export const QUEUE_PAGE_SIZE = 20

export function adminEndpoints(request: Requester) {
  return {
    dashboard: (signal?: AbortSignal) =>
      request({ method: 'GET', path: '/api/v1/admin/dashboard', parse: parseDashboard, signal }),
    // status를 빼면 전체 공간을 최근 순으로 준다.
    spaces: (q: { status?: SpaceStatus; page: number; size?: number }, signal?: AbortSignal) =>
      request({
        method: 'GET', path: '/api/v1/admin/spaces', signal,
        query: { ...(q.status ? { status: q.status } : {}), page: q.page, size: q.size ?? QUEUE_PAGE_SIZE },
        parse: (v) => parsePage(v, parseSpaceSummary),
      }),
    space: (id: number, signal?: AbortSignal) =>
      request({ method: 'GET', path: `/api/v1/admin/spaces/${encodeURIComponent(String(id))}`, signal, parse: parseSpaceDetail }),
    review: (id: number, body: ReviewRequestBody, signal?: AbortSignal) =>
      request({ method: 'POST', path: `/api/v1/admin/spaces/${encodeURIComponent(String(id))}/reviews`, body, signal, parse: parseSpaceDetail }),
    // 상권 테마 보정. 다시 검수하지 않으며 null이면 테마를 비운다.
    theme: (id: number, commercialTheme: string | null, signal?: AbortSignal) =>
      request({ method: 'PUT', path: `/api/v1/admin/spaces/${encodeURIComponent(String(id))}/theme`, body: { commercialTheme }, signal, parse: parseSpaceDetail }),
    faqs: (category?: FaqCategory, signal?: AbortSignal) =>
      request({
        method: 'GET',
        path: '/api/v1/faqs',
        query: category ? { category } : undefined,
        signal,
        parse: parseFaqList,
      }),
    createFaq: (body: FaqCreateBody, signal?: AbortSignal) =>
      request({ method: 'POST', path: '/api/v1/admin/faqs', body, signal, parse: parseFaqItem }),
    updateFaq: (id: number, body: FaqUpdateBody, signal?: AbortSignal) =>
      request({ method: 'PUT', path: `/api/v1/admin/faqs/${encodeURIComponent(String(id))}`, body, signal, parse: parseFaqItem }),
    deleteFaq: (id: number, signal?: AbortSignal) =>
      request({ method: 'DELETE', path: `/api/v1/admin/faqs/${encodeURIComponent(String(id))}`, signal, emptyData: true, parse: () => undefined }),
    reorderFaqs: (faqIds: number[], signal?: AbortSignal) =>
      request({ method: 'PUT', path: '/api/v1/admin/faqs/order', body: { faqIds }, signal, parse: parseFaqList }),
    reports: (q: { status?: ReportStatus; targetType?: ReportTargetType; page: number; size?: number }, signal?: AbortSignal) => {
      const query: Record<string, string | number> = { page: q.page, size: q.size ?? QUEUE_PAGE_SIZE }
      if (q.status) query.status = q.status
      if (q.targetType) query.targetType = q.targetType
      return request({
        method: 'GET',
        path: '/api/v1/admin/reports',
        query,
        signal,
        parse: (v) => parsePage(v, parseReportItem),
      })
    },
    report: (id: number, signal?: AbortSignal) =>
      request({
        method: 'GET',
        path: `/api/v1/admin/reports/${encodeURIComponent(String(id))}`,
        signal,
        parse: parseReportItem,
      }),
    resolveReport: (id: number, body: ReportResolveBody, signal?: AbortSignal) =>
      request({
        method: 'POST',
        path: `/api/v1/admin/reports/${encodeURIComponent(String(id))}/resolve`,
        body,
        signal,
        parse: parseReportItem,
      }),
    // WAITING이면 서버가 오래된 순, 그 밖은 최근 순으로 준다.
    inquiries: (q: { status?: InquiryStatus; page: number; size?: number }, signal?: AbortSignal) =>
      request({
        method: 'GET', path: '/api/v1/admin/inquiries', signal,
        query: { ...(q.status ? { status: q.status } : {}), page: q.page, size: q.size ?? QUEUE_PAGE_SIZE },
        parse: (v) => parsePage(v, parseInquiryItem),
      }),
    inquiry: (id: number, signal?: AbortSignal) =>
      request({ method: 'GET', path: `/api/v1/admin/inquiries/${encodeURIComponent(String(id))}`, signal, parse: parseInquiryItem }),
    // 답변은 한 번뿐이다(409 INQUIRY_ALREADY_ANSWERED). 등록하면 문의한 회원에게 푸시가 간다.
    answerInquiry: (id: number, answer: string, signal?: AbortSignal) =>
      request({ method: 'POST', path: `/api/v1/admin/inquiries/${encodeURIComponent(String(id))}/answer`, body: { answer }, signal, parse: parseInquiryItem }),
    suspendMember: (memberId: number, days: number, signal?: AbortSignal) =>
      request({
        method: 'POST',
        path: `/api/v1/admin/members/${encodeURIComponent(String(memberId))}/suspend`,
        body: { days },
        signal,
        parse: parseMemberStatus,
      }),
    unsuspendMember: (memberId: number, signal?: AbortSignal) =>
      request({
        method: 'POST',
        path: `/api/v1/admin/members/${encodeURIComponent(String(memberId))}/unsuspend`,
        body: undefined,
        signal,
        parse: parseMemberStatus,
      }),
  }
}
export type AdminEndpoints = ReturnType<typeof adminEndpoints>

// 서버가 내려주는 URL(증빙·사진·참고 링크)은 http(s)만 화면에 연다. 상대 경로는 API 기본 주소 기준으로 푼다.
export function safeHttpUrl(raw: string, base?: string): string | null {
  try {
    const url = new URL(raw, `${apiBaseUrl(base)}/`)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch { return null }
}
