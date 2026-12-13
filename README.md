# CampusFix

Educational-facility maintenance issue tracker (MVP).

## Current Status

Phase 4 (React shell and real authentication): React application shell with session-based auth, CSRF-protected login/registration/logout, protected routes, responsive role-aware navigation, and live role-scoped dashboard statistics. Ticket workflow screens remain planned for Phase 5.

## Prerequisites (Windows)

- Python 3.12.x
- Node.js 22.x and npm

## Running Locally (Windows PowerShell)

Open two separate PowerShell terminals in the repository root.

### 1. Backend (Django + DRF, port 8000)

First-time setup (if `.venv` is not created yet):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
```

Start the backend server:

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

Direct health check URL: `http://127.0.0.1:8000/api/health/`

### 2. Seeding Demo Data (`seed_demo`)

The `seed_demo` command creates the `Staff` group, two demo reporters (`reporter1`, `reporter2`), one demo technician (`tech1` assigned to `Staff`), 6 categories, and 12 sample tickets idempotently without overwriting existing edits or passwords.

Interactive mode (prompts securely without echoing input):

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py seed_demo
```

Non-interactive mode via temporary environment variables:

```powershell
cd backend
$env:CAMPUSFIX_DEMO_REPORTER_PASSWORD = "<your-local-reporter-password>"
$env:CAMPUSFIX_DEMO_TECH_PASSWORD = "<your-local-tech-password>"
.\.venv\Scripts\python.exe manage.py seed_demo --noinput
Remove-Item Env:CAMPUSFIX_DEMO_REPORTER_PASSWORD, Env:CAMPUSFIX_DEMO_TECH_PASSWORD
```

To reset a local demo user's password later:

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py changepassword reporter1
```

### 3. Django Admin Access

Create a local superuser interactively (never commit credentials):

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py createsuperuser
```

Then start the backend server and open `http://127.0.0.1:8000/admin/`.

### 4. Authentication, Roles & CSRF Workflow

#### Roles
- `reporter`: default role for all registered users. Can view/create tickets and edit/delete only their own `OPEN` tickets.
- `technician`: active user belonging to the Django `Staff` group. Can view all tickets, update status/priority via `/api/tickets/{id}/status/`, and manage their own `OPEN` tickets.
- Django's `is_staff` and `is_superuser` flags control Django Admin access and do **not** automatically grant the `technician` role.

#### Auth & CSRF Endpoints
All unsafe requests (`POST`, `PATCH`, `DELETE`) use Django's `CsrfViewMiddleware` and require both the `csrftoken` cookie and the `X-CSRFToken` header. Session cookies are `HttpOnly` (`SameSite=Lax`). Because Django rotates the CSRF token on `login()`, clients must read the updated `csrftoken` cookie after logging in. Private/auth responses include `Cache-Control: no-store`.

| Method & Path | Access | Request Body | Success Response | Notes |
|---|---|---|---|---|
| `GET /api/health/` | Public | — | `200` `{"status": "ok"}` | Health check |
| `GET /api/auth/csrf/` | Public | — | `200` `{"detail": "CSRF cookie set"}` | Sets `csrftoken` cookie |
| `POST /api/auth/register/` | Public (CSRF) | `{"username", "email", "password"}` | `201` `{id, username, email, role}` | Always creates `reporter`; rejects extra fields (`400`); no auto-login |
| `POST /api/auth/login/` | Public (CSRF) | `{"username", "password"}` | `200` `{id, username, email, role}` | Sets `sessionid` and rotates `csrftoken`; invalid/inactive returns generic `400` |
| `POST /api/auth/logout/` | Authenticated (CSRF) | `{}` | `204` empty body | Flushes session; unauthenticated returns `401` JSON |
| `GET /api/auth/me/` | Authenticated | — | `200` `{id, username, email, role}` | Unauthenticated returns `403` JSON |

### 5. Ticket, Category & Statistics API (Phase 3)

| Method & Path | Access | Notes |
|---|---|---|
| `GET /api/categories/` | Authenticated | Read-only array `[{id, name, description}]` ordered by `name, id` |
| `GET /api/tickets/` | Authenticated | Role-scoped plain JSON array ordered by `-created_at, -id` |
| `POST /api/tickets/` | Authenticated (CSRF) | Accepts only `{title, description, location, category_id}`; server sets `author`, `status="OPEN"`, `priority="MEDIUM"` |
| `GET /api/tickets/{id}/` | Authenticated | Scoped ticket object; hidden foreign tickets return `404` |
| `PATCH /api/tickets/{id}/` | Owner of `OPEN` ticket (CSRF) | Accepts only `{title, description, location, category_id}`; rejects protected fields (`400`); `PUT` disabled (`405`) |
| `DELETE /api/tickets/{id}/` | Owner of `OPEN` ticket (CSRF) | Returns `204` empty body; hidden returns `404`, non-owner or non-`OPEN` returns `403` |
| `PATCH /api/tickets/{id}/status/` | Technician only (CSRF) | Accepts only `{status, priority}` (at least one); hidden returns `404`, non-technician on visible ticket returns `403` |
| `GET /api/stats/` | Authenticated | Returns `{total, open, in_progress, resolved}` scoped to caller's visible tickets |

#### Request & Response Examples

Create ticket (`POST /api/tickets/`):

```json
{
  "title": "Projector not working",
  "description": "The projector does not turn on.",
  "location": "Room 204",
  "category_id": 1
}
```

Ticket response (`201` / `200`):

```json
{
  "id": 1,
  "author": { "id": 1, "username": "reporter1" },
  "category": { "id": 1, "name": "Projectors & AV" },
  "title": "Projector not working",
  "description": "The projector does not turn on.",
  "location": "Room 204",
  "status": "OPEN",
  "priority": "MEDIUM",
  "created_at": "2026-12-13T17:00:00Z",
  "updated_at": "2026-12-13T17:00:00Z"
}
```

Status/priority update (`PATCH /api/tickets/{id}/status/`):

```json
{
  "status": "IN_PROGRESS",
  "priority": "HIGH"
}
```

#### Status Transition, Search/Filter & Stats Rules
- **Transitions**: `OPEN -> IN_PROGRESS -> RESOLVED` only; same status is allowed while unresolved (for priority-only updates); skipping (`OPEN -> RESOLVED`), backward transitions, or any edit to `RESOLVED` tickets return `400`.
- **Filters on `GET /api/tickets/`**: `search` (case-insensitive partial match across `title`, `description`, `location`), `status` (`OPEN`, `IN_PROGRESS`, `RESOLVED`), `priority` (`LOW`, `MEDIUM`, `HIGH`), `category` (positive integer ID). Invalid filter values return `400`; valid nonexistent category IDs return `[]`.
- **Statistics (`GET /api/stats/`)**: single ORM `aggregate()` scoped to `get_visible_tickets_queryset(request.user)`. Returns zeros when empty; ignores query parameters.

#### Frontend Integration Requirements (Phase 4 & 5)
- Always call relative `/api/...` paths so requests go through the Vite proxy on the same origin.
- Include session cookies (`credentials: 'same-origin'` or default same-origin `fetch`).
- Read the current `csrftoken` cookie and send it in `X-CSRFToken` on unsafe requests (`POST`, `PATCH`, `DELETE`), re-reading the rotated cookie after login.
- Handle `400`, `401`, `403`, and `404` explicitly, and handle non-JSON responses (such as HTML CSRF failure pages) without crashing.
- Submit `category_id` (integer) in ticket create/edit payloads.
- Never rely on frontend role/UI checks as the security boundary; all authorization lives on the backend.

### 6. Frontend (React + Vite, port 5173)

First-time setup (if `node_modules` is not installed yet):

```powershell
cd frontend
npm install
```

Start the frontend dev server:

```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173/` (or `http://127.0.0.1:5173/`) in your browser. Vite proxies `/api/*` requests to `http://127.0.0.1:8000` with `changeOrigin: false`, and Django configures `CSRF_TRUSTED_ORIGINS` for both `http://localhost:5173` and `http://127.0.0.1:5173`.

## Phase 4 Verification and Manual Smoke Check

Automated frontend checks on 2026-12-13:
- npm run lint — passed with no errors or warnings.
- npm run build — passed with Vite 8.4.2.

The Django checks and backend test suite were not run because the checked-in virtual environment points to a missing Python executable. Browser verification was also unavailable because the computer-use browser tool failed to initialize. Do not treat the earlier Phase 3 backend test result as a Phase 4 verification.

After restoring the Python 3.12 interpreter, start Django (127.0.0.1:8000) and Vite (localhost:5173), then verify:

1. Register a new account; confirm registration creates a reporter and returns to the sign-in page.
2. Sign in; confirm the dashboard shows reporter role and live /api/stats/ values.
3. Refresh the dashboard; confirm the session remains and the protected route stays open.
4. Sign out; visit /dashboard directly and confirm it redirects to /login.
5. Try invalid credentials and a duplicate username; confirm errors are visible.
6. Sign in as seeded tech1; confirm technician role and campus-wide statistics.
7. Check the layout at 390px and desktop width.
## Verification Commands (Windows PowerShell)

### Backend

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
```

### Frontend

```powershell
cd frontend
npm run lint
npm run build
```
