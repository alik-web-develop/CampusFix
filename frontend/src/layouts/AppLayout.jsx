import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  ClipboardList,
  LogOut,
  Menu,
  PlusCircle,
  Ticket,
  X,
} from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { BrandMark } from '../components/BrandMark'
import { AmbientBackground } from '../components/AmbientBackground'
import { Select } from '../components/ui/Select'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { StatusDot } from '../components/ui/StatusDot'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'

function getPageTitle(pathname, isTechnician) {
  if (pathname === '/dashboard') {
    return 'Overview'
  }
  if (pathname === '/tickets') {
    return isTechnician ? 'All Tickets' : 'My Tickets'
  }
  if (pathname === '/tickets/new') {
    return 'Create Ticket'
  }
  if (/^\/tickets\/[^/]+\/edit$/.test(pathname)) {
    return 'Edit Ticket'
  }
  if (/^\/tickets\/[^/]+$/.test(pathname)) {
    return 'Ticket Details'
  }
  return 'CampusFix'
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const { mode, setMode } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  const isTechnician = user?.role === 'technician'
  const roleLabel = isTechnician ? 'Technician' : 'Reporter'
  const pageTitle = location.pathname === '/tickets' && location.search.includes('assigned=me')
    ? 'My Assignments'
    : getPageTitle(location.pathname, isTechnician)

  useEffect(() => {
    if (!sidebarOpen) {
      return undefined
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setSidebarOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [sidebarOpen])

  async function handleLogout() {
    if (isLoggingOut) {
      return
    }
    setLogoutError('')
    setIsLoggingOut(true)
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(error.message || 'Unable to sign out right now.')
    } finally {
      setIsLoggingOut(false)
    }
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="app-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        className={`app-sidebar ${sidebarOpen ? 'app-sidebar--open' : ''}`}
        aria-label="Primary navigation"
      >
        <AmbientBackground variant="sidebar" />
        <div className="app-sidebar__top">
          <div className="app-sidebar__brand-row">
            <NavLink
              to="/dashboard"
              onClick={() => setSidebarOpen(false)}
              aria-label="CampusFix Overview"
            >
              <BrandMark size={24} />
            </NavLink>

            <button
              type="button"
              className="app-sidebar__close"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <nav className="app-nav" aria-label="Workspace">
            <span className="app-nav__section">Workspace</span>
            <NavLink
              to="/dashboard"
              end
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `app-nav__link ${isActive && !location.search.includes('assigned=me') ? 'app-nav__link--active' : ''}`
              }
            >
              <LayoutDashboard size={19} aria-hidden="true" />
              <span>Overview</span>
            </NavLink>

            {isTechnician && <NavLink
              to="/tickets?assigned=me"
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `app-nav__link ${isActive && location.search.includes('assigned=me') ? 'app-nav__link--active' : ''}`}
            >
              <ClipboardList size={19} aria-hidden="true" />
              <span>My Assignments</span>
            </NavLink>}

            <NavLink
              to="/tickets"
              end
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `app-nav__link ${isActive && !location.search.includes('assigned=me') ? 'app-nav__link--active' : ''}`
              }
            >
              <Ticket size={19} aria-hidden="true" />
              <span>{isTechnician ? 'All Tickets' : 'My Tickets'}</span>
            </NavLink>

            <NavLink
              to="/tickets/new"
              end
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`
              }
            >
              <PlusCircle size={19} aria-hidden="true" />
              <span>Create Ticket</span>
            </NavLink>
          </nav>
        </div>

        <div className="app-sidebar__footer">
          <div className="app-user-card">
            <div className="app-user-card__row">
              <span className="app-user-card__name">{user?.username}</span>
              <StatusDot variant={isTechnician ? 'primary' : 'success'}>
                {roleLabel}
              </StatusDot>
            </div>
            {user?.email && (
              <span className="app-user-card__email">{user.email}</span>
            )}
          </div>

          {logoutError && <Alert variant="error">{logoutError}</Alert>}

          <Button
            variant="secondary"
            size="sm"
            fullWidth
            loading={isLoggingOut}
            onClick={handleLogout}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-header">
          <div className="app-header__left">
            <button
              type="button"
              className="app-header__menu-btn"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Open navigation"
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <h1 className="app-header__title">{pageTitle}</h1>
          </div>

          <div className="app-header__right">
            <label className="theme-selector">
              <span className="visually-hidden">Appearance</span>
              <Select
                className="theme-select"
                aria-label="Appearance"
                value={mode}
                onChange={(event) => setMode(event.target.value)}
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </Select>
            </label>
            <span className="app-header__username">{user?.username}</span>
            <StatusDot variant={isTechnician ? 'primary' : 'success'}>
              {roleLabel}
            </StatusDot>
          </div>
        </header>

        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
