import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { longDate, money } from '../format'
import type { DocStatus, DocType, Settings, Vehicle } from '../types'

export interface DocViewModel {
  type: DocType
  displayNumber: string
  date: string
  dueDate: string | null
  customerName: string
  customerPhone: string | null
  customerEmail: string | null
  customerAddress: string | null
  vehicle: Vehicle | null
  lines: { description: string; quantity: number; unitPrice: number; amount: number }[]
  subtotal: number
  discount: number
  vatEnabled: boolean
  vatInclusive: boolean
  vatRate: number
  vatAmount: number
  total: number
  notes: string | null
  status: DocStatus
}

/** The A4 invoice / quotation exactly as it is printed. */
export function DocumentView({ doc, settings }: { doc: DocViewModel; settings: Settings }) {
  const s = settings
  const isInv = doc.type === 'INVOICE'
  const no = doc.displayNumber
  const showUnit = doc.lines.some(l => l.quantity !== 1)
  const contact = [s.phone, s.email, s.address].filter(Boolean).join('  •  ')
  const vehicle = doc.vehicle && [[doc.vehicle.make, doc.vehicle.model, doc.vehicle.year].filter(Boolean).join(' '),
    doc.vehicle.registration, doc.vehicle.engineOrVin].filter(Boolean).join(' · ')
  const extra = [doc.customerAddress, doc.customerPhone, doc.customerEmail, vehicle && `Vehicle: ${vehicle}`].filter(Boolean).join('\n')
  const customer = doc.customerName || '—'
  const nameWords = s.name.trim().split(' ')
  const footRight = [
    s.registrationNo && `Reg. No. ${s.registrationNo}`,
    s.vatNo && `VAT No. ${s.vatNo}`,
    s.bbbeeStatus,
  ].filter(Boolean).join('  •  ')

  return (
    <div className="page">
      <div className="doc-head">
        <img src={s.logo || '/logo.png'} alt="" />
        <div>
          <h1>
            {nameWords.length > 1 ? <>{nameWords.slice(0, -1).join(' ')}<br />{nameWords.at(-1)}</> : s.name}
          </h1>
          {s.tradingAs && <div className="ta">{s.tradingAs}</div>}
          <div className="tagline">{s.tagline}</div>
          {contact && <div className="contact">{contact}</div>}
        </div>
      </div>

      <div className="band">
        <div>
          <div className="title">{isInv ? 'INVOICE' : 'QUOTATION'}</div>
          <div className="num">{isInv ? 'Invoice' : 'Quote'} No. {no}</div>
        </div>
        <div className="meta">
          Date: {longDate(doc.date)}<br />
          <b>To: {customer}</b>
          {doc.dueDate && <div className="sub">{isInv ? 'Due' : 'Valid until'}: {longDate(doc.dueDate)}</div>}
        </div>
      </div>

      <div className="doc-body">
        {extra && <div className="cust-extra">{extra}</div>}
        <table className="doc-table">
          <thead>
            <tr>
              <th className="c-no">No.</th>
              <th>Description</th>
              <th className="c-qty">Qty</th>
              {showUnit && <th className="c-price">Unit Price</th>}
              <th className="c-amt">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.length === 0 && (
              <tr><td colSpan={showUnit ? 5 : 4} style={{ color: '#999' }}>Add items on the left…</td></tr>
            )}
            {doc.lines.map((l, i) => (
              <tr key={i}>
                <td className="c-no">{i + 1}</td>
                <td>{l.description}</td>
                <td className="c-qty">{l.quantity}</td>
                {showUnit && <td className="c-price">{money(l.unitPrice)}</td>}
                <td className="c-amt">{money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="totals">
          {(doc.discount > 0 || doc.vatEnabled) && (
            <div className="line"><span>{doc.vatInclusive ? 'Subtotal incl. VAT' : 'Subtotal'}</span><span>{money(doc.subtotal)}</span></div>
          )}
          {doc.discount > 0 && <div className="line"><span>Discount</span><span>-{money(doc.discount)}</span></div>}
          {doc.vatEnabled && (
            <div className="line"><span>{doc.vatInclusive ? 'Included VAT' : 'VAT'} ({doc.vatRate}%)</span><span>{money(doc.vatAmount)}</span></div>
          )}
          <div className="grand"><span>TOTAL:</span><span>{money(doc.total)}</span></div>
        </div>

        {doc.notes && <div className="notes">{doc.notes}</div>}

        <div className="bank">
          <h4>BANKING DETAILS:</h4>
          Bank: {s.bankName}<br />
          Account Holder: {s.accountHolder}<br />
          <b>Account No: {s.accountNo}</b><br />
          Branch Code: {s.branchCode}
        </div>

        <div className="thanks">
          <h4>Thank you for your business!</h4>
          <p>
            {isInv
              ? `Please use Invoice No. ${no} as reference when paying.`
              : `This quotation is valid until ${longDate(doc.dueDate)}. Please quote ${no} when accepting or paying.`}
          </p>
        </div>
      </div>

      {isInv && doc.status === 'PAID' && <div className="stamp paid">PAID</div>}
      {isInv && doc.status === 'CANCELLED' && <div className="stamp cancelled">CANCELLED</div>}

      <div className="doc-foot">
        <span>{isInv ? 'Invoice' : 'Quotation'} {no}  -  {customer}  -  Total {money(doc.total)}</span>
        <span>{footRight}</span>
      </div>
    </div>
  )
}

/** Shrinks the A4 page to fit the available width on screen (printing is always full size). */
export function ScaledPage({ children }: { children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const fit = () => {
      const page = el.firstElementChild as HTMLElement | null
      if (!page) return
      page.style.zoom = '1'
      const ratio = (el.clientWidth - 4) / page.offsetWidth
      page.style.zoom = ratio > 0 && ratio < 1 ? ratio.toFixed(3) : '1'
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <div className="preview-wrap print-area" ref={wrap}>{children}</div>
}
