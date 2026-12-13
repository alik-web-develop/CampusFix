# CampusFix

Educational-facility maintenance issue tracker (MVP).

## Current Status

Phase 2 (Auth & Authorization Foundation): `accounts` app implementing Django session authentication, CSRF protection, registration, login, logout, current-user endpoint, and centralized role/visibility helpers.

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

### 4. Authentication, Roles & CSRF Workflow (Phase 2)

#### Roles
- `reporter`: default role for all registered users. Can access only their own tickets.
- `technician`: active user belonging to the Django `Staff` group. Can access all tickets and update ticket status/priority in Phase 3+.
- Django's `is_staff` and `is_superuser` flags control Django Admin access and do **not** automatically grant the `technician` role (a superuser must explicitly be in `Staff` to be a technician).

#### Auth & CSRF Endpoints
All unsafe requests (`POST`, `PATCH`, `DELETE`) use Django's `CsrfViewMiddleware` and require both the `csrftoken` cookie and the `X-CSRFToken` header. Session cookies are `HttpOnly` (`SameSite=Lax`). Because Django rotates the CSRF token on `login()`, clients must read the updated `csrftoken` cookie after logging in. Auth responses include `Cache-Control: no-store`.

| Method & Path | Access | Request Body | Success Response | Notes |
|---|---|---|---|---|
| `GET /api/health/` | Public | — | `200` `{"status": "ok"}` | Health check |
| `GET /api/auth/csrf/` | Public | — | `200` `{"detail": "CSRF cookie set"}` | Sets `csrftoken` cookie |
| `POST /api/auth/register/` | Public (CSRF required) | `{"username", "email", "password"}` | `201` `{id, username, email, role}` | Always creates `reporter`; rejects extra/protected fields (`400`); no auto-login |
| `POST /api/auth/login/` | Public (CSRF required) | `{"username", "password"}` | `200` `{id, username, email, role}` | Sets `sessionid` cookie and rotates `csrftoken`; invalid/inactive returns generic `400` |
| `POST /api/auth/logout/` | Authenticated (CSRF required) | `{}` | `204` empty body | Flushes session; unauthenticated returns `401` JSON |
| `GET /api/auth/me/` | Authenticated | — | `200` `{id, username, email, role}` | Unauthenticated returns `403` JSON (no redirect) |

### 5. Frontend (React + Vite, port 5173)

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
