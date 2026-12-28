import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react'

const FOCUSABLE_SELECTOR =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"]):not(:disabled)'

export interface ModalDialogOptions {
  busy: boolean
  /** 제출 버튼 등이 비활성화될 때 포커스가 모달 밖(BODY)으로 빠지지 않게 대화상자 안에 유지한다. */
  lockFocus?: boolean
  onClose: () => void
  /** Escape 키 동작을 커스텀할 때 사용(예: 중첩 사진 확대 닫기). 미지정 시 onClose를 호출한다. */
  onEscape?: () => void
  /** 모달이 열릴 때 첫 포커스를 둘 요소 셀렉터. */
  initialFocusSelector?: string
  /** 모달이 닫힐 때 포커스를 돌려줄 트리거 요소(비동기 열기 중 activeElement가 변한 경우 전달). */
  returnFocusTo?: HTMLElement | null
}

/**
 * 모달 대화상자의 공용 접근성·포커스 관리 훅.
 * - 열려 있는 동안 앱 루트를 inert로 막고, 닫힐 때 원래 트리거 버튼으로 포커스를 돌려준다.
 * - busy/lockFocus 중 활성 요소가 비활성화되면 대화상자 컨테이너(tabIndex=-1)로 포커스를 유지한다.
 * - Tab / Shift+Tab 포커스 트랩과 Escape 닫기(busy 중 차단)를 처리한다.
 */
export function useModalDialog(
  ref: RefObject<HTMLDivElement | null>,
  { busy, lockFocus = false, onClose, onEscape, initialFocusSelector, returnFocusTo }: ModalDialogOptions,
) {
  const initialSelectorRef = useRef(initialFocusSelector)
  const returnFocusToRef = useRef(returnFocusTo)
  returnFocusToRef.current = returnFocusTo

  useEffect(() => {
    const active = document.activeElement
    const activeOpener = active instanceof HTMLElement && active !== document.body ? active : null
    const opener = returnFocusToRef.current ?? activeOpener
    const root = document.getElementById('root') ?? document.body.firstElementChild
    const wasInert = root?.hasAttribute('inert')
    root?.setAttribute('inert', '')

    const dialog = ref.current
    if (dialog) {
      const preferred = initialSelectorRef.current
        ? dialog.querySelector<HTMLElement>(initialSelectorRef.current)
        : null
      const target =
        preferred && !preferred.matches(':disabled')
          ? preferred
          : dialog.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ?? dialog
      target.focus()
    }

    return () => {
      if (!wasInert) root?.removeAttribute('inert')
      const restoreTarget = returnFocusToRef.current ?? opener
      if (restoreTarget?.isConnected && !restoreTarget.matches(':disabled')) {
        restoreTarget.focus()
      } else {
        root?.querySelector<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled)')?.focus()
      }
    }
  }, [ref])

  useLayoutEffect(() => {
    if (!busy && !lockFocus) return
    const dialog = ref.current
    const active = document.activeElement
    if (!dialog?.contains(active) || active?.matches(':disabled')) {
      dialog?.focus()
    }
  }, [ref, busy, lockFocus])

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!busy) (onEscape ?? onClose)()
        return
      }
      if (e.key !== 'Tab') return
      const dialog = ref.current
      if (!dialog) return
      const focusable = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)]
      if (!focusable.length) {
        e.preventDefault()
        dialog.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === dialog || !dialog.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || active === dialog || !dialog.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    },
    [ref, busy, onClose, onEscape],
  )

  return { onKeyDown }
}
