import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'
import { asset } from '../config'
import { ARROW, CANOPY, HALF } from './mark'
import type { Lang, MappedTree, Status, Tree } from './types'

export type Theme = 'light' | 'dark'

const COLOURS = {
  light: {
    sea: '#dfe9e7', land: '#f7f9f6', green: '#dcebdd', building: '#d6dcd6', road: '#ffffff',
    card: '#ffffff', ink: '#0b1613', leaf: '#136b4c', shine: '#3e9a6f', warn: '#b4500a', halo: '#f7f9f6',
  },
  dark: {
    sea: '#050a09', land: '#1a2823', green: '#1d4234', building: '#3a4c45', road: '#111c18',
    card: '#1d2a26', ink: '#ffffff', leaf: '#4fd396', shine: '#a4f0ca', warn: '#ff9a4d', halo: '#0b1311',
  },
} as const

type Options = {
  theme: Theme
  lang: Lang
  satellite: boolean
  trees: Tree[]
  mapped: MappedTree[]
  selected: string | null
  me: { lat: number; lng: number } | null
}

const points = (list: { id: string; lat: number; lng: number; image: string; top: number }[]) => ({
  type: 'geojson' as const,
  data: {
    type: 'FeatureCollection' as const,
    features: list.map(({ id, lat, lng, image, top }) => ({
      type: 'Feature' as const,
      properties: { id, image, top },
      geometry: { type: 'Point' as const, coordinates: [lng, lat] },
    })),
  },
})

const grow = (small: number, large: number): ExpressionSpecification => [
  'interpolate', ['linear'], ['zoom'], 13, small, 18, large,
]

/** The whole map in one object, so a change of language, colours or trees is just a new style. */
export function mapStyle({ theme, lang, satellite, trees, mapped, selected, me }: Options): StyleSpecification {
  const c = COLOURS[theme]
  const placed = trees.filter((t): t is Tree & { lat: number; lng: number } => t.lat !== null && t.lng !== null)
  return {
    version: 8,
    sources: {
      land: { type: 'geojson', data: asset('map/land.json') },
      green: { type: 'geojson', data: asset('map/green.json') },
      buildings: { type: 'geojson', data: asset('map/buildings.json') },
      streets: { type: 'geojson', data: asset('map/streets.json') },
      satellite: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 19,
      },
      mapped: points(mapped.map((t) => ({ ...t, image: `mapped|${theme}|${t.id === selected}`, top: 0 }))),
      trees: points(
        placed.map((t) => ({ ...t, image: `${t.status}|${theme}|${t.id === selected}`, top: t.id === selected ? 1 : 0 })),
      ),
      me: points(me ? [{ id: 'me', ...me, image: `me|${theme}|false`, top: 0 }] : []),
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': c.sea } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': c.land } },
      { id: 'green', type: 'fill', source: 'green', paint: { 'fill-color': c.green } },
      {
        id: 'streets',
        type: 'line',
        source: 'streets',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': c.road,
          'line-width': [
            'interpolate', ['exponential', 1.7], ['zoom'],
            13, ['match', ['get', 'w'], 2, 2, 1, 1, 0.5],
            19, ['match', ['get', 'w'], 2, 26, 1, 14, 5],
          ],
        },
      },
      {
        id: 'buildings',
        type: 'fill',
        source: 'buildings',
        minzoom: 13,
        paint: { 'fill-color': c.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.75, 15, 1] },
      },
      {
        id: 'satellite',
        type: 'raster',
        source: 'satellite',
        layout: { visibility: satellite ? 'visible' : 'none' },
      },
      {
        id: 'street-names',
        type: 'symbol',
        source: 'streets',
        minzoom: 15.5,
        filter: ['any', ['has', 'en'], ['has', 'dv']],
        layout: {
          'symbol-placement': 'line-center',
          'icon-image': [
            'concat', 'street|', satellite ? 'dark' : theme, '|',
            lang === 'dv' ? ['coalesce', ['get', 'dv'], ['get', 'en']] : ['coalesce', ['get', 'en'], ['get', 'dv']],
          ],
          'icon-rotation-alignment': 'map',
          'icon-keep-upright': true,
          'icon-padding': 12,
          'symbol-sort-key': ['-', 0, ['get', 'w']],
        },
      },
      {
        id: 'mapped',
        type: 'symbol',
        source: 'mapped',
        layout: {
          'icon-image': ['get', 'image'],
          'icon-size': grow(0.3, 1),
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      },
      { id: 'me', type: 'symbol', source: 'me', layout: { 'icon-image': ['get', 'image'], 'icon-allow-overlap': true } },
      {
        id: 'trees',
        type: 'symbol',
        source: 'trees',
        layout: {
          'icon-image': ['get', 'image'],
          'icon-size': grow(0.7, 1.15),
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['get', 'top'],
        },
      },
    ],
  }
}

const SCALE = 2
type Drawn = { image: ImageData; pixelRatio: number }

function sheet(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): Drawn {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * SCALE)
  canvas.height = Math.ceil(height * SCALE)
  const g = canvas.getContext('2d')!
  g.scale(SCALE, SCALE)
  draw(g)
  return { image: g.getImageData(0, 0, canvas.width, canvas.height), pixelRatio: SCALE }
}

function mark(kind: Status | 'mapped' | 'me', theme: Theme, selected: boolean): Drawn {
  const c = COLOURS[theme]
  const size = selected ? 48 : kind === 'mapped' ? 26 : 34
  return sheet(size, size, (g) => {
    g.scale(size / 24, size / 24)
    if (kind === 'me') {
      g.beginPath()
      g.arc(12, 12, 6, 0, 7)
      g.fillStyle = '#1769d2'
      g.strokeStyle = '#ffffff'
      g.lineWidth = 2.5
      g.fill()
      g.stroke()
      return
    }
    const canopy = new Path2D(CANOPY)
    // a pale edge keeps the sign readable over buildings and satellite pictures
    if (kind !== 'mapped' || selected) {
      g.strokeStyle = c.card
      g.lineWidth = 3.4
      g.lineJoin = 'round'
      g.stroke(canopy)
    }
    const solid = kind === 'standing' || kind === 'mapped'
    g.fillStyle = solid ? c.leaf : kind === 'threatened' ? c.warn : c.card
    g.fill(canopy)
    g.strokeStyle = kind === 'cutback' ? c.leaf : c.ink
    g.lineWidth = 1.8
    if (kind === 'mapped') {
      g.beginPath()
      g.arc(11, 11, 4, 0, 7)
      g.fillStyle = c.shine
      g.fill()
    } else if (kind === 'threatened') {
      g.beginPath()
      g.arc(12, 12, 3, 0, 7)
      g.fillStyle = c.card
      g.fill()
    } else if (kind === 'cutback') {
      g.stroke(canopy)
      g.fillStyle = c.leaf
      g.fill(new Path2D(HALF))
    } else if (kind === 'lost') {
      g.setLineDash([2.6, 2.2])
      g.stroke(canopy)
      g.beginPath()
      g.arc(12, 12, 2.4, 0, 7)
      g.fillStyle = c.ink
      g.fill()
    } else if (kind === 'relocated') {
      g.stroke(canopy)
      g.lineCap = 'round'
      g.stroke(new Path2D(ARROW))
    }
  })
}

/** Street names are drawn by the browser itself, because the map library cannot shape Dhivehi or load Faruma. */
function street(name: string, theme: Theme): Drawn {
  const c = COLOURS[theme]
  const dhivehi = /[\u0780-\u07bf]/.test(name)
  const font = `600 ${dhivehi ? 14 : 12}px ${dhivehi ? 'Faruma' : 'Madefor'}, sans-serif`
  const ruler = document.createElement('canvas').getContext('2d')!
  ruler.font = font
  return sheet(ruler.measureText(name).width + 8, 24, (g) => {
    g.font = font
    g.direction = dhivehi ? 'rtl' : 'ltr'
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    g.lineJoin = 'round'
    g.lineWidth = 3.5
    g.strokeStyle = c.halo
    g.fillStyle = c.ink
    const x = (ruler.measureText(name).width + 8) / 2
    g.strokeText(name, x, dhivehi ? 15 : 16)
    g.fillText(name, x, dhivehi ? 15 : 16)
  })
}

export async function drawImage(id: string): Promise<Drawn | null> {
  const [kind, theme, rest] = id.split('|') as [string, Theme, string]
  if (!theme) return null
  if (kind !== 'street') return mark(kind as Status, theme, rest === 'true')
  await Promise.all([document.fonts.load('600 12px Madefor', 'A'), document.fonts.load('14px Faruma', 'ހ')])
  return street(rest, theme)
}
