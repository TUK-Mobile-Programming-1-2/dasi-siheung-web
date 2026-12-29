// 실서버 화면 공용 컨텍스트 및 로딩·오류 상태 프레젠테이션.
import { createContext, useContext, type ReactNode } from 'react'
import { ApiError, isForbidden, type AdminEndpoints, type Dashboard } from './adminApi'
import type { LoadState } from './useLoader'

export interface LiveCtx {
  api: AdminEndpoints
  dashboard: LoadState<Dashboard>
  reloadDashboard: () => void
  /** 검수·신고 결과 등록 뒤 목록·집계를 다시 불러오게 한다. */
  version: number
  invalidate: () => void
  toast: (msg: string) => void
  logout: () => void
}

export const LiveContext = createContext<LiveCtx | null>(null)
export const useLive = () => useContext(LiveContext)
export const useRequiredLive = () => useContext(LiveContext)!

export function Skeleton() {
  return (
    <div className="card skeleton-card" aria-busy="true" aria-label="불러오는 중">
      {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" />)}
    </div>
  )
}

export function ErrorCard({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { logout } = useRequiredLive()
  if (isForbidden(error)) {
    return (
      <div className="card state" role="alert">
        <p className="state-title">접근 권한이 없어요</p>
        <p className="sub">이 계정은 관리자 API에 접근할 수 없어요. 관리자 계정으로 다시 로그인해 주세요.</p>
        <button className="btn secondary" onClick={logout}>로그아웃</button>
      </div>
    )
  }
  return (
    <div className="card state" role="alert">
      <p className="state-title">{error instanceof ApiError ? error.message : '불러오지 못했어요.'}</p>
      <p className="sub">서버에서 받지 못해도 예시 데이터로 바꾸지 않아요. 잠시 후 다시 시도해 주세요.</p>
      {onRetry && <button className="btn secondary" onClick={onRetry}>다시 시도</button>}
    </div>
  )
}

export function Gate<T>({ state, onRetry, children }: { state: LoadState<T>; onRetry: () => void; children: (data: T) => ReactNode }) {
  if (state.status === 'loading') return <Skeleton />
  if (state.status === 'error') return <ErrorCard error={state.error} onRetry={onRetry} />
  return <>{children(state.data)}</>
}
