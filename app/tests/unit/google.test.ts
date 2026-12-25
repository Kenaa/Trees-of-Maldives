import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDraft, toPayload, type Draft } from '../../src/lib/draft'
import { makeGoogle } from './google-stand-in'

const jpeg = readFileSync(new URL('../../public/photos/MLE-0018-1-s.jpg', import.meta.url))
/** The same picture with a place and camera note, as a phone writes it, and something added after the end. */
const withNotes = Buffer.concat([
  jpeg.subarray(0, 2),
  Buffer.from([0xff, 0xe1, 0, 18]), Buffer.from('Exif\0\0GPS 4.1755'),
  jpeg.subarray(2),
  Buffer.from('<script>after the picture</script>'),
])
const photo = { full: withNotes.toString('base64'), thumb: jpeg.toString('base64') }

const record = (from: Partial<Draft> = {}, photos: unknown[] = []) => ({
  ...toPayload(emptyDraft({ pin: { lat: 4.1755, lng: 73.5093 }, place: 'Majeedhee Magu', ward: 'galolhu', consent: true, people: true, photos: photos as [], ...from }), 'en'),
  photos,
})

let google: ReturnType<typeof makeGoogle>
beforeEach(() => {
  google = makeGoogle()
  google.asAdmin('setup')
  google.props.set('GITHUB_TOKEN', 'key')
  google.seen.length = 0
})
const only = () => google.asAdmin('adminOverview').fresh[0].id

describe('setup', () => {
  it('makes the tabs, removes the empty one and copies in the published trees', () => {
    expect(google.sheet('Sheet1')).toBeUndefined()
    expect(google.rows('Trees').map((t) => t.id)).toEqual(['MLE-0018'])
    expect(google.props.get('ADMINS')).toBe(google.admin)
  })
  it('can be run again without making a second copy', () => {
    google.asAdmin('setup')
    expect(google.rows('Trees')).toHaveLength(1)
  })
  it('publishes nothing when nothing has changed', () => {
    expect(google.asAdmin('adminPublish')).toEqual({ published: true })
    expect(google.commits).toEqual([])
  })
  it('cannot be run by a visitor', () => {
    expect(() => google.as('', 'setup')).toThrow()
    expect(() => google.as('stranger@example.com', 'importOld')).toThrow()
  })
})

describe('receiving a record', () => {
  it('saves the record and its photographs, and publishes nothing', () => {
    expect(google.post(record({ name: 'Aisha', email: 'aisha@example.com' }, [photo]))).toEqual({ ok: true })
    const [row] = google.rows('Submissions')
    expect(row).toMatchObject({ state: 'new', place: 'Majeedhee Magu', ward: 'galolhu', name: 'Aisha', email: 'aisha@example.com', lat: '4.1755' })
    expect(JSON.parse(row!.photos!)).toHaveLength(1)
    expect(google.seen).toEqual([])
  })
  it('keeps one copy when the phone sends the same record twice', () => {
    const body = record({}, [photo])
    google.post(body)
    const files = google.files.size
    expect(google.post(body)).toEqual({ ok: true })
    expect(google.rows('Submissions')).toHaveLength(1)
    expect(google.files.size).toBe(files)
  })
  it('takes the place and camera notes out of photographs, and anything after the picture', () => {
    google.post(record({}, [photo]))
    const saved = google.files.get(JSON.parse(google.rows('Submissions')[0]!.photos!)[0].full)!
    const bytes = Buffer.from(saved.bytes.map((b) => b & 255))
    expect(bytes.includes('GPS')).toBe(false)
    expect(bytes.includes('script')).toBe(false)
    expect(bytes.equals(jpeg)).toBe(true)
  })
  it('never lets text run as a formula, and gives the text back as it was', () => {
    google.post(record({ place: '=IMPORTXML("http://bad")', notes: '+1 tree', name: '-x' }))
    expect(google.rows('Submissions')[0]!.place!.startsWith('\u200b=')).toBe(true)
    expect(google.asAdmin('adminSubmission', only())).toMatchObject({ place: '=IMPORTXML("http://bad")', notes: '+1 tree' })
  })
  it('drops what it does not know and shortens what is too long', () => {
    google.post({ ...record({ notes: 'x'.repeat(9000) }), ward: 'nowhere', reason: 'magic', species: '../../x', state: 'approved', result: 'MLE-0001' })
    expect(google.rows('Submissions')[0]).toMatchObject({ ward: '', reason: '', species: '', state: 'new', result: '', notes: 'x'.repeat(3000) })
  })
  it.each([
    ['consent', { consent: false }],
    ['where', { pin: null, place: ' ' }],
  ] as [string, Partial<Draft>][])('refuses a record with no %s', (error, from) => {
    expect(google.post(record(from))).toEqual({ ok: false, error })
    expect(google.rows('Submissions')).toEqual([])
  })
  it('refuses files that are not photographs', () => {
    const page = Buffer.from('<html>').toString('base64')
    expect(google.post(record({}, [{ full: page, thumb: page }]))).toEqual({ ok: false, error: 'photoType' })
    expect(google.post(record({}, Array(6).fill(photo)))).toEqual({ ok: false, error: 'photoType' })
    expect(google.post(record({}, [{ full: jpeg.subarray(0, 900).toString('base64'), thumb: photo.thumb }]))).toEqual({ ok: false, error: 'photoType' })
  })
  it('answers a program that fills the hidden field, and keeps nothing', () => {
    expect(google.post(record({ website: 'http://spam' }))).toEqual({ ok: true })
    expect(google.rows('Submissions')).toEqual([])
  })
  it('asks the phone to try again when it is busy or broken', () => {
    google.cache.set(`n${Math.floor(Date.now() / 3600_000)}`, '120')
    expect(google.post(record())).toMatchObject({ ok: false, retry: true })
    expect(google.postText('not json')).toMatchObject({ ok: false, retry: true })
  })
  it('throws the photographs away when the record cannot be saved', () => {
    google.sheet('Submissions').getLastColumn = () => { throw new Error('Google is having a bad day') }
    const before = google.files.size
    expect(google.post(record({}, [photo]))).toMatchObject({ ok: false, retry: true })
    expect([...google.files.values()].slice(before).every((f) => f.trashed)).toBe(true)
    expect(google.state.locked).toBe(false)
  })
  it('sends one short email in half an hour, with nothing from the record in it', () => {
    google.post(record({ place: 'Secret place', name: 'Aisha' }))
    google.post(record())
    expect(google.mail).toHaveLength(1)
    expect(JSON.stringify(google.mail)).not.toMatch(/Secret|Aisha/)
  })
})

describe('the dashboard', () => {
  it('opens only for the people who run the register', () => {
    expect(google.page(google.admin)).toMatchObject({ page: 'Admin' })
    expect(google.page('')).not.toHaveProperty('page')
    expect(google.page('stranger@example.com')).not.toHaveProperty('page')
  })
  it.each(['adminOverview', 'adminThumbs', 'adminSubmission', 'adminDecide', 'adminHide', 'adminPublish'])('%s refuses everyone else', (name) => {
    for (const who of ['', 'stranger@example.com']) expect(() => google.as(who, name, 'x', true)).toThrow(/Only the people/)
  })
  it('has no other function a visitor could call', () => {
    const code = readFileSync(new URL('../../google/Code.gs', import.meta.url), 'utf8')
    const open = [...code.matchAll(/^function (\w+)/gm)].map((m) => m[1]!).filter((name) => !name.endsWith('_'))
    expect(open.sort()).toEqual(['adminDecide', 'adminHide', 'adminOverview', 'adminPublish', 'adminSubmission', 'adminThumbs', 'doGet', 'doPost', 'importOld', 'setup'])
  })
  it('points out trees within 25 metres', () => {
    google.post(record({ pin: { lat: 4.17597, lng: 73.5134 } }))
    expect(google.asAdmin('adminSubmission', only()).nearby).toEqual([{ id: 'MLE-0018', place: 'Hushnuheenaa Magu, in front of Seera', metres: 7 }])
  })
})

describe('approving', () => {
  it('puts a new tree on the site in one commit, without the email address', () => {
    google.post(record({ name: 'Aisha', email: 'aisha@example.com', species: 'ficus-benghalensis', notes: 'ބޮޑު ގަހެއް' }, [photo]))
    expect(google.asAdmin('adminDecide', only(), true, { verified: true })).toEqual({ published: true, treeId: 'MLE-0019' })
    const tree = google.published().trees.at(-1)
    expect(tree).toMatchObject({
      id: 'MLE-0019', status: 'standing', verified: true, species: 'ficus-benghalensis', place: { en: 'Majeedhee Magu' }, ward: 'galolhu',
      lat: 4.1755, lng: 73.5093, notes: { dv: 'ބޮޑު ގަހެއް' }, credit: 'Aisha', history: [],
      photos: [{ src: 'photos/MLE-0019-1.jpg', thumb: 'photos/MLE-0019-1-s.jpg', credit: 'Aisha' }],
    })
    expect(google.repo.get('app/public/photos/MLE-0019-1.jpg')!.equals(jpeg)).toBe(true)
    expect(google.repo.get('README.md')!.toString()).toBe('untouched')
    expect(google.commits).toEqual(['Publish MLE-0019'])
    expect([...google.repo.values()].some((file) => file.includes('aisha@example.com'))).toBe(false)
    expect(google.props.has('DIRTY')).toBe(false)
  })
  it('leaves the other trees exactly as they were', () => {
    const before = google.published().trees[0]
    google.post(record())
    google.asAdmin('adminDecide', only(), true, {})
    expect(google.published().trees[0]).toEqual(before)
  })
  it('does not send photographs again the next time', () => {
    google.post(record({}, [photo]))
    google.asAdmin('adminDecide', only(), true, {})
    google.seen.length = 0
    google.post(record({}, [photo]))
    google.asAdmin('adminDecide', only(), true, {})
    expect(google.seen.filter((s) => s.path === 'git/blobs')).toHaveLength(3)
  })
  it('publishes the corrections made on the review page', () => {
    google.post(record({ place: 'Majeedi magu', name: 'A' }))
    google.asAdmin('adminDecide', only(), true, { place: 'Majeedhee Magu', status: 'lost', date: '2026-07', reason: 'storm', name: '' })
    const tree = google.published().trees.at(-1)
    expect(tree).toMatchObject({ place: { en: 'Majeedhee Magu' }, status: 'lost', history: [{ status: 'lost', date: '2026-07', reason: 'storm' }] })
    expect(tree).not.toHaveProperty('credit')
  })
  it('stops at a date it cannot read and keeps the record waiting', () => {
    google.post(record())
    expect(() => google.asAdmin('adminDecide', only(), true, { status: 'lost', date: 'last July' })).toThrow(/Write the date/)
    expect(google.asAdmin('adminOverview').fresh).toHaveLength(1)
    expect(google.state.locked).toBe(false)
  })
  it('adds a change to the tree it is about and keeps what was there', () => {
    google.post(record({ change: 'MLE-0018', status: 'lost', year: '2026', month: '08', reason: 'construction', notes: 'The stump is gone too.' }, [photo]))
    const [change] = google.asAdmin('adminOverview').changes
    google.asAdmin('adminDecide', change.id, true, {})
    const tree = google.published().trees[0]
    expect(google.published().trees).toHaveLength(1)
    expect(tree.photos.map((p: { src: string }) => p.src)).toEqual(['photos/MLE-0018-1.jpg', 'photos/MLE-0018-2.jpg'])
    expect(tree.history.at(-1)).toEqual({ status: 'lost', date: '2026-08', reason: 'construction' })
    expect(tree.notes.en).toBe('At first they cut down the full canopy, then they took down the tree.\n\nThe stump is gone too.')
  })
  it('will not decide the same record twice', () => {
    google.post(record())
    const id = only()
    google.asAdmin('adminDecide', id, true, {})
    expect(() => google.asAdmin('adminDecide', id, true, {})).toThrow(/already/)
  })
  it('rejects without publishing', () => {
    google.post(record())
    google.asAdmin('adminDecide', only(), false)
    expect(google.rows('Submissions')[0]!.state).toBe('rejected')
    expect(google.seen).toEqual([])
  })
})

describe('publishing when something goes wrong', () => {
  it.each(['down', 'badkey'] as const)('keeps the approval when GitHub is %s, and sends it later', (trouble) => {
    google.post(record({}, [photo]))
    google.state.github = trouble
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: false, treeId: 'MLE-0019' })
    expect(google.asAdmin('adminOverview')).toMatchObject({ behind: true, fresh: [] })
    google.state.github = 'up'
    expect(google.asAdmin('adminPublish')).toEqual({ published: true })
    expect(google.asAdmin('adminOverview')).toMatchObject({ behind: false, problem: '' })
    expect(google.repo.has('app/public/photos/MLE-0019-1-s.jpg')).toBe(true)
  })
  it('starts again when the repository changed in the same second', () => {
    google.post(record())
    google.state.moveOnce = 2
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: true })
    expect(google.commits).toHaveLength(1)
  })
  it('names the row when the Sheet has a mistake in it, and changes nothing', () => {
    const sheet = google.sheet('Trees')
    sheet.getRange(2, sheet.rows[0]!.indexOf('status') + 1).setValue('gone')
    expect(google.asAdmin('adminPublish')).toMatchObject({ published: false, problem: expect.stringContaining('MLE-0018') })
    expect(google.commits).toEqual([])
  })
  it('refuses to publish when a tree has gone missing from the Sheet', () => {
    google.sheet('Trees').rows.splice(1, 1)
    google.post(record())
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ published: false, problem: expect.stringContaining('MLE-0018') })
    expect(google.published().trees).toHaveLength(1)
  })
})

describe('hiding a tree', () => {
  it('takes the tree and its photographs off the site, and puts both back', () => {
    expect(google.asAdmin('adminHide', 'MLE-0018', true)).toEqual({ published: true })
    expect(google.published().trees).toEqual([])
    expect(google.repo.has('app/public/photos/MLE-0018-1.jpg')).toBe(false)
    expect(google.asAdmin('adminHide', 'MLE-0018', false)).toEqual({ published: true })
    expect(google.published().trees[0].id).toBe('MLE-0018')
    expect(google.repo.has('app/public/photos/MLE-0018-1.jpg')).toBe(true)
  })
  it('never uses the number of a hidden tree again', () => {
    google.post(record())
    google.asAdmin('adminDecide', only(), true, {})
    google.asAdmin('adminHide', 'MLE-0019', true)
    google.post(record())
    expect(google.asAdmin('adminDecide', only(), true, {})).toMatchObject({ treeId: 'MLE-0020' })
  })
})

describe('bringing across the old Sheet', () => {
  it('puts each old record in the queue once', () => {
    google.old.rows = [
      ['Ref', 'Received', 'Recording', 'Species', 'Where', 'Ward', 'Lat', 'Lng', 'Happened when', 'Photos', 'Submitter'],
      ['T1', '2026-09-01 10:00', 'Cut down', '', 'Ameenee Magu', 'henveiru', '4.17', '73.51', '2026-08', 'https://drive.google.com/open?id=1Esf-Lz2qIvaVZ0-Jj_kdABoFMVU0Fj5Z', 'Ali'],
    ]
    google.asAdmin('importOld')
    google.asAdmin('importOld')
    const rows = google.rows('Submissions')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'old-T1', state: 'new', status: 'lost', place: 'Ameenee Magu', date: '2026-08' })
    expect(JSON.parse(rows[0]!.photos!)).toEqual([{ full: '1Esf-Lz2qIvaVZ0-Jj_kdABoFMVU0Fj5Z', small: '' }])
  })
})
