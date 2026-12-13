import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { GuestRoute } from './components/GuestRoute'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { AppLayout } from './layouts/AppLayout'
import { AuthLayout } from './layouts/AuthLayout'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RegisterPage } from './pages/RegisterPage'
import { TicketPlaceholderPage } from './pages/TicketPlaceholderPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />

          <Route element={<GuestRoute />}>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route
                path="/tickets"
                element={
                  <TicketPlaceholderPage
                    title="Tickets"
                    description="The tickets list, server-side search, and status/priority filters will be implemented here in Phase 5."
                  />
                }
              />
              <Route
                path="/tickets/new"
                element={
                  <TicketPlaceholderPage
                    title="Create Ticket"
                    description="The ticket creation form connected to POST /api/tickets/ and GET /api/categories/ will be implemented here in Phase 5."
                  />
                }
              />
              <Route
                path="/tickets/:id"
                element={
                  <TicketPlaceholderPage
                    title="Ticket"
                    description="Ticket details, deletion, and technician status/priority transitions will be implemented here in Phase 5."
                  />
                }
              />
              <Route
                path="/tickets/:id/edit"
                element={
                  <TicketPlaceholderPage
                    title="Edit Ticket"
                    description="The shared edit form for OPEN tickets will be implemented here in Phase 5."
                  />
                }
              />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
