import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import { LanguageProvider, STORED_LANG, useLanguage, withoutLang } from '../i18n'
import { startSending, useWaitingCount } from '../lib/outbox'
import { Icon, type IconName } from './Icon'
import { ToastProvider } from './Toast'

export default function Shell() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <Frame />
      </ToastProvider>
    </LanguageProvider>
  )
}

/** Pages that are one task or one record have their own buttons at the bottom, so the bar stays out of the way. */
const withoutBar = (path: string) => /^\/(add|tree|sent)(\/|$)/.test(path)

function Frame() {
  const { t, lang } = useLanguage()
  const path = withoutLang(useLocation().pathname)
  const bar = !withoutBar(path)
  useEffect(() => startSending(), [])
  useEffect(() => {
    try {
      localStorage.setItem(STORED_LANG, lang)
    } catch {
      // private browsing
    }
  }, [lang])
  return (
    <div className={`min-h-dvh lg:ps-24 ${bar ? 'pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0' : ''}`}>
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-action focus:px-5 focus:py-3 focus:text-on-action">
        {t('skip')}
      </a>
      <main id="content" tabIndex={-1} className="outline-none">
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
      <Bar phone={bar} />
      <Notices raised={bar} />
      <ScrollRestoration />
    </div>
  )
}

export function Loading() {
  const { t } = useLanguage()
  return <p className="p-4 text-center">{t('loading')}</p>
}

export function LoadFailed({ retry }: { retry: () => void }) {
  const { t } = useLanguage()
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <p className="m-0">{t('loadFailed')}</p>
      <button type="button" className="chip bg-soft" onClick={retry}>{t('tryAgain')}</button>
    </div>
  )
}

function Bar({ phone }: { phone: boolean }) {
  const { t, to } = useLanguage()
  const item = (path: string, icon: IconName, label: string) => (
    <NavLink
      to={to(path)}
      end={path === '/'}
      className="group flex min-h-15 flex-col items-center justify-end gap-1 rounded-xl text-[0.8125rem] leading-5 font-medium text-ink no-underline aria-[current=page]:font-extrabold"
    >
      <span className="flex h-7.5 w-13 items-center justify-center rounded-full group-aria-[current=page]:bg-selected">
        <Icon name={icon} />
      </span>
      {label}
    </NavLink>
  )
  return (
    <nav
      aria-label={t('nav.label')}
      className={`fixed inset-x-0 bottom-0 z-30 h-[calc(5rem+env(safe-area-inset-bottom))] grid-cols-5 items-end border-t border-rule bg-card px-2 pb-[calc(0.625rem+env(safe-area-inset-bottom))] ${phone ? 'grid' : 'hidden'} lg:inset-y-0 lg:start-0 lg:end-auto lg:grid lg:h-auto lg:w-24 lg:grid-cols-1 lg:content-center lg:items-center lg:gap-4 lg:border-t-0 lg:border-e lg:pb-2`}
    >
      {item('/', 'map', t('nav.map'))}
      {item('/register', 'list', t('nav.register'))}
      <Link
        to={to('/add')}
        aria-label={t('nav.add')}
        className="flex flex-col items-center justify-end gap-1 rounded-xl text-[0.8125rem] leading-5 font-extrabold text-ink no-underline"
      >
        <span className="-mt-5.5 flex size-13 items-center justify-center rounded-full bg-action text-on-action lg:mt-0">
          <Icon name="plus" size={26} weight={2.8} />
        </span>
        {t('nav.addShort')}
      </Link>
      {item('/lost', 'stump', t('nav.lost'))}
      {item('/about', 'info', t('nav.aboutShort'))}
    </nav>
  )
}

/** One line above the bar: a new version, or records that have not left the phone yet. */
function Notices({ raised }: { raised: boolean }) {
  const { t, to } = useLanguage()
  const waiting = useWaitingCount()
  const path = withoutLang(useLocation().pathname)
  const [update, setUpdate] = useState<(() => void) | null>(null)
  useEffect(() => {
    const apply = registerSW({ onNeedRefresh: () => setUpdate(() => () => void apply(true)) })
  }, [])
  const line = (children: ReactNode) => (
    <div className={`fixed inset-x-4 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-full border border-rule bg-card ps-5 pe-1.5 text-base font-bold ${raised ? 'bottom-[calc(6.5rem+env(safe-area-inset-bottom))] lg:bottom-4' : 'hidden'}`}>
      {children}
    </div>
  )
  if (update)
    return line(
      <>
        <span>{t('update.ready')}</span>
        <button type="button" onClick={update} className="my-1.5 h-11 rounded-full bg-action px-5 font-bold text-on-action">{t('update.now')}</button>
      </>,
    )
  if (waiting && path !== '/waiting')
    return line(
      <Link to={to('/waiting')} className="flex h-12 w-full items-center justify-between pe-3 text-ink no-underline">
        {waiting === 1 ? t('waiting.one') : t('waiting.many', { n: waiting })}
        <span className="-scale-x-100 rtl:scale-x-100"><Icon name="back" size={20} /></span>
      </Link>,
    )
  return null
}

/** The heading every ordinary page starts with, and the switch to the other language. */
export function PageHead({ title, ref }: { title: string; ref?: React.Ref<HTMLHeadingElement> }) {
  return (
    <header className="flex items-center justify-between gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <h1 ref={ref} tabIndex={-1} className="title">{title}</h1>
      <OtherLanguage />
    </header>
  )
}

export function OtherLanguage({ className }: { className?: string }) {
  const { t, lang, other } = useLanguage()
  const [code, dir] = lang === 'en' ? (['dv', 'rtl'] as const) : (['en', 'ltr'] as const)
  return (
    <Link to={other} lang={code} hrefLang={code} dir={dir} className={`flex h-12 min-w-12 shrink-0 items-center justify-start text-base font-bold text-ink no-underline ${className ?? ''}`}>
      {t('otherLanguage')}
    </Link>
  )
}
