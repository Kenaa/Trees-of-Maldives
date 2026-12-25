import { Link, useSearchParams } from 'react-router'
import { CANOPY } from '../lib/mark'
import { useLanguage, type Key } from '../i18n'
import { usePage } from '../lib/hooks'

const BODY: Record<string, Key> = { sent: 'sent.body', waiting: 'saved.body', failed: 'saved.failed', off: 'saved.off' }

export default function SentPage() {
  const { t, to } = useLanguage()
  const [params] = useSearchParams()
  const how = params.get('as') ?? 'waiting'
  const sent = how === 'sent'
  const title = t(sent ? 'sent.title' : 'saved.title')
  const heading = usePage(title)
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center">
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <svg width="136" height="136" viewBox="2 2 20 20" aria-hidden="true" className="overflow-visible">
          <path d={CANOPY} className={sent ? 'fill-leaf' : 'fill-none stroke-leaf'} strokeWidth="1.6" />
        </svg>
        <h1 ref={heading} tabIndex={-1} className="mt-4 mb-0 text-[2.125rem] leading-[1.15] font-extrabold tracking-[-0.01em] text-balance lang-dv:leading-snug">{title}</h1>
        <p className="m-0 max-w-80 text-lg text-balance">{t(BODY[how] ?? 'saved.body')}</p>
      </div>
      <div className="flex flex-col gap-2.5">
        <Link to={to('/add')} className="btn-main no-underline">{t('sent.another')}</Link>
        <Link to={to('/')} className="btn-plain no-underline">{t('sent.map')}</Link>
      </div>
    </div>
  )
}
