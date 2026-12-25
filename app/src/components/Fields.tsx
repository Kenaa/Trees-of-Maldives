import type { ReactNode } from 'react'

type TextProps = {
  id: string
  label: string
  hint?: string
  error?: string
  value: string
  onChange: (value: string) => void
  type?: 'text' | 'email'
  autoComplete?: string
  max?: number
}

export function TextField({ id, label, hint, error, value, onChange, type = 'text', autoComplete = 'off', max = 200 }: TextProps) {
  const notes = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ')
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[1.0625rem] font-bold">{label}</label>
      <input
        id={id}
        type={type}
        inputMode={type}
        dir={type === 'email' ? 'ltr' : 'auto'}
        value={value}
        maxLength={max}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={notes || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`field h-13 ${type === 'email' ? 'rtl:text-right' : ''} ${error ? 'border-[3px]' : ''}`}
      />
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
      {hint && <p id={`${id}-hint`} className="m-0 text-[0.9375rem] text-muted">{hint}</p>}
    </div>
  )
}

export function ErrorText({ id, children }: { id?: string; children?: ReactNode }) {
  if (!children) return null
  return (
    <p id={id} className="m-0 flex items-baseline gap-2 text-base font-bold">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0 translate-y-0.5">
        <circle cx="8" cy="8" r="8" className="fill-warn" />
        <path d="M8 4v4.5M8 11.5v.1" className="stroke-card" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {children}
    </p>
  )
}

type CheckProps = { id: string; checked: boolean; onChange: (checked: boolean) => void; error?: string; children: ReactNode }

export function Check({ id, checked, onChange, error, children }: CheckProps) {
  return (
    <div className="flex flex-col gap-1">
      <label className="grid min-h-13 cursor-pointer grid-cols-[24px_minmax(0,1fr)] items-center gap-x-3.5 text-base">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.checked)}
          className="tick size-6 rounded-md"
        />
        <span>{children}</span>
      </label>
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  )
}
