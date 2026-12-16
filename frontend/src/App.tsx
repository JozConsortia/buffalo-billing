import { useCallback, useEffect, useRef, useState } from 'react'
import { api, LOGGED_OUT_EVENT } from './api'
import { Icon, type IconName } from './components/Icon'
import { Modal } from './components/ui'
import { Dashboard } from './pages/Dashboard'
import { Documents } from './pages/Documents'
import { Editor } from './pages/Editor'
import { Inventory } from './pages/Inventory'
import { ChangePassword, Login } from './pages/Login'
import { SettingsPage } from './pages/SettingsPage'
import { Users } from './pages/Users'
import { ROLE_LABEL, type AppUser, type DocType, type Part, type SalesDoc, type Settings } from './types'

type Tab = 'dashboard' | 'editor' | 'documents' | 'inventory' | 'users' | 'settings'

interface EditorState {
  doc: SalesDoc | null
  type: DocType
  print: boolean
  key: number
}

export default function App() {
  const [me, setMe] = useState<AppUser | null | undefined>(undefined) // undefined = still checking
  const [loginNotice, setLoginNotice] = useState('')
  const [tab, setTab] = useState<Tab>('dashboard')
  const [settings, setSettings] = useState<Settings | null>(null)
  const [parts, setParts] = useState<Part[]>([])
  const [editor, setEditor] = useState<EditorState>({ doc: null, type: 'QUOTE', print: false, key: 0 })
  const [loadError, setLoadError] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState<{ text: string; error: boolean; id: number } | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const toast = useCallback((text: string, error = false) => {
    setToastMsg({ text, error, id: Date.now() })
    clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(null), error ? 5000 : 3000)
  }, [])

  const checkLogin = useCallback(async () => {
    try {
      setMe(await api.me())
      setLoadError('')
    } catch (e) {
      setLoadError((e as Error).message)
    }
  }, [])

  useEffect(() => { checkLogin() }, [checkLogin])

  // the server ended our session (logged out elsewhere, account disabled, …)
  useEffect(() => {
    const onLoggedOut = (e: Event) => {
      setLoginNotice((e as CustomEvent<string>).detail || 'Please log in again')
      setMe(null)
      setSettings(null)
      setParts([])
      setTab('dashboard')
      setEditor({ doc: null, type: 'QUOTE', print: false, key: Date.now() })
    }
    window.addEventListener(LOGGED_OUT_EVENT, onLoggedOut)
    return () => window.removeEventListener(LOGGED_OUT_EVENT, onLoggedOut)
  }, [])

  const refreshParts = useCallback(async () => {
    try { setParts(await api.parts()) } catch (e) { toast((e as Error).message, true) }
  }, [toast])

  const ready = !!me && !me.mustChangePassword
  useEffect(() => {
    if (!ready) return
    Promise.all([api.settings(), api.parts()])
      .then(([s, p]) => { setSettings(s); setParts(p) })
      .catch(e => setLoadError((e as Error).message))
  }, [ready])

  async function logout() {
    await api.logout()
    setMe(null)
    setLoginNotice('')
    setSettings(null)
    setTab('dashboard')
    setEditor({ doc: null, type: 'QUOTE', print: false, key: Date.now() })
  }

  const go = (t: Tab) => { setTab(t); setMenuOpen(false) }
  const newDoc = (type: DocType) => {
    setEditor({ doc: null, type, print: false, key: Date.now() })
    go('editor')
  }
  const openDoc = (doc: SalesDoc) => {
    setEditor({ doc, type: doc.type, print: false, key: Date.now() })
    go('editor')
  }
  const onSaved = async (doc: SalesDoc, print: boolean) => {
    setEditor({ doc, type: doc.type, print, key: Date.now() })
    // numbers and stock change when a document is saved
    const [s] = await Promise.all([api.settings().catch(() => null), refreshParts()])
    if (s) setSettings(s)
  }

  // ---------- not logged in / first login ----------
  if (loadError && !settings) {
    return (
      <div className="loading">
        <div className="card narrow"><h2>Cannot connect to the server</h2><p>{loadError}</p>
          <p className="muted">Start the backend, then click retry.</p>
          <button className="btn primary" onClick={checkLogin}>Retry</button></div>
      </div>
    )
  }
  if (me === undefined) return <div className="loading"><div className="spinner" /></div>
  if (me === null) return <Login notice={loginNotice} onLoggedIn={() => { setLoginNotice(''); checkLogin() }} />
  if (me.mustChangePassword) {
    return <ChangePassword forced onDone={checkLogin} onCancel={logout} toast={toast} />
  }
  if (!settings) return <div className="loading"><div className="spinner" /></div>

  const isAdmin = me.role === 'SUPER_ADMIN'
  const lowStock = parts.filter(p => p.status !== 'IN_STOCK').length
  const nav: { tab: Tab; icon: IconName; label: string; count?: number }[] = [
    { tab: 'dashboard', icon: 'dashboard', label: 'Dashboard' },
    { tab: 'documents', icon: 'file', label: 'Quotations & Invoices' },
    { tab: 'inventory', icon: 'box', label: 'Parts & Stock', count: lowStock || undefined },
    ...(isAdmin ? [
      { tab: 'users' as Tab, icon: 'users' as IconName, label: 'Users' },
      { tab: 'settings' as Tab, icon: 'settings' as IconName, label: 'Settings' },
    ] : []),
  ]
  const initials = me.fullName.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className={'shell' + (menuOpen ? ' menu-open' : '')}>
      <aside className="sidebar no-print">
        <div className="side-brand">
          <img src={settings.logo || '/logo.png'} alt="" />
          <div>
            <b>Buffalo</b>
            <span>Automotive Emporium</span>
          </div>
        </div>

        <div className="side-actions">
          <button className="btn accent" onClick={() => newDoc('INVOICE')}><Icon name="plus" /> New invoice</button>
          <button className="btn ghost-light" onClick={() => newDoc('QUOTE')}><Icon name="plus" /> New quotation</button>
        </div>

        <nav className="side-nav">
          {nav.map(n => (
            <button key={n.tab} className={tab === n.tab ? 'active' : ''} onClick={() => go(n.tab)}>
              <Icon name={n.icon} /> <span>{n.label}</span>
              {n.count !== undefined && <em title="Parts low or out of stock">{n.count}</em>}
            </button>
          ))}
          {tab === 'editor' && (
            <button className="active sub">
              <Icon name="edit" />
              <span>{editor.doc ? `Editing ${editor.doc.displayNumber}` : `New ${editor.type === 'INVOICE' ? 'invoice' : 'quotation'}`}</span>
            </button>
          )}
        </nav>

        <div className="side-user">
          <span className="avatar">{initials}</span>
          <div className="grow">
            <b>{me.fullName}</b>
            <span>{ROLE_LABEL[me.role]}</span>
          </div>
          <button className="icon-btn light" title="Change my password" onClick={() => setChangingPassword(true)}>
            <Icon name="key" />
          </button>
          <button className="icon-btn light" title="Log out" onClick={logout}><Icon name="logout" /></button>
        </div>
      </aside>

      <div className="mobile-bar no-print">
        <button className="icon-btn light" onClick={() => setMenuOpen(o => !o)} aria-label="Menu"><Icon name="menu" size={22} /></button>
        <b>Buffalo Automotive Emporium</b>
      </div>
      {menuOpen && <div className="scrim no-print" onClick={() => setMenuOpen(false)} />}

      <main className="main">
        {tab === 'dashboard' && (
          <Dashboard me={me} parts={parts} onNew={newDoc} onOpen={openDoc} onGo={go} toast={toast} />
        )}
        {tab === 'inventory' && <Inventory parts={parts} refresh={refreshParts} toast={toast} isAdmin={isAdmin} />}
        {tab === 'editor' && (
          <Editor key={editor.key} initial={editor.doc} newType={editor.type} printOnMount={editor.print}
                  parts={parts} settings={settings} draftOwner={`${me.id}:${me.username}`} isAdmin={isAdmin}
                  onDiscard={() => setEditor(current => ({ ...current, print: false, key: Date.now() }))}
                  onSaved={onSaved} toast={toast} />
        )}
        {tab === 'documents' && (
          <Documents onOpen={openDoc} onNew={newDoc} onStockChanged={refreshParts} toast={toast} isAdmin={isAdmin} />
        )}
        {tab === 'users' && isAdmin && <Users me={me} toast={toast} />}
        {tab === 'settings' && isAdmin && <SettingsPage settings={settings} onSaved={setSettings} toast={toast} />}
      </main>

      {changingPassword && (
        <Modal title="Change my password" onClose={() => setChangingPassword(false)}>
          <ChangePassword forced={false} toast={toast} onDone={() => setChangingPassword(false)}
                          onCancel={() => setChangingPassword(false)} />
        </Modal>
      )}

      {toastMsg && (
        <div key={toastMsg.id} className={'toast no-print' + (toastMsg.error ? ' error' : '')}>
          <Icon name={toastMsg.error ? 'alert' : 'check'} /> {toastMsg.text}
        </div>
      )}
    </div>
  )
}
