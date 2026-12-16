import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { Icon, type IconName } from '../components/Icon'
import { StatusBadge, StockBadge } from '../components/ui'
import { displayStatus, longDate, money, todayISO } from '../format'
import type { AppUser, DocType, Part, SalesDoc } from '../types'

interface Props {
  me: AppUser
  parts: Part[]
  onNew: (type: DocType) => void
  onOpen: (doc: SalesDoc) => void
  onGo: (tab: 'inventory' | 'documents' | 'users' | 'settings') => void
  toast: (msg: string, error?: boolean) => void
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/** Short money for chart axes: R0, R500, R2.5k, R12k, R1.2m */
function shortMoney(n: number) {
  if (n >= 1_000_000) return 'R' + +(n / 1_000_000).toFixed(1) + 'm'
  if (n >= 1_000) return 'R' + +(n / 1_000).toFixed(1) + 'k'
  return 'R' + Math.round(n)
}

/** Round an axis maximum up to 1, 2, 2.5 or 5 × 10^n. */
function niceMax(v: number) {
  if (v <= 0) return 1000
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function Dashboard({ me, parts, onNew, onOpen, onGo, toast }: Props) {
  const [docs, setDocs] = useState<SalesDoc[] | null>(null)

  useEffect(() => {
    api.documents().then(setDocs).catch(e => { setDocs([]); toast((e as Error).message, true) })
  }, [toast])

  const s = useMemo(() => {
    const all = docs ?? []
    const today = todayISO()
    const month = today.slice(0, 7)
    const sum = (a: SalesDoc[]) => a.reduce((t, d) => t + d.total, 0)
    const invoices = all.filter(d => d.type === 'INVOICE' && d.status !== 'CANCELLED')
    const quotes = all.filter(d => d.type === 'QUOTE')
    const unpaid = invoices.filter(d => d.balanceDue > 0)
    const overdue = unpaid.filter(d => displayStatus(d) === 'OVERDUE')
    const monthInv = invoices.filter(d => d.date.startsWith(month))
    const monthQuotes = quotes.filter(d => d.date.startsWith(month))
    const openQuotes = quotes.filter(d => d.status === 'SENT')
    const decided = quotes.filter(d => d.status === 'ACCEPTED' || d.status === 'DECLINED')
    const accepted = decided.filter(d => d.status === 'ACCEPTED')
    const todayInv = invoices.filter(d => d.date === today)

    // last 6 months, oldest first
    const now = new Date()
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const inMonth = invoices.filter(x => x.date.startsWith(key))
      return {
        key, current: i === 5,
        label: d.toLocaleString('en-ZA', { month: 'short' }),
        long: d.toLocaleString('en-ZA', { month: 'long', year: 'numeric' }),
        total: sum(inMonth), count: inMonth.length,
      }
    })

    return {
      outstanding: unpaid.reduce((total, d) => total + d.balanceDue, 0), unpaidCount: unpaid.length,
      overdue: overdue.reduce((total, d) => total + d.balanceDue, 0), overdueCount: overdue.length,
      monthTotal: sum(monthInv), monthCount: monthInv.length,
      monthPaid: monthInv.reduce((total, d) => total + d.amountPaid, 0),
      monthVat: monthInv.reduce((total, d) => total + d.vatAmount, 0),
      monthQuoteCount: monthQuotes.length,
      openQuotes: sum(openQuotes), openQuoteCount: openQuotes.length,
      winRate: decided.length ? Math.round(accepted.length / decided.length * 100) : null,
      avgInvoice: invoices.length ? sum(invoices) / invoices.length : 0,
      todayTotal: sum(todayInv), todayCount: todayInv.length,
      todayQuotes: quotes.filter(d => d.date === today).length,
      months,
    }
  }, [docs])

  const inStock = parts.filter(p => p.status === 'IN_STOCK').length
  const low = parts.filter(p => p.status === 'LOW_STOCK').length
  const out = parts.filter(p => p.status === 'OUT_OF_STOCK').length
  const attention = parts.filter(p => p.status !== 'IN_STOCK').sort((a, b) => a.quantity - b.quantity).slice(0, 5)
  const recent = (docs ?? []).slice(0, 6)
  const monthName = new Date().toLocaleString('en-ZA', { month: 'long' })
  const paidPct = s.monthTotal ? Math.round(s.monthPaid / s.monthTotal * 100) : 0

  const axisMax = niceMax(Math.max(...s.months.map(m => m.total)))
  const date = todayISO()

  return (
    <section className="page-section dash">
      {/* ---------- welcome banner ---------- */}
      <div className="hero">
        <div className="hero-text">
          <time className="hero-date" dateTime={date}>{longDate(date)}</time>
          <h1>{greeting()}, {me.fullName.split(' ')[0]}</h1>
          <p>Here's how Buffalo Automotive Emporium is doing today.</p>
        </div>
        <div className="hero-today">
          <div>
            <span>Invoiced today</span>
            <b>{money(s.todayTotal)}</b>
            <small>{plural(s.todayCount, 'invoice')}</small>
          </div>
          <div>
            <span>Quotations today</span>
            <b>{s.todayQuotes}</b>
            <small>{plural(s.openQuoteCount, 'open quote')} in total</small>
          </div>
        </div>
        <img className="hero-mark" src="/logo.png" alt="" />
      </div>

      {/* ---------- money at a glance ---------- */}
      <div className="stats">
        <Stat tone="warn" icon="wallet" label="Outstanding" value={money(s.outstanding)}
              sub={plural(s.unpaidCount, 'open invoice')} onClick={() => onGo('documents')} />
        <Stat tone="bad" icon="clock" label="Overdue" value={money(s.overdue)}
              sub={s.overdueCount ? `${s.overdueCount} past the due date` : 'Nothing overdue'} onClick={() => onGo('documents')} />
        <Stat tone="ok" icon="trending" label={`Invoiced in ${monthName}`} value={money(s.monthTotal)}
              sub={plural(s.monthCount, 'invoice')} />
        <Stat tone="info" icon="quote" label="Open quotations" value={money(s.openQuotes)}
              sub={`${s.openQuoteCount} waiting for the customer`} onClick={() => onGo('documents')} />
      </div>

      {/* ---------- sales chart + this month ---------- */}
      <div className="dash-row wide-left">
        <div className="card">
          <div className="card-head">
            <h2><Icon name="trending" /> Sales – last 6 months</h2>
            <span className="muted small">Invoiced, excluding cancelled</span>
          </div>
          <div className="bars" role="img"
               aria-label={'Invoiced per month: ' + s.months.map(m => `${m.long} ${money(m.total)}`).join(', ')}>
            <div className="bars-grid">
              {[1, 0.5, 0].map(f => (
                <div key={f} className="bars-line"><span>{shortMoney(axisMax * f)}</span></div>
              ))}
            </div>
            <div className="bars-cols">
              {s.months.map(m => (
                <div key={m.key} className={'bar-col' + (m.current ? ' current' : '')} tabIndex={0}>
                  <div className="bar-track">
                    <div className="bar" style={{ height: `${m.total ? Math.max(m.total / axisMax * 100, 1.5) : 0}%` }}>
                      {m.current && m.total > 0 && <span className="bar-value">{shortMoney(m.total)}</span>}
                      <div className="bar-tip">
                        <b>{m.long}</b>
                        <span>{money(m.total)}</span>
                        <small>{plural(m.count, 'invoice')}</small>
                      </div>
                    </div>
                  </div>
                  <span className="bar-label">{m.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card month-card">
          <div className="card-head"><h2><Icon name="wallet" /> {monthName} so far</h2></div>
          <div className="month-totals">
            <div><div className="month-total">{money(s.monthTotal)}</div><div className="muted small">invoiced this month</div></div>
            <div className="r"><div className="month-total">{money(s.monthVat)}</div><div className="muted small">VAT this month</div></div>
          </div>

          <div className="paid-bar" aria-label={`${paidPct}% paid`}>
            {s.monthTotal > 0 && <>
              {paidPct > 0 && <i className="paid" style={{ width: `${paidPct}%` }} />}
              {paidPct < 100 && <i className="unpaid" style={{ width: `${100 - paidPct}%` }} />}
            </>}
          </div>
          <div className="paid-legend">
            <span><i className="dot ok" />Paid <b>{money(s.monthPaid)}</b></span>
            <span><i className="dot warn" />Unpaid <b>{money(s.monthTotal - s.monthPaid)}</b></span>
          </div>

          <dl className="mini-stats">
            <div><dt>Invoices</dt><dd>{s.monthCount}</dd></div>
            <div><dt>Quotations</dt><dd>{s.monthQuoteCount}</dd></div>
            <div><dt>Quotes won</dt><dd>{s.winRate === null ? '–' : s.winRate + '%'}</dd></div>
            <div><dt>Average invoice</dt><dd>{shortMoney(s.avgInvoice)}</dd></div>
          </dl>
        </div>
      </div>

      {/* ---------- recent + stock ---------- */}
      <div className="dash-row wide-left">
        <div className="card">
          <div className="card-head">
            <h2><Icon name="file" /> Recent documents</h2>
            <button className="link" onClick={() => onGo('documents')}>View all <Icon name="arrowRight" size={14} /></button>
          </div>
          {docs === null ? <div className="empty">Loading…</div> : recent.length === 0 ? (
            <div className="empty">
              <Icon name="file" size={32} />
              <p>No quotations or invoices yet.</p>
              <button className="btn primary" onClick={() => onNew('QUOTE')}><Icon name="plus" /> Make your first quotation</button>
            </div>
          ) : (
            <ul className="doc-list">
              {recent.map(d => (
                <li key={d.id} onClick={() => onOpen(d)}>
                  <span className={'doc-icon ' + (d.type === 'INVOICE' ? 'inv' : 'quo')}>
                    <Icon name={d.type === 'INVOICE' ? 'invoice' : 'quote'} />
                  </span>
                  <div className="grow">
                    <b title={d.customerName}>{d.customerName}</b>
                    <span className="muted small">{d.type === 'INVOICE' ? 'Invoice' : 'Quotation'} {d.displayNumber} · {longDate(d.date)}</span>
                  </div>
                  <div className="r">
                    <b>{money(d.total)}</b>
                    <StatusBadge status={displayStatus(d)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h2><Icon name="box" /> Stock health</h2>
            <button className="link" onClick={() => onGo('inventory')}>All parts <Icon name="arrowRight" size={14} /></button>
          </div>
          {parts.length === 0 ? (
            <div className="empty">
              <Icon name="box" size={32} />
              <p>No parts in the system yet.</p>
              <button className="btn primary" onClick={() => onGo('inventory')}><Icon name="plus" /> Add parts</button>
            </div>
          ) : (
            <>
              <div className="health-bar" aria-label={`${inStock} in stock, ${low} low, ${out} out of stock`}>
                {inStock > 0 && <i className="ok" style={{ flex: inStock }} title={`${inStock} in stock`} />}
                {low > 0 && <i className="warn" style={{ flex: low }} title={`${low} low`} />}
                {out > 0 && <i className="bad" style={{ flex: out }} title={`${out} out of stock`} />}
              </div>
              <div className="health-legend">
                <div><i className="dot ok" /><b>{inStock}</b> In stock</div>
                <div><i className="dot warn" /><b>{low}</b> Low</div>
                <div><i className="dot bad" /><b>{out}</b> Out</div>
              </div>
              {attention.length === 0 ? (
                <div className="empty ok"><Icon name="check" size={28} /><p>All {parts.length} parts are well stocked.</p></div>
              ) : (
                <>
                  <div className="sub-title">Needs re-ordering</div>
                  <ul className="stock-list">
                    {attention.map(p => (
                      <li key={p.id}>
                        <div className="grow">
                          <b title={p.name}>{p.name}</b>
                          <span className="muted small">{p.partNumber} · warn at {p.reorderLevel}</span>
                        </div>
                        <span className="qty-pill">{p.quantity}</span>
                        <StockBadge status={p.status} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}

function Stat({ icon, tone, label, value, sub, onClick }: {
  icon: IconName; tone: string; label: string; value: string; sub: string; onClick?: () => void
}) {
  const body = (
    <>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className={'kpi-icon ' + tone}><Icon name={icon} size={18} /></span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-sub">{sub}</div>
    </>
  )
  return onClick
    ? <button className={'stat clickable st-' + tone} onClick={onClick}>{body}</button>
    : <div className={'stat st-' + tone}>{body}</div>
}
