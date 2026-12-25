import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Map as MapLibre, setWorkerUrl, type PaddingOptions } from 'maplibre-gl'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { CITY_BOUNDS, MALE_BOUNDS } from '../config'
import { useLanguage } from '../i18n'
import { useTheme } from '../lib/look'
import { drawImage, mapStyle } from '../lib/map-style'
import type { MappedTree, Tree } from '../lib/types'

setWorkerUrl(workerUrl)

export type Spot = { lat: number; lng: number }
export type Hit = { kind: 'tree' | 'mapped'; id: string; spot: Spot }
export type MapHandle = { flyTo: (spot: Spot, zoom?: number) => void }

type Props = {
  label: string
  ref?: Ref<MapHandle>
  start?: Spot & { zoom: number }
  trees?: Tree[]
  mapped?: MappedTree[]
  selected?: string | null
  me?: Spot | null
  satellite?: boolean
  padding?: PaddingOptions
  /** A picture of a place rather than a map to use. */
  still?: boolean
  onSelect?: (hit: Hit | null) => void
  /** Called when a person moves the map, not when the app does. */
  onMove?: (centre: Spot, zoom: number) => void
  className?: string
}

const NO_TREES: Tree[] = []
const NO_MAPPED: MappedTree[] = []
const [west, south, east, north] = CITY_BOUNDS

export default function MapView({
  label,
  ref,
  start,
  trees = NO_TREES,
  mapped = NO_MAPPED,
  selected = null,
  me = null,
  satellite = false,
  padding,
  still = false,
  onSelect,
  onMove,
  className,
}: Props) {
  const { lang, t } = useLanguage()
  const theme = useTheme()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibre | null>(null)
  const [failed, setFailed] = useState(false)
  const handlers = useRef({ onSelect, onMove })
  useEffect(() => {
    handlers.current = { onSelect, onMove }
  })

  const style = () => mapStyle({ theme, lang, satellite, trees, mapped, selected, me })

  useEffect(() => {
    let made: MapLibre
    try {
      made = new MapLibre({
        container: box.current!,
        style: style(),
        ...(start ? { center: [start.lng, start.lat] as [number, number], zoom: start.zoom } : { bounds: MALE_BOUNDS, fitBoundsOptions: { padding } }),
        minZoom: 11.5,
        maxZoom: 20,
        maxBounds: [west - 0.05, south - 0.05, east + 0.05, north + 0.05],
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        interactive: !still,
        fadeDuration: 0,
      })
    } catch {
      // no WebGL on this device
      setFailed(true)
      return
    }
    map.current = made
    if (padding) made.setPadding(padding)
    made.touchZoomRotate.disableRotation()
    made.keyboard.disableRotation()
    made.getCanvas().setAttribute('aria-label', label)
    if (still) made.getCanvas().setAttribute('role', 'img')
    made.setMissingStyleImageResolver(async (id) => {
      const drawn = await drawImage(id)
      if (drawn && !made.hasImage(id)) made.addImage(id, drawn.image, { pixelRatio: drawn.pixelRatio })
    })

    made.on('click', ({ point, originalEvent }) => {
      if (originalEvent.defaultPrevented) return
      const near = made.queryRenderedFeatures(
        [
          [point.x - 14, point.y - 14],
          [point.x + 14, point.y + 14],
        ],
        { layers: ['trees', 'mapped'] },
      )
      const hit = near.find((f) => f.layer.id === 'trees') ?? near[0]
      if (!hit || hit.geometry.type !== 'Point') return handlers.current.onSelect?.(null)
      const [lng, lat] = hit.geometry.coordinates as [number, number]
      handlers.current.onSelect?.({ kind: hit.layer.id === 'trees' ? 'tree' : 'mapped', id: String(hit.properties.id), spot: { lat, lng } })
    })
    made.on('mousemove', ({ point }) => {
      if (!handlers.current.onSelect) return
      made.getCanvas().style.cursor = made.queryRenderedFeatures(point, { layers: ['trees', 'mapped'] }).length ? 'pointer' : ''
    })
    made.on('moveend', (event) => {
      if (!('originalEvent' in event) || !event.originalEvent) return
      const { lat, lng } = made.getCenter()
      handlers.current.onMove?.({ lat, lng }, made.getZoom())
    })
    return () => {
      made.remove()
      map.current = null
    }
    // the map is made once; everything that changes goes through the style below
  }, [])

  const drawn = useRef(false)
  useEffect(() => {
    if (!drawn.current) {
      drawn.current = true
      return
    }
    map.current?.setStyle(style(), { diff: true })
    map.current?.getCanvas().setAttribute('aria-label', label)
  }, [theme, lang, satellite, trees, mapped, selected, me, label])

  useImperativeHandle(ref, () => ({
    flyTo: ({ lat, lng }, zoom) => {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      map.current?.easeTo({ center: [lng, lat], zoom: Math.max(zoom ?? 0, map.current.getZoom()), duration: calm ? 0 : 500 })
    },
  }))

  return (
    <div className={`relative overflow-hidden bg-ground ${className ?? ''}`}>
      {failed ? (
        <p className="m-0 flex h-full items-center justify-center p-8 text-center text-balance">{t('map.failed')}</p>
      ) : (
        <div ref={box} dir="ltr" className="absolute! inset-0" />
      )}
    </div>
  )
}

/** Both sources ask to be named wherever the map is shown. */
export function MapCredit({ satellite, className }: { satellite?: boolean; className?: string }) {
  const { t } = useLanguage()
  return (
    <div className={`pointer-events-none ${className ?? ''}`}>
      <p dir="ltr" lang="en" className="m-0 rounded-md bg-ground px-1.5 text-[0.6875rem] leading-relaxed text-muted">
        {satellite ? t('map.creditSatellite') : t('map.credit')}
      </p>
    </div>
  )
}
