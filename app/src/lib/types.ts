export type Lang = 'en' | 'dv'
export type Text = { en?: string; dv?: string }

export const STATUSES = ['standing', 'lost', 'cutback', 'threatened', 'relocated'] as const
export type Status = (typeof STATUSES)[number]

export const WARDS = ['henveiru', 'galolhu', 'maafannu', 'machchangolhi', 'villimale', 'hulhumale'] as const
export type Ward = (typeof WARDS)[number]

export const REASONS = [
  'unknown',
  'road-widening',
  'construction',
  'maintenance',
  'powerlines',
  'storm',
  'disease',
  'safety',
  'relocated',
] as const
export type Reason = (typeof REASONS)[number]

export type Photo = { src: string; thumb: string; alt?: Text; credit?: string; date?: string }

/** One thing that happened to a tree. `date` may be a year, a month or a day, or empty when nobody knows. */
export type TreeEvent = { status: Status; date: string; reason?: string }

export type Tree = {
  id: string
  status: Status
  verified: boolean
  species: string | null
  /** What people call the tree, when the species is not in the list. */
  calledLocally?: string
  name?: Text
  place: Text
  ward?: string
  /** Set only for trees outside Malé City. */
  island?: string
  lat: number | null
  lng: number | null
  privateLand?: boolean
  girthCm?: number | null
  heightM?: number | null
  ageYears?: number | null
  notes?: Text
  photos: Photo[]
  history: TreeEvent[]
  recorded: string
  credit?: string
  sources?: string[]
}

export type Register = { version: number; updated: string; trees: Tree[] }

export type Species = { id: string; sci: string; en: string; dv?: string; dvLatin?: string }

/** A tree that OpenStreetMap already knows about but nobody has recorded here. */
export type MappedTree = { id: string; lat: number; lng: number }
