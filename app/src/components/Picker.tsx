import { Button, Header, Label, ListBox, ListBoxItem, Popover, Select, SelectValue } from 'react-aria-components'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

export type Option = { id: string; name: string }

type Props = {
  label: string
  hideLabel?: boolean
  options: Option[]
  value: string
  placeholder?: string
  onChange: (id: string) => void
  /** Styles the button. Defaults to a form field. */
  look?: string
  icon?: ReactNode
  invalid?: boolean
}

/** A list to choose from. It is drawn by the app and not by the phone, so Dhivehi is always in Faruma. */
export function Picker({ label, hideLabel, options, value, placeholder, onChange, look, icon, invalid }: Props) {
  return (
    <Select
      selectedKey={value || null}
      onSelectionChange={(key) => onChange(key === null ? '' : String(key))}
      placeholder={placeholder}
      isInvalid={invalid}
      className={look ? 'contents' : 'flex min-w-0 flex-col gap-1.5'}
    >
      <Label className={hideLabel ? 'sr-only' : 'text-[1.0625rem] font-bold'}>{label}</Label>
      <Button className={look ?? 'field flex h-13 items-center justify-between gap-2 text-start'}>
        <SelectValue className="truncate">{({ selectedText, defaultChildren }) => selectedText || defaultChildren}</SelectValue>
        {icon ?? <Icon name="down" size={20} />}
      </Button>
      <PickerList>
        <Header className="sr-only">{label}</Header>
        {options.map((option) => (
          <PickerItem key={option.id} option={option} />
        ))}
      </PickerList>
    </Select>
  )
}

export function PickerList({ children }: { children: ReactNode }) {
  return (
    <Popover className="min-w-(--trigger-width) max-w-[calc(100vw-2rem)] overflow-auto rounded-[1.25rem] border border-rule bg-card p-2 text-ink shadow-xl">
      <ListBox className="outline-none">{children}</ListBox>
    </Popover>
  )
}

export function PickerItem({ option, note }: { option: Option; note?: string }) {
  return (
    <ListBoxItem
      id={option.id}
      textValue={option.name}
      className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-[1.0625rem] font-medium outline-none data-[focused]:bg-soft data-[selected]:font-bold"
    >
      {({ isSelected }) => (
        <>
          <span className="flex flex-col">
            {option.name}
            {note && <span className="text-sm text-muted">{note}</span>}
          </span>
          {isSelected && <Icon name="check" size={20} weight={2.6} />}
        </>
      )}
    </ListBoxItem>
  )
}
