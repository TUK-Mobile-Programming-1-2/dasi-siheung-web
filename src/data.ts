// 관리자 API 미제공: 검수는 메모리 데모. 실제 공개 system/ping 연결은 systemApi.ts에서 별도로 확인한다.

export type QueueStatus = '검수 대기' | '보완 제출'
export type Decision = 'approve' | 'request' | 'hold'

export const DECISIONS: Record<Decision, { label: string; desc: string }> = {
  approve: { label: '공개 승인', desc: '지도와 목록에 바로 공개해요' },
  request: { label: '수정 요청', desc: '코멘트와 함께 제공자에게 보완을 요청해요' },
  hold: { label: '공개 보류', desc: '증빙이 부족해 비공개로 유지해요' },
}

export const REASON_MAX_LENGTH = 500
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
  if (len < 10) return '사유를 10자 이상 적어 주세요.'
  if (len > REASON_MAX_LENGTH) return `사유는 ${REASON_MAX_LENGTH}자 이내로 적어 주세요.`
  return null
}
