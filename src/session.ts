// In-memory admin session. Tokens live only in this object's private fields: never in Web Storage, URLs, logs or React state.
import { ApiError, callApi, parseTokenPair, type CallSpec, type Member, type Requester, type TokenPair } from './adminApi'

export type SessionNotice = 'expired' | 'forbidden' | 'loggedOut'
export type SessionState = { status: 'anonymous'; notice?: SessionNotice } | { status: 'authenticated'; member: Member }

// 이 코드의 401은 컨트롤러 이전의 보안 필터가 낸 것이라 요청이 처리되지 않았음이 확실하다.
const AUTH_REJECT_CODES = ['EXPIRED_TOKEN', 'INVALID_TOKEN', 'UNAUTHORIZED']
const REFRESH_SKEW_MS = 30_000
const REVOKE_TIMEOUT_MS = 5_000

const notAdmin = () => new ApiError('forbidden', '관리자 권한이 없는 계정이에요. 관리자 계정으로 로그인해 주세요.')
const sessionLost = (msg = '로그인이 만료됐어요. 다시 로그인해 주세요.') => new ApiError('session', msg)

export interface SessionDeps { call?: typeof callApi; now?: () => number }

export class AdminSession {
  private state: SessionState = { status: 'anonymous' }
  private listeners = new Set<() => void>()
  private access: string | null = null
  private refreshToken: string | null = null
  private accessExpiresAt = 0
  /** 로그인·로그아웃·만료마다 증가. 이전 세션에서 출발한 응답은 이 값이 달라 버려진다. */
  private epoch = 0
  private loginSeq = 0
  private loginCtrl: AbortController | null = null
  private inflight = new Set<AbortController>()
  private refreshing: Promise<void> | null = null
  private readonly call: typeof callApi
  private readonly now: () => number

  constructor(deps: SessionDeps = {}) {
    this.call = deps.call ?? callApi
    this.now = deps.now ?? Date.now
  }

  getState = (): SessionState => this.state
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  private setState(next: SessionState) { this.state = next; this.listeners.forEach((fn) => fn()) }

  /** 사용자가 직접 제출했을 때만 호출한다. 자동 로그인·저장된 자격 증명은 없다. */
  async login(email: string, password: string): Promise<Member> {
    this.endSession(undefined)
    const attempt = this.loginSeq
    const ctrl = new AbortController()
    this.loginCtrl = ctrl
    let tokens: TokenPair
    try {
      tokens = await this.call({ method: 'POST', path: '/api/v1/auth/login', body: { email, password }, signal: ctrl.signal, parse: parseTokenPair })
    } finally {
      if (this.loginCtrl === ctrl) this.loginCtrl = null
    }
    if (attempt !== this.loginSeq) {
      // 취소·로그아웃 뒤에 도착한 로그인 응답: 세션을 만들지 않고 방금 발급된 리프레시 토큰을 폐기한다.
      void this.revoke(tokens.refreshToken)
      throw new ApiError('cancelled', '로그인 요청이 취소됐어요.')
    }
    if (tokens.member.role !== 'ADMIN') {
      void this.revoke(tokens.refreshToken)
      throw notAdmin()
    }
    this.install(tokens)
    return tokens.member
  }

  cancelLogin() {
    this.loginSeq++
    this.loginCtrl?.abort()
  }

  /** 로컬 세션은 즉시 끝난다. 서버의 리프레시 토큰 폐기는 최선 노력이며 늦게 온 응답은 상태에 영향이 없다. */
  logout(): Promise<void> {
    const token = this.refreshToken
    this.endSession('loggedOut')
    return token ? this.revoke(token) : Promise.resolve()
  }

  /** 인증이 필요한 호출. 401이면 리프레시 토큰을 단일 비행으로 회전하고, 안전할 때만 한 번 재시도한다. */
  request: Requester = async <T>(spec: Omit<CallSpec<T>, 'token' | 'baseUrl'>): Promise<T> => {
    const epoch = this.epoch
    if (this.state.status !== 'authenticated') throw sessionLost('로그인이 필요해요.')
    const ctrl = new AbortController()
    const external = spec.signal
    const forward = () => ctrl.abort()
    if (external?.aborted) throw new ApiError('cancelled', '요청을 취소했어요.')
    external?.addEventListener('abort', forward, { once: true })
    this.inflight.add(ctrl)
    try {
      return await this.attempt({ ...spec, signal: ctrl.signal }, epoch, false)
    } finally {
      this.inflight.delete(ctrl)
      external?.removeEventListener('abort', forward)
    }
  }

  private async attempt<T>(spec: Omit<CallSpec<T>, 'token' | 'baseUrl'>, epoch: number, retried: boolean): Promise<T> {
    if (this.now() >= this.accessExpiresAt - REFRESH_SKEW_MS) await this.refresh(epoch, this.access)
    this.assertCurrent(epoch)
    const used = this.access
    try {
      const result = await this.call({ ...spec, token: used ?? undefined })
      this.assertCurrent(epoch)
      return result
    } catch (e) {
      this.assertCurrent(epoch)
      if (!(e instanceof ApiError) || e.status !== 401) throw e
      const replaySafe = spec.method === 'GET' || (e.code !== undefined && AUTH_REJECT_CODES.includes(e.code))
      if (retried || !replaySafe) {
        // 출처를 알 수 없는 401로 상태 변경 요청이 처리됐는지 모르면 다시 보내지 않는다.
        if (retried) { this.endSession('expired'); throw sessionLost() }
        throw new ApiError(e.kind, e.message, { status: e.status, code: e.code, outcomeUnknown: true })
      }
      await this.refresh(epoch, used)
      return this.attempt(spec, epoch, true)
    }
  }

  private assertCurrent(epoch: number) {
    if (epoch !== this.epoch) throw new ApiError('cancelled', '세션이 바뀌어 요청을 취소했어요.')
  }

  /** 같은 토큰으로 동시에 401을 받은 요청들은 하나의 갱신을 공유한다. 이미 회전됐다면 아무것도 하지 않는다. */
  private refresh(epoch: number, usedToken: string | null): Promise<void> {
    if (epoch !== this.epoch) return Promise.reject(new ApiError('cancelled', '세션이 바뀌어 요청을 취소했어요.'))
    if (this.access !== usedToken) return Promise.resolve()
    if (!this.refreshing) {
      const p: Promise<void> = this.doRefresh(epoch).finally(() => { if (this.refreshing === p) this.refreshing = null })
      this.refreshing = p
    }
    return this.refreshing
  }

  private async doRefresh(epoch: number): Promise<void> {
    const old = this.refreshToken
    if (!old) throw sessionLost()
    const ctrl = new AbortController()
    this.inflight.add(ctrl)
    let tokens: TokenPair
    try {
      tokens = await this.call({ method: 'POST', path: '/api/v1/auth/refresh', body: { refreshToken: old }, signal: ctrl.signal, parse: parseTokenPair })
    } catch (e) {
      this.assertCurrent(epoch)
      // 서버가 거부했다(만료·폐기·정지). 네트워크 오류·5xx는 세션을 유지하고 호출자에게 오류만 알린다.
      if (e instanceof ApiError && e.status !== undefined && e.status >= 400 && e.status < 500) {
        this.endSession(e.status === 403 ? 'forbidden' : 'expired')
        throw e.status === 403 ? new ApiError('forbidden', e.message, { status: 403, code: e.code }) : sessionLost()
      }
      throw e
    } finally {
      this.inflight.delete(ctrl)
    }
    if (epoch !== this.epoch) {
      // 로그아웃·만료와 겹쳐 이미 받은 새 리프레시 토큰: 설치하지 않고 서버에서 폐기한다(오래된 로그인 응답과 같은 처리).
      void this.revoke(tokens.refreshToken)
      throw new ApiError('cancelled', '세션이 바뀌어 요청을 취소했어요.')
    }
    if (tokens.member.role !== 'ADMIN') {
      void this.revoke(tokens.refreshToken)
      this.endSession('forbidden')
      throw notAdmin()
    }
    this.install(tokens, false)
  }

  private install(tokens: TokenPair, newEpoch = true) {
    if (newEpoch) this.epoch++
    this.access = tokens.accessToken
    this.refreshToken = tokens.refreshToken // 회전: 이전 값은 서버에서 폐기됐다
    this.accessExpiresAt = this.now() + tokens.accessTokenExpiresIn * 1000
    this.setState({ status: 'authenticated', member: tokens.member })
  }

  private endSession(notice: SessionNotice | undefined) {
    this.epoch++
    this.loginSeq++
    this.loginCtrl?.abort()
    this.loginCtrl = null
    this.inflight.forEach((c) => c.abort())
    this.inflight.clear()
    this.refreshing = null
    this.access = null
    this.refreshToken = null
    this.accessExpiresAt = 0
    if (this.state.status !== 'anonymous' || this.state.notice !== notice) this.setState({ status: 'anonymous', notice })
  }

  private async revoke(refreshToken: string): Promise<void> {
    try {
      await this.call({ method: 'POST', path: '/api/v1/auth/logout', body: { refreshToken }, parse: () => undefined, emptyData: true, timeoutMs: REVOKE_TIMEOUT_MS })
    } catch {
      // 폐기 실패는 로컬 세션 종료에 영향이 없다. 리프레시 토큰은 서버에서 14일 뒤 만료된다.
    }
  }
}
