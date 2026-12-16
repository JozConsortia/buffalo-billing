import type { DocStatus, SalesDoc, StockStatus } from './types'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December']

/** R12 500.00 – South African style */
export function money(n: number): string {
  const neg = n < 0
  const [whole, cents] = Math.abs(Math.round(n * 100) / 100).toFixed(2).split('.')
  return (neg ? '-' : '') + 'R' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + '.' + cents
}

export function longDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

export function dateTime(iso: string): string {
  const d = new Date(iso)
  return `${longDate(toISO(d))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function toISO(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export const todayISO = () => toISO(new Date())

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + days)
  return toISO(d)
}

export const round2 = (n: number) => Math.round(n * 100) / 100

export const STOCK_LABEL: Record<StockStatus, string> = {
  IN_STOCK: 'In stock',
  LOW_STOCK: 'Low stock',
  OUT_OF_STOCK: 'Out of stock',
}

/** Outstanding invoices past their due date show as overdue. */
export function displayStatus(d: Pick<SalesDoc, 'type' | 'status' | 'dueDate'>): DocStatus | 'OVERDUE' {
  if (d.type === 'INVOICE' && (d.status === 'UNPAID' || d.status === 'PART_PAID')
      && d.dueDate && d.dueDate < todayISO()) return 'OVERDUE'
  return d.status
}

export const statusLabel = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replaceAll('_', ' ')
