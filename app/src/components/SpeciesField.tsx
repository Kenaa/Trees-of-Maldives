import { useMemo } from 'react'
import { Button, ComboBox, Group, Input, Label } from 'react-aria-components'
import { useLanguage } from '../i18n'
import { SPECIES } from '../lib/register'
import { Icon } from './Icon'
import { PickerItem, PickerList } from './Picker'

/** The trees people are most likely to be looking at in Malé. */
const COMMON = ['ficus-benghalensis', 'terminalia-catappa', 'artocarpus-altilis', 'thespesia-populnea']

type Props = { species: string; text: string; onChange: (species: string, text: string) => void }

export function SpeciesField({ species, text, onChange }: Props) {
  const { t, lang } = useLanguage()
  const nameOf = (s: (typeof SPECIES)[number]) => (lang === 'dv' && s.dv) || s.en
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const typed = species ? '' : fold(text.trim())
  const options = useMemo(
    () => SPECIES.filter((s) => !typed || [s.en, s.dv, s.dvLatin, s.sci].some((name) => name && fold(name).includes(typed))),
    [typed],
  )
  const common = COMMON.map((id) => SPECIES.find((s) => s.id === id)).filter((s) => s !== undefined)

  return (
    <div className="flex flex-col gap-2">
      <ComboBox
        allowsCustomValue
        allowsEmptyCollection
        menuTrigger="input"
        items={options}
        selectedKey={species || null}
        inputValue={text}
        onInputChange={(value) => value !== text && onChange('', value)}
        onSelectionChange={(key) => {
          const found = SPECIES.find((s) => s.id === key)
          if (found) onChange(found.id, nameOf(found))
        }}
      >
        <Label className="sr-only">{t('add.species')}</Label>
        <Group className="field flex h-13 items-center gap-2.5 pe-1">
          <Icon name="search" size={20} />
          <Input placeholder={t('tree.unidentified')} className="h-full min-w-0 flex-1 border-0 bg-transparent text-ink outline-none" />
          <Button aria-label={t('add.speciesShow')} className="flex size-11 items-center justify-center">
            <Icon name="down" size={20} />
          </Button>
        </Group>
        <PickerList>
          {options.map((s) => (
            <PickerItem key={s.id} option={{ id: s.id, name: nameOf(s) }} note={s.sci} />
          ))}
        </PickerList>
      </ComboBox>
      <p className="m-0 text-[0.9375rem] text-muted" role="status">{typed && !options.length ? t('add.speciesNone') : t('add.speciesHint')}</p>
      <div className="grid grid-cols-2 gap-2 pt-1">
        {common.map((s) => (
          <button key={s.id} type="button" aria-pressed={species === s.id} onClick={() => (species === s.id ? onChange('', '') : onChange(s.id, nameOf(s)))} className="chip h-12 justify-center text-[1.0625rem]">
            {nameOf(s)}
          </button>
        ))}
      </div>
    </div>
  )
}
