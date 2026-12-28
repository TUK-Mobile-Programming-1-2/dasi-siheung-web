// 관리자 API 런타임 응답 파서. 백엔드 DTO 계약을 검증하고 형식이 어긋나면 ApiError('payload')를 던진다.
import {
  ApiError,
  FAQ_CATEGORIES,
  INQUIRY_CATEGORIES,
  INQUIRY_STATUSES,
  MEMBER_ACCOUNT_STATUSES,
  REPORT_ACTIONS,
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
  REVIEW_DECISIONS,
  ROLES,
  SPACE_STATUSES,
  type Checklist,
  type Dashboard,
  type FaqItem,
  type InquiryItem,
  type Member,
  type MemberStatusResponse,
  type PageOf,
  type ReportItem,
  type ReportPhoto,
  type SpaceDetail,
  type SpaceSummary,
  type TokenPair,
} from './adminContracts'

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
const ncount = (r: Rec, k: string, where: string): number | null => (r[k] == null ? null : count(r, k, where))
const bool = (r: Rec, k: string, where: string): boolean => (typeof r[k] === 'boolean' ? r[k] : bad(`${where}.${k}`))
const list = (r: Rec, k: string, where: string): unknown[] => (Array.isArray(r[k]) ? r[k] : bad(`${where}.${k}`))
const oneOf = <T extends string>(r: Rec, k: string, allowed: readonly T[], where: string): T => {
  const v = r[k]
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : bad(`${where}.${k}`)
}
const noneOf = <T extends string>(r: Rec, k: string, allowed: readonly T[], where: string): T | null =>
  r[k] == null ? null : oneOf(r, k, allowed, where)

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
  return { id: count(r, 'id', where), email: str(r, 'email', where), name: str(r, 'name', where), role: oneOf(r, 'role', ROLES, where) }
}

export function parseTokenPair(v: unknown): TokenPair {
  const r = rec(v, 'token')
  if (typeof r.tokenType !== 'string' || r.tokenType.toLowerCase() !== 'bearer') bad('token.tokenType')
  const accessToken = str(r, 'accessToken', 'token')
  const refreshToken = str(r, 'refreshToken', 'token')
  if (!accessToken || !refreshToken) bad('token.empty')
  return {
    accessToken,
    accessTokenExpiresIn: count(r, 'accessTokenExpiresIn', 'token'),
    refreshToken,
    refreshTokenExpiresIn: count(r, 'refreshTokenExpiresIn', 'token'),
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
      return {
        id: count(s, 'id', 'recentSpace'),
        title: str(s, 'title', 'recentSpace'),
        region: str(s, 'region', 'recentSpace'),
        status: oneOf(s, 'status', SPACE_STATUSES, 'recentSpace'),
        createdAt: dt(s, 'createdAt', 'recentSpace'),
      }
    }),
    generatedAt: dt(r, 'generatedAt', 'dashboard'),
  }
}

export function parseSpaceSummary(v: unknown): SpaceSummary {
  const r = rec(v, 'space')
  return {
    id: count(r, 'id', 'space'),
    title: str(r, 'title', 'space'),
    region: str(r, 'region', 'space'),
    address: str(r, 'address', 'space'),
    status: oneOf(r, 'status', SPACE_STATUSES, 'space'),
    providerName: str(r, 'providerName', 'space'),
    proofCount: count(r, 'proofCount', 'space'),
    photoCount: count(r, 'photoCount', 'space'),
    createdAt: dt(r, 'createdAt', 'space'),
    updatedAt: dt(r, 'updatedAt', 'space'),
  }
}

export function parsePage<T>(v: unknown, item: (x: unknown) => T): PageOf<T> {
  const r = rec(v, 'page')
  return {
    content: list(r, 'content', 'page').map(item),
    page: count(r, 'page', 'page'),
    size: count(r, 'size', 'page'),
    totalElements: count(r, 'totalElements', 'page'),
    totalPages: count(r, 'totalPages', 'page'),
    hasNext: bool(r, 'hasNext', 'page'),
  }
}

function parseChecklist(v: unknown, where: string): Checklist {
  const r = rec(v, where)
  return {
    authorityVerified: bool(r, 'authorityVerified', where),
    addressMatched: bool(r, 'addressMatched', where),
    buildingUnitMatched: bool(r, 'buildingUnitMatched', where),
    areaMatched: bool(r, 'areaMatched', where),
    usageMatched: bool(r, 'usageMatched', where),
  }
}

export function parseSpaceDetail(v: unknown): SpaceDetail {
  const r = rec(v, 'detail')
  const s = rec(r.space, 'detail.space')
  const p = rec(r.provider, 'detail.provider')
  return {
    space: {
      id: count(s, 'id', 'space'),
      status: oneOf(s, 'status', SPACE_STATUSES, 'space'),
      reviewComment: nstr(s, 'reviewComment', 'space'),
      reviewedAt: ndt(s, 'reviewedAt', 'space'),
      region: str(s, 'region', 'space'),
      title: str(s, 'title', 'space'),
      address: str(s, 'address', 'space'),
      buildingName: nstr(s, 'buildingName', 'space'),
      unitNumber: nstr(s, 'unitNumber', 'space'),
      areaSqm: num(s, 'areaSqm', 'space'),
      buildingUse: str(s, 'buildingUse', 'space'),
      commercialTheme: nstr(s, 'commercialTheme', 'space'),
      dailyPrice: count(s, 'dailyPrice', 'space'),
      photos: list(s, 'photos', 'space').map((x) => {
        const o = rec(x, 'space.photos[]')
        return { id: count(o, 'id', 'photo'), url: str(o, 'url', 'photo'), sortOrder: count(o, 'sortOrder', 'photo') }
      }),
      proofs: list(s, 'proofs', 'space').map((x) => {
        const o = rec(x, 'space.proofs[]')
        return {
          id: count(o, 'id', 'proof'),
          proofType: str(o, 'proofType', 'proof'),
          originalName: nstr(o, 'originalName', 'proof'),
          contentType: str(o, 'contentType', 'proof'),
          fileSize: count(o, 'fileSize', 'proof'),
          url: str(o, 'url', 'proof'),
          createdAt: dt(o, 'createdAt', 'proof'),
        }
      }),
      createdAt: dt(s, 'createdAt', 'space'),
      updatedAt: dt(s, 'updatedAt', 'space'),
    },
    provider: {
      id: count(p, 'id', 'provider'),
      name: str(p, 'name', 'provider'),
      email: str(p, 'email', 'provider'),
      phone: nstr(p, 'phone', 'provider'),
    },
    reviews: list(r, 'reviews', 'detail').map((x) => {
      const o = rec(x, 'detail.reviews[]')
      return {
        id: count(o, 'id', 'review'),
        decision: oneOf(o, 'decision', REVIEW_DECISIONS, 'review'),
        reason: nstr(o, 'reason', 'review'),
        checklist: parseChecklist(o.checklist, 'review.checklist'),
        adminName: str(o, 'adminName', 'review'),
        reviewedAt: dt(o, 'reviewedAt', 'review'),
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
    targetSummary: nstr(r, 'targetSummary', where),
    targetVisible: bool(r, 'targetVisible', where),
    ownerId: ncount(r, 'ownerId', where),
    ownerName: nstr(r, 'ownerName', where),
    ownerStatus: noneOf(r, 'ownerStatus', MEMBER_ACCOUNT_STATUSES, where),
    reporterName: str(r, 'reporterName', where),
    reason: oneOf(r, 'reason', REPORT_REASONS, where),
    detail: nstr(r, 'detail', where),
    photoCount: count(r, 'photoCount', where),
    photos: r.photos == null ? null : list(r, 'photos', where).map((x, i) => parseReportPhoto(x, `${where}.photos[${i}]`)),
    status: oneOf(r, 'status', REPORT_STATUSES, where),
    action: noneOf(r, 'action', REPORT_ACTIONS, where),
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
    memberRole: oneOf(r, 'memberRole', ROLES, where),
    memberStatus: oneOf(r, 'memberStatus', MEMBER_ACCOUNT_STATUSES, where),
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
