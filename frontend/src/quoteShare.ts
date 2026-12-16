import { longDate, money } from './format'
import type { SalesDoc, Settings } from './types'

export function quoteWhatsAppUrl(quote: SalesDoc, settings: Settings): string {
  const phone = quote.customerPhone?.trim().replace(/[\s().-]/g, '') ?? ''
  const to = /^0\d{9}$/.test(phone) ? '27' + phone.slice(1)
    : /^\+?[1-9]\d{9,14}$/.test(phone) ? phone.replace(/^\+/, '')
    : ''
  const message = [
    `Hi ${quote.customerName.slice(0, 120)}, here is quote ${quote.displayNumber} from ${settings.name.slice(0, 100)}.`,
    '',
    ...quote.lines.map(l => `${l.quantity} × ${l.description.replace(/\s+/g, ' ')} · ${money(l.amount)}`),
    '',
    ...(quote.discount > 0 ? [`Discount: ${money(quote.discount)}`] : []),
    ...(quote.vatEnabled ? [`VAT included in total: ${money(quote.vatAmount)}`] : []),
    `Total: ${money(quote.total)}`,
    ...(quote.dueDate ? [`Valid until ${longDate(quote.dueDate)}`] : []),
  ].join('\n')
  return `https://wa.me/${to}?text=${encodeURIComponent(message)}`
}
