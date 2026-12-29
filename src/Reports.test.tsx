import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { callApi, type ReportItem } from './adminApi'
import { mockApi } from './data'
import { LiveContext, type LiveCtx } from './Live'
import { DemoReports, LiveReports, ReportDetailModal, ReportsView } from './Reports'
import { SessionProvider } from './sessionContext'
import { deferred, FakeServer, json, pageOf } from './testSupport'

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

    const invalidate = vi.fn()
    const liveCtx = { invalidate } as unknown as LiveCtx

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveContext.Provider value={liveCtx}>
            <LiveReports />
          </LiveContext.Provider>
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
    expect(invalidate).toHaveBeenCalledTimes(1)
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

describe('safety and contract regressions (#1, #4, #5, #9, #10)', () => {
  const fakeSession = {
    getState: () => ({ status: 'authenticated' as const, member: { id: 1, email: 'a@b.c', name: 'admin', role: 'ADMIN' as const } }),
    subscribe: () => () => {},
    request: (spec: any) => callApi({ ...spec, token: 'fake' }),
    login: vi.fn(),
    logout: vi.fn(),
    cancelLogin: vi.fn(),
  }

  const deletedTargetReport: ReportItem = {
    ...sampleReports[1],
    id: 91,
    targetSummary: null,
    targetVisible: false,
    ownerId: null,
    ownerName: null,
    ownerStatus: null,
    detail: null,
  }

  const emptyDetailReport: ReportItem = {
    ...sampleReports[0],
    id: 92,
    targetSummary: '상세 비어 있는 공간',
    detail: null,
  }

  test('#1: mixed report list with null detail and deleted target loads, renders fallbacks, and searches safely', async () => {
    const user = userEvent.setup()
    const server = new FakeServer().on(
      'GET /api/v1/admin/reports',
      json({
        success: true,
        data: {
          content: [sampleReports[0], emptyDetailReport, deletedTargetReport],
          page: 0,
          size: 50,
          totalElements: 3,
          totalPages: 1,
          hasNext: false,
        },
      }),
    )
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveReports />
        </SessionProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('정왕 먹자골목 1층 공실')).toBeInTheDocument()
    expect(screen.getAllByText('삭제된 대상').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('내용 없음')).toHaveLength(2)

    const searchInput = screen.getByPlaceholderText('신고 내용, 대상 또는 작성자·신고자 검색')
    await user.type(searchInput, '삭제된 대상')
    expect(screen.getByText('#45 · 삭제됨')).toBeInTheDocument()
    expect(screen.queryByText('정왕 먹자골목 1층 공실')).not.toBeInTheDocument()
  })

  test('#1: deleted target report restricts resolution options to DISMISS only', async () => {
    const user = userEvent.setup()
    const onResolve = vi.fn().mockResolvedValue(undefined)

    render(
      <ReportDetailModal
        report={deletedTargetReport}
        busy={false}
        onClose={vi.fn()}
        onResolve={onResolve}
      />,
    )

    expect(screen.getAllByText('삭제된 대상').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('내용 없음')).toBeInTheDocument()
    expect(screen.getByDisplayValue('DISMISS')).toBeChecked()
    expect(screen.getByDisplayValue('DISMISS')).toBeEnabled()
    expect(screen.getByDisplayValue('HIDE')).toBeDisabled()
    expect(screen.getByDisplayValue('SUSPEND')).toBeDisabled()
    expect(screen.getByDisplayValue('HIDE_AND_SUSPEND')).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '조치 확정' }))
    expect(onResolve).toHaveBeenCalledWith({ action: 'DISMISS', suspendDays: undefined, note: undefined })
  })

  test('#5: admin note field warns that hiding a space may expose the memo to the provider', () => {
    render(
      <ReportDetailModal
        report={sampleReports[0]}
        busy={false}
        onClose={vi.fn()}
        onResolve={vi.fn()}
      />,
    )

    const noteInput = screen.getByLabelText('처리 사유 / 관리자 메모')
    expect(noteInput).toHaveAccessibleDescription(/공간 제공자에게 보일 수 있어요/)
    expect(screen.getByText(/내부 참고 내용이나 신고자 정보는 적지 마세요/)).toBeInTheDocument()
  })

  test('#4: outcomeUnknown on report resolve blocks resubmission in modal and locks view until reloaded', async () => {
    const user = userEvent.setup()
    const server = new FakeServer()
      .on('GET /api/v1/admin/reports', json({
        success: true,
        data: { content: [sampleReports[0]], page: 0, size: 50, totalElements: 1, totalPages: 1, hasNext: false },
      }))
      .on('GET /api/v1/admin/reports/1', json({ success: true, data: sampleReports[0] }))
      .on('POST /api/v1/admin/reports/1/resolve', json({ success: false, error: { code: 'INTERNAL_SERVER_ERROR', message: 'boom' } }, 500))
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveReports />
        </SessionProvider>
      </MemoryRouter>,
    )

    await user.click(await screen.findByRole('button', { name: '검토 및 조치' }))
    const dialog = await screen.findByRole('dialog')
    const submitBtn = within(dialog).getByRole('button', { name: '조치 확정' })
    await user.click(submitBtn)

    await waitFor(() => expect(submitBtn).toBeDisabled())
    expect(within(dialog).getByRole('alert')).toHaveTextContent('중복 처리를 막으려고 다시 보내지 않았어요')
    expect(server.to('POST /api/v1/admin/reports/1/resolve')).toHaveLength(1)
    expect(dialog).toHaveFocus()

    await user.click(within(dialog).getByRole('button', { name: '취소' }))
    expect(screen.getByRole('button', { name: '검토 및 조치' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '목록 새로고침' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '목록 새로고침' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '검토 및 조치' })).toBeEnabled())
    expect(server.to('POST /api/v1/admin/reports/1/resolve')).toHaveLength(1)
  })

  test('#9: late retry response is aborted and never overwrites a newly selected tab', async () => {
    const user = userEvent.setup()
    const slowRetry = deferred<Response>()
    let pendingAttempts = 0
    const server = new FakeServer().on('GET /api/v1/admin/reports', (req) => {
      const status = req.query.get('status')
      if (status === 'PENDING') {
        pendingAttempts++
        if (pendingAttempts === 1) throw new TypeError('offline')
        return slowRetry.promise
      }
      return json({
        success: true,
        data: { content: [sampleReports[4]], page: 0, size: 50, totalElements: 1, totalPages: 1, hasNext: false },
      })
    })
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveReports />
        </SessionProvider>
      </MemoryRouter>,
    )

    await user.click(await screen.findByRole('button', { name: '다시 시도' }))
    const retryCall = server.to('GET /api/v1/admin/reports')[1]
    expect(retryCall.query.get('status')).toBe('PENDING')

    // Switch tab while retry is still in flight
    await user.click(screen.getByRole('tab', { name: /기각/ }))
    expect(await screen.findByText('정왕역 스터디룸 후기 댓글')).toBeInTheDocument()
    expect(retryCall.signal?.aborted).toBe(true)

    // Late retry resolves after tab switch
    await act(async () => {
      slowRetry.resolve(json({
        success: true,
        data: { content: [sampleReports[0]], page: 0, size: 50, totalElements: 1, totalPages: 1, hasNext: false },
      }))
      await Promise.resolve()
    })

    expect(screen.getByText('정왕역 스터디룸 후기 댓글')).toBeInTheDocument()
    expect(screen.queryByText('정왕 먹자골목 1층 공실')).not.toBeInTheDocument()
  })

  test('#10: closing report detail restores keyboard focus to the exact trigger button after async detail fetch', async () => {
    const user = userEvent.setup()
    const detailGate = deferred<ReportItem>()
    const onOpenReportDetail = vi.fn().mockReturnValue(detailGate.promise)

    render(
      <MemoryRouter>
        <ReportsView
          reports={[sampleReports[0], sampleReports[1]]}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onResolveReport={vi.fn()}
          busyId={null}
          onOpenReportDetail={onOpenReportDetail}
        />
      </MemoryRouter>,
    )

    const buttons = screen.getAllByRole('button', { name: '검토 및 조치' })
    const secondButton = buttons[1]
    await user.click(secondButton)
    expect(secondButton).toHaveFocus()

    await act(async () => {
      detailGate.resolve(sampleReports[1])
      await detailGate.promise
    })

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(secondButton).toHaveFocus()
  })
})
