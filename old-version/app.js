/* Buffalo Business Enterprise – Invoice & Quotation system
   All data is stored in this browser (localStorage). */

const DEFAULT_LOGO = 'assets/logo.png';
const STORE_SETTINGS = 'bbe_settings';
const STORE_DOCS = 'bbe_docs';

const DEFAULT_SETTINGS = {
  name: 'BUFFALO BUSINESS ENTERPRISE',
  ta: 'T/A BUFFALO AUTOMOTIVE EMPORIUM',
  tagline: 'Power  •  Performance  •  Trust  •  Est. 2016',
  regNo: '2016/340688/07',
  bbbee: 'B-BBEE Level 1 Contributor',
  phone: '', email: '', address: '',
  bank: 'Capitec Business Account',
  holder: 'Buffalo Business Enterprise',
  accNo: '1055976582',
  branch: '470010  (Universal)',
  nextInv: 18,
  nextQuo: 1,
  dueDays: 7,
  validDays: 30,
  vatRate: 15,
  vatNo: '',
  logo: null
};

const STATUSES = {
  invoice: ['unpaid', 'paid', 'overdue'],
  quote: ['sent', 'accepted', 'declined']
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

let settings = load(STORE_SETTINGS, {});
settings = { ...DEFAULT_SETTINGS, ...settings };
let docs = load(STORE_DOCS, []);
let current = null;

/* ---------- helpers ---------- */
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function persist() {
  localStorage.setItem(STORE_SETTINGS, JSON.stringify(settings));
  localStorage.setItem(STORE_DOCS, JSON.stringify(docs));
}
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const round2 = n => Math.round(n * 100) / 100;

function money(n) {
  const neg = n < 0;
  const [whole, cents] = Math.abs(round2(n)).toFixed(2).split('.');
  return (neg ? '-' : '') + 'R' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + '.' + cents;
}
function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function addDays(iso, days) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + num(days));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function longDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
const pad = n => String(n).padStart(3, '0');
function docNumber(doc) {
  const n = doc.number ?? (doc.type === 'invoice' ? settings.nextInv : settings.nextQuo);
  return doc.type === 'invoice' ? pad(n) : 'Q' + pad(n);
}
function totals(doc) {
  const sub = doc.items.reduce((s, it) => s + num(it.qty) * num(it.price), 0);
  const disc = Math.min(num(doc.discount), sub);
  const afterDisc = sub - disc;
  const vat = doc.vat ? afterDisc * num(settings.vatRate) / 100 : 0;
  return { sub: round2(sub), disc: round2(disc), vat: round2(vat), total: round2(afterDisc + vat) };
}
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}
function displayStatus(doc) {
  if (doc.type === 'invoice' && doc.status === 'unpaid' && doc.due && doc.due < todayISO()) return 'overdue';
  return doc.status;
}

/* ---------- new / load document ---------- */
function blankDoc(type) {
  const date = todayISO();
  return {
    id: null, type, number: null, date,
    due: addDays(date, type === 'invoice' ? settings.dueDays : settings.validDays),
    customer: { name: '', phone: '', email: '', address: '' },
    items: [{ desc: '', qty: 1, price: '' }],
    discount: 0, vat: false, notes: '',
    status: STATUSES[type][0]
  };
}

function openDoc(doc) {
  current = JSON.parse(JSON.stringify(doc));
  fillForm();
  render();
  switchTab('editor');
}

function fillForm() {
  const d = current;
  document.querySelector(`input[name=dtype][value=${d.type}]`).checked = true;
  // can't change type of an already-numbered doc
  document.querySelectorAll('input[name=dtype]').forEach(r => r.disabled = d.id !== null);
  $('fDate').value = d.date;
  $('fDue').value = d.due;
  $('fCustName').value = d.customer.name;
  $('fCustPhone').value = d.customer.phone;
  $('fCustEmail').value = d.customer.email;
  $('fCustAddr').value = d.customer.address;
  $('fDiscount').value = d.discount || 0;
  $('fVat').checked = d.vat;
  $('fNotes').value = d.notes;
  $('vatRateLbl').textContent = settings.vatRate;
  $('fStatus').innerHTML = STATUSES[d.type].map(s => `<option value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join('');
  $('fStatus').value = d.status;
  renderItemRows();
  updateTypeLabels();
}

function updateTypeLabels() {
  const isInv = current.type === 'invoice';
  $('dueLabel').textContent = isInv ? 'Due date' : 'Valid until';
  $('docNoLabel').textContent = (current.id ? '' : 'New ') + (isInv ? 'Invoice No. ' : 'Quote No. ') + docNumber(current);
  $('convertBtn').hidden = !(current.type === 'quote' && current.id);
}

function renderItemRows() {
  $('itemsBody').innerHTML = current.items.map((it, i) => `
    <tr data-i="${i}">
      <td><input data-f="desc" value="${esc(it.desc)}" placeholder="e.g. Service Kit"></td>
      <td><input data-f="qty" type="number" min="0" step="any" value="${esc(it.qty)}"></td>
      <td><input data-f="price" type="number" min="0" step="0.01" value="${esc(it.price)}"></td>
      <td><button class="del" title="Remove">×</button></td>
    </tr>`).join('');
}

function readForm() {
  const d = current;
  d.date = $('fDate').value;
  d.due = $('fDue').value;
  d.customer = {
    name: $('fCustName').value.trim(),
    phone: $('fCustPhone').value.trim(),
    email: $('fCustEmail').value.trim(),
    address: $('fCustAddr').value.trim()
  };
  d.discount = num($('fDiscount').value);
  d.vat = $('fVat').checked;
  d.notes = $('fNotes').value;
  d.status = $('fStatus').value;
}

/* ---------- document preview ---------- */
function render() {
  const d = current;
  const s = settings;
  const isInv = d.type === 'invoice';
  const t = totals(d);
  const no = docNumber(d);
  const items = d.items.filter(it => it.desc || num(it.price));
  const showUnit = items.some(it => num(it.qty) !== 1);
  const contact = [s.phone, s.email, s.address].filter(Boolean).map(esc).join('  •  ');
  const custName = d.customer.name || '—';
  const extra = [d.customer.address, d.customer.phone, d.customer.email].filter(Boolean).join('\n');
  const status = displayStatus(d);

  $('preview').innerHTML = `
    <div class="doc-head">
      <img src="${s.logo || DEFAULT_LOGO}" alt="logo">
      <div>
        <h1>${esc(s.name).replace(/ (\S+)$/, '<br>$1')}</h1>
        ${s.ta ? `<div class="ta">${esc(s.ta)}</div>` : ''}
        <div class="tagline">${esc(s.tagline).replace(/ /g, '&nbsp;')}</div>
        ${contact ? `<div class="contact">${contact}</div>` : ''}
      </div>
    </div>

    <div class="band">
      <div>
        <div class="title">${isInv ? 'INVOICE' : 'QUOTATION'}</div>
        <div class="num">${isInv ? 'Invoice' : 'Quote'} No. ${no}</div>
      </div>
      <div class="meta">
        Date: ${longDate(d.date)}<br>
        <b>To: ${esc(custName)}</b>
        ${d.due ? `<div class="sub">${isInv ? 'Due' : 'Valid until'}: ${longDate(d.due)}</div>` : ''}
      </div>
    </div>

    <div class="doc-body">
      ${extra ? `<div class="cust-extra">${esc(extra)}</div>` : ''}
      <table class="doc-table">
        <thead><tr>
          <th class="c-no">No.</th><th>Description</th><th class="c-qty">Qty</th>
          ${showUnit ? '<th class="c-price">Unit Price</th>' : ''}
          <th class="c-amt">Amount</th>
        </tr></thead>
        <tbody>
          ${items.length ? items.map((it, i) => `
            <tr>
              <td class="c-no">${i + 1}</td>
              <td>${esc(it.desc)}</td>
              <td class="c-qty">${esc(it.qty)}</td>
              ${showUnit ? `<td class="c-price">${money(num(it.price))}</td>` : ''}
              <td class="c-amt">${money(num(it.qty) * num(it.price))}</td>
            </tr>`).join('') : `<tr><td colspan="${showUnit ? 5 : 4}" style="color:#999">Add items on the left…</td></tr>`}
        </tbody>
      </table>

      <div class="totals">
        ${t.disc || d.vat ? `<div class="line"><span>Subtotal</span><span>${money(t.sub)}</span></div>` : ''}
        ${t.disc ? `<div class="line"><span>Discount</span><span>-${money(t.disc)}</span></div>` : ''}
        ${d.vat ? `<div class="line"><span>VAT (${esc(s.vatRate)}%)</span><span>${money(t.vat)}</span></div>` : ''}
        <div class="grand"><span>TOTAL:</span><span>${money(t.total)}</span></div>
      </div>

      ${d.notes ? `<div class="notes">${esc(d.notes)}</div>` : ''}

      <div class="bank">
        <h4>BANKING DETAILS:</h4>
        Bank: ${esc(s.bank)}<br>
        Account Holder: ${esc(s.holder)}<br>
        <b>Account No: ${esc(s.accNo)}</b><br>
        Branch Code: ${esc(s.branch).replace(/  /g, ' &nbsp;')}
      </div>

      <div class="thanks">
        <h4>Thank you for your business!</h4>
        <p>${isInv
          ? `Please use Invoice No. ${no} as reference when paying.`
          : `This quotation is valid until ${longDate(d.due)}. Please quote ${no} when accepting or paying.`}</p>
      </div>
    </div>

    ${isInv && status === 'paid' ? '<div class="stamp">PAID</div>' : ''}

    <div class="doc-foot">
      <span>${isInv ? 'Invoice' : 'Quotation'} ${no} &nbsp;-&nbsp; ${esc(custName)} &nbsp;-&nbsp; Total ${money(t.total)}</span>
      <span>${[s.regNo && 'Reg. No. ' + esc(s.regNo), s.vatNo && 'VAT No. ' + esc(s.vatNo), esc(s.bbbee)].filter(Boolean).join('  •  ')}</span>
    </div>`;
  fitPreview();
}

function fitPreview() {
  const wrap = document.querySelector('.preview-wrap');
  const page = $('preview');
  page.style.zoom = 1;
  const pageW = page.offsetWidth;
  const avail = wrap.clientWidth - 4;
  page.style.zoom = avail > 0 && avail < pageW ? (avail / pageW).toFixed(3) : 1;
}

/* ---------- save ---------- */
function validate() {
  readForm();
  if (!current.customer.name) { toast('Please enter the customer name'); $('fCustName').focus(); return false; }
  if (!current.items.some(it => it.desc && num(it.price) > 0)) { toast('Please add at least one item with a price'); return false; }
  return true;
}

function saveCurrent() {
  if (!validate()) return false;
  current.items = current.items.filter(it => it.desc || num(it.price));
  const now = new Date().toISOString();
  if (!current.id) {
    current.id = 'd' + Date.now();
    if (current.type === 'invoice') current.number = settings.nextInv++;
    else current.number = settings.nextQuo++;
    current.createdAt = now;
  }
  current.updatedAt = now;
  current.total = totals(current).total;
  const idx = docs.findIndex(x => x.id === current.id);
  const copy = JSON.parse(JSON.stringify(current));
  if (idx >= 0) docs[idx] = copy; else docs.unshift(copy);
  persist();
  fillForm();
  render();
  refreshCustomers();
  toast(`${current.type === 'invoice' ? 'Invoice' : 'Quotation'} ${docNumber(current)} saved`);
  return true;
}

function convertToInvoice(quote) {
  const inv = blankDoc('invoice');
  inv.customer = { ...quote.customer };
  inv.items = quote.items.map(it => ({ ...it }));
  inv.discount = quote.discount;
  inv.vat = quote.vat;
  inv.notes = quote.notes;
  inv.fromQuote = docNumber(quote);
  const q = docs.find(x => x.id === quote.id);
  if (q) { q.status = 'accepted'; persist(); }
  openDoc(inv);
  toast(`Invoice created from ${inv.fromQuote} – check it and press Save`);
}

/* ---------- history ---------- */
function renderHistory() {
  const q = $('search').value.trim().toLowerCase();
  const type = $('filterType').value;
  const list = docs.filter(d =>
    (!type || d.type === type) &&
    (!q || docNumber(d).toLowerCase().includes(q) || d.customer.name.toLowerCase().includes(q)));

  const invs = docs.filter(d => d.type === 'invoice');
  const sum = arr => money(arr.reduce((s, d) => s + d.total, 0));
  $('summary').innerHTML = `
    <div>Invoices<b>${invs.length}</b></div>
    <div>Total invoiced<b>${sum(invs)}</b></div>
    <div>Paid<b>${sum(invs.filter(d => d.status === 'paid'))}</b></div>
    <div>Outstanding<b>${sum(invs.filter(d => d.status !== 'paid'))}</b></div>
    <div>Open quotations<b>${docs.filter(d => d.type === 'quote' && d.status === 'sent').length}</b></div>`;

  $('historyBody').innerHTML = list.length ? list.map(d => {
    const st = displayStatus(d);
    return `<tr>
      <td><b>${docNumber(d)}</b></td>
      <td>${d.type === 'invoice' ? 'Invoice' : 'Quotation'}</td>
      <td>${longDate(d.date)}</td>
      <td>${esc(d.customer.name)}</td>
      <td class="r">${money(d.total)}</td>
      <td><span class="badge ${st}">${st}</span></td>
      <td class="actions">
        <button class="btn small" data-act="open" data-id="${d.id}">Open</button>
        ${d.type === 'invoice' && d.status !== 'paid' ? `<button class="btn small" data-act="paid" data-id="${d.id}">Mark paid</button>` : ''}
        ${d.type === 'quote' ? `<button class="btn small" data-act="convert" data-id="${d.id}">→ Invoice</button>` : ''}
        <button class="btn small" data-act="copy" data-id="${d.id}">Duplicate</button>
        <button class="btn small danger" data-act="del" data-id="${d.id}">Delete</button>
      </td></tr>`;
  }).join('') : '<tr><td colspan="7" class="muted">No documents yet.</td></tr>';
}

function refreshCustomers() {
  const names = [...new Set(docs.map(d => d.customer.name).filter(Boolean))];
  $('customerList').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
}

/* ---------- settings ---------- */
const SETTING_FIELDS = {
  sName: 'name', sTa: 'ta', sTagline: 'tagline', sReg: 'regNo', sBbbee: 'bbbee',
  sPhone: 'phone', sEmail: 'email', sAddr: 'address',
  sBank: 'bank', sHolder: 'holder', sAcc: 'accNo', sBranch: 'branch',
  sNextInv: 'nextInv', sNextQuo: 'nextQuo', sDueDays: 'dueDays', sValidDays: 'validDays',
  sVatRate: 'vatRate', sVatNo: 'vatNo'
};
const NUMERIC = ['nextInv', 'nextQuo', 'dueDays', 'validDays', 'vatRate'];

function fillSettings() {
  for (const [id, key] of Object.entries(SETTING_FIELDS)) $(id).value = settings[key];
}
function saveSettings() {
  for (const [id, key] of Object.entries(SETTING_FIELDS)) {
    settings[key] = NUMERIC.includes(key) ? num($(id).value) : $(id).value;
  }
  settings.nextInv = Math.max(1, Math.floor(settings.nextInv));
  settings.nextQuo = Math.max(1, Math.floor(settings.nextQuo));
  persist();
  applyLogo();
  fillForm();
  render();
  toast('Settings saved');
}
function applyLogo() { $('topLogo').src = settings.logo || DEFAULT_LOGO; }

/* ---------- tabs ---------- */
function switchTab(name) {
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
  if (name === 'history') renderHistory();
  if (name === 'settings') fillSettings();
  if (name === 'editor') fitPreview();
}

/* ---------- events ---------- */
document.querySelectorAll('.tab').forEach(b => b.onclick = () => switchTab(b.dataset.tab));

$('newInvoice').onclick = () => openDoc(blankDoc('invoice'));
$('newQuote').onclick = () => openDoc(blankDoc('quote'));

document.querySelectorAll('input[name=dtype]').forEach(r => r.onchange = () => {
  readForm();
  const fresh = blankDoc(r.value);
  current.type = r.value;
  current.status = fresh.status;
  current.due = addDays(current.date, r.value === 'invoice' ? settings.dueDays : settings.validDays);
  fillForm();
  render();
});

$('fDate').onchange = () => {
  if ($('fDate').value) $('fDue').value = addDays($('fDate').value, current.type === 'invoice' ? settings.dueDays : settings.validDays);
  readForm(); render();
};

// any field change → re-render preview
document.querySelector('.editor').addEventListener('input', e => {
  const row = e.target.closest('#itemsBody tr');
  if (row) current.items[row.dataset.i][e.target.dataset.f] = e.target.value;
  else if (e.target.name !== 'dtype' && e.target.id !== 'fDate') readForm();
  render();
});
$('fStatus').onchange = () => { readForm(); render(); };

$('itemsBody').addEventListener('click', e => {
  if (!e.target.classList.contains('del')) return;
  current.items.splice(e.target.closest('tr').dataset.i, 1);
  if (!current.items.length) current.items.push({ desc: '', qty: 1, price: '' });
  renderItemRows(); render();
});
$('addItem').onclick = () => {
  current.items.push({ desc: '', qty: 1, price: '' });
  renderItemRows();
  $('itemsBody').lastElementChild.querySelector('input').focus();
};

// pick an existing customer → fill their details
$('fCustName').addEventListener('change', () => {
  const prev = docs.find(d => d.customer.name === $('fCustName').value);
  if (!prev) return;
  if (!$('fCustPhone').value) $('fCustPhone').value = prev.customer.phone;
  if (!$('fCustEmail').value) $('fCustEmail').value = prev.customer.email;
  if (!$('fCustAddr').value) $('fCustAddr').value = prev.customer.address;
  readForm(); render();
});

$('saveBtn').onclick = saveCurrent;
$('printBtn').onclick = () => {
  if (!saveCurrent()) return;
  const old = document.title;
  document.title = `${current.type === 'invoice' ? 'Invoice' : 'Quotation'} ${docNumber(current)} - ${current.customer.name}`;
  setTimeout(() => { window.print(); document.title = old; }, 100);
};
$('convertBtn').onclick = () => convertToInvoice(current);

$('search').oninput = renderHistory;
$('filterType').onchange = renderHistory;
$('historyBody').addEventListener('click', e => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const doc = docs.find(d => d.id === btn.dataset.id);
  switch (btn.dataset.act) {
    case 'open': openDoc(doc); break;
    case 'paid': doc.status = 'paid'; persist(); renderHistory(); toast(`Invoice ${docNumber(doc)} marked paid`); break;
    case 'convert': convertToInvoice(doc); break;
    case 'copy': {
      const c = blankDoc(doc.type);
      c.customer = { ...doc.customer };
      c.items = doc.items.map(it => ({ ...it }));
      c.discount = doc.discount; c.vat = doc.vat; c.notes = doc.notes;
      openDoc(c);
      toast('Copy created – edit and press Save');
      break;
    }
    case 'del':
      if (confirm(`Delete ${doc.type === 'invoice' ? 'invoice' : 'quotation'} ${docNumber(doc)}? This cannot be undone.`)) {
        docs = docs.filter(d => d.id !== doc.id);
        persist(); renderHistory();
        if (current.id === doc.id) openDoc(blankDoc('invoice')), switchTab('history');
      }
  }
});

$('saveSettings').onclick = saveSettings;
$('sLogo').onchange = e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { settings.logo = reader.result; persist(); applyLogo(); render(); toast('Logo updated'); };
  reader.readAsDataURL(file);
};
$('resetLogo').onclick = () => { settings.logo = null; persist(); applyLogo(); render(); toast('Default logo restored'); };

$('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify({ settings, docs }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `buffalo-backup-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};
$('importFile').onchange = e => {
  const file = e.target.files[0];
  if (!file) return;
  file.text().then(txt => {
    const data = JSON.parse(txt);
    if (!Array.isArray(data.docs) || !data.settings) throw new Error();
    if (!confirm(`Restore ${data.docs.length} documents? This replaces what is currently stored.`)) return;
    settings = { ...DEFAULT_SETTINGS, ...data.settings };
    docs = data.docs;
    persist(); applyLogo(); fillSettings(); refreshCustomers(); openDoc(blankDoc('invoice'));
    toast('Backup restored');
  }).catch(() => toast('That file is not a valid backup'));
  e.target.value = '';
};

window.addEventListener('resize', fitPreview);

/* ---------- start ---------- */
applyLogo();
refreshCustomers();
openDoc(blankDoc('invoice'));
