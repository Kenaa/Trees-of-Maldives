import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SearchBox, StatusChips } from '../components/Filters'
import { Icon } from '../components/Icon'
import type { Hit, MapHandle, Spot } from '../components/MapView'
import { LoadFailed, Loading, OtherLanguage } from '../components/Shell'
import { useToast } from '../components/Toast'
import { TreeRow } from '../components/TreeRow'
import { useLanguage } from '../i18n'
import { useFilters } from '../lib/filters'
import { useMappedTrees, usePage, useRegister } from '../lib/hooks'
import { matches, sortTrees } from '../lib/register'
import type { Tree } from '../lib/types'

const MapView = lazy(() => import('../components/MapView'))
const MapCredit = lazy(() => import('../components/MapView').then((m) => ({ default: m.MapCredit })))

const NONE: Tree[] = []
/** Where the reader left the map, so coming back from a tree does not lose the place. */
let last: (Spot & { zoom: number }) | undefined

export default function MapPage() {
  const { t, to, lang } = useLanguage()
  const heading = usePage(t('app'))
  const { register, failed, retry } = useRegister()
  const mapped = useMappedTrees()
  const of = useFilters()
  const [params] = useSearchParams()
  const map = useRef<MapHandle>(null)
  const toast = useToast()
  const [satellite, setSatellite] = useState(false)
  const [me, setMe] = useState<Spot | null>(null)

  const all = register?.trees ?? NONE
  const asked = all.find((tree) => tree.id === params.get('tree'))
  const [picked, setPicked] = useState<Hit | null | undefined>()
  const hit: Hit | null =
    picked !== undefined
      ? picked
      : asked?.lat != null && asked.lng != null
        ? { kind: 'tree', id: asked.id, spot: { lat: asked.lat, lng: asked.lng } }
        : null

  const { q, status } = of.filters
  const shown = useMemo(() => sortTrees(all.filter((tree) => matches(tree, { q, status })), 'newest', lang), [all, q, status, lang])
  // trees nobody has recorded have no status or name, so a filter leaves them out
  const others = useMemo(() => (q || status ? [] : mapped), [q, status, mapped])
  const chosen = hit?.kind === 'tree' ? all.find((tree) => tree.id === hit.id) : undefined

  const locate = () => {
    if (!navigator.geolocation) return toast(t('map.locateFailed'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const spot = { lat: coords.latitude, lng: coords.longitude }
        setMe(spot)
        map.current?.flyTo(spot, 17)
      },
      () => toast(t('map.locateFailed')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    )
  }

  const start = asked && hit ? { ...hit.spot, zoom: 17.5 } : last
  const ready = register !== null || failed

  return (
    <div className="relative grid h-[calc(100dvh-5rem-env(safe-area-inset-bottom))] grid-rows-[minmax(0,1fr)_min(19.375rem,42dvh)] lg:h-dvh lg:grid-cols-[26rem_minmax(0,1fr)] lg:grid-rows-[auto_auto_minmax(0,1fr)] lg:bg-page">
      <div className="pointer-events-none absolute inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-10 flex flex-col gap-2 *:pointer-events-auto lg:static lg:col-start-1 lg:p-4 lg:pb-1">
        <div className="flex h-12 items-center justify-between rounded-full bg-bar px-4 text-on-bar">
          <h1 ref={heading} tabIndex={-1} className="m-0 text-lg font-extrabold">{t('app')}</h1>
          <OtherLanguage className="text-on-bar" />
        </div>
        <SearchBox of={of} />
      </div>

      <div className="relative row-start-1 -mb-6 lg:col-start-2 lg:row-span-3 lg:mb-0">
        <Suspense fallback={<div className="h-full bg-ground" />}>
          {ready && (
            <MapView
              ref={map}
              label={t('map.label')}
              className="h-full"
              start={start}
              padding={{ top: 124, bottom: 78, left: 0, right: 0 }}
              trees={shown}
              mapped={others}
              selected={hit?.id ?? null}
              me={me}
              satellite={satellite}
              onMove={(spot, zoom) => (last = { ...spot, zoom })}
              onSelect={(next) => {
                setPicked(next)
                if (next) map.current?.flyTo(next.spot)
              }}
            />
          )}
          <MapCredit satellite={satellite} className="absolute start-4 bottom-[5.5rem] lg:bottom-4" />
        </Suspense>
        <div className="absolute end-4 bottom-[5.5rem] flex flex-col gap-2 lg:bottom-4">
          <button type="button" className="round" aria-pressed={satellite} aria-label={satellite ? t('map.streets') : t('map.satellite')} onClick={() => setSatellite(!satellite)}>
            <Icon name={satellite ? 'map' : 'layers'} />
          </button>
          <button type="button" className="round" aria-label={t('map.locate')} onClick={locate}>
            <Icon name="locate" />
          </button>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-[calc(min(19.375rem,42dvh)+0.5rem)] lg:static lg:col-start-1 lg:row-start-2">
        <StatusChips of={of} trees={all} />
      </div>

      <section className="relative row-start-2 overflow-y-auto overscroll-contain rounded-t-3xl bg-card px-4 pt-3.5 pb-8 lg:col-start-1 lg:row-start-3 lg:mt-2 lg:rounded-none">
        {hit ? (
          <div role="status">
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-lg leading-7 font-extrabold">{chosen ? chosen.id : t('map.mappedTitle')}</h2>
              <button type="button" aria-label={t('close')} onClick={() => setPicked(null)} className="-my-2 -me-2.5 flex size-11 items-center justify-center">
                <Icon name="close" size={20} />
              </button>
            </div>
            {chosen ? (
              <TreeRow tree={chosen} />
            ) : (
              <>
                <p className="mt-1 mb-4">{t('map.mappedBody')}</p>
                <Link className="btn-main no-underline" to={to(`/add?${new URLSearchParams({ osm: hit.id, lat: String(hit.spot.lat), lng: String(hit.spot.lng) })}`)}>
                  {t('map.mappedAdd')}
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            {failed && <LoadFailed retry={retry} />}
            {!ready && <Loading />}
            {register && (
              <>
                <h2 className="m-0 text-lg leading-7 font-extrabold" aria-live="polite">
                  {shown.length === 1 ? t('count.one') : t('count.many', { n: shown.length })}
                </h2>
                {shown.length === 0 && <p className="mt-1">{t('filter.none')}</p>}
                <ul className="m-0 list-none p-0">
                  {shown.map((tree) => (
                    <li key={tree.id}><TreeRow tree={tree} /></li>
                  ))}
                </ul>
                {others.length > 0 && <p className="mt-2 mb-0 text-base text-muted">{t('map.mapped', { n: others.length })}</p>}
              </>
            )}
          </>
        )}
      </section>
    </div>
  )
}
