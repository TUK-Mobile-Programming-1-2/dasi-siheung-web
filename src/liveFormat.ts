// 실서버 화면용 표시 문구 및 공용 포맷·상수. 서버 enum의 한국어 이름(backend LabeledEnum)을 옮겼고, 모르는 값은 원문을 그대로 보여 준다.
import type { MemberAccountStatus, Proof, ReviewDecision, Role, SpaceDetail, SpaceStatus } from './adminApi'

export const STATUS_LABEL: Record<SpaceStatus, string> = {
  PENDING_REVIEW: '검수 대기', REVISION_REQUESTED: '수정 요청', ON_HOLD: '공개 보류', PUBLISHED: '공개', PAUSED: '일시 중단', HIDDEN: '숨김',
}
export const REGION_LABEL: Record<string, string> = { JEONGWANG: '정왕동', GEOBUKSEOM: '거북섬', BAEGOT: '배곧' }
export const PROOF_LABEL: Record<string, string> = {
  REGISTRY_CERTIFICATE: '등기사항증명서', LEASE_CONTRACT: '임대차계약서', SUBLEASE_CONSENT: '전대 동의서',
  POWER_OF_ATTORNEY: '위임장', BUSINESS_REGISTRATION: '사업자등록증', OTHER: '기타',
}
export const BUILDING_USE_LABEL: Record<string, string> = {
  NEIGHBORHOOD_1: '제1종 근린생활시설', NEIGHBORHOOD_2: '제2종 근린생활시설', SALES: '판매시설', BUSINESS: '업무시설', CULTURE: '문화 및 집회시설', ETC: '기타',
}
export const COMMERCIAL_THEME_LABEL: Record<string, string> = {
  FOOD_ALLEY: '먹자골목', CHICKEN_ALLEY: '치킨골목', CAFE_STREET: '카페거리', CAMPUS_TOWN: '대학가',
  WATERFRONT: '수변 관광지', RESIDENTIAL: '주거 밀집 상권', INDUSTRIAL: '산업단지 배후 상권',
}
export const ROLE_LABEL: Record<Role, string> = {
  USER: '이용자',
  PROVIDER: '공간 제공자',
  ADMIN: '관리자',
}
export const MEMBER_STATUS_LABEL: Record<MemberAccountStatus, string> = {
  ACTIVE: '정상',
  SUSPENDED: '정지됨',
  WITHDRAWN: '탈퇴',
}
export const SUSPEND_DAY_OPTIONS = [
  { value: 7, label: '7일 (1주일)' },
  { value: 14, label: '14일 (2주일)' },
  { value: 30, label: '30일 (1개월)' },
  { value: 90, label: '90일 (3개월)' },
  { value: 365, label: '365일 (1년)' },
] as const

export const label = (map: Record<string, string>, key: string) => map[key] ?? key

// 서버 처리 결과별 실제 효과 (Space.review / ReviewDecision.resultStatus). 확인 대화상자에 그대로 보여 준다.
export const DECISION_EFFECT: Record<ReviewDecision, { label: string; effect: string }> = {
  APPROVE: {
    label: '공개 승인',
    effect: "공간 상태가 '공개'로 바뀌어 이용자의 지도·목록에 바로 보여요. 검수 이력이 남고, 이 화면에서는 되돌릴 수 없어요.",
  },
  REQUEST_REVISION: {
    label: '수정 요청',
    effect: "공간 상태가 '수정 요청'으로 바뀌고 아래 사유가 제공자에게 그대로 보여요. 제공자가 고쳐 다시 제출하면 '검수 대기'로 돌아와요.",
  },
  HOLD: {
    label: '공개 보류',
    effect: "공간 상태가 '공개 보류'로 바뀌어 비공개로 유지되고 아래 사유가 제공자에게 그대로 보여요. 제공자가 다시 제출하면 '검수 대기'로 돌아와요.",
  },
}

// 서버의 LocalDateTime에는 시간대가 없다. Date로 바꾸지 않고 적힌 그대로 보여 줘 시간대를 지어내지 않는다.
export const fmtMonthDay = (iso: string) => (iso.length >= 10 ? `${iso.slice(5, 7)}.${iso.slice(8, 10)}` : iso)
export const fmtDate = (iso: string) => (iso.length >= 10 ? `${iso.slice(0, 4)}.${iso.slice(5, 7)}.${iso.slice(8, 10)}` : iso)
export const fmtDateTime = (iso: string) => (iso.length >= 16 ? `${fmtDate(iso)} ${iso.slice(11, 16)}` : fmtDate(iso))
export const fmtDateOrDash = (iso: string | null) => (iso ? fmtDate(iso) : '-')
export const fmtDateTimeOrDash = (iso: string | null) => (iso ? fmtDateTime(iso) : '-')

export const fmtBytes = (n: number) => (n < 1024 ? `${n}B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`)

/** 라우트의 :id를 서버 Long으로 쓸 수 있는 양의 안전한 정수로만 받는다. */
export function parseSpaceId(raw: string | undefined): number | null {
  if (!raw || !/^[1-9]\d{0,15}$/.test(raw)) return null
  const n = Number(raw)
  return Number.isSafeInteger(n) ? n : null
}

/** 사용자 입력 문자열 ID를 앞뒤 공백 제거 후 양의 안전한 정수로 파싱한다. */
export const parsePositiveId = (raw: string | undefined): number | null => parseSpaceId(raw?.trim())

/** 파일명은 nullable(서버가 브라우저가 보낸 이름을 그대로 저장). 없거나 공백이면 증빙 ID로 안정적인 이름을 만든다. */
export function proofFileName(p: Pick<Proof, 'id' | 'originalName'>): { name: string; missing: boolean } {
  const name = p.originalName?.trim()
  return name ? { name, missing: false } : { name: `증빙 #${p.id}`, missing: true }
}

/**
 * 검수자가 확인한 내용(등록 정보·제공자·증빙의 정체와 메타데이터)의 지문. 임시 서명 URL과 updatedAt은 뺀다:
 * URL만 갱신된 새로고침은 같은 내용이라 체크를 유지하고, 내용이 바뀌면 다시 확인해야 한다.
 */
export function reviewedContentKey(d: SpaceDetail): string {
  const { space, provider } = d
  return JSON.stringify([
    space.id, space.title, space.region, space.address, space.buildingName, space.unitNumber, space.areaSqm, space.buildingUse,
    provider.id, provider.name,
    [...space.proofs].sort((a, b) => a.id - b.id).map((p) => [p.id, p.proofType, p.originalName, p.contentType, p.fileSize, p.createdAt]),
  ])
}
