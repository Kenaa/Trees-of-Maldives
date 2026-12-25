import { useLanguage } from '../i18n'
import type { useFilters } from '../lib/filters'
import { countByStatus } from '../lib/register'
import type { Status, Tree } from '../lib/types'
import { Icon } from './Icon'
import { TreeMark } from './TreeMark'

type Props = { of: ReturnType<typeof useFilters> }

export function SearchBox({ of }: Props) {
  const { t } = useLanguage()
  return (
    <div role="search" className="flex h-12 items-center gap-2.5 rounded-full bg-card px-4 text-ink has-focus-visible:outline-3 has-focus-visible:outline-ink">
      <Icon name="search" size={20} />
      <input
        type="search"
        enterKeyHint="search"
        aria-label={t('search')}
        placeholder={t('search')}
        value={of.filters.q}
        onChange={(e) => of.set({ q: e.target.value })}
        className="h-full min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none [&::-webkit-search-cancel-button]:appearance-none"
      />
      {of.filters.q && (
        <button type="button" aria-label={t('filter.clear')} onClick={() => of.set({ q: null })} className="-me-2.5 flex size-11 items-center justify-center">
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  )
}

const ORDER: Status[] = ['standing', 'lost', 'cutback', 'threatened', 'relocated']

export function StatusChips({ of, trees, all, children }: Props & { trees: Tree[]; all?: boolean; children?: React.ReactNode }) {
  const { t } = useLanguage()
  const counts = countByStatus(trees)
  const now = of.filters.status
  return (
    <div role="group" aria-label={t('filter.label')} className="scroll-row py-1">
      {all && (
        <button type="button" className="chip" aria-pressed={!now} onClick={() => of.set({ status: null })}>
          {t('all')}
          <span className="font-medium">{trees.length}</span>
        </button>
      )}
      {ORDER.filter((s) => counts[s] > 0 || s === now || s === 'standing' || s === 'lost').map((s) => (
        <button key={s} type="button" className="chip" aria-pressed={now === s} onClick={() => of.set({ status: now === s ? null : s })}>
          <span className={now === s ? 'flex rounded-full bg-card p-0.5' : 'contents'}>
            <TreeMark status={s} size={now === s ? 16 : 18} />
          </span>
          {t(`status.${s}`)}
          <span className="font-medium">{counts[s]}</span>
        </button>
      ))}
      {children}
    </div>
  )
}
