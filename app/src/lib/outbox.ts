import { useSyncExternalStore } from 'react'
import { SUBMIT_URL } from '../config'
import type { Payload } from './draft'
import { toBase64, type LocalPhoto } from './photos'
import { store } from './store'

/** A finished record that has not reached the Google script yet. */
export type Waiting = {
  id: string
  saved: string
  payload: Payload
  photos: LocalPhoto[]
  /** Set when the script answered that it will not take the record. */
  refused?: string
}

export type Outcome = 'sent' | 'waiting' | 'refused'

const SEND_LIMIT = 90_000
const EVERY = 5 * 60_000

let count = 0
const listeners = new Set<() => void>()
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('outbox')
channel?.addEventListener('message', () => void recount(false))

async function recount(tell = true) {
  try {
    count = await (await store()).count('outbox')
  } catch {
    count = 0
  }
  listeners.forEach((l) => l())
  if (tell) channel?.postMessage('changed')
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useWaitingCount = () => useSyncExternalStore(subscribe, () => count)

export async function listWaiting() {
  const all = await (await store()).getAll('outbox')
  return all.sort((a, b) => a.saved.localeCompare(b.saved))
}

/** Throws when the phone will not keep the record, so the form can say so and stay open. */
export async function keep(payload: Payload, photos: LocalPhoto[], now = new Date()) {
  await (await store()).put('outbox', { id: payload.id, saved: now.toISOString(), payload, photos })
  await recount()
  // asks the browser not to clear the app's storage when the phone runs low
  void navigator.storage?.persist?.().catch(() => false)
}

export async function discard(id: string) {
  await (await store()).delete('outbox', id)
  await recount()
}

export const canSend = () => Boolean(SUBMIT_URL)

async function post(item: Waiting): Promise<{ outcome: Outcome; why?: string }> {
  const body = JSON.stringify({
    ...item.payload,
    photos: item.photos.map((p) => ({ full: toBase64(p.full), thumb: toBase64(p.thumb) })),
  })
  try {
    // text/plain keeps this a simple request: Google's script addresses do not answer the check a browser makes first
    const response = await fetch(SUBMIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
      redirect: 'follow',
      credentials: 'omit',
      signal: AbortSignal.timeout(SEND_LIMIT),
    })
    const answer = (await response.json()) as { ok?: boolean; retry?: boolean; error?: string }
    if (answer.ok === true) return { outcome: 'sent' }
    if (answer.ok === false && !answer.retry) return { outcome: 'refused', why: answer.error ?? '' }
  } catch {
    // no signal, too slow, or a page from Google instead of an answer
  }
  return { outcome: 'waiting' }
}

/**
 * Sends everything that is waiting, one at a time and in one tab only. The script knows a record by its id,
 * so sending one again after a lost answer does not make a second copy.
 */
export async function sendAll(again = false): Promise<Map<string, Outcome>> {
  const outcomes = new Map<string, Outcome>()
  if (!canSend()) return outcomes
  const run = async () => {
    for (const item of await listWaiting()) {
      if (item.refused !== undefined && !again) continue
      const { outcome, why } = await post(item)
      outcomes.set(item.id, outcome)
      if (outcome === 'sent') await discard(item.id)
      if (outcome === 'refused') await (await store()).put('outbox', { ...item, refused: why ?? '' })
      // if one could not get through, the rest will not either
      if (outcome === 'waiting') break
    }
  }
  if (navigator.locks) await navigator.locks.request('outbox', run)
  else await run()
  return outcomes
}

const trySending = () => {
  if (navigator.onLine && document.visibilityState === 'visible') void sendAll().catch(() => {})
}

export function startSending() {
  void recount(false).then(trySending)
  addEventListener('online', trySending)
  document.addEventListener('visibilitychange', trySending)
  const timer = setInterval(() => count > 0 && trySending(), EVERY)
  return () => {
    removeEventListener('online', trySending)
    document.removeEventListener('visibilitychange', trySending)
    clearInterval(timer)
  }
}
