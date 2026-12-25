import { useSyncExternalStore } from 'react'

type InstallEvent = Event & { prompt: () => Promise<unknown> }

let offer: InstallEvent | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())

// Chrome makes the offer once, early, so it has to be caught before the About page opens.
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  offer = event as InstallEvent
  tell()
})
addEventListener('appinstalled', () => {
  offer = null
  tell()
})

export type Install = 'installed' | 'offer' | 'ios' | 'none'

function state(): Install {
  if (matchMedia('(display-mode: standalone)').matches) return 'installed'
  if (offer) return 'offer'
  // iPads say they are Macs, but Macs have no touch screen
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return 'ios'
  return 'none'
}

export const useInstall = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, state)

export async function install() {
  await offer?.prompt()
  offer = null
  tell()
}
