import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

export interface DropdownOption<T extends string = string> {
  readonly label: string
  readonly value: T
}

export interface DropdownSelectProps<T extends string = string> {
  readonly label: string
  readonly onChange: (value: T) => void
  readonly options: readonly DropdownOption<T>[]
  readonly value: T
}

export function DropdownSelect<T extends string>({ label, onChange, options, value }: DropdownSelectProps<T>) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const labelId = useId()
  const listboxId = useId()
  const selected = options.find((option) => option.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [open])

  useEffect(() => {
    if (!open) return
    const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))
    optionRefs.current[selectedIndex]?.focus()
  }, [open, options, value])

  const handleOptionKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      rootRef.current?.querySelector<HTMLButtonElement>('.ui-dropdown-select__trigger')?.focus()
      return
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      optionRefs.current[event.key === 'Home' ? 0 : options.length - 1]?.focus()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const direction = event.key === 'ArrowDown' ? 1 : -1
    const nextIndex = (index + direction + options.length) % options.length
    optionRefs.current[nextIndex]?.focus()
  }

  return <div className={`ui-field ui-dropdown-select${open ? ' is-open' : ''}`} ref={rootRef}>
    <span className="ui-field__label" id={labelId}>{label}</span>
    <button
      aria-controls={listboxId}
      aria-expanded={open}
      aria-haspopup="listbox"
      aria-labelledby={`${labelId} ${listboxId}-selected`}
      className="ui-control ui-dropdown-select__trigger"
      onClick={() => setOpen((current) => !current)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          setOpen(true)
        }
        if (event.key === 'Escape') setOpen(false)
      }}
      type="button"
    >
      <span id={`${listboxId}-selected`}>{selected?.label}</span>
      <svg aria-hidden="true" fill="none" viewBox="0 0 24 24"><path d="m7 10 5 5 5-5" /></svg>
    </button>
    {open && <div aria-labelledby={labelId} className="ui-dropdown-select__menu" id={listboxId} role="listbox">
      {options.map((option, index) => <button
        aria-selected={option.value === value}
        className="ui-dropdown-select__option"
        key={option.value}
        onClick={() => { onChange(option.value); setOpen(false) }}
        onKeyDown={(event) => handleOptionKeyDown(event, index)}
        ref={(element) => { optionRefs.current[index] = element }}
        role="option"
        type="button"
      >
        <span aria-hidden="true" className="ui-dropdown-select__check">{option.value === value ? '✓' : ''}</span>
        <span>{option.label}</span>
      </button>)}
    </div>}
  </div>
}
