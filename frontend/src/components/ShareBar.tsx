import { useState } from 'react'
import {
  canShareFiles, documentPdf, downloadFile, emailUrl, isTouchDevice, shareMessage, shareSubject, whatsAppNumber, whatsAppUrl,
} from '../share'
import type { SalesDoc, Settings } from '../types'
import { Icon } from './Icon'

interface Props {
  doc: SalesDoc
  settings: Settings
  /** Set while the form has unsaved changes: the saved version is what gets sent. */
  unsaved: boolean
  toast: (msg: string, error?: boolean) => void
}

/** Print, download, WhatsApp or email a saved quotation / invoice. */
export function ShareBar({ doc, settings, unsaved, toast }: Props) {
  const [working, setWorking] = useState<string | null>(null)
  const [nativeShare] = useState(canShareFiles)
  const what = doc.type === 'INVOICE' ? 'invoice' : 'quotation'
  const disabled = unsaved || working !== null

  async function run(label: string, fn: () => Promise<void>) {
    setWorking(label)
    try {
      await fn()
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Could not prepare the PDF: ' + (e as Error).message, true)
    } finally {
      setWorking(null)
    }
  }

  /** Hands the PDF to another app (phone share sheet). Returns false when the browser refuses. */
  async function shareFile(file: File, withText: boolean): Promise<boolean> {
    try {
      await navigator.share({
        files: [file],
        title: shareSubject(doc, settings),
        ...(withText ? { text: shareMessage(doc, settings) } : {}),
      })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return true // the user closed the share sheet
      return false
    }
  }

  const download = () => run('pdf', async () => {
    const file = await documentPdf(doc, settings)
    downloadFile(file)
    toast(`${file.name} saved to your Downloads`)
  })

  const whatsApp = () => {
    if (isTouchDevice() && nativeShare) {
      return run('wa', async () => {
        const file = await documentPdf(doc, settings)
        if (!await shareFile(file, true)) {
          downloadFile(file)
          window.open(whatsAppUrl(doc, settings), '_blank', 'noopener')
        }
      })
    }
    // Computers: open the chat with the message ready, and save the PDF to attach with the paper clip.
    window.open(whatsAppUrl(doc, settings), '_blank', 'noopener')
    return run('wa', async () => {
      const file = await documentPdf(doc, settings)
      downloadFile(file)
      toast(`${file.name} downloaded – in WhatsApp click 📎 and attach it`
        + (whatsAppNumber(doc.customerPhone) ? '' : '. (No cell number on this ' + what + ', so pick the contact in WhatsApp.)'))
    })
  }

  const email = () => {
    if (isTouchDevice() && nativeShare) {
      return run('mail', async () => {
        const file = await documentPdf(doc, settings)
        if (!await shareFile(file, true)) {
          downloadFile(file)
          openLink(emailUrl(doc, settings))
        }
      })
    }
    openLink(emailUrl(doc, settings))
    return run('mail', async () => {
      const file = await documentPdf(doc, settings)
      downloadFile(file)
      toast(`${file.name} downloaded – attach it to the email`
        + (doc.customerEmail?.trim() ? '' : '. (No email address on this ' + what + ', so type it in.)'))
    })
  }

  const share = () => run('share', async () => {
    const file = await documentPdf(doc, settings)
    if (!await shareFile(file, false)) {
      downloadFile(file)
      toast(`${file.name} downloaded (this browser could not open the share menu)`)
    }
  })

  const busyLabel = (key: string, label: string) => working === key ? 'Preparing PDF…' : label

  return (
    <div className="share-bar">
      <div className="share-head">
        <b>Send or print this {what}</b>
        {unsaved && <span className="share-warn"><Icon name="alert" size={14} /> Save your changes first</span>}
      </div>
      <div className="share-buttons">
        <button type="button" className="btn" disabled={disabled} onClick={() => window.print()}
                title="Print on paper, or choose “Save as PDF” as the printer">
          <Icon name="printer" /> Print
        </button>
        <button type="button" className="btn" disabled={disabled} onClick={download} title="Save the A4 document as a PDF file">
          <Icon name="download" /> {busyLabel('pdf', 'Download PDF')}
        </button>
        <button type="button" className="btn wa" disabled={disabled} onClick={whatsApp}
                title={whatsAppNumber(doc.customerPhone) ? `Send to ${doc.customerPhone} on WhatsApp` : 'Send on WhatsApp'}>
          <Icon name="whatsapp" /> {busyLabel('wa', 'WhatsApp')}
        </button>
        <button type="button" className="btn mail" disabled={disabled} onClick={email}
                title={doc.customerEmail?.trim() ? `Email to ${doc.customerEmail}` : 'Send by email'}>
          <Icon name="mail" /> {busyLabel('mail', 'Email')}
        </button>
        {nativeShare && (
          <button type="button" className="btn" disabled={disabled} onClick={share}
                  title="Send the PDF with any app on this device (Bluetooth, Outlook, Gmail, Teams…)">
            <Icon name="share" /> {busyLabel('share', 'More…')}
          </button>
        )}
      </div>
    </div>
  )
}

function openLink(href: string) {
  const a = document.createElement('a')
  a.href = href
  document.body.appendChild(a)
  a.click()
  a.remove()
}
