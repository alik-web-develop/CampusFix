import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useLayoutEffect, useRef } from 'react'

import { GuestRoute } from './components/GuestRoute'
import { ProtectedRoute } from './components/ProtectedRoute'
import { CapabilityRoute } from './components/CapabilityRoute'
import { TelegramBridge } from './components/TelegramBridge'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { AppLayout } from './layouts/AppLayout'
import { AuthLayout } from './layouts/AuthLayout'
import { DashboardPage } from './pages/DashboardPage'
import { FaqPage } from './pages/FaqPage'
import { HomePage } from './pages/HomePage'
import { PublicationPage } from './pages/PublicationPage'
import { ManagePublicationsPage } from './pages/ManagePublicationsPage'
import { TechniciansPage } from './pages/TechniciansPage'
import { ManageRolesPage } from './pages/ManageRolesPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RegisterPage } from './pages/RegisterPage'
import { TicketDetailsPage } from './pages/TicketDetailsPage'
import { TicketFormPage } from './pages/TicketFormPage'
import { TicketsPage } from './pages/TicketsPage'

function RouteScrollRestoration() {
  const location = useLocation()
  const previous = useRef(location)
  const positions = useRef(new Map())

  useLayoutEffect(() => {
    const oldLocation = previous.current
    const oldKey = `${oldLocation.pathname}${oldLocation.search}`
    positions.current.set(oldKey, window.scrollY)
    const currentKey = `${location.pathname}${location.search}`
    if (oldLocation.pathname !== location.pathname || location.state?.restoreScrollY !== undefined) {
      const saved = typeof location.state?.restoreScrollY === 'number'
        ? location.state.restoreScrollY
        : positions.current.get(currentKey) || 0
      window.scrollTo({ top: saved, behavior: 'auto' })
    }
    previous.current = location
  }, [location])

  return null
}

export default function App() {
  return (
    <ThemeProvider>
      <TelegramBridge />
      <BrowserRouter>
        <RouteScrollRestoration />
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Navigate to="/home" replace />} />

            <Route element={<GuestRoute />}>
              <Route element={<AuthLayout />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/home" element={<HomePage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/news/:id" element={<PublicationPage />} />
                <Route path="/tickets" element={<TicketsPage />} />
                <Route path="/tickets/new" element={<TicketFormPage />} />
                <Route path="/tickets/:id" element={<TicketDetailsPage />} />
                <Route path="/tickets/:id/edit" element={<TicketFormPage />} />
                <Route element={<CapabilityRoute capability="management:publications" />}>
                  <Route path="/management/publications" element={<ManagePublicationsPage />} />
                  <Route path="/management/technicians" element={<TechniciansPage />} />
                </Route>
                <Route element={<CapabilityRoute capability="admin:manage_roles" />}>
                  <Route path="/management/roles" element={<ManageRolesPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}
