import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Check, ErrorText, TextField } from '../components/Fields'
import { Icon } from '../components/Icon'
import type { MapHandle } from '../components/MapView'
import { Picker, type Option } from '../components/Picker'
import { Loading } from '../components/Shell'
import { SpeciesField } from '../components/SpeciesField'
import { useToast } from '../components/Toast'
import { TreeMark } from '../components/TreeMark'
import { MALE_CENTRE, MAX_PHOTOS } from '../config'
import { pick, translate, useLanguage, type Key } from '../i18n'
import { emptyDraft, nextDraft, OTHER_ISLAND, problems, readDraft, STEP_OF, toPayload, writeDraft, type Draft, type Kind, type Problem } from '../lib/draft'
import { MONTHS, splitPlace } from '../lib/format'
import { usePage } from '../lib/hooks'
import { canSend, keep, sendAll } from '../lib/outbox'
import { preparePhoto, type LocalPhoto } from '../lib/photos'
import { loadRegister } from '../lib/register'
import { REASONS, WARDS, type Reason, type Tree } from '../lib/types'

const MapView = lazy(() => import('../components/MapView'))
const MapCredit = lazy(() => import('../components/MapView').then((m) => ({ default: m.MapCredit })))

const STEPS = 4
const number = (text: string | null) => (text && Number.isFinite(Number(text)) ? Number(text) : null)

/** Opens the unfinished record on this phone, unless the link is about a different tree. */
async function open(params: URLSearchParams): Promise<Draft> {
  const saved = await readDraft()
  const change = params.get('change') ?? ''
  const osm = params.get('osm') ?? ''
  const [lat, lng] = [number(params.get('lat')), number(params.get('lng'))]
  if (saved && saved.change === change && (!osm || saved.osm === osm)) return saved
  const pin = lat !== null && lng !== null ? { lat, lng } : null
  return { ...(saved ? nextDraft(saved) : emptyDraft()), change, osm, pin }
}

export default function AddPage() {
  const [params] = useSearchParams()
  const [first, setFirst] = useState<Draft | null>(null)
  const about = `${params.get('change') ?? ''}|${params.get('osm') ?? ''}`
  useEffect(() => {
    let current = true
    setFirst(null)
    void open(params).then((draft) => current && setFirst(draft))
    return () => void (current = false)
  }, [about])
  return first ? <Form key={first.id} first={first} /> : <Loading />
}

function Form({ first }: { first: Draft }) {
  const { t, to, lang } = useLanguage()
  const [draft, setDraft] = useState(first)
  const [params, setParams] = useSearchParams()
  const step = Math.min(STEPS, Math.max(1, Math.trunc(number(params.get('step')) ?? 1)))
  const [shown, setShown] = useState<Problem[]>([])
  const [sending, setSending] = useState(false)
  const [storage, setStorage] = useState(false)
  const [subject, setSubject] = useState<Tree | null>(null)
  const navigate = useNavigate()
  const titles: Key[] = [draft.change ? 'add.kindChange' : 'add.kind', 'add.where', 'add.species', 'add.before']
  const title = t(titles[step - 1]!)
  const heading = usePage(title)
  const set = useCallback((changes: Partial<Draft>) => setDraft((now) => ({ ...now, ...changes })), [])

  useEffect(() => {
    const timer = setTimeout(() => void writeDraft(draft), 400)
    return () => clearTimeout(timer)
  }, [draft])

  useEffect(() => {
    if (!draft.change) return
    loadRegister().then(
      (register) => {
        const tree = register.trees.find((one) => one.id === draft.change) ?? null
        setSubject(tree)
        if (!tree) return
        setDraft((now) => ({
          ...now,
          pin: now.pin ?? (tree.lat !== null && tree.lng !== null ? { lat: tree.lat, lng: tree.lng } : null),
          place: now.place || tree.place.en || tree.place.dv || '',
          ward: now.ward || (tree.island ? OTHER_ISLAND : (tree.ward ?? '')),
          island: now.island || (tree.island ?? ''),
        }))
      },
      () => {},
    )
  }, [draft.change])

  const go = (next: number) => {
    void writeDraft(draft)
    setParams((now) => {
      const all = new URLSearchParams(now)
      all.set('step', String(next))
      return all
    })
  }
  useEffect(() => {
    scrollTo(0, 0)
    if (history.state?.idx > 0) heading.current?.focus({ preventScroll: true })
  }, [step, heading])

  /** Puts the reader on the first thing to fix. */
  const point = (found: Problem[]) => {
    setShown(found)
    const at = STEP_OF[found[0]!]
    if (at !== step) go(at)
    setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(), 60)
  }

  const next = async () => {
    const found = problems(draft, step)
    if (found.length) return point(found)
    setShown([])
    if (step < STEPS) return go(step + 1)
    setSending(true)
    setStorage(false)
    try {
      await keep(toPayload(draft, lang), draft.photos)
    } catch {
      setStorage(true)
      setSending(false)
      return
    }
    await writeDraft(nextDraft(draft))
    let outcome = 'waiting'
    if (!canSend()) outcome = 'off'
    else if (navigator.onLine) outcome = (await sendAll().catch(() => null))?.get(draft.id) ?? 'failed'
    if (outcome === 'waiting' && navigator.onLine) outcome = 'failed'
    navigate(to(outcome === 'refused' ? '/waiting' : `/sent?as=${outcome}`), { replace: true })
  }

  const error = (problem: Problem) => (shown.includes(problem) && problems(draft).includes(problem) ? t(`err.${problem}`) : undefined)
  const close = () => {
    void writeDraft(draft)
    if (step > 1) navigate(-1)
    else if (history.state?.idx > 0) navigate(-1)
    else navigate(to('/'))
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!sending) void next()
      }}
      className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 bg-page px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-[48px_1fr_48px] items-center">
        <button type="button" className="round" aria-label={step === 1 ? t('add.close') : t('back')} onClick={close}>
          <Icon name={step === 1 ? 'close' : 'back'} size={24} flip={step > 1} />
        </button>
        <span className="text-center text-base font-bold">{t('add.step', { n: step, total: STEPS })}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 rounded-full ${n <= step ? 'bg-action' : 'bg-idle'}`} />)}
      </div>
      <h1 ref={heading} tabIndex={-1} className="m-0 text-3xl leading-[1.15] font-extrabold tracking-[-0.01em] text-balance lang-dv:text-[1.75rem] lang-dv:leading-snug">{title}</h1>
      {subject && step === 1 && (
        <p className="m-0 text-base">{t('add.changeFor', { id: subject.id, place: splitPlace(pick(subject.place, lang)?.text ?? '').street })}</p>
      )}

      {step === 1 && <StepKind draft={draft} set={set} />}
      {step === 2 && <StepWhere draft={draft} set={set} error={error} />}
      {step === 3 && <StepDetails draft={draft} set={set} />}
      {step === 4 && <StepSend draft={draft} set={set} error={error} />}

      <div className="mt-auto flex flex-col gap-3 pt-2">
        {step === 1 && <p className="m-0 text-center text-[0.9375rem] text-balance text-muted">{t('add.offline')}</p>}
        <div role="alert">{storage && <ErrorText>{t('err.storage')}</ErrorText>}</div>
        <button type="submit" className="btn-main" aria-disabled={sending}>
          {step < STEPS ? t('add.next') : sending ? t('add.sending') : t('add.send')}
        </button>
      </div>
    </form>
  )
}

type StepProps = { draft: Draft; set: (changes: Partial<Draft>) => void }
type Errors = { error: (problem: Problem) => string | undefined }

const KINDS: Kind[] = ['standing', 'cutback', 'lost']

function StepKind({ draft, set }: StepProps) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState('')
  const photos = useRef(draft.photos)
  photos.current = draft.photos

  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    setTrouble('')
    const list = [...files]
    const room = MAX_PHOTOS - photos.current.length
    if (list.length > room) setTrouble(t('err.photoCount', { max: MAX_PHOTOS }))
    // one at a time: several full-size pictures at once can be too much for a phone
    for (const file of list.slice(0, room)) {
      try {
        const photo = await preparePhoto(file)
        set({ photos: (photos.current = [...photos.current, photo]) })
      } catch {
        setTrouble(t('err.photoType'))
      }
    }
    setBusy(false)
  }
  const input = (icon: 'camera' | 'image', label: string, camera: boolean) => (
    <label className="relative flex h-22 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[1.25rem] bg-card text-base font-bold has-focus-visible:outline-3 has-focus-visible:outline-ink">
      <Icon name={icon} size={28} />
      {label}
      <input
        type="file"
        accept="image/*"
        multiple={!camera}
        {...(camera ? { capture: 'environment' as const } : {})}
        disabled={busy}
        onChange={(e) => {
          void add(e.target.files)
          e.target.value = ''
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  )
  return (
    <>
      <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
        <legend className="sr-only">{draft.change ? t('add.kindChange') : t('add.kind')}</legend>
        {KINDS.map((kind) => (
          <label key={kind} className="grid min-h-18 cursor-pointer grid-cols-[22px_minmax(0,1fr)_36px] items-center gap-x-3.5 rounded-[1.25rem] bg-card px-4 py-2.5 text-[1.0625rem] font-bold has-checked:bg-selected has-checked:inset-ring-[2.5px] has-checked:inset-ring-action has-focus-visible:outline-3 has-focus-visible:outline-ink">
            <input type="radio" name="kind" className="dot size-5.5" checked={draft.status === kind} onChange={() => set({ status: kind })} />
            <span>{t(`add.${kind}`)}</span>
            <TreeMark status={kind} size={36} />
          </label>
        ))}
      </fieldset>
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="m-0 text-xl font-extrabold">{t('add.photos')}</h2>
          <p className="m-0 text-base text-muted">{t('add.photosHint', { max: MAX_PHOTOS })}</p>
        </div>
        {draft.photos.length > 0 && (
          <ul className="m-0 grid list-none grid-cols-3 gap-2.5 p-0">
            {draft.photos.map((photo, i) => (
              <li key={photo.id} className="relative aspect-square">
                <Thumb photo={photo} />
                <button type="button" aria-label={t('add.photoRemove', { n: i + 1 })} onClick={() => set({ photos: draft.photos.filter((p) => p.id !== photo.id) })} className="absolute end-0 top-0 flex size-11 items-center justify-center">
                  <span className="flex size-8 items-center justify-center rounded-full bg-action text-on-action"><Icon name="close" size={18} weight={2.6} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {draft.photos.length < MAX_PHOTOS && (
          <div className="grid grid-cols-2 gap-2.5">
            {input('camera', t('add.take'), true)}
            {input('image', t('add.choose'), false)}
          </div>
        )}
        <div role="status">
          {busy && <p className="m-0">{t('add.photoBusy')}</p>}
          <ErrorText>{trouble}</ErrorText>
        </div>
      </section>
    </>
  )
}

function Thumb({ photo }: { photo: LocalPhoto }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const made = URL.createObjectURL(new Blob([photo.thumb], { type: 'image/jpeg' }))
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [photo])
  return <img src={url} alt="" className="h-full w-full rounded-2xl object-cover" />
}

function StepWhere({ draft, set, error }: StepProps & Errors) {
  const { t } = useLanguage()
  const toast = useToast()
  const map = useRef<MapHandle>(null)
  const [busy, setBusy] = useState(false)
  const elsewhere = draft.ward === OTHER_ISLAND
  const [start] = useState(() => ({ ...(draft.pin ?? MALE_CENTRE), zoom: draft.pin ? 18 : 15.5 }))

  const locate = () => {
    if (!navigator.geolocation) return toast(t('add.geoFailed'))
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const pin = { lat: coords.latitude, lng: coords.longitude }
        set({ pin })
        map.current?.flyTo(pin, 18.5)
        setBusy(false)
      },
      () => {
        setBusy(false)
        toast(t('add.geoFailed'))
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    )
  }
  return (
    <>
      <div className="relative h-64 overflow-hidden rounded-[1.25rem]">
        <Suspense fallback={<div className="h-full bg-ground" />}>
          <MapView ref={map} label={t('add.mapLabel')} className="h-full" start={start} onMove={(pin) => set({ pin })} />
          <MapCredit className="absolute end-2 bottom-2" />
        </Suspense>
        <svg width="44" height="54" viewBox="0 0 44 54" aria-hidden="true" className={`pointer-events-none absolute start-1/2 bottom-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2 ${draft.pin ? '' : 'opacity-70'}`}>
          <path d="M22 53C22 53 40 34 40 20A18 18 0 0 0 4 20C4 34 22 53 22 53z" className="fill-action stroke-ground" strokeWidth="1.5" />
          <circle cx="22" cy="20" r="7" className="fill-on-action" />
        </svg>
      </div>
      <p role="status" className="-mt-1 mb-0 text-center text-base text-muted">
        {draft.pin ? (
          <>
            <b className="text-ink">{t('add.pinSet')}</b>{' '}
            <button type="button" className="min-h-11 px-2 text-ink underline" onClick={() => set({ pin: null })}>{t('add.pinClear')}</button>
          </>
        ) : (
          t('add.drag')
        )}
      </p>
      <button type="button" className="btn min-h-12 bg-card text-[1.0625rem]" onClick={locate} aria-disabled={busy}>
        <Icon name="locate" size={20} />
        {busy ? t('add.geoBusy') : t('add.geo')}
      </button>
      <TextField id="place" label={t('add.place')} value={draft.place} onChange={(place) => set({ place })} error={error('where')} />
      <Picker
        label={t('add.ward')}
        value={draft.ward}
        placeholder={t('add.wardPick')}
        onChange={(ward) => set({ ward })}
        options={[...WARDS.map((w) => ({ id: w as string, name: t(`ward.${w}`) })), { id: OTHER_ISLAND, name: t('add.wardOther') }]}
      />
      {elsewhere && <TextField id="island" label={t('add.island')} value={draft.island} onChange={(island) => set({ island })} error={error('island')} max={80} />}
    </>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

function StepDetails({ draft, set }: StepProps) {
  const { t, lang } = useLanguage()
  const thisYear = new Date().getFullYear()
  const unknown: Option = { id: 'none', name: t('add.unknown') }
  const choose = (key: 'year' | 'month' | 'day') => (id: string) => set({ [key]: id === 'none' ? '' : id })
  return (
    <>
      <SpeciesField species={draft.species} text={draft.speciesText} onChange={(species, speciesText) => set({ species, speciesText })} />
      {draft.status !== 'standing' && (
        <>
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-xl font-extrabold">{t('add.when')}</legend>
            <p className="m-0 text-[0.9375rem] text-muted">{t('add.whenHint')}</p>
            <div className="grid grid-cols-3 gap-2">
              <Picker label={t('add.year')} value={draft.year} placeholder="–" onChange={choose('year')} options={[unknown, ...Array.from({ length: 60 }, (_, i) => ({ id: String(thisYear - i), name: String(thisYear - i) }))]} />
              <Picker label={t('add.month')} value={draft.month} placeholder="–" onChange={choose('month')} options={[unknown, ...MONTHS[lang].map((name, i) => ({ id: pad(i + 1), name }))]} />
              <Picker label={t('add.day')} value={draft.day} placeholder="–" onChange={choose('day')} options={[unknown, ...Array.from({ length: 31 }, (_, i) => ({ id: pad(i + 1), name: String(i + 1) }))]} />
            </div>
          </fieldset>
          <Picker label={t('add.why')} value={draft.reason} placeholder={t('reason.unknown')} onChange={(reason) => set({ reason: reason as Reason })} options={REASONS.filter((r) => r !== 'relocated').map((r) => ({ id: r, name: t(`reason.${r}`) }))} />
        </>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="notes" className="text-xl font-extrabold">{t('add.notes')}</label>
        <p id="notes-hint" className="m-0 text-[0.9375rem] text-muted">{t('add.notesHint')}</p>
        <textarea id="notes" dir="auto" aria-describedby="notes-hint" rows={4} maxLength={3000} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} className="field py-3" />
      </div>
      <Check id="private" checked={draft.privateLand} onChange={(privateLand) => set({ privateLand })}>{t('add.private')}</Check>
    </>
  )
}

function StepSend({ draft, set, error }: StepProps & Errors) {
  const { t } = useLanguage()
  return (
    <>
      <TextField id="name" label={t('add.name')} hint={t('add.nameHint')} value={draft.name} onChange={(name) => set({ name })} autoComplete="name" max={80} />
      <TextField id="email" type="email" label={t('add.email')} hint={t('add.emailHint')} value={draft.email} onChange={(email) => set({ email })} autoComplete="email" error={error('email')} max={120} />
      <div hidden>
        <label>
          {translate('en', 'close')}
          <input tabIndex={-1} autoComplete="off" value={draft.website} onChange={(e) => set({ website: e.target.value })} />
        </label>
      </div>
      <Panel>
        {draft.photos.length > 0 && <Check id="people" checked={draft.people} onChange={(people) => set({ people })} error={error('people')}>{t('add.people')}</Check>}
        <Check id="consent" checked={draft.consent} onChange={(consent) => set({ consent })} error={error('consent')}>{t('add.consent')}</Check>
      </Panel>
    </>
  )
}

const Panel = ({ children }: { children: ReactNode }) => <div className="panel flex flex-col gap-3 py-3">{children}</div>
