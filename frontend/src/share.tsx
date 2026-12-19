import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { DocumentView } from './components/DocumentView'
import { longDate, money } from './format'
import type { SalesDoc, Settings } from './types'

/* Sharing a saved quotation or invoice: as a PDF file, on WhatsApp, by email or on paper. */

const kind = (d: SalesDoc) => d.type === 'INVOICE' ? 'Invoice' : 'Quotation'

export const pdfFileName = (d: SalesDoc) => `${kind(d)} ${d.displayNumber}.pdf`

/** A South African cell number (0821234567) or an international one, as WhatsApp wants it: digits only. */
export function whatsAppNumber(phone: string | null): string {
  const p = (phone ?? '').trim().replace(/[\s().-]/g, '')
  if (/^0\d{9}$/.test(p)) return '27' + p.slice(1)
  if (/^\+?[1-9]\d{9,14}$/.test(p)) return p.replace(/^\+/, '')
  return ''
}

/** The covering message that goes with the document. */
export function shareMessage(d: SalesDoc, s: Settings): string {
  const isInv = d.type === 'INVOICE'
  const lines = [
    `Hi ${d.customerName.slice(0, 120)},`,
    '',
    `Please find ${isInv ? 'invoice' : 'quotation'} ${d.displayNumber} from ${s.name.slice(0, 100)} attached.`,
    '',
    ...d.lines.map(l => `• ${l.quantity} × ${l.description.replace(/\s+/g, ' ')} – ${money(l.amount)}`),
    '',
    ...(d.discount > 0 ? [`Discount: -${money(d.discount)}`] : []),
    ...(d.vatEnabled ? [`${d.vatInclusive ? 'VAT included' : 'VAT'}: ${money(d.vatAmount)}`] : []),
    `Total: ${money(d.total)}`,
  ]
  if (isInv) {
    if (d.status === 'PAID') {
      lines.push('', 'This invoice is paid in full. Thank you!')
    } else if (d.status !== 'CANCELLED') {
      if (d.amountPaid > 0) lines.push(`Paid so far: ${money(d.amountPaid)}`, `Balance due: ${money(d.balanceDue)}`)
      if (d.dueDate) lines.push(`Due by: ${longDate(d.dueDate)}`)
      lines.push('', 'Banking details:',
        `${s.bankName} · Account ${s.accountNo} · Branch code ${s.branchCode}`,
        `Account holder: ${s.accountHolder}`,
        `Reference: ${d.displayNumber}`)
    }
  } else {
    if (d.dueDate) lines.push(`Valid until: ${longDate(d.dueDate)}`)
    lines.push('', `To accept, reply to this message and quote ${d.displayNumber}.`)
  }
  lines.push('', 'Kind regards', s.tradingAs || s.name, ...(s.phone ? [s.phone] : []))
  return lines.join('\n')
}

export const shareSubject = (d: SalesDoc, s: Settings) => `${kind(d)} ${d.displayNumber} from ${s.tradingAs || s.name}`

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())

export interface Recipient { label: string; value: string }

/** Ready-made choices offered when asking who to send to (the user can always type another). */
export function recipientChoices(d: SalesDoc, s: Settings, channel: 'wa' | 'mail'): Recipient[] {
  const out: Recipient[] = []
  if (channel === 'wa') {
    if (whatsAppNumber(s.whatsappNumber)) out.push({ label: 'Company', value: s.whatsappNumber.trim() })
    if (whatsAppNumber(d.customerPhone)) out.push({ label: 'Customer', value: d.customerPhone!.trim() })
  } else {
    if (d.customerEmail && isEmail(d.customerEmail)) out.push({ label: 'Customer', value: d.customerEmail.trim() })
    if (s.email && isEmail(s.email)) out.push({ label: 'Company', value: s.email.trim() })
  }
  return out.filter((r, i) => out.findIndex(o => o.value === r.value) === i)
}

/** Opens a WhatsApp chat with the number that was entered. */
export function whatsAppUrl(d: SalesDoc, s: Settings, to: string): string {
  const number = whatsAppNumber(to)
  // not going to the customer directly: say who it is for, so it can be passed on
  const forWho = number !== whatsAppNumber(d.customerPhone)
    ? [`📄 ${kind(d)} ${d.displayNumber} for ${[d.customerName, d.customerPhone, d.customerEmail].filter(x => x?.trim()).join(' · ')}`, '', ''].join('\n')
    : ''
  return `https://wa.me/${number}?text=${encodeURIComponent(forWho + shareMessage(d, s))}`
}

export function emailUrl(d: SalesDoc, s: Settings, to: string): string {
  return `mailto:${to.trim()}?subject=${encodeURIComponent(shareSubject(d, s))}&body=${encodeURIComponent(shareMessage(d, s))}`
}

/** Draws the A4 document exactly as it prints and turns it into a PDF file. */
export async function documentPdf(d: SalesDoc, s: Settings): Promise<File> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')])

  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;background:#fff;pointer-events:none'
  document.body.appendChild(host)
  const root = createRoot(host)
  try {
    flushSync(() => root.render(<DocumentView doc={d} settings={s} />))
    const page = host.firstElementChild as HTMLElement
    await Promise.all([...page.querySelectorAll('img')].map(img => img.complete ? null
      : new Promise(done => { img.onload = img.onerror = done })))
    await document.fonts?.ready

    const canvas = await html2canvas(page, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false })
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
    pdf.setProperties({ title: `${kind(d)} ${d.displayNumber}`, author: s.name, subject: d.customerName })

    const pageW = 210, pageH = 297
    const pxPerPage = Math.floor(canvas.width * pageH / pageW)
    if (canvas.height <= pxPerPage + 4) {
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, Math.min(pageH, canvas.height * pageW / canvas.width))
    } else {
      // a long document runs over several A4 pages
      for (let y = 0, n = 0; y < canvas.height; y += pxPerPage, n++) {
        const slice = document.createElement('canvas')
        slice.width = canvas.width
        slice.height = Math.min(pxPerPage, canvas.height - y)
        const ctx = slice.getContext('2d')!
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, slice.width, slice.height)
        ctx.drawImage(canvas, 0, -y)
        if (n > 0) pdf.addPage()
        pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, slice.height * pageW / slice.width)
      }
    }
    return new File([pdf.output('blob')], pdfFileName(d), { type: 'application/pdf' })
  } finally {
    root.unmount()
    host.remove()
  }
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

/** True when this browser can hand a file to other apps (phones, and Windows/macOS share sheets on HTTPS). */
export const canShareFiles = () =>
  typeof navigator.share === 'function' && typeof navigator.canShare === 'function'
  && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })

/** Phones and tablets: WhatsApp and email can receive the PDF itself through the share sheet. */
export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches
