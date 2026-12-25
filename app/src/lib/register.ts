import speciesList from '../data/species.json'
import { asset } from '../config'
import { dateParts } from './format'
import { STATUSES, type Lang, type MappedTree, type Register, type Species, type Status, type Tree } from './types'

export const SPECIES = speciesList as Species[]
const byId = new Map(SPECIES.map((s) => [s.id, s]))
export const speciesOf = (tree: Pick<Tree, 'species'>) => (tree.species ? byId.get(tree.species) : undefined)

let register: Promise<Register> | null = null

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(asset(path))
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return response.json() as Promise<T>
}

export function loadRegister(fresh = false) {
  if (fresh || !register) {
    register = getJson<Register>('data/trees.json')
    register.catch(() => (register = null))
  }
  return register
}

let mapped: Promise<MappedTree[]> | null = null
export function loadMappedTrees() {
  mapped ??= getJson<{ trees: MappedTree[] }>('map/mapped-trees.json').then((d) => d.trees)
  mapped.catch(() => (mapped = null))
  return mapped
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f’'`]/g, '')
    .toLowerCase()

function haystack(tree: Tree) {
  const species = speciesOf(tree)
  return fold(
    [
      tree.id,
      tree.name?.en,
      tree.name?.dv,
      tree.place.en,
      tree.place.dv,
      tree.ward,
      tree.island,
      tree.calledLocally,
      species?.en,
      species?.dv,
      species?.dvLatin,
      species?.sci,
    ]
      .filter(Boolean)
      .join(' '),
  )
}

export type Sort = 'newest' | 'street' | 'species' | 'ward'
export const SORTS: Sort[] = ['newest', 'street', 'species', 'ward']
export type Filters = { q?: string; status?: Status | null; ward?: string; species?: string }

export function matches(tree: Tree, { q, status, ward, species }: Filters) {
  if (status && tree.status !== status) return false
  if (ward && tree.ward !== ward) return false
  if (species && tree.species !== species) return false
  if (!q?.trim()) return true
  const text = haystack(tree)
  return fold(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word))
}

export function sortTrees(trees: Tree[], sort: Sort, lang: 'en' | 'dv') {
  const collator = new Intl.Collator(lang === 'dv' ? 'dv' : 'en', { numeric: true })
  const key = (tree: Tree) => {
    if (sort === 'street') return tree.place[lang] || tree.place.en || tree.place.dv || ''
    if (sort === 'ward') return tree.ward || tree.island || ''
    const species = speciesOf(tree)
    return (lang === 'dv' && species?.dv) || species?.en || tree.calledLocally || ''
  }
  return [...trees].sort((a, b) => {
    if (sort !== 'newest') {
      const [x, y] = [key(a), key(b)]
      // records with nothing to sort by go last
      if (!x !== !y) return x ? -1 : 1
      const order = collator.compare(x, y)
      if (order) return order
    }
    return b.recorded.localeCompare(a.recorded) || collator.compare(b.id, a.id)
  })
}

export function countByStatus(trees: Tree[]) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
  for (const tree of trees) counts[tree.status] += 1
  return counts
}

export const lossOf = (tree: Tree) => tree.history.findLast((e) => e.status === tree.status)

/** Lost and relocated trees by year, newest first. Trees with no known date come last, under null. */
export function lossesByYear(trees: Tree[]) {
  const years = new Map<number | null, Tree[]>()
  const gone = trees
    .filter((t) => t.status === 'lost' || t.status === 'relocated')
    .sort((a, b) => (lossOf(b)?.date ?? '').localeCompare(lossOf(a)?.date ?? '') || b.id.localeCompare(a.id))
  for (const tree of gone) {
    const year = dateParts(lossOf(tree)?.date)?.year ?? null
    years.set(year, [...(years.get(year) ?? []), tree])
  }
  return [...years].sort(([a], [b]) => (b ?? -1) - (a ?? -1))
}

/** The species in the reader's language, with the other name beside it. */
export function namesOf(tree: Pick<Tree, 'species' | 'calledLocally' | 'name'>, lang: Lang): Name[] {
  const species = speciesOf(tree)
  const english: Name | null = species ? { text: species.en, lang: 'en' } : null
  const dhivehi: Name | null = species?.dv
    ? { text: species.dv, lang: 'dv' }
    : species?.dvLatin
      ? { text: species.dvLatin, lang: 'dv-Latn' }
      : null
  const names = lang === 'dv' ? [dhivehi, english] : [english, dhivehi]
  const found = names.filter((n) => n !== null)
  if (!found.length && tree.calledLocally) return [{ text: tree.calledLocally }]
  return found
}
export type Name = { text: string; lang?: string }
