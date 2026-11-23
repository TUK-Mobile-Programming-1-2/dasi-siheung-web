import { checkSystemConnection, ConnectionError, DEFAULT_API_BASE_URL, pingUrl } from './systemApi'

const payload = { success: true, data: { status: 'OK', serverTime: '2026-10-27T21:15:42.776479037+09:00' } }
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('uses the verified GET contract without credentials or request body', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }))
  vi.stubGlobal('fetch', fetcher)
  expect(await checkSystemConnection()).toEqual(payload.data)
  expect(fetcher).toHaveBeenCalledWith(`${DEFAULT_API_BASE_URL}/api/v1/system/ping`, expect.objectContaining({ method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error' }))
  expect(fetcher.mock.calls[0][1]).not.toHaveProperty('body')
  expect(fetcher.mock.calls[0][1].headers).toEqual({ Accept: 'application/json' })
})

test('normalizes configured base and rejects unsafe or malformed configuration before fetching', () => {
  expect(pingUrl('http://localhost:8080/')).toBe('http://localhost:8080/api/v1/system/ping')
  expect(pingUrl('https://example.test/prefix/')).toBe('https://example.test/prefix/api/v1/system/ping')
  for (const base of ['invalid', 'ftp://example.test', 'https://user:secret@example.test', 'https://example.test?token=secret']) {
    expect(() => pingUrl(base)).toThrow(ConnectionError)
  }
})

test.each([401, 403, 404, 503])('reports HTTP %s without exposing server response contents', async (status) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private error details', { status })))
  const result = checkSystemConnection()
  await expect(result).rejects.toMatchObject({ kind: 'http', message: expect.stringContaining(`HTTP ${status}`) })
  await expect(result).rejects.toHaveProperty('message', expect.not.stringContaining('private error details'))
})

test.each([
  { success: false, error: { message: 'internal details' } }, {},
  { success: true, data: null },
  { success: true, data: { status: 'OK' } },
  { success: true, data: { serverTime: payload.data.serverTime } },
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


test('successful request clears its timeout without aborting later', async () => {
  vi.useFakeTimers()
  let signal: AbortSignal | undefined
  vi.stubGlobal('fetch', vi.fn((_url, init: RequestInit) => {
    signal = init.signal as AbortSignal
    return Promise.resolve(new Response(JSON.stringify(payload)))
  }))
  expect(await checkSystemConnection({ timeoutMs: 50 })).toEqual(payload.data)
  expect(vi.getTimerCount()).toBe(0)
  await vi.advanceTimersByTimeAsync(50)
  expect(signal?.aborted).toBe(false)
})

test.each([0, -1, NaN, Infinity, -Infinity])('rejects invalid timeout %s before fetching or subscribing', async (timeoutMs) => {
  const controller = new AbortController()
  const subscribe = vi.spyOn(controller.signal, 'addEventListener')
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  await expect(checkSystemConnection({ timeoutMs, signal: controller.signal })).rejects.toMatchObject({ kind: 'configuration', name: 'ConnectionError' })
  expect(fetcher).not.toHaveBeenCalled()
  expect(subscribe).not.toHaveBeenCalled()
})

test.each([
  '2026-02-29T12:00:00Z', '2024-02-30T12:00:00Z', '2026-04-31T12:00:00Z',
  '1900-02-29T12:00:00Z', '2026-00-01T12:00:00Z', '2026-13-01T12:00:00Z',
  '2026-10-00T12:00:00Z', '2026-10-27T24:00:00Z', '2026-10-27T12:60:00Z',
  '2026-10-27T12:00:60Z', '2026-10-27T12:00:00+24:00', '2026-10-27T12:00:00+09:60',
])('rejects invalid calendar or clock value %s', async (serverTime) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: { status: 'OK', serverTime } }))))
  await expect(checkSystemConnection()).rejects.toMatchObject({ kind: 'payload' })
})

test.each(['2024-02-29T23:59:59Z', '2000-02-29T12:00:00.123456789+09:00', '2026-10-27T12:00:00-05:30'])('accepts valid leap dates, fractions and offsets: %s', async (serverTime) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: { status: 'OK', serverTime } }))))
  expect(await checkSystemConnection()).toEqual({ status: 'OK', serverTime })
})

test('successful completion removes the external abort listener and clears the timer', async () => {
  vi.useFakeTimers()
  const external = new AbortController()
  const subscribe = vi.spyOn(external.signal, 'addEventListener')
  const unsubscribe = vi.spyOn(external.signal, 'removeEventListener')
  let requestSignal: AbortSignal | undefined
  vi.stubGlobal('fetch', vi.fn((_url, init: RequestInit) => {
    requestSignal = init.signal as AbortSignal
    return Promise.resolve(new Response(JSON.stringify(payload)))
  }))

  expect(await checkSystemConnection({ signal: external.signal, timeoutMs: 50 })).toEqual(payload.data)
  expect(subscribe).toHaveBeenCalledExactlyOnceWith('abort', expect.any(Function), { once: true })
  const listener = subscribe.mock.calls[0][1]
  expect(unsubscribe).toHaveBeenCalledExactlyOnceWith('abort', listener)
  expect(vi.getTimerCount()).toBe(0)
  external.abort()
  await vi.advanceTimersByTimeAsync(50)
  expect(requestSignal?.aborted).toBe(false)
})
