import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  CircleHelp,
  ClipboardList,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { AmbientBackground } from '../components/AmbientBackground'
import { AppearanceControl } from '../components/AppearanceControl'
import { BrandMark } from '../components/BrandMark'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { StatusDot } from '../components/ui/StatusDot'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { isFocusedNavigationRoute } from '../utils/navigationPresentation'
import { hasCapability, roleLabel as getRoleLabel } from '../utils/roles'

const SIDEBAR_STORAGE_KEY = 'campusfix:sidebar-mode:v1'

function getStoredSidebarMode() {
  try {
    const value = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
    if (value === 'compact' || value === 'collapsed' || value === 'hidden') return 'compact'
    if (value === 'expanded') return 'expanded'
  } catch {
    // Use the expanded workspace navigation when browser storage is unavailable.
  }
  return 'expanded'
}

function hasDismissibleOverlay() {
  return Boolean(document.querySelector(
    '.attachment-lightbox, dialog[open], [role="dialog"][aria-modal="true"]:not(#app-sidebar), [role="menu"], [role="listbox"], [data-dismissable-overlay="true"], [data-dismissible-overlay="true"]',
  ))
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const { mode, setMode } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const [workspaceSidebarMode, setWorkspaceSidebarMode] = useState(getStoredSidebarMode)
  const [drawerRequest, setDrawerRequest] = useState({ open: false, locationKey: null })
  const [isMobileViewport, setIsMobileViewport] = useState(() => window.matchMedia('(max-width: 1024px)').matches)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const entranceTriggered = useRef(false)
  const shellRef = useRef(null)
  const sidebarRef = useRef(null)
  const closeButtonRef = useRef(null)
  const menuButtonRef = useRef(null)
  const previousFocusRef = useRef(null)

  const canProcessTickets = hasCapability(user, 'tickets:process')
  const canManage = hasCapability(user, 'management:publications')
  const canManageRoles = hasCapability(user, 'admin:manage_roles')
  const roleLabel = getRoleLabel(user)
  const isOverlayNavigation = isMobileViewport || isFocusedNavigationRoute(location.pathname)
  const drawerOpen = isOverlayNavigation
    && drawerRequest.open
    && drawerRequest.locationKey === location.key

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, workspaceSidebarMode)
    } catch {
      // The sidebar preference still applies for this page when storage is unavailable.
    }
  }, [workspaceSidebarMode])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1024px)')
    const update = () => setIsMobileViewport(media.matches)
    media.addEventListener?.('change', update)
    return () => media.removeEventListener?.('change', update)
  }, [])

  useEffect(() => {
    if (!drawerRequest.open || drawerRequest.locationKey === location.key) return
    const staleLocationKey = drawerRequest.locationKey
    Promise.resolve().then(() => {
      setDrawerRequest((current) => (
        current.open && current.locationKey === staleLocationKey
          ? { open: false, locationKey: null }
          : current
      ))
    })
  }, [drawerRequest, location.key])

  useEffect(() => {
    if (!drawerOpen) return undefined
    previousFocusRef.current = document.activeElement
    const previousOverflow = document.body.style.overflow
    const previousPaddingRight = document.body.style.paddingRight
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (scrollbarWidth > 0) {
      const currentPadding = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0
      document.body.style.paddingRight = `${currentPadding + scrollbarWidth}px`
    }
    const focusFrame = window.requestAnimationFrame(() => closeButtonRef.current?.focus())

    function keepFocusInDrawer(event) {
      if (event.key !== 'Tab') return
      const focusable = [...(sidebarRef.current?.querySelectorAll('a[href], button:not([disabled]), select:not([disabled]), input:not([disabled])') || [])]
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (document.activeElement === first || !sidebarRef.current.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !sidebarRef.current.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', keepFocusInDrawer)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      window.removeEventListener('keydown', keepFocusInDrawer)
      document.body.style.overflow = previousOverflow
      document.body.style.paddingRight = previousPaddingRight
      if (previousFocusRef.current instanceof HTMLElement) previousFocusRef.current.focus()
    }
  }, [drawerOpen])

  useEffect(() => {
    function dismissNavigation(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || hasDismissibleOverlay()) return
      if (event.target instanceof Element && event.target.closest('select,[role="listbox"],[role="menu"],[data-escape-priority="true"]')) return
      if (drawerOpen) {
        setDrawerRequest({ open: false, locationKey: location.key })
        menuButtonRef.current?.focus()
        return
      }
      if (!isOverlayNavigation && workspaceSidebarMode === 'expanded') {
        setWorkspaceSidebarMode('compact')
        menuButtonRef.current?.focus()
      }
    }
    window.addEventListener('keydown', dismissNavigation)
    return () => window.removeEventListener('keydown', dismissNavigation)
  }, [drawerOpen, isOverlayNavigation, location.key, workspaceSidebarMode])

  useEffect(() => {
    if (!user || entranceTriggered.current || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return
    try {
      const key = 'campusfix:entrance-seen:v1'
      if (window.sessionStorage.getItem(key)) return
      window.sessionStorage.setItem(key, '1')
      entranceTriggered.current = true
      shellRef.current?.classList.add('app-shell--entrance')
    } catch {
      entranceTriggered.current = true
    }
  }, [user])

  async function handleLogout() {
    if (isLoggingOut) return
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

  function closeDrawer() {
    setDrawerRequest({ open: false, locationKey: location.key })
  }

  function toggleNavigation() {
    if (isOverlayNavigation) {
      setDrawerRequest({ open: !drawerOpen, locationKey: location.key })
      return
    }
    setWorkspaceSidebarMode((current) => current === 'expanded' ? 'compact' : 'expanded')
  }

  const navigationAction = isOverlayNavigation
    ? drawerOpen ? 'Close navigation' : 'Open navigation'
    : workspaceSidebarMode === 'expanded' ? 'Collapse navigation' : 'Expand navigation'

  return (
    <div className={`app-shell app-shell--navigation-${isOverlayNavigation ? 'overlay' : 'workspace'} app-shell--sidebar-${workspaceSidebarMode}`} ref={shellRef}>
      {isOverlayNavigation && (
        <button
          type="button"
          className={`app-backdrop ${drawerOpen ? 'app-backdrop--open' : ''}`}
          onClick={closeDrawer}
          aria-label="Close navigation"
          aria-hidden={!drawerOpen}
          tabIndex={drawerOpen ? 0 : -1}
          disabled={!drawerOpen}
        />
      )}

      <header className="app-header">
        <div className="app-header__left">
          <button
            type="button"
            className="app-header__menu-btn"
            ref={menuButtonRef}
            onClick={toggleNavigation}
            aria-label={navigationAction}
            aria-expanded={isOverlayNavigation ? drawerOpen : workspaceSidebarMode === 'expanded'}
            aria-controls="app-sidebar"
            title={navigationAction}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <NavLink to="/home" className="app-header__brand" aria-label="CampusFix Home" title="CampusFix Home" onClick={closeDrawer} inert={drawerOpen}>
            <BrandMark size={30} />
          </NavLink>
        </div>
        <div className="app-header__right" inert={drawerOpen}>
          <AppearanceControl mode={mode} onChange={setMode} />
          <span className="app-header__username">{user?.username}</span>
          <span title={roleLabel}><StatusDot variant={canProcessTickets ? 'primary' : 'success'}>{roleLabel}</StatusDot></span>
        </div>
      </header>

      <div className="app-shell__workspace">
        <aside
          id="app-sidebar"
          ref={sidebarRef}
          className={`app-sidebar ${drawerOpen ? 'app-sidebar--open' : ''}`}
          role={drawerOpen ? 'dialog' : undefined}
          aria-label="Primary navigation"
          aria-hidden={isOverlayNavigation && !drawerOpen}
          aria-modal={drawerOpen ? 'true' : undefined}
          inert={isOverlayNavigation && !drawerOpen}
        >
          <AmbientBackground variant="sidebar" />
          {isOverlayNavigation && (
            <Button ref={closeButtonRef} variant="ghost" size="sm" className="app-sidebar__close" aria-label="Close navigation" onClick={closeDrawer}>
              <X size={18} aria-hidden="true" /><span>Close</span>
            </Button>
          )}
          <div className="app-sidebar__top">
            <nav className="app-nav" aria-label="Workspace">
              <span className="app-nav__section">Workspace</span>
              <NavLink to="/home" end aria-label="Home" title="Home" data-compact-label="Home" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`}><Home size={19} aria-hidden="true" /><span className="app-nav__label">Home</span></NavLink>
              <NavLink to="/dashboard" end aria-label="Overview" title="Overview" data-compact-label="Overview" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive && location.pathname === '/dashboard' ? 'app-nav__link--active' : ''}`}><LayoutDashboard size={19} aria-hidden="true" /><span className="app-nav__label">Overview</span></NavLink>

              {user?.capabilities?.includes('tickets:assignments') && <NavLink to="/tickets?assigned=me" aria-label="My Assignments" title="My Assignments" data-compact-label="Assigned" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive && location.search.includes('assigned=me') ? 'app-nav__link--active' : ''}`}><ClipboardList size={19} aria-hidden="true" /><span className="app-nav__label">My Assignments</span></NavLink>}

              <NavLink to="/tickets" end aria-label={canProcessTickets ? 'All Tickets' : 'My Tickets'} title={canProcessTickets ? 'All Tickets' : 'My Tickets'} data-compact-label="Tickets" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive && !location.search.includes('assigned=me') ? 'app-nav__link--active' : ''}`}><Ticket size={19} aria-hidden="true" /><span className="app-nav__label">{canProcessTickets ? 'All Tickets' : 'My Tickets'}</span></NavLink>

              <NavLink to="/tickets/new" end aria-label="Create Ticket" title="Create Ticket" data-compact-label="Create" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`}><PlusCircle size={19} aria-hidden="true" /><span className="app-nav__label">Create Ticket</span></NavLink>
            </nav>
            {canManage && <nav className="app-nav app-nav--management" aria-label="Management"><span className="app-nav__section">Management</span><NavLink to="/management/publications" aria-label="Manage Publications" title="Manage Publications" data-compact-label="News" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`}><BookOpen size={19} aria-hidden="true" /><span className="app-nav__label">Manage Publications</span></NavLink><NavLink to="/management/technicians" aria-label="Technicians" title="Technicians" data-compact-label="Staff" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`}><Users size={19} aria-hidden="true" /><span className="app-nav__label">Technicians</span></NavLink>{canManageRoles && <NavLink to="/management/roles" aria-label="Application roles" title="Application roles" data-compact-label="Roles" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`}><ShieldCheck size={19} aria-hidden="true" /><span className="app-nav__label">Application roles</span></NavLink>}</nav>}
          </div>

          <div className="app-sidebar__footer">
            <div className="app-user-card">
              <div className="app-user-card__row">
                <span className="app-user-card__name">{user?.username}</span>
                <span className="app-user-card__role"><StatusDot variant={canProcessTickets ? 'primary' : 'success'}>{roleLabel}</StatusDot></span>
              </div>
              {user?.email && <span className="app-user-card__email">{user.email}</span>}
            </div>

            <nav aria-label="Help">
              <NavLink to="/faq" end aria-label="Help and FAQ" title="Help & FAQ" data-compact-label="Help" onClick={closeDrawer} className={({ isActive }) => `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`}><CircleHelp size={19} aria-hidden="true" /><span className="app-nav__label">Help &amp; FAQ</span></NavLink>
            </nav>
            <Button variant="ghost" size="sm" className="app-sidebar__logout" aria-label="Sign out" title="Sign out" loading={isLoggingOut} onClick={handleLogout}>
              <LogOut size={16} aria-hidden="true" /><span className="app-sidebar__logout-label">Sign out</span>
            </Button>
            {logoutError && <Alert variant="error">{logoutError}</Alert>}
          </div>
        </aside>

        <div className="app-main" inert={drawerOpen}>
          <main className="app-content">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}
