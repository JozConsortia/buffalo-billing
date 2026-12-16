export type Role = 'SUPER_ADMIN' | 'CASHIER'
export const ROLE_LABEL: Record<Role, string> = { SUPER_ADMIN: 'Super admin', CASHIER: 'Cashier / sales' }

export interface AppUser {
  id: number
  username: string
  fullName: string
  role: Role
  active: boolean
  mustChangePassword: boolean
  lastLoginAt: string | null
}

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK'
export type DocType = 'INVOICE' | 'QUOTE'
export type DocStatus = 'UNPAID' | 'PAID' | 'CANCELLED' | 'SENT' | 'ACCEPTED' | 'DECLINED'

export const INVOICE_STATUSES: DocStatus[] = ['UNPAID', 'PAID']
export const QUOTE_STATUSES: DocStatus[] = ['SENT', 'ACCEPTED', 'DECLINED']

export interface Part {
  id: number
  partNumber: string
  name: string
  description: string | null
  unitPrice: number
  quantity: number
  reorderLevel: number
  status: StockStatus
  updatedAt: string
}

export interface PartInput {
  partNumber: string
  name: string
  description: string
  unitPrice: number
  quantity: number
  reorderLevel: number
}

export interface StockMovement {
  id: number
  change: number
  balanceAfter: number
  reason: string
  createdBy: string | null
  createdAt: string
}

export interface Line {
  id: number
  partId: number | null
  partNumber: string | null
  description: string
  quantity: number
  unitPrice: number
  amount: number
}

export interface SalesDoc {
  id: number
  type: DocType
  number: number
  displayNumber: string
  date: string
  dueDate: string | null
  customerName: string
  customerPhone: string | null
  customerEmail: string | null
  customerAddress: string | null
  discount: number
  vatEnabled: boolean
  vatRate: number
  subtotal: number
  vatAmount: number
  total: number
  notes: string | null
  status: DocStatus
  fromQuote: string | null
  convertedInvoice: string | null
  lines: Line[]
  createdBy: string | null
  createdAt: string
}

export interface LineInput {
  partId: number | null
  description: string
  quantity: number
  unitPrice: number | null
}

export interface DocInput {
  type: DocType
  date: string
  dueDate: string | null
  customerName: string
  customerPhone: string
  customerEmail: string
  customerAddress: string
  discount: number
  vatEnabled: boolean
  notes: string
  status: DocStatus | null
  lines: LineInput[]
}

export interface Settings {
  name: string
  tradingAs: string
  tagline: string
  registrationNo: string
  bbbeeStatus: string
  phone: string
  email: string
  address: string
  bankName: string
  accountHolder: string
  accountNo: string
  branchCode: string
  nextInvoiceNo: number
  nextQuoteNo: number
  paymentTermsDays: number
  quoteValidDays: number
  vatRate: number
  vatNo: string
  logo: string | null
}

export interface Dashboard {
  invoiceCount: number
  totalInvoiced: number
  totalPaid: number
  outstanding: number
  openQuotes: number
  partsInStock: number
  partsLowStock: number
  partsOutOfStock: number
}
