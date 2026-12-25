import { useCallback, useEffect, useState } from 'react'
import { ErrorText } from '../components/Fields'
import { PageHead } from '../components/Shell'
import { TreeMark } from '../components/TreeMark'
import { useLanguage, type Key } from '../i18n'
import { en } from '../i18n/en'
import { formatDate } from '../lib/format'
import { usePage } from '../lib/hooks'
import { canSend, discard, listWaiting, sendAll, useWaitingCount, type Waiting } from '../lib/outbox'

export default function WaitingPage() {
  const { t, lang } = useLanguage()
  const heading = usePage(t('waiting.title'))
  const count = useWaitingCount()
  const [items, setItems] = useState<Waiting[] | null>(null)
  const [asking, setAsking] = useState('')
  const [busy, setBusy] = useState(false)
  const read = useCallback(() => listWaiting().then(setItems, () => setItems([])), [])
  useEffect(() => void read(), [count, read])

  const send = async () => {
    setBusy(true)
    await sendAll(true).catch(() => null)
    await read()
    setBusy(false)
  }
  /** The script answers with a code that the app has words for, or with a sentence. */
  const why = (code: string) => (`err.${code}` in en ? t(`err.${code}` as Key) : code)

  return (
    <div className="mx-auto max-w-2xl pb-8">
      <PageHead ref={heading} title={t('waiting.title')} />
      <div className="flex flex-col gap-4 px-4 pt-3">
        <div role="status">{items?.length === 0 && <p className="m-0">{t('waiting.none')}</p>}</div>
        {!canSend() && Boolean(items?.length) && <p className="m-0">{t('saved.off')}</p>}
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {items?.map(({ id, saved, payload, refused }) => (
            <li key={id} className="panel flex flex-col gap-3">
              <div className="grid grid-cols-[30px_minmax(0,1fr)] items-center gap-x-3.5">
                <TreeMark status={payload.status} />
                <span className="flex flex-col">
                  <span className="text-lg font-bold">{payload.treeId || payload.place || payload.island || t(`status.${payload.status}`)}</span>
                  <span className="text-base text-muted">{t('waiting.savedOn', { date: formatDate(saved.slice(0, 10), lang) })}</span>
                </span>
              </div>
              {refused !== undefined && <ErrorText>{t('waiting.refused', { why: why(refused) })}</ErrorText>}
              {asking === id ? (
                <div role="alert" className="flex flex-col gap-3">
                  <p className="m-0">{t('waiting.deleteAsk')}</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button type="button" className="btn min-h-12 bg-soft" onClick={() => setAsking('')}>{t('waiting.keep')}</button>
                    <button type="button" className="btn-main min-h-12" onClick={() => void discard(id).then(read)}>{t('waiting.delete')}</button>
                  </div>
                </div>
              ) : (
                <button type="button" className="btn min-h-12 bg-soft" onClick={() => setAsking(id)}>{t('waiting.delete')}</button>
              )}
            </li>
          ))}
        </ul>
        {canSend() && Boolean(items?.length) && (
          <button type="button" className="btn-main" aria-disabled={busy} onClick={() => !busy && void send()}>{busy ? t('add.sending') : t('waiting.send')}</button>
        )}
      </div>
    </div>
  )
}
