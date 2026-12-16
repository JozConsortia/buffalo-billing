import { useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { longDate, money, todayISO } from '../format'
import type { PaymentInput, SalesDoc } from '../types'

export function InvoicePayments({ invoice, isAdmin, onUpdated, toast }: {
  invoice: SalesDoc
  isAdmin: boolean
  onUpdated: (doc: SalesDoc, print: boolean) => void
  toast: (msg: string, error?: boolean) => void
}) {
  const [amount, setAmount] = useState('')
  const [receivedOn, setReceivedOn] = useState(todayISO)
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef<PaymentInput>(null)
  const canRecord = invoice.status !== 'CANCELLED' && invoice.balanceDue > 0

  async function run(write: () => Promise<SalesDoc>, message: string) {
    setBusy(true)
    try {
      const doc = await write()
      toast(message)
      onUpdated(doc, false)
    } catch (e) {
      toast((e as Error).message, true)
    } finally {
      setBusy(false)
    }
  }

  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0 || value > invoice.balanceDue) {
      toast('Enter a positive amount up to the outstanding balance', true)
      return
    }
    const prior = pending.current
    const input = prior?.amount === value && prior.receivedOn === receivedOn && prior.reference === reference
      ? prior : {
        amount: value, receivedOn, reference,
        requestId: Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''),
      }
    pending.current = input
    void run(() => api.recordPayment(invoice.id, input), 'Payment recorded')
  }

  return (
    <section className="card" aria-label="Payments">
      <div className="card-head"><h2>Payments</h2></div>
      <p className="payment-totals">
        <span>Received <b>{money(invoice.amountPaid)}</b></span>
        <span>Outstanding <b>{money(invoice.balanceDue)}</b></span>
      </p>
      {canRecord && (
        <form onSubmit={record}>
          <fieldset disabled={busy}>
            <div className="grid2">
              <label>Payment amount (R)<input type="number" min="0.01" max={invoice.balanceDue} step="0.01"
                required value={amount} onChange={e => setAmount(e.target.value)} /></label>
              <label>Received on<input type="date" max={todayISO()} required
                value={receivedOn} onChange={e => setReceivedOn(e.target.value)} /></label>
            </div>
            <label>Reference (optional)<input value={reference} maxLength={120}
              onChange={e => setReference(e.target.value)} /></label>
            <div className="row gap">
              <button className="btn primary">Record payment</button>
              <button type="button" className="btn" onClick={() => setAmount(String(invoice.balanceDue))}>Use full balance</button>
            </div>
          </fieldset>
        </form>
      )}
      {invoice.payments.length > 0 && (
        <ul className="payment-history">
          {invoice.payments.map(payment => (
            <li key={payment.id}>
              <div>
                <b>{money(payment.amount)}</b> · {longDate(payment.receivedOn)}
                <div className="muted small">{[payment.reference, payment.recordedBy].filter(Boolean).join(' · ')}</div>
                {payment.voidedAt && <div className="muted small">Reversed {longDate(payment.voidedAt)}{payment.voidedBy && ` by ${payment.voidedBy}`}</div>}
              </div>
              {isAdmin && !payment.voidedAt && invoice.status !== 'CANCELLED' && (
                <button type="button" className="btn small danger" disabled={busy} onClick={() => {
                  if (confirm(`Reverse the recorded payment of ${money(payment.amount)}?`)) {
                    void run(() => api.voidPayment(invoice.id, payment.id), 'Payment reversed')
                  }
                }}>Reverse</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
