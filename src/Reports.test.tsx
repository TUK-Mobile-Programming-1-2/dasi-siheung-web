import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { callApi, type ReportItem } from './adminApi'
import { mockApi } from './data'
import { DemoReports, LiveReports, ReportDetailModal, ReportsView } from './Reports'
import { SessionProvider } from './sessionContext'
import { FakeServer, json, pageOf } from './testSupport'

const sampleReports: ReportItem[] = [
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
    detail: '사진에는 주차 공간 3대 가능하다고 되어 있으나 실제로는 없습니다.',
    photoCount: 1,
    photos: [{ id: 1, url: 'https://example.com/p1.jpg' }],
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
    targetSummary: '배곧 아브뉴프랑 팝업스토어 단기 쉐어',
    targetVisible: true,
    ownerId: 18,
    ownerName: '박OO',
    ownerStatus: 'ACTIVE',
    reporterName: '김시흥',
    reason: 'FRAUD',
    detail: '외부 카톡 오픈채팅 유도',
    photoCount: 0,
    photos: [],
    status: 'PENDING',
    action: null,
    adminNote: null,
    createdAt: '2026-10-22T09:15:00',
    resolvedAt: null,
  },
  {
    id: 3,
    targetType: 'MEMBER',
    targetId: 30,
    targetSummary: '스팸 계정 의심 이용자',
    targetVisible: true,
    ownerId: 30,
    ownerName: '스팸계정99',
    ownerStatus: 'ACTIVE',
    reporterName: '강OO',
    reason: 'SPAM',
    detail: '무작위 대출 광고성 글 도배',
    photoCount: 0,
    photos: [],
    status: 'PENDING',
    action: null,
    adminNote: null,
    createdAt: '2026-10-23T08:00:00',
    resolvedAt: null,
  },
  {
    id: 4,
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
    photoCount: 0,
    photos: [],
    status: 'RESOLVED',
    action: 'HIDE_AND_SUSPEND',
    adminNote: '미등록 확인되어 비공개 및 정지 조치',
    createdAt: '2026-10-15T10:00:00',
    resolvedAt: '2026-10-16T15:20:00',
  },
  {
    id: 5,
    targetType: 'COMMENT',
    targetId: 32,
    targetSummary: '정왕역 스터디룸 후기 댓글',
    targetVisible: true,
    ownerId: 15,
    ownerName: '정공간',
    ownerStatus: 'ACTIVE',
    reporterName: '오OO',
    reason: 'OTHER',
    detail: '단순 비방 목적 신고',
    photoCount: 0,
    photos: [],
    status: 'DISMISSED',
    action: 'DISMISS',
    adminNote: '정상 이용 후기로 확인되어 기각',
    createdAt: '2026-10-14T11:20:00',
    resolvedAt: '2026-10-14T17:00:00',
  },
]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  mockApi.resetReports()
  mockApi.delay = 400
})

describe('ReportsView component', () => {
  test('renders header, KPIs, tabs and list of reports', () => {
    render(
      <MemoryRouter>
        <ReportsView
          reports={sampleReports}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onResolveReport={vi.fn()}
          busyId={null}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: '신고 센터' })).toBeInTheDocument()
    // KPI counts
    const kpis = screen.getByLabelText('신고 처리 현황')
    expect(within(kpis).getByText('처리 대기')).toBeInTheDocument()
    expect(within(kpis).getByText('조치 완료')).toBeInTheDocument()
    expect(within(kpis).getByText('기각')).toBeInTheDocument()
    expect(within(kpis).getByText('전체 접수')).toBeInTheDocument()

    // Default tab is PENDING (3 pending items)
    expect(screen.getByText('정왕 먹자골목 1층 공실')).toBeInTheDocument()
    expect(screen.getByText('배곧 아브뉴프랑 팝업스토어 단기 쉐어')).toBeInTheDocument()
    expect(screen.getByText('스팸 계정 의심 이용자')).toBeInTheDocument()
    // Resolved and Dismissed items not visible on PENDING tab
    expect(screen.queryByText('거북섬 해변 카페 2층')).not.toBeInTheDocument()
  })

  test('switches status tabs to display resolved and dismissed reports', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ReportsView
          reports={sampleReports}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onResolveReport={vi.fn()}
          busyId={null}
        />
      </MemoryRouter>,
    )

    // Click 조치 완료 tab
    await user.click(screen.getByRole('tab', { name: /조치 완료/ }))
    expect(screen.getByText('거북섬 해변 카페 2층')).toBeInTheDocument()
    expect(screen.queryByText('정왕 먹자골목 1층 공실')).not.toBeInTheDocument()

    // Click 기각 tab
    await user.click(screen.getByRole('tab', { name: /기각/ }))
    expect(screen.getByText('정왕역 스터디룸 후기 댓글')).toBeInTheDocument()

    // Click 전체 tab
    await user.click(screen.getByRole('tab', { name: /전체/ }))
    expect(screen.getByText('정왕 먹자골목 1층 공실')).toBeInTheDocument()
    expect(screen.getByText('거북섬 해변 카페 2층')).toBeInTheDocument()
    expect(screen.getByText('정왕역 스터디룸 후기 댓글')).toBeInTheDocument()
  })

  test('filters by targetType select', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ReportsView
          reports={sampleReports}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onResolveReport={vi.fn()}
          busyId={null}
        />
      </MemoryRouter>,
    )

    // Show all first
    await user.click(screen.getByRole('tab', { name: /전체/ }))
    const select = screen.getByLabelText('신고 대상 종류 필터')

    await user.selectOptions(select, 'POST')
    expect(screen.getByText('배곧 아브뉴프랑 팝업스토어 단기 쉐어')).toBeInTheDocument()
    expect(screen.queryByText('정왕 먹자골목 1층 공실')).not.toBeInTheDocument()

    await user.selectOptions(select, 'MEMBER')
    expect(screen.getByText('스팸 계정 의심 이용자')).toBeInTheDocument()
    expect(screen.queryByText('배곧 아브뉴프랑 팝업스토어 단기 쉐어')).not.toBeInTheDocument()
  })

  test('filters by search keyword', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ReportsView
          reports={sampleReports}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onResolveReport={vi.fn()}
          busyId={null}
        />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('tab', { name: /전체/ }))
    const searchInput = screen.getByPlaceholderText('신고 내용, 대상 또는 작성자·신고자 검색')

    await user.type(searchInput, '오픈채팅')
    expect(screen.getByText('배곧 아브뉴프랑 팝업스토어 단기 쉐어')).toBeInTheDocument()
    expect(screen.queryByText('정왕 먹자골목 1층 공실')).not.toBeInTheDocument()

    // Clear search
    await user.click(screen.getByLabelText('검색어 지우기'))
    expect(screen.getByText('정왕 먹자골목 1층 공실')).toBeInTheDocument()
  })
})

describe('ReportDetailModal component', () => {
  test('disables HIDE and HIDE_AND_SUSPEND options when targetType is MEMBER', () => {
    const memberReport = sampleReports.find((r) => r.targetType === 'MEMBER')!
    render(
      <ReportDetailModal
        report={memberReport}
        busy={false}
        onClose={vi.fn()}
        onResolve={vi.fn()}
      />,
    )

    expect(screen.getAllByText('회원 대상 불가')).toHaveLength(2)
    const hideInput = screen.getByDisplayValue('HIDE')
    expect(hideInput).toBeDisabled()

    const hideAndSuspendInput = screen.getByDisplayValue('HIDE_AND_SUSPEND')
    expect(hideAndSuspendInput).toBeDisabled()

    const suspendInput = screen.getByDisplayValue('SUSPEND')
    expect(suspendInput).not.toBeDisabled()
    expect(suspendInput).toBeChecked()
  })

  test('allows selecting action, suspendDays, note, and submitting', async () => {
    const user = userEvent.setup()
    const spaceReport = sampleReports[0]
    const onResolve = vi.fn().mockResolvedValue(undefined)
    const onClose = vi.fn()

    render(
      <ReportDetailModal
        report={spaceReport}
        busy={false}
        onClose={onClose}
        onResolve={onResolve}
      />,
    )

    // Select HIDE_AND_SUSPEND
    const hideAndSuspendRadio = screen.getByRole('radio', { name: /대상 숨김 \+ 회원 이용 정지/ })
    await user.click(hideAndSuspendRadio)

    // Select 14 days
    const daysSelect = screen.getByLabelText('이용 정지 일수')
    await user.selectOptions(daysSelect, '14')

    // Enter note
    const noteInput = screen.getByLabelText('처리 사유 / 관리자 메모')
    await user.type(noteInput, '허위 정보 확인되어 숨김 및 14일 정지 조치함')

    // Submit
    await user.click(screen.getByRole('button', { name: '조치 확정' }))

    expect(onResolve).toHaveBeenCalledWith({
      action: 'HIDE_AND_SUSPEND',
      suspendDays: 14,
      note: '허위 정보 확인되어 숨김 및 14일 정지 조치함',
    })
  })
})

describe('DemoReports integration', () => {
  test('loads mock reports, opens detail modal and resolves pending report', async () => {
    mockApi.delay = 0
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <DemoReports />
      </MemoryRouter>,
    )

    // Wait for mock data
    await waitFor(() => {
      expect(screen.getByText('정왕 먹자골목 1층 공실')).toBeInTheDocument()
    })

    // Click first "검토 및 조치" button
    const reviewButtons = screen.getAllByRole('button', { name: '검토 및 조치' })
    await user.click(reviewButtons[0])

    // Modal opens
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /신고 상세 및 조치 #1/ })).toBeInTheDocument()

    // Choose DISMISS
    const dismissInput = screen.getByDisplayValue('DISMISS')
    await user.click(dismissInput)

    // Submit
    await user.click(screen.getByRole('button', { name: '조치 확정' }))

    // Modal should close and toast appear
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(screen.getByText('신고를 기각 처리했어요 (데모).')).toBeInTheDocument()
  })
})

describe('LiveReports integration', () => {
  test('loads reports via adminEndpoints and resolves a report', async () => {
    const user = userEvent.setup()
    const server = new FakeServer()
      .on('GET /api/v1/admin/reports', json({
        success: true,
        data: {
          content: [sampleReports[0]],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
          hasNext: false,
        },
      }))
      .on('GET /api/v1/admin/reports/1', json({
        success: true,
        data: sampleReports[0],
      }))
      .on('POST /api/v1/admin/reports/1/resolve', json({
        success: true,
        data: {
          ...sampleReports[0],
          status: 'RESOLVED',
          action: 'HIDE',
          adminNote: '숨김 처리 완료',
          resolvedAt: '2026-10-24T12:00:00',
        },
      }))
    server.install()

    const fakeSession = {
      getState: () => ({ status: 'authenticated' as const, member: { id: 1, email: 'admin@siheung.go.kr', name: 'admin_siheung', role: 'ADMIN' as const } }),
      subscribe: () => () => {},
      request: ((spec: any) => callApi({ ...spec, token: 'fake-token' })),
      login: vi.fn(),
      logout: vi.fn(),
      cancelLogin: vi.fn(),
    }

    const onInvalidate = vi.fn()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveReports onInvalidate={onInvalidate} />
        </SessionProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('정왕 먹자골목 1층 공실')).toBeInTheDocument()
    })

    // Open detail
    await user.click(screen.getByRole('button', { name: '검토 및 조치' }))

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    // Submit resolve
    await user.click(screen.getByRole('button', { name: '조치 확정' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(screen.getByText('신고 조치를 완료했어요.')).toBeInTheDocument()
    expect(onInvalidate).toHaveBeenCalledTimes(1)
  })
})

test('failed report detail never opens action dialog', async () => {
 const user = userEvent.setup()
 render(<MemoryRouter><ReportsView reports={[sampleReports[0]]} loading={false} error={null} onReload={vi.fn()} onResolveReport={vi.fn()} busyId={null} onOpenReportDetail={vi.fn().mockRejectedValue(new Error('detail failed'))} /></MemoryRouter>)
 await user.click(screen.getByRole('button', {name:'검토 및 조치'}))
 expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
 expect(screen.getByRole('alert')).toHaveTextContent('상세')
})

test('server reports page 2 and status filter remain reachable beyond 50 records', async () => {
 const user = userEvent.setup()
 const records=Array.from({length:51},(_,i)=>({...sampleReports[0],id:i+1,targetSummary:'신고'+(i+1)}))
 const server=new FakeServer().on('GET /api/v1/admin/reports',r=>json(pageOf(records,r.query)))
 server.install()
 const session={getState:()=>({status:'authenticated',member:{id:1,email:'a@b.c',name:'admin',role:'ADMIN'}}),subscribe:()=>()=>{},request:(spec:any)=>callApi({...spec,token:'fake'}),login:vi.fn(),logout:vi.fn(),cancelLogin:vi.fn()}
 render(<MemoryRouter><SessionProvider session={session as any}><LiveReports/></SessionProvider></MemoryRouter>)
 await user.click(await screen.findByRole('button',{name:'다음 페이지'}))
 expect(await screen.findByText('신고51')).toBeInTheDocument()
 expect(server.to('GET /api/v1/admin/reports')[1].query.get('page')).toBe('1')
 await user.click(screen.getByRole('tab',{name:/기각/}))
 await waitFor(()=>expect(server.to('GET /api/v1/admin/reports').at(-1)?.query.get('status')).toBe('DISMISSED'))
 expect(server.to('GET /api/v1/admin/reports').at(-1)?.query.get('page')).toBe('0')
})
