import { useEffect, useRef, useState } from 'react'
import { checkSystemConnection, ConnectionError, pingUrl, type SystemPing } from './systemApi'

type State = { kind: 'idle' } | { kind: 'checking' } | { kind: 'success'; data: SystemPing } | { kind: 'error'; message: string }

export function ServerConnection() {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  let endpoint: string
  try { endpoint = pingUrl() } catch { endpoint = 'API 기본 주소 설정을 확인해 주세요.' }

  async function check() {
    // The ref also guards rapid clicks before React commits the disabled button.
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setState({ kind: 'checking' })
    try {
      const data = await checkSystemConnection({ signal: controller.signal })
      if (!controller.signal.aborted) setState({ kind: 'success', data })
    } catch (error) {
      if (!controller.signal.aborted) setState({ kind: 'error', message: error instanceof ConnectionError ? error.message : '연결 확인에 실패했어요.' })
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return (
    <section className="card connection-card" aria-labelledby="connection-title">
      <h2 id="connection-title" className="title">백엔드 연결 확인</h2>
      <p className="caption sub">공개된 연결 확인 API를 실제 호출해요. 관리자 인증·공간 검수 API는 아직 제공되지 않아 데모로 동작해요.</p>
      <code className="connection-endpoint">GET {endpoint}</code>
      <div role="status" aria-live="polite" aria-atomic="true" className="connection-status">
        {state.kind === 'idle' && <p className="sub">아직 확인하지 않았어요.</p>}
        {state.kind === 'checking' && <p className="sub">서버에 연결하는 중…</p>}
        {state.kind === 'success' && <>
          <p>서버 연결 정상 · {state.data.status}</p>
          <p className="caption sub">서버 시각: <time dateTime={state.data.serverTime}>{new Date(state.data.serverTime).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} (한국 시간)</time></p>
          <p className="caption sub">연결 확인에 성공해도 실제 관리자 로그인은 사용할 수 없어요.</p>
        </>}
        {state.kind === 'error' && <p className="error">{state.message}</p>}
      </div>
      <button type="button" className="btn secondary block" onClick={check} disabled={state.kind === 'checking'} aria-busy={state.kind === 'checking'}>
        {state.kind === 'checking' ? '연결 확인 중…' : state.kind === 'error' ? '다시 연결 확인' : state.kind === 'success' ? '연결 다시 확인' : '서버 연결 확인'}
      </button>
    </section>
  )
}
