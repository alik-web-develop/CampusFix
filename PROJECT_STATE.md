# CampusFix — Project state

## Current status
- Phase: P8 — Premium UI & Analytics
- Status: IMPLEMENTED_PENDING_REVIEW; frontend lint/build pass, Django checks and tests blocked in this shell
- Last verified: 2026-12-14. P8 frontend lint and production build pass after the layout and dashboard redesign. No backend contracts or files were changed for P8. Browser visual review remains outstanding. P6 completion and successful suite are user-reported.
- Workspace: C:\Users\Alik\Desktop\ExamProject (existing work preserved; changes are uncommitted).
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
| P6 Evidence and attachments | PASS (USER-REPORTED) | User reports Phase 6 complete, image uploads/progress work, animated-image rejection fix is in place, and the test suite now returns OK. No local rerun is claimed here. |
| P7 Collaboration, assignment, activity | IMPLEMENTED_PENDING_REVIEW | Additive models/migration, scoped API, atomic activity events (including attachments), Admin, frontend conversation/assignment/timeline, and regression/security tests added. Frontend checks pass; backend Python is unavailable to this shell. |
| P8 Premium UX, Kanban, analytics | IMPLEMENTED_PENDING_REVIEW | Wider application shell, refreshed design tokens and shared component styling, responsive dashboard analytics from scoped existing ticket/stat/activity APIs, redesigned ticket list/detail/form. Frontend lint/build pass; browser review remains. No backend API changes. |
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
- v2 P6 and P7 are added phases and are now recorded in the tracker; P9–P12 remain untouched.

## Environment and commands
- OS: Windows
- Verified runtimes: Python `3.12.10`, Node.js `v22.14.0`, npm `11.3.0`, Git `2.48.1.windows.1`.
- Backend (`backend/.venv`, port `8000`):
  - Pinned in `backend/requirements.txt`: `Django==5.2.20`, `djangorestframework==3.18.3`, `asgiref==3.13.0`, `sqlparse==0.6.1`, `tzdata==2026.6`.
  - Phase 6 adds pinned `Pillow==13.0.0`; P6 user-reported completion covers image upload and the current backend suite, while this shell did not independently rerun it.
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
- P6 adds an Attachment model and additive migration; private local storage with no public URL; Pillow validation, bounded re-encoding, metadata removal and random names; permission-scoped list/upload/content/delete endpoints; failure and after-commit cleanup; multipart support in the existing CSRF client; drag/drop previews, gallery/lightbox, role-aware controls, and retry that does not recreate tickets. P6 is now complete per latest user-reported verification.
- P6 UX follow-up adds reusable accessible progress bars and operation status in ticket creation and attachment uploads: indeterminate while each server request is pending, determinate only by successful attachment count, actionable per-file retry errors, a completion confirmation before navigation, and reduced-motion support inherited from the existing global preference rule. No backend/auth/API behavior changed.
- P7 adds nullable ticket assignee/resolved_at fields and comment/activity tables without data backfill; technician-only assignment/list/filter endpoints; scoped comment and read-only activity APIs; atomic server events for ticket creation/edit/status/priority/assignment/comment/attachment changes; immutable Admin history; a reporter/technician conversation UI, technician selector, resolution metadata, and activity timeline. New regression/security tests cover role/scoped access, mass assignment, validation, missing historical values, resolved-ticket restrictions, CSRF, and attachment activity.
- Pre-P8 reliability follow-up adds browser-side JPEG/PNG/WebP signature, animation, decode, dimension and size checks; oversized static images are resized/compressed to the P6 5 MiB, 4096 px and 16 MP limits while retaining aspect ratio/orientation and PNG transparency where supported. Files already within the optimization threshold are retained unchanged. Failed files show per-file errors and can be removed/replaced; upload progress returns to an inactive state after failure.
- Ticket creation drafts store fields, File/Blob objects, per-upload state, request key and any created ticket ID in IndexedDB, keyed by authenticated user ID. Refresh recovery reconciles upload IDs against the server before retry. Additive nullable idempotency keys on tickets and attachments prevent duplicate creation/upload when a response is lost; existing calls without a key remain supported. No credentials or CSRF values are stored.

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
Review Phase 8 in the running application at desktop and ~390px widths, verify real reporter and technician dashboard/list/detail/form flows, then stop for user review. P9 remains NOT_STARTED.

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
| 2026-12-14 / P6 follow-up | USER-REPORTED: P6 complete, uploads/progress work, animated-image validation fix present, and backend suite returns OK. Exact command/count not provided; not rerun here. |
| 2026-12-14 / P7 `npm.cmd run lint` | PASS, ESLint clean. |
| 2026-12-14 / P7 `npm.cmd run build` | PASS, Vite 8.4.2 production build; 2253 modules transformed. |
| 2026-12-14 / P7 `backend\.venv\Scripts\python.exe manage.py check` | BLOCKED / NOT RUN: launcher reports no Python at Microsoft Store executable recorded in `pyvenv.cfg`. |
| 2026-12-14 / P7 migration consistency and backend suite | BLOCKED / NOT RUN for the same launcher failure; no P7 backend result is claimed. |
| 2026-12-14 / P7 browser lifecycle | NOT RUN in this shell. |
| 2026-12-14 / P7 `git diff --check` | PASS, no whitespace errors; Git only reported line-ending normalization notices. |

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

## Phase 7 handoff (2026-12-14)
- Current phase is P7; this section supersedes earlier “stop at P5/P6” handoff notes above. P6 status is PASS based on the latest user report only: upload/progress works, animation fix is present, and the test suite returns OK. Exact user-run command/count was not provided, and this shell did not rerun P6.
- Backend adds `Ticket.assignee`, nullable `resolved_at`, `Comment`, and `TicketActivity` in additive migration `0004_collaboration_activity.py`; there is no historical timestamp or activity backfill. APIs expose technician lookup, unresolved assignment/reassignment/unassignment, technician `assigned=me` filtering, scoped comment GET/POST, and scoped read-only activity GET. No generic ticket update field grants assignment.
- Ticket mutations and their activity writes share a transaction. Ticket create/edit/status/priority/assignment/comment and attachment upload/removal are recorded. Comment text is stored only in the comment row; activity details contain the comment ID, not body content. Activity/comment Admin pages are read-only.
- Frontend adds technician-only My Assignments navigation, server-backed comment history/composer, active Staff assignment selector, timestamped activity timeline with event icons, and `resolved_at` display that preserves unknown historical times as unknown. Existing attachment and upload progress components remain in place.
- Changed P7 files: backend `tickets/models.py`, `serializers.py`, `views.py`, `attachment_views.py`, `urls.py`, `admin.py`, new `activity_services.py`, `collaboration_serializers.py`, `collaboration_views.py`, migration `0004_collaboration_activity.py`, regression additions in `test_api.py` and `test_attachments.py`, new `test_collaboration.py`; frontend API, `TicketCollaboration.jsx`, ticket list/detail, app navigation, and SCSS; README and this state file.
- Actual checks: frontend `npm.cmd run lint` PASS; `npm.cmd run build` PASS (Vite 8.4.2, 2253 modules). Backend `manage.py check`, `makemigrations --check --dry-run`, and `manage.py test` each attempted and BLOCKED before Django started because `backend/.venv` targets an unavailable WindowsApps Python. No backend P7 tests, migration state, or browser lifecycle is marked passed. `git diff --check` PASS.
- Manual commands: use the exact PowerShell backup and check block in README Phase 7, executed from the backend directory with the existing .venv. Start Django/Vite afterward and follow the P7 browser checks there.
- Next action: verify P7 plus the pre-Phase 8 reliability follow-up using the existing working Python terminal, run migration `0005_upload_idempotency`, and complete the documented browser checks. Phase 8 remains NOT_STARTED.

## Pre-Phase 8 reliability follow-up (2026-12-14)
- Scope: targeted image-upload and ticket-draft reliability only. Phase 8 features were not started; Phase 7 collaboration, assignment and activity components were retained.
- Image handling: new `frontend/src/utils/imageProcessing.js` inspects JPEG/PNG/WebP signatures, rejects animation/corruption/unsupported formats and unsafe decode sizes, and resizes/compresses only static files that exceed server dimensions/pixels or are near the 5 MiB limit. Aspect ratio is retained, browser orientation is normalized, and alpha is preserved using WebP or PNG output. The backend's Pillow validation remains unchanged and authoritative. Dropzone rows show limits, original/optimized sizes, optimization state, actionable errors and remove/replace controls.
- Draft recovery: new `frontend/src/utils/ticketDrafts.js` stores per-user records in IndexedDB. `TicketFormPage.jsx` persists form fields, File/Blob data, upload state, ticket ID and request keys; guards hydration/autosave ordering; reconciles remote attachment `upload_id`s after refresh; and clears the draft on completion or confirmed discard. Draft storage failures pause submission and offer retry. No credentials or CSRF tokens are stored.
- Idempotency: additive nullable fields and constraints are in `backend/tickets/migrations/0005_upload_idempotency.py`. Ticket creation optionally accepts `Idempotency-Key`, scoped to author and matching the normalized payload. Attachment upload optionally accepts the same header, scoped to ticket. Replays return existing objects; conflicting ticket payloads are rejected. Regression cases were added to `test_api.py` and `test_attachments.py`. Existing callers without headers remain supported.
- Changed follow-up files: `frontend/src/utils/imageProcessing.js`, `frontend/src/utils/ticketDrafts.js`, `frontend/src/pages/TicketFormPage.jsx`, `frontend/src/components/attachments/AttachmentDropzone.jsx`, `frontend/src/components/attachments/AttachmentGallery.jsx`, `frontend/src/api/client.js`, `frontend/src/api/tickets.js`, `frontend/src/styles/_components.scss`, `backend/tickets/models.py`, `serializers.py`, `views.py`, `attachment_views.py`, `attachment_serializers.py`, `test_api.py`, `test_attachments.py`, new migration `0005_upload_idempotency.py`, README and PROJECT_STATE. These overlap previously uncommitted P7 files; no inherited changes were discarded.
- Verification: frontend `npm.cmd run lint` PASS and `npm.cmd run build` PASS (see final command output for exact result). Backend `manage.py check`, `makemigrations --check --dry-run`, and `manage.py test` were attempted but BLOCKED before Django execution because the existing `.venv` references an unavailable WindowsApps Python executable. The already-running local service was reachable, but no authenticated browser/file-upload flow was performed. Image edge cases, F5 restore, account isolation, partial recovery, cleanup and duplicate prevention therefore remain manual verification items; exact steps are in README. No result is marked passed without execution.
- Data/migration: no database reset, migration apply, dependency install, or existing data change was performed. Before applying `0005`, back up the existing SQLite database and private media folder with Django stopped, then run migrations and the full checks in the existing Python 3.12.10 environment.

## Phase 8 — Premium UI & Analytics (2026-12-14)
- Scope: visual redesign and client-side visual analytics only. Phase 8 analytics use existing role-scoped `/api/stats/`, `/api/tickets/`, and per-ticket activity APIs. Backend contracts, auth, CSRF, ticket permissions, attachments, collaboration, activity storage, and draft recovery were not changed. No new package was installed. Optional Kanban was deferred to keep the primary list clear and stable.
- Layout/design: expanded the desktop content area to 1600px, adjusted the sidebar/header and spacing, and replaced the bright indigo look with a restrained slate accent and quieter surfaces. Unified interactive heights, focus treatment, card/table hierarchy, badge colors, and empty states. The form now has a clearer intro, paired location/category fields, and a distinct evidence area while preserving draft/progress/error behavior.
- Dashboard: retained the four real statistics and added an accessible status distribution bar, category counts derived from visible ticket rows, technician unresolved assignment queue, recent ticket list, and a recent activity feed assembled from the existing per-ticket activity API. No fabricated fields or demo values are used.
- Tickets/details: clarified filters and active-filter count; table now includes ticket ID/location and technician assignee for scanning. Ticket details is a desktop two-column workspace: issue/evidence/conversation/activity in the main column and metadata/actions/assignment in a sticky side rail, collapsing for tablet/mobile widths.
- Changed files: `frontend/src/components/BrandMark.jsx`, `frontend/src/components/TicketTable.jsx`, `frontend/src/pages/DashboardPage.jsx`, `TicketsPage.jsx`, `TicketDetailsPage.jsx`, `TicketFormPage.jsx`, `frontend/src/styles/_tokens.scss`, `_layout.scss`, `_components.scss`, plus README and PROJECT_STATE. Existing uncommitted Phase 6/7 and draft-recovery work was preserved.
- Verification: `frontend`: `npm.cmd run lint` PASS with no warnings; `npm.cmd run build` PASS (Vite 8.4.2, 2255 modules transformed); `git diff --check` PASS (Git emitted only existing line-ending normalization notices). No backend commands were needed or run because P8 made no backend change. Manual browser review at desktop/mobile widths and authenticated reporter/technician flows is not yet performed.
- Status: IMPLEMENTED_PENDING_REVIEW. Next action: manual visual review and core ticket-flow smoke check; then stop. Do not begin P9.

## Phase 8.1 — Warm Editorial theme foundation (2026-12-14)
- Status: IMPLEMENTED_PENDING_REVIEW. This is the first design foundation pass under Phase 8; Phase 8.2 has not started.
- Implemented: approved light and dark palettes with legacy SCSS aliases; accessible semantic success, warning, error, info, ticket status, and priority tokens; warm terracotta primary controls using the approved dark foreground; theme-aware controls, alerts, badges, status chart, header, table, and form evidence surface.
- Theme architecture: a standalone `ThemeProvider` sits outside `AuthProvider`; `campusfix:theme` stores `light`, `dark`, or `system`, with invalid/unavailable storage falling back to System. A small `index.html` bootstrap resolves preference and `prefers-color-scheme` before React and sets `data-theme`, `color-scheme`, and browser theme color. The provider tracks system changes while System is active and removes its listener when mode/provider changes. A keyboard-operable native select in the authenticated header selects the mode. Authentication and page/business logic were not changed.
- Changed files: `frontend/index.html`, `frontend/src/App.jsx`, `frontend/src/components/BrandMark.jsx`, `frontend/src/components/ui/Alert.jsx`, new `frontend/src/context/ThemeContext.jsx`, new `frontend/src/context/themeContextValue.js`, `frontend/src/hooks/useTheme.js`, `frontend/src/layouts/AppLayout.jsx`, `frontend/src/layouts/AuthLayout.jsx`, `frontend/src/styles/_tokens.scss`, `_components.scss`, `_layout.scss`, and this file.
- Verification: `npm.cmd run lint` PASS (no errors/warnings); `npm.cmd run build` PASS (Vite 8.4.2, 2258 modules); `git diff --check` PASS (only Git line-ending normalization notices). Relative-luminance checks calculated: light primary text/background 12.82:1, muted text/background 5.13:1, accent text/background 5.36:1, control boundary/surface 3.91:1, button text/brand 5.03:1 and hover 6.27:1; dark primary text/background 15.78:1, muted text/background 6.62:1, accent text/background 10.18:1, control boundary/surface 5.80:1, button text/brand 5.03:1 and hover 6.27:1. Semantic foreground/background pairs exceed 5.4:1 in light and 7:1 in dark; semantic badge/alert boundaries use the foreground token to exceed 3:1.
- Browser evidence: local app opened at `http://localhost:5173/login`; initial System mode resolved to dark and the rendered root reported `data-theme="dark"`, `color-scheme: dark`. Browser storage inspection was unavailable in the browser evaluation surface. No sign-in was attempted. Light/Dark selector interaction, refresh persistence, OS appearance changes, keyboard selector operation, and existing authenticated form interactions remain unverified in browser.
- Limitations: `frontend/src/index.css` is an unused starter stylesheet and retains old literals, but the active app imports `src/styles/main.scss`, not `index.css`. No backend files or API behavior changed. No browser verification of authenticated flows is claimed.
- Next action: user review of Phase 8.1 and manual authenticated selector/forms smoke checks; stop here pending review. Do not begin Phase 8.2.

## Phase 8.2 — Ambient identity and shell layout (2026-12-14)
- Status: IMPLEMENTED_PENDING_REVIEW. The user explicitly accepted Phase 8.1 and authorized this pass. Individual page redesigns and dashboard recomposition remain out of scope.
- Ambient geometry: added reusable `AmbientBackground` with sidebar, header, and compact variants. The SVG uses the approved `0 0 250 410` coordinate space and four circles centered at `(-40, 440)` with radii 380/300/220/140 for the signature sidebar; header and compact variants scale radii while retaining circles through SVG `preserveAspectRatio`. SVG content is `aria-hidden`, clipped, and ignores pointer input. No motion or texture was added.
- Decorative colors: added theme-specific ambient gradient stops and layer colors as dedicated decorative tokens. Light uses the approved warm upper/middle/lower tones with low-opacity surface layers; dark uses warm charcoal/brown stops and restrained peach layers. The approved brand tokens remain unchanged.
- Shell changes: sidebar width is 252px, navigation rows are 43px with 19px icons, 12px horizontal padding and 12px gaps. Ambient art occupies the lower sidebar; navigation links and account card remain on solid readable surfaces. Header height is 64px with a calm translucent surface and subtle border. Main content now uses available width with 28px desktop padding and 16px small-mobile padding; table overflow behavior remains as before. The existing Dashboard introduction received the quieter header ambient variant without restructuring its contents or requests.
- Changed files: `frontend/src/components/AmbientBackground.jsx` (new), `frontend/src/layouts/AppLayout.jsx`, `frontend/src/pages/DashboardPage.jsx`, `frontend/src/styles/_tokens.scss`, `frontend/src/styles/_layout.scss`, and this file. No backend, API, authentication, or business logic changes.
- Verification: on the required branch `feature/warm-campus-design`, `npm.cmd run lint` PASS (no errors/warnings); `npm.cmd run build` PASS (Vite 8.4.2, 2259 modules); `git diff --check` PASS (line-ending normalization notice only). Calculated foreground contrast for navigation labels on the opaque theme-specific sidebar surface: light 5.06:1, dark 7.66:1; active text on its surface 14.18:1 light.
- Browser/responsive checks: no authenticated session was available in this turn, so 1920/1440/1280/768/390 viewport review, visual comparison in both themes, route/navigation checks, and theme-selector behavior are NOT RUN. No visual/browser pass is claimed. The earlier Phase 8.1 local login view confirmed only the initial theme bootstrap and does not verify this shell.
- Next action: review Phase 8.2 in an authenticated browser at the five requested widths and both themes; stop pending user review. Do not begin Phase 8.3.

### Phase 8.2 visual hotfix (2026-12-14)
- Scope: exactly two visual fixes; overall Warm Ambient design, geometry, theme architecture, sidebar composition and behavior are retained.
- Ambient curves: the existing header variant inherited a white layer fill and low light-theme opacity, so its circles blended into the light intro surface. Added per-layer theme-aware decorative fill tokens using sand, peach and beige, with 34% opacity in light mode for stronger overlap separation. Dark theme keeps the existing peach fill and 7.5% opacity. SVG geometry, bounds, transform and component are unchanged.
- Select controls: added a small reusable `Select` wrapper around native `<select>` with a 16px Lucide chevron. Applied it to status/priority/category filters, technician assignment, ticket priority/category forms, and the theme selector. Shared styling is 42px high, 7px radius, 14px type, 12px horizontal padding, themed surface/border/text, terracotta focus ring, hover/disabled states, 150ms transitions, and native keyboard/value behavior. Native option colors are styled where supported. Existing labels, values, handlers, options, validation and filter semantics are unchanged.
- Changed files for this hotfix: `frontend/src/components/ui/Select.jsx` (new), `frontend/src/pages/TicketsPage.jsx`, `TicketDetailsPage.jsx`, `TicketFormPage.jsx`, `frontend/src/components/TicketCollaboration.jsx`, `frontend/src/layouts/AppLayout.jsx`, `frontend/src/styles/_components.scss`, `frontend/src/styles/_layout.scss`, `frontend/src/styles/_tokens.scss`, and this file.
- Verification: branch `feature/warm-campus-design`; `npm.cmd run lint` PASS; `npm.cmd run build` PASS (Vite 8.4.2, 2260 modules); `git diff --check` PASS (line-ending normalization notices only). No dependencies or backend files changed.
- Browser checks: not performed. Both theme appearance checks for ambient curves, native dropdown appearance/selection/keyboard behavior in Firefox and Chromium, theme selector, and ticket form selects remain unverified in actual browsers.
- Status: IMPLEMENTED_PENDING_REVIEW. Stop after this hotfix; Phase 8.3 was not started.

### Dashboard hero light-theme visibility adjustment (2026-12-14)
- Scope: light-theme ambient curves and hero surface only. Existing geometry, placement, content, buttons, sidebar and theme behavior were retained.
- Cause/fix: the right-side SVG layers used closely related beige/sand tones at 34% opacity over a near-white hero. Updated the light hero base to a warm left-to-right surface gradient ending near `#EDE4D8`, and assigned the four existing SVG circles progressively distinct warm fills (`#FFF8F0`, `#F4E7D8`, `#E8D6C3`, `#DDC6B0`) with 62%, 72%, 82%, and 88% opacity. A left-to-right mask fades the decorative forms in on the right. Dark-theme peach fills and 7.5% opacity values are unchanged.
- Changed files: `frontend/src/styles/_tokens.scss`, `frontend/src/styles/_layout.scss`, and this file.
- Verification: `npm.cmd run lint` PASS; `npm.cmd run build` PASS (Vite 8.4.2, 2260 modules); `git diff --check` PASS (Git emitted line-ending normalization notices for pre-existing working changes).
- Browser visual check at 100% zoom was not performed; rendered contrast/appearance remains to be confirmed in the running app. No backend or business logic changes. Phase 8.3 was not started.
