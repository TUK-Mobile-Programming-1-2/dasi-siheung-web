import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { ServerConnection } from './ServerConnection'
import { pingUrl } from './systemApi'

const payload = { success: true, data: { status: 'OK', serverTime: '2026-10-27T21:15:42+09:00' } }
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

test('starts idle, checks explicitly, announces response and never grants demo/admin access', async () => {
  const user = userEvent.setup()
  let complete!: (value: Response) => void
  const fetcher = vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => { complete = resolve }))
  vi.stubGlobal('fetch', fetcher)
  render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>)
  expect(fetcher).not.toHaveBeenCalled()
  await user.type(screen.getByLabelText('이메일'), 'some_admin@example.test')
  await user.type(screen.getByLabelText('비밀번호'), 'not-transmitted')
  await user.click(screen.getByRole('button', { name: '서버 연결 확인' }))
  expect(screen.getByRole('button', { name: '연결 확인 중…' })).toBeDisabled()
  complete(new Response(JSON.stringify(payload)))
  expect(await screen.findByText('서버 연결 정상 · OK')).toBeInTheDocument()
  expect(screen.getByText(/연결 확인에 성공해도 로그인되거나 관리자 권한이 확인되지는/)).toBeInTheDocument()
  expect(sessionStorage.getItem('dasi-admin-demo')).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(1)
  const [url, request] = fetcher.mock.calls[0]
  expect(url).toBe(pingUrl())
  expect(request?.method).toBe('GET')
  expect(request?.body).toBeUndefined()
  expect(request?.credentials).toBe('omit')
  expect(request?.headers).toEqual({ Accept: 'application/json' })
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


test('repeated clicks keep one request in flight and expose the busy state', async () => {
  const user = userEvent.setup()
  let complete!: (value: Response) => void
  const fetcher = vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => { complete = resolve }))
  vi.stubGlobal('fetch', fetcher)
  render(<ServerConnection />)
  const button = screen.getByRole('button', { name: '서버 연결 확인' })

  await user.click(button)
  expect(button).toBeDisabled()
  expect(button).toHaveAttribute('aria-busy', 'true')
  expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
  await user.dblClick(button)
  expect(fetcher).toHaveBeenCalledTimes(1)

  complete(new Response(JSON.stringify(payload)))
  expect(await screen.findByText('서버 연결 정상 · OK')).toBeInTheDocument()
  expect(button).toBeEnabled()
  expect(button).toHaveAttribute('aria-busy', 'false')
  expect(fetcher).toHaveBeenCalledTimes(1)
})
