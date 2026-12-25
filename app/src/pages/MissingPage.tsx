import { Link } from 'react-router'
import { PageHead } from '../components/Shell'
import { useLanguage } from '../i18n'
import { usePage } from '../lib/hooks'

export default function MissingPage() {
  const { t, to } = useLanguage()
  const heading = usePage(t('page.missing'))
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 pb-8">
      <PageHead ref={heading} title={t('page.missing')} />
      <div className="px-4"><Link to={to('/')} className="btn-main no-underline">{t('sent.map')}</Link></div>
    </div>
  )
}
