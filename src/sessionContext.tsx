import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AdminSession, type SessionState } from './session'

const SessionCtx = createContext<AdminSession | null>(null)

// 세션은 이 Provider 인스턴스의 메모리에만 있다. 새로고침·탭 종료 시 사라지고 어디에도 저장되지 않는다.
export function SessionProvider({ children, session }: { children: ReactNode; session?: AdminSession }) {
  const [owned] = useState(() => session ?? new AdminSession())
  // 앱이 내려가면 진행 중인 로그인·요청도 끝낸다(StrictMode의 재마운트에서도 새 로그인은 사용자가 직접 한다).
  useEffect(() => () => owned.cancelLogin(), [owned])
  return <SessionCtx.Provider value={owned}>{children}</SessionCtx.Provider>
}

export function useSession(): AdminSession {
  const s = useContext(SessionCtx)
  if (!s) throw new Error('SessionProvider is missing')
  return s
}

export function useSessionState(): SessionState {
  const s = useSession()
  return useSyncExternalStore(s.subscribe, s.getState)
}
