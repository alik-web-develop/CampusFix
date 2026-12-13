# CampusFix — Master plan (v1)

## Product and assumptions
CampusFix is a school/university maintenance request tracker. A student or teacher reports a broken projector, computer, furniture, or network issue; a technician processes it and the reporter sees progress. Exam requires a fullstack application; additional grading/deployment requirements are unknown. Assume local demo, Windows, about 600 minutes, AI assistance permitted only according to exam rules. Do not deploy or add production complexity unless required. All personal/demo data fictional.

## MVP
- Register/login/logout; session survives refresh; two roles: reporter and technician (`Staff` Django group). Admin panel for categories and role assignment. No public role selection.
- Reporter creates, lists, views, edits and deletes their own OPEN tickets. Reporter cannot see other users' tickets or set role, author, status, or priority.
- Technician can view all tickets, update status and priority through a dedicated endpoint, and use ordinary reporter actions on their own OPEN tickets. No editing/deleting others' ticket content.
- Status flow OPEN -> IN_PROGRESS -> RESOLVED; same status accepted for priority-only updates; no skipping/reopening in MVP. Priority defaults MEDIUM (LOW/MEDIUM/HIGH). Staff may change priority while unresolved; resolved tickets read-only. Validate changes server-side; invalid transition returns 400.
- Dashboard counts total, open, in progress, resolved within role-visible tickets. Search title/description/location; filter category/status/priority; newest first. No images, comments, notifications, external integrations, or advanced analytics in MVP.
- English UI, responsive dark SaaS layout, sidebar, status chips, clear error/loading/empty states; login and register, dashboard, tickets list, details, create/edit (shared form).

## Stack and architecture
Python 3.12.x + Django 5.2 LTS + compatible DRF; SQLite; React + Vite + JavaScript + React Router + SCSS + native fetch + AuthContext; npm + Git. Pin actual installed versions/lockfiles. `backend/config`, `backend/accounts`, `backend/tickets`; `frontend/src/{api,components,context,hooks,layouts,pages,styles}`. Avoid extra dependencies unless justified. Vite dev proxy `/api` to Django 127.0.0.1:8000, strict port 5173. Browser use one host consistently, relative API paths. If needed configure exact development trusted origin (never wildcard); test login and CSRF in browser. Django session auth; CSRF cookie and `X-CSRFToken` for unsafe requests. Obtain fresh CSRF cookie after login rotation; session cookie HttpOnly. Native Django CSRF-protected views for auth writes, including anonymous login/register (DRF SessionAuthentication alone is insufficient for anonymous login). No CORS dependency required for same-origin proxy. Local dev servers only.

## Data model
- Django User (username, email, hashed password). Use Django password validators. Username unique. Group `Staff` determines technician role; not `is_staff` which controls Django admin. Admin superuser can separately be a technician if assigned group.
- Category: id, unique name, optional description. Protect deletion when referenced.
- Ticket: id, author FK User (server assigned, CASCADE), category FK Category (PROTECT), title (max 120), description (max 2000), location (max 120), status choices default OPEN, priority choices default MEDIUM, created_at, updated_at. Required fields trimmed; reject empty content. Index status if useful; order by -created_at,-id. No extra tables beyond built-ins.

## API contract (JSON, trailing slash)
- GET `/api/health/` -> `{ "status": "ok" }` (public).
- GET `/api/auth/csrf/` -> `{ "detail": "CSRF cookie set" }`; ensures csrftoken cookie, public.
- POST `/api/auth/register/` accepts username,email,password -> 201 user object, no automatic login.
- POST `/api/auth/login/` accepts username,password -> 200 user object, session cookie; invalid credentials 400, generic error.
- POST `/api/auth/logout/` -> 204; authenticated, CSRF protected.
- GET `/api/auth/me/` -> `{id, username, email, role}` with role `reporter` or `technician`. Unauthenticated 401 or DRF-standard 403; client handles both without loops.
- GET `/api/categories/` -> array `{id,name,description}` for authenticated users.
- GET `/api/tickets/?search=&status=&priority=&category=` -> array of visible tickets, no pagination for small local demo. Query filters server-side; invalid filter values 400. Unknown IDs 404.
- POST `/api/tickets/` -> 201 ticket; accepts title,description,location,category_id only.
- GET `/api/tickets/{id}/` -> ticket. Ticket representation: id, author `{id,username}`, category `{id,name}`, title,description,location,status,priority,created_at,updated_at.
- PATCH `/api/tickets/{id}/` -> updated ticket; only owner OPEN, editable content fields above; no generic PUT route required. Reject protected input fields with 400 rather than silently allowing mass assignment.
- DELETE `/api/tickets/{id}/` -> 204; only owner OPEN. Foreign hidden ticket 404; visible but forbidden action 403.
- PATCH `/api/tickets/{id}/status/` -> ticket; technician only, accepts status and/or priority, rejects others; must be unresolved, enforce state flow.
- GET `/api/stats/` -> `{total,open,in_progress,resolved}` scoped to accessible tickets.
- Validation errors: HTTP 400 with field errors or `detail`; generic errors `detail`; CSRF failure may be HTML (client must safely handle non-JSON). Never expose traceback in UI. 401/403/404 respected. Write tests for access and forbidden fields.

## Delivery plan — 600 minutes total
Durations are estimates, not promises. User approves each phase; implement vertical slices, not a disconnected polished UI first. Timeboxes include verification. Stop adding features at 540 min.

### P0 — Bootstrap and baseline (40 min)
Inspect workspace, runtime versions and Git; scaffold backend and frontend only. Create venv, install/pin Django + DRF, migrations for built-in apps, `/api/health/`, Vite React JavaScript with ESLint, proxy, minimal screen that displays actual health result. Add ignore rules and start instructions; preserve three planning files. No auth, domain models or full design yet.
**Gate:** Django check and initial tests pass; migrations applied; lint/build pass; direct and proxied health return 200 JSON; UI displays real health or meaningful error.

### P1 — Data and admin (50 min)
Create Category/Ticket, migrations, admin, Staff group and idempotent `seed_demo` command. Create fictional reporter and technician accounts with password supplied locally (env/interactive; do not commit credentials), categories and tickets. Test constraints and model behavior.
**Gate:** migration check clean; demo data repeatable; records and relations visible in Django admin or shell; tests pass.

### P2 — Auth and authorization foundation (70 min)
Implement auth endpoints, CSRF with native Django protections, registration validation and role resolution. Tests with enforced CSRF for anonymous login/register and unsafe authenticated requests; test logout and ordinary user role. Add centralized permission helpers and user-scoped query policy.
**Gate:** register/login/me/logout and session persistence verified, no role escalation, missing CSRF rejected, invalid login fails; tests pass.

### P3 — Ticket API and statistics (80 min)
Implement serializers, routes, scoped queryset, ownership rules, transitions, filters, categories and aggregate stats. Backend tests for create/read/update/delete, cross-user isolation, technician behavior, protected fields, invalid transitions, stats scope. Prefer ModelViewSet where useful, restrict HTTP methods.
**Gate:** two reporters and one technician exercise API; no cross-user disclosure; valid lifecycle works; invalid inputs/transitions rejected; test suite and migration check pass.

### P4 — React shell and real authentication (70 min)
Create design tokens, app layout, router, login/register pages, AuthContext, protected routes, fetch client with CSRF handling and role-aware nav. Implement session restore and logout; no localStorage credential storage. Keep visual polish modest.
**Gate:** real browser login/register/logout, refresh persistence, protected routes, errors visible; lint/build pass.

### P5 — Vertical ticket workflow (100 min)
Connect ticket list, reusable create/edit form and details. Add delete confirmation, technician status/priority action, real stats dashboard. Re-fetch/update state after mutations. Server-side search/filters if time permits; no hard-coded data masquerading as real.
**Gate:** reporter creates ticket, technician processes it, reporter sees resolved after refresh; owner edit/delete open ticket; unauthorized access fails; counts reflect DB; lint/build and backend tests pass.

### P6 — UX and accessibility (45 min)
Polish responsive desktop/mobile layout, consistent spacing and colors, keyboard focus, loading/error/empty states, search and filters if not yet done. Prefer reusable components. No visual redesign.
**Gate:** usable 390px and desktop layout; no horizontal overflow of page; navigation and forms usable by keyboard; no console errors in smoke test.

### P7 — Integration and security regression (55 min)
Run full backend test suite, migrations check, frontend lint/build; browser smoke test using separate accounts and a second reporter. Check cookies/CSRF, permissions, stats and direct API calls; verify secrets/DB files ignored. Fix failures without reducing protection.
**Gate:** all mandatory acceptance checks pass or limitations explicitly recorded; no known critical security/functional issues.

### P8 — Reproducibility and exam defense (30 min)
README with PowerShell setup/start commands, environment config, seed command, test commands and local demo flow; simple architecture and ER explanation. Check clean setup where practical; create honest checklist and student-facing explanations.
**Gate:** reviewer can start the app from instructions; student can explain request lifecycle, ORM, serializers, session and CSRF, ownership, routing and tests. No external deployment required under current assumptions.

### P9 — Reserve (60 min)
Fix blockers first. If time remains, optional tiny chart or CSV export only with approval after all mandatory gates. No late architecture changes. Final demo and repository review.

## Scope cuts when behind schedule
First cut extra visual polish, optional chart/export and advanced filters; use a single tickets list with conditional controls, shared form, simple stat cards. Keep authorization, validation, CSRF, persistence, end-to-end workflow, basic tests and README. If still behind, ask user to approve a reduced scope and document it (do not silently drop requirements). No deployment until exam requirement confirmed.

## Final demo script
1. Reporter logs in and creates "Projector not working" in Room 204.
2. Another reporter cannot see it or access it by ID.
3. Technician views it, changes priority to HIGH, sets IN_PROGRESS then RESOLVED.
4. Reporter sees updates and dashboard reflects them; refresh shows persisted state.
5. Demonstrate owner edit/delete on a separate OPEN ticket; explain backend permission tests and DB relationships.

## Official references
- https://docs.djangoproject.com/en/5.2/
- https://www.django-rest-framework.org/api-guide/authentication/
- https://www.django-rest-framework.org/topics/ajax-csrf-cors/
- https://react.dev/
- https://vite.dev/guide/
- https://antigravity.google/docs/rules/
- https://developers.openai.com/codex/guides/agents-md
