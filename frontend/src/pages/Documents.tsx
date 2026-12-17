import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { StatusBadge } from '../components/ui'
import { displayStatus, longDate, money } from '../format'
import type { Dashboard, DocType, SalesDoc } from '../types'

interface Props {
  onOpen: (doc: SalesDoc) => void
  onNew: (type: DocType) => void
  onStockChanged: () => void
  toast: (msg: string, error?: boolean) => void
  isAdmin: boolean
}

type Filter = 'ALL' | 'INVOICE' | 'QUOTE' | 'OUTSTANDING' | 'OVERDUE' | 'OPEN_QUOTES'

const FILTERS: { key: Filter; label: string; test: (d: SalesDoc) => boolean }[] = [
  { key: 'ALL', label: 'All', test: () => true },
  { key: 'INVOICE', label: 'Invoices', test: d => d.type === 'INVOICE' },
  { key: 'QUOTE', label: 'Quotations', test: d => d.type === 'QUOTE' },
  { key: 'OUTSTANDING', label: 'Outstanding', test: d => d.type === 'INVOICE' && d.balanceDue > 0 },
  { key: 'OVERDUE', label: 'Overdue', test: d => displayStatus(d) === 'OVERDUE' },
  { key: 'OPEN_QUOTES', label: 'Open quotes', test: d => d.type === 'QUOTE' && d.status === 'SENT' },
]

export function Documents({ onOpen, onNew, onStockChanged, toast, isAdmin }: Props) {
  const [docs, setDocs] = useState<SalesDoc[] | null>(null)
  const [dash, setDash] = useState<Dashboard | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('ALL')

  const load = useCallback(async () => {
    try {
      const [d, s] = await Promise.all([api.documents(), api.dashboard()])
      setDocs(d)
      setDash(s)
    } catch (e) { toast((e as Error).message, true) }
  }, [toast])

  useEffect(() => { load() }, [load])

  async function run(fn: () => Promise<unknown>, msg: string, stock = false) {
    try {
      await fn()
      toast(msg)
      await load()
      if (stock) onStockChanged()
    } catch (e) { toast((e as Error).message, true) }
  }

  const all = docs ?? []
  const q = search.trim().toLowerCase()
  const test = FILTERS.find(f => f.key === filter)!.test
  const shown = all.filter(d => test(d) &&
    (!q || d.displayNumber.toLowerCase().includes(q) || d.customerName.toLowerCase().includes(q)))

  return (
    <section className="page-section">
      <div className="page-head">
        <div>
          <h1>Quotations &amp; Invoices</h1>
          <p className="muted">Everything you have quoted and invoiced</p>
        </div>
        <div className="row gap">
          <button className="btn" onClick={() => onNew('QUOTE')}><Icon name="quote" /> New quotation</button>
          <button className="btn primary" onClick={() => onNew('INVOICE')}><Icon name="invoice" /> New invoice</button>
        </div>
      </div>

      {dash && (
        <div className="kpis compact">
          <div className="kpi"><div><div className="kpi-label">Invoices</div><div className="kpi-value">{dash.invoiceCount}</div></div></div>
          <div className="kpi"><div><div className="kpi-label">Total invoiced</div><div className="kpi-value">{money(dash.totalInvoiced)}</div></div></div>
          <div className="kpi"><div><div className="kpi-label">Paid</div><div className="kpi-value ok-text">{money(dash.totalPaid)}</div></div></div>
          <div className="kpi"><div><div className="kpi-label">Outstanding</div><div className="kpi-value warn-text">{money(dash.outstanding)}</div></div></div>
        </div>
      )}

      <div className="card flush">
        <div className="toolbar">
          <div className="pills">
            {FILTERS.map(f => {
              const n = all.filter(f.test).length
              return (
                <button key={f.key} className={filter === f.key ? 'on' : ''} onClick={() => setFilter(f.key)}>
                  {f.label}{f.key !== 'ALL' && n > 0 && <em>{n}</em>}
                </button>
              )
            })}
          </div>
          <div className="search-box">
            <Icon name="search" />
            <input placeholder="Search number or customer…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>

        <div className="table-wrap">
          <table className="list">
            <thead>
              <tr><th>Document</th><th>Customer</th><th>Date</th><th>By</th><th className="r">Total</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {docs === null && <tr><td colSpan={7} className="empty">Loading…</td></tr>}
              {docs !== null && shown.length === 0 && (
                <tr><td colSpan={7}>
                  <div className="empty">
                    <Icon name="file" size={32} />
                    <p>{all.length === 0 ? 'No quotations or invoices yet.' : 'Nothing matches this filter.'}</p>
                  </div>
                </td></tr>
              )}
              {shown.map(d => {
                const inv = d.type === 'INVOICE'
                const label = `${inv ? 'invoice' : 'quotation'} ${d.displayNumber}`
                return (
                  <tr key={d.id} className={'clickable' + (d.status === 'CANCELLED' ? ' row-out' : '')} onClick={() => onOpen(d)}>
                    <td>
                      <div className="cell-doc">
                        <span className={'doc-icon ' + (inv ? 'inv' : 'quo')}><Icon name={inv ? 'invoice' : 'quote'} /></span>
                        <div>
                          <b>{inv ? 'Invoice' : 'Quotation'} {d.displayNumber}</b>
                          {d.fromQuote && <span className="muted small">from {d.fromQuote}</span>}
                          {d.convertedInvoice && <span className="muted small">Invoiced as {d.convertedInvoice}</span>}
                        </div>
                      </div>
                    </td>
                    <td>{d.customerName}</td>
                    <td className="nowrap">{longDate(d.date)}</td>
                    <td className="muted">{d.createdBy ?? ''}</td>
                    <td className="r nowrap"><b>{money(d.total)}</b></td>
                    <td>
                      <StatusBadge status={displayStatus(d)} />
                      {d.status === 'PART_PAID' && <div className="muted small">
                        {displayStatus(d) === 'OVERDUE' && 'Part paid · '}{money(d.balanceDue)} outstanding
                      </div>}
                    </td>
                    <td className="actions" onClick={e => e.stopPropagation()}>
                      {inv && (d.status === 'UNPAID' || d.status === 'PART_PAID') && (
                        <button className="btn small ok" title="Mark as paid"
                                onClick={() => onOpen(d)}>
                          <Icon name="wallet" size={15} /> Record payment
                        </button>
                      )}
                      {!inv && !d.convertedInvoice && (
                        <button className="btn small primary" title="Turn into an invoice (takes parts from stock)" onClick={() =>
                          run(() => api.convert(d.id), `Invoice created from ${d.displayNumber} – parts taken from stock`, true)}>
                          <Icon name="convert" size={15} /> Invoice
                        </button>
                      )}
                      {inv && d.status !== 'CANCELLED' && !d.payments.some(p => !p.voidedAt) && (
                        <button className="icon-btn" title="Cancel invoice (returns stock)" onClick={() => {
                          if (confirm(`Cancel ${label}? Its parts will be put back in stock.`)) {
                            run(() => api.setStatus(d.id, 'CANCELLED'), `Invoice ${d.displayNumber} cancelled – stock returned`, true)
                          }
                        }}><Icon name="ban" /></button>
                      )}
                      {isAdmin && d.payments.length === 0 && (
                        <button className="icon-btn danger" title="Delete" onClick={() => {
                          const extra = inv && d.status !== 'CANCELLED' ? ' Its parts will be put back in stock.' : ''
                          if (confirm(`Delete ${label}? This cannot be undone.${extra}`)) {
                            run(() => api.deleteDoc(d.id), `${label} deleted`, inv)
                          }
                        }}><Icon name="trash" /></button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
