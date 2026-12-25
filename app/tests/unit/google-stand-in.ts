import { readFileSync } from 'node:fs'
import vm from 'node:vm'

/** A small imitation of the Google services the script uses, and of GitHub, so it can be tested without either. */

type Row = string[]

class Sheet {
  rows: Row[] = []
  max = 1000
  constructor(readonly name: string) {}
  getName() { return this.name }
  getMaxRows() { return this.max }
  insertRowsAfter(_: number, n: number) { this.max += n }
  getLastRow() {
    let last = this.rows.length
    while (last && !this.rows[last - 1]?.some(Boolean)) last--
    return last
  }
  getLastColumn() { return Math.max(0, ...this.rows.map((r) => r.length)) }
  setFrozenRows() {}
  getDataRange() { return this.getRange(1, 1, this.getLastRow(), this.getLastColumn()) }
  getRange(row: number, column: number, height = 1, width = 1) {
    if (row + height - 1 > this.max) throw new Error('outside the sheet')
    const range = {
      setNumberFormat: () => range,
      setFontWeight: () => range,
      setValues: (values: unknown[][]) => {
        if (values.length !== height || values[0]!.length !== width) throw new Error('the values do not fit the range')
        values.forEach((line, y) => line.forEach((value, x) => this.write(row + y, column + x, value)))
        return range
      },
      setValue: (value: unknown) => (this.write(row, column, value), range),
      getDisplayValues: () => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => this.rows[row + y - 1]?.[column + x - 1] ?? '')),
      getValues: () => range.getDisplayValues(),
    }
    return range
  }
  private write(row: number, column: number, value: unknown) {
    const text = String(value)
    if (/^[=+]/.test(text)) throw new Error(`this would run as a formula: ${text}`)
    if (text.length > 50_000) throw new Error('too long for one cell')
    while (this.rows.length < row) this.rows.push([])
    const line = this.rows[row - 1]!
    while (line.length < column) line.push('')
    line[column - 1] = text
  }
}

const signed = (bytes: Uint8Array) => Array.from(bytes, (b) => (b > 127 ? b - 256 : b))
const blob = (bytes: number[], type = 'image/jpeg', name = '') => ({
  getBytes: () => bytes.slice(),
  getContentType: () => type,
  getAs: () => blob(bytes, 'image/jpeg', name),
  setName: (n: string) => blob(bytes, type, n),
  getName: () => name,
})

export function makeGoogle({ admin = 'owner@example.com', visitor = '' } = {}) {
  const sheets = new Map<string, Sheet>([['Sheet1', new Sheet('Sheet1')]])
  const props = new Map<string, string>()
  const cache = new Map<string, string>()
  const files = new Map<string, { bytes: number[]; name: string; trashed: boolean }>()
  const mail: { to: string; subject: string; body: string }[] = []
  const seen: { method: string; path: string }[] = []
  const state = { visitor, github: 'up' as 'up' | 'down' | 'badkey', moveOnce: 0, locked: false }

  // GitHub: one branch, whose files are kept by path
  const register = readFileSync(new URL('../../public/data/trees.json', import.meta.url), 'utf8')
  const repo = new Map<string, Buffer>([
    ['app/public/data/trees.json', Buffer.from(register)],
    ['app/public/photos/MLE-0018-1.jpg', readFileSync(new URL('../../public/photos/MLE-0018-1.jpg', import.meta.url))],
    ['app/public/photos/MLE-0018-1-s.jpg', readFileSync(new URL('../../public/photos/MLE-0018-1-s.jpg', import.meta.url))],
    ['app/src/data/species.json', readFileSync(new URL('../../src/data/species.json', import.meta.url))],
    ['README.md', Buffer.from('untouched')],
  ])
  const commits: string[] = []
  const blobs = new Map<string, Buffer>()
  const trees = new Map<string, { path: string; sha: string | null }[]>()
  let head = 'c0'
  let n = 0

  const answer = (code: number, value: unknown) => ({
    getResponseCode: () => code,
    getContentText: () => (Buffer.isBuffer(value) ? value.toString('utf8') : JSON.stringify(value)),
    getBlob: () => blob(signed(value as Buffer)),
  })
  const fetch = (url: string, options: { method?: string; payload?: string; headers?: Record<string, string> } = {}) => {
    const raw = /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/(.+)$/.exec(url)
    if (raw) {
      const file = repo.get(raw[1]!)
      if (!file) throw new Error('404')
      return answer(200, file)
    }
    const path = url.replace('https://api.github.com/repos/Kenaa/Trees-of-Maldives/', '')
    if (path === url) throw new Error(`unexpected address ${url}`)
    const method = options.method ?? 'get'
    seen.push({ method, path })
    if (state.github === 'down') return answer(503, {})
    if (state.github === 'badkey' || options.headers?.Authorization !== 'Bearer key') return answer(401, {})
    const body = options.payload ? JSON.parse(options.payload) : {}
    if (method === 'get' && path === 'git/ref/heads/main') return answer(200, { object: { sha: head } })
    if (method === 'get' && path.startsWith('git/commits/')) return answer(200, { tree: { sha: `tree-${head}` } })
    if (method === 'get' && path.startsWith('contents/')) return answer(200, repo.get(path.slice(9).split('?')[0]!))
    if (method === 'post' && path === 'git/blobs') {
      const sha = `b${++n}`
      blobs.set(sha, Buffer.from(body.content, body.encoding === 'base64' ? 'base64' : 'utf8'))
      return answer(201, { sha })
    }
    if (method === 'post' && path === 'git/trees') {
      const sha = `t${++n}`
      trees.set(sha, body.tree)
      return answer(201, { sha })
    }
    if (method === 'post' && path === 'git/commits') {
      if (body.parents[0] !== head) throw new Error('wrong parent')
      const sha = `c${++n}`
      trees.set(sha, trees.get(body.tree)!)
      commits.push(body.message)
      return answer(201, { sha })
    }
    if (method === 'patch' && path === 'git/refs/heads/main') {
      if (body.force) throw new Error('must never force')
      if (state.moveOnce > 0) {
        state.moveOnce--
        head = `c${++n}`
        commits.pop()
        return answer(422, {})
      }
      for (const entry of trees.get(body.sha)!) {
        if (entry.sha === null) {
          if (!repo.delete(entry.path)) return answer(422, {})
        } else repo.set(entry.path, blobs.get(entry.sha)!)
      }
      head = body.sha
      return answer(200, {})
    }
    throw new Error(`unexpected ${method} ${path}`)
  }

  const folder = {
    getId: () => 'folder',
    createFile: (b: ReturnType<typeof blob>) => {
      const id = `file${files.size + 1}`
      files.set(id, { bytes: b.getBytes(), name: b.getName(), trashed: false })
      return { getId: () => id }
    },
  }
  const book = {
    getId: () => 'book',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/book',
    getSheets: () => [...sheets.values()],
    getSheetByName: (name: string) => sheets.get(name) ?? null,
    insertSheet: (name: string) => {
      const sheet = new Sheet(name)
      sheets.set(name, sheet)
      return sheet
    },
    deleteSheet: (sheet: Sheet) => void sheets.delete(sheet.name),
  }
  const old = new Sheet('Tree submissions')
  const context = vm.createContext({
    console: { log() {}, warn() {}, error() {} },
    SpreadsheetApp: {
      create: () => book,
      openById: (id: string) => (id === 'book' ? book : { getSheets: () => [old] }),
      flush() {},
    },
    DriveApp: {
      createFolder: () => folder,
      getFolderById: () => folder,
      getFileById: (id: string) => {
        const file = files.get(id)
        if (!file) throw new Error('no such file')
        return { getBlob: () => blob(file.bytes), getThumbnail: () => null, setTrashed: () => (file.trashed = true) }
      },
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key: string) => props.get(key) ?? null,
        setProperty: (key: string, value: string) => void props.set(key, String(value)),
        deleteProperty: (key: string) => void props.delete(key),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (key: string) => cache.get(key) ?? null,
        put: (key: string, value: string) => void cache.set(key, value),
        remove: (key: string) => void cache.delete(key),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          if (state.locked) throw new Error('locked twice')
          state.locked = true
        },
        releaseLock: () => void (state.locked = false),
      }),
    },
    MailApp: { sendEmail: (to: string, subject: string, body: string) => void mail.push({ to, subject, body }) },
    Session: { getActiveUser: () => ({ getEmail: () => state.visitor }), getEffectiveUser: () => ({ getEmail: () => admin }) },
    UrlFetchApp: { fetch },
    Utilities: {
      base64Decode: (text: string) => {
        if (/[^A-Za-z0-9+/=]/.test(text)) throw new Error('not base64')
        return signed(Buffer.from(text, 'base64'))
      },
      base64Encode: (bytes: number[]) => Buffer.from(bytes.map((b) => b & 255)).toString('base64'),
      newBlob: (bytes: number[], type: string, name: string) => blob(bytes, type, name),
      formatDate: (date: Date, _zone: string, pattern: string) => {
        const text = new Date(date.getTime() + 5 * 3600_000).toISOString()
        return pattern.length > 10 ? text.slice(0, 16).replace('T', ' ') : text.slice(0, 10)
      },
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text: string) => ({ text, setMimeType() { return this } }),
    },
    HtmlService: {
      createHtmlOutputFromFile: (name: string) => ({ page: name, setTitle() { return this }, addMetaTag() { return this } }),
    },
  })
  vm.runInContext(readFileSync(new URL('../../google/Code.gs', import.meta.url), 'utf8'), context)

  const run = <T = any>(name: string, ...values: unknown[]): T => {
    context.__values = structuredClone(values)
    const result = vm.runInContext(`${name}.apply(null, __values)`, context)
    // google.script.run copies what it returns in the same way
    return result === undefined ? (undefined as T) : JSON.parse(JSON.stringify(result))
  }
  const as = <T = any>(who: string, name: string, ...values: unknown[]): T => {
    const before = state.visitor
    state.visitor = who
    try {
      return run<T>(name, ...values)
    } finally {
      state.visitor = before
    }
  }
  return {
    admin, props, cache, files, mail, seen, state, repo, commits, old,
    rows: (name: string) => {
      const [head = [], ...rest] = sheets.get(name)?.rows ?? []
      return rest.map((row) => Object.fromEntries(head.map((key, i) => [key, row[i] ?? ''])))
    },
    sheet: (name: string) => sheets.get(name)!,
    post: (body: unknown) => JSON.parse(run<{ text: string }>('doPost', { postData: { contents: JSON.stringify(body) } }).text),
    postText: (contents: string) => JSON.parse(run<{ text: string }>('doPost', { postData: { contents } }).text),
    page: (who: string) => as(who, 'doGet'),
    asAdmin: <T = any>(name: string, ...values: unknown[]) => as<T>(admin, name, ...values),
    as,
    published: () => JSON.parse(repo.get('app/public/data/trees.json')!.toString('utf8')) as { updated: string; trees: any[] },
  }
}
