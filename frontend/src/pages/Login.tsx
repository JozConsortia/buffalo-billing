import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { api } from '../api'
import { Icon } from '../components/Icon'

/** Password box with a show/hide eye and a Caps Lock warning. */
export function PasswordField({ label, value, onChange, autoComplete, autoFocus, icon }: {
  label: string; value: string; onChange: (v: string) => void
  autoComplete: string; autoFocus?: boolean; icon?: boolean
}) {
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const checkCaps = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false)
  return (
    <label>{label}
      <span className={'field' + (icon ? ' has-icon' : '')}>
        {icon && <Icon name="lock" size={17} className="field-icon" />}
        <input type={show ? 'text' : 'password'} value={value} required autoFocus={autoFocus}
               autoComplete={autoComplete} spellCheck={false}
               onKeyDown={checkCaps} onKeyUp={checkCaps} onBlur={() => setCaps(false)}
               onChange={e => onChange(e.target.value)} />
        <button type="button" className="field-eye" onClick={() => setShow(s => !s)}
                aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}>
          <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </span>
      {caps && <span className="caps-warn"><Icon name="alert" size={13} /> Caps Lock is on</span>}
    </label>
  )
}

export function Login({ onLoggedIn, notice }: { onLoggedIn: () => void; notice?: string }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.login(username.trim(), password)
      onLoggedIn()
    } catch (err) {
      setError((err as Error).message)
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-screen">
      <aside className="login-brand">
        <div className="login-brand-inner">
          <img src="/logo.png" alt="Buffalo Automotive Emporium logo" />
          <h2>Buffalo Automotive Emporium</h2>
          <p className="login-tag">Power <i /> Performance <i /> Trust</p>
          <ul>
            <li><span><Icon name="box" size={18} /></span>Parts &amp; stock always up to date</li>
            <li><span><Icon name="quote" size={18} /></span>Quotations in seconds</li>
            <li><span><Icon name="invoice" size={18} /></span>Professional invoices, ready to print</li>
          </ul>
        </div>
        <p className="login-foot">Buffalo Business Enterprise (Pty) Ltd · Est. 2016</p>
      </aside>

      <main className="login-main">
        <form className="login-form" onSubmit={submit}>
          <img className="login-mobile-logo" src="/logo.png" alt="" />
          <h1>Welcome back</h1>
          <p className="muted">Log in to manage stock, quotations and invoices.</p>

          {notice && !error && <div className="info"><Icon name="info" size={17} />{notice}</div>}
          {error && <div className="alert"><Icon name="alert" size={17} />{error}</div>}

          <label>Username
            <span className="field has-icon">
              <Icon name="user" size={17} className="field-icon" />
              <input value={username} autoFocus autoComplete="username" required spellCheck={false}
                     autoCapitalize="none" placeholder="e.g. thabo" onChange={e => setUsername(e.target.value)} />
            </span>
          </label>

          <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" icon />

          <div className="login-row">
            <button type="button" className="link-btn" onClick={() => setForgot(f => !f)} aria-expanded={forgot}>
              Forgot password?
            </button>
          </div>

          {forgot && (
            <div className="forgot-box">
              <span className="forgot-icon"><Icon name="phone" size={18} /></span>
              <div>
                <strong>Please contact HR for your password</strong>
                <p>For security, passwords can't be reset from this screen. HR or the system administrator
                  will give you a new temporary password, and you'll choose your own the next time you log in.</p>
              </div>
            </div>
          )}

          <button className="btn primary full login-btn" disabled={busy}>
            {busy ? <><span className="btn-spin" /> Logging in…</> : <>Log in <Icon name="arrowRight" size={17} /></>}
          </button>

          <p className="login-secure"><Icon name="lock" size={13} /> Your session is private. Log out when you leave the counter.</p>
        </form>
      </main>
    </div>
  )
}

/** Change own password. `forced` = first login / after reset, cannot be skipped. */
export function ChangePassword({ forced, onDone, onCancel, toast }: {
  forced: boolean; onDone: () => void; onCancel?: () => void; toast: (m: string, e?: boolean) => void
}) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (next !== repeat) return setError('The new passwords do not match')
    if (next.length < 6) return setError('Password must be at least 6 characters')
    setBusy(true)
    setError('')
    try {
      await api.changePassword(current, next)
      toast('Password changed')
      onDone()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const form = (
    <form onSubmit={submit}>
      {forced && <div className="info">Welcome! Please choose your own password before you continue.</div>}
      {error && <div className="alert">{error}</div>}
      <PasswordField label={forced ? 'Temporary password' : 'Current password'} value={current} onChange={setCurrent}
                     autoComplete="current-password" autoFocus />
      <PasswordField label="New password (at least 6 characters)" value={next} onChange={setNext} autoComplete="new-password" />
      <PasswordField label="Repeat new password" value={repeat} onChange={setRepeat} autoComplete="new-password" />
      <div className="row gap end">
        {onCancel && <button type="button" className="btn" onClick={onCancel}>{forced ? 'Log out' : 'Cancel'}</button>}
        <button className="btn primary" disabled={busy}>Save new password</button>
      </div>
    </form>
  )

  return forced
    ? <div className="auth-screen"><div className="auth-card"><img src="/logo.png" alt="" /><h1>Choose a password</h1>{form}</div></div>
    : form
}
