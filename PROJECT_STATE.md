# CampusFix — Project state

## Current status
- Phase: P1 — Data and admin
- Status: PASS
- Last verified: 2026-12-13 (all P1 backend checks, migrations, 12 unit/integration tests, `seed_demo` idempotency, ORM inspection, frontend lint/build, and `/api/health/` regression passed).
- Workspace expected: `C:\Users\Alik\Desktop\ExamProject` (Git checkpoint `62b6785`; P1 changes uncommitted awaiting review).
- Planned budget: 600 minutes.

## Phase tracker
| Phase | Status | Evidence |
|---|---|---|
| P0 Bootstrap | PASS | Committed at `62b6785`. Django `check`/`migrate`/`test`/`makemigrations --check --dry-run`, frontend `lint`/`build`, direct + proxied `/api/health/`, and browser verification passed. |
| P1 Data and admin | PASS | `tickets` app, `Category`/`Ticket` models, migrations (`0001_initial`, `0002_alter_ticket_description`), Django Admin, `seed_demo` idempotency, 12 Django tests, ORM inspection, frontend lint/build, and `/api/health/` regression passed on 2026-12-13. |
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
  - Seed command: `cd backend; .\.venv\Scripts\python.exe manage.py seed_demo` (or `--noinput` with `CAMPUSFIX_DEMO_REPORTER_PASSWORD` and `CAMPUSFIX_DEMO_TECH_PASSWORD`).
  - Demo usernames in local `db.sqlite3` (passwords never stored in repo): `reporter1`, `reporter2` (ordinary users, `is_staff=False`), `tech1` (member of `Staff` group, `is_staff=False`).
- Frontend (`frontend/`, port `5173` strict):
  - Installed (`frontend/package.json` + `frontend/package-lock.json`): `react@19.3.1`, `react-dom@19.3.1`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`, `eslint@10.17.0`, `@eslint/js@10.0.1`, `eslint-plugin-react-hooks@7.1.1`, `eslint-plugin-react-refresh@0.5.8`, `globals@17.15.0`.
  - Start command: `cd frontend; npm run dev`

## Latest changes
- Created `backend/tickets/` app and registered `'tickets'` in `backend/config/settings.py`.
- Implemented `Category` and `Ticket` (`TicketStatus`, `TicketPriority`) in `backend/tickets/models.py` with `CASCADE` on `author`, `PROTECT` on `category`, trimming/blank rejection in `clean()`, `MaxLengthValidator(2000)` on `description`, `db_index=True` on `status`, default ordering `-created_at, -id`, and DB `CheckConstraint`s for non-empty text and valid enum values.
- Generated and applied `tickets/migrations/0001_initial.py` and `tickets/migrations/0002_alter_ticket_description.py` on existing `backend/db.sqlite3` without resetting history.
- Registered `CategoryAdmin` and `TicketAdmin` in `backend/tickets/admin.py` with `list_display`, `list_filter`, `search_fields`, `readonly_fields`, `list_select_related`, `autocomplete_fields`, and annotated ticket count.
- Implemented idempotent `seed_demo` management command in `backend/tickets/management/commands/seed_demo.py` creating `Staff` group, `reporter1`, `reporter2`, `tech1`, 6 categories, and 12 sample tickets using env vars or hidden `getpass` input without overwriting existing passwords, roles, or edited tickets.
- Added 11 tests in `backend/tickets/tests.py` (total suite 12 tests including `config.tests.HealthCheckTests`).
- Updated `README.md` with `seed_demo`, password reset (`changepassword`), and interactive `createsuperuser` / Django Admin instructions.

## Verification log
| Date / phase | Command or manual check | Result / evidence |
|---|---|---|
| 2026-12-13 / P0 | Baseline P0 suite | PASS (see commit `62b6785`) |
| 2026-12-13 / P1 | `backend\.venv\Scripts\python.exe manage.py check` | PASS (`System check identified no issues (0 silenced).`) |
| 2026-12-13 / P1 | `backend\.venv\Scripts\python.exe manage.py migrate` | PASS (Applied `tickets.0001_initial` and `tickets.0002_alter_ticket_description`) |
| 2026-12-13 / P1 | `backend\.venv\Scripts\python.exe manage.py test -v 2` | PASS (`Ran 12 tests in 7.124s — OK`, including `HealthCheckTests` and 11 `tickets` tests) |
| 2026-12-13 / P1 | `backend\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run` | PASS (`No changes detected`) |
| 2026-12-13 / P1 | `seed_demo --noinput` (1st run + 2nd run without env vars) | PASS (1st: `1 group(s), 3 user(s), 6 category(ies), 12 ticket(s) created`; 2nd: `0` created) |
| 2026-12-13 / P1 | `manage.py shell -c "..."` ORM inspection | PASS (`Staff` group, 3 users, `tech1` in `Staff`, 6 categories, 12 tickets: 5 OPEN / 4 IN_PROGRESS / 3 RESOLVED) |
| 2026-12-13 / P1 | `npm run lint` (in `frontend/`) | PASS (ESLint exit code 0) |
| 2026-12-13 / P1 | `npm run build` (in `frontend/`) | PASS (`vite build` exit code 0, 99ms) |
| 2026-12-13 / P1 | `Invoke-WebRequest http://127.0.0.1:8000/api/health/` & `/admin/` | PASS (`/api/health/` -> `200 {"status":"ok"}`, `/admin/` -> `302`) |

## Decisions / open issues
- `Ticket.description` (`TextField`) uses explicit `validators=[MaxLengthValidator(2000)]` because Django `TextField(max_length=2000)` alone only sets form widget attributes and does not enforce length in `full_clean()`.
- `Model.save()` does not invoke `full_clean()` automatically; whitespace trimming and `MaxLengthValidator` on `TextField` apply when `full_clean()` (or ModelForm/DRF serializer in later phases) runs, while DB `CheckConstraint`s protect enum values and non-empty strings on direct ORM writes.
- Local `db.sqlite3` was seeded with ephemeral random passwords generated in PowerShell memory (never stored or printed); the developer should run `manage.py createsuperuser` for Django Admin login and can set known local dev passwords via `manage.py changepassword <username>` when needed.
- Manual Django Admin browser UI login/inspection was not performed because no superuser account was created automatically (per security rules).

## Next action
Await user review and explicit approval to begin **P2 — Auth and authorization foundation** (`accounts` app, CSRF/login/register/logout/me endpoints, role resolution, centralized permissions, and CSRF-enforced tests).

## Handoff template (append/update after each phase)
- Date / phase / agent: 2026-12-13 / P1 — Data and admin / Antigravity
- Scope and changed files: `README.md`, `PROJECT_STATE.md`, `backend/config/settings.py`, `backend/tickets/` (`__init__.py`, `apps.py`, `models.py`, `admin.py`, `views.py`, `tests.py`, `migrations/__init__.py`, `migrations/0001_initial.py`, `migrations/0002_alter_ticket_description.py`, `management/__init__.py`, `management/commands/__init__.py`, `management/commands/seed_demo.py`).
- Decisions (and user approval if needed): Added `MaxLengthValidator(2000)` on `Ticket.description`; module-level `TicketStatus`/`TicketPriority` aliased as `Ticket.Status`/`Ticket.Priority` so `Meta.constraints` can reference `.values`; `seed_demo` skips password input when demo users already exist to avoid overwriting edits.
- Commands and actual results: All 9 P1 verification items passed (see Verification log).
- Manual checks not performed: Creating a superuser and visually browsing `http://127.0.0.1:8000/admin/` (requires human `createsuperuser` step).
- Known issues / blockers: None for P1. Changes are uncommitted pending user review.
- Next action (await user approval): Wait for user approval to start P2 (Auth and authorization foundation).
