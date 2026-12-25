import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../i18n'
import { loadMappedTrees, loadRegister } from './register'
import type { MappedTree, Register } from './types'

type State = { register: Register | null; failed: boolean; retry: () => void }

export function useRegister(): State {
  const [register, setRegister] = useState<Register | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback((fresh: boolean) => {
    setFailed(false)
    loadRegister(fresh).then(setRegister, () => setFailed(true))
  }, [])
  useEffect(() => load(false), [load])
  return { register, failed, retry: () => load(true) }
}

const NONE: MappedTree[] = []
export function useMappedTrees() {
  const [mapped, setMapped] = useState(NONE)
  useEffect(() => {
    loadMappedTrees().then(setMapped, () => setMapped(NONE))
  }, [])
  return mapped
}

/** Names the page, and moves the reading position to its heading when a person arrives from another page. */
export function usePage(title: string) {
  const { t } = useLanguage()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = title === t('app') ? title : `${title} | ${t('app')}`
  }, [title, t])
  useEffect(() => {
    if (history.state?.idx > 0) heading.current?.focus({ preventScroll: true })
  }, [])
  return heading
}
