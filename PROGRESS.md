# Scanzaa — Build Progress

> Claude Code: read this file at the start of every session. The first unchecked prompt is the next one to build.
> Build ONLY that prompt (full text is in SCANZAA.md → Part 9), then update this file and STOP.

**Current prompt:** 28 — deployment (postponed by the user: wait for a go-ahead)
**Last updated:** 2026-12-25

---

## Phase A — Foundation
- [x] Prompt 1 — Monorepo setup
- [x] Prompt 2 — Backend core
- [x] Prompt 3 — Database schema on Neon

## Phase B — Backend features
- [x] Prompt 4 — Auth & RBAC
- [x] Prompt 5 — Platform users & activity monitoring
- [x] Prompt 6 — Restaurants (websites)
- [x] Prompt 7 — Staff management
- [x] Prompt 8 — Menu (categories & dishes) + uploads
- [x] Prompt 9 — Tables & QR codes
- [x] Prompt 10 — Orders
- [x] Prompt 11 — Realtime with Socket.io

## Phase C — Frontend
- [x] Prompt 12 — Frontend foundation & design system
- [x] Prompt 13 — Landing page
- [x] Prompt 14 — Auth pages & dashboard shell
- [x] Prompt 15 — Super Admin / Admin / Sales screens
- [x] Prompt 16 — "Add Website" wizard with live theme customizer
- [x] Prompt 17 — Restaurant dashboard: menu, tables, staff
- [x] Prompt 18 — Tenant public site (customer QR ordering)
- [x] Prompt 19 — Waiter app, Kitchen Display & live order board

## Phase D — Hardening
- [x] Prompt 20 — Testing, security & performance pass

## Phase E — Ordering channels, billing & kiosk (added 2026-12-14)
- [x] Prompt 21 — Ordering channels (QR / Waiter / Kiosk switches) + Cashier role
- [x] Prompt 22 — Orders without a table: order type & new sources
- [x] Prompt 23 — Billing settings & compliance (GSTIN / FSSAI)
- [x] Prompt 24 — Billing core: bills, totals, professional printed bill
- [x] Prompt 25 — Counter quick bill (POS) + day-end report
- [x] Prompt 26 — Kiosk ordering
- [x] Prompt 27 — Find a kiosk order by number + printing note (scope reduced with the client)

## Phase G — Super Admin, menu, offers, feedback, insights, website (added 2026-12-21)
- [x] Prompt 29 — Super Admin can do everything (and it is recorded)
- [x] Prompt 30 — Dish options: portions, dry / gravy, dish type, two photos
- [x] Prompt 31 — Offers & combos (fully configurable)
- [x] Prompt 32 — Guest feedback
- [x] Prompt 33 — Dish clicks and order counts (Super Admin only)
- [x] Prompt 34 — Website redesign: mobile first, professional, more choices

- [x] Prompt 35 — Sales Executive workspace (website requests, team queue, notes, sales dashboard)

## Phase F — Deployment (postponed by the user: built after Phase G unless asked)
- [ ] Prompt 28 — Deployment to Hostinger VPS with load balancing

---

## Session Log
<!-- Claude Code appends one entry per completed prompt, newest at the bottom. -->
<!--
### Prompt N — <name> — YYYY-MM-DD
- Files changed: ...
- How to test: ...
- Notes / follow-ups: ...
-->

### Prompt 1 — Monorepo setup — 2026-12-06
- Files changed: root `package.json` (npm workspaces + dev/build/lint/typecheck/format scripts), `.gitignore`, `.gitattributes`,
  `.editorconfig`, `.prettierrc`, `.prettierignore`, `eslint.config.mjs` (flat config, typescript-eslint, used by shared + api),
  `tsconfig.base.json` (strict + noUncheckedIndexedAccess); `packages/shared/` (tsup ESM+CJS+d.ts, `enums.ts` with all Part 6 enums,
  empty `permissions.ts`); `apps/api/` (Express 5 + TS, `GET /api/v1/health`, tsx watch dev, tsup build, `.env.example`);
  `apps/web/` (create-next-app@15: Next 15.5 App Router + TS + Tailwind v4 + ESLint + src/, default page, `.env.example`).
  SCANZAA.md: Tailwind v4 decision recorded.
- How to test: `npm install` → `npm run typecheck` → `npm run lint` → `npm run dev`, then open
  http://localhost:4000/api/v1/health (expect `{"success":true,"data":"ok"}`) and http://localhost:3000 (Next default page).
  `npm run build` also builds all three packages.
- Notes / follow-ups: `npm run dev` builds shared once, then runs shared (tsup --watch), api and web via concurrently.
  Local `.env` files were copied from `.env.example` (git-ignored). `npm audit` reports high-severity advisories in esbuild
  (build tooling via tsup/tsx) and postcss (via Next) — not yet assessed; review in Prompt 20. Work is on branch
  `phase-a-foundation`; `main` has only the spec docs.

### Prompt 1 fix — folder skeleton & placeholder page — 2026-12-06
- Added every folder from SCANZAA.md "Repo layout" (api: config, lib, middlewares, sockets, utils, modules/*;
  web: (marketing), (auth)/login, (platform)/dashboard, (restaurant)/r/[restaurantId], components/{ui,landing,dashboard,tenant},
  lib; deploy/{nginx,pm2,scripts}) with `.gitkeep`. Replaced the Next.js starter page with a small Scanzaa placeholder at
  `app/(marketing)/page.tsx` and removed starter SVGs. `_sites` not created yet (see Open Question 8).

### Prompt 2 — Backend core — 2026-12-06
- Files changed (apps/api): `src/config/env.ts`, `src/lib/{logger,prisma,shutdown}.ts`,
  `src/middlewares/{requestId,httpLogger,cors,rateLimit,materializeQuery,validate,notFound,errorHandler}.ts`,
  `src/utils/{AppError,asyncHandler,response}.ts`, `src/app.ts`, `src/server.ts`, `src/routes.ts`,
  `src/modules/health/{health.routes,health.controller}.ts`, `README.md`, `.env.example`, `package.json`.
  SCANZAA.md Part 11: added LOG_LEVEL, TRUST_PROXY, RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX.
- Deps: helmet, cors, cookie-parser, hpp, pino, pino-http, express-rate-limit, zod 4, @prisma/client 6;
  dev: pino-pretty, prisma 6, @types/*.
- How to test: `npm run dev`, then
  `curl http://localhost:4000/api/v1/health` → `{"success":true,"data":"ok"}`;
  `curl http://localhost:4000/api/v1/nope` → 404 `NOT_FOUND` with `requestId`;
  `curl -X POST -H "Content-Type: application/json" -d "{bad" http://localhost:4000/api/v1/health` → 400 `INVALID_JSON`;
  `curl -I -H "Origin: https://demo.scanzaa.in" http://localhost:4000/api/v1/health` → has `Access-Control-Allow-Origin`.
  Verified: all of the above, helmet headers, X-Request-Id echo, CORS rejecting `https://evil.com`, 429 `RATE_LIMITED`
  after the limit with health exempt, hpp with duplicate params, production build (`npm run build`).
- Notes / follow-ups: DB/JWT/Redis/upload/seed env vars are optional for now so the API boots without Neon; each becomes
  required in the prompt that first uses it. `lib/prisma.ts` is not imported by the boot path yet (the ungenerated Prisma
  client throws on construction) — it registers its disconnect via `onShutdown` once modules import it (Prompt 3+).
  Express 5 `req.query` is a getter, so `materializeQuery` makes it writable before hpp/validate.
  Graceful shutdown on SIGTERM could not be signal-tested on Windows; the shutdown path ran on a startup error.
  Prisma pinned to **v6**: v7 removed `url`/`directUrl` from the schema datasource that Part 6 uses.

### Prompt 3 — Database schema on Neon — 2026-12-06
- Files changed (apps/api): `prisma/schema.prisma` (Part 6 + approved additions marked `// + added`),
  `prisma/migrations/20261206160612_init/`, `prisma/seed.ts`, `package.json` (db:generate/migrate/deploy/seed/studio,
  postinstall prisma generate; deps bcryptjs, nanoid), `tsconfig.json` (includes prisma/), `src/config/env.ts`
  (DATABASE_URL + DIRECT_DATABASE_URL now required), `.env.example` (SEED_DEMO_STAFF_PASSWORD), `README.md` (Neon steps).
  SCANZAA.md: Part 2 (Prisma 6, bcryptjs), Part 6 note listing additions, Part 11 (SEED_DEMO_STAFF_PASSWORD).
- How to test: `npm run db:seed -w @scanzaa/api` (re-runnable) → then `npm run db:studio -w @scanzaa/api` and check
  User (5), Restaurant "Demo Bistro" (slug demo, ACTIVE), MenuCategory (3), Dish (8), Table (5, 12-char qrToken),
  RestaurantMember (4). Verified: migration applied to Neon, seed ran twice (second run skipped menu/tables), counts above,
  bcrypt cost 12, typecheck + lint pass, dev API still healthy.
- Notes / follow-ups: demo staff logins are `owner|manager|waiter|chef@demo.scanzaa.in`, password = `SEED_DEMO_STAFF_PASSWORD`
  in your `apps/api/.env` (generated randomly; git-ignored). Seed never overwrites an existing password. The pooled URL got
  `&pgbouncer=true&connection_limit=5` appended. Cyan Fresh theme is inline in the seed until Prompt 6 adds themePresets.ts.
  `mustChangePassword` defaults to false; services set it true when creating users with temp passwords (Prompts 5–7).

### Prompt 4 — Auth & RBAC — 2026-12-06
- Files changed: `packages/shared/src/{permissions.ts (full Part 5 matrix, can/canAny/isOwnScoped, OWN_SCOPED),
  schemas/auth.ts (loginSchema, changePasswordSchema), types.ts (AuthMe), index.ts}` (+ zod dep);
  `apps/api/src/config/{auth.ts, env.ts (JWT secrets required, min 32)}`, `src/lib/{tokens,cookies,activity}.ts`,
  `src/middlewares/{authenticate,guards}.ts`, `rateLimit.ts` (loginRateLimit), `src/types/express.d.ts`,
  `src/utils/AppError.ts` (INVALID_CREDENTIALS, TOKEN_EXPIRED, ACCOUNT_DISABLED),
  `src/modules/auth/{auth.routes,auth.controller,auth.service,auth.schema}.ts`, `src/routes.ts`;
  tests `apps/api/{vitest.config.ts, test/{setup,helpers,permissions.test,auth.test,guards.test}.ts}`;
  `package.json` scripts (`test` at root + api). Docs: apps/api/README (Auth & RBAC, Tests), SCANZAA.md Part 2 auth row.
- How to test: `npm test` (26 tests, ~4–5 min because the DB is in us-east-1). Manually:
  `POST /api/v1/auth/login` with `owner@demo.scanzaa.in` + `SEED_DEMO_STAFF_PASSWORD` → 200 + cookies;
  `GET /auth/me` with the cookies → Demo Bistro / OWNER; `POST /auth/refresh` → `{rotated:true}`;
  `POST /auth/logout` → then refresh → 401.
- Verified: typecheck + lint pass; all 26 tests pass (login, validation, cookie flags, lastLoginAt, login rate limit,
  refresh rotation, multi-tab grace, reuse → all sessions revoked, logout, change-password, expired/forged JWT,
  tenant isolation A vs B, waiter/chef permissions, deactivated membership, ADMIN pass-through, SALES_EXECUTIVE blocked,
  requirePlatformRole); live login → me → refresh → logout against the running dev API.
- Notes / follow-ups: refresh token is opaque (HMAC stored), not a JWT — JWT_REFRESH_SECRET is the HMAC key.
  Explicit sign-outs delete token rows; rotation marks `revokedAt` (found by the tests: the first version let a
  logged-out token pass for 30 s). Access JWTs are stateless (role/deactivation changes apply within 15 min).
  Logins are written to ActivityLog (`auth.login`), plus `auth.changePassword` and `auth.refreshReuse`.
  JWT secrets were generated into your `apps/api/.env` (git-ignored). Cookie `Domain=.localhost` in browsers is
  verified when the frontend login lands (Prompts 12/14).

### Prompt 5 — Platform users, activity monitoring & leads — 2026-12-06
- Files changed: `packages/shared/src/schemas/{common,users,activity,leads}.ts`, `types.ts` (PaginationMeta, PlatformUserDto,
  ActivityDto, LeadDto, LeadAssigneeDto, LeadConversionPrefill), `index.ts`;
  `apps/api/src/modules/{users,activity,leads}/*` (routes, controller, service, schema), `src/routes.ts`,
  `src/lib/{password.ts, activity.ts}`, `src/utils/pagination.ts`, `src/sockets/events.ts` (emitPlatformActivity stub),
  `test/{platform.test.ts, helpers.ts}`. Docs: apps/api/README, SCANZAA.md Part 7 (API map additions below).
- New endpoints beyond the original API map (added to Part 7): `POST /platform/users/:id/reset-password`,
  `GET /leads/:id` (detail drawer), `GET /leads/assignees` (assign picker for admins).
- How to test: `npm test` (43 tests). Manually, log in as your Super Admin, then `GET /api/v1/platform/users`,
  `POST /api/v1/platform/users {name,email,platformRole:"ADMIN"}` (note the tempPassword), `GET /api/v1/platform/activity`,
  `POST /api/v1/leads` as a sales exec, `POST /api/v1/leads/:id/convert` as an admin.
- Verified: typecheck + lint; 17 new tests (Super Admin-only access, create with temp password + login, duplicate email,
  no SUPER_ADMIN creation, search + pagination meta, deactivate → signed out + ACCOUNT_DISABLED, reset password,
  no self delete/deactivate, soft delete → 404, ADMIN sees only own activity, action-prefix filter, sales exec lead
  isolation (404 for others' leads), no reassign by sales exec, admin assignee rules, convert pre-fill + admin-only +
  creates nothing, restaurant-only users blocked); live check as your Super Admin against the dev API.
- Notes / follow-ups: SUPER_ADMINs can't be created from the API (seed only) but another Super Admin can demote,
  deactivate or delete one while at least one other active Super Admin remains. The "last Super Admin" guard is not
  covered by a test (your real seeded Super Admin always exists in the shared DB). Soft-deleted users keep their email,
  so it can't be reused (409). Leads assigned to a deleted sales exec stay assigned until an admin reassigns them.
  `convert` doesn't check slug availability yet — the wizard uses `check-slug` from Prompt 6.
  Found by the full test run: a DELETE intermittently returned 500 because Prisma's 5 s default transaction timeout is
  too tight for the us-east-1 DB (~1 s per round trip from India). `lib/prisma.ts` now sets transaction defaults
  (maxWait 10 s, timeout 15 s) and the error handler maps a transaction timeout (P2028) to 503 SERVICE_UNAVAILABLE.
  Another reason to move the Neon project to Singapore before launch.
  **Test status at commit: 42/43** (one 503 on the us-east-1 link). Re-verified after the move below: 43/43.

### Database move to Singapore + connection fix — 2026-12-06
- Moved Neon to AWS ap-southeast-1 (Singapore): `prisma migrate deploy` + `db:seed` on the new project (same logins).
- Found that `pgbouncer=true` in `DATABASE_URL` made every Prisma query ~4x slower (it turns off prepared-statement
  caching; Neon's pooler supports prepared statements). Measured from India: pooled + flag 480 ms, pooled without flag
  109 ms, direct 93 ms; raw network round trip to Singapore ~125 ms. Removed the flag from `.env`, `.env.example`,
  apps/api/README, `env.ts` comment and SCANZAA.md (Prompt 3 text, Part 10 tip, Part 11).
- Verified: full suite **43/43 twice** (65 s and 55 s, previously 6.5–8 min with failures); dev server restarted on the
  new DB; Super Admin login + users/activity/leads endpoints respond.

### Prompt 6 — Restaurants (websites) — 2026-12-06
- Files changed: `packages/shared/src/{slug.ts (RESERVED_SLUGS, slugSchema, slugProblem, slugify), theme.ts
  (tenantThemeSchema, THEME_PRESETS ×6, contrastRatio, readableTextOn, checkThemeContrast), schemas/restaurants.ts,
  types.ts (Restaurant DTOs), index.ts}`; `apps/api/src/modules/restaurants/*`, `src/lib/tenantUrl.ts`,
  `src/routes.ts`, `src/utils/AppError.ts` (RESTAURANT_UNAVAILABLE), `src/modules/leads/leads.service.ts` (uses shared
  slugify), `prisma/seed.ts` (uses the shared Cyan Fresh preset), `test/restaurants.test.ts`.
  Docs: apps/api/README (Restaurants), SCANZAA.md Part 7 (restaurants row) and Part 8 (presets, contrast pairs, slug rule).
- How to test: `npm test` (59 tests, ~1 min). Manually: `GET /api/v1/public/restaurants/demo` (no login) →
  Demo Bistro + theme + Cache-Control; as Super Admin `GET /api/v1/restaurants`, `GET /restaurants/check-slug?slug=demo`,
  `POST /api/v1/restaurants` with name/slug/theme/owner → note `tempPassword`, log in as that owner.
- Verified: typecheck + lint; 16 new tests (6 presets valid with zero contrast warnings, WCAG maths, check-slug
  invalid/reserved/taken/available + admin-only, create with new owner → temp password login + membership + activity,
  link existing user, refuse team email / taken / reserved slug / bad theme colour, sales exec can't create,
  lead → WON + no second convert + sales-exec list scoping, member read vs stranger 403, owner edits info/theme with
  warnings but not slug/status, manager can't edit theme, public endpoint DRAFT/ACTIVE/SUSPENDED/unknown + cache header
  + only public fields, admin slug change + search, soft delete hides everywhere and keeps slug, hard delete rules);
  full suite 59/59; live check on the dev API (public demo, list, check-slug).
- Decisions (recorded in SCANZAA.md): slug can't start/end with a hyphen (DNS label); only platform admins can change a
  slug; PATCH info uses the "Edit theme / ordering mode" permission (OWNER + admins); restaurants can only be owned by
  restaurant-only accounts (not Scanzaa team emails); sales execs list restaurants from their own leads (Assumption 6);
  public 404 code RESTAURANT_UNAVAILABLE distinguishes "temporarily unavailable" from "not found".
- Follow-ups: Part 4 says the tenant layout is "revalidated on theme save" — the frontend (Prompt 18) should use a short
  revalidate or a revalidation hook; the API side only sends Cache-Control (60 s). `customDomain` isn't editable yet
  (Part 4 "later").

### Prompt 7 — Staff management — 2026-12-06
- Schema (approved): `Order.servedAt`, `Order.servedById` (+ relation `servedBy`, SetNull) and indexes
  `[restaurantId, waiterId, createdAt]`, `[restaurantId, servedById, servedAt]`; migration `order_served_fields`.
- Files changed: `packages/shared/src/{permissions.ts (canManageStaffRole, assignableRestaurantRoles),
  schemas/staff.ts, types.ts (StaffMemberDto, CreateStaffResult, StaffStatsDto), index.ts}`;
  `apps/api/src/modules/staff/{staff.routes,staff.controller,staff.service,staff.schema}.ts`, `src/utils/time.ts`
  (IST day start / ranges), `src/routes.ts` (mounted before `/restaurants`), `prisma/schema.prisma` + migration,
  `test/staff.test.ts`. Docs: apps/api/README (Staff), SCANZAA.md Part 6 note.
- Endpoints: `GET/POST /restaurants/:rid/staff`, `PATCH/DELETE /restaurants/:rid/staff/:memberId`,
  `GET /restaurants/:rid/staff/:memberId/stats?range=today|7d|30d`.
- How to test: `npm test` (76 tests, ~1.5 min). Manually: log in as `owner@demo.scanzaa.in` →
  `GET /api/v1/restaurants/<rid>/staff` (rid from `/auth/me` memberships) → 4 members; `POST` the same URL with
  `{name, email, role:"WAITER"}` → note `tempPassword`; log in as `waiter@demo.scanzaa.in` → staff list is 403,
  own `/staff/<waiterMemberId>/stats?range=7d` is 200, someone else's stats is 403.
- Verified: typecheck + lint; 17 new tests (role rules, owner adds manager with temp password + activity log, manager
  adds waiter but not manager/owner, only admins add owners, waiter/chef refused, link existing account + no rename when
  they work elsewhere + duplicate 409 with memberId, team email 409, list role filter + search, tenant isolation 403/404,
  manager can't edit owner/manager or promote to manager, manager edits waiter, no self role change/removal, last active
  owner protected, deactivated member loses access + logged, stats today/30d values, waiter own-only, manager reads
  others, chef 403, bad range 400); full suite 76/76; live check on the dev API with the demo accounts.
- Decisions: only Super Admin/Admin can add or promote to OWNER (Prompt 7 lists MANAGER/WAITER/CHEF for owners); an
  OWNER can edit/deactivate a co-owner; a restaurant always keeps at least one active OWNER (409); nobody changes their
  own role or removes themselves (400); name/phone of a member can only be edited here when the account belongs to this
  restaurant alone (else 409, they edit it themselves); an existing restaurant-only account with the email is linked
  (no new password); DELETE deactivates the membership (account + history kept). Guards run before body validation
  (authenticate → role → permission → validate). Stats: ranges start at IST midnight (today; 7d = today + 6 days;
  30d = today + 29 days); "taken" = orders with `waiterId` (cancelled counted separately, value excludes cancelled);
  "served" + average use `servedById/servedAt` — Prisma `aggregate`/`count` plus one SQL query for the average (Prisma
  can't average a date difference). Prompt 10 must set `servedAt/servedById` when an order moves to SERVED.
- Notes: dev logs sometimes show "Error in PostgreSQL connection: Closed" — Neon's pooler closing idle connections;
  Prisma reconnects on the next query, harmless.

### Prompt 8 — Menu (categories & dishes) + uploads — 2026-12-06
- Schema (approved): `MenuCategory.deletedAt` (soft delete); migration `menu_category_deleted_at`.
- Deps: multer 2, sharp 0.35 (+ @types/multer).
- Files changed: `packages/shared/src/{schemas/menu.ts, types.ts (MenuCategoryDto, DishDto, PublicMenuDto,
  UploadedImageDto), index.ts}`; `apps/api/src/modules/menu/*`, `src/modules/uploads/*`, `src/lib/uploads.ts`,
  `src/sockets/events.ts` (emitDishAvailability stub), `src/modules/restaurants/restaurants.service.ts`
  (publicRestaurantId), `src/config/env.ts` (UPLOAD_PUBLIC_URL now required), `src/app.ts` (/uploads static outside
  production), `src/routes.ts`, `test/{setup.ts (temp UPLOAD_DIR), menu.test.ts, uploads.test.ts}`, `.env.example`.
  Docs: apps/api/README (Menu & uploads), SCANZAA.md Part 6 note and Part 7 uploads row.
- Endpoints: `GET/POST /restaurants/:rid/categories`, `PATCH /categories/reorder`, `PATCH/DELETE /categories/:id`;
  `GET/POST /restaurants/:rid/dishes`, `PATCH /dishes/reorder`, `PATCH/DELETE /dishes/:id`,
  `PATCH /dishes/:id/availability`; `GET /public/restaurants/:slug/menu`; `POST /uploads/image?restaurantId=`.
- How to test: `npm test` (92 tests, ~2 min). Manually: `GET /api/v1/public/restaurants/demo/menu` (no login) →
  Starters/Mains/Beverages; log in as `owner@demo.scanzaa.in` → `GET /api/v1/restaurants/<rid>/dishes`; log in as
  `chef@demo.scanzaa.in` → `PATCH …/dishes/<id>/availability {"isAvailable":false}` works, `PATCH …/dishes/<id>` is 403;
  upload: `curl -b <cookies> -F "file=@photo.jpg" "http://localhost:4000/api/v1/uploads/image?restaurantId=<rid>"`
  → open the returned `url`.
- Verified: typecheck + lint; 16 new tests (category create + unique name + logged, waiter/chef read-only, stranger 403,
  reorder full-list rules, category delete blocked by dishes then soft-deleted and name reusable, dish defaults +
  append order, price/spice/category/image validation, update + move + logged old values, list filters + pagination,
  chef sold-out yes / waiter no / chef edit no, dish reorder, **tenant isolation: manager of B gets 403 on A's URLs and
  404 for A's ids on B's URLs, nothing changed**, public menu order/sold-out/hidden/deleted/empty + DRAFT 404) and
  4 upload tests (resize to 1200×600 webp saved + served with CORP + logged, no enlarging, fake/gif/missing/over-2 MB,
  401/403/403/path-traversal 400); full suite 92/92; live check on the dev API with the demo accounts (image removed after).
- Decisions: reading the menu is open to every active member (waiters and chefs need it); uploads need `menu.manage`
  (covers dish photos, logo and hero for OWNER/MANAGER/admins); upload `restaurantId` goes in the query so guards run
  before the 2 MB body is read; dish `imageUrl` must be an upload of the same restaurant (no hotlinking); public menu
  hides inactive and empty categories and keeps sold-out dishes; public menu cache is 30 s (live sold-out updates come
  with Prompt 11).
- Follow-ups: the Add Website wizard (Prompt 16) uploads a logo/hero before the restaurant exists — either create the
  restaurant as DRAFT first and upload after, or add a platform-admin upload folder then. Old images are never deleted
  when a dish's image changes (cleanup job later). Production Nginx must serve `/uploads` (Prompt 21).

### Prompt 9 — Tables & QR codes — 2026-12-07
- No schema change. Deps: qrcode, pdfkit (+ @types/qrcode, @types/pdfkit).
- Files changed: `packages/shared/src/{schemas/tables.ts, types.ts (TableDto, BulkCreateTablesResult, PublicTableDto),
  index.ts}`; `apps/api/src/modules/tables/*`, `src/lib/qr.ts`, `src/utils/AppError.ts` (TABLE_UNAVAILABLE),
  `src/routes.ts`, `test/tables.test.ts`. Docs: apps/api/README (Tables & QR codes), SCANZAA.md Part 7 tables row.
- Endpoints: `GET/POST /restaurants/:rid/tables`, `POST /tables/bulk`, `PATCH/DELETE /tables/:id`,
  `POST /tables/:id/regenerate-qr`, `GET /tables/:id/qr.png|qr.svg`, `GET /tables/qr-sheet.pdf`,
  `GET /public/tables/:qrToken`.
- How to test: `npm test` (104 tests, ~2 min). Manually: log in as `manager@demo.scanzaa.in` →
  `GET /api/v1/restaurants/<rid>/tables` (T1–T5) → open `…/tables/<id>/qr.png` and `…/tables/qr-sheet.pdf` in the
  browser (same cookies) → the QR points at `http://demo.localhost:3000/t/<token>`. `GET /api/v1/public/tables/<token>`
  (no login) returns the restaurant, the table and `openSessionId` (this opens a session for that table).
- Verified: typecheck + lint; 12 new tests (create + token + QR url + case-insensitive unique + logged, waiter list-only,
  bulk create/skip/natural order/pagination/prefix rules, update + conflict + validation, delete unused vs 409 with
  history, regenerate kills the old token + logged, PNG 600 px / SVG / download header / waiter 403, A4 sheet pages
  (6 per page) + active-only + ids + logo + foreign id 404, tenant isolation 403/404 with nothing changed, public scan
  payload + no-store + reused session + occupied in staff list, 5 simultaneous scans → 1 session, disabled table
  TABLE_UNAVAILABLE, WAITER_ONLY opens no session, DRAFT restaurant, bad/unknown token); full suite 104/104; live check
  on the dev API (list, QR PNG, PDF sheet checked visually, unknown token) without scanning real demo tables.
- Decisions: any member can list tables (waiter grid); a scan in WAITER_ONLY mode doesn't open a session (otherwise a
  customer looking at the view-only menu would mark the table occupied); only never-used tables can be deleted (deleting
  a table would cascade-delete its sessions and orders); bulk create skips existing labels instead of failing; QR
  black-on-white (not theme colours) for reliable scanning; the sheet only embeds logos from our own uploads (no
  server-side fetching of remote URLs).
- Follow-ups: closing a session (`POST …/tables/:id/close-session`) arrives with orders in Prompt 10. PDF uses Helvetica
  — restaurant names in Hindi/other scripts need an embedded Unicode font (e.g. Noto Sans) later.

### Prompt 10 — Orders — 2026-12-07
- No schema change (uses `Order.servedAt/servedById` from Prompt 7).
- Files changed: `packages/shared/src/{orders.ts (transition map, canTransitionOrder, item transitions, taxFor),
  schemas/orders.ts, types.ts (OrderDto, PublicOrderDto, PublicSessionOrdersDto, BillSummaryDto, CallWaiterResult),
  index.ts}`; `apps/api/src/modules/orders/*`, `src/modules/tables/tables.service.ts` (lockTableSessions,
  openSessionTx), `src/modules/restaurants/restaurants.service.ts` (hard delete removes orders first),
  `src/sockets/events.ts` (order/item/table-called stubs), `src/utils/{time.ts (istDateString, dateOnly),
  AppError.ts (ORDERING_DISABLED, DISH_UNAVAILABLE)}`, `src/routes.ts`, `test/{orders.test.ts, helpers.ts}`.
  Docs: apps/api/README (Orders), SCANZAA.md order lifecycle notes + Part 7 orders/public rows.
- How to test: `npm test` (120 tests, ~3 min). Manually (this creates orders on the demo restaurant):
  as manager `GET /api/v1/restaurants/<rid>/tables` → take T1's `qrToken` →
  `POST /api/v1/public/tables/<qrToken>/orders {"items":[{"dishId":"<id from /public/restaurants/demo/menu>","quantity":2}]}`
  → as manager `PATCH …/orders/<id>/status {"status":"ACCEPTED"}` → as chef `PREPARING`, `READY` → as waiter `SERVED`
  → `POST …/tables/<T1 id>/close-session` → bill. Track with `GET /api/v1/public/sessions/<sessionId>/orders?qrToken=<qrToken>`.
- Verified: typecheck + lint; 16 new tests (server-side pricing + tax + snapshot + numbering + same session + phone
  hidden from public, unavailable/deleted/hidden-category/foreign dishes 409, WAITER_ONLY / disabled table / DRAFT /
  unknown QR, 6 concurrent orders → numbers 1–6 and one session + yesterday's numbers ignored, rate limits per IP and
  per QR, waiter order ACCEPTED + logged, chef/admin can't take orders + foreign table 404 + CUSTOMER_ONLY 403,
  transition map + every role rule + servedBy, cancel reason + final, simultaneous updates → one 409, item statuses
  drive PREPARING/READY + foreign item 404, close-session blocked → bill totals without cancelled + COMPLETED + new
  session after, list filters + tenant isolation, tracking token + 2 h window, call-waiter 1/min, hard delete with
  orders); full suite 120/120; live check without creating demo orders (chef lists, chef can't take orders,
  validation, call-waiter + its 429).
- **Bug fixed in Prompt 6 code:** hard-deleting a restaurant that has orders failed (`OrderItem_dishId_fkey`): Postgres
  checks the NO ACTION OrderItem → Dish key when the cascaded dish delete finishes, before Restaurant → Order →
  OrderItem has cascaded. The hard delete (and test cleanup) now deletes the restaurant's orders first; regression test added.
- Decisions: waiter-taken orders start ACCEPTED (taken in person) while QR orders start PLACED and need an OWNER/MANAGER
  to accept (Prompt 10 doesn't give CHEF the accept step); the first item started moves the order to PREPARING;
  READY at order level marks all items READY; cancelling is allowed up to READY (not after SERVED); close-session is
  refused while any order is in progress and is allowed for OWNER/MANAGER/WAITER (`order.markServed`); public session
  tracking requires `?qrToken=` (session ids alone aren't secret) and hides phone numbers and staff names; staff
  order lists are open to every restaurant role (matrix "View live orders"); public 404s reuse the restaurant/table codes.
- Follow-ups for Prompt 11: wire the emit stubs (order:created/updated, orderItem:updated, table:called,
  dish:availability) and the session room check (`join:session` with sessionId + qrToken, same rule as tracking).

### Prompt 11 — Realtime with Socket.io — 2026-12-07
- No schema change. Deps: socket.io, @socket.io/redis-adapter, redis (node-redis); dev: socket.io-client.
- Files changed: `packages/shared/src/{realtime.ts (SOCKET_PATH, rooms, event/ack types), schemas/realtime.ts,
  orders.ts (toPublicOrder), index.ts}`; `apps/api/src/sockets/{io.ts, handlers.ts, instance.ts, events.ts}`,
  `src/server.ts` (initSockets before listen — top-level await —, closeSockets on shutdown),
  `src/modules/orders/orders.service.ts` (findTrackableSession, shared toPublicOrder), `test/realtime.test.ts`,
  `.env.example`. Docs: apps/api/README (Realtime + Nginx sticky sessions), SCANZAA.md "Realtime rooms".
- How to test: `npm test` (129 tests, ~3 min). Live: with `npm run dev` running, a socket.io client on
  `http://localhost:4000` with `path: '/socket'` and the login cookie → `emitWithAck('join:restaurant', {restaurantId})`;
  then toggle a dish sold-out as the chef or call the waiter from a table QR and watch the events arrive.
- Verified: typecheck + lint + API production build (top-level await OK); 9 new tests over real WebSockets (rooms per
  role incl. admin, guest/stranger/invalid payload/forged cookie refused, deactivated member refused, session room needs
  the table token, order:created to staff + kitchen + customer with phone hidden and nothing to another restaurant,
  order:updated + orderItem:updated + auto READY to all three, table:called staff only, dish:availability to menu
  viewers + kitchen, activity:new to super admins only, auth:expired + disconnect when the token expires); full suite
  129/129; live check on the dev API with the demo chef, waiter and a guest (one dish toggled and restored, T5 called).
- Decisions: the kitchen room also receives `order:updated` (to see accepted/cancelled orders) and the staff room gets
  `orderItem:updated` and `dish:availability`; platform admins may join both restaurant rooms (view-only, matrix
  "View live orders"); an extra public `restaurant:{id}:menu` room (`join:menu {slug}`) carries `dish:availability`
  to the tenant site; customer rooms get the public order view; staff sockets are disconnected at access-token expiry
  with `auth:expired` (the frontend socket client in Prompt 12 must refresh and reconnect); SUPER_ADMIN joins
  `platform:admins` automatically (ADMIN doesn't — its activity view is "own"); without `REDIS_URL` no adapter (a warning
  is logged in production).
- Not verified: the Redis adapter path (no Redis locally) — it only runs when `REDIS_URL` is set; check it on the VPS
  in Prompt 21.

### Prompt 12 — Frontend foundation & design system — 2026-12-07
- No schema or API change. Web deps: axios, @tanstack/react-query, react-hot-toast, socket.io-client, lucide-react,
  clsx, tailwind-merge.
- Files changed (all in `apps/web`): `src/app/{globals.css (tokens, shine, dialog backdrop, keyframes), fonts.ts,
  layout.tsx, providers.tsx, (dev)/ui-kit/{page.tsx, UiKit.tsx}}`; `src/components/ui/{Button, Slot, Spinner, Field,
  Input, Textarea, Select, Switch, Badge, Card, Skeleton, EmptyState, Avatar, Modal, Drawer, useDialog, ConfirmDialog,
  Tabs, DataTable, ColorPicker, ToastLayer, index}`; `src/lib/{cn, env, toast, api, query, socket, auth}`;
  `.env.example` (NEXT_PUBLIC_SHOW_UI_KIT); README. Docs: SCANZAA.md Part 8 (implementation + contrast rule) and Part 11.
- How to test: `npm run dev`, open http://localhost:3000/ui-kit. Try every button and toast; open the modal (focus goes
  to the Name field; Esc closes and focus returns), both drawers and the danger confirm; sort and page the table; type
  a hex in the colour picker and watch the contrast badge; "Join demo menu room" should print `joined
  restaurant:…:menu`. Resize to 360 / 768 / 1024 / 1440 px. Signed out, the auth section shows "Signed out" (no
  redirect); after logging in (Prompt 14's page, or the API) it shows your name and permissions.
- Verified: typecheck + lint (whole monorepo) + prettier; `next build` (dev stopped, `.next` deleted after); in the
  built-in browser at desktop and 360 px: tokens and fonts, all variants, toasts above an open modal, Esc + focus
  return + scroll unlock, focus on the first field / on Cancel, full-width drawer on phones, no horizontal overflow,
  table sort (`aria-sort`) and paging, `/auth/me` 401 → one refresh → signed out with no redirect, socket join over
  WebSocket.
- Decisions: primary buttons and links use **brand-700** (white on brand-500/600 fails 4.5:1); `@theme static` so
  every token exists as a CSS variable; Modal/Drawer/Confirm on the native `<dialog>` (no UI library), toasts in a
  top-layer popover re-raised when a dialog opens; `asChild` via a small in-house `Slot` (no Radix); Switch, Tabs
  triggers, colour swatches and the Slot are form/tab controls, not action buttons, so they don't use `<Button>`;
  ConfirmDialog focuses Cancel first (safer for deletes); `AuthProvider` is not in the root layout (tenant sites
  must not call `/auth/me`) — dashboard layouts mount it in Prompt 14; `usePermission(p)` without a restaurantId
  checks only the platform role; `/ui-kit` 404s in production unless `NEXT_PUBLIC_SHOW_UI_KIT=true`; dropped the
  custom `X-Requested-With` header (the API's CORS doesn't allow it, and it isn't needed).
- Not verified: the signed-in paths (401 → refresh → retry of the original request, `auth:expired` → reconnect →
  re-join) in the browser; they need the login page from Prompt 14. The refresh path is covered on the API side by
  the auth tests.

### Prompt 13 — Landing page — 2026-12-10
- No schema or API change. Web deps: gsap, @gsap/react. Shared: new zod-free entry `@scanzaa/shared/color`
  (`src/color.ts`; contrast helpers moved out of `theme.ts` and still re-exported from the root) + `sideEffects: false`.
- Files changed: `apps/web/src/app/{(marketing)/{layout,page,opengraph-image}.tsx, sitemap.ts, robots.ts, layout.tsx
  (metadataBase, smooth scroll)}`; `src/components/landing/{Navbar, Footer, Logo, nav, Hero, HeroPhone, HeroMotion,
  PhoneFrame, Features, HowItWorks, OrderingModes, Roles, ThemeShowcase, Pricing, Faq, CtaBand, Reveal,
  SectionHeading, art/FoodArt}`; `src/config/{site,pricing}.ts`; `src/lib/{gsap.ts, env.ts (siteUrl, appUrl)}`;
  `src/components/ui/ColorPicker.tsx` (colour import); `packages/shared/{src/color.ts, src/theme.ts, tsup.config.ts,
  package.json}`. Docs: SCANZAA.md Part 2 + Part 8, apps/web README.
- How to test: `npm run dev` → http://localhost:3000. Check the hero floats (and follows the mouse on desktop),
  sections fade in on scroll, the how-it-works line fills as you scroll, the Customer / Waiter / Both toggle swaps the
  phone, theme presets and the colour picker recolour the sample card, FAQ opens, "Get a demo" opens an email draft,
  "Log in" points to http://app.localhost:3000/login (page comes in Prompt 14). Below 1024 px use the ☰ menu
  (Esc closes it). Also open /robots.txt, /sitemap.xml and the OG image (link in the page `<head>`). With "reduce
  motion" on in the OS, nothing moves.
- Verified: typecheck, lint, prettier, 129/129 tests, `next build` (`/` static, 129 kB first-load JS, down from 204 kB
  in the first draft); in the built-in browser at 1024, 746, 375 and 360 px: no horizontal scroll at any scroll position,
  no floating art over the hero text, all 43 reveal elements end visible, mode toggle + theme recolour + drawer
  (focus moves to the first link, Esc closes, focus returns, scroll lock) work. Lighthouse mobile (production build):
  accessibility 100, best practices 100, SEO 100, CLS 0.
- **Not met / not verified:** Lighthouse mobile performance ≥ 90. This machine's load swings a lot (Lighthouse CPU
  benchmark 560–2900 between runs): on quiet runs the score was 82–88 (TBT 30–250 ms), on loaded runs 51–59. What
  remains is mostly the shared React/Next runtime and the simulated slow-4G first paint (FCP ≈ 2.3 s). Re-measure with
  PageSpeed Insights on the real server (Prompt 21). If still under 90, options: move QueryClient/Toaster/Confirm
  providers out of the root layout (the landing doesn't use them), or drop the hero's ₹-only font subset.
- Decisions: hero art is hand-made SVG (no photo licensing); GSAP loads lazily on idle through `useIdleGsap` (same
  context/cleanup model as `useGSAP`, which stays available for dashboards); content is visible before GSAP loads and
  sections already on screen are never hidden and re-shown; all motion sits behind `prefers-reduced-motion:
  no-preference`; the mobile drawer is a sibling of `<header>` (the scrolled header's backdrop-filter made it the
  containing block of the fixed drawer: 1051 px page width and a 64 px tall drawer); "Get a demo" = mailto (no public
  lead endpoint); copy only claims what the product does (pay at counter, regenerable QR, sold-out live updates);
  tried Next's experimental `inlineCss` — no measurable gain, reverted.

### Prompt 14 — Auth pages & dashboard shell — 2026-12-11
- No schema change (`User.mustChangePassword` and `/auth/me`'s flag already existed). No API code change.
- **Dev topology change (needs your `.env`s — I already updated both):** browsers treat every `*.localhost` host as
  a separate site, so cookies the API set on `localhost:4000` never reached `app.localhost:3000` (checked in Chrome:
  a `Domain=.localhost` cookie is not sent to `app.localhost`). The browser now calls the API through the Next
  server: `apps/web/.env` → `NEXT_PUBLIC_API_URL=/api/v1`, `NEXT_PUBLIC_SOCKET_URL=` (empty), new
  `API_INTERNAL_URL=http://localhost:4000`; `apps/api/.env` → `COOKIE_DOMAIN=` (empty). Production is unchanged in
  shape (`https://api.scanzaa.in`, `COOKIE_DOMAIN=.scanzaa.in`).
- Files changed — web: `src/middleware.ts` (new); `next.config.ts` (dev proxy for `/api/v1`, `/socket/`, `/uploads`;
  `skipTrailingSlashRedirect` because socket.io polls `/socket/?…`); `src/lib/{session.ts, server-session.ts}` (new),
  `lib/auth.tsx` (`AuthProvider initialUser`, `signOut()`), `lib/env.ts` (relative API URL, same-origin socket);
  `src/app/(auth)/{layout, login/{page,LoginForm}, refresh/{page,RefreshSession}, home/page, change-password/{page,
  ChangePasswordForm}, select-restaurant/page, account/page, error}.tsx`; `src/app/(platform)/{error.tsx,
  dashboard/{layout, page, [...section]/page}.tsx}`; `src/app/(restaurant)/{error.tsx, r/[restaurantId]/{layout, page,
  [...section]/page}.tsx}`; `src/app/sites/[slug]/page.tsx` (placeholder until Prompt 18);
  `src/components/auth/{AuthCard, PasswordInput, SignOutButton}.tsx`; `src/components/dashboard/{nav.ts,
  DashboardShell, Breadcrumbs, UserMenu, ComingSoon, RouteError}.tsx`; `src/components/ui/Menu.tsx` (+ barrel);
  landing components now import UI by file (barrel was pulling the dashboard UI into the landing bundle). Deps:
  react-hook-form, @hookform/resolvers, zod (web). Shared: `tsup.config.ts` no longer cleans `dist/` in watch mode
  (the API crashed at `npm run dev` start with "Cannot find module …/shared/dist/index.js" — an existing race).
  Env/docs: `apps/web/.env.example`, `apps/api/.env.example`, SCANZAA.md Parts 4, 9, 11, apps/web README.
- How to test (`npm run dev`):
  1. http://app.localhost:3000 → `/home` → `/refresh` → `/login`. A wrong password shows a toast and clears the field.
  2. Log in as the seeded super admin → `/dashboard`: sidebar shows Overview, Restaurants, Leads, Admins & sales,
     Activity log. Collapse the sidebar and reload: it stays collapsed. Account menu (top right) works with the keyboard.
  3. Log in as `owner@demo.scanzaa.in` → `/r/{demo id}` (Overview, Live orders, Tables, Kitchen, Menu, Tables & QR,
     Staff, Settings). `waiter@demo.scanzaa.in` → straight to Tables; on a phone-width window a bottom bar shows Tables,
     My orders and Account; `/r/{id}/staff` says "You don't have access"; `/dashboard` sends them back.
     `chef@demo.scanzaa.in` → Kitchen.
  4. A user created with a temporary password (Prompt 5/7 APIs) is sent to "Choose a new password" and can't open any
     other page until they change it.
  5. http://localhost:3000/dashboard redirects to the app host; http://demo.localhost:3000 shows the tenant placeholder;
     http://localhost:3000/sites/demo is a 404.
  Section pages are placeholders ("This screen is on its way"); Prompts 15, 17 and 19 replace them.
- Verified: typecheck, lint, prettier, 129/129 tests, `next build` (landing first-load JS **124 kB**, down from 129 kB).
  With throwaway `@test.scanzaa.local` users (created and deleted by a scratch script; seeded passwords never typed): admin,
  owner, waiter, chef+manager in two restaurants, a must-change-password user and a user with no restaurant — login
  redirects, picker, "No restaurant yet", forced password change (mismatch error, then success → continues), role
  menus, 403 and 404 cases, logout (`/auth/me` → 401), the refresh-cookie path (no access cookie → `/refresh` →
  `/auth/refresh` 200 → page 200), `?next=//evil.example` ignored, cookies host-only on `app.localhost`, socket.io
  polling **and** WebSocket through the proxy (authenticated connect), drawer menu and bottom bar at 375 px, sidebar at
  1280 px, no horizontal scroll.
- Decisions: tenant folder `app/sites/[slug]` (open question 8); guards are server-side in layouts *and* pages
  (pages re-check the section's permission because a layout doesn't know which child is rendering); users without
  access to a restaurant get a 404, not a 403, so restaurant ids can't be probed; a section the role can't use shows
  "You don't have access" (same matrix as the API); waiter/chef index pages redirect to their own screen; nav labels
  "Tables" (waiter app) vs "Tables & QR" (management) — rename later if confusing; the user menu offers "Switch
  restaurant" only when the user has more than one place to go.

### Prompt 15 — Super Admin / Admin / Sales screens — 2026-12-11
- No schema change. One new read-only API endpoint for the overview counts (no mutation, so no ActivityLog).
- Files changed — API: `src/modules/overview/{overview.service, overview.controller, overview.routes}.ts` (new,
  `GET /platform/overview`), `src/routes.ts`, `test/overview.test.ts` (3 tests); `tsconfig.json` (Prettier only).
  Shared: `PlatformOverviewDto` in `types.ts`. Web: `src/app/(platform)/dashboard/{page, team/page, activity/page,
  restaurants/page, leads/page}.tsx`; `src/components/platform/{PlatformOverview, StatCard, TeamManager,
  TeamMemberModal, TempPasswordModal, CopyField, ActivityLog, JsonView, RestaurantsList, LeadsBoard, LeadForm,
  labels, leadPrefill}.ts(x)`; `src/components/ui/Pagination.tsx` (+ barrel); `ui/Menu.tsx` (fixed positioning so
  row menus aren't clipped by the table's scroll box, flips upwards, closes on scroll); `src/lib/{format, hooks}.ts`
  (new), `lib/socket.ts` (`useSocketConnected`), `lib/server-session.ts` (`requirePlatformPermission`).
  Docs: SCANZAA.md (API map row, Prompt 16 hand-off note), apps/web README (platform screens, Pagination, lib).
- How to test (`npm run dev`, log in as the seeded super admin at http://app.localhost:3000):
  1. **Overview** (`/dashboard`): restaurant counts by status, orders today, active team, leads by stage, recent
     activity. Cards link to their pages.
  2. **Admins & sales**: "Add member" → the temporary password shows once with Copy buttons. Row menu (⋯) → Edit,
     Reset password (confirm → new temporary password), Deactivate / Activate. Search and the role/status filters
     work. Your own row has only Edit, and its role can't be changed.
  3. **Activity log**: "Live" dot at the top right. In a private window, log in as anyone: the sign-in appears at
     once with a "New" badge. Try the Who / What / Restaurant / date filters; with a filter on, new actions show a
     "Refresh" bar instead. "Details" opens the drawer with the JSON meta.
  4. **Restaurants**: search, status filter, Cards / Table toggle (remembered). ⋯ → Open dashboard, Edit theme &
     details (placeholder until Prompt 16), Publish (draft) / Suspend / Reactivate with a confirm and a toast.
  5. **Leads**: "New lead" (choose a sales executive). Drag a card to another column, or ⋯ → Move to. Click a card
     → drawer: edit fields and notes, Save. "Convert to website" → `/dashboard/restaurants/new?lead=…` (placeholder
     until Prompt 16).
  6. As an **admin**: no Admins & sales page ("You don't have access"), the activity log shows only their own
     actions (no live updates). As a **sales executive**: Overview shows only their leads and restaurants; Leads shows
     only their own; Admins & sales and Activity log say "You don't have access".
- Verified: typecheck, lint, prettier, 132/132 tests, `next build` (landing first-load JS still 124 kB). In the browser
  pane (your seeded Super Admin session was already signed in, so I used it and changed only throwaway records):
  overview, team table, reset password + temporary password dialog, live activity row from a separate API sign-in,
  meta viewer, action filter, publish from the card menu, table view, drag a lead to another column (saved),
  edit a lead's notes, convert → wizard route. Sales Exec guards checked against the server-rendered pages. Throwaway
  `@test.scanzaa.local` users, leads, the restaurant and their activity rows were deleted afterwards.
- Decisions: activity "What" filter offers action groups (the API matches by prefix: `order` also matches
  `orderItem`); Admins have no live activity (the API emits `activity:new` only to Super Admins — unchanged); the
  leads board loads up to 500 leads (5 pages of 100) and asks to search past that; Sales Execs open restaurants
  from the restaurant list only (the restaurant dashboard admits members plus Super Admin / Admin, as before);
  "Publish" is offered for drafts next to Suspend / Reactivate because they use the same status endpoint.

### Prompt 15 fix — shared dist emptied while dev runs — 2026-12-11
- Problem: with `npm run dev` running, `npm run typecheck` or `npm run build` rebuilt `packages/shared` with tsup's
  `clean`, which empties `dist/` first; the web dev server then showed "Failed to read source code from
  …/packages/shared/dist/index.js" (and the API restarted on the missing file).
- Fix: `packages/shared/tsup.config.ts` → `clean: false` always (files are overwritten in place; an unused old
  `chunk-*.js` is harmless, `dist/` is git-ignored). New `npm run clean -w @scanzaa/shared` to wipe `dist/` by hand.
- How to test: with `npm run dev` running, run `npm run typecheck` in another terminal → no error in the dev log or
  the browser overlay (reload the page once if the old overlay is still showing).
- Verified: typecheck + two more shared builds during dev; no read errors, pages 200.

### Prompt 16 — "Add Website" wizard with live theme customizer — 2026-12-11
- No schema or API change (create, check-slug, theme, upload and convert endpoints already existed).
- Files changed — web: `src/app/(platform)/dashboard/restaurants/{new/page, [restaurantId]/edit/page,
  [restaurantId]/page}.tsx`; `src/components/restaurant-wizard/{RestaurantWizard, Steps, SlugField, ImagePicker,
  WizardResult, model}.ts(x)`; `src/components/tenant/{fonts, theme}.ts, {TenantRoot, TenantButton, TenantHeader,
  TenantHero, MenuParts, TenantPreview}.tsx` (new — Prompt 18 builds `/sites` from these); `src/app/globals.css`
  (`.t-btn` tenant button rules). Docs: SCANZAA.md (Prompt 16 notes), apps/web README (wizard + tenant section).
- How to test (`npm run dev`, seeded super admin at http://app.localhost:3000):
  1. Restaurants → **Add website**. Type a name: the web address fills in and says "Available · {slug}.localhost:3000".
     Change it to `demo` → Next is blocked ("Another restaurant already uses this address").
  2. Ordering: pick one of the three cards. Branding: choose a logo and a hero image (≤ 2 MB); the hero title starts
     as the name. The live preview appears (beside the form from 1280 px, below it on smaller screens).
  3. Theme: click presets, change colours, corners, button style, shine, fonts, menu layout and hero style — the
     preview updates at once. Make "Muted text" light grey → a "hard to read" warning with ratios. Desktop / Phone
     toggle.
  4. Owner: name + email → **Publish** (or **Save as draft**). The result screen shows the site address, the owner's
     temporary password once (Copy buttons) and the QR-sheet note. The logo and hero are on the restaurant.
  5. Restaurants → ⋯ → **Edit theme & details**: four steps, any step reachable, **Save changes** on every step; only
     what changed is saved. Drafts get **Save & publish** on the last step.
  6. Leads → open a lead without a website → **Convert to website**: the wizard opens pre-filled (name, address,
     phone, owner). Saving links the restaurant to the lead and marks the lead Won.
- Verified: typecheck, lint, prettier, 132/132 tests (no web unit-test runner yet — Prompt 20), `next build` (wizard
  pages 217 kB first load; landing still 124 kB). In the browser pane with throwaway data (your super admin session;
  `e2e-*` restaurants and `@test.scanzaa.local` owners/lead, all deleted afterwards with their activity rows and upload
  folder): name → address auto-fill and live check, taken address blocked, step navigation, logo + hero upload after
  create (1.4 MB PNG stored as WebP, attached to theme and `logoUrl`), preset switch, contrast warnings, phone
  preview, publish result screen, edit (only `orderingMode` saved), convert-from-lead → draft linked to the lead, 375 px
  layout with no sideways scroll.
- Decisions: images upload after create (the upload API needs a restaurant id) — no API change; the edit route also
  serves "Edit theme & details" from the restaurants list; owners/staff are managed in Prompt 17, so edit mode has no
  Owner step; tenant UI uses its own `TenantButton` (shine from the theme's `button.shine`), dashboards keep
  `<Button>`; preview shows a sample menu, labelled "sample menu", never real data; the preview is a picture (inert).

### Prompt 17 — Restaurant dashboard: menu, tables, staff — 2026-12-11
- API: new `GET /restaurants/:rid/analytics/summary?range=` (it was in the Part 7 API map but not built yet; the
  Overview needs it). Files: `apps/api/src/modules/analytics/*`, `src/routes.ts`, `test/analytics.test.ts`;
  shared `schemas/analytics.ts` + `RestaurantAnalyticsDto` / `TopDishDto` in `types.ts`. No schema change.
- Web, new: `src/app/(restaurant)/r/[restaurantId]/{menu,tables,staff,settings}/page.tsx`;
  `src/components/restaurant/{RestaurantOverview, SortableList, RangePicker}.tsx, orderLabels.ts`,
  `menu/{MenuManager, CategoryPanel, DishDrawer}.tsx`, `tables/{TablesManager, TableForms, BillModal}.tsx`,
  `staff/{StaffManager, StaffModal, WaiterPerformance}.tsx`; `src/lib/uploads.ts`.
- Web, changed: `r/[restaurantId]/page.tsx` (real Overview), `lib/server-session.ts` (`restaurantSection`),
  `lib/format.ts` (`formatPrice` moved here, `plural` irregular form), `components/tenant/theme.ts` (re-export),
  `components/dashboard/ComingSoon.tsx` (`PageHeader actions`), `RestaurantWizard.tsx` (upload helper moved to
  `lib/uploads.ts`; "Save & publish" only with `restaurant.suspend`), `app/globals.css` (bill print rule).
  Docs: SCANZAA.md (Prompt 17 notes), apps/api and apps/web READMEs.
- How to test (`npm run dev`; sign in as an owner, or as the super admin and open a restaurant from Restaurants →
  ⋯ → Open dashboard, i.e. http://app.localhost:3000/r/{id}):
  1. Overview: four tiles (orders, revenue, tables occupied, in progress) with Today / 7 days / 30 days, top dishes
     and today's orders. Change an order's status elsewhere: the feed updates without a reload ("Live" badge).
  2. Menu: add a category, add a dish (price like 99.50, optional photo ≤ 2 MB), flip "Available" (sold out),
     filter veg / sold out, search. Pick a category and drag a dish by its grip (or focus the grip and use the
     arrow keys); drag categories the same way. Delete a category that still has dishes → told to move them first.
  3. Tables & QR: "Add several" (T1…T10; existing ones skipped), edit, ⋯ → Download QR (PNG), New QR code
     (confirm), select some tables → "QR sheet (PDF)". A table with an open session shows Occupied; "Close & bill"
     (owner/manager/waiter) refuses while orders are in progress, otherwise shows the bill → Print bill prints
     only the bill.
  4. Staff: add a manager / waiter / chef (temporary password shown once), edit, deactivate, "Show deactivated".
     Waiter performance cards change with the range.
  5. Settings (owner): edit details, ordering mode, branding and theme with the live preview; Save changes.
- Verified: typecheck, lint, prettier, 136/136 tests (4 new analytics tests), `next build` (restaurant pages
  200–242 kB first load; landing still 124 kB). Browser pane, signed in as a throwaway owner
  (`e2e17-*@test.scanzaa.local`, generated test password, local dev host only) on a throwaway `e2e-tandoor`
  restaurant: overview numbers and the live feed (status change over the socket), sold-out toggle, keyboard
  reorder (focus kept, announced, saved), dish with photo (₹195.50 → 19550 paise, WebP), bulk tables (skips
  existing), PNG and PDF downloads, close session refused with an in-progress order then the bill (₹800 + ₹40 GST),
  print copy in place, staff grouped / add manager / deactivate chef / filter, waiter stats, owner theme save without
  a publish button, 375 px with no sideways scroll (fixed one overflow on the Overview). All test users, the
  restaurant, its activity rows, uploads and the password file were deleted afterwards.
- Not checked in a real browser: an actual mouse drag (keyboard reorder and the drop handler share the same
  commit path), the printed page itself, two owners editing at once.
- Note: the browser pane had lost the earlier Super Admin sign-in when it reopened, so you'll need to sign in
  again there.
- Decisions: no drag-and-drop dependency (native DnD + keyboard + menu items); dishes reorder per category only;
  revenue on the Overview includes open orders and tax; QR thumbnails use `qr.svg?v={qrToken}` so a new code
  shows at once.

### Prompt 18 — Tenant public site (customer QR ordering) — 2026-12-11
- New: `apps/web/src/app/sites/[slug]/{layout, page}.tsx`, `menu/page.tsx`, `orders/page.tsx`,
  `t/[qrToken]/page.tsx` (the old placeholder `page.tsx` was replaced); `src/components/site/{data, store}.ts`,
  `{SiteMenu, DishSheet, CartSheet, Sheet, OrderTracker, ScanTable, TableBits, HomeBits, ScanNotice,
  SiteChrome}.tsx`.
- Changed: `components/tenant/MenuParts.tsx` (DishCard `onAdd` + "Added · n", CartBar `onClick`, section scroll
  margin), `TenantHeader.tsx` (optional home link), `app/globals.css` (`animate-sheet-up`), Tables & QR row menu
  ("Open customer page" = the QR link, for testing without a camera). Dependency: `zustand`
  (named in the prompt; added to the SCANZAA.md stack table). No API or schema changes.
- How to test (`npm run dev`):
  1. Make a restaurant Live (Restaurants → ⋯ → Publish) with a menu and tables. Open
     `http://{slug}.localhost:3000`: hero, featured dishes, "Scan the QR on your table to order".
  2. Tables & QR → ⋯ → Open customer page (the QR link, `http://{slug}.localhost:3000/t/{qrToken}`): the menu
     opens with a "T1" chip. Tabs follow your scrolling; try search and "Veg only".
  3. Tap Add → set quantity / note → Add to order; the bar shows the cart. Open it, change quantities, Place
     order → toast → "Your orders". In the dashboard move the order to Accepted / Preparing / Ready: the stepper
     moves without a reload. Mark a dish sold out in Menu: the site shows it at once and the cart blocks it.
  4. Call waiter (on the orders page): staff get the "Calling waiter" badge; the button counts down a minute.
  5. Set a restaurant's ordering mode to Waiter only: no Add buttons, a "Call waiter" bar instead.
  6. Suspend a restaurant: its site shows "Temporarily unavailable"; an unknown slug is a 404.
- Verified: typecheck, lint, prettier, 136/136 tests, `next build` (menu 214 kB first load, scan 182 kB, home
  158 kB). Browser pane at 375 px and 1280 px on throwaway `e2e-spice` (Both) and `e2e-chai` (Waiter only)
  restaurants: scan → menu with chip; sheet (focus on Close, no keyboard pop-up), quantity + note; scroll-spy;
  cart saved per QR; sold-out over the socket while in the cart (Place order blocked, message); order placed
  (₹440 + ₹22 GST) → toast → tracking; Accepted → Preparing arrived live with a single page fetch; call waiter +
  cooldown; waiter-only menu; dead QR message; unknown slug 404; suspended → "Temporarily unavailable"; menu dishes
  present in the server HTML; no sideways scroll. Status changes were made through the real API as a throwaway
  owner (generated password, localhost only). All test data and the password file were deleted.
- Found and fixed while testing: Next's fetch cache only stores successful responses, so a suspended restaurant
  kept its cached site indefinitely. The restaurant is now read fresh each view (SCANZAA.md Part 4 updated; closes the
  Prompt 6 follow-up about "revalidated on theme save"). Tenant tab titles no longer get "· Scanzaa".
- Not checked: real phone on slow 3G (only the server-rendered HTML and lazy images, no throttled run), dish
  photos on the live site (test dishes had none; `next/image` lazy-loads by default), two phones on one table
  sharing a cart (each tab has its own cart; the orders page shows the whole table's orders).

### Prompt 19 — Waiter app, Kitchen Display & live order board — 2026-12-11
- New (web): `app/(restaurant)/r/[restaurantId]/{waiter, waiter/orders, kitchen, orders}/page.tsx`;
  `components/restaurant/live/{useLiveOrders, useWaiterLive, alerts}.ts`, `{LiveBits, OrderCard, OrderPicker,
  WaiterTables, WaiterOrders, KitchenBoard, LiveBoard, SoldOutDrawer}.tsx`.
- New (API): `PATCH /restaurants/:rid/orders/:id/waiter` (reassign) with permission `order.reassign` (Owner,
  Manager), `assignWaiterSchema` in shared, error `INVALID_WAITER`, ActivityLog `order.reassign`, `order:updated`
  emit; test added. No schema changes.
- How to test (`npm run dev`; a restaurant with dishes, tables, a waiter and a chef):
  1. Owner/manager → Live orders. Open the restaurant's QR link (Tables & QR → ⋯ → Open customer page) in another
     tab and place an order: it appears at once with a toast. Accept it, Assign a waiter, try Cancel (reason).
  2. Chef → Kitchen. Tap "Enable sound". Tap items: To do → Cooking → Ready; the card moves New → Preparing →
     Ready. Waiting badges turn amber after 10 min, red after 20. Sold out → switch a dish off. Try full screen.
  3. Waiter (phone width) → Tables: take an order for a free table (picker → Place order). Call waiter from the
     customer page: the table shows a bell with a toast. My orders: when the chef finishes your order you get a
     toast + sound + buzz, the card is highlighted on top → Mark served.
  4. Set ordering mode to Customer only: "Take order" disappears.
- Verified: typecheck, lint, prettier, 137/137 tests, `next build` (waiter 224 kB, kitchen 208 kB, board 209 kB
  first load). Browser pane at 375 px and desktop with throwaway `e2e-live` data (owner, 2 waiters, chef): live
  arrival + toasts, accept, assign, item taps driving the order, chef blocked from accepting (403), table call bell,
  waiter order with 5% tax total, ready alert, mark served, sold-out switch, amber/red badges. Test data deleted.
- Notes: fixes made during testing: kitchen item names wrap (the shared Button is `nowrap`), no duplicate toast for
  a waiter's own new order, vibration only after the first tap (browsers block it before).

### Fix — Draft sites and dev lag — 2026-12-11
- Problem: after "Save as draft" in Add website, "Open site" showed "Temporarily unavailable" (drafts aren't public,
  and nothing said so); pages sometimes took 3–7 s.
- Changed (API): public restaurant/table lookups answer 404 `RESTAURANT_NOT_PUBLISHED` for a DRAFT (SUSPENDED keeps
  `RESTAURANT_UNAVAILABLE`); `DB_KEEPALIVE_SECONDS` keep-alive in `lib/prisma.ts` (default 240 s in development,
  off elsewhere; `.env.example` + README). Tests updated.
- Changed (web): tenant site shows "Opening soon" for drafts; wizard result for a draft explains it and has
  "Publish now" (Scanzaa team) instead of "Open site"; restaurants list shows draft addresses as "not live yet" with a
  Publish button instead of a dead link; the cart handles the new code. `npm run dev` uses Turbopack.
- Lag causes found in the dev log: webpack compiling each page on first visit (3.5–7 s; with Turbopack e.g. the
  restaurants list 1.5 s instead of 6.2 s) and Neon suspending after ~5 idle minutes (next request +1–2 s).
  Production builds have no compile step.
- How to test: open a draft restaurant's address → "Opening soon". Add website → Save as draft → "Publish now" →
  "is live" + Open site works. Restaurants list: drafts show "not live yet" + Publish.
- Verified: typecheck, lint, prettier, 137/137 tests, `next build`; browser pane with a throwaway admin and
  `e2e-draft` / `e2e-wizard` restaurants (deleted afterwards). The real `vijay-hotel` was left as a draft.

### Feature — Professional restaurant websites with a section editor — 2026-12-12
- Asked: more professional, attractive restaurant sites with dish photos, editable and designable by the
  restaurant. Decided with you: section editor; sections Navbar, Restaurant details, Menu, About, Gallery, Hours /
  location / contact, Reviews & highlights, Footer; editors = Scanzaa team + owner; templates Fine dining, Modern cafe,
  Street food, Traditional Indian. Not a numbered prompt; Current prompt stays 20.
- Shared: `site.ts` (section schemas, defaults, `sectionHasContent`), `siteTemplates.ts` (4 templates,
  `applySiteTemplate`, `siteOf`), `theme.site` optional, heading fonts + Cormorant Garamond and Oswald.
- API: `updateTheme` keeps the stored `site` when the body has none; new test (sections saved, kept by a
  look-only save, duplicates and bad hours refused).
- Web (site): new navbar, hero (taller, label line, second button), details / menu highlights / about /
  gallery + lightbox / reviews / visit (hours with "Open now", Google map, Call, WhatsApp, Directions), new
  footer, scroll fade-in (off with reduced motion); menu page: no placeholder icon for dishes without photos.
- Web (dashboard): Website page + nav item (`RESTAURANT_THEME_EDIT`), "Design website" in the restaurants list
  menu. Dish photos were already supported (Menu → dish → Photo) and now lead the home page.
- How to test: Restaurant dashboard → Website. Design → pick each template; Sections → add a story and photo,
  gallery photos, hours, a real review; drag to reorder, switch one off; Save → open the live site on phone and
  desktop. Menu → mark dishes Featured and add photos → they appear in "Our signature dishes".
- Verified: prettier, typecheck, lint, 138/138 tests, `next build`; browser pane with a throwaway owner and an
  `e2e-site` restaurant with generated images, all 4 templates at 1280 px and phone width, editor save, error
  list for a bad link, discard. Test data, uploads and the test password file deleted. Image upload from the
  editor reuses the existing upload endpoint but was not clicked through (the pane can't pick files).

### Prompt 20 — Testing, security & performance pass — 2026-12-12
- Routes: middleware from factories is now named (`utils/named.ts`: validate / validateParams, guards, rateLimit) and
  `routes.ts` mounts from one `MOUNTS` table. New `test/routes.test.ts` reads every route's chain and fails on a route
  without validation, sign-in, a role/permission guard, the Rule 14 order, guards before body checks, or (public) its
  own rate limit; then calls every non-public route without a session (401) and every `/restaurants/:rid/*` route as
  another restaurant's owner (403). Found and fixed: `PATCH /restaurants/:rid`, `/theme`, `/status` and
  `DELETE /restaurants/:rid` validated the body before the guards (strangers got 400 instead of 403); public
  restaurant + menu reads had no per-route limit → 120/min per IP **and** restaurant, and the tenant site now forwards
  the guest's `X-Forwarded-For` on its fresh reads (cached menu refreshes don't, so they can't split Next's cache).
- New `test/hardening.test.ts`: disabled vs deleted accounts, a disabled member losing access at once, forged tokens
  (`alg: none`, wrong audience, non-access type), no stack/SQL in errors, the full 7×7 order-status matrix through the
  API plus the role table, real foreign ids through another restaurant (404, nothing changed), lists never mixing
  restaurants, malformed/oversized guest orders, client prices and status ignored. 157/157 tests (was 138).
- DB: EXPLAIN ANALYZE on 40k throwaway orders (4 `e2e-perf` restaurants, deleted afterwards). The order list sorted
  every order of the restaurant for one page (2.5 ms at 10k, linear) and date-range stats filtered every order. Added
  `Order @@index([restaurantId, createdAt])` and `@@index([createdAt])` (migration `20261212120000_…`, applied):
  list page 1 → 0.07 ms, revenue range 1.8 → 1.1 ms, platform "orders today" 2.3 → 0.4 ms. Top dishes stays ~15 ms
  (a hash join over all items is the planner's best at this size; it switches to the orderId index as data grows).
- E2E: `apps/web/e2e/order-flow.spec.ts` + `playwright.config.ts` (`npm run e2e -w @scanzaa/web`, dev servers running):
  admin creates and publishes the site in the wizard → owner signs in with the temp password, sets a password, adds a
  category and dish → guest on a phone opens the QR URL, adds the dish, places the order → owner accepts (guest sees
  "Accepted" live) → chef Start all / All ready → waiter Mark served → guest sees "Served. Enjoy your meal!". Runs on the
  installed Edge (no browser download); accounts from `apps/api/test/e2e-accounts.ts`, all deleted by teardown
  (checked: 0 test users / restaurants left). Passed 4× (34–36 s; 2.6 min in dev when pages compile on first visit).
  Note: Playwright's own role engine doesn't name native `<dialog>`s; Chromium does ("Add a dish"), so no a11y fix.
- Lighthouse (mobile, production build): ₹ is in Google Fonts' latin-ext subset, so every price downloaded Inter's
  83 KB latin-ext file (and Jakarta's) to draw one glyph. New `@font-face "Scanzaa Rupee"` (U+20B9 only, local system
  fonts) leads every font stack (globals.css, tenant FONT_STACK). Landing fonts 178 → 74 KB. Quiet machine (CPU
  benchmark ~2700–3300): landing **93**, tenant menu **90** (was 86 / 84); accessibility, best practices, SEO 100,
  CLS 0. Under load (benchmark ~1100, other apps busy) the same build scores 76–81 (TBT 400–600 ms). Tried dropping
  the app-font preloads: no measurable gain, reverted. Re-check with PageSpeed Insights on the real server (Prompt 21).
- Security: SECURITY.md (protections, test coverage, known gaps). Web now sends `nosniff`, `Referrer-Policy`,
  `X-Frame-Options` / CSP `frame-ancestors 'self'`, `base-uri`, `object-src 'none'`, `Permissions-Policy`, no
  `X-Powered-By`. `npm audit fix` updated `ws`; the remaining 7 (postcss in Next, deepmerge-ts/effect in the Prisma
  CLI, esbuild's dev server) aren't in the runtime path and need major upgrades — listed in SECURITY.md. A web unit-test
  runner was not added: the Playwright flow covers the web app's critical path.
- How to test: `npm test` (157 pass). With `npm run dev` running: `npm run e2e -w @scanzaa/web` (~1–3 min, Edge window
  stays headless). Open any page and check the response headers. Read SECURITY.md.
- Follow-ups (in SECURITY.md "Known gaps"): rate limits are per process (use Redis or one API process in Prompt 21);
  nonce-based CSP; Origin check on mutating routes; 2FA for platform admins.

### Rebrand to Scanzaa + landing page redesign — 2026-12-12
Not a numbered prompt; Current prompt stays 21 (deployment deferred by you until the landing page is done).
- **Rename:** Renza → Scanzaa everywhere (code, packages `@scanzaa/*`, cookies `scanzaa_at/rt`, JWT issuer, docs;
  `RENZA.md` → `SCANZAA.md`; domain `scanzaa.in`). Local `.env`: ROOT_DOMAIN / CORS values only, secrets untouched.
- **Brand:** logo traced to SVG (`components/brand/Logo.tsx`, `logoPaths.ts`), new favicon / apple icon / OG image;
  brand colour `#00d7bc`; light/dark tokens in `globals.css`; theme toggle on the landing page.
- **Landing** (`components/landing/*`, `app/(marketing)`): centred hero with floating 1:1 food cards; marquee;
  statement scrub; S-path "How it works" that flips + glows four cards; features bento; stacking role cards;
  ordering modes; team circles with horizontal scroll (`config/team.ts`); FAQ; demo form; dark footer.
  Removed: pricing (`config/pricing.ts`), section links in the navbar and footer, eyebrow labels, badges, divider lines.
- **Navbar by role:** signed out → Log in, theme toggle, Get a demo. Signed in → that role's pages (same RBAC list as
  the dashboard sidebar) + account menu (`landing/useLandingUser.ts`).
- **Demo form → Lead:** `POST /api/v1/public/leads` (`publicLeads.service.ts`, `publicLeadSchema`), rate limit,
  honeypot, min fill time, phone de-dup; optional `PUBLIC_LEAD_ASSIGNEE_EMAIL`. Tests: `test/public-leads.test.ts`.
- **Images:** 16 Unsplash photos in `apps/web/public/landing/` (+ `food/`), credits in `CREDITS.md`.
- **Checks:** typecheck, lint, prettier clean; `npm test` 161/161; Playwright e2e passed; `next build` OK; browser
  check at 1440 px (light + dark) and 375 px: no overflow, no console errors besides the signed-out `/auth/me` 401.
- **How to test:** `npm run dev` → http://localhost:3000. Toggle light/dark (top right; remembered). Scroll slowly:
  hero words rise, food cards drift, the S line draws and each card flips and glows when the line reaches it, the team
  row slides sideways. Fill the demo form → success toast → app.localhost:3000 → Leads shows it (assigned to the Super
  Admin while there are no Sales Execs). Phone width: food strip under the hero, cards flip on a rail.
- **Notes:** cookie names changed, so everyone signs in again once. The signed-in landing navbar needs
  `COOKIE_DOMAIN=.scanzaa.in` in production; in dev it always shows the signed-out navbar (browsers refuse
  `.localhost` cookies) — role menus were checked with `linksFor()` for all 7 roles. The project folder is still
  named `Renza` (rename it yourself when no dev server is running). Existing DB data (emails etc.) is unchanged.

### Landing page polish — 2026-12-12
- **Fonts:** landing page only now uses Bricolage Grotesque (headings) + Geist (body); dashboards unchanged.
- **No dots:** "Scan Discover Dine" without full stops; footer "Scan · Discover · Dine" line removed; OG image and
  account menu no longer use "·".
- **Hero:** food cards larger and sized with the screen (outer up to 19.5rem, inner up to 14.5rem).
- **How it works:** S path spans the page width; portrait 3:4 cards (~360 × 480 at 1600 px) at the left and right
  edges; thicker line, smoother scrub; glow replaced by a light sweep + running edge highlight ("shine").
- **Features bento removed** ("Everything between the menu and the bill"); new **Places** section
  (`landing/Places.tsx`) with five licensed Unsplash photos in `public/landing/places/` (credited).
- **Smooth scrolling:** Lenis (new dependency, MIT) on desktop when motion is allowed; anchor links land below
  the navbar.
- **Checks:** typecheck, lint, prettier, `next build` OK; browser at 1600 px (light + dark) and 375 px: no overflow,
  no errors except the expected signed-out `/auth/me` 401.
- **How to test:** http://localhost:3000 → scroll with a mouse wheel (smooth); hero cards; S section (cards flip and
  shine); hover the place photos; switch to dark mode and look at the card shine.

### Landing fonts + free-hand path — 2026-12-12
- **Fonts:** Bricolage Grotesque / Geist removed. Body: **Rubik**. Headings: **Bebas Neue** standing in for
  **Franchise** (licence blocker below); headings scaled up for the condensed caps, no faux bold.
- **How it works path:** now a free-hand S like your reference: one flowing curve that starts in card 1 (top right),
  swoops left into card 2, sweeps right into card 3 and ends in card 4; cards step down on alternating sides; thicker
  line (22 units, round caps).
- **Checks:** typecheck, lint, prettier, `next build` OK; browser at 1600 px and 375 px, no overflow.

### Remove "Made for every kind of place" — 2026-12-12
- Section removed completely (`landing/Places.tsx`, `public/landing/places/*`, its CSS and credits).
- Dev fix: Plus Jakarta Sans now loads as the variable font. With fixed weights Google answered with "kit" font URLs
  that Turbopack dev could not parse ("next/font/google queries have exactly one entry"), so every page returned 500.

### Scanzaa look across the whole platform — 2026-12-12
- Fonts (Bebas Neue display + Rubik), colours and the light/dark toggle now apply to sign-in pages, both dashboards,
  waiter app and kitchen display, not only the landing page (`components/brand/ScanzaaTheme.tsx`, `theme.ts`,
  `ThemeToggle.tsx` moved to `components/brand`).
- 50 components converted from hard-coded greys/white/status tints to themed tokens (+ new `card` token); kitchen
  display always dark; printing always light; dashboards get a faint brand glow; sign-in pages get the landing
  backdrop + grid.
- Restaurant sites are untouched (checked Demo Bistro: own fonts, no theme).
- **Checks:** typecheck, lint, prettier; Playwright e2e (admin → owner → guest QR order → chef → waiter) passed on
  dev. Production build not run (your dev server was running).
- **How to test:** sign in at http://app.localhost:3000/login, use the sun/moon button in the top bar, open a few
  dashboard pages, the waiter app and the kitchen screen.

### Fix — platform very slow (login ~25 s, clicks up to a minute) — 2026-12-13
Measured with a real browser (Playwright/Edge, throwaway test user, deleted after) against dev and a production build.
- **Main cause (dev):** a Google font loaded with fixed weights (Cormorant Garamond, restaurant-site fonts) made Google
  return "kit" font URLs that Turbopack dev can't parse. That build error made the *whole* dev server crawl (pages
  10–26 s, icon requests failing). Fix: load it as a variable font (`components/tenant/fonts.ts`), like the earlier
  Plus Jakarta Sans fix.
- **First visit after a restart:** `npm run dev` now runs `scripts/warm-dev.mjs`, which opens every page once in the
  background (~35 s) so they are compiled before you click (skip with `WARM=0`).
- **API:** opens all database connections at boot and keeps them warm (`warmPool()` in `lib/prisma.ts`; each new
  TLS connection to the Singapore DB costs ~1 s); login runs its post-password steps in parallel (one round trip).
- **Web:** loading screens for both dashboards (`loading.tsx`, `PageLoading`), so a click answers immediately; login
  and password change no longer render the next page twice (dropped `router.refresh()`).
- `next.config.ts`: optional `NEXT_DIST_DIR` (default `.next`) so a production preview can be built while dev runs.
- **Results:** dev (fresh server): login → dashboard 2.2 s, clicks 0.3–0.4 s (was 25 s / 3–16 s). Production
  build: clicks ~0.1 s, login 1.6–4 s (password hashing + DB in Singapore).
- **Checks:** typecheck, lint, API auth tests 11/11, `next build` OK.
- **You:** stop and restart `npm run dev` once so your server picks up the font fix and the warm-up.

### Loading bar + re-check of speed — 2026-12-13
- **Top loading bar** like Reddit's while switching pages (`components/ui/TopLoader.tsx`): starts on internal link
  clicks, back/forward and after login; completes when the new page arrives. Landing, sign-in, dashboards only.
- **Speed re-check** (fresh dev server, warmed): login → dashboard 1.9 s; platform pages 0.4–1.5 s; restaurant
  dashboard pages 0.3–1.4 s; bar seen on every click.
- The dev server that was still slow had been running since 11:59 (before the fixes); it must be fully restarted.

### Prompt 21 — Ordering channels (QR / Waiter / Kiosk switches) + Cashier role — 2026-12-14
- **Migration** `20261214100000_ordering_channels_cashier` (applied to Neon, no drift): `Restaurant.orderingMode` →
  `qrOrdering` / `waiterOrdering` / `kioskOrdering` (CUSTOMER_ONLY → QR, WAITER_ONLY → Waiter, BOTH → QR + Waiter;
  both existing restaurants were BOTH), `OrderingMode` enum dropped, DB CHECK "at least one channel on";
  `RestaurantRole.CASHIER` added.
- **Shared:** `OrderingChannels` + `hasAnyOrderingChannel`; create/update schemas with the three switches; permissions
  `BILLING_MANAGE` (Owner, Manager, Cashier), `BILLING_ADJUST` (Owner, Manager), `BILLING_SETTINGS` (admins, Owner),
  `KIOSK_MANAGE` (admins, Owner, Manager); Cashier gets `ORDER_VIEW`, never moves orders; Owners/Managers can add
  Cashiers.
- **API:** QR orders refused when QR is off, waiter orders when waiters are off (403 `ORDERING_DISABLED`); a scan
  opens a session only when QR is on; turning every channel off (also across separate requests) → 400; Cashiers get
  the staff live-update room.
- **Web:** wizard / Settings "How guests order" with three switches (error if all off); restaurants list shows e.g.
  "QR + Waiter"; restaurant site: QR ordering only when on, "Call waiter" when QR is off and waiters are on, "Order at
  the kiosk" when only the kiosk is on; waiter screens respect the waiter switch; staff screen has Cashiers; cashiers
  land on Live orders; landing "Choose how your tables order" shows Waiter / QR / Kiosk (kiosk "launching soon");
  `images.qualities` set in next.config (Next 16 requirement).
- **Checks:** typecheck, lint, prettier; `npm test` 163/163 (new Cashier + channel tests); `next build` OK;
  Playwright e2e passed (production build; the dev-server runs timed out while the machine was short on memory).
- **How to test:** Dashboard → Restaurants → edit one (or Restaurant → Settings) → "How guests order": try turning
  QR off (the site's QR menu then shows "Call waiter"), turn Kiosk on, try turning all off (refused). Staff → Add →
  role Cashier; sign in as that cashier: only Live orders.

### Prompt 22 — Orders without a table: order type & new sources — 2026-12-15
- **Migration** `20261215090000_orders_without_table` (applied, no drift): `Order.sessionId` optional; new enum
  `OrderType` (`DINE_IN` / `TAKEAWAY`, existing orders `DINE_IN`); `OrderSource` + `KIOSK`, `COUNTER`.
- **Shared:** `OrderDto.table` / `sessionId` may be null, `orderType` added; `ORDER_SOURCE_LABEL`,
  `ORDER_TYPE_LABEL`, `orderPlaceLabel()` ("T4", "T4 · Takeaway", "Kiosk · Takeaway", "Counter · Dine in");
  order lists filter by `orderType`.
- **API:** order mapper and live events handle orders without a table (no guest session room); the order insert
  opens a table session only when there is a table (ready for Prompts 25–26).
- **Web:** kitchen tickets, live board, order cards, waiter alerts and the overview feed use `orderPlaceLabel`;
  live board gets "Every source" (QR / Waiter / Kiosk / Counter) and "Dine in / Takeaway" filters; the waiter's
  table grid skips table-less orders (they are on Live orders).
- **Checks:** typecheck, lint, prettier; `npm test` 164/164 (new: kiosk takeaway order through lists, filters,
  kitchen and analytics); `next build` OK; Playwright e2e passed on a production build.
- **How to test:** nothing creates table-less orders from the UI yet (counter in Prompt 25, kiosk in 26). Existing
  flows should look the same; on Live orders try the new source and Dine in / Takeaway filters.

### Prompt 23 — Billing settings & compliance (GSTIN / FSSAI) — 2026-12-15
- **Migration** `20261215120000_restaurant_billing` (applied, no drift): `RestaurantBilling` (one per restaurant:
  bill name / address / phone, `stateCode`, GSTIN, FSSAI + expiry, prices-include-GST, bill prefix / footer, paper
  width, verification status / note / by / at, certificate links), enums `PaperWidth`, `ComplianceStatus`.
- **Shared** (`billing.ts`): Indian states with GST codes; GSTIN check (format, mod-36 check character, state code,
  must match the chosen state); FSSAI check (14 digits, licence/registration, state code, no fillers); schemas, DTOs,
  `fssaiDaysLeft`. `requirePermission` now accepts several permissions (any).
- **API:** `GET/PATCH /restaurants/:rid/billing`, `POST …/billing/verify` (admins), `POST /uploads/document`
  (PDF by real header, or image), restaurant list `compliance` + filter. Changing GSTIN/FSSAI needs the owner's
  declaration and resets verification; all logged.
- **Web:** Owner-only **Billing settings** page (`/r/{id}/billing/settings`): bill details, state, GST (rate shown,
  prices-include-GST switch), FSSAI + expiry, certificates, bill layout, live GSTIN/FSSAI errors, declaration
  checkbox; admins get Verify / Reject with FoSCoS and GST-search links. Reminder bar (FSSAI missing / expiring in
  30 days / expired / rejected / GST charged without GSTIN) there and on the restaurant overview. Platform
  Restaurants: GSTIN / FSSAI badge (links to the page) and a verification filter.
- **Checks:** typecheck, lint, prettier; `npm test` 170/170 (new `billing.test.ts`); `next build` OK; Playwright
  e2e passed; scripted owner → admin run on a throwaway restaurant (saved, listed as "Needs verifying", verified),
  deleted afterwards.
- **How to test:** as the restaurant Owner open **Billing settings**; pick a state, enter a GSTIN from another state
  (error), fix it, add the FSSAI number and an expiry date within 30 days, tick the declaration, Save, upload a
  certificate. As Super Admin: Restaurants list → "Needs verifying" badge → Mark verified.

### Prompt 24 — Billing core: bills, totals, professional printed bill — 2026-12-18
- **Migration** `20261218100000_bills` (applied, no drift): `Bill` + `BillItem`, enums `BillStatus`, `PaymentMode`,
  `DiscountKind`. Deviations from the spec sketch are written into SCANZAA.md (Prompt 24): lines keyed by `dishId`,
  `orderId` for table-less orders, snapshots (prefix, GST %, header), % discounts stored as basis points, and no
  unique index on `sessionId` (one non-void bill per target is enforced under a lock so a void can be re-issued).
- **Shared** (`bills.ts`): `computeBillTotals` (discount before tax, equal CGST/SGST, inclusive or exclusive prices,
  round off to the rupee), `orderTotals`, `financialYearOf`, `formatBillNumber`, `amountInWords` (lakh / crore),
  schemas and DTOs, `bill:updated` event.
- **API** (`modules/bills`): waiting list, bill list with the day's paid total, create (idempotent, gap-free numbers
  per financial year), refresh-on-read for OPEN bills, custom items, discount, print count, pay (records the mode,
  closes the table, completes served orders; table bills wait for served/cancelled orders), void. Order pricing and
  the guest cart / waiter picker follow "menu prices include GST". Cashier = bill / print / pay; Owner and Manager
  also discount, add items and void.
- **Web:** **Billing** in the restaurant menu (right after Overview, so Cashiers land on it): "To bill" cards (live) and
  "Bills" list (day, status, search, paid total); bill screen with items, custom item, discount, totals, Print, Mark
  paid (Cash / UPI / Card / Other) and Void, plus a live preview of the printed bill; the thermal-style 80 mm / 58 mm
  bill (business name, GSTIN only if GST is charged, FSSAI, bill no., items, CGST/SGST, round off, total in words,
  paid-by, footer) that prints alone on the page, always black on white.
- **Checks:** typecheck, lint, prettier; `npm test` 200/200; `next build` OK; a scripted run in Edge on a
  throwaway restaurant (cashier lands on Billing, creates, owner adds item + discount, print, cashier pays by UPI,
  table closed, phone layout, print media shows only the 80 mm bill), deleted afterwards. Total check: ₹805 − 10 % +
  5 % GST, rounded = ₹761.
- **Not changed:** the old "close table" bill on the Tables screen still works (it does not create a numbered bill);
  Prompt 25 adds the counter quick bill and day-end report, 27 silent printing.
- **How to test:** make a table order (QR or waiter), serve it, then as Cashier / Manager / Owner open **Billing** →
  "Create bill" → print → "Mark paid". As Owner add an item and a 10 % discount. Printing: in the browser's print
  dialog choose your 80 mm printer and paper size ("margins: none").

### Prompt 25 — Counter quick bill (POS) + day-end report — 2026-12-18
- **No schema change.** A quick bill is a `COUNTER` order plus its bill, using the Prompt 22 and 24 tables.
- **API:** `GET /bills/menu`, `POST /bills/quick`, `GET /bills/report` (details in SCANZAA.md Prompt 25 and the API
  README). `placeCounterOrder` in the orders service. A table's existing open bill is now returned brought up to date
  (found by a test: it was stale before). "Paid today" in the bills list counts by payment time, like the report.
- **Web:** **Quick bill** and **Day-end report** buttons on Billing. Quick bill: search and category chips, tap a
  dish to add it, − / + in the order panel, Takeaway / Dine in (+ optional table), guest name and phone, "Send to the
  kitchen", live total (same GST maths as the bill), "Create bill & print" (opens the bill and prints) or "Create
  bill"; Owner / Manager also get an "Other item" row. Day-end report: day picker, total sales / GST / discounts /
  not paid, collected by cash / UPI / card / other, tables / kiosk / counter and dine in / takeaway, totals and GST
  by rate, voided bills with reasons, items sold; "Print 80 mm" and "Print A4".
- **Checks:** typecheck, lint, prettier; `npm test` 208/208; `next build` OK; scripted run in Edge on a
  throwaway restaurant: cashier quick bill → auto-print → kitchen shows it → paid by cash; owner quick bill at a
  table with an other item, not sent to the kitchen → paid by UPI; report ₹593 (₹546 + ₹47) in print mode shows only
  the report (80 mm slip = 80 mm wide, A4 slip = 186 mm); phone layout has no overflow. Deleted afterwards.
- **How to test:** Billing → **Quick bill**: tap a few dishes, choose Takeaway, "Create bill & print"; then Mark paid.
  Try Dine in with a table, switch off "Send to the kitchen", and as Owner add an "Other item". Billing →
  **Day-end report**: pick a day and print on 80 mm or A4.

### Prompt 26 — Kiosk ordering — 2026-12-18
- **Schema** (migration `20261219100000_kiosk_devices`, additive): `KioskDevice` (hashed pairing code and device token,
  last seen) and `Order.kioskDeviceId`. No `isActive` (disconnect clears the token); see SCANZAA.md Prompt 26.
- **API:** `modules/kiosks` (staff management + the device's `pair`, `session`, `orders`, `forget`), `placeKioskOrder`
  in the orders service. Pairing code 10 minutes / one use / HMAC; device cookie `scanzaa_kiosk` (hash stored);
  rate limits for guessing codes and per device for orders.
- **Web:** dashboard **Kiosks** (add, rename, new code with a countdown, disconnect, remove, online status) and the
  full-screen kiosk at `{slug}.scanzaa.in/kiosk`. The tenant layout was split into theme root + `(site)` group so the
  kiosk has no navbar/footer; the QR flow was re-checked (e2e passes). `KIOSK.md` is the setup guide.
- **Checks:** typecheck, lint, prettier; API tests 225/225; `next build` OK; Playwright e2e passes; a scripted run
  in Edge on a throwaway restaurant (deleted): add kiosk → wrong code → pair → reload stays paired → takeaway order
  (₹294, source KIOSK, PLACED, linked to the kiosk) → Live orders shows it → dashboard Online → idle warning at 50 s,
  restart at 60 s (fake clock) → 1080×1920 portrait (text 26 px, no overflow) → ordering off shows "paused" →
  disconnect, and the screen asks for a new code.
- **How to test:** Dashboard → **Kiosks** → **Add kiosk** → note the code. On the same computer open the address shown
  (`http://{slug}.localhost:3000/kiosk` in dev) in another window, type the code, tap through an order, then see it
  on **Live orders**. Try Disconnect, wait 60 s on the menu to see the idle reset, and read KIOSK.md for real devices.

### Prompt 27 — Find a kiosk order by number + printing note — 2026-12-18
- **Scope decided with the client:** kiosk guests say their order number at the counter; staff bill it. No printer on the
  kiosk, no "Now serving" screen; bills print from the dashboard on any printer (browser print window). The client's
  printer is an ordinary billing (thermal) printer. Silent printing / print helper not built.
- **Web:** Billing → To bill → **Find by order number** (type 14, T4 or "kiosk 14"; Enter opens the bill when one order
  matches; clear message when nothing matches). `filterByPlaceLabel` in `packages/shared/src/bills.ts`. No API or
  schema change.
- **Docs:** KIOSK.md section "At the counter" + the optional Chrome `--kiosk-printing` note; SCANZAA.md Prompt 27 rewritten.
- **Checks:** typecheck, lint, prettier; shared-function tests (15 in billcalc, 4 new); `next build` OK; scripted run in
  Edge on a throwaway restaurant (deleted): three kiosk orders #4, #14, #41 → "14" shows only #14, "4" shows only #4,
  "99" shows the no-match message, Enter on #14 created that order's bill (₹105). No API code changed, so the API
  suite from Prompt 26 (225/225) still applies.
- **How to test:** Billing → To bill (have a few kiosk orders) → type an order number in **Find by order number** →
  press Enter → Print bill.

### Complete activity records for the Super Admin — 2026-12-20 (user request, not a numbered prompt)
- **Why:** the Super Admin must be able to look up everything the other roles do, even small website or setting changes.
- **Recorded better:** website / theme edits (before: only "theme changed") and billing settings now keep old → new for
  every field; reorders, reassignments, moved dishes and leads use names; order and bill actions name the order / bill.
  New: sign-out. Sign-ins and sign-outs show under the person's restaurant. `ActivityLog.actorRole` (migration
  `20261220100000_activity_actor_role`, additive) keeps the role at the time.
- **Activity log page:** search by name or email (restaurant staff included, before only the Scanzaa team), filter by role,
  new groups Bills / Billing settings / Kiosks, "What changed" in plain words (raw record still available), real
  restaurant names. "Orders" no longer mixes in "Order items".
- **Safeguard:** `test/routes.test.ts` fails if a new changing route is not recorded.
- **Also fixed:** tables with a hidden heading scrolled the whole page sideways on phones (`DataTable`).
- **Checks:** API tests 241/241 (12 new); typecheck, lint, prettier, `next build`; scripted Edge run (deleted data).
- **Limits:** records made before today keep the details they were saved with; viewing is not recorded.
- **How to test:** as an Owner change the website's hero title or a colour; as Super Admin open **Activity log**, type the
  owner's name, press **Details**.

### Prompt 29 — Super Admin can do everything — 2026-12-21
- **Decided with the user:** Super Admin only (Admins unchanged); Phase G prompts 29–34 added; one prompt at a time.
- **Shared:** the Super Admin is in every permission; `actingRestaurantRole()` = Owner for order moves.
- **API:** order moves use it. **Web:** Kitchen, Live orders, Tables and Waiter screens use it; badge "Super Admin · full
  access".
- **Checks:** typecheck, lint, prettier, `next build`; API tests 247/247 (permission test + new `superadmin.test.ts`);
  Edge run on a throwaway restaurant (deleted): the Super Admin sees every section, adds an "Other item", makes a quick
  bill, sees it in the Kitchen with action buttons; records order.create, bill.create, bill.quick as SUPER_ADMIN.
- **How to test:** sign in as Super Admin → Restaurants → open a restaurant's dashboard → take an order (Tables), move it
  in Kitchen, bill it; then Activity log → filter Role: Super Admin.

### Prompt 30 — Dish options — 2026-12-21
- **Schema** (additive): pricing structure, dish type + tag + special price + dates, top photo, `DishOption`,
  `OrderItem.optionName`. Details in SCANZAA.md Prompt 30.
- **API:** dishes save options; menus carry them and hide specials outside their dates; every order is priced by the
  chosen option (QR, waiter, quick bill, kiosk); bill lines keep options apart.
- **Web:** dish form (pricing, options, dish type, tag, dates, two photos); guest dish sheet with choices and
  front / top photo; cart, waiter picker, quick bill and kiosk choose an option.
- **Checks:** typecheck, lint, prettier, `next build`; API tests 258/258 (the public-menu field test updated for the new fields; new `dishoptions.test.ts`, 11);
  Edge run on a throwaway restaurant (deleted): owner adds "Chicken Tikka" with Quarter / Half / Full and a "Chef's
  pick" tag; a missing option price is refused; a guest on a phone must pick a portion, orders Half + Chilli Chicken
  (Gravy) at ₹220 / ₹190; the cashier's quick bill keeps Full and Quarter apart; the kitchen shows
  "Chicken Tikka (Full)"; no sideways scroll on the phone.
- **How to test:** Menu → Add dish → Pricing: Portions → fill the prices → Dish type: Special → save. Open the table QR
  page on a phone, tap the dish, choose Half, order; see it on Kitchen and in Billing.

### Prompt 31 — Offers & combos — 2026-12-22
- **Offers page** (Owner, Manager, Super Admin): price cut (₹ or %, on dishes or whole categories), buy X get Y free,
  discount on the bill above a minimum (with an optional cap); optional dates, weekdays and hours (happy hour, also
  past midnight); pause / resume / edit / delete. **Combos** are dishes ("Combo / value meal" in the dish form).
- **Applied by the server** to every order (QR, waiter, quick bill, kiosk) and bill; the printed bill shows the offer;
  the day-end report counts bill offers as discounts. Shared engine in `packages/shared/src/offers.ts`.
- **Guests / staff:** struck-through prices and deal tags on the menu, savings in the cart, offers in quick bill and
  kiosk totals.
- **Fixed on the way:** the offer form's one-of choices are proper radio buttons (screen readers).
- **Checks:** typecheck, lint, prettier, `next build`; API tests 271/271 (new `offers.test.ts` (8) and engine tests
  in `billcalc.test.ts`; the public-menu field test lists `comboItems`); Edge run on a throwaway restaurant (deleted):
  three offers made in the dashboard and "Running now"; a combo made in the dish form; a guest phone sees ₹249 → ₹199,
  "Buy 2 get 1 free" and the combo's items, the cart shows −₹80, the order has biryani at ₹199 and a free parotta line;
  the quick bill for 3 biryani shows the 10% bill offer and the bill comes to ₹564.
- **How to test:** Offers → New offer → e.g. ₹ off 50 on a dish; Buy X get Y on breads; Discount on the bill 10% above
  ₹500. Open the table QR page on a phone and order; check the cart and the bill.

### Prompt 32 — Guest feedback — 2026-12-22
- **Guests:** `/feedback` on the restaurant's website (navigation link): table number (pre-filled from the QR), overall
  stars, food / service / cleanliness stars, liked / improve chips, comment. Anonymous (nothing identifying stored),
  rate-limited, honeypot against bots.
- **Dashboard → Feedback** (Owner, Manager, Super Admin, Admin): averages, star breakdown, top chips, rating by day,
  the list with filters.
- **Fixed on the way:** an impossible date in the filters (e.g. month 13) gave a server error instead of a 400; a
  refused form no longer uses up the guest's 3 tries; the "tap the stars" note now goes away once the guest rates.
- **Checks:** typecheck, lint, prettier, `next build`; API tests 276/276 (new `feedback.test.ts`, 5); Edge run on a
  throwaway restaurant (deleted): a guest on a phone from table T4 rates 4★ (food 5★), picks chips, comments; the
  owner and the Super Admin see it with its averages and chips; no sideways scroll on the phone.
- **How to test:** open `http://{slug}.localhost:3000/feedback` on a phone, send feedback, then Dashboard → Feedback.

### Prompt 33 — Dish clicks and order counts — 2026-12-22
- **Counting:** opening a dish on a restaurant's website is counted per dish per day, anonymously, sent in small
  batches. Browsing guests (no table QR) can now open a dish's details too.
- **Super Admin → Insights:** every restaurant (views, orders, sold, order value, views → orders) and, per restaurant,
  every dish; date range; links to the website and the restaurant dashboard. Admins and restaurant staff can't see it.
- **Checks:** typecheck, lint, prettier, `next build`; API tests 281/281 (new `insights.test.ts`, 5); Edge run on a
  throwaway restaurant (deleted): a browsing guest opens Vada, a table guest opens Samosa and orders 2; Insights shows
  Samosa 1 view / 1 order / 2 sold / ₹40 / 100% and Vada 1 view / 0 orders; an Admin gets "no access".
- **How to test:** open a restaurant's website, tap a few dishes, order one; as Super Admin open Insights.

### Prompt 34 — Website redesign — 2026-12-22
- **Hub home page** for phones (default; "Classic" still available): cover, logo, open now, real guest rating,
  address, highlights, big Menu / Feedback / Call cards.
- **Menu:** category grid with item counts → category page with search and All / Veg / Non-veg; back button works.
- **Editor:** 9 more fonts, text size, card style, home style, 4 calm presets, Offers and Feedback sections.
- **Fixed on the way:** next/font refused shared font options (written out per font).
- **Checks:** typecheck, lint, prettier, `next build`; API tests 285/285 (two older tests updated: 10 presets, the public `rating` field) (new `site.test.ts`, 4); Edge run on a
  phone-sized screen with a throwaway restaurant (deleted), 19 checks: hub (open now, 4.3 (3), highlights, doors, no
  extra button), offers section, category grid, category page, filters, search, dish sheet, back button, table guest
  sees "Order now · T2" and orders, larger text (17 px), no sideways scroll, editor controls; Playwright e2e passed.
- **How to test:** open a restaurant's website on a phone; in Website → Design try Home page style, Text size, Cards
  and the new presets; in Sections switch on Offers and Feedback.

### Staff sign in on their restaurant's website; 31 fonts — 2026-12-24 (user request, not a numbered prompt)
- **Decided with the user:** restaurant staff (Owner, Manager, Cashier, Waiter, Chef) sign in only on their own
  restaurant's website, `{slug}.scanzaa.in/staff`, and see their dashboard there; they never use the Scanzaa app. The
  Scanzaa team signs in only on `app.scanzaa.in`. Guests never sign in. Details in SCANZAA.md Part 4.
- **API:** `restaurant` on login; sessions tied to that restaurant (token `rid`, `RefreshToken.restaurantId`, additive
  migration `20261225100000_session_site`); guards and sockets refuse other restaurants; old untied staff sessions must
  sign in again; `GET /public/restaurants/:slug/staff` for the sign-in page.
- **Web:** `/staff` sign-in page branded with the restaurant; dashboard served on the restaurant host; the app's login
  says it's for the Scanzaa team; new-account boxes show the `/staff` address; "Staff sign in" link in website footers.
- **Production change:** API through each host's own origin with host-only cookies (`COOKIE_DOMAIN` empty).
- **Fonts:** 31, any for headings or text, incl. Rubik; the create-website wizard gets text size, home and card style.
- **Checks:** typecheck, lint, prettier; API tests 291/291 (new staff-site tests in `auth.test.ts`; sign-in tests
  updated); browser run on the dev servers with throwaway accounts (deleted), 11 checks; Playwright e2e passed (staff sign in on the restaurant site); `next build` OK.
- **How to test:** create a website (Restaurants → Add website), note "Owner signs in at"; open that address, sign in
  with the temporary password; try the same email on `app.localhost:3000/login` (refused, with the address).

### Admin = Owner access; editable staff email; Manager & Cashier on a new website — 2026-12-24
- **Admin** can do everything an Owner can in any restaurant (orders, kitchen, billing incl. discounts / voids), as the
  Super Admin; badge "Admin · full access". (Prompt 29 had kept Admins out of orders and billing; the user changed it.)
- **Staff email:** editable by the Owner, Admin and Super Admin (not a Manager); refused if another account uses it or
  the person works at another restaurant too; their open sessions end; recorded old → new.
- **Create website:** "People" step takes the Owner plus an optional Manager and Cashier; the result shows each
  one's email and temporary password once, and the owner's `/staff` sign-in address.
- **Checks:** typecheck, lint, prettier, `next build`; API tests 296/296 (292 in the full run, then the 4 billing tests that still expected Admins to be refused, updated and re-run; new tests in `staff.test.ts`, `restaurants.test.ts`,
  `permissions.test.ts`, `superadmin.test.ts`; Admin-refused lines in `orders.test.ts` removed); browser run with
  throwaway accounts (deleted): wizard theme options, People step, result with three people, Admin sees Billing /
  Live orders / Kitchen, Admin changes the cashier's email.

### Prompt 35 — Sales Executive workspace — 2026-12-24
- **What it does:** the Sales Executive fills a **Website request** on each lead (cuisine, address, QR / waiter /
  kiosk, tables, staff counts, look and colours, offers, notes, files: logo, menu PDF / photos) and presses
  **Send to Scanzaa team**. The team (Super Admin, Admin) sees it in **Website requests** (Waiting / In setup / Live),
  presses **Start setup**, then **Create website**, which opens the wizard filled in from the request (name, phone,
  address, owner, ordering). A **notes thread** on the lead is how sales and the team talk. Stages:
  Draft → Waiting on the team → In setup → Live (Live once the website is published).
- **Rules:** a sales executive sees only their own leads; once setup starts they can't edit the request (notes
  only); sending moves a New / Contacted lead to Demo; files must be this lead's own uploads (PDF or image, 10 MB,
  20 max; images re-encoded to WebP). Every save, send, start, note and file is in the activity log.
- **Data (additive):** `WebsiteRequest` (one per lead, brief as JSON) and `LeadNote`; migration
  `20261226100000_website_requests`. Overview gets `requests` counts; leads get `requestStage`.
- **API:** `GET/PUT /leads/:id/request`, `POST /leads/:id/request/submit`, `POST /leads/:id/request/start` (team),
  `GET/POST /leads/:id/notes`, `POST /leads/:id/files`, `GET /platform/requests` (team).
- **Web:** `/dashboard/leads/[leadId]` (request, files, notes), `/dashboard/requests` (team queue, new nav item),
  a "Website request" button and stage badge on the leads board, a requests card on the overview.
- **Checks:** typecheck, lint, prettier, `next build`; new `requests.test.ts` (11); full API suite 307/307 (the route policy test needed the 5 new routes listed; fixed and re-run).
  Browser run on a phone-width screen: created Sales Executive *Priya Sales* (kept, for you to try; login in the
  logins file), added a test lead, filled and saved the request, uploaded a logo, sent it, wrote a note; as Super
  Admin saw it in the queue, started setup, replied, and **Create website** opened the wizard with name, address
  and kiosk on. Fixed: selected tab text was invisible in dark mode. The test lead was deleted afterwards.
- **How to test:** sign in as a Sales Executive at `app.localhost:3000/login` → Leads → a lead → **Website request**
  → fill in, Save, Add files, **Send to Scanzaa team**. Then as Super Admin → **Website requests** → open it →
  **Start setup** → **Create website**.

### Reset password for restaurant staff; cleanup for GitHub — 2026-12-25 (user request, not a numbered prompt)
- **Why:** a staff member's temporary password is shown once (after Add, or on the new-website result for the
  owner). If it was missed or forgotten there was no way to make a new one for restaurant staff.
- **Reset password** in each staff member's ⋯ menu: confirm, then the same popup shows the sign-in address, email
  and a new temporary password once. Their old password stops working, every session ends, and they choose a new
  password at the next sign-in. Who: the owner (anyone), a manager (waiters, chefs, cashiers), Admin and Super Admin
  (anyone); not yourself (use Change password); not a deactivated member; an account that also works at another
  restaurant only by the Scanzaa team. Logged as `staff.resetPassword` (the password is never logged).
- **Hints:** the password popups and the new-website result now say "Lost it? Use Reset password".
- **API:** `POST /restaurants/:rid/staff/:memberId/reset-password` → `{ member, tempPassword }`.
- **GitHub prep:** `.claude/` added to `.gitignore` (`.env` and `node_modules` were already ignored); removed an
  unused landing photo (`biryani.webp` and its credit line), an empty `public/.gitkeep` and the stale `apps/api/dist`.
  Git history checked: no real secrets were ever committed.
- **Checks:** typecheck, lint, prettier; `staff.test.ts` +4 (works and signs in, sessions end, logged without the
  password; who can reset whom; other restaurant 404 / shared account 409 for owners, OK for Admin; deactivated
  409); staff + routes + auth suites 49/49. Browser: on *royal*, added a throwaway waiter → password popup shown;
  ⋯ → Reset password → confirm → new password popup; the waiter was deleted afterwards.
- **Not committed** (the user commits and pushes themselves).

## Open Questions / Blockers
<!-- Claude Code writes anything it needs from you here instead of guessing. -->

### Needed from you (accounts / keys) — not blocking until the prompt shown
- [ ] **Sales Executive role**: the user asked (2026-12-20) to add a "Sale Executive" role and will explain it later. A
  Sales Executive role already exists (own leads only). Decide: extend that one, or add a second role? Nothing changed.
- [ ] **Automations**: which ones does the client want, and with which tool (n8n, Make, Zapier…)? The frontend and backend
  are already separate apps, so no restructuring is needed; signed webhooks + API keys would connect a tool.
- [ ] **Kiosk & billing details from the client** *(before Prompts 25–27)*: kiosk hardware per outlet; whether to print
  order-number slips; collect at counter or served at table; printer brand/model, 80 or 58 mm, USB/LAN/Bluetooth;
  counter device (PC / tablet); packaging charge on takeaway; day-end report contents.
- [x] **Neon**: project `scanzaa` in **AWS ap-southeast-1 (Singapore)**, both connection strings in `apps/api/.env`
  (database `neondb`). Moved from us-east-1 on 2026-12-06.
- [x] **Seed super admin** email + password set.
- [x] **Neon region**: moved to Singapore. **You:** delete the old US project (`my-first-project`) in the Neon console
  when convenient — nothing uses it any more.
- [ ] **Domain `scanzaa.in`**: confirm you own it and which DNS provider. Wildcard SSL via certbot needs **Cloudflare** DNS + an API token *(before Prompt 28)*.
- [ ] **Hostinger VPS** plan choice (Setup A / B / C from Part 10) + SSH access *(before Prompt 28)*.
- [ ] **GitHub repo** URL for the Actions deploy workflow + deploy SSH key as a repo secret *(before Prompt 28)*.
- [ ] **Landing page content**: contact email (placeholder `hello@scanzaa.in`), phone / WhatsApp and social links
  (empty = hidden) in `apps/web/src/config/site.ts`.
- [ ] **Franchise font licence**: the landing headings should use Franchise (Derek Weathersbee). Lost Type, its
  official source, offers only a personal-use licence ("Commercial Licensing is not currently available"). Get a
  commercial / web licence (or written permission) and send the font files; until then Bebas Neue (free, similar) is
  used. Swap point: `display` in `apps/web/src/app/fonts.ts`.
- [ ] **Team section**: names, roles and square photos of the Scanzaa team for `apps/web/src/config/team.ts`
  (currently six "Team member" placeholders — replace before launch, or tell me to hide the section).
- [x] **Demo requests**: done 2026-12-12 — the landing form creates a Lead via `POST /public/leads`. Optional: set
  `PUBLIC_LEAD_ASSIGNEE_EMAIL` to the Sales Exec who should get them.
- [x] **Pricing**: section removed from the landing page (2026-12-12).

### Spec gaps / contradictions — please confirm (proposed answer in *italics*)
1. ✅ **Approved 2026-12-06 and applied in Prompt 3.** Schema fields referenced by prompts but missing in Part 6 (CLAUDE.md says don't change schema without asking). *Proposed additions in Prompt 3:*
   - `Restaurant.deletedAt DateTime?` (Prompt 6 soft delete).
   - `User.deletedAt DateTime?` (Prompt 5 soft delete) and `User.mustChangePassword Boolean @default(true)` (Prompt 14).
   - `Lead` ↔ `Restaurant` relation via `Restaurant.leadId`, and `Lead.assignedTo` relation to `User`.
   - `TableSession.restaurantId` (Rule 6: every restaurant-scoped query filters by `restaurantId`; sessions currently can only be scoped through `Table`).
   - `Order.waiter` relation to `User`, `OrderItem.dish` relation, `@@unique([restaurantId, orderNumber, <IST day>])` — needs an `orderDate` (IST date) column to make the daily counter safe.
   - `@@index([status])` on Restaurant; `@@index([assignedToId, status])` on Lead.
2. **Tailwind version**: Part 2 says "pick one in Prompt 11" (should read Prompt 12), but Prompt 1 already installs Tailwind. *Decision taken in Prompt 1: Tailwind **v4** (Next.js 15 default); SCANZAA.md updated.*
3. **Next.js version**: latest create-next-app is now past 15. *Pinned to Next.js 15 per the locked stack.*
4. **Git branching (Rule 26)**: *`main` holds only the spec docs; Phase A work happens on branch `phase-a-foundation` and merges after the Phase A DoD.*
5. **Admin in restaurant flows**: Part 5 says Super Admin/Admin cannot take orders or update item status, but `requireRestaurantRole` lets them pass. *Assumption: they pass the role guard but `requirePermission` still blocks those actions.*
6. **Sales Exec "view restaurants they onboarded"** (Part 1) has no row in the permission matrix and no `onboardedBy` link except via `Lead.assignedToId → Restaurant.leadId`. *Assumption: derived through the converted lead.*
7. **Uploads location vs PM2 cluster / multi-VPS (Setup C)**: `/uploads` on local disk won't be shared between two app VPS. *Fine for Setup A/B; Setup C needs S3/R2 or a shared volume — decide before Prompt 21.*
8. ✅ **Decided 2026-12-11 (Prompt 14): `app/sites/[slug]`.** Next.js treats `_`-folders as private, so `_sites` can't
   be a route. Only reachable through the subdomain rewrite; direct `/sites/*` hits are a 404. SCANZAA.md updated.
9. **Prisma version**: *pinned to Prisma 6* — Prisma 7 drops `url`/`directUrl` in `datasource` (Part 6 uses both).
10. **Test database**: tests run against the same Neon DB as development (they create and delete `@test.scanzaa.local`
    users). *Recommended: create a Neon branch `test` and put its two URLs in `apps/api/.env.test`; tests pick it up
    automatically.* Not blocking.
