import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dv } from '../../src/i18n/dv'
import { en } from '../../src/i18n/en'
import { dateParts, formatDate, splitPlace } from '../../src/lib/format'
import { countByStatus, lossesByYear, matches, namesOf, sortTrees, SPECIES } from '../../src/lib/register'
import { REASONS, STATUSES, WARDS, type Register, type Tree } from '../../src/lib/types'

const tree = (from: Partial<Tree>): Tree => ({
  id: 'MLE-0001', status: 'standing', verified: false, species: null, place: {}, lat: null, lng: null, photos: [], history: [], recorded: '2026-01-01', ...from,
})
const banyan = tree({ id: 'MLE-0002', species: 'ficus-benghalensis', place: { en: 'Majeedhee Magu', dv: 'މަޖީދީ މަގު' }, ward: 'galolhu', recorded: '2026-02-01' })
const lost = (id: string, date: string) => tree({ id, status: 'lost', history: [{ status: 'cutback', date: '2001' }, { status: 'lost', date }] })

describe('dates', () => {
  it('reads a year, a month or a day', () => {
    expect(formatDate('2026', 'en')).toBe('2026')
    expect(formatDate('2026-07', 'en')).toBe('July 2026')
    expect(formatDate('2026-07-08', 'en')).toBe('8 July 2026')
    expect(formatDate('2026-07', 'dv')).toBe('ޖުލައި 2026')
  })
  it.each(['', undefined, 'last July', '2026-13', '2026-07-40', '08/07/2026'])('treats %s as not known', (date) => {
    expect(dateParts(date)).toBeNull()
    expect(formatDate(date, 'en')).toBe('')
  })
})

describe('places', () => {
  it('parts the street from the landmark, in both languages', () => {
    expect(splitPlace('Hushnuheenaa Magu, in front of Seera')).toEqual({ street: 'Hushnuheenaa Magu', detail: 'In front of Seera' })
    expect(splitPlace('މަޖީދީ މަގު، ސްކޫލް')).toEqual({ street: 'މަޖީދީ މަގު', detail: 'ސްކޫލް' })
    expect(splitPlace('Sultan Park')).toEqual({ street: 'Sultan Park', detail: '' })
  })
})

describe('searching', () => {
  it.each(['majeedhee', 'MAJEEDHEE magu', 'mle-0002', 'ficus', 'މަޖީދީ', 'magu galolhu'])('finds the banyan by "%s"', (q) => {
    expect(matches(banyan, { q })).toBe(true)
  })
  it('needs every word to match', () => expect(matches(banyan, { q: 'majeedhee mango' })).toBe(false))
  it('joins the filters together', () => {
    expect(matches(banyan, { ward: 'galolhu', species: 'ficus-benghalensis', status: 'standing' })).toBe(true)
    expect(matches(banyan, { ward: 'galolhu', status: 'lost' })).toBe(false)
  })
})

describe('sorting', () => {
  it('puts the newest first, and trees with no street last', () => {
    const plain = tree({})
    expect(sortTrees([plain, banyan], 'newest', 'en').map((t) => t.id)).toEqual(['MLE-0002', 'MLE-0001'])
    expect(sortTrees([plain, banyan], 'street', 'en').map((t) => t.id)).toEqual(['MLE-0002', 'MLE-0001'])
  })
})

describe('lost trees', () => {
  it('groups them by the year they were lost, with unknown dates at the end', () => {
    const years = lossesByYear([lost('MLE-0003', ''), lost('MLE-0004', '2025'), banyan, lost('MLE-0005', '2026-07'), lost('MLE-0006', '2026-08')])
    expect(years.map(([year, trees]) => [year, trees.map((t) => t.id)])).toEqual([[2026, ['MLE-0006', 'MLE-0005']], [2025, ['MLE-0004']], [null, ['MLE-0003']]])
  })
  it('counts every status', () => expect(countByStatus([banyan, lost('MLE-0003', '')])).toEqual({ standing: 1, lost: 1, cutback: 0, threatened: 0, relocated: 0 }))
})

describe('names', () => {
  it('puts the reader’s language first', () => {
    const [english, dhivehi] = [namesOf(banyan, 'en'), namesOf(banyan, 'dv')]
    expect(english[0]).toEqual(dhivehi[1])
    expect(dhivehi[0]!.lang).toMatch(/^dv/)
  })
  it('uses the local name when the species is not known', () => expect(namesOf(tree({ calledLocally: 'Kaani' }), 'en')).toEqual([{ text: 'Kaani' }]))
})

describe('the words', () => {
  it('has the same words in both languages, with the same blanks to fill', () => {
    expect(Object.keys(dv).sort()).toEqual(Object.keys(en).sort())
    const blanks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect([key, blanks(dv[key])]).toEqual([key, blanks(en[key])])
  })
  it('has a name for every status, ward and reason', () => {
    for (const key of [...STATUSES.map((s) => `status.${s}`), ...WARDS.map((w) => `ward.${w}`), ...REASONS.map((r) => `reason.${r}`)]) expect(en).toHaveProperty([key])
  })
})

describe('the published data', () => {
  const register = JSON.parse(readFileSync(new URL('../../public/data/trees.json', import.meta.url), 'utf8')) as Register
  it('only names species, wards and statuses the app knows', () => {
    const ids = new Set(register.trees.map((t) => t.id))
    expect(ids.size).toBe(register.trees.length)
    for (const one of register.trees) {
      expect(one.id).toMatch(/^[A-Z]{3}-\d{4,6}$/)
      expect(STATUSES).toContain(one.status)
      if (one.ward) expect(WARDS).toContain(one.ward)
      if (one.species) expect(SPECIES.map((s) => s.id)).toContain(one.species)
      if (one.lat !== null) expect(one.lat > 4.1 && one.lat < 4.3 && one.lng! > 73.4 && one.lng! < 73.6).toBe(true)
    }
  })
  it('has every photograph it names', () => {
    for (const photo of register.trees.flatMap((t) => t.photos))
      for (const path of [photo.src, photo.thumb]) expect(readFileSync(new URL(`../../public/${path}`, import.meta.url)).length).toBeGreaterThan(1000)
  })
})
