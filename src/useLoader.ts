import { useCallback, useEffect, useRef, useState } from 'react'

export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: T }

/**
 * AbortSignal 기반 공용 데이터 로더.
 * 의존성 변경·재시도·언마운트 시 이전 요청을 취소해 늦게 도착한 응답이 최신 화면을 덮어쓰지 않는다.
 */
export function useLoader<T>(
  load: (signal: AbortSignal) => Promise<T>,
  deps: readonly unknown[],
): {
  state: LoadState<T>
  reload: () => void
  setData: (updater: (prev: T) => T) => void
} {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' })
  const loadRef = useRef(load)
  loadRef.current = load

  useEffect(() => {
    const ctrl = new AbortController()
    setState({ status: 'loading' })
    loadRef.current(ctrl.signal).then(
      (data) => {
        if (!ctrl.signal.aborted) setState({ status: 'ready', data })
      },
      (error: unknown) => {
        if (!ctrl.signal.aborted) setState({ status: 'error', error })
      },
    )
    return () => ctrl.abort()
  }, [tick, ...deps])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  const setData = useCallback((updater: (prev: T) => T) => {
    setState((prev) => (prev.status === 'ready' ? { status: 'ready', data: updater(prev.data) } : prev))
  }, [])

  return { state, reload, setData }
}
