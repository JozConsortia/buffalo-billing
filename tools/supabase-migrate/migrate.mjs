// Copies every row of the Buffalo billing database from MySQL (this PC) into Supabase (PostgreSQL).
//
// 1. Start the billing app ONCE against Supabase so it creates the empty tables.
// 2. Stop it, then run:   node migrate.mjs            (dry run: only counts rows)
//                          node migrate.mjs --go       (copies; Supabase tables are emptied first)
//
// Settings come from environment variables (start.local.bat sets them):
//   MYSQL_HOST (127.0.0.1)  MYSQL_PORT (3306)  MYSQL_DATABASE (buffalo_billing)  MYSQL_USER  MYSQL_PASSWORD
//   DB_URL (jdbc:postgresql://host:port/db?...)  DB_USERNAME  DB_PASSWORD      – the Supabase login the app uses
import mysql from 'mysql2/promise'
import pg from 'pg'

const GO = process.argv.includes('--go')
// parents before children, so foreign keys are satisfied
const ORDER = ['users', 'company_settings', 'parts', 'documents', 'document_lines', 'invoice_payments', 'stock_movements']

function need(name) {
  const v = process.env[name]
  if (!v) { console.error(`Missing environment variable ${name}`); process.exit(2) }
  return v
}

function pgConfig() {
  const url = need('DB_URL')
  const m = url.match(/^jdbc:postgresql:\/\/([^:/?]+)(?::(\d+))?\/([^?]+)/)
  if (!m) { console.error('DB_URL must look like jdbc:postgresql://host:5432/postgres?sslmode=require'); process.exit(2) }
  return {
    host: m[1], port: Number(m[2] ?? 5432), database: m[3],
    user: need('DB_USERNAME'), password: need('DB_PASSWORD'),
    ssl: { rejectUnauthorized: false }, // Supabase requires TLS
  }
}

const src = await mysql.createConnection({
  host: process.env.MYSQL_HOST ?? '127.0.0.1', port: Number(process.env.MYSQL_PORT ?? 3306),
  database: process.env.MYSQL_DATABASE ?? 'buffalo_billing',
  user: need('MYSQL_USER'), password: need('MYSQL_PASSWORD'),
  dateStrings: false, supportBigNumbers: true, bigNumberStrings: true, decimalNumbers: false,
})
const dst = new pg.Client(pgConfig())
await dst.connect()

const [srcTablesRows] = await src.query('show tables')
const srcTables = srcTablesRows.map(r => Object.values(r)[0])
const { rows: dstTablesRows } = await dst.query(`select table_name from information_schema.tables where table_schema = 'public'`)
const dstTables = dstTablesRows.map(r => r.table_name)

const missing = srcTables.filter(t => !dstTables.includes(t))
if (missing.length) {
  console.error(`These tables are not in Supabase yet: ${missing.join(', ')}`)
  console.error('Start the billing app once against Supabase (it creates the tables), stop it, then run this again.')
  process.exit(3)
}
const tables = [...ORDER.filter(t => srcTables.includes(t)), ...srcTables.filter(t => !ORDER.includes(t))]

async function columns(table) {
  const { rows } = await dst.query(
    `select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1`, [table])
  return new Map(rows.map(r => [r.column_name, r.data_type]))
}

// MySQL BIT(1) comes back as a Buffer; tinyint(1) as 0/1 – PostgreSQL wants true/false
function convert(value, pgType) {
  if (value === null || value === undefined) return null
  if (pgType === 'boolean') {
    if (Buffer.isBuffer(value)) return value[0] === 1
    return value === 1 || value === '1' || value === true
  }
  if (Buffer.isBuffer(value)) return value.toString('utf8')
  return value
}

console.log(GO ? 'Copying MySQL → Supabase…' : 'DRY RUN (nothing is changed). Add --go to copy.')
const counts = {}
for (const t of tables) {
  const [[{ n }]] = await src.query(`select count(*) as n from \`${t}\``)
  counts[t] = Number(n)
  console.log(`  ${t.padEnd(18)} ${String(n).padStart(6)} rows`)
}

if (GO) {
  try {
    await dst.query('begin')
    await dst.query(`truncate ${tables.map(t => `"${t}"`).join(', ')} restart identity cascade`)
    for (const t of tables) {
      const cols = await columns(t)
      const [rows] = await src.query(`select * from \`${t}\``)
      if (!rows.length) continue
      const names = Object.keys(rows[0]).filter(c => cols.has(c))
      const skipped = Object.keys(rows[0]).filter(c => !cols.has(c))
      if (skipped.length) console.warn(`  ! ${t}: columns not in Supabase, skipped: ${skipped.join(', ')}`)
      for (let i = 0; i < rows.length; i += 200) {
        const batch = rows.slice(i, i + 200)
        const values = []
        const tuples = batch.map(row => '(' + names.map(c => { values.push(convert(row[c], cols.get(c))); return '$' + values.length }).join(', ') + ')')
        await dst.query(`insert into "${t}" (${names.map(c => `"${c}"`).join(', ')}) values ${tuples.join(', ')}`, values)
      }
      // new rows must get ids after the copied ones
      if (cols.has('id')) {
        await dst.query(`select setval(pg_get_serial_sequence('"${t}"', 'id'), coalesce((select max(id) from "${t}"), 0) + 1, false)
                         where pg_get_serial_sequence('"${t}"', 'id') is not null`)
      }
      console.log(`  ✓ ${t}`)
    }
    await dst.query('commit')
  } catch (e) {
    await dst.query('rollback').catch(() => {})
    console.error('Copy failed – Supabase was left unchanged:', e.message)
    process.exit(1)
  }

  let ok = true
  for (const t of tables) {
    const { rows: [{ n }] } = await dst.query(`select count(*)::int as n from "${t}"`)
    const same = n === counts[t]
    ok &&= same
    console.log(`  ${same ? '✓' : '✗'} ${t.padEnd(18)} MySQL ${counts[t]}  Supabase ${n}`)
  }
  console.log(ok ? 'All rows copied. Point the app at Supabase and log in as usual.' : 'Row counts differ – check the messages above.')
  if (!ok) process.exitCode = 1
}

await src.end()
await dst.end()
