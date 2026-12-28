// 관리자 API 계약 타입, 상수, 오류 타입. 런타임 파서(adminParsers.ts)와 HTTP 클라이언트(adminApi.ts)가 단방향으로 참조한다.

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

// ---------- 계약 타입 (필요한 필드만) ----------

export const ROLES = ['USER', 'PROVIDER', 'ADMIN'] as const
export type Role = (typeof ROLES)[number]
export const MEMBER_ACCOUNT_STATUSES = ['ACTIVE', 'SUSPENDED', 'WITHDRAWN'] as const
export type MemberAccountStatus = (typeof MEMBER_ACCOUNT_STATUSES)[number]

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
  targetSummary: string | null
  targetVisible: boolean
  ownerId: number | null
  ownerName: string | null
  ownerStatus: MemberAccountStatus | null
  reporterName: string
  reason: ReportReason
  detail: string | null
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
  memberRole: Role
  memberStatus: MemberAccountStatus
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
