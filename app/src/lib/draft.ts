import type { Lang, Reason } from './types'
import type { LocalPhoto } from './photos'
import { store } from './store'

export type Kind = 'standing' | 'cutback' | 'lost'

export type Draft = {
  id: string
  /** The record this is a change to, such as MLE-0018. */
  change: string
  /** The OpenStreetMap tree this started from. */
  osm: string
  status: Kind
  photos: LocalPhoto[]
  pin: { lat: number; lng: number } | null
  place: string
  ward: string
  island: string
  species: string
  speciesText: string
  year: string
  month: string
  day: string
  reason: Reason | ''
  notes: string
  privateLand: boolean
  name: string
  email: string
  people: boolean
  consent: boolean
  /** Hidden from people. Only a program would fill it in. */
  website: string
}

export function emptyDraft(from: Partial<Draft> = {}): Draft {
  return {
    id: crypto.randomUUID(),
    change: '',
    osm: '',
    status: 'standing',
    photos: [],
    pin: null,
    place: '',
    ward: '',
    island: '',
    species: '',
    speciesText: '',
    year: '',
    month: '',
    day: '',
    reason: '',
    notes: '',
    privateLand: false,
    name: '',
    email: '',
    people: false,
    consent: false,
    website: '',
    ...from,
  }
}

export const OTHER_ISLAND = 'other'

export type Problem = 'where' | 'island' | 'email' | 'people' | 'consent'
export const STEP_OF: Record<Problem, number> = { where: 2, island: 2, email: 4, people: 4, consent: 4 }

/** What still has to be put right on the way to this step. A change already knows where its tree is. */
export function problems(draft: Draft, upTo = 4): Problem[] {
  const found: Problem[] = []
  if (!draft.change && !draft.pin && !draft.place.trim()) found.push('where')
  if (!draft.change && draft.ward === OTHER_ISLAND && !draft.island.trim()) found.push('island')
  if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) found.push('email')
  if (draft.photos.length && !draft.people) found.push('people')
  if (!draft.consent) found.push('consent')
  return found.filter((p) => STEP_OF[p] <= upTo)
}

export const dateOf = ({ year, month, day }: Pick<Draft, 'year' | 'month' | 'day'>) =>
  [year, year && month, year && month && day].filter(Boolean).join('-')

/** The words that are sent. The names here are the names of the columns in the Sheet. */
export function toPayload(draft: Draft, lang: Lang, now = new Date()) {
  const gone = draft.status !== 'standing'
  const elsewhere = draft.ward === OTHER_ISLAND
  return {
    v: 1,
    id: draft.id,
    kind: draft.change ? 'change' : 'new',
    treeId: draft.change,
    osm: draft.osm,
    lang,
    written: now.toISOString(),
    status: draft.status,
    lat: draft.pin?.lat ?? null,
    lng: draft.pin?.lng ?? null,
    place: draft.place.trim(),
    ward: elsewhere ? '' : draft.ward,
    island: elsewhere ? draft.island.trim() : '',
    species: draft.species,
    speciesText: draft.species ? '' : draft.speciesText.trim(),
    date: gone ? dateOf(draft) : '',
    reason: gone ? draft.reason : '',
    notes: draft.notes.trim(),
    privateLand: draft.privateLand,
    name: draft.name.trim(),
    email: draft.email.trim(),
    people: draft.photos.length ? draft.people : false,
    consent: draft.consent,
    website: draft.website,
  }
}
export type Payload = ReturnType<typeof toPayload>

const KEY = 'current'

export async function readDraft() {
  try {
    return (await (await store()).get('draft', KEY)) ?? null
  } catch {
    return null
  }
}

export async function writeDraft(draft: Draft) {
  try {
    await (await store()).put('draft', draft, KEY)
  } catch {
    // The form still works. Only the safety copy is missing.
  }
}

/** Keeps the name and email, so the next record is quicker. They stay on this phone. */
export const nextDraft = (draft: Draft) => emptyDraft({ name: draft.name, email: draft.email })
