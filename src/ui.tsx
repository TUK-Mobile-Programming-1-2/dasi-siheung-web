import { useModalFocus } from './useModalFocus'
// 데모와 실서버 화면이 함께 쓰는 Figma 기반 UI 조각. 디자인 변경 없이 App.tsx에서 옮겼다.
import { createPortal } from 'react-dom'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'

export function useTitle(name: string) {
  useEffect(() => {
    document.title = `${name} · 다시시흥 관리자`
  }, [name])
}

// Figma 원본 SVG를 그대로 쓴다. 라이트·다크 프레임에서 각각 내려받은 파일을 색 모드에 맞춰 고른다.
const ICON_SIZE: Record<string, number> = { chevron: 16, logout: 18, search: 18, 'flag-sm': 18 }
export function Icon({ name }: { name: string }) {
  const size = ICON_SIZE[name.replace('-active', '')] ?? 20
  return (
    <picture className="icon">
      <source media="(prefers-color-scheme: dark)" srcSet={`/icons/dark/${name}.svg`} />
      <img src={`/icons/light/${name}.svg`} width={size} height={size} alt="" />
    </picture>
  )
}
// Figma에 활성(주황) 변형이 있는 아이콘만 바꾼다. 나머지 메뉴는 활성 상태가 그려지지 않았다.
const ACTIVE_ICONS = new Set(['home', 'shield'])

export function Badge({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return <span className={warn ? 'badge warn' : 'badge'}>{children}</span>
}

export function useToast() {
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => setMessage(null), 2000)
    return () => clearTimeout(t)
  }, [message])
  const region = (
    <div className="toast-region" role="status" aria-live="polite">
      {message && <div className="toast">{message}</div>}
    </div>
  )
  return { toast: setMessage, region }
}

// ---------- 레이아웃 ----------

const NAV = [
  { to: '/dashboard', label: '대시보드', icon: 'home', count: 'none' as const },
  { to: '/reviews', label: '공간 검수', icon: 'shield', count: 'queue' as const },
  { to: '/spaces', label: '공간 등록 현황', icon: 'store', count: 'none' as const },
  { to: '/reports', label: '신고 센터', icon: 'flag', count: 'reports' as const },
  { to: '/inquiries', label: '1:1 문의', icon: 'message', count: 'none' as const },
  { to: '/members', label: '회원 관리', icon: 'users', count: 'none' as const },
  { to: '/faqs', label: '자주 묻는 질문', icon: 'search', count: 'none' as const },
]

export function Shell({ counts, banner, who, onLogout, children }: {
  counts: { queue?: number; reports?: number }
  banner: ReactNode
  who: { name: string; sub: string }
  onLogout: () => void
  children: ReactNode
}) {
  return (
    <div className="shell">
      <a className="skip" href="#main">본문으로 건너뛰기</a>
      <aside className="sidebar">
        <div className="brand">
          <span className="mark">다</span>
          <span className="wide">
            <b>다시, 시흥</b>
            <small>운영 관리자</small>
          </span>
        </div>
        <nav aria-label="관리자 메뉴">
          {NAV.map((n) => {
            const count = n.count === 'queue' ? counts.queue : n.count === 'reports' ? counts.reports : undefined
            const name = count === undefined ? n.label : `${n.label} ${count}건`
            return (
              <NavLink key={n.to} to={n.to} className="nav" aria-label={name} title={name}>
                {({ isActive }) => (
                  <>
                    <Icon name={isActive && ACTIVE_ICONS.has(n.icon) ? `${n.icon}-active` : n.icon} />
                    <span className="wide" aria-hidden="true">{n.label}</span>
                    {count !== undefined && <span className="count" aria-hidden="true">{count}</span>}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>
        <div className="who">
          <span className="avatar" aria-hidden="true">운</span>
          <span className="wide">
            <b>{who.name}</b>
            <small>{who.sub}</small>
          </span>
          <button className="icon-btn" onClick={onLogout} aria-label="로그아웃" title="로그아웃">
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <main id="main" className="main">
        {banner}
        {children}
      </main>
    </div>
  )
}

// 모달 동안 앱 루트를 inert로 막고, Tab을 대화상자 안에 가두며, 닫히면 연 버튼으로 포커스를 돌려준다.
export function ConfirmDialog({ title, body, confirmLabel, onCancel, onConfirm, busy, confirmDisabled = false }: {
  title: string; body: ReactNode; confirmLabel: string; onCancel: () => void; onConfirm: () => void; busy: boolean; confirmDisabled?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useModalFocus()
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus()
  }, [])
  // 비활성화된 버튼에서 BODY로 빠지는 포커스를 모달 안에 유지한다.
  useLayoutEffect(() => {
    if (!busy && !confirmDisabled) return
    const active = document.activeElement
    if (!ref.current?.contains(active) || active?.matches(':disabled')) ref.current?.focus()
  }, [busy, confirmDisabled])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) return onCancel()
    if (e.key !== 'Tab') return
    const btns = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    if (!btns.length) return e.preventDefault()
    const first = btns[0], last = btns[btns.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && (document.activeElement === last || document.activeElement === ref.current)) { e.preventDefault(); first.focus() }
  }
  return createPortal(
    <div className="scrim" onClick={busy ? undefined : onCancel}>
      <div ref={ref} className="dialog card" role="dialog" aria-modal="true" aria-labelledby="dlg-title" tabIndex={-1}
        onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <h2 id="dlg-title" className="title">{title}</h2>
        <div className="sub">{body}</div>
        <div className="dialog-actions">
          <button className="btn secondary" onClick={onCancel} disabled={busy}>취소</button>
          <button className="btn primary" onClick={onConfirm} disabled={busy || confirmDisabled} aria-busy={busy}>{busy ? '처리 중…' : confirmLabel}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// ---------- 데모 미지원 메뉴·404 ----------

export function Pending({ name }: { name: string }) {
  useTitle(name)
  return (
    <>
      <header className="page-head"><h1 className="display">{name}</h1></header>
      <div className="card state">
        <p className="state-title">데모 모드에서는 이 화면을 제공하지 않아요.</p>
        <p className="sub">실서버 관리자 계정으로 로그인하면 볼 수 있어요.</p>
        <Link className="btn secondary" to="/dashboard">대시보드로 가기</Link>
      </div>
    </>
  )
}

export function NotFound({ inShell }: { inShell?: boolean }) {
  useTitle('페이지를 찾을 수 없음')
  const navigate = useNavigate()
  return (
    <div className={inShell ? 'card state' : 'login-page'}>
      <div className={inShell ? undefined : 'login-card state'}>
        <p className="display">404</p>
        <p className="state-title">페이지를 찾을 수 없어요.</p>
        <p className="sub">주소가 바뀌었거나 이미 처리된 항목일 수 있어요.</p>
        <div className="dialog-actions">
          <button className="btn secondary" onClick={() => navigate(-1)}>이전 페이지</button>
          <Link className="btn primary" to="/dashboard">대시보드로 가기</Link>
        </div>
      </div>
    </div>
  )
}
