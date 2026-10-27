import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { ServerConnection } from './ServerConnection'

const payload = { success: true, data: { status: 'OK', serverTime: '2026-10-27T21:15:42+09:00' } }
afterEach(() => vi.unstubAllGlobals())

test('starts idle, checks explicitly, announces response and never grants demo/admin access', async () => {
  sessionStorage.clear()
  const user = userEvent.setup()
  let complete!: (value: Response) => void
  const fetcher = vi.fn(() => new Promise<Response>((resolve) => { complete = resolve }))
  vi.stubGlobal('fetch', fetcher)
  render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
  expect(fetcher).not.toHaveBeenCalled()
  await user.type(screen.getByLabelText('아이디'), 'some_admin')
  await user.type(screen.getByLabelText('비밀번호'), 'not-transmitted')
  await user.click(screen.getByRole('button', { name: '서버 연결 확인' }))
  expect(screen.getByRole('button', { name: '연결 확인 중…' })).toBeDisabled()
  complete(new Response(JSON.stringify(payload)))
  expect(await screen.findByText('서버 연결 정상 · OK')).toBeInTheDocument()
  expect(screen.getByText(/연결 확인에 성공해도 실제 관리자 로그인은/)).toBeInTheDocument()
  expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
  expect(JSON.stringify(fetcher.mock.calls)).not.toContain('not-transmitted')
  expect(JSON.stringify(fetcher.mock.calls)).not.toContain('some_admin')
  expect(screen.getByRole('heading', { name: '다시, 시흥 관리자' })).toBeInTheDocument()
})

test('failed connection can be retried successfully', async () => {
  const user = userEvent.setup()
  const fetcher = vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(new Response(JSON.stringify(payload)))
  vi.stubGlobal('fetch', fetcher)
  render(<ServerConnection />)
  await user.click(screen.getByRole('button', { name: '서버 연결 확인' }))
  expect(await screen.findByText(/네트워크 또는 서버의 CORS/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '다시 연결 확인' }))
  expect(await screen.findByText('서버 연결 정상 · OK')).toBeInTheDocument()
  expect(fetcher).toHaveBeenCalledTimes(2)
})

test('unmount cancels the in-flight request', async () => {
  const user = userEvent.setup()
  let signal: AbortSignal | undefined
  vi.stubGlobal('fetch', vi.fn((_url, init: RequestInit) => new Promise((_resolve, reject) => {
    signal = init.signal as AbortSignal
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  })))
  const view = render(<ServerConnection />)
  await user.click(screen.getByRole('button', { name: '서버 연결 확인' }))
  view.unmount()
  expect(signal?.aborted).toBe(true)
})
