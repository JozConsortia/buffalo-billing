import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { Modal } from '../components/ui'
import { dateTime } from '../format'
import { ROLE_LABEL, type AppUser, type Role } from '../types'

interface Props {
  me: AppUser
  toast: (msg: string, error?: boolean) => void
}

export function Users({ me, toast }: Props) {
  const [users, setUsers] = useState<AppUser[]>([])
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<AppUser | null>(null)
  const [resetting, setResetting] = useState<AppUser | null>(null)

  const load = useCallback(async () => {
    try { setUsers(await api.users()) } catch (e) { toast((e as Error).message, true) }
  }, [toast])
  useEffect(() => { load() }, [load])

  const done = async (msg: string) => {
    setAdding(false); setEditing(null); setResetting(null)
    toast(msg)
    await load()
  }

  return (
    <section className="page-section">
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p className="muted">Who can log in, and what they may do</p>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" /> Add user</button>
      </div>
      <div className="role-cards">
        <div className="role-card"><span className="badge admin">Super admin</span>
          <p>Everything, including users, settings and deleting.</p></div>
        <div className="role-card"><span className="badge">Cashier / sales</span>
          <p>Quotations, invoices, parts and stock. Cannot delete, manage users or change settings.</p></div>
      </div>
      <div className="card flush">
        <div className="table-wrap">
        <table className="list">
          <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Last login</th><th /></tr></thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} className={u.active ? '' : 'row-out'}>
                <td>
                  <div className="cell-doc">
                    <span className="avatar sm">{u.fullName.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()}</span>
                    <b>{u.fullName}</b>{u.id === me.id && <span className="muted small">(you)</span>}
                  </div>
                </td>
                <td>{u.username}</td>
                <td><span className={'badge ' + (u.role === 'SUPER_ADMIN' ? 'admin' : '')}>{ROLE_LABEL[u.role]}</span></td>
                <td>
                  {u.active ? <span className="badge ok">Active</span> : <span className="badge bad">Disabled</span>}
                  {u.active && u.mustChangePassword && <div className="muted small">must set password</div>}
                </td>
                <td>{u.lastLoginAt ? dateTime(u.lastLoginAt) : <span className="muted">never</span>}</td>
                <td className="actions">
                  <button className="btn small" onClick={() => setEditing(u)}><Icon name="edit" size={14} /> Edit</button>
                  <button className="btn small" onClick={() => setResetting(u)}><Icon name="key" size={14} /> Reset password</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {adding && <AddUser onClose={() => setAdding(false)} onDone={done} toast={toast} />}
      {editing && <EditUser user={editing} isMe={editing.id === me.id} onClose={() => setEditing(null)} onDone={done} toast={toast} />}
      {resetting && <ResetPassword user={resetting} onClose={() => setResetting(null)} onDone={done} toast={toast} />}
    </section>
  )
}

type FormProps = { onClose: () => void; onDone: (msg: string) => void; toast: (m: string, e?: boolean) => void }

function AddUser({ onClose, onDone, toast }: FormProps) {
  const [f, setF] = useState({ fullName: '', username: '', role: 'CASHIER' as Role, password: '' })
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const u = await api.createUser(f)
      onDone(`${u.fullName} added. Give them username "${u.username}" and the temporary password.`)
    } catch (err) { toast((err as Error).message, true) } finally { setBusy(false) }
  }

  return (
    <Modal title="Add a user" onClose={onClose}>
      <form onSubmit={submit}>
        <label>Full name<input required autoFocus value={f.fullName} placeholder="e.g. Thabo Mokoena"
                               onChange={e => setF({ ...f, fullName: e.target.value })} /></label>
        <div className="grid2">
          <label>Username (for logging in)<input required value={f.username} placeholder="e.g. thabo"
                                                 onChange={e => setF({ ...f, username: e.target.value.toLowerCase().replace(/\s/g, '') })} /></label>
          <label>Role
            <select value={f.role} onChange={e => setF({ ...f, role: e.target.value as Role })}>
              <option value="CASHIER">{ROLE_LABEL.CASHIER}</option>
              <option value="SUPER_ADMIN">{ROLE_LABEL.SUPER_ADMIN}</option>
            </select>
          </label>
        </div>
        <label>Temporary password (at least 6 characters)
          <input required minLength={6} value={f.password} onChange={e => setF({ ...f, password: e.target.value })} />
        </label>
        <p className="muted small">They will be asked to choose their own password the first time they log in.</p>
        <div className="row gap end">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>Add user</button>
        </div>
      </form>
    </Modal>
  )
}

function EditUser({ user, isMe, onClose, onDone, toast }: FormProps & { user: AppUser; isMe: boolean }) {
  const [fullName, setFullName] = useState(user.fullName)
  const [role, setRole] = useState<Role>(user.role)
  const [active, setActive] = useState(user.active)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await api.updateUser(user.id, { fullName, role, active })
      onDone(`${fullName} updated`)
    } catch (err) { toast((err as Error).message, true) } finally { setBusy(false) }
  }

  return (
    <Modal title={`Edit ${user.fullName}`} onClose={onClose}>
      <form onSubmit={submit}>
        <label>Full name<input required value={fullName} onChange={e => setFullName(e.target.value)} /></label>
        <label>Role
          <select value={role} disabled={isMe} onChange={e => setRole(e.target.value as Role)}>
            <option value="CASHIER">{ROLE_LABEL.CASHIER}</option>
            <option value="SUPER_ADMIN">{ROLE_LABEL.SUPER_ADMIN}</option>
          </select>
        </label>
        <label className="check" style={{ marginTop: 4 }}>
          <input type="checkbox" checked={active} disabled={isMe} onChange={e => setActive(e.target.checked)} />
          Account active (untick to stop this person logging in)
        </label>
        {isMe && <p className="muted small">You cannot change your own role or disable yourself.</p>}
        <div className="row gap end">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Modal>
  )
}

function ResetPassword({ user, onClose, onDone, toast }: FormProps & { user: AppUser }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await api.resetPassword(user.id, password)
      onDone(`Password for ${user.fullName} reset. They must choose a new one when they log in.`)
    } catch (err) { toast((err as Error).message, true) } finally { setBusy(false) }
  }

  return (
    <Modal title={`Reset password – ${user.fullName}`} onClose={onClose}>
      <form onSubmit={submit}>
        <label>New temporary password (at least 6 characters)
          <input required minLength={6} autoFocus value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        <div className="row gap end">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>Reset password</button>
        </div>
      </form>
    </Modal>
  )
}
