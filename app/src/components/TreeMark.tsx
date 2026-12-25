import { ARROW, CANOPY, HALF } from '../lib/mark'
import type { Status } from '../lib/types'

/** The sign for a tree's state. It is always shown beside the word, so it is hidden from screen readers. */
export function TreeMark({ status, size = 30 }: { status: Status; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="2 2 20 20" aria-hidden="true" className="shrink-0 overflow-visible">
      {status === 'standing' && <path d={CANOPY} className="fill-leaf" />}
      {status === 'threatened' && (
        <>
          <path d={CANOPY} className="fill-warn" />
          <circle cx="12" cy="12" r="3" className="fill-card" />
        </>
      )}
      {status === 'cutback' && (
        <>
          <path d={CANOPY} className="fill-card stroke-leaf" strokeWidth="1.8" />
          <path d={HALF} className="fill-leaf" />
        </>
      )}
      {status === 'lost' && (
        <>
          <path d={CANOPY} className="fill-card stroke-ink" strokeWidth="1.8" strokeDasharray="2.6 2.2" />
          <circle cx="12" cy="12" r="2.4" className="fill-ink" />
        </>
      )}
      {status === 'relocated' && (
        <>
          <path d={CANOPY} className="fill-card stroke-ink" strokeWidth="1.8" />
          <path d={ARROW} className="fill-none stroke-ink" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  )
}
