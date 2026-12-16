import { useState } from 'react'
import { api } from '../api'
import { money } from '../format'
import { parsePriceList } from '../priceList'
import type { PriceListRow } from '../types'
import { Modal } from './ui'

export function PriceListImport({ onClose, onImported }: {
  onClose: () => void
  onImported: (message: string) => void
}) {
  const [rows, setRows] = useState<PriceListRow[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function load(file?: File) {
    setRows([])
    setError('')
    if (!file) return
    setBusy(true)
    try {
      if (file.size > 2_000_000) throw new Error('Choose a CSV smaller than 2 MB')
      setRows(parsePriceList(await file.text()))
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const result = await api.importPrices(rows)
      onImported(`${result.added} added, ${result.updated} updated`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal title="Import price list" onClose={() => { if (!busy) onClose() }} wide>
      <div className="modal-body">
        <p>Use a comma-separated CSV. The required columns are <b>partNumber</b> and <b>unitPrice</b>. New parts also need <b>name</b>.
          You can include description, quantity, and reorderLevel. Quantity applies to new parts only.</p>
        <p><a download="buffalo-price-list.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(
          'partNumber,name,unitPrice,description,quantity,reorderLevel\nBP-104,Front brake pad set,480.00,,0,2\n',
        )}>Download sample CSV</a></p>
        <label>CSV file <input type="file" accept=".csv,text/csv" disabled={busy} onChange={e => void load(e.target.files?.[0])} /></label>
        {error && <p className="alert" role="alert">{error}</p>}
        {rows.length > 0 && <>
          <p>{rows.length} {rows.length === 1 ? 'part' : 'parts'} ready to import</p>
          <ul>{rows.slice(0, 4).map(row => <li key={row.partNumber}>{row.partNumber} · {row.name || 'Price update'} · {money(row.unitPrice)}</li>)}</ul>
        </>}
        <div className="row gap end">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" disabled={busy || rows.length === 0}
            onClick={() => void submit()}>Import prices</button>
        </div>
      </div>
    </Modal>
  )
}
