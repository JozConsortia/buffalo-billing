import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { DocumentView } from './components/DocumentView'
import type { SalesDoc, Settings } from './types'

/* Download a saved quotation or invoice as a PDF file: an exact A4 copy of the printed page, made in the browser. */

const kind = (d: SalesDoc) => d.type === 'INVOICE' ? 'Invoice' : 'Quotation'

export const pdfFileName = (d: SalesDoc) =>
  `${kind(d)} ${d.displayNumber} - ${d.customerName.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60)}.pdf`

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
