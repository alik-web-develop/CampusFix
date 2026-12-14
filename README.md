# CampusFix

Educational-facility maintenance issue tracker (MVP).

## Current Status

Phase 8 (Premium UI & Analytics) refreshes the existing dark interface and adds client-side charts/sections using the current role-scoped ticket, stats, and activity APIs. Existing ticket, authentication, CSRF, attachment, collaboration, and draft contracts remain unchanged.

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

### 6. Evidence & Attachments API (Phase 6)

Uploads use the existing session cookie and `X-CSRFToken`; send `multipart/form-data` with field `image` and optional `kind` (`REPORT` or `REPAIR`). The frontend creates the ticket first, then uploads selected images separately. A failed image upload can be retried without creating the ticket again.

| Method & Path | Access | Request / response |
|---|---|---|
| `GET /api/tickets/{id}/attachments/` | Authenticated, visible ticket | Array of attachment metadata including `id`, `kind`, `created_at`, sanitized `size`, uploader summary, and protected relative `content_url` |
| `POST /api/tickets/{id}/attachments/` | Owner while OPEN; technician for visible unresolved ticket | Multipart `image`, optional `kind`; returns metadata with `201`; validation `400`, permission `403`, hidden ticket `404`, five-image cap/contention `409` |
| `GET /api/tickets/{id}/attachments/{attachment_id}/content/` | Authenticated, visible ticket | Sanitized image bytes; private no-store, correct image MIME, `X-Content-Type-Options: nosniff` |
| `DELETE /api/tickets/{id}/attachments/{attachment_id}/` | Uploader while unresolved and still authorized | `204`; hidden ticket or attachment `404`, unauthorized deletion `403` |

Accepted inputs are JPEG, PNG, and WebP, maximum 5 MiB per file, maximum 4096 pixels on either axis and 16 million pixels total, maximum five attachments per ticket. Pillow decodes and re-encodes accepted images, removes metadata/EXIF, rejects animation, and stores only the sanitized raster under a random filename in `backend/private_media/`. There is no public media URL or Django static media route. Local filesystem access is private to the application host; this local demo is not a production media deployment.

#### Phase 6 migration and verification

Stop Django before taking the local SQLite backup and applying migrations. Keep the backup outside Git. If a private media folder already exists, copy it as part of the backup. The new migration only adds the Attachment table; it does not rewrite existing tickets or users.

```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install Pillow==13.0.0
Copy-Item .\db.sqlite3 .\db.sqlite3.bak
if (Test-Path .\private_media) { Copy-Item .\private_media .\private_media.bak -Recurse }
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe manage.py test
.\.venv\Scripts\python.exe manage.py migrate
```

At the time of the initial P6 check on 2026-12-14, frontend lint/build passed, while this shell could not launch the existing `.venv` Python. The user later reported Phase 6 complete, image upload/progress working, the animated-image fixture fix applied, and the test suite returning OK. This is user-reported verification; no local rerun is claimed.

### 7. Collaboration & Activity API (Phase 7)

Ticket reads add nullable `assignee: {id, username}` and `resolved_at` fields. Existing fields and create/edit/status/attachment contracts remain intact. `resolved_at` is set only when a ticket is newly resolved; existing resolved tickets retain `null` because their original resolution time is unknown. Activity tracking begins with the P7 migration; prior events are not fabricated.

| Method & Path | Access | Request / response |
|---|---|---|
| `GET /api/technicians/` | Active Staff technician only | Eligible active Staff users as `[{id, username}]`; Django `is_staff` alone does not qualify |
| `PATCH /api/tickets/{id}/assignment/` | Technician, visible unresolved ticket | `{"assignee_id": integer-or-null}`; returns ticket with nullable assignee; resolved tickets and invalid/inactive/non-Staff targets are rejected |
| `GET /api/tickets/?assigned=me` | Technician only | Tickets assigned to the current technician; can be combined with existing filters |
| `GET /api/tickets/{id}/comments/` | Authenticated, visible ticket | Chronological comments as `{id, author, body, created_at}` |
| `POST /api/tickets/{id}/comments/` | Owner or technician, visible unresolved ticket (CSRF) | `{"body": "..."}`; trimmed plain text, 1–2000 characters; returns `201`; no edit/delete endpoints |
| `GET /api/tickets/{id}/activity/` | Authenticated, visible ticket | Read-only chronological event list with event type, actor, safe details, and timestamp |

Ticket creation/content edits, status and priority changes, assignment, comments, and attachment upload/removal write activity rows in the same database transaction as the mutation. Comment bodies are not copied into activity details. All nested reads are visibility-scoped; UI role checks do not replace API permissions. SQLite writes use conditional state checks and a write lock pattern; a conflicting write is rejected for refresh/retry instead of reported as successful.

#### Phase 7 migration and verification

The P7 migration only adds nullable `assignee` and `resolved_at` ticket columns and new comment/activity tables; it performs no backfill. Stop Django before backing up the local SQLite database and private media, then run checks before applying migrations:

```powershell
cd backend
$backupRoot = Join-Path $env:TEMP 'campusfix-phase7-backup'
New-Item -ItemType Directory -Force $backupRoot | Out-Null
Copy-Item .\db.sqlite3 (Join-Path $backupRoot 'db.sqlite3')
if (Test-Path .\private_media) { Copy-Item .\private_media (Join-Path $backupRoot 'private_media') -Recurse }
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe manage.py test
.\.venv\Scripts\python.exe manage.py migrate
```

Phase 6 completion, successful image upload/progress behavior, and the complete backend suite returning OK after the animated-image fixture fix were reported by the user on 2026-12-14; they were not independently rerun in this shell. See `PROJECT_STATE.md` for Phase 7 command results and manual checks.

Manual P7 browser checks with Django at `127.0.0.1:8000` and Vite at `localhost:5173`:

1. Sign in as a reporter, open an unresolved owned ticket, post a comment, refresh, and confirm it remains plain text. Verify no edit/delete control appears. Try an empty and over-2000-character comment and confirm validation feedback.
2. As a second reporter, try the ticket detail/comments/activity API paths directly; each foreign ticket must return 404. As a technician, open the same ticket, select an active Staff technician or Unassigned, and confirm the assignment and timeline update.
3. As a non-technician, confirm `/api/technicians/` and `/api/tickets/?assigned=me` return 403. As a technician, use My Assignments and confirm it only shows tickets assigned to the current account; `is_staff` alone must not grant access.
4. As the technician, move an unresolved ticket OPEN → IN_PROGRESS → RESOLVED and change priority before resolution. Confirm assignment/comments/priority are unavailable after resolution, and an old resolved ticket displays “Resolution time not recorded” when `resolved_at` is null.
5. Upload and remove an allowed image on an unresolved ticket and confirm the activity timeline records both. Confirm the activity contains no comment body. Inspect Network for `X-CSRFToken` on comment, assignment, status, and attachment writes; repeat a comment write without the header and confirm HTTP 403.
6. Inspect at mobile width (~390px) and desktop width; confirm conversation, assignment, and timeline controls remain readable and keyboard accessible.

Manual browser smoke check with Django on `127.0.0.1:8000` and Vite on `localhost:5173`:

1. Sign in as a reporter, create a fictional ticket, select two harmless sample JPEG/PNG/WebP images by browse and drag/drop, and submit. Confirm one ticket is created and images appear on its detail page.
2. Refresh the detail page, open each thumbnail, close with Escape, and confirm the images persist. In Network, verify upload is multipart, carries the current `X-CSRFToken`, and ticket create remains JSON.
3. Simulate an upload failure by stopping Django after ticket creation; confirm the page retains the ticket and retries only the remaining image uploads after Django returns. Confirm there is no duplicate ticket.
4. Sign in as a second reporter. Direct ticket details and attachment list/content URLs must return 404. Sign in as `tech1`; confirm visible unresolved ticket images load. Verify only the uploader has a delete control and the backend rejects unauthorized deletes.
5. Try a text file renamed `.png`, a file over 5 MiB, and a sixth image. They must be rejected; resolve the ticket and confirm upload/delete controls are unavailable and API mutations return 403.
6. Inspect an authorized content response: `image/jpeg`, `image/png`, or `image/webp`, `X-Content-Type-Options: nosniff`, and private/no-store cache headers. A `/media/...` URL must not expose the private file.

#### Pre-Phase 8 reliability follow-up

The browser accepts still JPEG, PNG, and WebP images. The server limits each sanitized image to 5 MiB, 4096 pixels per dimension, 16 million pixels total, and five images per ticket. The browser rejects unsupported, corrupt, animated, and unsafe-to-decode inputs; oversized static images are resized/compressed while preserving aspect ratio and orientation. PNG transparency is retained where the browser supports WebP output, with PNG fallback. Files that fit the size/dimension limits are not recompressed. This preflight improves feedback but the backend Pillow validation remains authoritative.

Ticket create and attachment upload accept optional `Idempotency-Key` UUID headers. The frontend persists each generated key with the user's local draft and reuses it when a response is ambiguous. Ticket keys are scoped to the authenticated author and attachment keys to the ticket; replaying an identical request returns the existing object, while a conflicting ticket payload is rejected. Existing callers may omit these optional headers.

Drafts are saved in IndexedDB under the authenticated user ID and include only ticket fields, selected File/Blob objects, upload states and request identifiers. Credentials and CSRF tokens are not stored. To verify in the browser:

1. Sign in as a reporter, enter ticket fields and select an ordinary JPEG/PNG/WebP. Confirm the image row shows its original and optimized size, and the saved indicator changes from “Saving draft” to “Draft saved.” Refresh with F5 and confirm values and preview return with “Draft restored.”
2. Select a static image larger than 5 MiB or dimensions above 4096/16 MP. Confirm “Optimizing images…” appears, the output remains within server limits and the aspect ratio/orientation looks correct. Select an animated GIF/APNG/WebP, renamed text file, corrupt image, or unsupported format; confirm it is rejected with a per-file explanation. Confirm valid small images keep their original size and bytes.
3. As a different authenticated account in the same browser profile, open ticket creation and confirm the first account's draft is not restored. Switch back and confirm its draft remains.
4. Create a fictional ticket with multiple images, then interrupt one upload (for example by temporarily stopping Django during the image request). Confirm the ticket appears only once, failed attachments offer remove/replace/retry, and progress no longer appears active after failure. Refresh; confirm the saved ticket ID and pending files restore, already uploaded images reconcile, and retry uploads only missing images. Check the ticket list for duplicates.
5. Complete all uploads and confirm navigation to details and draft cleanup. Start another draft, use “Discard draft,” confirm the prompt, then refresh and verify it is gone. Inspect IndexedDB `campusfix-ticket-drafts`: records are keyed by user ID and contain no passwords, session IDs or CSRF token.
6. Repeat at a narrow viewport and with reduced motion enabled; verify drop, browse, remove/replace, progress, errors, and confirmation are keyboard accessible and readable.

The reliability follow-up has frontend lint/build results in `PROJECT_STATE.md`. Browser lifecycle and backend tests were not completed in the current shell; use the PowerShell commands below with the existing verified Python environment. Apply the additive `0005_upload_idempotency` migration after backing up the local database and private media folder using the P7 backup procedure.

### Phase 8 — Premium UI & Analytics

The refreshed interface uses the existing dark design system with quieter slate accents, a wider desktop workspace, clearer page headings, consistent control heights, restrained borders, and improved focus/empty states. The ticket detail page places description, evidence, conversation, and activity in the main column, with status, priority, category, reporter, assignee, timestamps, and actions in a side panel that collapses on smaller screens. Ticket filters and the table use a denser hierarchy while retaining horizontal table scrolling on narrow phones. The create/edit form groups location/category and isolates optional evidence; existing IndexedDB draft recovery, idempotent create/upload, and progress states are preserved.

Dashboard visualizations and sections derive only from existing accessible API responses:

- Status distribution uses `/api/stats/`.
- Category counts and recent tickets use the caller's visible `/api/tickets/` list.
- Technician queue filters those tickets by the current technician's assignee ID and unresolved status.
- Recent activity combines activity events from the latest visible tickets using the existing per-ticket activity endpoint.

No analytics backend endpoint, new data fields, mock values, or package dependencies were added. Category/activity visualizations represent the currently returned visible ticket set; they are not a server-side historical report. The optional Kanban view was not included.

#### Phase 8 manual review

Start the existing Django and Vite servers and sign in with a reporter and a Staff technician. Check the dashboard stats, category bars, status distribution, recent ticket links, technician assignment queue, and activity links against actual records. Open a ticket and verify its two-column workspace, attachment gallery, comment composer/history, activity, metadata, and role-aware actions. Check ticket filters and the assignee column for technicians; create/edit a ticket and confirm attachment processing, IndexedDB draft indicators, recovery, and retry still work. At approximately 390px, confirm the details page stacks cleanly, filters wrap, the table scrolls within its container, and controls remain keyboard accessible. Also inspect focus, disabled, loading, error, empty, and reduced-motion states.

Phase 8 frontend `npm.cmd run lint` and `npm.cmd run build` passed; exact results and the outstanding manual visual review are recorded in `PROJECT_STATE.md`. No backend verification is claimed for this phase because its API and backend code were not changed.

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

## Phase 5 Verification and Manual Smoke Check

Frontend checks on 2026-12-14: `npm run lint` passed with no errors or warnings; `npm run build` passed with Vite 8.4.2. Django checks and the existing backend suite could not run because this shell cannot launch the Python executable referenced by `backend/.venv/pyvenv.cfg`. Two regression tests were added for owner PATCH/DELETE racing a technician status change, but they were not executed. Python itself and the environment were not reinstalled or recreated. Browser verification was attempted but the computer-use connection expired before a browser session could be opened.

After opening a terminal where the existing Python 3.12.10 environment works, run the backend checks from `backend`:

```powershell
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe manage.py test
```

With Django at `127.0.0.1:8000` and Vite at `localhost:5173`, manually verify the full flow:

1. Sign in as a reporter, refresh the page, and confirm the session is restored. In DevTools Network, confirm unsafe app requests carry `X-CSRFToken`.
2. As that reporter, create a ticket with a real category; confirm it appears in My Tickets and Recent Tickets. Submit an empty form and verify field errors appear; double-click Create and confirm only one ticket is saved.
3. Search by title/location and apply status, priority, and category filters; clear filters and confirm the list returns.
4. Open the ticket, edit it while OPEN, then delete a separate OPEN test ticket: cancel once, then confirm deletion.
5. Sign in as `tech1`; confirm all tickets are visible and use My Tickets / All Tickets scopes.
6. Raise priority, move OPEN to IN_PROGRESS, then IN_PROGRESS to RESOLVED. Confirm backward/skipped transitions are unavailable and resolved controls are read-only.
7. Sign in as a different reporter and confirm the original reporter's ticket is hidden and direct access returns not found.
8. In DevTools Console, send `fetch('/api/tickets/', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: '{}'})` without `X-CSRFToken`; confirm HTTP 403. Reconnect after a temporary backend stop and verify retry/error UI.
9. Confirm dashboard counts and recent tickets refresh after changes and remain after reload; inspect mobile width around 390px and desktop width.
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
