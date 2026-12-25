import { useSyncExternalStore } from 'react'

export type Look = 'system' | 'light' | 'dark'

export function storedLook(): Look {
  try {
    const look = localStorage.getItem('look')
    return look === 'light' || look === 'dark' ? look : 'system'
  } catch {
    return 'system'
  }
}

/** public/boot.js paints the page when it hears the event, and again when the phone changes. */
export function setLook(look: Look) {
  try {
    if (look === 'system') localStorage.removeItem('look')
    else localStorage.setItem('look', look)
  } catch {
    // private browsing: the choice lasts until the page closes
  }
  dispatchEvent(new Event('look'))
}

function subscribe(changed: () => void) {
  const watcher = new MutationObserver(changed)
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => watcher.disconnect()
}

export const useTheme = () =>
  useSyncExternalStore(subscribe, () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'))
