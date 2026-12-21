import type { SalesDoc } from '../types'
import { Icon } from './Icon'

interface Props {
  doc: SalesDoc
  /** Set while the form has unsaved changes: save first so the printout matches what is stored. */
  unsaved: boolean
}

/** Print a saved quotation / invoice (on paper, or “Save as PDF” in the print window). */
export function ShareBar({ doc, unsaved }: Props) {
  const what = doc.type === 'INVOICE' ? 'invoice' : 'quotation'
  return (
    <div className="share-bar">
      <div className="share-head">
        <b>Print this {what}</b>
        {unsaved && <span className="share-warn"><Icon name="alert" size={14} /> Save your changes first</span>}
      </div>
      <div className="share-buttons">
        <button type="button" className="btn primary" disabled={unsaved} onClick={() => window.print()}
                title="Print on paper, or choose “Save as PDF” as the printer">
          <Icon name="printer" /> Print {what}
        </button>
      </div>
    </div>
  )
}
