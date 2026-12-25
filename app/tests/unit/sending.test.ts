import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyDraft, nextDraft, problems, toPayload, type Draft } from '../../src/lib/draft'

vi.mock('../../src/config', async (original) => ({ ...(await original<object>()), SUBMIT_URL: 'https://script.google.com/macros/s/test/exec' }))
const { keep, listWaiting, sendAll } = await import('../../src/lib/outbox')
const { store } = await import('../../src/lib/store')

const good = (from: Partial<Draft> = {}) => emptyDraft({ pin: { lat: 4.17, lng: 73.5 }, consent: true, ...from })
const photo = { id: 'p', full: new Uint8Array([255, 216, 1]).buffer, thumb: new Uint8Array([255, 216, 2]).buffer }

describe('checking the form', () => {
  it('needs a pin or a street, and permission', () => {
    expect(problems(emptyDraft())).toEqual(['where', 'consent'])
    expect(problems(emptyDraft({ place: 'Majeedhee Magu', consent: true }))).toEqual([])
    expect(problems(good())).toEqual([])
  })
  it('asks about people only when there are photographs', () => {
    expect(problems(good({ photos: [photo] }))).toEqual(['people'])
    expect(problems(good({ photos: [photo], people: true }))).toEqual([])
  })
  it('asks which island, and for a whole email address', () => expect(problems(good({ ward: 'other', email: 'nope' }))).toEqual(['island', 'email']))
  it('does not ask where a known tree is', () => expect(problems(emptyDraft({ change: 'MLE-0018', consent: true }))).toEqual([]))
  it('only mentions the steps already reached', () => expect(problems(emptyDraft(), 2)).toEqual(['where']))
})

describe('what is sent', () => {
  it('leaves out the date and reason for a standing tree', () => {
    const draft = good({ year: '2026', month: '07', day: '08', reason: 'storm' })
    expect(toPayload(draft, 'en')).toMatchObject({ date: '', reason: '' })
    expect(toPayload({ ...draft, status: 'lost' }, 'en')).toMatchObject({ date: '2026-07-08', reason: 'storm' })
  })
  it('never sends a day without its month', () => expect(toPayload(good({ status: 'lost', year: '2026', day: '08' }), 'en').date).toBe('2026'))
  it('sends an island or a ward, not both', () => {
    expect(toPayload(good({ ward: 'other', island: ' Fuvahmulah ' }), 'dv')).toMatchObject({ ward: '', island: 'Fuvahmulah', lang: 'dv' })
    expect(toPayload(good({ ward: 'galolhu', island: 'left over' }), 'en')).toMatchObject({ ward: 'galolhu', island: '' })
  })
  it('starts the next record with the same name, and nothing else', () => {
    const next = nextDraft(good({ name: 'Aisha', email: 'a@b.mv', notes: 'old', consent: true }))
    expect(next).toMatchObject({ name: 'Aisha', email: 'a@b.mv', notes: '', consent: false, pin: null })
  })
})

describe('records waiting on the phone', () => {
  const answers = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
  beforeEach(() => vi.stubGlobal('fetch', answers))
  afterEach(async () => {
    answers.mockReset()
    await (await store()).clear('outbox')
  })
  const save = async (n = 1) => {
    const ids: string[] = []
    for (let i = 0; i < n; i++) {
      const draft = good({ photos: [photo], people: true })
      await keep(toPayload(draft, 'en'), draft.photos, new Date(2026, 0, i + 1))
      ids.push(draft.id)
    }
    return ids
  }
  const say = (value: unknown) => answers.mockResolvedValueOnce(Response.json(value))

  it('sends a record with its photographs, then forgets it', async () => {
    const [id] = await save()
    say({ ok: true })
    expect((await sendAll()).get(id!)).toBe('sent')
    const [, init] = answers.mock.calls[0]!
    expect(JSON.parse(init.body as string)).toMatchObject({ id, photos: [{ full: '/9gB', thumb: '/9gC' }] })
    // anything else would make the browser ask Google first, and Google does not answer that
    expect((init.headers as Record<string, string>)['Content-Type']).toMatch(/^text\/plain/)
    expect(await listWaiting()).toEqual([])
  })
  it.each([
    ['there is no signal', () => answers.mockRejectedValueOnce(new TypeError('offline'))],
    ['Google sends a page instead of an answer', () => answers.mockResolvedValueOnce(new Response('<html>'))],
    ['the script is busy', () => say({ ok: false, retry: true, error: 'busy' })],
  ])('keeps everything, and stops, when %s', async (_, fail) => {
    const [first] = await save(2)
    fail()
    expect([...(await sendAll())]).toEqual([[first, 'waiting']])
    expect(answers).toHaveBeenCalledTimes(1)
    expect(await listWaiting()).toHaveLength(2)
  })
  it('keeps a refused record with the reason, and does not send it again by itself', async () => {
    const [bad, fine] = await save(2)
    say({ ok: false, error: 'photoType' })
    say({ ok: true })
    expect([...(await sendAll())]).toEqual([[bad, 'refused'], [fine, 'sent']])
    expect(await listWaiting()).toMatchObject([{ id: bad, refused: 'photoType' }])
    await sendAll()
    expect(answers).toHaveBeenCalledTimes(2)
    say({ ok: true })
    await sendAll(true)
    expect(await listWaiting()).toEqual([])
  })
})
