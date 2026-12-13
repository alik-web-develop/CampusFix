# CampusFix — Project state

## Current status
- Phase: P2 — Auth and authorization foundation
- Status: PASS
- Last verified: 2026-12-13 (all P2 backend checks, 23 unit/integration tests, migration consistency check, real HTTP cookie/CSRF/proxy flow, and frontend lint/build passed).
- Workspace expected: `C:\Users\Alik\Desktop\ExamProject` (Git checkpoint `f9a4127`; P2 changes uncommitted awaiting review).
- Planned budget: 600 minutes.

## Phase tracker
| Phase | Status | Evidence |
|---|---|---|
| P0 Bootstrap | PASS | Committed at `62b6785`. Django checks/tests/migrations, frontend lint/build, direct + proxied `/api/health/`, and browser check passed. |
| P1 Data and admin | PASS | Committed at `f9a4127`. `tickets` app, models, migrations, admin, `seed_demo`, 12 tests, ORM inspection, and `/api/health/` passed. |
| P2 Auth | PASS | `accounts` app, session/CSRF config, `/api/auth/{csrf,register,login,logout,me}/`, `permissions.py`, 23 tests, real HTTP proxy/cookie/CSRF flow, and frontend lint/build passed on 2026-12-13. |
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
  - Seed command: `cd backend; .\.venv\Scripts\python.exe manage.py seed_demo` (or `--noinput` with `CAMPUSFIX_DEMO_REPORTER_PASSWORD` and `CAMPUSFIX_DEMO_TECH_PASSWORD`).
  - Demo usernames in local `db.sqlite3` (passwords never stored in repo): `reporter1`, `reporter2` (ordinary users, `is_staff=False`), `tech1` (member of `Staff` group, `is_staff=False`).
- Frontend (`frontend/`, port `5173` strict):
  - Installed (`frontend/package.json` + `frontend/package-lock.json`): `react@19.3.1`, `react-dom@19.3.1`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`, `eslint@10.17.0`, `@eslint/js@10.0.1`, `eslint-plugin-react-hooks@7.1.1`, `eslint-plugin-react-refresh@0.5.8`, `globals@17.15.0`.
  - Start command: `cd frontend; npm run dev`

## Latest changes
- Created `backend/accounts/` app (using built-in `User`, no custom user model or extra migrations) and registered `'accounts'` in `backend/config/settings.py`.
- Configured explicit local session/CSRF settings in `backend/config/settings.py`: `SESSION_COOKIE_HTTPONLY = True`, `SESSION_COOKIE_SAMESITE = 'Lax'`, `CSRF_COOKIE_HTTPONLY = False`, `CSRF_COOKIE_SAMESITE = 'Lax'`, `CSRF_TRUSTED_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173']`.
- Implemented centralized role resolution and ticket visibility/action helpers in `backend/accounts/permissions.py`:
  - `is_technician(user)` checks `user.is_authenticated and user.is_active` and `Staff` group membership (`is_staff` and `is_superuser` alone do not grant technician access).
  - `get_user_role(user)`, `get_visible_tickets_queryset(user, queryset=None)`, `can_view_ticket`, `can_edit_or_delete_ticket`, `can_update_ticket_status`, and DRF `IsTechnician`.
- Implemented `serialize_user`, `validate_registration_payload`, and `validate_login_payload` in `backend/accounts/serializers.py` (using `UnicodeUsernameValidator`, `validate_email`, `validate_password`, and strict allowed-field checks to reject role escalation fields).
- Implemented auth endpoints in `backend/accounts/views.py`, `backend/accounts/urls.py`, and `backend/config/urls.py`:
  - `GET /api/auth/csrf/` (public, `@ensure_csrf_cookie`, `@never_cache`)
  - `POST /api/auth/register/` (native Django CSRF-protected JSON view, `@never_cache`, returns `201` without auto-login)
  - `POST /api/auth/login/` (native Django CSRF-protected JSON view, `@never_cache`, `authenticate()` + `login()`, rotates session & CSRF token, generic `400` for invalid/inactive)
  - `POST /api/auth/logout/` (native Django CSRF-protected view, `@never_cache`, returns `401` JSON if unauthenticated, `204` empty body on logout)
  - `GET /api/auth/me/` (DRF `@api_view(['GET'])` + `IsAuthenticated` + `@never_cache`, returns `200` `{id, username, email, role}` or `403` JSON when unauthenticated)
- Added 11 auth/CSRF/authorization tests in `backend/accounts/tests.py` (total suite: 23 tests).
- Updated `README.md` with auth contracts, role rules, and CSRF/session workflow.

## Verification log
| Date / phase | Command or manual check | Result / evidence |
|---|---|---|
| 2026-12-13 / P0 | Baseline P0 suite | PASS (commit `62b6785`) |
| 2026-12-13 / P1 | Baseline P1 suite | PASS (commit `f9a4127`) |
| 2026-12-13 / P2 | `backend\.venv\Scripts\python.exe manage.py check` | PASS (`System check identified no issues (0 silenced).`) |
| 2026-12-13 / P2 | `backend\.venv\Scripts\python.exe manage.py test -v 2` | PASS (`Ran 23 tests in 27.532s — OK`: 1 `config`, 11 `tickets`, 11 `accounts`) |
| 2026-12-13 / P2 | `backend\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run` | PASS (`No changes detected`) |
| 2026-12-13 / P2 | `npm run lint` & `npm run build` (in `frontend/`) | PASS (ESLint 0 errors/warnings; `vite build` 95ms) |
| 2026-12-13 / P2 | Real HTTP auth/CSRF/cookie flow via `http://localhost:5173/api/...` (Vite proxy) & `http://127.0.0.1:8000/api/health/` using disposable user | PASS (health 200; csrf 200; unauthenticated/no-CSRF POSTs rejected 403; register 201 w/o login; login 200 + `sessionid` + rotated `csrftoken`; me 200; logout 204; post-logout me 403; disposable user deleted) |

## Decisions / open issues
- **Phase 3 reminder (CRITICAL):** DRF `ModelSerializer` does **not** automatically call `Model.clean()`. In Phase 3, ticket serializers must explicitly trim text fields, reject blank/whitespace-only inputs, enforce protected fields, and validate transitions in serializer validation (or explicitly invoke `full_clean()` / shared validation helpers).
- Native Django function views (`register_view`, `login_view`, `logout_view`) were chosen over DRF `APIView` for auth writes because DRF `APIView` wraps views in `@csrf_exempt` and `SessionAuthentication.enforce_csrf()` only runs for authenticated users, which would leave anonymous login/register unprotected against login CSRF.
- Unauthenticated `GET /api/auth/me/` returns DRF-standard `403` JSON (`Authentication credentials were not provided.`), whereas unauthenticated `POST /api/auth/logout/` returns `401` JSON; both match the `MASTER_PLAN.md` contract and avoid HTML login redirects.
- Note: A pre-existing Vite dev process (PID 20872) was already running on port 5173 during HTTP proxy verification and was left undisturbed; the temporary Django verification process was stopped cleanly afterward.

## Next action
Await user review and explicit approval to begin **P3 — Ticket API and statistics** (`/api/categories/`, `/api/tickets/`, `/api/tickets/{id}/`, `/api/tickets/{id}/status/`, `/api/stats/`, serializers with explicit validation, and access/transition tests).

## Handoff template (append/update after each phase)
- Date / phase / agent: 2026-12-13 / P2 — Auth and authorization foundation / Antigravity
- Scope and changed files: `README.md`, `PROJECT_STATE.md`, `backend/config/settings.py`, `backend/config/urls.py`, `backend/accounts/` (`__init__.py`, `admin.py`, `apps.py`, `models.py`, `permissions.py`, `serializers.py`, `urls.py`, `views.py`, `tests.py`, `migrations/__init__.py`).
- Decisions (and user approval if needed): Used native Django CSRF-protected views for `csrf`/`register`/`login`/`logout` and DRF `IsAuthenticated` for `me`; explicit `CSRF_TRUSTED_ORIGINS` for `localhost:5173` and `127.0.0.1:5173`; centralized `permissions.py` helpers decoupled from `is_staff`/`is_superuser`.
- Commands and actual results: `manage.py check` OK, `manage.py test -v 2` 23/23 OK, `makemigrations --check --dry-run` No changes detected, `npm run lint` & `npm run build` OK, live HTTP + Vite proxy cookie/CSRF/session rotation verification OK.
- Manual checks not performed: Interactive browser DevTools login/logout test (frontend auth UI is Phase 4).
- Known issues / blockers: None for P2. Changes are uncommitted pending user review.
- Next action (await user approval): Wait for user approval to start P3 (Ticket API and statistics).
