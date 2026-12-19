import { useState, type FormEvent } from 'react'
import {
  canShareFiles, documentPdf, downloadFile, emailUrl, isEmail, recipientChoices, shareSubject, whatsAppNumber, whatsAppUrl,
} from '../share'
import type { SalesDoc, Settings } from '../types'
import { Icon } from './Icon'
import { Modal } from './ui'

interface Props {
  doc: SalesDoc
  settings: Settings
  /** Set while the form has unsaved changes: the saved version is what gets sent. */
  unsaved: boolean
  toast: (msg: string, error?: boolean) => void
}

type Channel = 'wa' | 'mail'

/** Print, download, WhatsApp or email a saved quotation / invoice. */
export function ShareBar({ doc, settings, unsaved, toast }: Props) {
  const [working, setWorking] = useState<string | null>(null)
  const [nativeShare] = useState(canShareFiles)
  const [ask, setAsk] = useState<Channel | null>(null)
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

  const download = () => run('pdf', async () => {
    const file = await documentPdf(doc, settings)
    downloadFile(file)
    toast(`${file.name} saved to your Downloads`)
  })

  /** Called from the "send to" box: open the chat / email for that recipient and save the PDF to attach. */
  function send(channel: Channel, to: string) {
    setAsk(null)
    if (channel === 'wa') window.open(whatsAppUrl(doc, settings, to), '_blank', 'noopener')
    else openLink(emailUrl(doc, settings, to))
    run(channel, async () => {
      const file = await documentPdf(doc, settings)
      downloadFile(file)
      toast(channel === 'wa'
        ? `${file.name} downloaded – in the WhatsApp chat with ${to} click 📎 and attach it`
        : `${file.name} downloaded – attach it to the email to ${to}`)
    })
  }

  const share = () => run('share', async () => {
    const file = await documentPdf(doc, settings)
    try {
      await navigator.share({ files: [file], title: shareSubject(doc, settings) })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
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
        <button type="button" className="btn wa" disabled={disabled} onClick={() => setAsk('wa')} title="Send on WhatsApp – you choose the number">
          <Icon name="whatsapp" /> {busyLabel('wa', 'WhatsApp')}
        </button>
        <button type="button" className="btn mail" disabled={disabled} onClick={() => setAsk('mail')} title="Send by email – you choose the address">
          <Icon name="mail" /> {busyLabel('mail', 'Email')}
        </button>
        {nativeShare && (
          <button type="button" className="btn" disabled={disabled} onClick={share}
                  title="Send the PDF with any app on this device (Bluetooth, Outlook, Gmail, Teams…)">
            <Icon name="share" /> {busyLabel('share', 'More…')}
          </button>
        )}
      </div>
      {ask && <RecipientDialog channel={ask} doc={doc} settings={settings} onSend={to => send(ask, to)} onClose={() => setAsk(null)} />}
    </div>
  )
}

/** Asks who the document goes to: a WhatsApp number or an email address. */
function RecipientDialog({ channel, doc, settings, onSend, onClose }: {
  channel: Channel; doc: SalesDoc; settings: Settings; onSend: (to: string) => void; onClose: () => void
}) {
  const isWa = channel === 'wa'
  const choices = recipientChoices(doc, settings, channel)
  const [to, setTo] = useState(choices[0]?.value ?? '')
  const [touched, setTouched] = useState(false)
  const valid = isWa ? whatsAppNumber(to) !== '' : isEmail(to)
  const what = doc.type === 'INVOICE' ? 'invoice' : 'quotation'

  function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (valid) onSend(to.trim())
  }

  return (
    <Modal title={isWa ? `Send ${what} ${doc.displayNumber} on WhatsApp` : `Email ${what} ${doc.displayNumber}`} onClose={onClose}>
      <form onSubmit={submit} className="recipient-form" noValidate>
        <label>{isWa ? 'Send to WhatsApp number' : 'Send to email address'}
          <input autoFocus type={isWa ? 'tel' : 'email'} inputMode={isWa ? 'tel' : 'email'} value={to}
                 placeholder={isWa ? 'e.g. 065 708 3067' : 'e.g. name@example.co.za'}
                 onChange={e => setTo(e.target.value)} onBlur={() => setTouched(true)} />
        </label>
        {touched && !valid && (
          <div className="line-error"><Icon name="alert" size={14} />
            {isWa ? ' Enter a cell number like 065 708 3067 or +27 65 708 3067' : ' Enter a valid email address'}
          </div>
        )}
        {choices.length > 0 && (
          <div className="recipient-choices">
            <span className="muted small">Quick pick:</span>
            {choices.map(c => (
              <button type="button" key={c.value} className={'chip' + (c.value === to.trim() ? ' on' : '')} onClick={() => setTo(c.value)}>
                {c.label}: {c.value}
              </button>
            ))}
          </div>
        )}
        <p className="muted small">
          {isWa ? 'WhatsApp opens a chat with this number and the message ready. ' : 'Your email program opens a new email to this address. '}
          The PDF is saved to your Downloads at the same time – attach it before you press send.
        </p>
        <div className="row gap end">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary"><Icon name={isWa ? 'whatsapp' : 'mail'} /> {isWa ? 'Open WhatsApp' : 'Open email'}</button>
        </div>
      </form>
    </Modal>
  )
}

function openLink(href: string) {
  const a = document.createElement('a')
  a.href = href
  document.body.appendChild(a)
  a.click()
  a.remove()
}
