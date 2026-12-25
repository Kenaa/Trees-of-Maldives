import { useState, type ReactNode } from 'react'
import { PageHead } from '../components/Shell'
import { TreeMark } from '../components/TreeMark'
import { REPO_URL } from '../config'
import { useLanguage } from '../i18n'
import { usePage } from '../lib/hooks'
import { install, useInstall } from '../lib/install'
import { setLook, storedLook, type Look } from '../lib/look'
import type { Status } from '../lib/types'

const WORDS: Status[] = ['standing', 'threatened', 'cutback', 'lost', 'relocated']
const LOOKS: [Look, 'about.lookSystem' | 'about.lookLight' | 'about.lookDark'][] = [
  ['system', 'about.lookSystem'],
  ['light', 'about.lookLight'],
  ['dark', 'about.lookDark'],
]

export default function AboutPage() {
  const { t } = useLanguage()
  const heading = usePage(t('about.title'))
  const [look, choose] = useState(storedLook)
  const installing = useInstall()
  return (
    <div className="mx-auto max-w-2xl pb-8">
      <PageHead ref={heading} title={t('nav.aboutShort')} />
      <div className="flex flex-col gap-6 px-4 pt-2">
        <p className="m-0 text-xl leading-normal font-bold">{t('about.lede')}</p>

        <Part title={t('about.look')}>
          <div role="radiogroup" aria-label={t('about.look')} className="grid gap-2 sm:grid-cols-3">
            {LOOKS.map(([id, label]) => (
              <label key={id} className="grid min-h-14 cursor-pointer grid-cols-[22px_minmax(0,1fr)] items-center gap-x-3.5 rounded-[1.25rem] bg-card px-4 text-[1.0625rem] font-bold has-checked:inset-ring-[2.5px] has-checked:inset-ring-action has-focus-visible:outline-3 has-focus-visible:outline-ink">
                <input
                  type="radio"
                  name="look"
                  className="dot size-5.5"
                  checked={look === id}
                  onChange={() => {
                    setLook(id)
                    choose(id)
                  }}
                />
                {t(label)}
              </label>
            ))}
          </div>
        </Part>

        {installing !== 'none' && (
          <Part title={t('about.install')}>
            <p className="m-0 mb-3">{installing === 'installed' ? t('about.installed') : installing === 'ios' ? t('about.installIos') : t('about.installHint')}</p>
            {installing === 'offer' && <button type="button" className="btn-main" onClick={() => void install()}>{t('about.install')}</button>}
          </Part>
        )}

        <Part title={t('about.whyTitle')}><p className="m-0">{t('about.why')}</p></Part>
        <Part title={t('about.statusTitle')}>
          <dl className="panel m-0 flex flex-col gap-4">
            {WORDS.map((status) => (
              <div key={status} className="relative ps-11">
                <dt className="text-[1.0625rem] font-bold">
                  <span className="absolute inset-y-0 start-0 flex items-center"><TreeMark status={status} /></span>
                  {t(`status.${status}`)}
                </dt>
                <dd className="m-0 text-muted">{t(`about.${status}`)}</dd>
              </div>
            ))}
          </dl>
        </Part>
        <Part title={t('about.verifyTitle')}><p className="m-0">{t('about.verify')}</p></Part>
        <Part title={t('about.privacyTitle')}><p className="m-0">{t('about.privacy')}</p></Part>
        <Part title={t('about.accessTitle')}><p className="m-0">{t('about.access')}</p></Part>
        <Part title={t('about.licenceTitle')}><p className="m-0">{t('about.licence')}</p></Part>
        <a href={REPO_URL} className="btn-plain no-underline">{t('about.code')}</a>
      </div>
    </div>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="m-0 mb-2 text-xl font-extrabold">{title}</h2>
      {children}
    </section>
  )
}
