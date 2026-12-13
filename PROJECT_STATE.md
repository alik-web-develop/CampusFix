# CampusFix — Project state

## Current status
- Phase: P0 — Bootstrap and baseline
- Status: PASS
- Last verified: 2026-12-13 (local Windows workspace inspected; all P0 backend, frontend, proxy, and browser checks passed).
- Workspace expected: `C:\Users\Alik\Desktop\ExamProject` (Git initialized at workspace root; no nested repository).
- Planned budget: 600 minutes. Actual elapsed: ~15 minutes for P0.

## Phase tracker
| Phase | Status | Evidence |
|---|---|---|
| P0 Bootstrap | PASS | Django `check`/`migrate`/`test`/`makemigrations --check --dry-run`, frontend `lint`/`build`, direct + proxied `/api/health/` (200 `{"status":"ok"}`), and live browser verification all passed on 2026-12-13. |
| P1 Data and admin | NOT_STARTED | — |
| P2 Auth | NOT_STARTED | — |
| P3 Ticket API and stats | NOT_STARTED | — |
| P4 React shell and auth | NOT_STARTED | — |
| P5 Ticket workflow | NOT_STARTED | — |
| P6 UX | NOT_STARTED | — |
| P7 Regression | NOT_STARTED | — |
| P8 Documentation | NOT_STARTED | — |
| P9 Reserve | NOT_STARTED | — |

## Environment and commands
- OS: Windows
- Verified runtimes: Python `3.12.10`, Node.js `v22.14.0`, npm `11.3.0`, Git `2.48.1.windows.1`.
- Backend (`backend/.venv`, port `8000`):
  - Pinned in `backend/requirements.txt`: `Django==5.2.20`, `djangorestframework==3.18.3`, `asgiref==3.13.0`, `sqlparse==0.6.1`, `tzdata==2026.6`.
  - Start command: `cd backend; .\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000`
- Frontend (`frontend/`, port `5173` strict):
  - Installed (`frontend/package.json` + `frontend/package-lock.json`): `react@19.3.1`, `react-dom@19.3.1`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`, `eslint@10.17.0`, `@eslint/js@10.0.1`, `eslint-plugin-react-hooks@7.1.1`, `eslint-plugin-react-refresh@0.5.8`, `globals@17.15.0`.
  - Start command: `cd frontend; npm run dev`

## Latest changes
- Initialized Git repository at workspace root (no commits made) and added root `.gitignore` excluding `.venv/`, `db.sqlite3`, `node_modules/`, `dist/`, `.env*`, and OS/editor artifacts.
- Created `backend/` with local venv `.venv`, `requirements.txt`, Django project `config` (`settings.py`, `urls.py`, `views.py`, `tests.py`, `wsgi.py`, `asgi.py`), SQLite database (`db.sqlite3`, local/ignored), and public `GET /api/health/` returning `{"status": "ok"}`.
- Created `frontend/` using Vite + React (JavaScript) + ESLint (`eslint.config.js`), configured Vite dev proxy `/api` -> `http://127.0.0.1:8000` (`changeOrigin: false`, `port: 5173`, `strictPort: true`), and built minimal health-check UI in `frontend/src/App.jsx` + `frontend/src/index.css`.
- Created `README.md` with Windows PowerShell setup, startup, and verification instructions.

## Verification log
| Date / phase | Command or manual check | Result / evidence |
|---|---|---|
| Initial | None run | NOT_RUN |
| 2026-12-13 / P0 | `backend\.venv\Scripts\python.exe manage.py check` | PASS (`System check identified no issues (0 silenced).`) |
| 2026-12-13 / P0 | `backend\.venv\Scripts\python.exe manage.py migrate` | PASS (Applied all 18 initial migrations for `admin`, `auth`, `contenttypes`, `sessions`) |
| 2026-12-13 / P0 | `backend\.venv\Scripts\python.exe manage.py test` | PASS (`Ran 1 test in 0.021s` — `HealthCheckTests.test_health_endpoint_returns_ok`) |
| 2026-12-13 / P0 | `backend\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run` | PASS (`No changes detected`) |
| 2026-12-13 / P0 | `npm run lint` (in `frontend/`) | PASS (ESLint exit code 0, 0 errors/warnings) |
| 2026-12-13 / P0 | `npm run build` (in `frontend/`) | PASS (`vite build` exit code 0, built `dist/` in 96ms) |
| 2026-12-13 / P0 | `Invoke-WebRequest http://127.0.0.1:8000/api/health/` | PASS (`200 {"status":"ok"}`) |
| 2026-12-13 / P0 | `Invoke-WebRequest http://localhost:5173/api/health/` | PASS (`200 {"status":"ok"}` via Vite proxy) |
| 2026-12-13 / P0 | Browser verification on `http://localhost:5173/` | PASS (Rendered `System Health Check`, `Connected`, `API responded with status "ok".`, `GET /api/health/` HTTP 200, "Recheck connection" re-fetched HTTP 200, 0 console errors) |

## Decisions / open issues
- Local SQLite and session auth chosen for time budget. Full exam rubric and deployment requirements not supplied. Confirm if they affect scope.
- `create-vite@9.4.0` defaulted to `oxlint`; replaced `oxlint` with ESLint (`eslint@10.17.0` + `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh`) per P0 requirement, verified Node `>=22.12.0`/`^22.13.0` engine compatibility against `v22.14.0`.
- `ALLOWED_HOSTS` set to `['127.0.0.1', 'localhost']` and Vite proxy uses `changeOrigin: false` so host/origin remains consistent for upcoming CSRF/session auth phases.
- Note: `frontend/` has `package.json` without `react-router-dom` and `sass` yet; those belong to later frontend phases (P4+) and were intentionally omitted in P0.

## Next action
Await user review and explicit approval to begin **P1 — Data and admin** (create `accounts`/`tickets` or domain models `Category` & `Ticket`, migrations, Django admin registration, `Staff` group, and idempotent `seed_demo` command).

## Handoff template (append/update after each phase)
- Date / phase / agent: 2026-12-13 / P0 — Bootstrap and baseline / Antigravity
- Scope and changed files: Root `.gitignore`, `README.md`, `PROJECT_STATE.md`, `backend/` (`requirements.txt`, `manage.py`, `config/settings.py`, `config/urls.py`, `config/views.py`, `config/tests.py`, `config/wsgi.py`, `config/asgi.py`), `frontend/` (`package.json`, `package-lock.json`, `vite.config.js`, `eslint.config.js`, `index.html`, `src/main.jsx`, `src/App.jsx`, `src/index.css`).
- Decisions (and user approval if needed): Kept health check in `backend/config/` for P0 to avoid premature `accounts`/`tickets` app scaffolding; replaced `create-vite` default `oxlint` with ESLint; kept `react-router-dom` and `sass` out of P0 until P4.
- Commands and actual results: All backend (`check`, `migrate`, `test`, `makemigrations --check --dry-run`), frontend (`npm run lint`, `npm run build`), HTTP (`127.0.0.1:8000/api/health/`, `localhost:5173/api/health/`), and browser checks passed (see Verification log).
- Manual checks not performed: Visual error-state check with backend stopped was not manually toggled in the browser (can be tested manually by stopping Django and clicking "Recheck connection").
- Known issues / blockers: None for P0. Git repository is initialized without commits per user instructions.
- Next action (await user approval): Wait for user approval to start P1 (Data and admin).
