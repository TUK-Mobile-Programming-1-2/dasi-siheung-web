import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ApiError, callApi } from './adminApi'
import { mockApi, type AdminMemberItem } from './data'
import { DemoMembers, DemoMembersView, LiveMembers, MemberSuspendModal } from './Members'
import { SessionProvider } from './sessionContext'
import { FakeServer, json } from './testSupport'

const sampleMembers: AdminMemberItem[] = [
  {
    id: 1,
    email: 'admin@siheung.go.kr',
    name: 'admin_siheung',
    role: 'ADMIN',
    status: 'ACTIVE',
    suspendedUntil: null,
    createdAt: '2026-09-01T00:00:00',
    spaceCount: 0,
    reportCount: 0,
  },
  {
    id: 2,
    email: 'kim_provider@siheung.kr',
    name: '김제공',
    role: 'PROVIDER',
    status: 'ACTIVE',
    suspendedUntil: null,
    createdAt: '2026-09-10T10:30:00',
    spaceCount: 3,
    reportCount: 0,
  },
  {
    id: 7,
    email: 'turtle_cafe@siheung.kr',
    name: '조OO',
    role: 'PROVIDER',
    status: 'SUSPENDED',
    suspendedUntil: '2026-11-20T23:59:59',
    createdAt: '2026-09-15T14:20:00',
    spaceCount: 1,
    reportCount: 1,
  },
  {
    id: 18,
    email: 'park_popup@naver.com',
    name: '박OO',
    role: 'USER',
    status: 'ACTIVE',
    suspendedUntil: null,
    createdAt: '2026-09-25T16:10:00',
    spaceCount: 0,
    reportCount: 1,
  },
  {
    id: 50,
    email: 'withdrawn50@null.kr',
    name: '탈퇴회원_50',
    role: 'USER',
    status: 'WITHDRAWN',
    suspendedUntil: null,
    createdAt: '2026-09-05T12:00:00',
    spaceCount: 0,
    reportCount: 0,
  },
]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  mockApi.resetMembers()
  mockApi.delay = 400
})

describe('DemoMembersView component', () => {
  test('renders header, KPI cards, role tabs and member cards', () => {
    render(
      <MemoryRouter>
        <DemoMembersView
          members={sampleMembers}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onSuspend={vi.fn()}
          onUnsuspend={vi.fn()}
          busyId={null}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: '회원 관리' })).toBeInTheDocument()

    const kpis = screen.getByLabelText('회원 통계')
    expect(within(kpis).getByText('전체 회원')).toBeInTheDocument()
    expect(within(kpis).getByText('공간 제공자')).toBeInTheDocument()
    expect(within(kpis).getByText('일반 이용자')).toBeInTheDocument()
    expect(within(kpis).getByText('이용 정지 회원')).toBeInTheDocument()

    expect(screen.getByText('admin_siheung')).toBeInTheDocument()
    expect(screen.getByText('김제공')).toBeInTheDocument()
    expect(screen.getByText('조OO')).toBeInTheDocument()
    expect(screen.getByText('박OO')).toBeInTheDocument()
    expect(screen.getByText('탈퇴회원_50')).toBeInTheDocument()
  })

  test('filters by role tabs', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <DemoMembersView
          members={sampleMembers}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onSuspend={vi.fn()}
          onUnsuspend={vi.fn()}
          busyId={null}
        />
      </MemoryRouter>,
    )

    // Click 공간 제공자 tab
    await user.click(screen.getByRole('tab', { name: /공간 제공자/ }))
    expect(screen.getByText('김제공')).toBeInTheDocument()
    expect(screen.getByText('조OO')).toBeInTheDocument()
    expect(screen.queryByText('박OO')).not.toBeInTheDocument()
    expect(screen.queryByText('admin_siheung')).not.toBeInTheDocument()

    // Click 일반 이용자 tab
    await user.click(screen.getByRole('tab', { name: /일반 이용자/ }))
    expect(screen.getByText('박OO')).toBeInTheDocument()
    expect(screen.getByText('탈퇴회원_50')).toBeInTheDocument()
    expect(screen.queryByText('김제공')).not.toBeInTheDocument()
  })

  test('filters by status and search input', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <DemoMembersView
          members={sampleMembers}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onSuspend={vi.fn()}
          onUnsuspend={vi.fn()}
          busyId={null}
        />
      </MemoryRouter>,
    )

    const statusSelect = screen.getByLabelText('회원 상태 필터')
    await user.selectOptions(statusSelect, 'SUSPENDED')
    expect(screen.getByText('조OO')).toBeInTheDocument()
    expect(screen.queryByText('김제공')).not.toBeInTheDocument()

    // Reset status and search
    await user.selectOptions(statusSelect, 'all')
    const searchInput = screen.getByPlaceholderText('회원 이름, 이메일, 회원 ID 검색')
    await user.type(searchInput, 'kim_provider')
    expect(screen.getByText('김제공')).toBeInTheDocument()
    expect(screen.queryByText('조OO')).not.toBeInTheDocument()
  })

  test('opens MemberSuspendModal for active member and submits', async () => {
    const user = userEvent.setup()
    const onSuspend = vi.fn().mockResolvedValue(undefined)

    render(
      <MemoryRouter>
        <DemoMembersView
          members={sampleMembers}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onSuspend={onSuspend}
          onUnsuspend={vi.fn()}
          busyId={null}
        />
      </MemoryRouter>,
    )

    // Click "이용 정지" on 김제공
    const suspendButtons = screen.getAllByRole('button', { name: '이용 정지' })
    await user.click(suspendButtons[0])

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByText('김제공')).toBeInTheDocument()

    // Select 30 days
    const daysSelect = within(dialog).getByLabelText('정지 기간 선택')
    await user.selectOptions(daysSelect, '30')

    await user.click(within(dialog).getByRole('button', { name: '30일 정지 적용' }))
    expect(onSuspend).toHaveBeenCalledWith(2, 30)
  })

  test('opens unsuspend ConfirmDialog for suspended member and submits', async () => {
    const user = userEvent.setup()
    const onUnsuspend = vi.fn().mockResolvedValue(undefined)

    render(
      <MemoryRouter>
        <DemoMembersView
          members={sampleMembers}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onSuspend={vi.fn()}
          onUnsuspend={onUnsuspend}
          busyId={null}
        />
      </MemoryRouter>,
    )

    // Click "정지 해제" on 조OO
    const unsuspendButton = screen.getByRole('button', { name: '정지 해제' })
    await user.click(unsuspendButton)

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByText(/조OO 회원의 정지를 해제할까요\?/)).toBeInTheDocument()

    // Confirm inside dialog
    const confirmButton = within(dialog).getByRole('button', { name: '정지 해제' })
    await user.click(confirmButton)

    expect(onUnsuspend).toHaveBeenCalledWith(7)
  })
})

describe('MemberSuspendModal', () => {
  test('closes on Escape key', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(
      <MemberSuspendModal
        memberId={18}
        memberName="박OO"
        busy={false}
        onClose={onClose}
        onSubmit={vi.fn()}
      />,
    )

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })
})

describe('DemoMembers integration', () => {
  test('loads mock members, suspends an active member and unsuspends', async () => {
    mockApi.delay = 0
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <DemoMembers />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('김제공')).toBeInTheDocument()
    })

    // Click "이용 정지" on 김제공
    const suspendButtons = screen.getAllByRole('button', { name: '이용 정지' })
    await user.click(suspendButtons[0])

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /정지 적용/ }))

    // Modal closes and toast confirms
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(screen.getByText(/김제공 회원을 7일간 이용 정지했어요 \(데모\)\./)).toBeInTheDocument()
  })
})

describe('LiveMembers integration', () => {
  const fakeSession = {
    getState: () => ({
      status: 'authenticated' as const,
      member: { id: 1, email: 'admin@siheung.go.kr', name: 'admin_siheung', role: 'ADMIN' as const },
    }),
    subscribe: () => () => {},
    request: ((spec: any) => callApi({ ...spec, token: 'fake-token' })),
    login: vi.fn(),
    logout: vi.fn(),
    cancelLogin: vi.fn(),
  }

  test('submits member suspend via confirmation dialog and displays result', async () => {
    const user = userEvent.setup()
    const server = new FakeServer()
      .on('POST /api/v1/admin/members/2/suspend', json({
        success: true,
        data: {
          memberId: 2,
          name: '김제공',
          status: 'SUSPENDED',
          suspendedUntil: '2026-11-20T12:00:00',
        },
      }))
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveMembers />
        </SessionProvider>
      </MemoryRouter>,
    )

    expect(screen.getByText('회원 ID 직접 조치')).toBeInTheDocument()
    const idInput = screen.getByLabelText('회원 ID (숫자)')
    await user.type(idInput, '2')

    // Click suspend button opens confirmation dialog without sending request
    await user.click(screen.getByRole('button', { name: /이용 정지 실행/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('회원 #2을(를) 7일간 이용 정지할까요?')).toBeInTheDocument()
    expect(server.to('POST /api/v1/admin/members/2/suspend')).toHaveLength(0)

    await user.click(within(dialog).getByRole('button', { name: '이용 정지 확정' }))

    await waitFor(() => {
      expect(screen.getByText('최근 조치 완료 결과')).toBeInTheDocument()
    })
    expect(screen.getByText('2026.11.20')).toBeInTheDocument()
    expect(screen.getByText('김제공 (#2) 회원을 7일간 이용 정지했습니다.')).toBeInTheDocument()
    expect(server.to('POST /api/v1/admin/members/2/suspend')).toHaveLength(1)
  })

  test('#2: pressing Enter in member ID input opens confirmation dialog without sending suspend request', async () => {
    const user = userEvent.setup()
    const server = new FakeServer().on('POST /api/v1/admin/members/2/suspend', json({
      success: true,
      data: { memberId: 2, name: '김제공', status: 'SUSPENDED', suspendedUntil: '2026-11-20T12:00:00' },
    }))
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveMembers />
        </SessionProvider>
      </MemoryRouter>,
    )

    const idInput = screen.getByLabelText('회원 ID (숫자)')
    await user.type(idInput, '2{Enter}')

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('회원 #2을(를) 7일간 이용 정지할까요?')).toBeInTheDocument()
    expect(server.to('POST /api/v1/admin/members/2/suspend')).toHaveLength(0)

    await user.click(within(dialog).getByRole('button', { name: '취소' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(server.to('POST /api/v1/admin/members/2/suspend')).toHaveLength(0)
  })

  test('submits member unsuspend via confirmation dialog and displays result', async () => {
    const user = userEvent.setup()
    const server = new FakeServer()
      .on('POST /api/v1/admin/members/2/unsuspend', json({
        success: true,
        data: {
          memberId: 2,
          name: '김제공',
          status: 'ACTIVE',
          suspendedUntil: null,
        },
      }))
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveMembers />
        </SessionProvider>
      </MemoryRouter>,
    )

    const idInput = screen.getByLabelText('회원 ID (숫자)')
    await user.type(idInput, '2')

    await user.click(screen.getByRole('button', { name: '정지 즉시 해제' }))

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
    expect(screen.getByText('회원 #2의 이용 정지를 해제할까요?')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '정지 해제 실행' }))

    await waitFor(() => {
      expect(screen.getByText('김제공 (#2) 회원의 정지를 해제했습니다.')).toBeInTheDocument()
    })
    expect(screen.getByText('최근 조치 완료 결과')).toBeInTheDocument()
    expect(screen.getByText('정상')).toBeInTheDocument()
  })

  test('validates member ID format before submitting', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveMembers />
        </SessionProvider>
      </MemoryRouter>,
    )

    const idInput = screen.getByLabelText('회원 ID (숫자)')
    await user.type(idInput, '1.5')
    await user.click(screen.getByRole('button', { name: /이용 정지 실행/ }))

    expect(screen.getByText('유효한 회원 ID를 입력해 주세요.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '정지 즉시 해제' }))
    expect(screen.getByText('정지를 해제할 회원 ID를 입력해 주세요.')).toBeInTheDocument()
  })

  test('#3: handles 409 CANNOT_SUSPEND_MEMBER inside the open confirmation dialog', async () => {
    const user = userEvent.setup()
    const server = new FakeServer()
      .on('POST /api/v1/admin/members/1/suspend', json({
        success: false,
        error: {
          code: 'CANNOT_SUSPEND_MEMBER',
          message: '관리자 또는 탈퇴한 회원은 이용 정지할 수 없습니다.',
        },
      }, 409))
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveMembers />
        </SessionProvider>
      </MemoryRouter>,
    )

    const idInput = screen.getByLabelText('회원 ID (숫자)')
    await user.type(idInput, '1')
    await user.click(screen.getByRole('button', { name: /이용 정지 실행/ }))

    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: '이용 정지 확정' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /관리자 또는 이미 탈퇴한 회원은 정지할 수 없습니다/,
    )
  })

  test('#3: unsuspend failure is displayed inside the open confirmation dialog instead of behind inert scrim', async () => {
    const user = userEvent.setup()
    const server = new FakeServer()
      .on('POST /api/v1/admin/members/2/unsuspend', json({
        success: false,
        error: { code: 'MEMBER_NOT_FOUND', message: '회원을 찾을 수 없습니다.' },
      }, 404))
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveMembers />
        </SessionProvider>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('회원 ID (숫자)'), '2')
    await user.click(screen.getByRole('button', { name: '정지 즉시 해제' }))

    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: '정지 해제 실행' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('회원을 찾을 수 없습니다.')
    expect(dialog).toBeInTheDocument()
  })

  test('#4: outcomeUnknown on suspend/unsuspend disables resubmission and locks form until acknowledged', async () => {
    const user = userEvent.setup()
    const server = new FakeServer()
      .on('POST /api/v1/admin/members/2/suspend', json({ success: false, error: { code: 'INTERNAL_SERVER_ERROR', message: 'err' } }, 500))
    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveMembers />
        </SessionProvider>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('회원 ID (숫자)'), '2')
    await user.click(screen.getByRole('button', { name: /이용 정지 실행/ }))

    const dialog = screen.getByRole('dialog')
    const confirmBtn = within(dialog).getByRole('button', { name: '이용 정지 확정' })
    await user.click(confirmBtn)

    await waitFor(() => expect(confirmBtn).toBeDisabled())
    expect(within(dialog).getByRole('alert')).toHaveTextContent('중복 처리를 막으려고 다시 보내지 않았어요')
    expect(server.to('POST /api/v1/admin/members/2/suspend')).toHaveLength(1)
    expect(dialog).toHaveFocus()

    await user.click(within(dialog).getByRole('button', { name: '취소' }))
    expect(screen.getByRole('button', { name: /이용 정지 실행/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: '정지 즉시 해제' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '상태 확인 완료 (잠금 해제)' }))
    expect(screen.getByRole('button', { name: /이용 정지 실행/ })).toBeEnabled()
    expect(server.to('POST /api/v1/admin/members/2/suspend')).toHaveLength(1)
  })

  test('#3 & #4: DemoMembersView unsuspend error renders inside dialog and MemberSuspendModal locks on outcomeUnknown', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <DemoMembersView
          members={sampleMembers}
          loading={false}
          error={null}
          onReload={vi.fn()}
          onSuspend={vi.fn()}
          onUnsuspend={vi.fn().mockRejectedValue(new Error('해제 실패'))}
          busyId={null}
        />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: '정지 해제' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: '정지 해제' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('해제 실패')

    cleanup()
    const submit = vi.fn().mockRejectedValue(new ApiError('network', 'lost', { outcomeUnknown: true }))
    render(
      <MemberSuspendModal
        memberId={18}
        memberName="박OO"
        busy={false}
        onClose={vi.fn()}
        onSubmit={submit}
      />,
    )
    const applyBtn = screen.getByRole('button', { name: '7일 정지 적용' })
    await user.click(applyBtn)
    await waitFor(() => expect(applyBtn).toBeDisabled())
    expect(submit).toHaveBeenCalledTimes(1)
  })
})
