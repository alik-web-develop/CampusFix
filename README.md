# CampusFix

Educational-facility maintenance issue tracker (MVP).

## Current Status

Phase 1 (Data and Admin): `tickets` app with `Category` and `Ticket` models, migrations, Django Admin configuration, `Staff` role group, and idempotent `seed_demo` management command.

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

### 4. Frontend (React + Vite, port 5173)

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

Open `http://localhost:5173/` (or `http://127.0.0.1:5173/`) in your browser. Vite proxies `/api/*` requests to `http://127.0.0.1:8000`.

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
