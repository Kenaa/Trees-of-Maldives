import { useSearchParams } from 'react-router'
import { SORTS, type Filters, type Sort } from './register'
import { STATUSES, type Status } from './types'

const oneOf = <T extends string>(list: readonly T[], value: string | null) => list.find((x) => x === value) ?? null

/** The search and filters live in the address, so a filtered list can be shared and survives the back button. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  const filters: Required<Filters> = {
    q: params.get('q') ?? '',
    status: oneOf<Status>(STATUSES, params.get('status')),
    ward: params.get('ward') ?? '',
    species: params.get('species') ?? '',
  }
  const sort: Sort = oneOf(SORTS, params.get('sort')) ?? 'newest'
  const set = (changes: Partial<Record<'q' | 'status' | 'ward' | 'species' | 'sort', string | null>>) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now)
        for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key)
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  const active = Boolean(filters.q || filters.status || filters.ward || filters.species)
  return { filters, sort, set, active, clear: () => set({ q: null, status: null, ward: null, species: null }) }
}
