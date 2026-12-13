# CampusFix — Project state

## Current status
- Phase: P6 — Evidence and attachments
- Status: IMPLEMENTED_PENDING_REVIEW; frontend checks pass, Django/browser verification blocked in this shell
- Last verified: 2026-12-14. P6 frontend lint/build passed, including the ticket-operation progress UX follow-up. P6 backend checks and tests could not launch because this environment cannot access the interpreter referenced by backend/.venv.
- Workspace: C:\Users\Alik\Desktop\ExamProject (existing work preserved; P6 changes are uncommitted).
- Planned budget: 600 minutes.

## Phase tracker
| Phase | Status | Evidence |
|---|---|---|
| P0 Bootstrap | PASS | Committed at `62b6785`. Django checks/tests/migrations, frontend lint/build, direct + proxied `/api/health/`, and browser check passed. |
| P1 Data and admin | PASS | Committed at `f9a4127`. `tickets` app, models, migrations, admin, `seed_demo`, 12 tests, ORM inspection, and `/api/health/` passed. |
| P2 Auth | PASS | Committed at `67804d1`. `accounts` app, session/CSRF config, `/api/auth/*`, `permissions.py`, 23 tests, real HTTP proxy/cookie/CSRF flow, and frontend lint/build passed. |
| P3 Ticket API and stats | PASS | `tickets` serializers, `/api/categories/`, `/api/tickets/`, `/api/tickets/{id}/status/`, `/api/stats/`, 32 tests, full HTTP lifecycle via Vite proxy, and frontend lint/build passed on 2026-12-13. |
| P4 React shell and auth | IMPLEMENTED; VERIFICATION_BLOCKED | Frontend lint and build pass. Django/browser verification unavailable; details below. |
| P5 Ticket workflow | IMPLEMENTED; VERIFICATION_BLOCKED | Frontend lint/build pass. Django runtime and interactive browser verification unavailable; see P5 log below. |
| P6 UX | NOT_STARTED | — |
| P7 Regression | NOT_STARTED | — |
| P8 Documentation | NOT_STARTED | — |
| P9 Reserve | NOT_STARTED | — |

## Phase tracker v2 (2026-12-14)
| Phase | Status | Evidence / mapping |
|---|---|---|
| P0 Bootstrap | PASS | Retained from v1. |
| P1 Data and admin | PASS | Retained from v1. |
| P2 Auth | PASS | Retained from v1. |
| P3 Ticket API and stats | PASS | Retained from v1. |
| P4 React shell and auth | IMPLEMENTED_PENDING_REVIEW | Frontend checks pass; real browser/backend verification remains outstanding. |
| P5 Vertical ticket workflow | IMPLEMENTED_PENDING_REVIEW | Frontend lint/build pass; backend tests and browser lifecycle remain blocked. |
| P6 Evidence and attachments | IMPLEMENTED_PENDING_REVIEW | Additive Attachment migration, sanitized private image API, gallery/upload UI, accessible ticket-operation progress stages, and automated tests added. Frontend lint/build pass; backend checks/tests and browser gate remain outstanding. |
| P7 Collaboration, assignment, activity | NOT_STARTED | New v2 phase. |
| P8 Premium UX, Kanban, analytics | NOT_STARTED | Maps to v1 P6 UX; no P8 work started. |
| P9 Profile and avatars | NOT_STARTED | New v2 phase. |
| P10 Google login | NOT_STARTED | New v2 phase. |
| P11 In-app and Telegram notifications | NOT_STARTED | New v2 phase. |
| P12 Telegram login | NOT_STARTED | New v2 phase. |
| P13 Security, tests, documentation | NOT_STARTED | Maps to v1 P7 regression and P8 documentation; P5 blockers are recorded locally for follow-up. |
| P14 Reserve/final demo | NOT_STARTED | Maps to v1 P9 reserve. |

### v1 to v2 phase mapping
- v1 P0–P5 map directly to v2 P0–P5.
- v1 P6 UX maps to v2 P8 Premium UX, Kanban, analytics.
- v1 P7 regression and P8 documentation map to v2 P13 Security, tests, documentation.
- v1 P9 reserve maps to v2 P14 Reserve/final demo.
- v2 P6, P7, P9–P12 are added phases and remain untouched.

## Environment and commands
- OS: Windows
- Verified runtimes: Python `3.12.10`, Node.js `v22.14.0`, npm `11.3.0`, Git `2.48.1.windows.1`.
- Backend (`backend/.venv`, port `8000`):
  - Pinned in `backend/requirements.txt`: `Django==5.2.20`, `djangorestframework==3.18.3`, `asgiref==3.13.0`, `sqlparse==0.6.1`, `tzdata==2026.6`.
  - Phase 6 adds pinned `Pillow==13.0.0`; it has not been installed or exercised in this shell.
  - Start command: `cd backend; .\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000`
  - Seed command: `cd backend; .\.venv\Scripts\python.exe manage.py seed_demo`
  - Demo usernames in local `db.sqlite3` (passwords never stored in repo): `reporter1`, `reporter2` (`is_staff=False`), `tech1` (`Staff` group, `is_staff=False`).
- Frontend (`frontend/`, port `5173` strict):
  - Installed (`frontend/package.json` + `frontend/package-lock.json`): `react@19.3.1`, `react-dom@19.3.1`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`, `eslint@10.17.0`, `@eslint/js@10.0.1`, `eslint-plugin-react-hooks@7.1.1`, `eslint-plugin-react-refresh@0.5.8`, `globals@17.15.0`.
  - Start command: `cd frontend; npm run dev`

## Latest changes
- Resumed the inherited Phase 4 implementation without replacing its design or architecture. Fixed the AuthContext session initialization call to satisfy react-hooks/set-state-in-effect by deferring async session sync to a microtask.
- P4 code present: React Router guest/protected routes, session restoration through /api/auth/me/, CSRF-aware relative /api/ fetch client, login/register forms, logout, role-aware navigation, responsive SCSS shell, and live role-scoped /api/stats/ cards.
- P5 adds ticket/category API wrappers, role-scoped filtered lists, technician All tickets/My tickets scopes, reusable create/edit form, detail/actions view, deletion confirmation, sequential technician transitions and live dashboard recent-ticket rows. Successful mutations refresh stats and recent tickets on re-entry. Backend PATCH/DELETE now use conditional current-OPEN writes to prevent a stale owner action racing a technician transition; two regression tests were added but could not run here.
- P6 adds an Attachment model and additive migration; private local storage with no public URL; Pillow validation, bounded re-encoding, metadata removal and random names; permission-scoped list/upload/content/delete endpoints; failure and after-commit cleanup; multipart support in the existing CSRF client; drag/drop previews, gallery/lightbox, role-aware controls, and retry that does not recreate tickets. No P7 work was started.
- P6 UX follow-up adds reusable accessible progress bars and operation status in ticket creation and attachment uploads: indeterminate while each server request is pending, determinate only by successful attachment count, actionable per-file retry errors, a completion confirmation before navigation, and reduced-motion support inherited from the existing global preference rule. No backend/auth/API behavior changed.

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
Run the blocked Django checks and browser ticket lifecycle using the existing Python 3.12.10 environment in the user's VS Code terminal. Stop at Phase 5 and wait for approval before Phase 6.

## Handoff template (append/update after each phase)
- Date / phase / agent: 2026-12-13 / P3 — Ticket API and statistics / Antigravity
- Scope and changed files: `README.md`, `PROJECT_STATE.md`, `backend/accounts/permissions.py`, `backend/config/urls.py`, `backend/tickets/serializers.py`, `backend/tickets/views.py`, `backend/tickets/urls.py`, `backend/tickets/test_api.py`.
- Decisions (and user approval if needed): Separate read/write serializers with explicit field allowlists and raw type checks; `http_method_names` omitting `PUT`; compare-and-set atomic update for SQLite concurrency safety; `IsTechnicianObjectPermission` preserving 404 on hidden tickets.
- Commands and actual results: `manage.py check` OK, `manage.py test -v 2` 32/32 OK, `makemigrations --check --dry-run` No changes detected, `npm run lint` & `npm run build` OK, live HTTP Vite proxy ticket lifecycle OK.
- Manual checks not performed: Browser UI integration (frontend ticket/auth UI belongs to Phase 4 and Phase 5).
- Known issues / blockers: None for P3. Changes are uncommitted pending user review.
- Next action: P4 browser verification was outstanding when the user explicitly authorized P5; complete the P5 checks below before proceeding to Phase 6.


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
- Handoff note: P4 backend/browser checks remained blocked here; the user subsequently explicitly authorized Phase 5 while preserving that limitation.

## P5 verification (2026-12-14)
| Check | Result |
|---|---|
| `frontend`: `npm run lint` | PASS, ESLint completed without errors or warnings. |
| `frontend`: `npm run build` | PASS, Vite 8.4.2 production build (2248 modules). |
| Django `manage.py check`, migration check, existing + new tests | BLOCKED / NOT RUN: `.venv` targets `C:\Users\Alik\AppData\Local\Microsoft\WindowsApps\PythonSoftwareFoundation.Python.3.12_qbz5n2kfra8p0\python.exe`, which this process cannot access. No interpreter/environment changes were made. |
| Browser end-to-end lifecycle | NOT RUN: CUA connection expired before a browser session could be opened; no live ticket/session/CSRF flow is claimed. |

## Phase 5 handoff
- Files: frontend `src/api/tickets.js`, `src/components/TicketTable.jsx`, `src/pages/{TicketsPage,TicketFormPage,TicketDetailsPage,DashboardPage}.jsx`, `src/utils/ticketPresentation.js`, routes/styles; backend `tickets/views.py` plus two stale-write regression cases in `tickets/test_api.py`; README and PROJECT_STATE.
- README contains exact backend commands and manual reporter/technician lifecycle checks. Run them from the existing working VS Code Python terminal; do not recreate `.venv`.
- Next action: complete blocked backend/browser verification and stop; do not begin Phase 6 before approval.

## P6 verification (2026-12-14)
| Check | Result |
|---|---|
| Pre-P6 Django system check | USER-CONFIRMED PASS; independently run by the user before this phase, not run here. |
| Pre-P6 migration consistency | USER-CONFIRMED PASS; P6 migration has not yet been checked by Django. |
| Pre-P6 backend suite | USER-CONFIRMED PASS, 34/34; baseline before P6 and excludes new tests. |
| `frontend`: `npm.cmd run lint` | PASS, ESLint completed without errors or warnings. |
| `frontend`: `npm.cmd run build` | PASS, Vite 8.4.2; 2250 modules transformed. |
| Django `manage.py check`, migration consistency, backend suite including P6 tests | BLOCKED / NOT RUN: `.venv` launcher reports no Python at the Microsoft Store executable recorded in `pyvenv.cfg`; `py` is also unavailable. No environment recreation or dependency installation was attempted. |
| Browser lifecycle, session/CSRF, role permissions, persistence after restart, responsive layout | NOT RUN; manual steps are in README. |
| `git diff --check` | PASS, no whitespace errors. |
| P6 UX follow-up: `npm.cmd run lint`, `npm.cmd run build` | PASS, ESLint clean; Vite 8.4.2 production build transformed 2252 modules. |

## Phase 6 handoff
- Backend adds `Attachment`, migration `0003_attachment`, a private storage backend, Pillow image sanitizer, scoped API endpoints, post-commit file cleanup and automated tests. Frontend adds FormData support to the shared CSRF client, upload methods, dropzone/previews, gallery/lightbox, role-aware controls and create-ticket upload retry. README documents limits, endpoints, migration backup and browser steps.
- Migration `0003_attachment` only creates a table referencing existing tickets/users. It was not applied to the retained development database. Stop Django and back up SQLite/private media before applying it.
- Tests added for re-encoding/EXIF removal, spoofed/oversize/animated/dimension rejection, five-image limit, visibility, content headers, deletion cleanup, unresolved technician uploads, resolved denial and multipart CSRF. They are NOT RUN in this shell.
- User-confirmed baseline: Django check PASS, migration consistency PASS, backend tests 34/34 before P6. These results do not verify the new migration or tests.
- Next action in the working PowerShell environment: from backend, install Pillow==13.0.0 into the existing environment, then run .\.venv\Scripts\python.exe manage.py check, .\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run, and .\.venv\Scripts\python.exe manage.py test. Apply manage.py migrate only after stopping Django and backing up the SQLite DB and private media. Then follow README browser steps. Stop at P6 pending review.

### P6 animated-image validation follow-up (2026-12-14)
- User-reported suite result before this fix: 39/40; the animation test received HTTP 201.
- Root cause: the test built lossy WebP frames with pixel values `(0, 0, 0)` and `(1, 0, 0)` and never checked the encoded fixture. The reported HTTP 201 proves Pillow's `n_frames` check saw this posted file as one frame; the fixture did not establish that its bytes were animated. The sanitizer's existing frame check ran before `load()`, orientation handling, or re-encoding, so that request did not demonstrate acceptance of a genuine multi-frame image.
- Fix: use contrasting red/blue frames with lossless WebP encoding and explicit duration/loop, then assert Pillow reports `is_animated` and `n_frames > 1` before posting it. Backend validation now rejects either Pillow's `is_animated` flag or any frame count other than one, still before decoding/conversion.
- Verification: the targeted test was attempted after the fix but NOT RUN because this shell still cannot launch the Python executable referenced by the existing `.venv` (`No Python at ... WindowsApps ... python.exe`). The user-reported 39/40 is recorded as pre-fix evidence; the fixed test is not marked PASS until run in the working Python terminal.
