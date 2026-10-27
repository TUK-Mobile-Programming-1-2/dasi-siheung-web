import { checkSystemConnection, ConnectionError, DEFAULT_API_BASE_URL, pingUrl } from './systemApi'

const payload = { success: true, data: { status: 'OK', serverTime: '2026-10-27T21:15:42.776479037+09:00' } }
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

test('uses the verified GET contract without credentials or request body', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }))
  vi.stubGlobal('fetch', fetcher)
  expect(await checkSystemConnection()).toEqual(payload.data)
  expect(fetcher).toHaveBeenCalledWith(`${DEFAULT_API_BASE_URL}/api/v1/system/ping`, expect.objectContaining({ method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error' }))
  expect(fetcher.mock.calls[0][1]).not.toHaveProperty('body')
  expect(fetcher.mock.calls[0][1].headers).toEqual({ Accept: 'application/json' })
})

test('normalizes configured base and rejects unsafe or malformed configuration before fetching', async () => {
  expect(pingUrl('http://localhost:8080/')).toBe('http://localhost:8080/api/v1/system/ping')
  expect(pingUrl('https://example.test/prefix/')).toBe('https://example.test/prefix/api/v1/system/ping')
  for (const base of ['invalid', 'ftp://example.test', 'https://user:secret@example.test', 'https://example.test?token=secret']) {
    expect(() => pingUrl(base)).toThrow(ConnectionError)
  }
})

test.each([401, 403, 404, 503])('reports HTTP %s without exposing server response contents', async (status) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private error details', { status })))
  await expect(checkSystemConnection()).rejects.toMatchObject({ kind: 'http', message: expect.stringContaining(`HTTP ${status}`) })
})

test.each([
  { success: false, error: { message: 'internal details' } }, {},
  { success: true, data: { status: 'FAILED', serverTime: payload.data.serverTime } },
  { success: true, data: { status: 'OK', serverTime: 'invalid date' } },
  { success: true, data: { status: 'OK', serverTime: 123 } },
])('rejects invalid response instead of showing a healthy connection: %j', async (body) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body))))
  await expect(checkSystemConnection()).rejects.toMatchObject({ kind: 'payload' })
})

test('handles non-JSON and network errors', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response('<html>proxy</html>')).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  vi.stubGlobal('fetch', fetcher)
  await expect(checkSystemConnection()).rejects.toMatchObject({ kind: 'payload' })
  await expect(checkSystemConnection()).rejects.toMatchObject({ kind: 'network' })
})

test('aborts a stalled request on timeout and clears its timer', async () => {
  vi.useFakeTimers()
  let signal: AbortSignal | undefined
  vi.stubGlobal('fetch', vi.fn((_url, init: RequestInit) => new Promise((_resolve, reject) => {
    signal = init.signal as AbortSignal
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  })))
  const result = checkSystemConnection({ timeoutMs: 50 }).catch((error: ConnectionError) => error)
  await vi.advanceTimersByTimeAsync(50)
  expect(await result).toMatchObject({ kind: 'timeout' })
  expect(signal?.aborted).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
})

test('caller cancellation is distinct from timeout and makes no fetch when already aborted', async () => {
  const controller = new AbortController()
  const fetcher = vi.fn((_url, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  }))
  vi.stubGlobal('fetch', fetcher)
  const result = checkSystemConnection({ signal: controller.signal }).catch((error: ConnectionError) => error)
  controller.abort()
  expect(await result).toMatchObject({ kind: 'cancelled' })
  await expect(checkSystemConnection({ signal: controller.signal })).rejects.toMatchObject({ kind: 'cancelled' })
  expect(fetcher).toHaveBeenCalledTimes(1)
})
