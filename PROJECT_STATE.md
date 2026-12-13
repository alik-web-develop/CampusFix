# CampusFix — Project state

## Current status
- Phase: P4 — React shell and real authentication
- Status: IMPLEMENTED; verification partially blocked
- Last verified: 2026-12-13. Frontend lint and production build pass; Django checks and live browser auth verification could not run in this environment.
- Workspace: C:\Users\Alik\Desktop\ExamProject (last committed checkpoint cc59262; inherited P4 changes remain uncommitted).
- Planned budget: 600 minutes.

## Phase tracker
| Phase | Status | Evidence |
|---|---|---|
| P0 Bootstrap | PASS | Committed at `62b6785`. Django checks/tests/migrations, frontend lint/build, direct + proxied `/api/health/`, and browser check passed. |
| P1 Data and admin | PASS | Committed at `f9a4127`. `tickets` app, models, migrations, admin, `seed_demo`, 12 tests, ORM inspection, and `/api/health/` passed. |
| P2 Auth | PASS | Committed at `67804d1`. `accounts` app, session/CSRF config, `/api/auth/*`, `permissions.py`, 23 tests, real HTTP proxy/cookie/CSRF flow, and frontend lint/build passed. |
| P3 Ticket API and stats | PASS | `tickets` serializers, `/api/categories/`, `/api/tickets/`, `/api/tickets/{id}/status/`, `/api/stats/`, 32 tests, full HTTP lifecycle via Vite proxy, and frontend lint/build passed on 2026-12-13. |
| P4 React shell and auth | IMPLEMENTED; VERIFICATION_BLOCKED | Frontend lint and build pass. Django/browser verification unavailable; details below. |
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
  - Seed command: `cd backend; .\.venv\Scripts\python.exe manage.py seed_demo`
  - Demo usernames in local `db.sqlite3` (passwords never stored in repo): `reporter1`, `reporter2` (`is_staff=False`), `tech1` (`Staff` group, `is_staff=False`).
- Frontend (`frontend/`, port `5173` strict):
  - Installed (`frontend/package.json` + `frontend/package-lock.json`): `react@19.3.1`, `react-dom@19.3.1`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`, `eslint@10.17.0`, `@eslint/js@10.0.1`, `eslint-plugin-react-hooks@7.1.1`, `eslint-plugin-react-refresh@0.5.8`, `globals@17.15.0`.
  - Start command: `cd frontend; npm run dev`

## Latest changes
- Resumed the inherited Phase 4 implementation without replacing its design or architecture. Fixed the AuthContext session initialization call to satisfy react-hooks/set-state-in-effect by deferring async session sync to a microtask.
- P4 code present: React Router guest/protected routes, session restoration through /api/auth/me/, CSRF-aware relative /api/ fetch client, login/register forms, logout, role-aware navigation, responsive SCSS shell, and live role-scoped /api/stats/ dashboard cards. Ticket route screens and recent-ticket list remain Phase 5 placeholders.

## Verification log
| Date / phase | Command or manual check | Result / evidence |
|---|---|---|
| 2026-12-13 / P0–P2 | Baselines P0 (`62b6785`), P1 (`f9a4127`), P2 (`67804d1`) | PASS |
| 2026-12-13 / P3 | `backend\.venv\Scripts\python.exe manage.py check` | PASS (`System check identified no issues (0 silenced).`) |
| 2026-12-13 / P3 | `backend\.venv\Scripts\python.exe manage.py test -v 2` | PASS (`Ran 32 tests in 56.035s — OK`: 1 `config`, 11 `tickets.tests`, 11 `accounts.tests`, 9 `tickets.test_api`) |
| 2026-12-13 / P3 | `backend\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run` | PASS (`No changes detected`) |
| 2026-12-13 / P3 | `npm run lint` & `npm run build` (in `frontend/`) | PASS (ESLint 0 errors/warnings; `vite build` 97ms) |
| 2026-12-13 / P3 | Live HTTP ticket lifecycle via Vite proxy (`http://localhost:5173/api/...`) with disposable Rep A, Rep B, Tech | PASS (direct/proxied health 200; register 201; login 200; categories 200; no-CSRF POST 403; Rep A create 201; Rep B isolation 404; Rep A edit OPEN 200; Tech search + OPEN->IN_PROGRESS(HIGH)->RESOLVED 200; Rep A sees RESOLVED 200 & edit/delete 403; scoped stats Rep A & Tech; create/delete OPEN 201->204; logout 204; disposable rows cleaned) |

## Decisions / open issues
- **Concurrent status transitions on SQLite**: `select_for_update()` does not provide row-level locks in SQLite; instead, `TicketViewSet.status` executes an atomic `Ticket.objects.filter(pk=..., status=current_status).update(..., updated_at=timezone.now())` inside `transaction.atomic()` and rejects stale concurrent updates (`updated_rows == 0`) with HTTP `400`.
- **Object-level technician check (`IsTechnicianObjectPermission`)**: runs `get_object()` on the scoped `get_queryset()` first so hidden tickets return `404` even on `/api/tickets/{id}/status/`, while visible tickets return `403` for non-technicians.
- **Required frontend integration rules (Phase 4 & 5)**: React must use relative `/api/` paths, send session cookies, read current `csrftoken` (including rotated token after login), handle `400`/`401`/`403`/`404` and non-JSON CSRF HTML errors safely, submit `category_id`, and never treat UI checks as a security boundary.
- Note: Existing local `db.sqlite3` retained intact (`Users: 4` including existing superuser + 3 demo users, `Categories: 6`, `Tickets: 12`). Pre-existing Vite dev process on port 5173 was left running undisturbed; temporary Django server was stopped cleanly.

## Next action
Restore the missing Python 3.12 interpreter referenced by backend/.venv, then run the blocked Django checks and browser auth smoke test. Stop at Phase 4 and wait for approval before Phase 5.

## Handoff template (append/update after each phase)
- Date / phase / agent: 2026-12-13 / P3 — Ticket API and statistics / Antigravity
- Scope and changed files: `README.md`, `PROJECT_STATE.md`, `backend/accounts/permissions.py`, `backend/config/urls.py`, `backend/tickets/serializers.py`, `backend/tickets/views.py`, `backend/tickets/urls.py`, `backend/tickets/test_api.py`.
- Decisions (and user approval if needed): Separate read/write serializers with explicit field allowlists and raw type checks; `http_method_names` omitting `PUT`; compare-and-set atomic update for SQLite concurrency safety; `IsTechnicianObjectPermission` preserving 404 on hidden tickets.
- Commands and actual results: `manage.py check` OK, `manage.py test -v 2` 32/32 OK, `makemigrations --check --dry-run` No changes detected, `npm run lint` & `npm run build` OK, live HTTP Vite proxy ticket lifecycle OK.
- Manual checks not performed: Browser UI integration (frontend ticket/auth UI belongs to Phase 4 and Phase 5).
- Known issues / blockers: None for P3. Changes are uncommitted pending user review.
- Next action: restore the missing Python 3.12 interpreter and finish blocked Phase 4 verification; wait for approval before Phase 5.


## P4 verification (2026-12-13)
| Check | Result |
|---|---|
| frontend: npm run lint | PASS, no ESLint errors or warnings after AuthContext fix. |
| frontend: npm run build | PASS, Vite 8.4.2 production build (2243 modules). |
| Django manage.py check and makemigrations --check --dry-run | BLOCKED: .venv launcher targets missing C:\Users\Alik\AppData\Local\Microsoft\WindowsApps\PythonSoftwareFoundation.Python.3.12_qbz5n2kfra8p0\python.exe; where.exe python found no executable. |
| Backend test suite | NOT RUN for the same unavailable interpreter. Prior P3 record reports 32 passing tests; that is not a P4 verification. |
| Browser registration/login/session refresh/logout/role/responsive checks | NOT RUN: computer-use browser kernel failed to initialize (kernel.js missing). No browser test is claimed. |

## Phase 4 handoff
- Manual browser steps: start Django at 127.0.0.1:8000 and Vite at localhost:5173; register a new user and verify it lands on login; sign in and confirm reporter role/dashboard stats; refresh and confirm the protected dashboard remains; sign out and confirm /dashboard redirects to /login; verify invalid credentials and duplicate registration display errors; sign in as seeded tech1 and confirm technician label and all-campus stats; inspect layouts at 390px and desktop width.
- Backend commands after restoring Python 3.12.10: from backend, run ..\.venv\Scripts\python.exe manage.py check, ..\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run, and ..\.venv\Scripts\python.exe manage.py test.
- Next action: restore the missing interpreter and perform the blocked checks; do not begin Phase 5 until approved.
