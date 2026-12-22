import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { DocumentView, ScaledPage, type DocViewModel } from '../components/DocumentView'
import { Icon } from '../components/Icon'
import { InvoicePayments } from '../components/InvoicePayments'
import { documentPdf, downloadFile } from '../pdf'
import { ClearInput, ClearTextarea, StatusBadge } from '../components/ui'
import { addDays, displayStatus, money, round2, statusLabel, todayISO } from '../format'
import {
  QUOTE_STATUSES,
  type DocInput, type DocStatus, type DocType, type Part, type SalesDoc, type Settings, type Vehicle,
} from '../types'

interface LineDraft {
  key: number
  partId: number | null
  description: string
  quantity: string
  unitPrice: string
}

interface Props {
  initial: SalesDoc | null
  newType: DocType
  printOnMount: boolean
  parts: Part[]
  settings: Settings
  draftOwner: string
  isAdmin: boolean
  onSaved: (doc: SalesDoc, print: boolean) => void
  onDiscard: () => void
  toast: (msg: string, error?: boolean) => void
}

let nextKey = 1
const blankLine = (): LineDraft => ({ key: nextKey++, partId: null, description: '', quantity: '1', unitPrice: '' })
const num = (s: string) => { const n = parseFloat(s); return Number.isFinite(n) ? n : 0 }
const blankVehicle: Vehicle = { make: '', model: '', year: '', registration: '', engineOrVin: '' }
const vehicleFields = [
  ['make', 'Make', 60], ['model', 'Model', 80], ['year', 'Year', 12],
  ['registration', 'Registration', 40], ['engineOrVin', 'Engine size or VIN', 60],
] as const
type Draft = Omit<DocInput, 'type' | 'discount' | 'lines'> & { discount: string; lines: LineDraft[] }

function loadDraft(key: string): Draft | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as Draft | null
    return value && Array.isArray(value.lines) && typeof value.customerName === 'string' ? value : null
  } catch { return null }
}

function removeDraft(key: string) {
  try { localStorage.removeItem(key) } catch { /* storage may be unavailable */ }
}

export function Editor({ initial, newType, printOnMount, parts, settings, draftOwner, isAdmin, onSaved, onDiscard, toast }: Props) {
  const type: DocType = initial?.type ?? newType
  const isInv = type === 'INVOICE'
  const defaultDays = isInv ? settings.paymentTermsDays : settings.quoteValidDays

  const cancelled = initial?.status === 'CANCELLED'
  const draftKey = `buffalo:draft:v1:${draftOwner}:${initial?.id ?? type}`
  const [draft] = useState(() => cancelled ? null : loadDraft(draftKey))
  const [date, setDate] = useState(draft?.date ?? initial?.date ?? todayISO())
  const [dueDate, setDueDate] = useState(draft?.dueDate ?? initial?.dueDate ?? addDays(todayISO(), defaultDays))
  const [customerName, setCustomerName] = useState(draft?.customerName ?? initial?.customerName ?? '')
  const [customerPhone, setCustomerPhone] = useState(draft?.customerPhone ?? initial?.customerPhone ?? '')
  const [customerEmail, setCustomerEmail] = useState(draft?.customerEmail ?? initial?.customerEmail ?? '')
  const [customerAddress, setCustomerAddress] = useState(draft?.customerAddress ?? initial?.customerAddress ?? '')
  const [vehicle, setVehicle] = useState({ ...blankVehicle, ...initial?.vehicle, ...draft?.vehicle })
  const [discount, setDiscount] = useState(draft?.discount ?? String(initial?.discount ?? 0))
  const [vatEnabled, setVatEnabled] = useState(draft?.vatEnabled ?? initial?.vatEnabled ?? false)
  const [vatInclusive, setVatInclusive] = useState(draft?.vatInclusive ?? initial?.vatInclusive ?? false)
  const [notes, setNotes] = useState(draft?.notes ?? initial?.notes ?? '')
  const [status, setStatus] = useState<DocStatus>((isInv ? null : draft?.status) ?? initial?.status ?? (isInv ? 'UNPAID' : 'SENT'))
  const [lines, setLines] = useState<LineDraft[]>(() =>
    draft?.lines.length ? draft.lines.map(l => ({ ...l, key: nextKey++ }))
    : initial?.lines.length
      ? initial.lines.map(l => ({
          key: nextKey++, partId: l.partId, description: l.description,
          quantity: String(l.quantity), unitPrice: String(l.unitPrice),
        }))
      : [blankLine()])
  const [busy, setBusy] = useState(false)
  const [pastDocs, setPastDocs] = useState<SalesDoc[]>([])
  const [draftUnavailable, setDraftUnavailable] = useState(false)
  const draftText = JSON.stringify({
    date, dueDate, customerName, customerPhone, customerEmail, customerAddress, vehicle,
    discount, vatEnabled, vatInclusive, notes, status, lines,
  } satisfies Draft)
  const [initialForm] = useState(() => draft ? null : draftText)
  const hasDraft = draftText !== initialForm

  useEffect(() => {
    if (cancelled) return
    try {
      if (hasDraft) localStorage.setItem(draftKey, draftText)
      else removeDraft(draftKey)
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Report failures from browser storage.
      setDraftUnavailable(true)
    }
  }, [cancelled, draftKey, draftText, hasDraft])
  const partById = useMemo(() => new Map(parts.map(p => [p.id, p])), [parts])

  // stock already taken off the shelf by this (saved) invoice can be re-used when editing it
  const heldByThisDoc = useMemo(() => {
    const m = new Map<number, number>()
    if (initial && initial.type === 'INVOICE' && initial.status !== 'CANCELLED') {
      for (const l of initial.lines) if (l.partId) m.set(l.partId, (m.get(l.partId) ?? 0) + l.quantity)
    }
    return m
  }, [initial])
  const available = (partId: number) => (partById.get(partId)?.quantity ?? 0) + (heldByThisDoc.get(partId) ?? 0)

  useEffect(() => {
    api.documents().then(setPastDocs).catch(() => { /* suggestions only */ })
  }, [])

  useEffect(() => {
    if (printOnMount) {
      const t = setTimeout(() => window.print(), 300)
      return () => clearTimeout(t)
    }
  }, [printOnMount])

  const customers = useMemo(() => {
    const seen = new Map<string, SalesDoc>()
    for (const d of pastDocs) if (!seen.has(d.customerName)) seen.set(d.customerName, d)
    return seen
  }, [pastDocs])

  // ---- stock problems in the current lines ----
  const stockProblems = useMemo(() => {
    const wanted = new Map<number, number>()
    for (const l of lines) if (l.partId) wanted.set(l.partId, (wanted.get(l.partId) ?? 0) + num(l.quantity))
    const problems = new Map<number, string>()
    for (const [id, qty] of wanted) {
      const avail = available(id)
      const name = partById.get(id)?.name ?? 'This part'
      if (avail <= 0) problems.set(id, `${name} is out of stock`)
      else if (qty > avail) problems.set(id, `Only ${avail} × ${name} in stock`)
    }
    return problems
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, partById, heldByThisDoc])

  // ---- live totals for the preview ----
  const view: DocViewModel = useMemo(() => {
    const viewLines = lines
      .filter(l => l.description.trim() || num(l.unitPrice))
      .map(l => {
        const q = num(l.quantity), p = round2(num(l.unitPrice))
        return { description: l.description, quantity: q, unitPrice: p, amount: round2(q * p) }
      })
    const subtotal = round2(viewLines.reduce((s, l) => s + l.amount, 0))
    const disc = Math.min(round2(num(discount)), subtotal)
    const vatRate = initial?.vatRate ?? settings.vatRate
    const inclusive = vatEnabled && vatInclusive
    const vatAmount = vatEnabled ? round2((subtotal - disc) * vatRate / (inclusive ? 100 + vatRate : 100)) : 0
    const nextNo = String(isInv ? settings.nextInvoiceNo : settings.nextQuoteNo).padStart(4, '0')
    return {
      type, displayNumber: initial?.displayNumber ?? (isInv ? nextNo : 'Q' + nextNo),
      date, dueDate: isInv ? null : dueDate, customerName, customerPhone, customerEmail, customerAddress, vehicle,
      lines: viewLines, subtotal, discount: disc, vatEnabled, vatInclusive: inclusive, vatRate, vatAmount,
      total: round2(subtotal - disc + (inclusive ? 0 : vatAmount)), notes, status,
    }
  }, [lines, discount, vatEnabled, vatInclusive, date, dueDate, customerName, customerPhone, customerEmail,
    customerAddress, vehicle, notes, status, initial, settings, type, isInv])

  // ---- line editing ----
  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)))

  const pickPart = (key: number, value: string) => {
    if (!value) return updateLine(key, { partId: null })
    const p = partById.get(Number(value))
    if (p) updateLine(key, { partId: p.id, description: p.name, unitPrice: String(p.unitPrice) })
  }

  const removeLine = (key: number) =>
    setLines(ls => (ls.length > 1 ? ls.filter(l => l.key !== key) : [blankLine()]))

  const onCustomerName = (name: string) => {
    setCustomerName(name)
    const prev = customers.get(name)
    if (prev) {
      if (!customerPhone) setCustomerPhone(prev.customerPhone ?? '')
      if (!customerEmail) setCustomerEmail(prev.customerEmail ?? '')
      if (!customerAddress) setCustomerAddress(prev.customerAddress ?? '')
    }
  }

  // ---- clearing ----
  const hasCustomer = !!(customerName || customerPhone || customerEmail || customerAddress || Object.values(vehicle).some(Boolean))
  const hasItems = lines.some(l => l.partId || l.description || l.unitPrice || l.quantity !== '1')
  const clearCustomer = () => {
    setCustomerName(''); setCustomerPhone(''); setCustomerEmail(''); setCustomerAddress(''); setVehicle(blankVehicle)
  }
  const clearItems = () => setLines([blankLine()])
  const clearForm = () => {
    if (!confirm('Clear everything on this form? The saved document stays as it is.')) return
    clearCustomer(); clearItems(); setDiscount('0'); setVatEnabled(false); setVatInclusive(false); setNotes('')
  }

  // ---- save ----
  // Print / Download PDF: a saved document with no pending changes goes straight out; otherwise save first.
  const unsaved = !initial || (hasDraft && !cancelled)
  const [making, setMaking] = useState(false)
  async function downloadPdf(doc: SalesDoc) {
    setMaking(true)
    try {
      const file = await documentPdf(doc, settings)
      downloadFile(file)
      toast(`Downloaded ${file.name}`)
    } catch {
      toast('Could not make the PDF. Try again, or use Print and choose “Save as PDF”.', true)
    } finally {
      setMaking(false)
    }
  }
  const print = () => unsaved ? save('print') : window.print()
  const download = () => unsaved ? save('pdf') : initial && downloadPdf(initial)

  async function save(then: 'none' | 'print' | 'pdf' = 'none') {
    const used = lines.filter(l => l.partId || l.description.trim() || num(l.unitPrice))
    if (!customerName.trim()) return toast('Please enter the customer name', true)
    if (used.length === 0) return toast('Add at least one item', true)
    const firstProblem = stockProblems.values().next().value
    if (firstProblem) return toast(firstProblem, true)

    const input: DocInput = {
      type, date, dueDate: isInv ? null : dueDate || null,
      customerName, customerPhone, customerEmail, customerAddress, vehicle,
      discount: num(discount), vatEnabled, vatInclusive, notes,
      status: initial && !isInv ? status : null,
      lines: used.map(l => ({
        partId: l.partId,
        description: l.description,
        quantity: Math.round(num(l.quantity)),
        unitPrice: l.unitPrice === '' ? null : num(l.unitPrice),
      })),
    }
    setBusy(true)
    try {
      const saved = initial ? await api.updateDoc(initial.id, input) : await api.createDoc(input)
      removeDraft(draftKey)
      toast(`${isInv ? 'Invoice' : 'Quotation'} ${saved.displayNumber} saved`)
      if (then === 'pdf') await downloadPdf(saved)
      onSaved(saved, then === 'print')
    } catch (e) {
      toast((e as Error).message, true)
    } finally {
      setBusy(false)
    }
  }

  async function action(fn: () => Promise<SalesDoc>, msg: string) {
    setBusy(true)
    try {
      const d = await fn()
      toast(msg.replace('{no}', d.displayNumber))
      onSaved(d, false)
    } catch (e) {
      toast((e as Error).message, true)
    } finally {
      setBusy(false)
    }
  }

  const title = `${initial ? '' : 'New '}${isInv ? 'Invoice' : 'Quotation'} ${view.displayNumber}`

  return (
    <section className="editor-layout">
      <div className="editor no-print">
        <div className="editor-head">
          <div>
            <div className="row gap">
              <span className={'type-pill ' + (isInv ? 'inv' : 'quo')}>{isInv ? 'Invoice' : 'Quotation'}</span>
              {initial && <StatusBadge status={displayStatus(initial)} />}
              {initial?.fromQuote && <span className="muted small">from quote {initial.fromQuote}</span>}
              {initial?.convertedInvoice && <span className="muted small">Invoiced as {initial.convertedInvoice}</span>}
            </div>
            <h1>{title}</h1>
          </div>
        </div>

        {cancelled && (
          <div className="alert"><Icon name="ban" /> This invoice is cancelled and its parts were put back in stock. Re-activate it to edit.</div>
        )}

        {initial && isInv && <InvoicePayments invoice={initial} isAdmin={isAdmin} onUpdated={onSaved} toast={toast} />}
        {!cancelled && hasDraft && <div className="draft-note row between">
          <span className="muted small">{draftUnavailable ? 'Draft storage is unavailable. Save before leaving.' : 'Draft saved on this browser'}</span>
          <button type="button" className="link small" disabled={busy} onClick={() => {
            if (confirm('Discard unsaved edits?')) {
              removeDraft(draftKey)
              onDiscard()
            }
          }}>Discard draft</button>
        </div>}
        <fieldset disabled={cancelled || busy}>
          <div className="card">
            <h3><span className="step">1</span> Customer
              {hasCustomer && <button type="button" className="clear-link" onClick={clearCustomer}><Icon name="x" size={13} /> Clear</button>}
            </h3>
            <label>Name
              <ClearInput list="customers" value={customerName} placeholder="e.g. Mr. Monatle" onValue={onCustomerName} />
            </label>
            <datalist id="customers">{[...customers.keys()].map(n => <option key={n} value={n} />)}</datalist>
            <div className="grid2">
              <label>Phone<ClearInput type="tel" value={customerPhone} onValue={setCustomerPhone} /></label>
              <label>Email<ClearInput type="email" value={customerEmail} onValue={setCustomerEmail} /></label>
            </div>
            <label>Customer address
              <ClearTextarea rows={2} value={customerAddress} placeholder="Optional"
                             onValue={setCustomerAddress} />
            </label>
            <div className="grid2">
              <label>Date
                <input type="date" value={date} onChange={e => {
                  setDate(e.target.value)
                  if (e.target.value && !isInv) setDueDate(addDays(e.target.value, defaultDays))
                }} />
              </label>
              {!isInv && <label>Valid until
                <input type="date" value={dueDate ?? ''} onChange={e => setDueDate(e.target.value)} />
              </label>}
            </div>
            <h3>Vehicle details</h3>
            <div className="grid2">
              {vehicleFields.map(([key, label, maxLength]) => <label key={key}>{label}
                <ClearInput value={vehicle[key]} maxLength={maxLength} onValue={value => setVehicle(v => ({ ...v, [key]: value }))} />
              </label>)}
            </div>
          </div>

          <div className="card">
            <h3><span className="step">2</span> Items
              {hasItems && <button type="button" className="clear-link" onClick={() => {
                if (lines.length === 1 || confirm('Remove all items from this ' + (isInv ? 'invoice' : 'quotation') + '?')) clearItems()
              }}><Icon name="x" size={13} /> Clear items</button>}
            </h3>
            <p className="hint">
              <Icon name="box" size={15} />
              <span>
                Pick a part from stock, or <b>Service / labour</b> for work that doesn’t use stock.
                {isInv ? ' Saving takes the parts out of stock.' : ' Only parts in stock can be quoted.'}
              </span>
            </p>
            <div className="lines">
              {lines.map((l, i) => {
                const problem = l.partId ? stockProblems.get(l.partId) : undefined
                const amount = num(l.quantity) * num(l.unitPrice)
                return (
                  <div className={'line-row' + (problem ? ' has-error' : '')} key={l.key}>
                    <div className="line-top">
                      <span className="line-no">{i + 1}</span>
                      <select value={l.partId ?? ''} onChange={e => pickPart(l.key, e.target.value)}>
                        <option value="">🔧 Service / labour (not from stock)</option>
                        {parts.map(p => {
                          const avail = available(p.id)
                          const disabled = avail <= 0 && p.id !== l.partId
                          return (
                            <option key={p.id} value={p.id} disabled={disabled}>
                              {p.name} ({p.partNumber}) — {avail > 0 ? `${avail} in stock` : 'OUT OF STOCK'} — {money(p.unitPrice)}
                            </option>
                          )
                        })}
                      </select>
                      <button type="button" className="icon-btn danger" title="Remove item" onClick={() => removeLine(l.key)}>
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                    <div className="line-fields">
                      <label className="desc">Description
                        <ClearInput value={l.description} onValue={v => updateLine(l.key, { description: v })} />
                      </label>
                      <label className="qty">Qty
                        <input type="number" min={1} step={1} value={l.quantity}
                               max={l.partId ? available(l.partId) : undefined}
                               onChange={e => updateLine(l.key, { quantity: e.target.value })} />
                      </label>
                      <label className="price">Unit price (R)
                        <ClearInput type="number" min={0} step="0.01" value={l.unitPrice}
                                    onValue={v => updateLine(l.key, { unitPrice: v })} />
                      </label>
                      <div className="line-amount">{money(amount)}</div>
                    </div>
                    {problem && <div className="line-error"><Icon name="alert" size={14} /> {problem}</div>}
                  </div>
                )
              })}
            </div>
            <button type="button" className="btn dashed" onClick={() => setLines(ls => [...ls, blankLine()])}>
              <Icon name="plus" /> Add item
            </button>
          </div>

          <div className="card">
            <h3><span className="step">3</span> Totals &amp; notes</h3>
            <div className="grid2">
              <label>Discount (R)
                <ClearInput type="number" min={0} step="0.01" value={discount} onValue={setDiscount} />
              </label>
              <label>VAT ({initial?.vatRate ?? settings.vatRate}%)
                <select value={!vatEnabled ? 'none' : vatInclusive ? 'inclusive' : 'exclusive'} onChange={e => {
                  setVatEnabled(e.target.value !== 'none')
                  setVatInclusive(e.target.value === 'inclusive')
                }}>
                  <option value="none">No VAT</option>
                  <option value="exclusive">Prices exclude VAT</option>
                  <option value="inclusive">Prices include VAT</option>
                </select>
              </label>
            </div>
            <label>Notes (shown on the document)
              <ClearTextarea rows={2} value={notes} onValue={setNotes} />
            </label>
            {initial && !isInv && (
              <label>Status
                <select value={status} onChange={e => setStatus(e.target.value as DocStatus)}>
                  {QUOTE_STATUSES.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}
                </select>
              </label>
            )}
            <div className="sum-box">
              <div><span>Subtotal</span><span>{money(view.subtotal)}</span></div>
              {view.discount > 0 && <div><span>Discount</span><span>-{money(view.discount)}</span></div>}
              {view.vatEnabled && <div><span>{view.vatInclusive ? 'Included VAT' : 'VAT'} ({view.vatRate}%)</span><span>{money(view.vatAmount)}</span></div>}
              <div className="grand"><span>Total</span><span>{money(view.total)}</span></div>
            </div>
          </div>
        </fieldset>

        <div className="action-bar">
          {!cancelled && <>
            <button className="btn primary" disabled={busy || making} onClick={() => save()}><Icon name="save" /> Save</button>
          </>}
          <button className="btn" disabled={busy || making} onClick={print}
                  title={unsaved ? 'Save, then print on paper' : 'Print on paper'}>
            <Icon name="printer" /> {unsaved ? 'Save & print' : 'Print'}
          </button>
          <button className="btn" disabled={busy || making} onClick={download}
                  title={unsaved ? 'Save, then download it as a PDF file' : 'Download it as a PDF file'}>
            <Icon name="download" /> {making ? 'Making PDF…' : unsaved ? 'Save & download PDF' : 'Download PDF'}
          </button>
          {!cancelled && (hasCustomer || hasItems || notes) && (
            <button className="btn ghost-danger" disabled={busy} onClick={clearForm} title="Empty every field on this form">
              <Icon name="x" /> Clear form
            </button>
          )}
          {initial && !isInv && !initial.convertedInvoice && (
            <button className="btn accent" disabled={busy}
                    onClick={() => action(() => api.convert(initial.id), 'Invoice {no} created – parts taken from stock')}>
              <Icon name="convert" /> Convert to invoice
            </button>
          )}
          {initial && isInv && !cancelled && initial.payments.some(p => !p.voidedAt) && (
            <button className="btn danger" disabled title="Reverse the recorded payments (in the Payments box) before cancelling">
              <Icon name="ban" /> Cancel invoice
            </button>
          )}
          {initial && isInv && !cancelled && !initial.payments.some(p => !p.voidedAt) && (
            <button className="btn danger" disabled={busy} onClick={() => {
              if (confirm(`Cancel invoice ${initial.displayNumber}? Its parts will be put back in stock.`)) {
                action(() => api.setStatus(initial.id, 'CANCELLED'), 'Invoice {no} cancelled – stock returned')
              }
            }}><Icon name="ban" /> Cancel invoice</button>
          )}
          {initial && isInv && cancelled && (
            <button className="btn" disabled={busy}
                    onClick={() => action(() => api.setStatus(initial.id, 'UNPAID'), 'Invoice {no} re-activated')}>
              Re-activate
            </button>
          )}
        </div>
      </div>

      <ScaledPage>
        <DocumentView doc={view} settings={settings} />
      </ScaledPage>
    </section>
  )
}
