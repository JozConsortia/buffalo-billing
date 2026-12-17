import type {
  AppUser, Dashboard, DocInput, DocStatus, Part, PartInput, PaymentInput, PriceListRow, Role, SalesDoc, Settings, StockMovement,
} from './types'

/** Fired when the server says we are no longer logged in; App shows the login screen. */
export const LOGGED_OUT_EVENT = 'buffalo:logged-out'

function csrfCookie(): string | null {
  const m = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

/** Write requests must carry the CSRF token the server put in a cookie. */
async function csrfHeader(): Promise<Record<string, string>> {
  if (!csrfCookie()) await fetch('/api/auth/csrf').catch(() => undefined)
  const token = csrfCookie()
  return token ? { 'X-XSRF-TOKEN': token } : {}
}

async function send(method: string, url: string, body?: BodyInit, contentType?: string): Promise<Response> {
  const headers: Record<string, string> = method === 'GET' ? {} : await csrfHeader()
  if (contentType) headers['Content-Type'] = contentType
  try {
    return await fetch(url, { method, headers, body })
  } catch {
    throw new Error('Cannot reach the server. Is the backend running?')
  }
}

async function failure(res: Response): Promise<Error> {
  let message = `Request failed (${res.status})`
  try {
    const data = await res.json()
    if (data?.message) message = data.message
  } catch { /* not JSON */ }
  return new Error(message)
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await send(method, url, body === undefined ? undefined : JSON.stringify(body),
    body === undefined ? undefined : 'application/json')
  if (!res.ok) {
    const err = await failure(res)
    if (res.status === 401) window.dispatchEvent(new CustomEvent(LOGGED_OUT_EVENT, { detail: err.message }))
    throw err
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export const api = {
  // ---- login ----
  async login(username: string, password: string): Promise<void> {
    const res = await send('POST', '/api/auth/login', new URLSearchParams({ username, password }),
      'application/x-www-form-urlencoded')
    if (!res.ok) throw await failure(res)
  },
  async logout(): Promise<void> {
    await send('POST', '/api/auth/logout').catch(() => undefined)
  },
  /** The logged-in user, or null when not logged in. */
  async me(): Promise<AppUser | null> {
    const res = await send('GET', '/api/auth/me')
    if (res.status === 401) return null
    if (!res.ok) throw await failure(res)
    return res.json()
  },
  changePassword: (currentPassword: string, newPassword: string) =>
    request<AppUser>('POST', '/api/auth/password', { currentPassword, newPassword }),

  // ---- users (super admin) ----
  users: () => request<AppUser[]>('GET', '/api/users'),
  createUser: (u: { username: string; fullName: string; role: Role; password: string }) =>
    request<AppUser>('POST', '/api/users', u),
  updateUser: (id: number, u: { fullName: string; role: Role; active: boolean }) =>
    request<AppUser>('PUT', `/api/users/${id}`, u),
  resetPassword: (id: number, password: string) =>
    request<AppUser>('POST', `/api/users/${id}/reset-password`, { password }),

  // ---- parts ----
  parts: () => request<Part[]>('GET', '/api/parts'),
  createPart: (p: PartInput) => request<Part>('POST', '/api/parts', p),
  partNames: () => request<string[]>('GET', '/api/parts/names'),
  nextPartNumber: (name: string) =>
    request<{ partNumber: string }>('GET', '/api/parts/next-number?name=' + encodeURIComponent(name)).then(r => r.partNumber),
  importPrices: (rows: PriceListRow[]) =>
    request<{ added: number; updated: number }>('POST', '/api/parts/price-list', { rows }),
  updatePart: (id: number, p: PartInput) => request<Part>('PUT', `/api/parts/${id}`, p),
  adjustStock: (id: number, change: number, reason: string) =>
    request<Part>('POST', `/api/parts/${id}/stock`, { change, reason }),
  movements: (id: number) => request<StockMovement[]>('GET', `/api/parts/${id}/movements`),
  deletePart: (id: number) => request<void>('DELETE', `/api/parts/${id}`),

  // ---- documents ----
  documents: () => request<SalesDoc[]>('GET', '/api/documents'),
  createDoc: (d: DocInput) => request<SalesDoc>('POST', '/api/documents', d),
  updateDoc: (id: number, d: DocInput) => request<SalesDoc>('PUT', `/api/documents/${id}`, d),
  setStatus: (id: number, status: DocStatus) => request<SalesDoc>('PATCH', `/api/documents/${id}/status`, { status }),
  convert: (id: number) => request<SalesDoc>('POST', `/api/documents/${id}/convert`),
  recordPayment: (id: number, p: PaymentInput) => request<SalesDoc>('POST', `/api/documents/${id}/payments`, p),
  voidPayment: (id: number, paymentId: number) => request<SalesDoc>('DELETE', `/api/documents/${id}/payments/${paymentId}`),
  deleteDoc: (id: number) => request<void>('DELETE', `/api/documents/${id}`),

  dashboard: () => request<Dashboard>('GET', '/api/dashboard'),
  settings: () => request<Settings>('GET', '/api/settings'),
  saveSettings: (s: Settings) => request<Settings>('PUT', '/api/settings', s),
}
