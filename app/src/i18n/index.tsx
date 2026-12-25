import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { I18nProvider } from 'react-aria-components'
import { useLocation } from 'react-router'
import type { Lang, Text } from '../lib/types'
import { dv } from './dv'
import { en, type Key } from './en'

export type { Key }

const STRINGS = { en, dv }
export const STORED_LANG = 'lang'

export function translate(lang: Lang, key: Key, values: Record<string, string | number> = {}) {
  return STRINGS[lang][key].replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all))
}

export const langOf = (pathname: string): Lang => (/^\/dv(\/|$)/.test(pathname) ? 'dv' : 'en')
export const withoutLang = (pathname: string) => pathname.replace(/^\/dv(?=\/|$)/, '') || '/'

/** Picks the reader's language, or the other one when a record has only that. */
export function pick(text: Text | undefined, lang: Lang) {
  const other = lang === 'en' ? 'dv' : 'en'
  const own = text?.[lang]?.trim()
  if (own) return { text: own, lang }
  const fallback = text?.[other]?.trim()
  return fallback ? { text: fallback, lang: other as Lang } : null
}

type Value = {
  lang: Lang
  dir: 'ltr' | 'rtl'
  t: (key: Key, values?: Record<string, string | number>) => string
  /** Turns an app path into one that keeps the current language. */
  to: (path: string) => string
  /** The same page in the other language. */
  other: string
}

const Context = createContext<Value | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation()
  const lang = langOf(pathname)
  const value = useMemo<Value>(() => {
    const here = withoutLang(pathname)
    return {
      lang,
      dir: lang === 'dv' ? 'rtl' : 'ltr',
      t: (key, values) => translate(lang, key, values),
      to: (path) => (lang === 'dv' ? '/dv' + (path === '/' ? '' : path) : path),
      other: (lang === 'dv' ? here : '/dv' + (here === '/' ? '' : here)) + search,
    }
  }, [lang, pathname, search])

  useEffect(() => {
    document.documentElement.lang = value.lang
    document.documentElement.dir = value.dir
  }, [value])

  return (
    <Context value={value}>
      <I18nProvider locale={lang === 'dv' ? 'dv-MV' : 'en-GB'}>{children}</I18nProvider>
    </Context>
  )
}

export function useLanguage() {
  const value = useContext(Context)
  if (!value) throw new Error('useLanguage needs a LanguageProvider')
  return value
}
