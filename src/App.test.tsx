import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { filterQueue, FIXTURE, mockApi, validateReason } from './data'

mockApi.delay = 0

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
  expect(validateReason('request', '짧음')).toBe('사유를 10자 이상 적어 주세요.')
  expect(validateReason('request', '면적이 건축물대장과 달라요 확인 필요')).toBeNull()
})

test('protected routes redirect to login; login validates and never authenticates', async () => {
  const user = userEvent.setup()
  renderAt('/dashboard', false)
  expect(await screen.findByRole('heading', { name: '다시, 시흥 관리자' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '로그인' }))
  expect(screen.getByText('아이디를 입력해 주세요.')).toBeInTheDocument()
  expect(screen.getByText('비밀번호를 입력해 주세요.')).toBeInTheDocument()
  await user.type(screen.getByLabelText('아이디'), 'admin_siheung')
  await user.type(screen.getByLabelText('비밀번호'), 'whatever')
  await user.click(screen.getByRole('button', { name: '로그인' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('인증 서버가 아직 연결되지 않았어요')
  expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
  await user.click(screen.getByRole('button', { name: '데모로 둘러보기' }))
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument()
  expect(document.title).toBe('대시보드 · 다시시흥 관리자')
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

test('unknown routes and unknown review ids show 404', async () => {
  renderAt('/nope')
  expect(screen.getByText('페이지를 찾을 수 없어요.')).toBeInTheDocument()
  renderAt('/reviews/sp-999')
  expect(await screen.findAllByText('페이지를 찾을 수 없어요.')).not.toHaveLength(0)
})

test('confirm dialog traps focus, Esc closes, focus returns to opener, background inert, no double submit', async () => {
  const user = userEvent.setup()
  const spy = vi.spyOn(mockApi, 'submitDecision')
  renderAt('/reviews/sp-104')
  const opener = await screen.findByRole('button', { name: '공개 승인' })
  await user.click(opener)
  const dialog = screen.getByRole('dialog')
  const [cancel, ok] = within(dialog).getAllByRole('button')
  expect(cancel).toHaveFocus()
  expect(document.body.firstElementChild).toHaveAttribute('inert')
  await user.tab()
  expect(ok).toHaveFocus()
  await user.tab()
  expect(cancel).toHaveFocus()
  await user.tab({ shift: true })
  expect(ok).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(opener).toHaveFocus()
  expect(document.body.firstElementChild).not.toHaveAttribute('inert')
  expect(spy).not.toHaveBeenCalled()

  mockApi.delay = 50
  await user.click(opener)
  const confirmBtn = within(screen.getByRole('dialog')).getAllByRole('button')[1]
  await user.dblClick(confirmBtn)
  expect(await screen.findByRole('heading', { name: '공간 검수 대기' })).toBeInTheDocument()
  expect(spy).toHaveBeenCalledTimes(1)
  mockApi.delay = 0
  spy.mockRestore()
})

test('nav links keep Korean names with counts; approval updates public KPI', async () => {
  const user = userEvent.setup()
  renderAt('/reviews/sp-104')
  for (const n of ['대시보드', '공간 검수 12건', '공간 등록 현황', '신고 센터 3건', '회원 관리'])
    expect(await screen.findByRole('link', { name: n })).toHaveAttribute('title', n)
  await user.click(await screen.findByRole('button', { name: '공개 승인' }))
  await user.click(within(screen.getByRole('dialog')).getAllByRole('button')[1])
  await screen.findByRole('heading', { name: '공간 검수 대기' })
  await user.click(screen.getByRole('link', { name: '대시보드' }))
  expect(await screen.findByText('49')).toBeInTheDocument()
  expect(screen.getByText('예시 48 + 데모 승인 1건')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '공간 검수 11건' })).toBeInTheDocument()
})

test('login copy does not claim enforced lockout', () => {
  renderAt('/login', false)
  expect(screen.getByText(/인증 연동 후 적용될 예정이며 이 데모에는 없어요/)).toBeInTheDocument()
  expect(screen.queryByText('비밀번호를 5번 틀리면 10분 동안 로그인할 수 없어요.', { exact: false })).toBeNull()
})
