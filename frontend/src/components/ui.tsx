import { useEffect, useRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { STOCK_LABEL, statusLabel } from '../format'
import type { StockStatus } from '../types'
import { Icon } from './Icon'

export function Modal({ title, onClose, children, wide }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop no-print" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function StockBadge({ status, quantity }: { status: StockStatus; quantity?: number }) {
  const cls = status === 'IN_STOCK' ? 'ok' : status === 'LOW_STOCK' ? 'warn' : 'bad'
  return (
    <span className={`badge ${cls}`}>
      {STOCK_LABEL[status]}{quantity !== undefined && status !== 'OUT_OF_STOCK' ? ` (${quantity})` : ''}
    </span>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const cls = ['PAID', 'ACCEPTED'].includes(status) ? 'ok'
    : ['UNPAID', 'PART_PAID', 'SENT'].includes(status) ? 'warn'
    : ['OVERDUE', 'DECLINED'].includes(status) ? 'bad' : ''
  return <span className={`badge ${cls}`}>{statusLabel(status)}</span>
}

/** The little × that empties a field and puts the cursor back in it. */
function ClearButton({ onClear }: { onClear: () => void }) {
  return (
    <button type="button" className="field-clear" title="Clear" aria-label="Clear this field"
            onMouseDown={e => e.preventDefault()} onClick={onClear}>
      <Icon name="x" size={14} />
    </button>
  )
}

type ClearInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onValue: (v: string) => void
}

/** Text/number input with a clear (×) button that shows when it has something in it. */
export function ClearInput({ value, onValue, className, ...rest }: ClearInputProps) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <span className={'field clearable' + (className ? ' ' + className : '')}>
      <input ref={ref} {...rest} value={value} onChange={e => onValue(e.target.value)} />
      {value !== '' && <ClearButton onClear={() => { onValue(''); ref.current?.focus() }} />}
    </span>
  )
}

type ClearTextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onValue: (v: string) => void
}

export function ClearTextarea({ value, onValue, ...rest }: ClearTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)
  return (
    <span className="field clearable area">
      <textarea ref={ref} {...rest} value={value} onChange={e => onValue(e.target.value)} />
      {value !== '' && <ClearButton onClear={() => { onValue(''); ref.current?.focus() }} />}
    </span>
  )
}
