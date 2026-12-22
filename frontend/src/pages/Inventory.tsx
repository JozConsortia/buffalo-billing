import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { PriceListImport } from '../components/PriceListImport'
import { Modal, StockBadge } from '../components/ui'
import { dateTime, money } from '../format'
import type { Part, PartInput, StockMovement, StockStatus } from '../types'

interface Props {
  parts: Part[]
  refresh: () => Promise<void>
  toast: (msg: string, error?: boolean) => void
  isAdmin: boolean
}

const emptyPart: PartInput = { partNumber: '', name: '', description: '', unitPrice: 0, quantity: 0, reorderLevel: 2 }

export function Inventory({ parts, refresh, toast, isAdmin }: Props) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<StockStatus | ''>('')
  const [editing, setEditing] = useState<Part | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const [adjusting, setAdjusting] = useState<Part | null>(null)
  const [history, setHistory] = useState<{ part: Part; rows: StockMovement[] } | null>(null)

  const counts = useMemo(() => ({
    IN_STOCK: parts.filter(p => p.status === 'IN_STOCK').length,
    LOW_STOCK: parts.filter(p => p.status === 'LOW_STOCK').length,
    OUT_OF_STOCK: parts.filter(p => p.status === 'OUT_OF_STOCK').length,
    value: parts.reduce((s, p) => s + p.quantity * p.unitPrice, 0),
  }), [parts])

  const shown = parts.filter(p => {
    const q = search.trim().toLowerCase()
    return (!filter || p.status === filter) &&
      (!q || p.name.toLowerCase().includes(q) || p.partNumber.toLowerCase().includes(q))
  })

  async function remove(p: Part) {
    if (!confirm(`Delete ${p.name} (${p.partNumber}) from the system?`)) return
    try {
      await api.deletePart(p.id)
      await refresh()
      toast(`${p.name} deleted`)
    } catch (e) { toast((e as Error).message, true) }
  }

  async function showHistory(p: Part) {
    try { setHistory({ part: p, rows: await api.movements(p.id) }) } catch (e) { toast((e as Error).message, true) }
  }

  return (
    <section className="page-section">
      <div className="page-head">
        <div>
          <h1>Parts &amp; Stock</h1>
          <p className="muted">What you have on the shelf. Invoices take stock off automatically.</p>
        </div>
        <div className="row gap">
          <button className="btn" onClick={() => setImporting(true)}>Import price list</button>
          <button className="btn primary" onClick={() => setEditing('new')}><Icon name="plus" /> Add part</button>
        </div>
      </div>

      <div className="kpis">
        {([
          ['IN_STOCK', 'In stock', 'ok', 'check'],
          ['LOW_STOCK', 'Low stock', 'warn', 'alert'],
          ['OUT_OF_STOCK', 'Out of stock', 'bad', 'ban'],
        ] as const).map(([key, label, tone, icon]) => (
          <button key={key} className={'kpi clickable' + (filter === key ? ' selected' : '')}
                  onClick={() => setFilter(filter === key ? '' : key)} title={filter === key ? 'Show all' : `Show only ${label.toLowerCase()}`}>
            <span className={'kpi-icon ' + tone}><Icon name={icon} size={20} /></span>
            <div><div className="kpi-label">{label}</div><div className="kpi-value">{counts[key]}</div>
              <div className="kpi-sub">{filter === key ? 'showing only these · click to clear' : 'click to filter'}</div></div>
          </button>
        ))}
        <div className="kpi">
          <span className="kpi-icon info"><Icon name="wallet" size={20} /></span>
          <div><div className="kpi-label">Stock value</div><div className="kpi-value">{money(counts.value)}</div>
            <div className="kpi-sub">at selling price</div></div>
        </div>
      </div>

      <div className="card flush">
        <div className="toolbar">
          <div className="search-box wide">
            <Icon name="search" />
            <input placeholder="Search by part name or number…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          {filter && <button className="btn small" onClick={() => setFilter('')}><Icon name="x" size={14} /> Clear filter</button>}
        </div>

        <div className="table-wrap">
          <table className="list">
            <thead>
              <tr><th>Part</th><th className="r">Price</th><th className="r">Available</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr><td colSpan={5}>
                  <div className="empty">
                    <Icon name="box" size={32} />
                    {parts.length === 0
                      ? <><p>No parts yet.</p><button className="btn primary" onClick={() => setEditing('new')}><Icon name="plus" /> Add your first part</button></>
                      : <p>No parts match.</p>}
                  </div>
                </td></tr>
              )}
              {shown.map(p => (
                <tr key={p.id} className={p.status === 'OUT_OF_STOCK' ? 'row-out' : ''}>
                  <td>
                    <div className="cell-part">
                      <span className="part-code">{p.partNumber}</span>
                      <div>
                        <b>{p.name}</b>
                        {p.description && <span className="muted small">{p.description}</span>}
                      </div>
                    </div>
                  </td>
                  <td className="r nowrap">{money(p.unitPrice)}</td>
                  <td className="r"><span className={'qty-pill ' + p.status.toLowerCase()}>{p.quantity}</span></td>
                  <td><StockBadge status={p.status} /></td>
                  <td className="actions">
                    <button className="btn small primary" onClick={() => setAdjusting(p)}>
                      <Icon name="plus" size={14} />/<Icon name="minus" size={14} /> Stock
                    </button>
                    <button className="icon-btn" title="Edit part" onClick={() => setEditing(p)}><Icon name="edit" /></button>
                    <button className="icon-btn" title="Stock history" onClick={() => showHistory(p)}><Icon name="history" /></button>
                    {isAdmin && <button className="icon-btn danger" title="Delete part" onClick={() => remove(p)}><Icon name="trash" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {importing && <PriceListImport onClose={() => setImporting(false)}
        onImported={async message => { setImporting(false); await refresh(); toast(message) }} />}
      {editing && (
        <PartForm part={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
                  onSaved={async msg => { setEditing(null); await refresh(); toast(msg) }} toast={toast} />
      )}
      {adjusting && (
        <AdjustForm part={adjusting} onClose={() => setAdjusting(null)}
                    onSaved={async msg => { setAdjusting(null); await refresh(); toast(msg) }} toast={toast} />
      )}
      {history && (
        <Modal title={`Stock history – ${history.part.name}`} onClose={() => setHistory(null)} wide>
          <table className="list">
            <thead><tr><th>When</th><th>Reason</th><th>By</th><th className="r">Change</th><th className="r">Balance</th></tr></thead>
            <tbody>
              {history.rows.length === 0 && <tr><td colSpan={5} className="muted">No stock movements yet.</td></tr>}
              {history.rows.map(m => (
                <tr key={m.id}>
                  <td>{dateTime(m.createdAt)}</td>
                  <td>{m.reason}</td>
                  <td className="muted">{m.createdBy ?? ''}</td>
                  <td className={'r ' + (m.change > 0 ? 'ok-text' : 'bad-text')}>{m.change > 0 ? '+' : ''}{m.change}</td>
                  <td className="r">{m.balanceAfter}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </section>
  )
}

const OTHER = '__other__'

function PartForm({ part, onClose, onSaved, toast }: {
  part: Part | null; onClose: () => void; onSaved: (msg: string) => void; toast: (m: string, e?: boolean) => void
}) {
  const [f, setF] = useState<PartInput>(part
    ? { partNumber: part.partNumber, name: part.name, description: part.description ?? '',
        unitPrice: part.unitPrice, quantity: part.quantity, reorderLevel: part.reorderLevel }
    : emptyPart)
  const [busy, setBusy] = useState(false)
  const [names, setNames] = useState<string[]>([])
  const [typing, setTyping] = useState(false)          // "Other" chosen: type a new name
  const [preview, setPreview] = useState('')           // the code a new part will get
  const shownPreview = f.name.trim() ? preview : ''      // no name yet: no code to show
  const set = <K extends keyof PartInput>(k: K, v: PartInput[K]) => setF(x => ({ ...x, [k]: v }))

  useEffect(() => {
    api.partNames().then(list => {
      setNames(list)
      // editing a part whose name is not in the list: show it as typed text
      if (part && !list.some(n => n.toLowerCase() === part.name.toLowerCase())) setTyping(true)
    }).catch(() => setTyping(true))
  }, [part])

  // new part: show the code it will get as soon as there is a name
  useEffect(() => {
    if (part) return
    const name = f.name.trim()
    if (!name) return
    const t = setTimeout(() => {
      api.nextPartNumber(name).then(setPreview).catch(() => setPreview(''))
    }, typing ? 300 : 0)
    return () => clearTimeout(t)
  }, [f.name, part, typing])

  const selectValue = typing ? OTHER : (names.find(n => n.toLowerCase() === f.name.toLowerCase()) ?? '')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return toast('Choose or type the part name', true)
    setBusy(true)
    try {
      if (part) {
        await api.updatePart(part.id, f)
        onSaved(`${f.name} updated`)
      } else {
        const saved = await api.createPart({ ...f, partNumber: '' })   // the server gives the final code
        onSaved(`${saved.name} added as ${saved.partNumber}`)
      }
    } catch (err) { toast((err as Error).message, true) } finally { setBusy(false) }
  }

  return (
    <Modal title={part ? `Edit ${part.name}` : 'Add a part'} onClose={onClose}>
      <form onSubmit={submit}>
        <label>Part name *
          <select value={selectValue} autoFocus={!part} required={!typing} onChange={e => {
            if (e.target.value === OTHER) { setTyping(true); set('name', '') }
            else { setTyping(false); set('name', e.target.value) }
          }}>
            <option value="" disabled>Choose a part…</option>
            {names.map(n => <option key={n} value={n}>{n}</option>)}
            <option value={OTHER}>➕ Other – type a new name</option>
          </select>
        </label>
        {typing && (
          <label>New part name *
            <input required autoFocus value={f.name} placeholder="e.g. Gear lever knob" maxLength={200}
                   onChange={e => set('name', e.target.value)} />
          </label>
        )}

        <div className="grid2">
          <div className="code-field">
            <span className="code-label">Part number {part ? '' : <em>automatic</em>}</span>
            <span className={'code-value' + (part || shownPreview ? '' : ' empty')}>
              {part ? part.partNumber : shownPreview || 'Pick a name first'}
            </span>
          </div>
          <label>Selling price (R) *<input required type="number" min={0} step="0.01" value={f.unitPrice}
                                           onChange={e => set('unitPrice', Number(e.target.value))} /></label>
        </div>
        <label>Description <span className="muted">(e.g. which vehicle it fits)</span>
          <input value={f.description} placeholder="e.g. Toyota Hilux 2.4 GD-6"
                 onChange={e => set('description', e.target.value)} />
        </label>
        <div className="grid2">
          <label>Quantity available *<input required type="number" min={0} step={1} value={f.quantity}
                                            onChange={e => set('quantity', Number(e.target.value))} /></label>
          <label>Warn when stock is at or below<input type="number" min={0} step={1} value={f.reorderLevel}
                                                      onChange={e => set('reorderLevel', Number(e.target.value))} /></label>
        </div>
        {!part && shownPreview && <p className="muted small">The number is confirmed when you save – if someone else adds the same kind of part at the same moment you get the next one.</p>}
        {part && <p className="muted small">Changing the quantity here is recorded in the stock history as a stock count correction.
          For deliveries use “+ / − Stock”.</p>}
        <div className="row gap end">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{part ? 'Save changes' : 'Add part'}</button>
        </div>
      </form>
    </Modal>
  )
}

function AdjustForm({ part, onClose, onSaved, toast }: {
  part: Part; onClose: () => void; onSaved: (msg: string) => void; toast: (m: string, e?: boolean) => void
}) {
  const [mode, setMode] = useState<'add' | 'remove'>('add')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('Delivery from supplier')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = Math.round(Number(qty))
    if (!(n > 0)) return toast('Enter a quantity above 0', true)
    setBusy(true)
    try {
      const p = await api.adjustStock(part.id, mode === 'add' ? n : -n, reason)
      onSaved(`${part.name}: now ${p.quantity} in stock`)
    } catch (err) { toast((err as Error).message, true) } finally { setBusy(false) }
  }

  return (
    <Modal title={`Stock – ${part.name}`} onClose={onClose}>
      <form onSubmit={submit}>
        <p>Currently in stock: <b>{part.quantity}</b> <StockBadge status={part.status} /></p>
        <div className="seg">
          <button type="button" className={mode === 'add' ? 'on' : ''}
                  onClick={() => { setMode('add'); setReason('Delivery from supplier') }}>Add stock</button>
          <button type="button" className={mode === 'remove' ? 'on' : ''}
                  onClick={() => { setMode('remove'); setReason('Damaged') }}>Remove stock</button>
        </div>
        <div className="grid2">
          <label>Quantity to {mode}<input type="number" min={1} step={1} value={qty} autoFocus
                                          placeholder="e.g. 10" required onChange={e => setQty(e.target.value)} /></label>
          <label>Reason<input required value={reason} onChange={e => setReason(e.target.value)} /></label>
        </div>
        <p className="muted small">New quantity will be <b>{Math.max(0, part.quantity + (mode === 'add' ? 1 : -1) * Math.round(Number(qty) || 0))}</b>.</p>
        <div className="row gap end">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{mode === 'add' ? 'Add to stock' : 'Remove from stock'}</button>
        </div>
      </form>
    </Modal>
  )
}
