// Admin API client for the implemented backend contract.
// Source of truth: dasi-siheung-backend controller/DTO/service source at main 57ebad8 (see
// docs/orchestration/admin-api-2026-11-04/contract-provenance.md). The static OpenAPI file is ping-only, so the
// shapes below are hand-written from that source and checked at runtime; nothing here is generated or official.
import { apiBaseUrl, ConnectionError } from './systemApi'

// ---------- 오류 ----------

export type ApiErrorKind = 'configuration' | 'network' | 'timeout' | 'cancelled' | 'http' | 'payload' | 'session' | 'forbidden'
export interface FieldError { field: string; reason: string }

export class ApiError extends Error {
  readonly status?: number
  readonly code?: string
  readonly fieldErrors: FieldError[]
  /** 상태를 바꾸는 요청이 서버에서 처리됐는지 알 수 없을 때 true. 자동 재전송 금지. */
  readonly outcomeUnknown: boolean
  constructor(readonly kind: ApiErrorKind, message: string, extra: { status?: number; code?: string; fieldErrors?: FieldError[]; outcomeUnknown?: boolean } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = extra.status
    this.code = extra.code
    this.fieldErrors = extra.fieldErrors ?? []
    this.outcomeUnknown = extra.outcomeUnknown ?? false
  }
}
export const isForbidden = (e: unknown) => e instanceof ApiError && (e.kind === 'forbidden' || e.status === 403)
export const isSessionLost = (e: unknown) => e instanceof ApiError && e.kind === 'session'

// ---------- 계약 타입 (필요한 필드만) ----------

export type Role = 'USER' | 'PROVIDER' | 'ADMIN'
export interface Member { id: number; email: string; name: string; role: Role }
export interface TokenPair {
  accessToken: string; accessTokenExpiresIn: number
  refreshToken: string; refreshTokenExpiresIn: number
  member: Member
}

// 서버 enum 전체. 화면 로직이 쓰는 값(status·decision·role)은 모르는 값이면 거부한다.
export const SPACE_STATUSES = ['PENDING_REVIEW', 'REVISION_REQUESTED', 'ON_HOLD', 'PUBLISHED', 'PAUSED', 'HIDDEN'] as const
export type SpaceStatus = (typeof SPACE_STATUSES)[number]
export const REVIEW_DECISIONS = ['APPROVE', 'REQUEST_REVISION', 'HOLD'] as const
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number]

export interface PageOf<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number; hasNext: boolean }

export interface RecentSpace { id: number; title: string; region: string; status: SpaceStatus; createdAt: string }
export interface Dashboard {
  pendingReviewCount: number
  spacesByStatus: Record<string, number>
  publishedSpacesByRegion: Record<string, number>
  pendingApplicationCount: number
  pendingReportCount: number
  recentSpaces: RecentSpace[]
  generatedAt: string
}

export interface SpaceSummary {
  id: number; title: string; region: string; address: string; status: SpaceStatus; providerName: string
  proofCount: number; photoCount: number; createdAt: string; updatedAt: string
}

export interface Checklist { authorityVerified: boolean; addressMatched: boolean; buildingUnitMatched: boolean; areaMatched: boolean; usageMatched: boolean }
export const CHECKLIST_KEYS = ['authorityVerified', 'addressMatched', 'buildingUnitMatched', 'areaMatched', 'usageMatched'] as const

// originalName: backend SpaceProof.original_name is nullable (browser-provided filename); null/absent is valid.
export interface Proof { id: number; proofType: string; originalName: string | null; contentType: string; fileSize: number; url: string; createdAt: string }
export interface Photo { id: number; url: string; sortOrder: number }
export interface SpaceReviewEntry { id: number; decision: ReviewDecision; reason: string | null; checklist: Checklist; adminName: string; reviewedAt: string }
export interface SpaceDetail {
  space: {
    id: number; status: SpaceStatus; reviewComment: string | null; reviewedAt: string | null; region: string; title: string
    address: string; buildingName: string | null; unitNumber: string | null; areaSqm: number; buildingUse: string
    commercialTheme: string | null; dailyPrice: number; photos: Photo[]; proofs: Proof[]; createdAt: string; updatedAt: string
  }
  provider: { id: number; name: string; email: string; phone: string | null }
  reviews: SpaceReviewEntry[]
  referenceLinks: { name: string; url: string }[]
}
export interface ReviewRequestBody { decision: ReviewDecision; reason?: string; checklist: Checklist }

export const FAQ_CATEGORIES = ['ACCOUNT', 'APPLICATION', 'SPACE', 'COMMUNITY', 'ETC'] as const
export type FaqCategory = (typeof FAQ_CATEGORIES)[number]
export const FAQ_CATEGORY_LABELS: Record<FaqCategory, string> = {
  ACCOUNT: '회원 · 계정',
  APPLICATION: '신청 · 예약',
  SPACE: '공간 등록 · 관리',
  COMMUNITY: '커뮤니티 · 신고',
  ETC: '기타',
}
export interface FaqItem {
  id: number
  category: FaqCategory
  question: string
  answer: string
}
export interface FaqCreateBody {
  category: FaqCategory
  question: string
  answer: string
}
export interface FaqUpdateBody {
  category: FaqCategory
  question: string
  answer: string
}
export interface FaqOrderBody {
  faqIds: number[]
}

export const REPORT_STATUSES = ['PENDING', 'RESOLVED', 'DISMISSED'] as const
export type ReportStatus = (typeof REPORT_STATUSES)[number]
export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  PENDING: '처리 대기',
  RESOLVED: '조치 완료',
  DISMISSED: '기각',
}

export const REPORT_TARGET_TYPES = ['SPACE', 'POST', 'COMMENT', 'MEMBER'] as const
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number]
export const REPORT_TARGET_TYPE_LABELS: Record<ReportTargetType, string> = {
  SPACE: '공간',
  POST: '게시글',
  COMMENT: '댓글',
  MEMBER: '회원',
}

export const REPORT_REASONS = ['FRAUD', 'FALSE_INFORMATION', 'ABUSIVE', 'SPAM', 'INAPPROPRIATE', 'OTHER'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  FRAUD: '사기 · 권한 없는 공간',
  FALSE_INFORMATION: '허위 정보',
  ABUSIVE: '욕설 · 비방',
  SPAM: '광고 · 도배',
  INAPPROPRIATE: '부적절한 내용',
  OTHER: '기타',
}

export const REPORT_ACTIONS = ['DISMISS', 'HIDE', 'SUSPEND', 'HIDE_AND_SUSPEND'] as const
export type ReportAction = (typeof REPORT_ACTIONS)[number]
export const REPORT_ACTION_LABELS: Record<ReportAction, string> = {
  DISMISS: '기각',
  HIDE: '대상 숨김',
  SUSPEND: '이용 정지',
  HIDE_AND_SUSPEND: '숨김 + 이용 정지',
}

export interface ReportPhoto {
  id: number
  url: string
}

export interface ReportItem {
  id: number
  targetType: ReportTargetType
  targetId: number
  targetSummary: string
  targetVisible: boolean
  ownerId: number
  ownerName: string
  ownerStatus: 'ACTIVE' | 'SUSPENDED' | 'WITHDRAWN'
  reporterName: string
  reason: ReportReason
  detail: string
  photoCount: number
  photos: ReportPhoto[] | null
  status: ReportStatus
  action: ReportAction | null
  adminNote: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface ReportResolveBody {
  action: ReportAction
  suspendDays?: number
  note?: string
}

export const INQUIRY_STATUSES = ['WAITING', 'ANSWERED'] as const
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number]
export const INQUIRY_STATUS_LABELS: Record<InquiryStatus, string> = { WAITING: '답변 대기', ANSWERED: '답변 완료' }

export const INQUIRY_CATEGORIES = ['APPLICATION', 'PAYMENT', 'ACCOUNT', 'SPACE', 'ETC'] as const
export type InquiryCategory = (typeof INQUIRY_CATEGORIES)[number]
export const INQUIRY_CATEGORY_LABELS: Record<InquiryCategory, string> = {
  APPLICATION: '신청 · 예약',
  PAYMENT: '결제 · 환불',
  ACCOUNT: '계정',
  SPACE: '공간 정보',
  ETC: '기타',
}
export const INQUIRY_ANSWER_MAX = 2000

export interface InquiryItem {
  id: number
  memberId: number
  memberName: string
  memberRole: 'USER' | 'PROVIDER'
  memberStatus: 'ACTIVE' | 'SUSPENDED' | 'WITHDRAWN'
  category: InquiryCategory
  content: string
  status: InquiryStatus
  answer: string | null
  answeredAt: string | null
  photoCount: number
  /** 목록 응답은 null, 상세·답변 응답만 채워진다(임시 주소 10분 뒤 만료). */
  photos: ReportPhoto[] | null
  createdAt: string
}

export interface MemberStatusResponse {
  memberId: number
  name: string
  status: 'ACTIVE' | 'SUSPENDED'
  suspendedUntil: string | null
}

// ---------- 런타임 검증 ----------

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const bad = (where: string): never => {
  throw new ApiError('payload', `서버 응답이 관리자 API 명세와 달라요. (${where})`)
}
const rec = (v: unknown, where: string): Rec => (isRec(v) ? v : bad(where))
const str = (r: Rec, k: string, where: string): string => (typeof r[k] === 'string' ? r[k] : bad(`${where}.${k}`))
const nstr = (r: Rec, k: string, where: string): string | null => (r[k] == null ? null : typeof r[k] === 'string' ? r[k] : bad(`${where}.${k}`))
const num = (r: Rec, k: string, where: string): number => (typeof r[k] === 'number' && Number.isFinite(r[k]) ? r[k] : bad(`${where}.${k}`))
const count = (r: Rec, k: string, where: string): number => {
  const n = num(r, k, where)
  return Number.isInteger(n) && n >= 0 ? n : bad(`${where}.${k}`)
}
const bool = (r: Rec, k: string, where: string): boolean => (typeof r[k] === 'boolean' ? r[k] : bad(`${where}.${k}`))
const list = (r: Rec, k: string, where: string): unknown[] => (Array.isArray(r[k]) ? r[k] : bad(`${where}.${k}`))
const oneOf = <T extends string>(r: Rec, k: string, allowed: readonly T[], where: string): T => {
  const v = r[k]
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : bad(`${where}.${k}`)
}
// Jackson writes LocalDateTime without an offset ("2026-11-03T14:05:22.123456"); an offset is accepted too.
const DATE_TIME = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})?$/
const dt = (r: Rec, k: string, where: string): string => {
  const v = str(r, k, where)
  return DATE_TIME.test(v) ? v : bad(`${where}.${k}`)
}
const ndt = (r: Rec, k: string, where: string): string | null => (r[k] == null ? null : dt(r, k, where))
const countMap = (v: unknown, where: string): Record<string, number> => {
  const r = rec(v, where)
  const out: Record<string, number> = {}
  for (const [k, n] of Object.entries(r)) out[k] = typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : bad(`${where}.${k}`)
  return out
}

export function parseMember(v: unknown, where = 'member'): Member {
  const r = rec(v, where)
  return { id: count(r, 'id', where), email: str(r, 'email', where), name: str(r, 'name', where), role: oneOf(r, 'role', ['USER', 'PROVIDER', 'ADMIN'], where) }
}

export function parseTokenPair(v: unknown): TokenPair {
  const r = rec(v, 'token')
  if (typeof r.tokenType !== 'string' || r.tokenType.toLowerCase() !== 'bearer') bad('token.tokenType')
  const accessToken = str(r, 'accessToken', 'token'), refreshToken = str(r, 'refreshToken', 'token')
  if (!accessToken || !refreshToken) bad('token.empty')
  return {
    accessToken, accessTokenExpiresIn: count(r, 'accessTokenExpiresIn', 'token'),
    refreshToken, refreshTokenExpiresIn: count(r, 'refreshTokenExpiresIn', 'token'),
    member: parseMember(r.member),
  }
}

export function parseDashboard(v: unknown): Dashboard {
  const r = rec(v, 'dashboard')
  const spacesByStatus = countMap(r.spacesByStatus, 'dashboard.spacesByStatus')
  if (!('PUBLISHED' in spacesByStatus)) bad('dashboard.spacesByStatus.PUBLISHED')
  return {
    pendingReviewCount: count(r, 'pendingReviewCount', 'dashboard'),
    spacesByStatus,
    publishedSpacesByRegion: countMap(r.publishedSpacesByRegion, 'dashboard.publishedSpacesByRegion'),
    pendingApplicationCount: count(r, 'pendingApplicationCount', 'dashboard'),
    pendingReportCount: count(r, 'pendingReportCount', 'dashboard'),
    recentSpaces: list(r, 'recentSpaces', 'dashboard').map((x) => {
      const s = rec(x, 'dashboard.recentSpaces[]')
      return { id: count(s, 'id', 'recentSpace'), title: str(s, 'title', 'recentSpace'), region: str(s, 'region', 'recentSpace'), status: oneOf(s, 'status', SPACE_STATUSES, 'recentSpace'), createdAt: dt(s, 'createdAt', 'recentSpace') }
    }),
    generatedAt: dt(r, 'generatedAt', 'dashboard'),
  }
}

export function parseSpaceSummary(v: unknown): SpaceSummary {
  const r = rec(v, 'space')
  return {
    id: count(r, 'id', 'space'), title: str(r, 'title', 'space'), region: str(r, 'region', 'space'), address: str(r, 'address', 'space'),
    status: oneOf(r, 'status', SPACE_STATUSES, 'space'), providerName: str(r, 'providerName', 'space'),
    proofCount: count(r, 'proofCount', 'space'), photoCount: count(r, 'photoCount', 'space'),
    createdAt: dt(r, 'createdAt', 'space'), updatedAt: dt(r, 'updatedAt', 'space'),
  }
}

export function parsePage<T>(v: unknown, item: (x: unknown) => T): PageOf<T> {
  const r = rec(v, 'page')
  return {
    content: list(r, 'content', 'page').map(item),
    page: count(r, 'page', 'page'), size: count(r, 'size', 'page'), totalElements: count(r, 'totalElements', 'page'),
    totalPages: count(r, 'totalPages', 'page'), hasNext: bool(r, 'hasNext', 'page'),
  }
}

function parseChecklist(v: unknown, where: string): Checklist {
  const r = rec(v, where)
  return {
    authorityVerified: bool(r, 'authorityVerified', where), addressMatched: bool(r, 'addressMatched', where),
    buildingUnitMatched: bool(r, 'buildingUnitMatched', where), areaMatched: bool(r, 'areaMatched', where), usageMatched: bool(r, 'usageMatched', where),
  }
}

export function parseSpaceDetail(v: unknown): SpaceDetail {
  const r = rec(v, 'detail')
  const s = rec(r.space, 'detail.space')
  const p = rec(r.provider, 'detail.provider')
  return {
    space: {
      id: count(s, 'id', 'space'), status: oneOf(s, 'status', SPACE_STATUSES, 'space'),
      reviewComment: nstr(s, 'reviewComment', 'space'), reviewedAt: ndt(s, 'reviewedAt', 'space'),
      region: str(s, 'region', 'space'), title: str(s, 'title', 'space'), address: str(s, 'address', 'space'),
      buildingName: nstr(s, 'buildingName', 'space'), unitNumber: nstr(s, 'unitNumber', 'space'),
      areaSqm: num(s, 'areaSqm', 'space'), buildingUse: str(s, 'buildingUse', 'space'),
      commercialTheme: nstr(s, 'commercialTheme', 'space'), dailyPrice: count(s, 'dailyPrice', 'space'),
      photos: list(s, 'photos', 'space').map((x) => {
        const o = rec(x, 'space.photos[]')
        return { id: count(o, 'id', 'photo'), url: str(o, 'url', 'photo'), sortOrder: count(o, 'sortOrder', 'photo') }
      }),
      proofs: list(s, 'proofs', 'space').map((x) => {
        const o = rec(x, 'space.proofs[]')
        return {
          id: count(o, 'id', 'proof'), proofType: str(o, 'proofType', 'proof'), originalName: nstr(o, 'originalName', 'proof'),
          contentType: str(o, 'contentType', 'proof'), fileSize: count(o, 'fileSize', 'proof'), url: str(o, 'url', 'proof'), createdAt: dt(o, 'createdAt', 'proof'),
        }
      }),
      createdAt: dt(s, 'createdAt', 'space'), updatedAt: dt(s, 'updatedAt', 'space'),
    },
    provider: { id: count(p, 'id', 'provider'), name: str(p, 'name', 'provider'), email: str(p, 'email', 'provider'), phone: nstr(p, 'phone', 'provider') },
    reviews: list(r, 'reviews', 'detail').map((x) => {
      const o = rec(x, 'detail.reviews[]')
      return {
        id: count(o, 'id', 'review'), decision: oneOf(o, 'decision', REVIEW_DECISIONS, 'review'), reason: nstr(o, 'reason', 'review'),
        checklist: parseChecklist(o.checklist, 'review.checklist'), adminName: str(o, 'adminName', 'review'), reviewedAt: dt(o, 'reviewedAt', 'review'),
      }
    }),
    referenceLinks: list(r, 'referenceLinks', 'detail').map((x) => {
      const o = rec(x, 'detail.referenceLinks[]')
      return { name: str(o, 'name', 'link'), url: str(o, 'url', 'link') }
    }),
  }
}

export function parseFaqItem(v: unknown, where = 'faq'): FaqItem {
  const r = rec(v, where)
  return {
    id: count(r, 'id', where),
    category: oneOf(r, 'category', FAQ_CATEGORIES, where),
    question: str(r, 'question', where),
    answer: str(r, 'answer', where),
  }
}

export function parseFaqList(v: unknown, where = 'faqs'): FaqItem[] {
  if (!Array.isArray(v)) bad(where)
  return (v as unknown[]).map((x, i) => parseFaqItem(x, `${where}[${i}]`))
}

export function parseReportPhoto(v: unknown, where = 'photo'): ReportPhoto {
  const r = rec(v, where)
  return { id: count(r, 'id', where), url: str(r, 'url', where) }
}

export function parseReportItem(v: unknown, where = 'report'): ReportItem {
  const r = rec(v, where)
  return {
    id: count(r, 'id', where),
    targetType: oneOf(r, 'targetType', REPORT_TARGET_TYPES, where),
    targetId: count(r, 'targetId', where),
    targetSummary: str(r, 'targetSummary', where),
    targetVisible: bool(r, 'targetVisible', where),
    ownerId: count(r, 'ownerId', where),
    ownerName: str(r, 'ownerName', where),
    ownerStatus: oneOf(r, 'ownerStatus', ['ACTIVE', 'SUSPENDED', 'WITHDRAWN'] as const, where),
    reporterName: str(r, 'reporterName', where),
    reason: oneOf(r, 'reason', REPORT_REASONS, where),
    detail: str(r, 'detail', where),
    photoCount: count(r, 'photoCount', where),
    photos: r.photos == null ? null : list(r, 'photos', where).map((x, i) => parseReportPhoto(x, `${where}.photos[${i}]`)),
    status: oneOf(r, 'status', REPORT_STATUSES, where),
    action: r.action == null ? null : oneOf(r, 'action', REPORT_ACTIONS, where),
    adminNote: nstr(r, 'adminNote', where),
    createdAt: dt(r, 'createdAt', where),
    resolvedAt: ndt(r, 'resolvedAt', where),
  }
}

export function parseInquiryItem(v: unknown, where = 'inquiry'): InquiryItem {
  const r = rec(v, where)
  return {
    id: count(r, 'id', where),
    memberId: count(r, 'memberId', where),
    memberName: str(r, 'memberName', where),
    memberRole: oneOf(r, 'memberRole', ['USER', 'PROVIDER'] as const, where),
    memberStatus: oneOf(r, 'memberStatus', ['ACTIVE', 'SUSPENDED', 'WITHDRAWN'] as const, where),
    category: oneOf(r, 'category', INQUIRY_CATEGORIES, where),
    content: str(r, 'content', where),
    status: oneOf(r, 'status', INQUIRY_STATUSES, where),
    answer: nstr(r, 'answer', where),
    answeredAt: ndt(r, 'answeredAt', where),
    photoCount: count(r, 'photoCount', where),
    photos: r.photos == null ? null : list(r, 'photos', where).map((x, i) => parseReportPhoto(x, `${where}.photos[${i}]`)),
    createdAt: dt(r, 'createdAt', where),
  }
}

export function parseMemberStatus(v: unknown, where = 'memberStatus'): MemberStatusResponse {
  const r = rec(v, where)
  return {
    memberId: count(r, 'memberId', where),
    name: str(r, 'name', where),
    status: oneOf(r, 'status', ['ACTIVE', 'SUSPENDED'] as const, where),
    suspendedUntil: ndt(r, 'suspendedUntil', where),
  }
}

// ---------- HTTP ----------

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
