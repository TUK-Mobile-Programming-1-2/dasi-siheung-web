import { useEffect } from 'react'

export function useModalFocus() {
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const root = document.getElementById('root') ?? document.body.firstElementChild
    const wasInert = root?.hasAttribute('inert')
    root?.setAttribute('inert', '')
    return () => {
      if (!wasInert) root?.removeAttribute('inert')
      if (opener?.isConnected && !opener.matches(':disabled')) opener.focus()
      else root?.querySelector<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled)')?.focus()
    }
  }, [])
}
