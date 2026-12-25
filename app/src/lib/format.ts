import type { Lang, Text } from './types'

export const MONTHS: Record<Lang, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  dv: ['ޖަނަވަރީ', 'ފެބްރުއަރީ', 'މާރިޗު', 'އޭޕްރީލް', 'މޭ', 'ޖޫން', 'ޖުލައި', 'އޯގަސްޓު', 'ސެޕްޓެމްބަރު', 'އޮކްޓޫބަރު', 'ނޮވެމްބަރު', 'ޑިސެމްބަރު'],
}

/** Reads '2026', '2026-07' or '2026-07-08'. Anything else is treated as not known. */
export function dateParts(date: string | undefined) {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date ?? '')
  if (!match) return null
  const month = match[2] ? Number(match[2]) : null
  const day = match[3] ? Number(match[3]) : null
  if (month !== null && (month < 1 || month > 12)) return null
  if (day !== null && (day < 1 || day > 31)) return null
  return { year: Number(match[1]), month, day }
}

export function formatDate(date: string | undefined, lang: Lang, { year = true } = {}) {
  const parts = dateParts(date)
  if (!parts) return ''
  const words = [parts.day, parts.month && MONTHS[lang][parts.month - 1], year || !parts.month ? parts.year : null]
  return words.filter(Boolean).join(' ')
}

/** 'Hushnuheenaa Magu, in front of Seera' is a street and a landmark. */
export function splitPlace(place: string) {
  const at = place.search(/[,،]/)
  if (at < 0) return { street: place, detail: '' }
  const detail = place.slice(at + 1).trim()
  return { street: place.slice(0, at).trim(), detail: detail.charAt(0).toUpperCase() + detail.slice(1) }
}

export const hasText = (text?: Text) => Boolean(text?.en?.trim() || text?.dv?.trim())
