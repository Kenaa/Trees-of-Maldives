import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Draft } from './draft'
import type { Waiting } from './outbox'

interface Schema extends DBSchema {
  draft: { key: string; value: Draft }
  outbox: { key: string; value: Waiting }
}

let opening: Promise<IDBPDatabase<Schema>> | null = null

/** What the app keeps on the phone: one unfinished record, and finished ones that have not been sent. */
export function store() {
  if (!opening) {
    opening = openDB<Schema>('last-trees', 1, {
      upgrade(db) {
        db.createObjectStore('draft')
        db.createObjectStore('outbox', { keyPath: 'id' })
      },
      terminated: () => (opening = null),
    })
    opening.catch(() => (opening = null))
  }
  return opening
}
