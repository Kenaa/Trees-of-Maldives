const PATHS = {
  back: 'M15 5l-7 7 7 7',
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5',
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 9.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17',
  share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v8h14v-8',
  close: 'M6 6l12 12M18 6L6 18',
  list: 'M4 6h16M4 12h16M4 18h16',
  map: 'M9 4L3.5 6.5v13L9 17l6 3 5.5-2.5v-13L15 7zM9 4v13M15 7v13',
  stump: 'M7 9v8l-2.5 3M17 9v8l2.5 3M12 6a5 2.5 0 1 0 0 5 5 2.5 0 0 0 0-5z',
  plus: 'M12 5v14M5 12h14',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11v5M12 7.8v.2',
  locate: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 2v4M12 18v4M2 12h4M18 12h4',
  layers: 'M12 4l9 5-9 5-9-5zM3 14.5l9 5 9-5',
  down: 'M6 9l6 6 6-6',
  sort: 'M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3',
  check: 'M5 12.5l4.5 4.5L19 7.5',
} as const

export type IconName = keyof typeof PATHS

/** `flip` mirrors arrows that point along the line of text, for Dhivehi. */
export function Icon({ name, size = 22, weight = 2, flip }: { name: IconName; size?: number; weight?: number; flip?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={flip ? 'shrink-0 rtl:-scale-x-100' : 'shrink-0'}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
