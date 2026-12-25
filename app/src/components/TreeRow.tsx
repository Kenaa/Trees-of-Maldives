import { Link } from 'react-router'
import { pick, useLanguage } from '../i18n'
import { splitPlace } from '../lib/format'
import { namesOf } from '../lib/register'
import type { Tree } from '../lib/types'
import { TreeMark } from './TreeMark'

export function TreeNames({ tree }: { tree: Tree }) {
  const { lang, t } = useLanguage()
  const [main, other] = namesOf(tree, lang)
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 text-[1.1875rem] leading-snug">
      <span className="font-bold" lang={main?.lang ?? lang}>{main?.text ?? t('tree.unidentified')}</span>
      {other && <span className="text-base text-muted" lang={other.lang}>{other.text}</span>}
    </span>
  )
}

export function TreePlace({ tree }: { tree: Tree }) {
  const { lang, t } = useLanguage()
  const place = pick(tree.place, lang)
  const ward = tree.ward ? t(`ward.${tree.ward}` as 'ward.henveiru') : tree.island
  if (!place) return <>{ward ?? t('tree.notRecorded')}</>
  return <span lang={place.lang}>{splitPlace(place.text).street}</span>
}

export function TreeRow({ tree }: { tree: Tree }) {
  const { t, to } = useLanguage()
  return (
    <Link
      to={to(`/tree/${tree.id}`)}
      className="grid min-h-[4.375rem] grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-x-3.5 py-1.5 text-ink no-underline"
    >
      <TreeMark status={tree.status} />
      <span className="flex min-w-0 flex-col">
        <TreeNames tree={tree} />
        <span className="text-base text-muted">
          <TreePlace tree={tree} />
        </span>
      </span>
      <span className={`text-[0.9375rem] font-bold whitespace-nowrap ${tree.status === 'threatened' ? 'text-warn-text' : ''}`}>
        {t(`status.${tree.status}`)}
      </span>
    </Link>
  )
}
