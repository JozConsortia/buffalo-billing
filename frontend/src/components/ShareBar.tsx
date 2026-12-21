import { useState } from 'react'
import { documentPdf, downloadFile } from '../pdf'
import type { SalesDoc, Settings } from '../types'
import { Icon } from './Icon'

interface Props {
  doc: SalesDoc
  settings: Settings
  /** Set while the form has unsaved changes: save first so the printout / PDF matches what is stored. */
  unsaved: boolean
  toast: (msg: string, error?: boolean) => void
}

/** Print a saved quotation / invoice, or download it as a PDF file. */
export function ShareBar({ doc, settings, unsaved, toast }: Props) {
  const what = doc.type === 'INVOICE' ? 'invoice' : 'quotation'
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      const file = await documentPdf(doc, settings)
      downloadFile(file)
      toast(`Downloaded ${file.name}`)
    } catch {
      toast('Could not make the PDF. Try again, or use Print and choose “Save as PDF”.', true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="share-bar">
      <div className="share-head">
        <b>Print or download this {what}</b>
        {unsaved && <span className="share-warn"><Icon name="alert" size={14} /> Save your changes first</span>}
      </div>
      <div className="share-buttons">
        <button type="button" className="btn primary" disabled={unsaved} onClick={() => window.print()}
                title="Print on paper">
          <Icon name="printer" /> Print {what}
        </button>
        <button type="button" className="btn" disabled={unsaved || busy} onClick={download}
                title={`Save the ${what} as a PDF file`}>
          <Icon name="download" /> {busy ? 'Making PDF…' : 'Download PDF'}
        </button>
      </div>
    </div>
  )
}
