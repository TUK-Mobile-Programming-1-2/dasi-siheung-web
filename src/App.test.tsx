import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import App from './App'
import { filterQueue, FIXTURE, mockApi, validateReason } from './data'

const defaultMockDelay = mockApi.delay

beforeEach(() => {
  vi.restoreAllMocks()
  mockApi.delay = 0
  mockApi.setFailNextLoad(false)
  sessionStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  mockApi.delay = defaultMockDelay
  mockApi.setFailNextLoad(false)
  sessionStorage.clear()
})

function renderAt(path: string, demo = true) {
  sessionStorage.clear()
  if (demo) sessionStorage.setItem('dasi-admin-demo', '1')
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

test('filterQueue and validateReason', () => {
  expect(filterQueue(FIXTURE, 'all', '')).toHaveLength(12)
  expect(filterQueue(FIXTURE, '검수 대기', '')).toHaveLength(9)
  expect(filterQueue(FIXTURE, '보완 제출', '')).toHaveLength(3)
  expect(filterQueue(FIXTURE, 'all', '박OO').map((i) => i.id)).toEqual(['sp-102'])
  expect(validateReason('approve', '')).toBeNull()
  expect(validateReason('hold', ' ')).toBe('처리 사유를 입력해 주세요.')
  // 서버(SpaceReviewRequest.reason)는 최소 길이 없이 최대 1000자만 제한한다.
  expect(validateReason('request', '짧음')).toBeNull()
  expect(validateReason('request', '가'.repeat(1001))).toBe('사유는 1000자 이내로 적어 주세요.')
})

test('protected routes redirect to login; login validates locally without any network call; demo entry is explicit', async () => {
  const user = userEvent.setup()
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  renderAt('/dashboard', false)
  expect(await screen.findByRole('heading', { name: '다시, 시흥 관리자' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '로그인' }))
  expect(screen.getByText('이메일을 입력해 주세요.')).toBeInTheDocument()
  expect(screen.getByText('비밀번호를 입력해 주세요.')).toBeInTheDocument()
  expect(fetcher).not.toHaveBeenCalled()
  expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
  await user.click(screen.getByRole('button', { name: '데모로 둘러보기' }))
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument()
  expect(screen.getByText(/데모 모드 · 예시 데이터/)).toBeInTheDocument()
  expect(document.title).toBe('대시보드 · 다시시흥 관리자')
  expect(fetcher).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})

test('queue filters, search and empty state', async () => {
  const user = userEvent.setup()
  renderAt('/reviews')
  expect(await screen.findByRole('button', { name: '전체 12' })).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: /검수하기/ })).toHaveLength(12)
  await user.click(screen.getByRole('button', { name: '보완 제출 3' }))
  expect(screen.getAllByRole('link', { name: /검수하기/ })).toHaveLength(3)
  await user.type(screen.getByRole('searchbox'), '없는공간')
  expect(screen.getByText('조건에 맞는 공간이 없어요.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '필터 초기화' }))
  expect(screen.getAllByRole('link', { name: /검수하기/ })).toHaveLength(12)
})

test('load error shows retry that recovers', async () => {
  const user = userEvent.setup()
  mockApi.setFailNextLoad(true)
  renderAt('/dashboard')
  expect(await screen.findByText('검수 목록을 불러오지 못했어요.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '다시 시도' }))
  expect(await screen.findByText('검수 대기 목록')).toBeInTheDocument()
})

test('review requires reason, confirms, and removes item from queue', async () => {
  const user = userEvent.setup()
  renderAt('/dashboard')
  await user.click((await screen.findAllByRole('link', { name: '정왕역 인근 1층 코너 상가 검수하기' }))[0])
  expect(await screen.findByRole('heading', { name: '정왕역 인근 1층 코너 상가' })).toBeInTheDocument()
  expect(screen.getByText('확인 필요')).toBeInTheDocument()

  await user.click(screen.getByRole('radio', { name: /수정 요청/ }))
  await user.click(screen.getByRole('button', { name: '수정 요청' }))
  expect(screen.getByText('처리 사유를 입력해 주세요.')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()

  await user.type(screen.getByLabelText(/처리 사유/), '전용면적이 건축물대장과 달라요.')
  await user.click(screen.getByRole('button', { name: '수정 요청' }))
  const dialog = screen.getByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: '취소' }))
  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(screen.getByRole('button', { name: '수정 요청' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '수정 요청' }))
  expect(await screen.findByRole('heading', { name: '공간 검수 대기' })).toBeInTheDocument()
  expect(screen.getByText(/수정 요청 처리했어요/)).toBeInTheDocument()
  await waitFor(() => expect(screen.getByRole('button', { name: '전체 11' })).toBeInTheDocument())
  expect(screen.queryByText('정왕역 인근 1층 코너 상가')).toBeNull()
  expect(screen.getByRole('link', { name: /공간 검수.*11건/ })).toBeInTheDocument()
})

test('unknown routes show 404', async () => {
  renderAt('/nope')
  expect(await screen.findByText('페이지를 찾을 수 없어요.')).toBeInTheDocument()
})

test('unknown review ids show 404', async () => {
  renderAt('/reviews/sp-999')
  expect(await screen.findByText('페이지를 찾을 수 없어요.')).toBeInTheDocument()
})

test('confirm dialog traps focus, Esc closes, restores focus and keeps modal outside inert background', async () => {
  const user = userEvent.setup()
  const submitDecision = vi.spyOn(mockApi, 'submitDecision')
  renderAt('/reviews/sp-104')
  const opener = await screen.findByRole('button', { name: '공개 승인' })
  await user.click(opener)
  const dialog = screen.getByRole('dialog')
  const cancel = within(dialog).getByRole('button', { name: '취소' })
  const ok = within(dialog).getByRole('button', { name: '공개 승인' })
  expect(cancel).toHaveFocus()
  const inertBackground = opener.closest('[inert]')
  expect(inertBackground).not.toBeNull()
  expect(inertBackground).toHaveAttribute('inert')
  expect(inertBackground).not.toContainElement(dialog)
  expect(dialog.closest('[inert]')).toBeNull()
  await user.tab()
  expect(ok).toHaveFocus()
  await user.tab()
  expect(cancel).toHaveFocus()
  await user.tab({ shift: true })
  expect(ok).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(opener).toHaveFocus()
  expect(inertBackground).not.toHaveAttribute('inert')
  expect(submitDecision).not.toHaveBeenCalled()
})

test('confirmation disables submission immediately and submits only once while pending', async () => {
  const user = userEvent.setup()
  let complete!: () => void
  const pending = new Promise<void>((resolve) => { complete = resolve })
  const submitDecision = vi.spyOn(mockApi, 'submitDecision').mockReturnValue(pending)
  renderAt('/reviews/sp-104')
  await user.click(await screen.findByRole('button', { name: '공개 승인' }))
  const dialog = screen.getByRole('dialog')
  const confirmButton = within(dialog).getByRole('button', { name: '공개 승인' })

  await user.click(confirmButton)
  expect(confirmButton).toBeDisabled()
  expect(confirmButton).toHaveAccessibleName('처리 중…')
  expect(within(dialog).getByRole('button', { name: '취소' })).toBeDisabled()
  expect(submitDecision).toHaveBeenCalledExactlyOnceWith('sp-104', 'approve', '')

  await user.dblClick(confirmButton)
  expect(submitDecision).toHaveBeenCalledTimes(1)
  await act(async () => { complete(); await pending })
  expect(await screen.findByRole('heading', { name: '공간 검수 대기' })).toBeInTheDocument()
  expect(submitDecision).toHaveBeenCalledTimes(1)
})

test('nav links keep Korean names with counts; approval updates public KPI', async () => {
  const user = userEvent.setup()
  renderAt('/reviews/sp-104')
  for (const n of ['대시보드', '공간 검수 12건', '공간 등록 현황', '신고 센터 3건', '회원 관리'])
    expect(await screen.findByRole('link', { name: n })).toHaveAttribute('title', n)
  await user.click(await screen.findByRole('button', { name: '공개 승인' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공개 승인' }))
  await screen.findByRole('heading', { name: '공간 검수 대기' })
  await user.click(screen.getByRole('link', { name: '대시보드' }))
  expect(await screen.findByText('49')).toBeInTheDocument()
  expect(screen.getByText('예시 48 + 데모 승인 1건')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '공간 검수 11건' })).toBeInTheDocument()
})

test('login copy does not claim enforced lockout or an automatic demo fallback', () => {
  renderAt('/login', false)
  expect(screen.getByText(/로그인에 실패해도 자동으로 데모로 바뀌지 않아요/)).toBeInTheDocument()
  expect(screen.queryByText('비밀번호를 5번 틀리면 10분 동안 로그인할 수 없어요.', { exact: false })).toBeNull()
})


test('demo entry returns to the protected review URL originally requested', async () => {
  const user = userEvent.setup()
  renderAt('/reviews/sp-104?source=queue#details', false)
  await user.click(await screen.findByRole('button', { name: '데모로 둘러보기' }))
  expect(await screen.findByRole('heading', { name: FIXTURE.find((item) => item.id === 'sp-104')!.name })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '공개 승인' })).toBeInTheDocument()
})

test('login inputs describe only existing validation messages', async () => {
  const user = userEvent.setup()
  renderAt('/login', false)
  const id = screen.getByLabelText('이메일')
  const password = screen.getByLabelText('비밀번호')
  expect(id).not.toHaveAttribute('aria-describedby')
  expect(password).not.toHaveAttribute('aria-describedby')
  await user.click(screen.getByRole('button', { name: '로그인' }))
  expect(id).toHaveAccessibleDescription('이메일을 입력해 주세요.')
  expect(password).toHaveAccessibleDescription('비밀번호를 입력해 주세요.')
})

test('review ID changes reset transient state and restore only the matching saved draft', async () => {
  const user = userEvent.setup()
  let navigate!: ReturnType<typeof useNavigate>
  function NavigationProbe() {
    navigate = useNavigate()
    return null
  }
  sessionStorage.setItem('dasi-admin-demo', '1')
  render(<MemoryRouter initialEntries={['/reviews/sp-104']}><NavigationProbe /><App /></MemoryRouter>)
  await user.click(await screen.findByRole('radio', { name: /수정 요청/ }))
  const reason = screen.getByLabelText(/처리 사유/)
  expect(reason).not.toHaveAttribute('aria-describedby')
  expect(reason).toHaveAttribute('maxlength', '1000')
  await user.click(screen.getByRole('button', { name: '수정 요청' }))
  expect(reason).toHaveAccessibleDescription('처리 사유를 입력해 주세요.')
  await user.type(reason, '이 공간에만 저장할 수정 요청 사유입니다.')
  expect(reason).not.toHaveAttribute('aria-describedby')
  await user.click(screen.getByRole('button', { name: '임시 저장' }))
  await user.click(screen.getByRole('button', { name: '수정 요청' }))
  expect(screen.getByRole('dialog')).toBeInTheDocument()

  await act(async () => navigate('/reviews/sp-105'))
  expect(await screen.findByRole('heading', { name: FIXTURE.find((item) => item.id === 'sp-105')!.name })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('radio', { name: /공개 승인/ })).toBeChecked()
  await user.click(screen.getByRole('radio', { name: /수정 요청/ }))
  expect(screen.getByLabelText(/처리 사유/)).toHaveValue('')
  expect(screen.getByLabelText(/처리 사유/)).not.toHaveAttribute('aria-describedby')

  await act(async () => navigate('/reviews/sp-104'))
  expect(screen.getByRole('radio', { name: /수정 요청/ })).toBeChecked()
  expect(screen.getByLabelText(/처리 사유/)).toHaveValue('이 공간에만 저장할 수정 요청 사유입니다.')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
