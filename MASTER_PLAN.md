# CampusFix — Master plan v2

Revision: 2026-12-14. User-approved expansion. Supersedes v1 prospectively; does not invalidate completed work or authorize rewriting it.

## 1. Product, constraints and acceptance
CampusFix is a school/university infrastructure maintenance platform: report a problem, attach evidence, assign a technician, communicate, resolve the issue and receive updates. The exam requires a fullstack project; complete grading/deployment requirements are unknown. Local Windows demonstration is the default. Follow the actual exam rules on AI assistance; the student must understand and be able to explain the code. Use fictional data for the demo, not real student records or photos containing people.

Deliver a complete working core before extensions. The original ten-hour budget does not automatically increase because scope increased; actual remaining time is unknown. User approves one phase at a time. No agent may silently remove an approved feature or weaken security to fit a timebox. If a provider is unavailable or time runs out, retain working password login and the core workflow, document the blocker, and request approval to defer that feature. No mock success, false claims of deployment, or placeholder integration buttons presented as working.

## 2. Existing baseline — preserve
- Workspace ExamProject; last confirmed committed checkpoint in conversation: `cc59262` (P3), preceded by `67804d1`, `f9a4127`, `62b6785`. Later local commits may exist; inspect Git, never reset to this hash.
- P0–P3 reported implemented, with 32 Django tests passing at P3 and live HTTP checks through Vite. P4 partially verified: Codex reported lint/build pass; user confirmed registration by observing a new user in Django Admin. Remaining P4 checks and current commit status must be inspected, not assumed.
- Python 3.12.10, Node 22.14.0, npm 11.3.0 reported; inspect actual versions. The existing venv worked in the user's PowerShell but not Codex's execution environment. Do not recreate it or change PATH without permission.
- Existing apps `config`, `accounts`, `tickets`, existing migrations, Django built-in User, Staff group, seeded accounts and development SQLite database. Preserve all data, passwords, IDs, and existing permissions.
- React/Vite JavaScript, React Router, SCSS, native fetch, AuthContext, Lucide React. Reuse current application shell, components and API client. Keep package-lock.json and pinned Python dependencies; verify compatibility before adding packages.
- Vite dev proxy `/api/` to Django `127.0.0.1:8000`; strict Vite port 5173. Use `http://localhost:5173` consistently in browser, relative API requests and existing session/CSRF behavior. Proxy additional provider paths only when needed; keep callback host consistent. Local demo only; no public development server.

## 3. Core roles and invariants
- Reporter: sees only own tickets; creates tickets with author assigned server-side, status OPEN and priority MEDIUM; edits/deletes own OPEN tickets only.
- Technician: active authenticated member of Django group `Staff`; can see all tickets, change priority/status via dedicated endpoints, and use ordinary owner actions on own OPEN tickets. Cannot change or delete another author's content. Django `is_staff`/`is_superuser` alone do not grant technician role. No public role selection, including social signup.
- OPEN -> IN_PROGRESS -> RESOLVED only. Same status on unresolved tickets allowed for priority-only updates. Resolved tickets are read-only (including new attachments, comments, assignment and priority); viewing history and evidence remains allowed. No skipped or backward transitions. Resolve the existing concurrent edit/delete race before introducing more writes (P5/P7).
- All new object lookups, files, stats, comments, timelines and notifications must be scoped on server. Hidden objects 404; visible forbidden actions 403; invalid payload/transition 400. Unsafe authenticated requests require CSRF, as do anonymous native login/register. Auth responses and private data not cached. No credentials in browser storage. UI permissions are convenience only.

## 4. Existing data model
- Django User and Group; Category unique name (reported max 100) and optional description; Ticket author FK CASCADE, category FK PROTECT, title 120, description 2000, location 120, status OPEN/IN_PROGRESS/RESOLVED, priority LOW/MEDIUM/HIGH, timestamps; stable newest-first ordering. Existing model fields, constraints, validation and migrations remain authoritative; do not rebuild.
- Future models are additive, migrations non-destructive. Before applying migrations, document a local backup of SQLite and media with servers stopped; never commit either. Inspect existing seed behavior; keep it idempotent and preserve data.

## 5. Existing API contract (unchanged)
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

## 6. Extension contracts (planned, not implemented yet)
Use additive endpoints and optional response fields only when needed. Document actual schema and status codes in README and tests. Strict allowlists and validation apply to every mutation. Any necessary deviation requires explicit user approval.

### Evidence / attachments (P6)
- `Attachment`: ticket FK, uploader FK, private ImageField/storage path, optional kind REPORT/REPAIR, created_at, size; no user-supplied path. Max 5 images per ticket total, 5 MiB per input, max 4096 x 4096 and 16 million pixels. JPEG/PNG/WebP input; reject SVG, archives, animation and invalid content. Verify actual decoding with Pillow, enforce dimension limits before full decode, re-encode to a safe raster format stripping metadata (including EXIF); use random storage names, bound output size. Avoid retaining raw upload. No public media URL or static media route exposing private files.
- GET/POST `/api/tickets/{id}/attachments/` (multipart field `image`, optional allowed kind); GET `/api/tickets/{id}/attachments/{attachment_id}/content/`; DELETE `/api/tickets/{id}/attachments/{attachment_id}/`. List metadata uses protected relative content URL. Upload: owner while OPEN, technician on any unresolved visible ticket; remove own uploads while ticket unresolved and still authorized; resolved read-only. Return 201/204 or appropriate 400/403/404. Enforce max count atomically or handle contention with a safe retry/conflict. File/DB failure cleanup and deletion cleanup after transaction commit, tests with temporary MEDIA_ROOT. No ID/path traversal. Use correct MIME, nosniff, private no-store. A separate media origin would be needed for untrusted production uploads; local demo is not production.
- Keep JSON ticket creation unchanged. UI creates ticket first then uploads selected images; if upload fails, retain ticket and offer retry, never pretend all uploaded. Preview, progress/error, remove, gallery; no image required for base ticket creation.

### Collaboration, assignment, timeline (P7)
- Add nullable Ticket.assignee FK User (SET_NULL, explicit Staff validation; no migration backfill required), nullable resolved_at (only set on new successful resolution; historical unknown values stay null). Assignment allowed only to active technicians by technicians for unresolved tickets; nullable to unassign. Assignee does not change the visibility policy. Assignment must not be mass-assignable through generic ticket PATCH. `GET /api/technicians/` technician-only, returns only id/username of eligible active staff. `PATCH /api/tickets/{id}/assignment/` accepts assignee_id (int or null). Add optional assignee summary to ticket reads while preserving old fields.
- `Comment`: ticket FK, author FK, body (trimmed, 1–2000 chars), created_at. GET/POST `/api/tickets/{id}/comments/`; owner or technician may post on visible unresolved ticket. No edit/delete in v2 to keep audit behavior simple. Render as plain text; no HTML injection.
- `TicketActivity`: ticket FK, actor nullable FK, event type, safe before/after values, created_at. GET `/api/tickets/{id}/activity/` read-only scoped timeline; server-generated creation, content update, status, priority, assignment, attachment and comment events as appropriate. No editable client audit entries, secrets or private message contents in event metadata. Historical records from P0–P6 need not be fabricated. Document when tracking began. Write mutation and event in one DB transaction; protect all ticket writes against stale persisted state; handle SQLite write contention without falsely reporting success.

### Analytics, Kanban, premium UX (P8)
- Preserve `/api/stats/` exact shape. GET `/api/analytics/?days=30` (allowed 7/30/90) returns role-scoped created counts by day (zero-fill, explicit timezone), category/status breakdown, resolution rate, average resolution duration based only on known resolved_at values and sample size. No misleading historical backfill or artificial data. Document date range and aggregation semantics.
- Table and Kanban views share same filters and role-visible dataset. Technician can move one legal status step via accessible controls; drag/drop optional if accessible equivalent works, failed mutation rolls back visual state, no optimistic bypass. Reporter board read-only for status. Responsive layout, filters, detail page gallery and timeline, chart labels/accessible summaries. Use CSS/SVG or one compatible chart lib (e.g. Recharts) if necessary; no full UI framework migration.
- Desktop targets 1440/1920, tablet 768/1024, mobile 390. Normal text 14–16px desktop, page headings ~28–34px, interactive controls ~40–44px, spacing 8px scale, sidebar ~240–260px expanded and ~64–72px collapsed. Avoid a tiny fixed-width centered workspace; dashboard fills available width, use responsive grids. Light/dark/system theme via SCSS tokens (localStorage may hold non-sensitive preferences only). Use readable contrast, keyboard navigation, reduced motion, loading skeletons, useful toast feedback. Keep CampusFix branding; no fake data or dead buttons.

### Profile (P9)
- `Profile`: one-to-one User, optional display_name (max 100), optional avatar, optional non-sensitive preferences. Existing users remain valid without row; lazy creation or safe migration. GET/PATCH `/api/profile/` own profile; separate POST/DELETE `/api/profile/avatar/` for upload/removal; GET `/api/profile/avatar/content/` protected. Avatar <= 2 MiB, max 2048 x 2048, same raster sanitization, no external avatar fetching without approval. Display fallback initials; expose only minimal authorized identity. No edit role/email/password via profile; existing admin and auth behavior intact. Do not expose other users' private profile data. Show integration status only when supported.

### Google authentication (P10)
- Use compatible maintained django-allauth socialaccount Google provider or a verified equivalent after checking dependencies; existing native password endpoints stay working. Use OAuth/OIDC authorization code via server-side library, exact redirect URLs, state, PKCE and nonce as supported/required by provider. Validate issuer/audience/signature/expiry and provider identity using library. Do not implement token verification manually. Same Django session + role rules + CSRF rotation after login. Scope only identity (`openid`, `email`, `profile` as necessary); no mail/drive access, no refresh-token storage needed.
- Social identity keyed by provider and stable subject, unique across users; new social users always reporters. Never auto-link or authenticate existing users by matching email or username (disable allauth email authentication/auto-connect). Linking requires already authenticated account, recent reauthentication and explicit action with CSRF; reject identity already linked to another user; safe unlink only if another login method remains. Keep existing User model and database; only additive allauth migrations. Verify callback redirects to same approved frontend origin, no open redirect. Prefer one host with explicit Vite proxy to provider URLs if library integration supports; do not guess callback path; derive from configured routes and register exact URL. Google supports localhost test redirect; credentials and permitted test account must be configured by human with official console. No secret in browser or repo, no unnecessary provider tokens stored. Hide/disable integration clearly when not configured; mocked tests are not live provider verification.

### Notifications and Telegram bot (P11)
- `Notification`: recipient FK, ticket nullable FK, event type, safe text, created_at, read_at. GET `/api/notifications/`, POST `/api/notifications/{id}/read/`, POST `/api/notifications/read-all/`. Only own records; no cross-user reads/writes. Create notification once on meaningful ticket status/assignment/comment events for relevant recipients (avoid sending to actor, deduplicate). In-app polling at sensible interval with cleanup; no WebSockets/Celery required.
- `TelegramConnection`: unique verified Telegram numeric user ID, private chat ID, user FK unique, opted_in, linked_at. Only link through logged-in explicit consent; use short-lived cryptographically random one-use linking challenge, store only hash, bind to user and session/intent; bot accepts private chat only and requires explicit user confirmation on site before finalizing. Reject already linked identity; no username matching, no linking to arbitrary chat IDs. Unlink immediately disables deliveries. Never ask for Telegram's own account login code/password.
- `TelegramDelivery` or outbox: unique notification/channel, state, attempts, retry_at; persist atomically with event/notification. Worker sends after commit, bounded timeouts and retries/backoff, no duplicate logical enqueue; Telegram send has no guaranteed exactly-once semantics, record possible duplicate on ambiguous network failure. Do not block ticket mutations on Telegram availability. Dedicated Django management command e.g. `run_telegram_bot` with single long-polling instance, private chat `/start`, `/tickets` limited to linked user's visible data (prefer own tickets only), `/stop` opt-out. Bot token only environment, redact URLs/headers and errors; no token in frontend. No public webhook, no public IP required for getUpdates. Local site remains available without bot/internet. No personal or sensitive ticket contents sent by default; minimal ticket number/status and consent.

### Telegram login (P12)
- Prefer official Telegram OIDC authorization code/PKCE via maintained library and BotFather Allowed URLs; verify actual localhost compatibility before coding; do not assume it. Use provider stable ID, library validation (issuer/audience/signature/expiry/state/nonce as applicable); don't equate OIDC subject with Bot API numeric id unless official verified claim documents equivalence. Same linking safeguards and role rules as Google, no phone scope unless truly needed (not needed for exam). Do not auto-link by name/phone/email.
- If official OIDC cannot work locally, report blocker. With user approval, implement a local bot-assisted sign-in using a site-generated high-entropy, single-use challenge bound to the initiating browser session, expiry <= 5 minutes, rate limits, private bot chat approval with clear confirmation, atomic consume and session rotation; only for previously verified linked Telegram identity. No sending/collecting Telegram account authentication codes, no identity guessing, no generic reusable OTP. Do not silently substitute this for OIDC or expose a public debug server. A Telegram outage must not break password login.

## 7. Delivery plan and gates
P0–P4 history retained below. P5 begins only after P4 verification or explicit user approval to record an outstanding check. Each phase includes implementation, tests, actual report, PROJECT_STATE update and user review/commit. Time estimates for P5–P13 include testing, exclude unpredictable provider approval and quota interruptions. P4 acceptance + 10–20 min; P5–P13 375–635 min (6h15–10h35); reserve P14 +30–60 min. If original deadline cannot accommodate scope, choose cuts explicitly. Stop new features at least 30 minutes before actual deadline.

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

### P5 — Vertical ticket workflow (60–100 min)
Complete current placeholders using existing API: list, filters, My tickets, create/edit shared form, delete confirmation, details, technician status/priority controls, dashboard recent tickets and fresh real stats. Keep auth shell and current styling; improve readability where directly useful, full redesign P8. Use actual role and author ID; handle 204, errors, CSRF rotation, stale requests, session change. Check P4 pending verification and investigate stale concurrent content PATCH/delete vs status updates; if confirmed, fix narrowly with transactional/conditional writes and tests, no contract changes. If unrelated defect, report it.
**Gate:** actual reporter/second reporter/technician lifecycle incl. edit/delete OPEN, denied cross-user access, no forbidden actions, real dashboard, filters, refresh, lint/build and full Django tests or clearly recorded manual blockers. No new models/deps unless explicitly necessary and approved. Do not start P6.

### P6 — Evidence and attachments (40–60 min)
Implement section 6 attachments vertical slice (migration, protected media API, UI, tests, docs).
**Gate:** upload valid image, reject spoofed/oversize/excess, hidden attachment 404, download only permitted user, no public bypass, cleanup on deletion/failed upload, data persists after restart. Check full regressions.

### P7 — Collaboration, assignment, activity (45–75 min)
Implement section 6 collaboration; add tests for all role/state restrictions and stale writes; preserve existing history and migrations. No notification bot yet.
**Gate:** technician assigns eligible technician, reporter/tech exchange comments, audit records actual events, resolved locked, no cross-user leakage, stale concurrent requests fail safely; migrations/tests/build pass.

### P8 — Premium UX, Kanban, analytics (60–100 min)
Implement section 6 analytics/UX, improve whole UI without rewriting working features. Use actual data, charts and responsive layouts. Test both roles.
**Gate:** desktop/tablet/mobile usability, keyboard navigation, both themes, board/table filters, legal status change and rollback, real analytics and no console errors; accessibility smoke and lint/build pass.

### P9 — Profile and avatars (25–40 min)
Implement section 6 profile. Use shared private image handling where practical. No social login yet.
**Gate:** own profile editable, avatar persists and can be removed, private access protected, existing users and auth unaffected, migration/tests/build pass.

### P10 — Google login (30–60 min)
Implement section 6 Google. First verify dependency support and setup requirements. Human configures credentials using official console, not chat. Keep integration off when absent.
**Gate:** password regression, real Google login with test account if configured, new reporter, secure account linking/unlinking, invalid callback/state rejected; document provider blockers distinctly from mocked tests.

### P11 — In-app and Telegram notifications (40–80 min)
Implement section 6 notifications/bot; run bot locally by long polling. Human configures token. All data scoped.
**Gate:** event creates one in-app notification, unread/read works, real consenting linked test chat receives status update if configured, unlinked users receive none, outage does not break ticket mutation, duplicate/retry and security tests; docs for three terminals.

### P12 — Telegram login (30–60 min)
Implement section 6 Telegram login with provider configuration or explicitly approved fallback. No public tunneling by default.
**Gate:** actual verified login if provider reachable, expired/replayed/invalid callbacks rejected, no account takeover by matching identity, same session and reporter defaults, password and Google regression.

### P13 — Security, tests, documentation (45–60 min)
Audit API coverage against all phase gates, object authorization including nested files and notifications, concurrency, CSRF, login and social linking, callback redirect allowlist, secret handling, upload limits and dependency advisories. Run full tests, migration check, lint/build, browser smoke with roles. Document exact setup, migrations, seed, configuration, backup/restore, demo steps and known limitations. Explain architecture, ER diagram, API, ORM, sessions, OAuth/OIDC, media and bot. Check clean setup in disposable environment only if practical. Do not claim production readiness.
**Gate:** no known critical issue, verified complete workflow; explicitly distinguish local/provider blockers from pass. Student can explain system and comply with exam rules.

### P14 — Reserve/final demo (30–60 min)
Fix blockers only; no late feature additions. Keep local demo working with external integrations unavailable. Final Git review, no secrets, no real personal data. Confirm reviewer requirements before any network exposure.

## 8. Final demo
1. Sign in with password or configured Google; reporter creates ticket and uploads fictional equipment photo.
2. Second reporter cannot see the ticket or image by ID. Technician sees it, assigns a technician, changes priority/status, adds comment and resolution evidence before resolving.
3. Reporter views timeline and updated stats; receives in-app notification and Telegram message if configured/linked. Show Kanban and profile avatar.
4. Test a separate OPEN ticket edit/delete; show protected actions on resolved ticket. Demonstrate Telegram login only if real provider/approved fallback verified. Keep a password-only offline demo as fallback.
5. Show models, migrations, REST API, frontend components, actual tests, Git history and explain key security decisions.

## 9. Official references (verify again at implementation)
- https://docs.djangoproject.com/en/5.2/topics/security/
- https://docs.djangoproject.com/en/5.2/howto/deployment/checklist/
- https://www.django-rest-framework.org/api-guide/authentication/
- https://www.django-rest-framework.org/api-guide/permissions/
- https://docs.allauth.org/en/latest/socialaccount/providers/google.html
- https://docs.allauth.org/en/latest/socialaccount/configuration.html
- https://developers.google.com/identity/protocols/oauth2/web-server
- https://core.telegram.org/bots/telegram-login
- https://core.telegram.org/bots/api
- https://react.dev/ ; https://vite.dev/guide/
- https://developers.openai.com/codex/guides/agents-md
