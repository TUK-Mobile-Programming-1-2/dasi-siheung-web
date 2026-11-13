// Implemented contract: backend main e7d90be, /docs/openapi3.yaml (2026-10-27).
// This public system endpoint does not authenticate an administrator.
export const DEFAULT_API_BASE_URL = 'https://port-0-dasi-siheung-backend-mvi7gzqc5a140e65.sel3.cloudtype.app'
export const PING_TIMEOUT_MS = 10_000

export type ConnectionErrorKind = 'configuration' | 'http' | 'payload' | 'network' | 'timeout' | 'cancelled'
export class ConnectionError extends Error {
  constructor(public readonly kind: ConnectionErrorKind, message: string) { super(message); this.name = 'ConnectionError' }
}
export interface SystemPing { status: 'OK'; serverTime: string }

// Shared by the ping check and the admin API client: one validated, normalized base (no trailing slash).
export function apiBaseUrl(base = import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL): string {
  let url: URL
  try { url = new URL(base) } catch { throw new ConnectionError('configuration', 'API 기본 주소 설정을 확인해 주세요.') }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new ConnectionError('configuration', 'API 기본 주소는 인증 정보·쿼리가 없는 HTTP(S) 주소여야 해요.')
  }
  return url.href.replace(/\/+$/, '')
}

export function pingUrl(base?: string): string {
  return `${apiBaseUrl(base)}/api/v1/system/ping`
}

export async function checkSystemConnection(options: { signal?: AbortSignal; baseUrl?: string; timeoutMs?: number } = {}): Promise<SystemPing> {
  const url = pingUrl(options.baseUrl)
  const timeoutMs = options.timeoutMs ?? PING_TIMEOUT_MS
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new ConnectionError('configuration', '연결 제한 시간은 양의 유한 숫자여야 해요.')
  }
  const controller = new AbortController()
  let timedOut = false
  const cancel = () => controller.abort()
  if (options.signal?.aborted) throw new ConnectionError('cancelled', '연결 확인을 취소했어요.')
  options.signal?.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, timeoutMs)
  try {
    const response = await fetch(url, {
      method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error',
      headers: { Accept: 'application/json' }, signal: controller.signal,
    })
    if (!response.ok) throw new ConnectionError('http', `서버가 HTTP ${response.status} 오류를 반환했어요. 잠시 후 다시 확인해 주세요.`)
    let body: unknown
    try { body = await response.json() } catch (error) {
      if (controller.signal.aborted) throw error
      throw new ConnectionError('payload', '서버 응답이 연결 확인 명세와 달라요.')
    }
    if (!isSystemPing(body)) throw new ConnectionError('payload', '서버 응답이 연결 확인 명세와 달라요.')
    return body.data
  } catch (error) {
    if (timedOut) throw new ConnectionError('timeout', '서버 응답 시간이 초과됐어요. 잠시 후 다시 확인해 주세요.')
    if (controller.signal.aborted) throw new ConnectionError('cancelled', '연결 확인을 취소했어요.')
    if (error instanceof ConnectionError) throw error
    throw new ConnectionError('network', '서버에 연결하지 못했어요. 네트워크 또는 서버의 CORS 설정을 확인해 주세요.')
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', cancel)
  }
}

function isSystemPing(value: unknown): value is { success: true; data: SystemPing } {
  if (typeof value !== 'object' || value === null || !('success' in value) || value.success !== true || !('data' in value)) return false
  const data = value.data
  return typeof data === 'object' && data !== null && 'status' in data && data.status === 'OK'
    && 'serverTime' in data && typeof data.serverTime === 'string'
    && isValidServerTime(data.serverTime)
}

// RFC 3339 calendar and clock bounds; retain nanosecond fractions from the backend.
// Leap seconds are not supported by the JavaScript clock used to display this value.
function isValidServerTime(value: string): boolean {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/.exec(value)
  if (!parts) return false
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone, offsetHour, offsetMinute] = parts
  const year = Number(yearText), month = Number(monthText), day = Number(dayText)
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth[month - 1]
    && Number(hourText) <= 23 && Number(minuteText) <= 59 && Number(secondText) <= 59
    && (zone === 'Z' || (Number(offsetHour) <= 23 && Number(offsetMinute) <= 59))
    && Number.isFinite(Date.parse(value))
}
