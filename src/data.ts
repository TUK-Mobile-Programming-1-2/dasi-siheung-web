// 명시적 데모 모드 전용 메모리 데이터. 실서버 관리자 API는 adminApi.ts·session.ts·Live.tsx에서 별도로 다루며,
// 실서버 호출 실패 시 이 데이터로 대체하지 않는다.
import type {
  FaqCategory,
  FaqCreateBody,
  FaqItem,
  FaqUpdateBody,
  MemberStatusResponse,
  ReportItem,
  ReportResolveBody,
  ReportStatus,
  ReportTargetType,
} from './adminApi'

export interface AdminMemberItem {
  id: number
  email: string
  name: string
  role: 'USER' | 'PROVIDER' | 'ADMIN'
  status: 'ACTIVE' | 'SUSPENDED' | 'WITHDRAWN'
  suspendedUntil: string | null
  createdAt: string
  spaceCount?: number
  reportCount?: number
}

export type QueueStatus = '검수 대기' | '보완 제출'
export type Decision = 'approve' | 'request' | 'hold'

export const DECISIONS: Record<Decision, { label: string; desc: string }> = {
  approve: { label: '공개 승인', desc: '지도와 목록에 바로 공개해요' },
  request: { label: '수정 요청', desc: '코멘트와 함께 제공자에게 보완을 요청해요' },
  hold: { label: '공개 보류', desc: '증빙이 부족해 비공개로 유지해요' },
}

// 서버 SpaceReviewRequest.reason @Size(max = 1000). 서버에는 최소 길이가 없고 수정 요청·공개 보류만 사유가 필수다.
export const REASON_MAX_LENGTH = 1000
export type EvidenceType = '등기사항증명서' | '임대차계약서' | '건축물대장'

export interface Comparison {
  evidenceSource?: EvidenceType
  item: string
  registered: string
  evidence: string
  match: boolean
}

export interface QueueItem {
  id: string
  receivedAt: string // MM.DD
  name: string
  region: string
  provider: string
  evidenceType: string
  evidenceDocuments: EvidenceType[]
  evidenceCount: number
  status: QueueStatus
  summary: string
  comparisons: Comparison[]
}

const rows = (documents: EvidenceType[], addr: string, building: string, area: string, evidenceArea: string, use: string): Comparison[] => {
  const primary = documents.includes('임대차계약서') ? '임대차계약서' : '등기사항증명서'
  const detailSource = documents.includes('건축물대장') ? '건축물대장'
    : documents.includes('임대차계약서') ? '임대차계약서' : undefined
  const detail = (item: string, registered: string, value: string, match = true): Comparison => ({
    item, registered,
    evidence: detailSource ? `${detailSource} ${value}` : '해당 항목 증빙 미제출 · 추가 확인 필요',
    evidenceSource: detailSource,
    match: !!detailSource && match,
  })
  return [
    { item: '제공 권한', registered: primary === '임대차계약서' ? '임차인 제공 (임대인 동의 포함)' : '소유자 본인 직접 제공',
      evidence: primary === '임대차계약서' ? '임대차계약서 임차인·공간 제공 동의 조항 일치' : '등기사항증명서 소유자 (본인 일치)', evidenceSource: primary, match: true },
    { item: '주소', registered: addr, evidence: `${primary} 주소 동일`, evidenceSource: primary, match: true },
    detail('건물·호실', building, building.replace(/^○○빌딩 /, '')),
    detail('면적', area, `전용면적 ${evidenceArea}`, area === evidenceArea),
    detail('용도', use, detailSource === '임대차계약서' ? '계약상 용도 근린생활시설 (판매)' : '제2종 근린생활시설'),
  ]
}

const item = (
  id: string, receivedAt: string, name: string, region: string, provider: string,
  evidenceDocuments: EvidenceType[], status: QueueStatus, area = '66㎡', evidenceArea = '66㎡',
): QueueItem => ({
  id, receivedAt, name, region, provider, evidenceDocuments,
  evidenceType: evidenceDocuments.join(' · '), evidenceCount: evidenceDocuments.length, status,
  summary: `제공자 ${provider} · ${region} · ${area} · 1일 35,000원`,
  comparisons: rows(evidenceDocuments, `시흥시 ${region}동 ○○로 12`, '○○빌딩 1층 101호', area, evidenceArea, '근린생활시설 (판매)'),
})

// 9건 검수 대기 + 3건 보완 제출 = Figma의 전체 12 / 검수 대기 9 / 보완 제출 3
export const FIXTURE: QueueItem[] = [
  item('sp-101', '10.21', '정왕역 인근 1층 코너 상가', '정왕', '김OO', ['등기사항증명서', '건축물대장'], '검수 대기', '66㎡', '62.4㎡'),
  item('sp-102', '10.21', '배곧 아브뉴프랑 2층 201호', '배곧', '박OO', ['임대차계약서'], '검수 대기'),
  item('sp-103', '10.20', '거북섬 마리나 상가 B동', '거북섬', '이OO', ['등기사항증명서', '건축물대장'], '보완 제출'),
  item('sp-104', '10.19', '오이도 빨강등대 1층', '오이도', '최OO', ['등기사항증명서', '건축물대장'], '검수 대기'),
  item('sp-105', '10.18', '정왕 먹자골목 1층', '정왕', '정OO', ['임대차계약서'], '검수 대기'),
  item('sp-106', '10.18', '배곧 호수공원 앞 공방', '배곧', '강OO', ['등기사항증명서', '건축물대장'], '검수 대기'),
  item('sp-107', '10.17', '거북섬 해변 카페 2층', '거북섬', '조OO', ['등기사항증명서', '건축물대장'], '보완 제출'),
  item('sp-108', '10.17', '정왕시장 입구 점포', '정왕', '윤OO', ['임대차계약서'], '검수 대기'),
  item('sp-109', '10.16', '배곧 중앙공원 상가 3층', '배곧', '장OO', ['등기사항증명서', '건축물대장'], '검수 대기'),
  item('sp-110', '10.16', '정왕 원룸촌 1층 공실', '정왕', '임OO', ['등기사항증명서'], '검수 대기'),
  item('sp-111', '10.15', '거북섬 요트장 창고', '거북섬', '한OO', ['등기사항증명서', '건축물대장'], '보완 제출'),
  item('sp-112', '10.15', '배곧 학원가 2층', '배곧', '오OO', ['임대차계약서'], '검수 대기'),
]

export const RECENT_REPORTS = [
  { title: '외부 결제를 유도하는 거래 글', meta: '게시글 · 10분 전' },
  { title: '등록 사진과 실제 공간이 달라요', meta: '공간 · 2시간 전' },
  { title: '원상복구를 하지 않았어요', meta: '이용자 · 어제' },
]

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ?mock=error 로 열면 첫 조회가 실패해 오류·재시도 상태를 확인할 수 있다.
let failNextLoad = typeof location !== 'undefined' && new URLSearchParams(location.search).get('mock') === 'error'

export const INITIAL_FAQS: FaqItem[] = [
  { id: 1, category: 'ACCOUNT', question: '이용자와 공간 제공자 역할을 바꿀 수 있나요?', answer: '역할은 가입할 때 하나만 고르며 바꿀 수 없습니다.' },
  { id: 2, category: 'ACCOUNT', question: '회원 탈퇴는 어떻게 하나요?', answer: '마이페이지 > 내 정보 관리에서 회원 탈퇴를 진행할 수 있습니다. 진행 중인 신청이나 예약이 있는 경우 탈퇴가 제한될 수 있습니다.' },
  { id: 3, category: 'APPLICATION', question: '결제는 어떻게 하나요?', answer: '앱에서는 결제하지 않습니다.\n예약이 확정되면 공간 제공자와 1:1 대화로 결제 방법을 정해 주세요.' },
  { id: 4, category: 'APPLICATION', question: '대관료 협의가 가능한가요?', answer: '공간 상세 페이지에 명시된 기본 금액을 기준으로 하며, 제공자와 협의가 가능합니다.' },
  { id: 5, category: 'SPACE', question: '공간 등록 가능한 지역은 어디인가요?', answer: '현재 시흥시 정왕동, 거북섬, 배곧 지역의 공간만 등록 가능합니다.' },
  { id: 6, category: 'COMMUNITY', question: '부적절한 게시글이나 사용자는 어떻게 신고하나요?', answer: '게시글 또는 프로필 우측 상단의 신고 버튼을 통해 접수해 주시면 관리자 검토 후 조치됩니다.' },
  { id: 7, category: 'ETC', question: '기타 문의는 어디로 하나요?', answer: '시흥시 청년협업마을 운영팀으로 문의해 주시기 바랍니다.' },
]
let mockFaqs: FaqItem[] = structuredClone(INITIAL_FAQS)

export const INITIAL_REPORTS: ReportItem[] = [
  {
    id: 1,
    targetType: 'SPACE',
    targetId: 105,
    targetSummary: '정왕 먹자골목 1층 공실',
    targetVisible: true,
    ownerId: 12,
    ownerName: '정OO',
    ownerStatus: 'ACTIVE',
    reporterName: '이이용',
    reason: 'FALSE_INFORMATION',
    detail: '사진에는 주차 공간 3대 가능하다고 표기되어 있으나 실제로는 주차 공간이 전혀 없습니다.',
    photoCount: 2,
    photos: [
      { id: 1, url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=600' },
      { id: 2, url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=600' },
    ],
    status: 'PENDING',
    action: null,
    adminNote: null,
    createdAt: '2026-10-21T14:30:00',
    resolvedAt: null,
  },
  {
    id: 2,
    targetType: 'POST',
    targetId: 45,
    targetSummary: '배곧 아브뉴프랑 팝업스토어 단기 쉐어 구합니다',
    targetVisible: true,
    ownerId: 18,
    ownerName: '박OO',
    ownerStatus: 'ACTIVE',
    reporterName: '김시흥',
    reason: 'FRAUD',
    detail: '외부 카카오톡 오픈채팅으로 유도하여 현금 선입금을 요구하고 있습니다.',
    photoCount: 1,
    photos: [
      { id: 3, url: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600' },
    ],
    status: 'PENDING',
    action: null,
    adminNote: null,
    createdAt: '2026-10-22T09:15:00',
    resolvedAt: null,
  },
  {
    id: 3,
    targetType: 'COMMENT',
    targetId: 112,
    targetSummary: '공간 대여 문의 댓글',
    targetVisible: true,
    ownerId: 24,
    ownerName: '최불량',
    ownerStatus: 'ACTIVE',
    reporterName: '한협업',
    reason: 'ABUSIVE',
    detail: '대화 및 댓글에서 심한 욕설과 인격 모독성 발언을 반복하고 있습니다.',
    photoCount: 0,
    photos: [],
    status: 'PENDING',
    action: null,
    adminNote: null,
    createdAt: '2026-10-22T11:00:00',
    resolvedAt: null,
  },
  {
    id: 4,
    targetType: 'MEMBER',
    targetId: 30,
    targetSummary: '스팸 계정 의심 이용자',
    targetVisible: true,
    ownerId: 30,
    ownerName: '스팸계정99',
    ownerStatus: 'ACTIVE',
    reporterName: '강OO',
    reason: 'SPAM',
    detail: '여러 게시글에 무작위 대출 광고성 글을 도배하고 있습니다.',
    photoCount: 0,
    photos: [],
    status: 'PENDING',
    action: null,
    adminNote: null,
    createdAt: '2026-10-23T08:00:00',
    resolvedAt: null,
  },
  {
    id: 5,
    targetType: 'SPACE',
    targetId: 107,
    targetSummary: '거북섬 해변 카페 2층',
    targetVisible: false,
    ownerId: 7,
    ownerName: '조OO',
    ownerStatus: 'SUSPENDED',
    reporterName: '윤OO',
    reason: 'FALSE_INFORMATION',
    detail: '미등록 공간 불법 대여 의심',
    photoCount: 1,
    photos: [
      { id: 4, url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=600' },
    ],
    status: 'RESOLVED',
    action: 'HIDE_AND_SUSPEND',
    adminNote: '현장 확인 결과 미등록 공간 확인되어 비공개 처리 및 이용 정지 14일 조치',
    createdAt: '2026-10-15T10:00:00',
    resolvedAt: '2026-10-16T15:20:00',
  },
  {
    id: 6,
    targetType: 'POST',
    targetId: 32,
    targetSummary: '정왕역 스터디룸 후기',
    targetVisible: true,
    ownerId: 15,
    ownerName: '정공간',
    ownerStatus: 'ACTIVE',
    reporterName: '오OO',
    reason: 'OTHER',
    detail: '단순 비방 목적 신고로 판단됨',
    photoCount: 0,
    photos: [],
    status: 'DISMISSED',
    action: 'DISMISS',
    adminNote: '실제 이용 후기로 확인되어 정상 글로 유지',
    createdAt: '2026-10-14T11:20:00',
    resolvedAt: '2026-10-14T17:00:00',
  },
]
let mockReports: ReportItem[] = structuredClone(INITIAL_REPORTS)

export const INITIAL_MEMBERS: AdminMemberItem[] = [
  { id: 1, email: 'admin@siheung.go.kr', name: 'admin_siheung', role: 'ADMIN', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-09-01T00:00:00', spaceCount: 0, reportCount: 0 },
  { id: 2, email: 'kim_provider@siheung.kr', name: '김제공', role: 'PROVIDER', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-09-10T10:30:00', spaceCount: 3, reportCount: 0 },
  { id: 7, email: 'turtle_cafe@siheung.kr', name: '조OO', role: 'PROVIDER', status: 'SUSPENDED', suspendedUntil: '2026-11-20T23:59:59', createdAt: '2026-09-15T14:20:00', spaceCount: 1, reportCount: 1 },
  { id: 12, email: 'jeong_space@siheung.kr', name: '정OO', role: 'PROVIDER', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-09-20T11:00:00', spaceCount: 2, reportCount: 1 },
  { id: 15, email: 'jung_space@gmail.com', name: '정공간', role: 'USER', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-09-22T09:40:00', spaceCount: 0, reportCount: 1 },
  { id: 18, email: 'park_popup@naver.com', name: '박OO', role: 'USER', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-09-25T16:10:00', spaceCount: 0, reportCount: 1 },
  { id: 24, email: 'bad_user@daum.net', name: '최불량', role: 'USER', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-10-01T13:00:00', spaceCount: 0, reportCount: 1 },
  { id: 30, email: 'spam99@temp.net', name: '스팸계정99', role: 'USER', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-10-05T08:30:00', spaceCount: 0, reportCount: 2 },
  { id: 35, email: 'lee_user@naver.com', name: '이이용', role: 'USER', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-10-10T15:20:00', spaceCount: 0, reportCount: 0 },
  { id: 42, email: 'kang_sh@gmail.com', name: '강시흥', role: 'USER', status: 'ACTIVE', suspendedUntil: null, createdAt: '2026-10-12T17:45:00', spaceCount: 0, reportCount: 0 },
  { id: 50, email: 'withdrawn50@null.kr', name: '탈퇴회원_50', role: 'USER', status: 'WITHDRAWN', suspendedUntil: null, createdAt: '2026-09-05T12:00:00', spaceCount: 0, reportCount: 0 },
]
let mockMembers: AdminMemberItem[] = structuredClone(INITIAL_MEMBERS)

export const mockApi = {
  delay: 400,
  async listQueue(): Promise<QueueItem[]> {
    await wait(mockApi.delay)
    if (failNextLoad) {
      failNextLoad = false
      throw new Error('검수 목록을 불러오지 못했어요.')
    }
    return structuredClone(FIXTURE)
  },
  async submitDecision(_id: string, _decision: Decision, _reason: string): Promise<void> {
    await wait(mockApi.delay)
  },
  async listFaqs(category?: FaqCategory): Promise<FaqItem[]> {
    await wait(mockApi.delay)
    if (failNextLoad) {
      failNextLoad = false
      throw new Error('자주 묻는 질문 목록을 불러오지 못했어요.')
    }
    const list = category ? mockFaqs.filter((f) => f.category === category) : mockFaqs
    return structuredClone(list)
  },
  async createFaq(body: FaqCreateBody): Promise<FaqItem> {
    await wait(mockApi.delay)
    const nextId = mockFaqs.length ? Math.max(...mockFaqs.map((f) => f.id)) + 1 : 1
    const newItem: FaqItem = { id: nextId, category: body.category, question: body.question, answer: body.answer }
    mockFaqs.push(newItem)
    return structuredClone(newItem)
  },
  async updateFaq(id: number, body: FaqUpdateBody): Promise<FaqItem> {
    await wait(mockApi.delay)
    const idx = mockFaqs.findIndex((f) => f.id === id)
    if (idx === -1) throw new Error('자주 묻는 질문을 찾을 수 없습니다.')
    mockFaqs[idx] = { ...mockFaqs[idx], category: body.category, question: body.question, answer: body.answer }
    return structuredClone(mockFaqs[idx])
  },
  async deleteFaq(id: number): Promise<void> {
    await wait(mockApi.delay)
    mockFaqs = mockFaqs.filter((f) => f.id !== id)
  },
  async reorderFaqs(faqIds: number[]): Promise<FaqItem[]> {
    await wait(mockApi.delay)
    const map = new Map(mockFaqs.map((f) => [f.id, f]))
    const reordered: FaqItem[] = []
    for (const id of faqIds) {
      const item = map.get(id)
      if (item) reordered.push(item)
    }
    mockFaqs = reordered
    return structuredClone(mockFaqs)
  },
  resetFaqs() {
    mockFaqs = structuredClone(INITIAL_FAQS)
  },
  async listReports(filters?: { status?: ReportStatus; targetType?: ReportTargetType; query?: string }): Promise<ReportItem[]> {
    await wait(mockApi.delay)
    if (failNextLoad) {
      failNextLoad = false
      throw new Error('신고 목록을 불러오지 못했어요.')
    }
    let list = mockReports
    if (filters?.status) list = list.filter((r) => r.status === filters.status)
    if (filters?.targetType) list = list.filter((r) => r.targetType === filters.targetType)
    if (filters?.query) {
      const q = filters.query.trim().toLowerCase()
      list = list.filter(
        (r) =>
          (r.targetSummary ?? '삭제된 대상').toLowerCase().includes(q) ||
          (r.ownerName ?? '').toLowerCase().includes(q) ||
          r.reporterName.toLowerCase().includes(q) ||
          (r.detail ?? '').toLowerCase().includes(q),
      )
    }
    return structuredClone(list)
  },
  async getReport(id: number): Promise<ReportItem> {
    await wait(mockApi.delay)
    const report = mockReports.find((r) => r.id === id)
    if (!report) throw new Error('신고 내역을 찾을 수 없습니다.')
    return structuredClone(report)
  },
  async resolveReport(id: number, body: ReportResolveBody): Promise<ReportItem> {
    await wait(mockApi.delay)
    const report = mockReports.find((r) => r.id === id)
    if (!report) throw new Error('신고 내역을 찾을 수 없습니다.')
    if (report.status !== 'PENDING') throw new Error('이미 처리된 신고입니다.')
    if (report.targetType === 'MEMBER' && body.action === 'HIDE') {
      throw new Error('회원 신고는 숨김 조치를 할 수 없습니다.')
    }

    const now = new Date().toISOString().slice(0, 19)
    report.status = body.action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED'
    report.action = body.action
    report.adminNote = body.note ?? null
    report.resolvedAt = now

    if (body.action === 'HIDE' || body.action === 'HIDE_AND_SUSPEND') {
      report.targetVisible = false
    }
    if (body.action === 'SUSPEND' || body.action === 'HIDE_AND_SUSPEND') {
      report.ownerStatus = 'SUSPENDED'
      const member = mockMembers.find((m) => m.id === report.ownerId)
      if (member) {
        member.status = 'SUSPENDED'
        const until = new Date()
        until.setDate(until.getDate() + (body.suspendDays ?? 7))
        member.suspendedUntil = until.toISOString().slice(0, 19)
      }
    }

    return structuredClone(report)
  },
  async listMembers(filters?: { role?: string; status?: string; query?: string }): Promise<AdminMemberItem[]> {
    await wait(mockApi.delay)
    if (failNextLoad) {
      failNextLoad = false
      throw new Error('회원 목록을 불러오지 못했어요.')
    }
    let list = mockMembers
    if (filters?.role && filters.role !== 'all') list = list.filter((m) => m.role === filters.role)
    if (filters?.status && filters.status !== 'all') list = list.filter((m) => m.status === filters.status)
    if (filters?.query) {
      const q = filters.query.trim().toLowerCase()
      list = list.filter(
        (m) =>
          String(m.id).includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q),
      )
    }
    return structuredClone(list)
  },
  async suspendMember(memberId: number, days: number): Promise<MemberStatusResponse> {
    await wait(mockApi.delay)
    const member = mockMembers.find((m) => m.id === memberId)
    if (!member) throw new Error('회원을 찾을 수 없습니다.')
    if (member.role === 'ADMIN' || member.status === 'WITHDRAWN') {
      throw new Error('관리자 또는 탈퇴한 회원은 이용 정지할 수 없습니다.')
    }
    const until = new Date()
    until.setDate(until.getDate() + days)
    const suspendedUntil = until.toISOString().slice(0, 19)
    member.status = 'SUSPENDED'
    member.suspendedUntil = suspendedUntil

    return {
      memberId: member.id,
      name: member.name,
      status: 'SUSPENDED',
      suspendedUntil,
    }
  },
  async unsuspendMember(memberId: number): Promise<MemberStatusResponse> {
    await wait(mockApi.delay)
    const member = mockMembers.find((m) => m.id === memberId)
    if (!member) throw new Error('회원을 찾을 수 없습니다.')
    member.status = 'ACTIVE'
    member.suspendedUntil = null

    return {
      memberId: member.id,
      name: member.name,
      status: 'ACTIVE',
      suspendedUntil: null,
    }
  },
  resetReports() {
    mockReports = structuredClone(INITIAL_REPORTS)
  },
  resetMembers() {
    mockMembers = structuredClone(INITIAL_MEMBERS)
  },
  setFailNextLoad(v: boolean) {
    failNextLoad = v
  },
}

export function filterQueue(items: QueueItem[], tab: 'all' | QueueStatus, query: string): QueueItem[] {
  const q = query.trim().toLowerCase()
  return items.filter(
    (i) =>
      (tab === 'all' || i.status === tab) &&
      (!q || i.name.toLowerCase().includes(q) || i.provider.toLowerCase().includes(q)),
  )
}

// 수정 요청·공개 보류는 제공자에게 전달될 사유가 꼭 필요하다.
export function validateReason(decision: Decision, reason: string): string | null {
  if (decision === 'approve') return null
  const len = reason.trim().length
  if (len === 0) return '처리 사유를 입력해 주세요.'
  if (len > REASON_MAX_LENGTH) return `사유는 ${REASON_MAX_LENGTH}자 이내로 적어 주세요.`
  return null
}
