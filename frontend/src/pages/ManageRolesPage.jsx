import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'

import { fetchRoleUsers, updateUserRole } from '../api/publications'
import { Alert } from '../components/ui/Alert'
import { LoadingState } from '../components/ui/LoadingState'

const ROLES = ['student', 'teacher', 'technician', 'manager', 'admin']

export function ManageRolesPage() {
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [state, setState] = useState({ status: 'loading', error: '', notice: '' })
  useEffect(() => {
    const controller = new AbortController()
    fetchRoleUsers({ search }, controller.signal).then((data) => { setUsers(data); setState((current) => ({ ...current, status: 'ready' })) }).catch((error) => { if (error.name !== 'AbortError') setState((current) => ({ ...current, status: 'error', error: error.message })) })
    return () => controller.abort()
  }, [search])
  async function changeRole(user, role) {
    if (user.application_role === role || !window.confirm(`Change ${user.username}'s application role to ${role}?`)) return
    try {
      const updated = await updateUserRole(user.id, role)
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
      setState((current) => ({ ...current, notice: 'Application role updated.' }))
    } catch (error) { setState((current) => ({ ...current, error: error.message })) }
  }
  return <>
    <div className="page-head"><div className="page-head__text"><span className="page-eyebrow">Administration</span><h2 className="page-head__title">Application roles</h2><p className="page-head__subtitle">Assign roles explicitly. This does not change Django staff or superuser flags.</p></div></div>
    {state.error && <Alert variant="error">{state.error}</Alert>}{state.notice && <Alert variant="success">{state.notice}</Alert>}
    <section className="section-card"><label className="ticket-filter-search"><Search size={16} aria-hidden="true" /><span className="visually-hidden">Search accounts</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search usernames" /></label>
      {state.status === 'loading' ? <LoadingState message="Loading accounts…" /> : state.status === 'error' ? <p role="status">Account list could not be loaded.</p> : <div className="role-user-list">{users.map((user) => <div key={user.id}><span><strong>{user.username}</strong><small>{user.display_role}</small></span><select aria-label={`Role for ${user.username}`} value={user.application_role} disabled={user.role_locked} onChange={(event) => changeRole(user, event.target.value)}>{ROLES.map((role) => <option key={role} value={role}>{role[0].toUpperCase() + role.slice(1)}</option>)}</select></div>)}</div>}
    </section>
  </>
}
