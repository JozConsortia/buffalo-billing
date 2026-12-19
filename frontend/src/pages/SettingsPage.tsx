import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { Icon } from '../components/Icon'
import type { Settings } from '../types'

interface Props {
  settings: Settings
  onSaved: (s: Settings) => void
  toast: (msg: string, error?: boolean) => void
}

type TextKey = { [K in keyof Settings]: Settings[K] extends string ? K : never }[keyof Settings]
type NumKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings]

const showLogoSettings = false

export function SettingsPage({ settings, onSaved, toast }: Props) {
  const [s, setS] = useState<Settings>(settings)
  const [busy, setBusy] = useState(false)

  const text = (k: TextKey, label: string) => (
    <label>{label}<input value={s[k] ?? ''} onChange={e => setS({ ...s, [k]: e.target.value })} /></label>
  )
  const number = (k: NumKey, label: string, step = 1) => (
    <label>{label}<input type="number" step={step} min={0} value={s[k]}
                         onChange={e => setS({ ...s, [k]: Number(e.target.value) })} /></label>
  )

  function pickLogo(file: File | undefined) {
    if (!file) return
    if (file.size > 3_000_000) return toast('Logo is too large (max 3 MB)', true)
    const reader = new FileReader()
    reader.onload = () => setS(x => ({ ...x, logo: String(reader.result) }))
    reader.readAsDataURL(file)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      onSaved(await api.saveSettings(s))
      toast('Settings saved')
    } catch (err) { toast((err as Error).message, true) } finally { setBusy(false) }
  }

  return (
    <section className="page-section">
      <form onSubmit={submit}>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="muted">These details appear on every quotation and invoice</p>
        </div>
        <button className="btn primary" disabled={busy}><Icon name="save" /> Save settings</button>
      </div>

      <div className="settings-grid">
      <div className="card">
        <h3>Company</h3>
        <div className="grid2">
          {text('name', 'Company name')}
          {text('tradingAs', 'Trading as')}
          {text('tagline', 'Tagline')}
          {text('registrationNo', 'Registration no.')}
          {text('bbbeeStatus', 'B-BBEE status')}
          {text('phone', 'Phone')}
          {text('email', 'Email')}
          {text('address', 'Address')}
          <label>WhatsApp number for sending documents
            <input value={s.whatsappNumber ?? ''} placeholder='Blank = send to the customer' onChange={e => setS({ ...s, whatsappNumber: e.target.value })} />
            <span className='muted small'>The WhatsApp button sends quotations and invoices to this number. Leave it empty to send straight to the customer.</span>
          </label>
        </div>
        {showLogoSettings && <div className="logo-row">
          <img src={s.logo || '/logo.png'} alt="" />
          <label>Logo<input type="file" accept="image/*" onChange={e => pickLogo(e.target.files?.[0])} /></label>
          {s.logo && <button type="button" className="btn small" onClick={() => setS({ ...s, logo: null })}>Use default logo</button>}
        </div>}
      </div>

      <div className="card">
        <h3>Banking details</h3>
        <div className="grid2">
          {text('bankName', 'Bank')}
          {text('accountHolder', 'Account holder')}
          {text('accountNo', 'Account no.')}
          {text('branchCode', 'Branch code')}
        </div>

        <h3>Numbering &amp; tax</h3>
        <div className="grid2">
          {number('nextInvoiceNo', 'Next invoice number')}
          {number('nextQuoteNo', 'Next quotation number')}
          {number('paymentTermsDays', 'Invoice payment terms (days)')}
          {number('quoteValidDays', 'Quotation valid for (days)')}
          {number('vatRate', 'VAT rate (%)', 0.01)}
          {text('vatNo', 'VAT number (if registered)')}
        </div>
      </div>
      </div>
      </form>
    </section>
  )
}
