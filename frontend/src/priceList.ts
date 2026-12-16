import type { PriceListRow } from './types'

function csvRecords(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  const finishField = () => {
    row.push(field.trim())
    field = ''
    closed = false
  }
  const finishRow = () => {
    finishField()
    if (row.some(Boolean)) rows.push(row)
    row = []
  }
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]
    if (quoted) {
      if (ch !== '"') field += ch
      else if (source[i + 1] === '"') { field += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (ch === ',') finishField()
    else if (ch === '\n') finishRow()
    else if (closed && ch === ' ') continue
    else if (ch === '"' && field.trim() === '' && !closed) { field = ''; quoted = true }
    else if (closed || ch === '"') throw new Error(`Unexpected character in CSV row ${rows.length + 1}`)
    else field += ch
  }
  if (quoted) throw new Error('An opening quote has no closing quote in the CSV')
  finishRow()
  return rows
}

export function parsePriceList(text: string): PriceListRow[] {
  const [header, ...body] = csvRecords(text)
  if (!header || !body.length) throw new Error('The CSV has no parts to import')
  if (body.length > 2000) throw new Error('Import up to 2000 parts at a time')
  const headers = header.map(s => s.toLowerCase().replace(/[\s_-]+/g, ''))
  const column = (...names: string[]) => headers.findIndex(h => names.includes(h))
  const number = column('partnumber', 'sku')
  const price = column('unitprice', 'price', 'sellingprice')
  if (number === -1 || price === -1) throw new Error('Include partNumber and unitPrice columns')
  const name = column('name', 'partname')
  const description = column('description')
  const quantity = column('quantity', 'stock')
  const reorder = column('reorderlevel')
  const seen = new Set<string>()

  return body.map((row, index) => {
    const fail = (message: string): never => { throw new Error(`CSV row ${index + 2}: ${message}`) }
    if (row.length !== header.length) fail('the number of values does not match the header')
    const partNumber = row[number]
    if (!partNumber || partNumber.length > 60) fail('enter a part number up to 60 characters')
    const match = partNumber.toUpperCase()
    if (seen.has(match)) fail(`duplicate part number ${partNumber}`)
    seen.add(match)
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(row[price])) fail('enter a price like 125.50, without currency symbols')
    const optionalInt = (i: number, label: string) => {
      const value = row[i]
      if (!value) return undefined
      if (!/^\d+$/.test(value) || Number(value) > 2_147_483_647) fail(`enter a whole number for ${label}`)
      return Number(value)
    }
    if (row[name]?.length > 200 || row[description]?.length > 1000) fail('the name or description is too long')
    return { partNumber, unitPrice: Number(row[price]), name: row[name] || undefined,
      description: row[description] || undefined, quantity: optionalInt(quantity, 'quantity'),
      reorderLevel: optionalInt(reorder, 'reorder level') }
  })
}
