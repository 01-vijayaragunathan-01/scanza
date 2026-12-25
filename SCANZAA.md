# SCANZAA — Multi-Restaurant Website & Ordering Platform

> One backend. One main frontend. Unlimited restaurant websites created from a dashboard,
> each with its own theme, menu, staff, tables, QR codes and live ordering.

This file is the **single source of truth** for the project. Every AI prompt in Part 9 starts with
"Read SCANZAA.md first". Keep it in the repo root and update it whenever a decision changes.

---

## Table of Contents
1. Product Overview
2. Tech Stack (locked)
3. Project Rules (must follow)
4. Architecture
5. Roles & Permission Matrix
6. Data Model (Prisma schema)
7. API Map
8. UI / Design System
9. Step-by-Step Build Prompts (run one at a time)
10. Hosting, Load Balancing & Yearly Cost
11. Environment Variables
12. Definition of Done checklist

---

## 1. Product Overview

**Scanzaa** is a SaaS platform that lets the Scanzaa team create and manage websites for many restaurants
from one place.

### Core flows
1. **Super Admin / Admin** clicks **"Add Website"** → fills a wizard (restaurant info, slug, ordering mode,
   theme colors, buttons, fonts, logo, hero image) → a new restaurant site goes live at
   `https://{slug}.scanzaa.in` (custom domain optional later).
2. The restaurant **Owner (Hotel Admin)** and **Manager** log in, add dishes, tables and staff.
3. Each **table gets its own QR code**. Customer scans → opens the restaurant site already linked to that table
   (`/t/{tableToken}`) → browses menu → adds to cart → places order. The system knows *Table 4 ordered this*.
4. **Waiter** can also take orders on a phone/tablet for any table.
5. **Chef** sees incoming dishes on a live Kitchen Display; **Waiter / Manager / Chef** see order updates in real time.
6. **Manager** creates multiple waiters and monitors them (orders taken, served, response times).
7. **Super Admin** CRUDs Admins and monitors every admin action (audit log).

### Ordering channels (chosen per restaurant at creation, editable later)
Since Prompt 21 each restaurant has three switches, any combination with at least one on (`Restaurant.qrOrdering`,
`waiterOrdering`, `kioskOrdering`). Before Prompt 21 this was one `orderingMode` (CUSTOMER_ONLY / WAITER_ONLY / BOTH),
migrated as CUSTOMER_ONLY → QR, WAITER_ONLY → Waiter, BOTH → QR + Waiter.

| Switch | What it allows | When off |
|---|---|---|
| QR | Guests order from the table QR on their phone | The QR shows the menu to browse + "Call waiter" (if waiters are on) |
| Waiter | Waiters take orders at the table on their phones | Waiters still see, serve and help |
| Kiosk (Prompt 26) | Self-order touchscreen in the restaurant, order number | — |

### Assumptions (change here if wrong)
- **Sales Executive** manages leads (restaurants interested in Scanzaa), can view restaurants they onboarded and
  request a website; **cannot** create/delete websites (only Super Admin & Admin can).
- **Owner (Hotel Admin Owner)** can do everything a Manager can inside their own restaurant, plus manage Managers
  and restaurant settings.
- Customers do **not** need an account; optional name/phone at checkout.
- Payment at the counter in v1. Online payment (Razorpay) is a later phase.

---

## 2. Tech Stack (locked — do not swap without updating this file)

| Layer | Choice |
|---|---|
| Frontend | **Next.js 15 (App Router) + TypeScript** |
| Styling | **Tailwind CSS v4** (decided in Prompt 1; CSS-first config via `@theme` in `globals.css`) |
| Dev performance | `npm run dev` also runs `scripts/warm-dev.mjs` (compiles every page in the background; `WARM=0` skips). Google fonts that are variable are loaded without fixed weights (fixed weights can break Turbopack dev). API keeps its DB pool warm (`warmPool`). Dashboards have `loading.tsx` skeletons, and every Scanzaa page shows a thin brand loading bar at the top while switching pages (`components/ui/TopLoader.tsx`, mounted by `ScanzaaTheme`; `startTopLoader()` for code-driven navigation) |
| Animation | **GSAP** + `@gsap/react` (`useGSAP`), ScrollTrigger. Public pages load GSAP lazily on idle via `useIdleGsap` (`apps/web/src/lib/gsap.ts`) for mobile performance. Landing page smooth wheel scrolling: **Lenis** (MIT; desktop + motion allowed only) |
| Notifications | **react-hot-toast** |
| Forms / validation | react-hook-form + zod |
| Data fetching | TanStack Query + axios |
| Realtime client | socket.io-client |
| Client state | Zustand (tenant-site cart only, persisted per table QR; added in Prompt 18 as its spec says) |
| Icons | lucide-react |
| QR | `qrcode` (backend generates PNG/SVG), print sheet as PDF |
| Backend | **Node.js 20+ / Express 5 + TypeScript** |
| ORM | **Prisma 6** (v7 drops `url`/`directUrl` in the datasource used below) |
| Database | **Neon Postgres** (pooled URL for app, direct URL for migrations) |
| Auth | JWT access token (15 min, `jsonwebtoken` HS256) + opaque rotating refresh token (7 days, stored as HMAC) in **httpOnly cookies** `scanzaa_at` / `scanzaa_rt`, bcrypt (via `bcryptjs`, pure JS — no native build) |
| Realtime | Socket.io + `@socket.io/redis-adapter` (needed once >1 backend instance) |
| Cache / pub-sub | Redis (self-hosted on the VPS) |
| Validation | zod (shared schemas) |
| Security | helmet, cors (allow-list + tenant subdomains), express-rate-limit, hpp |
| Logging | pino + pino-http |
| File uploads | multer → `/uploads` on VPS served by Nginx (swap to S3/R2 later) |
| Process manager | PM2 (cluster mode) |
| Reverse proxy / LB | Nginx |
| Hosting | Hostinger KVM VPS (see Part 10) |

---

## 3. Project Rules (AI and humans must follow)

### General
1. **TypeScript strict everywhere.** No `any` unless commented with a reason.
2. Read `SCANZAA.md` before every task. If a task conflicts with it, stop and ask.
3. **One prompt = one feature.** Don't touch unrelated files. Don't rewrite working code "for cleanliness".
4. After each prompt: code compiles (`tsc --noEmit`), lint passes, app starts, and you list files changed.
5. Never hardcode secrets. All config via `.env` (see Part 11). Commit `.env.example` only.
6. Every restaurant-scoped DB query **must** filter by `restaurantId`. No exceptions (tenant isolation).
7. Every mutating admin/staff action writes an `ActivityLog` row, so the **Super Admin can look up everything anyone did**
   (every platform and restaurant role, down to one website colour). A change records old → new per field with
   `diffOf()` in `meta.diff`, names the record (name / order number / bill number, not just ids) and keeps the actor's
   role at that moment (`actorRole`). No route edits or deletes these records, and they outlive a deleted restaurant.
   `test/routes.test.ts` fails when a new POST / PUT / PATCH / DELETE route records nothing. Viewing a page is not
   recorded; guests and kiosks have no account, so their orders are seen in Orders.
8. Use the shared zod schemas for both request validation (backend) and forms (frontend).
9. Money stored as **integer paise** (`priceInPaise`). Format only in UI.
10. Dates stored in UTC, displayed in `Asia/Kolkata`.

### Backend
11. Folder per module: `modules/<name>/{<name>.routes.ts, .controller.ts, .service.ts, .schema.ts}`.
    Controllers are thin; business logic lives in services.
12. Unified response shape: `{ success: true, data }` or `{ success: false, error: { code, message, details? } }`.
13. Central error handler with an `AppError` class; never `res.status(500).send(err)`.
14. Guards in this order: `authenticate` → `requirePlatformRole` / `requireRestaurantRole` → `requirePermission`.
15. Pagination for every list endpoint (`?page=&limit=`, max 100).
16. Socket events are named `domain:action` (e.g. `order:created`). Every socket joins rooms only after auth.

### Frontend
17. Server Components by default; `"use client"` only where needed (forms, GSAP, sockets, cart).
18. All buttons use the shared `<Button>` component (has the hover shine). No raw styled `<button>`.
19. All notifications via the shared `toast` helpers (success / error / loading / promise).
20. Platform UI = Scanzaa theme (cyan + white). Tenant sites = **only** that restaurant's theme tokens (CSS variables).
21. Fully responsive: test at 360px, 768px, 1024px, 1440px. Mobile-first classes.
22. Respect `prefers-reduced-motion` — disable floating/scroll animations when set.
23. Images through `next/image` with explicit sizes; hero images < 200 KB (WebP/AVIF).
24. Accessibility: semantic HTML, focus rings, alt text, color contrast ≥ 4.5:1 (validate tenant themes too).

### Git
25. Conventional commits (`feat:`, `fix:`, `chore:`). One commit per prompt minimum.
26. Branch per phase; merge to `main` only when the Definition of Done (Part 12) passes.

---

## 4. Architecture

```
                    ┌────────────────────────────────────────┐
  Customer phone ──▶│  *.scanzaa.in  (Nginx, wildcard SSL)     │
  Staff devices  ──▶│  scanzaa.in / app.scanzaa.in               │
                    └───────────────┬────────────────────────┘
                                    │ load balancing (least_conn)
              ┌─────────────────────┴───────────────────────┐
              ▼                                             ▼
   Next.js (PM2 cluster, N procs)                 Express API (PM2 cluster, N procs)
   - Landing page                                  - REST /api/v1/*
   - Platform dashboard                            - Socket.io /socket (sticky sessions)
   - Restaurant dashboard (staff)                  - Redis adapter for multi-instance sockets
   - Tenant sites via middleware rewrite                      │
                                                              ▼
                                           Neon Postgres (pooled) + Redis (local)
```

### Repo layout (monorepo, npm workspaces)
```
scanzaa/
├─ SCANZAA.md
├─ package.json                # workspaces
├─ packages/
│  └─ shared/                  # zod schemas, enums, permission matrix, types
├─ apps/
│  ├─ api/                     # Express
│  │  ├─ prisma/schema.prisma
│  │  └─ src/
│  │     ├─ config/  lib/  middlewares/  sockets/  utils/
│  │     └─ modules/ auth  users  restaurants  staff  menu  tables  orders  activity  leads  uploads
│  └─ web/                     # Next.js
│     └─ src/
│        ├─ app/
│        │  ├─ (marketing)/            # landing page  scanzaa.in
│        │  ├─ (auth)/login
│        │  ├─ (platform)/dashboard/…  # super admin / admin / sales
│        │  ├─ (restaurant)/r/[restaurantId]/…   # owner / manager / waiter / chef
│        │  └─ sites/[slug]/…          # tenant public site (rewritten from subdomain; direct hits 404)
│        ├─ components/ ui/ landing/ dashboard/ tenant/
│        ├─ lib/ api.ts  socket.ts  theme.ts  toast.ts
│        └─ middleware.ts              # host → tenant rewrite
└─ deploy/ nginx/  pm2/  scripts/
```

### Multi-tenancy (how "Add Website" creates a site)
- A "website" = a `Restaurant` row + its `Theme` JSON. **No new deployment is created.**
- `middleware.ts` reads the `Host` header:
  - `scanzaa.in` / `www` → marketing
  - `app.scanzaa.in` → dashboards
  - `{slug}.scanzaa.in` → rewrite to `/sites/{slug}/…` (folder `app/sites/[slug]`: Next.js treats `_`-folders as
    private, so `_sites` can't be a route — decided 2026-12-11; opening `/sites/…` directly is a 404)
  - (later) custom domain → lookup `Restaurant.customDomain`
- Tenant layout fetches `GET /public/restaurants/:slug` and injects theme tokens as CSS variables + fonts on
  the tenant root (`<TenantRoot>`, a wrapper inside `<body>`; the root layout owns `<html>`). Decided in Prompt 18:
  the restaurant is read **fresh on every page view** (deduped per request), not from Next's fetch cache — that
  cache only stores successful responses, so a suspended restaurant's 404 would never replace the cached copy.
  Fresh reads also make theme saves show at once, so no revalidation hook is needed. The menu is cached 30 s
  (sold-out changes arrive live over the socket).
- Inactive / suspended restaurants show a "Temporarily unavailable" page.
- Dev hosts: `localhost:3000` (marketing), `app.localhost:3000` (dashboards), `{slug}.localhost:3000` (tenants).
  Browsers treat each `*.localhost` host as its own site, so cookies set by `localhost:4000` never reach
  `app.localhost`. In dev the browser therefore calls the API **through the Next server** (`NEXT_PUBLIC_API_URL=/api/v1`;
  `next.config.ts` proxies `/api/v1`, `/socket` and `/uploads` to `API_INTERNAL_URL`) and the API's cookies are
  host-only (`COOKIE_DOMAIN` empty). **Production does the same (decided 2026-12-24):** every host calls the API on
  its own origin (`/api/v1`, proxied) with host-only cookies and `COOKIE_DOMAIN` empty, because each restaurant's
  website holds its own staff sign-in (below); one shared `.scanzaa.in` cookie would mix those sessions.
- **Where people sign in (decided with the user, 2026-12-24).** Guests never sign in. Restaurant staff (Owner,
  Manager, Cashier, Waiter, Chef) sign in on **their restaurant's own website**, `{slug}.scanzaa.in/staff`, and use
  the restaurant dashboard there (`{slug}.scanzaa.in/r/{id}/…`, the same pages as on the app host). They are never
  given or allowed the Scanzaa app. The Scanzaa team (Super Admin, Admin, Sales Executive) signs in only on
  `app.scanzaa.in`; the Super Admin opens any restaurant's dashboard from there.
  - `middleware.ts`: on a restaurant host, `/staff` shows the sign-in page and `/login`, `/refresh`, `/home`,
    `/change-password`, `/account`, `/r/…` are served there with header `x-scanzaa-site: {slug}` (set only by the
    middleware); other app paths redirect to `/staff`. The sign-in page shows the restaurant's name and logo
    (`GET /public/restaurants/:slug/staff`, drafts too, so owners can set up before going live) and footers of
    restaurant websites carry a small "Staff sign in" link.
  - `POST /auth/login` takes `restaurant` (the slug). Without it only the Scanzaa team may sign in (staff get 403
    `USE_RESTAURANT_SITE` naming their `/staff` address); with it only active members of that restaurant (403
    `NOT_THIS_RESTAURANT`; the Scanzaa team gets 403 `USE_SCANZAA_APP`). Checked after the password, so emails can't
    be probed.
  - The session is **tied to that restaurant**: the access token carries `rid`, `RefreshToken.restaurantId` keeps it
    across refreshes and password changes, `requireRestaurantRole` and socket joins refuse any other restaurant, and
    `AuthMe.site` sends staff straight to `/r/{id}`. Older staff sessions without a restaurant are refused at refresh
    (`USE_RESTAURANT_SITE`): staff sign in again on their website.
  - New accounts: the create-website result and the staff "temporary password" box show the `/staff` address.
- Auth (Prompt 14): layouts check the session server-side (`lib/server-session.ts` → `GET /auth/me` with the
  `scanzaa_at` cookie). The refresh cookie is scoped to `/api/v1/auth`, so a missing/expired access token sends the
  browser to `/refresh`, which calls `/auth/refresh` and continues (or goes to `/login`).

### QR codes ("dynamic QR")
- Each `Table` has a random `qrToken` (nanoid 12). QR encodes `https://{slug}.scanzaa.in/t/{qrToken}`.
- QR image never changes even if the menu/theme/domain-routing changes → it is *dynamic* in content.
- Manager can **regenerate** a token (old QR stops working) and **disable** a table.
- Scanning creates/joins an open `TableSession`; all orders in that session are grouped into one bill.
- Print sheet: PDF with restaurant logo + "Table 4" + QR, one per card.

### Order lifecycle
```
PLACED → ACCEPTED → PREPARING → READY → SERVED → COMPLETED
   └──────────────→ CANCELLED (by manager/owner, with reason)
```
- Item-level status for the kitchen (`OrderItem.status`: PENDING / PREPARING / READY). The first item started moves an
  ACCEPTED order to PREPARING; when every item is READY the order becomes READY automatically.
- Customer QR orders start PLACED (OWNER/MANAGER accept); orders a waiter takes start ACCEPTED.
- Who moves orders: CHEF ACCEPTED→PREPARING→READY, WAITER READY→SERVED (sets `servedAt`/`servedById`),
  OWNER/MANAGER any valid step + CANCELLED (reason required). Platform admins only view orders.
- `Order.source` = `CUSTOMER_QR` | `WAITER`, `Order.waiterId` when taken by a waiter.

### Realtime rooms
| Room | Who joins | Events |
|---|---|---|
| `restaurant:{id}:staff` | owner, manager, waiter (+ SA/Admin, view only) | `order:created`, `order:updated`, `orderItem:updated`, `table:called`, `dish:availability` |
| `restaurant:{id}:kitchen` | chef, manager (+ SA/Admin, view only) | `order:created`, `order:updated`, `orderItem:updated`, `dish:availability` |
| `restaurant:{id}:menu` | anyone viewing the public menu (`join:menu {slug}`) | `dish:availability` |
| `session:{sessionId}` | customer device (`join:session {sessionId, qrToken}`) | `order:created`, `order:updated`, `orderItem:updated` (public view: no phone / staff names) |
| `platform:admins` | super admin (joined automatically) | `activity:new` |

Contract (event names, payloads, room names, acks) lives in `packages/shared/src/realtime.ts`. The kitchen also gets
`order:updated` so it sees accept/cancel; `auth:expired` tells a staff socket its access token ran out (refresh, reconnect).

---

## 5. Roles & Permission Matrix

**Platform roles** (`User.platformRole`): `SUPER_ADMIN`, `ADMIN`, `SALES_EXECUTIVE` (sign in on `app.scanzaa.in`)
**Where restaurant roles sign in:** only on their own restaurant's website, `{slug}.scanzaa.in/staff` (Part 4).
**People on a new website (2026-12-24):** the create-website form takes the Owner and, optionally, a Manager and a
Cashier (`staff` in `POST /restaurants`; each gets a temporary password shown once); Waiters and Chefs are added under
Staff. A member's sign-in email can be changed by the Owner, Admin or Super Admin (only for accounts this restaurant
owns alone; an email in use is refused; their sessions end).
**Restaurant roles** (`RestaurantMember.role`): `OWNER`, `MANAGER`, `WAITER`, `CHEF`, `CASHIER` (Cashier added
in Prompt 21: bills and views live orders only)

| Action | Super Admin | Admin | Sales Exec | Owner | Manager | Waiter | Chef |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| CRUD Admins / Sales Execs | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View admin activity log | ✅ | own | ❌ | ❌ | ❌ | ❌ | ❌ |
| Manage leads | ✅ | ✅ | ✅ (own) | ❌ | ❌ | ❌ | ❌ |
| Create / delete restaurant website | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Edit theme / ordering mode | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Suspend restaurant | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| CRUD Owner / Manager | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ |
| CRUD Waiters / Chefs | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |
| CRUD menu categories & dishes | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Toggle dish availability (sold out) | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ✅ |
| CRUD tables / regenerate QR | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Take order for a table | ✅ | ✅ | ❌ | ✅ | ✅ | ✅* | ❌ |
| View live orders | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ (kitchen view) |
| Update item status (preparing/ready) | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ✅ |
| Mark served | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ❌ |
| Cancel order | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Reassign waiter (live board) | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Waiter performance reports | ✅ | ✅ | ❌ | ✅ | ✅ | own | ❌ |
| Create / print / settle bills (Phase E) | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Discounts, custom bill items, void bills | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Billing settings (GSTIN, FSSAI, bill layout) | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Verify GSTIN / FSSAI | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Manage kiosks (pairing) | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ |

**Super Admin (Prompt 29): every permission, in every restaurant.** Rules that look at the restaurant role (who may move
an order) treat the Super Admin as an Owner (`actingRestaurantRole()`); everything they do is recorded with role
`SUPER_ADMIN`. **Admin (2026-12-24, user's decision): everything an Owner can do inside any restaurant** (the column
above), also acting as an Owner for order moves; `test/permissions.test.ts` checks Admin ⊇ Owner.

\* only if the restaurant's waiter ordering is on (Prompt 21: `waiterOrdering`; before that `orderingMode`
`WAITER_ONLY` / `BOTH`).

**Cashier** (Prompt 21): same rights as the Manager for *creating, printing and settling bills* and viewing live
orders; no menu, staff, tables, settings, discounts or voids. The bill rows above apply to the Cashier like this:
create/print/settle ✅, discounts/custom items/void ❌, billing settings ❌.

The matrix lives in code at `packages/shared/src/permissions.ts` as `PERMISSIONS: Record<Permission, Role[]>`
and is used by both backend guards and frontend UI (hide buttons the user can't use).

---

## 6. Data Model (Prisma — starting point)

> **The live schema is `apps/api/prisma/schema.prisma`.** Additions approved 2026-12-06 (marked `// + added` there):
> `User.mustChangePassword` (default false; set true for temp passwords), `User.deletedAt`, `Restaurant.deletedAt`,
> `TableSession.restaurantId`, `Order.orderDate` (IST day, `@db.Date`) + `@@unique([restaurantId, orderDate, orderNumber])`,
> relations `Restaurant.createdBy`, `Restaurant.lead`, `Lead.assignedTo`, `Order.waiter` (SetNull), `OrderItem.dish`,
> cascade deletes from Restaurant for hard delete, and extra indexes. `ActivityLog.restaurantId` stays a plain column so
> logs survive a hard delete. Prompt 7 (approved 2026-12-06): `Order.servedAt DateTime?` + `Order.servedById String?`
> (relation `servedBy`, SetNull) — set when an order is marked SERVED; they power the waiter stats "orders served" and
> "avg PLACED→SERVED". Prompt 8 (approved 2026-12-06): `MenuCategory.deletedAt DateTime?` — categories are soft-deleted
> like dishes (a category with live dishes can't be deleted).

```prisma
generator client { provider = "prisma-client-js" }
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")        // Neon pooled (-pooler) URL
  directUrl = env("DIRECT_DATABASE_URL") // Neon direct URL for migrations
}

enum PlatformRole   { SUPER_ADMIN ADMIN SALES_EXECUTIVE }
enum RestaurantRole { OWNER MANAGER WAITER CHEF CASHIER }   // CASHIER + added (Prompt 21)
// enum OrderingMode removed in Prompt 21 (replaced by the three Restaurant switches)
enum RestaurantStatus { DRAFT ACTIVE SUSPENDED }
enum OrderStatus    { PLACED ACCEPTED PREPARING READY SERVED COMPLETED CANCELLED }
enum OrderItemStatus { PENDING PREPARING READY }
enum OrderSource    { CUSTOMER_QR WAITER }
enum LeadStatus     { NEW CONTACTED DEMO WON LOST }

model User {
  id            String        @id @default(cuid())
  name          String
  email         String        @unique
  phone         String?
  passwordHash  String
  platformRole  PlatformRole?            // null = restaurant-only user
  isActive      Boolean       @default(true)
  lastLoginAt   DateTime?
  createdById   String?
  memberships   RestaurantMember[]
  activities    ActivityLog[]
  refreshTokens RefreshToken[]
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
}

model RefreshToken {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  tokenHash String   @unique
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime @default(now())
}

model Restaurant {
  id            String           @id @default(cuid())
  name          String
  slug          String           @unique
  customDomain  String?          @unique
  status        RestaurantStatus @default(DRAFT)
  qrOrdering     Boolean         @default(true)   // Prompt 21: replaced orderingMode
  waiterOrdering Boolean         @default(true)
  kioskOrdering  Boolean         @default(false)  // at least one on (DB CHECK constraint)
  address       String?
  phone         String?
  logoUrl       String?
  currency      String           @default("INR")
  taxPercent    Int              @default(5)
  theme         Json             // see Theme shape in Part 8
  createdById   String
  leadId        String?          @unique
  members       RestaurantMember[]
  categories    MenuCategory[]
  dishes        Dish[]
  tables        Table[]
  orders        Order[]
  createdAt     DateTime         @default(now())
  updatedAt     DateTime         @updatedAt
}

model RestaurantMember {
  id           String         @id @default(cuid())
  userId       String
  restaurantId String
  role         RestaurantRole
  isActive     Boolean        @default(true)
  user         User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  restaurant   Restaurant     @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  createdAt    DateTime       @default(now())
  @@unique([userId, restaurantId])
  @@index([restaurantId, role])
}

model MenuCategory {
  id           String     @id @default(cuid())
  restaurantId String
  name         String
  sortOrder    Int        @default(0)
  isActive     Boolean    @default(true)
  restaurant   Restaurant @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  dishes       Dish[]
  @@index([restaurantId])
}

model Dish {
  id            String     @id @default(cuid())
  restaurantId  String
  categoryId    String
  name          String
  description   String?
  priceInPaise  Int
  imageUrl      String?
  isVeg         Boolean    @default(true)
  spiceLevel    Int        @default(0)   // 0-3
  isAvailable   Boolean    @default(true)
  isFeatured    Boolean    @default(false)
  prepTimeMins  Int?
  sortOrder     Int        @default(0)
  deletedAt     DateTime?                 // soft delete keeps old orders valid
  restaurant    Restaurant   @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  category      MenuCategory @relation(fields: [categoryId], references: [id])
  @@index([restaurantId, categoryId])
}

model Table {
  id           String     @id @default(cuid())
  restaurantId String
  label        String                    // "T1", "Rooftop 3"
  seats        Int        @default(4)
  qrToken      String     @unique
  isActive     Boolean    @default(true)
  restaurant   Restaurant @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  sessions     TableSession[]
  @@unique([restaurantId, label])
}

model TableSession {
  id        String    @id @default(cuid())
  tableId   String
  openedAt  DateTime  @default(now())
  closedAt  DateTime?
  table     Table     @relation(fields: [tableId], references: [id])
  orders    Order[]
  @@index([tableId, closedAt])
}

model Order {
  id            String       @id @default(cuid())
  restaurantId  String
  sessionId     String
  orderNumber   Int                        // per-restaurant daily counter
  status        OrderStatus  @default(PLACED)
  source        OrderSource
  waiterId      String?
  customerName  String?
  customerPhone String?
  note          String?
  subtotalPaise Int
  taxPaise      Int
  totalPaise    Int
  cancelReason  String?
  restaurant    Restaurant   @relation(fields: [restaurantId], references: [id])
  session       TableSession @relation(fields: [sessionId], references: [id])
  items         OrderItem[]
  createdAt     DateTime     @default(now())
  updatedAt     DateTime     @updatedAt
  @@index([restaurantId, status, createdAt])
  @@index([waiterId])
  // + added (Prompt 20, from EXPLAIN ANALYZE): [restaurantId, createdAt] (order list newest-first, analytics
  //   date ranges) and [createdAt] (platform "orders today"). See apps/api/prisma/schema.prisma for all indexes.
}

model OrderItem {
  id           String          @id @default(cuid())
  orderId      String
  dishId       String
  nameSnapshot String                       // price/name frozen at order time
  pricePaise   Int
  quantity     Int
  note         String?
  status       OrderItemStatus @default(PENDING)
  order        Order           @relation(fields: [orderId], references: [id], onDelete: Cascade)
}

model ActivityLog {
  id           String   @id @default(cuid())
  actorId      String
  actor        User     @relation(fields: [actorId], references: [id])
  restaurantId String?
  action       String                       // "restaurant.create", "dish.update"
  entityType   String
  entityId     String?
  meta         Json?
  ip           String?
  actorRole    String?                      // + added (2026-12-20): role when they did it
  createdAt    DateTime @default(now())
  @@index([actorId, createdAt])
  @@index([restaurantId, createdAt])
}

model Lead {
  id             String     @id @default(cuid())
  restaurantName String
  contactName    String
  phone          String
  email          String?
  city           String?
  status         LeadStatus @default(NEW)
  notes          String?
  assignedToId   String                     // sales executive
  createdAt      DateTime   @default(now())
  updatedAt      DateTime   @updatedAt
}
```

> **Added in Prompt 35 (additive):** `WebsiteRequest` (one per lead: `status` DRAFT / SUBMITTED / IN_SETUP, `brief`
> JSON validated by `websiteBriefSchema`, `submittedAt`, `pickedUpById`, `pickedUpAt`) and `LeadNote` (`leadId`,
> `authorId`, `body`). "Live" is not stored: a request is Live once its lead's restaurant is ACTIVE.

---

## 7. API Map (`/api/v1`)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password` |
| Platform users | `GET/POST /platform/users`, `GET/PATCH/DELETE /platform/users/:id`, `POST /platform/users/:id/reset-password` (Super Admin) |
| Activity | `GET /platform/activity?actorId=&from=&to=&action=&entityType=&restaurantId=` (`action` = prefix match) |
| Platform overview | `GET /platform/overview` (all platform roles): restaurants and leads by status, orders today (IST, cancelled excluded) and active team counts. Sales Execs get only their own leads/restaurants; `ordersToday` and `team` are `null` for them |
| Leads | `GET/POST /leads`, `GET/PATCH /leads/:id`, `GET /leads/assignees` (active sales execs, for the assign picker), `POST /leads/:id/convert` (admins). Prompt 35: `GET/PUT /leads/:id/request`, `POST /leads/:id/request/submit`, `POST /leads/:id/request/start` (team), `GET/POST /leads/:id/notes`, `POST /leads/:id/files`, `GET /platform/requests` (team) |
| Restaurants | `GET/POST /restaurants`, `GET/PATCH/DELETE /restaurants/:rid` (DELETE `?hard=true&confirm=<slug>` = permanent, Super Admin), `PATCH /restaurants/:rid/theme`, `PATCH /restaurants/:rid/status`, `GET /restaurants/check-slug?slug=` |
| Staff | `GET/POST /restaurants/:rid/staff`, `PATCH/DELETE /restaurants/:rid/staff/:memberId`, `GET /restaurants/:rid/staff/:memberId/stats`, `POST /restaurants/:rid/staff/:memberId/reset-password` (new temporary password, shown once) |
| Menu | `GET/POST /restaurants/:rid/categories`, `PATCH/DELETE …/:id`, `PATCH …/reorder`; same for `/dishes`, plus `PATCH /dishes/:id/availability` |
| Tables | `GET/POST /restaurants/:rid/tables`, `POST …/bulk`, `PATCH/DELETE …/:id`, `POST …/:id/regenerate-qr`, `GET …/:id/qr.png`, `GET …/:id/qr.svg`, `GET /restaurants/:rid/tables/qr-sheet.pdf?ids=` |
| Orders (staff) | `GET /restaurants/:rid/orders?status=&source=&waiterId=&tableId=&sessionId=&date=&from=&to=&active=&sort=`, `GET …/orders/:id`, `POST /restaurants/:rid/orders` (waiter), `PATCH …/orders/:id/status`, `PATCH …/order-items/:id/status`, `PATCH …/orders/:id/waiter` (reassign; `{ waiterId \| null }`), `POST …/tables/:id/close-session` |
| Public (no auth) | `POST /public/leads` (landing demo form, see Part 8), `GET /public/restaurants/:slug`, `GET /public/restaurants/:slug/menu`, `GET /public/tables/:qrToken`, `POST /public/tables/:qrToken/orders`, `GET /public/sessions/:id/orders?qrToken=`, `POST /public/tables/:qrToken/call-waiter` |
| Uploads | `POST /uploads/image?restaurantId=` (multipart field `file`; OWNER, MANAGER, admins; max 2 MB, jpg/png/webp → webp, max 1200 px) |
| Analytics | `GET /restaurants/:rid/analytics/summary?range=today|7d|30d` |
| Kiosks (Prompt 26) | Staff, `kiosk.manage` (Owner, Manager): `GET/POST /restaurants/:rid/kiosks`, `PATCH/DELETE …/kiosks/:id`, `POST …/kiosks/:id/pairing-code`, `POST …/kiosks/:id/disconnect`. The device, no sign-in (cookie `scanzaa_kiosk`): `POST /public/kiosk/:slug/pair`, `GET …/session`, `POST …/orders`, `POST …/forget` |
| Counter (Prompt 25) | `GET /restaurants/:rid/bills/menu` (what the counter can sell), `POST /restaurants/:rid/bills/quick`, `GET /restaurants/:rid/bills/report?date=` (day-end report) |
| Bills (Prompt 24) | `GET /restaurants/:rid/bills/waiting`, `GET /restaurants/:rid/bills?date=&status=&search=`, `POST …/bills {sessionId \| orderId}` (idempotent), `GET …/bills/:id` (refreshes an OPEN bill), `POST …/bills/:id/items`, `DELETE …/bills/:id/items/:itemId`, `PUT/DELETE …/bills/:id/discount`, `POST …/bills/:id/print`, `POST …/bills/:id/pay`, `POST …/bills/:id/void` |
| Billing settings (Prompt 23) | `GET/PATCH /restaurants/:rid/billing`, `POST /restaurants/:rid/billing/verify` (admins), `POST /uploads/document?restaurantId=` (certificates), `GET /restaurants?compliance=` |

Public order endpoint rules: rate limit per IP + per qrToken, reject if table inactive, restaurant not ACTIVE,
or QR ordering is off (`qrOrdering = false`, 403 `ORDERING_DISABLED`). Prices are always recalculated server-side.

---

## 8. UI / Design System

### Scanzaa platform theme (landing + dashboards)
**Rebrand 2026-12-12:** the product is **Scanzaa** (domain `scanzaa.in`, packages `@scanzaa/*`, spec file
SCANZAA.md); everything named Renza was renamed. Brand colour **#479087** on white, with a dark mode.

| Token | Light | Dark |
|---|---|---|
| `--brand-50 … 950` | `#e8fffb` … **`#479087` (500)** … `#00806f` (700) … `#003530` (950) | same scale |
| background | `#ffffff` | `#060b0d` |
| surface | `#f6faf9` | `#0d1619` |
| ink (text) / muted | `#071a1c` / `#5b6b70` | `#e9f5f3` / `#94a7ab` |
| line | `#e1ebea` | `#1c2a2e` |
| radius | `rounded-xl` cards, `rounded-full` pills | |
| font | Dashboards: Plus Jakarta Sans (headings) + Inter (body). **Landing page: Franchise-style display headings + Rubik (body)** (`.landing-fonts`, `app/fonts.ts`), all via `next/font`. Requested display font is **Franchise** (Derek Weathersbee); its official source (Lost Type) sells personal-use licences only, so **Bebas Neue** (SIL OFL) stands in until licensed Franchise files are supplied (swap to `next/font/local`, same `--font-display` variable) | |

**Logo:** `apps/web/src/components/brand/Logo.tsx` (`<Logo size onDark>`, `<LogoMark>`), SVG paths traced from the
supplied logo into `brand/logoPaths.ts` (use `fill-rule="evenodd"`). Favicon, apple icon and OG image use the mark on
`#060b0d`. **Dark mode:** `data-theme="dark"` on `<html>` re-points the tokens (`@custom-variant dark`); the marketing
layout sets it before paint from `localStorage['scanzaa-theme']` (default: system), toggled by
`components/brand/ThemeToggle.tsx`.

**Platform-wide (2026-12-12):** the same fonts, colours and light/dark theme apply to every Scanzaa page — landing,
sign-in/account pages, platform and restaurant dashboards, waiter app. `components/brand/ScanzaaTheme.tsx` (in each
Scanzaa layout) runs before paint: it sets `data-theme` from `localStorage['scanzaa-theme']` (default: system) and adds
`scanzaa-ui` + the font variables to `<html>`, so toasts, menus and dialogs match. The toggle sits in the dashboard top
bar and on the sign-in pages (one setting for the whole platform). Tokens: `background`, `surface` (dashboard page),
`card` (panels: #fff / #111d21), `ink`, `muted`, `line`; status tints get `dark:` variants (`…-500/15` fills, `…-300`
text). The kitchen display is always dark (`data-theme="dark"` on its root). Printing always uses light colours.
Restaurant sites never get the Scanzaa theme or fonts: `TenantRoot` re-points `--font-*` to the restaurant's fonts,
also inside dashboard previews.

Implementation (Prompt 12): the tokens live in `apps/web/src/app/globals.css` (`@theme static`, Tailwind v4) as
`brand-50…950`, `background`, `surface`, `ink`, `muted`, `line`, `success`, `warning`, `danger`, `font-sans` (Inter),
`font-heading` (Plus Jakarta Sans). **Contrast rule:** the primary button is brand-500 with **brand-950 text**
(7.4:1); text links on white use **brand-700** (4.9:1), on dark brand-400/500; white text never sits on brand-500. Shared components are in `apps/web/src/components/ui`
(import from `@/components/ui`); modals/drawers/confirm use the native `<dialog>`; toasts render in a top-layer
popover so they stay above open modals. Showcase: `/ui-kit` (dev only).

### Shine button (required on every button)
```css
.btn-shine { position: relative; overflow: hidden; isolation: isolate; }
.btn-shine::after {
  content: ""; position: absolute; inset: 0; z-index: -1;
  background: linear-gradient(120deg, transparent 20%, rgba(255,255,255,.55) 50%, transparent 80%);
  transform: translateX(-120%); transition: transform .7s ease;
}
.btn-shine:hover::after, .btn-shine:focus-visible::after { transform: translateX(120%); }
@media (prefers-reduced-motion: reduce) { .btn-shine::after { transition: none; } }
```
`<Button variant="primary|secondary|outline|ghost|danger" size="sm|md|lg" loading>` wraps this.

### Landing page (scanzaa.in) — redesigned 2026-12-12
Clean and modern, brand #479087 on white with a dark mode, real photos (Unsplash licence, credited in
`apps/web/public/landing/CREDITS.md`, lazy-loaded via `next/image`), GSAP scroll animation. No eyebrow labels, badge
pills or decorative divider lines; no invented testimonials or stats.

1. **Navbar** (`landing/Navbar.tsx`) — logo; **signed out:** only Log in, light/dark toggle and "Get a demo" (no links
   to page sections). **Signed in:** the pages the user's roles can open, from the same RBAC list as the dashboard
   sidebar (`components/dashboard/nav.ts` → `landing/useLandingUser.ts`), e.g. Super Admin: Overview, Restaurants,
   Leads, Admins & sales, Activity log; Admin: no Admins & sales; Sales Exec: Overview, Restaurants, Leads; Owner /
   Manager / Waiter / Chef: their restaurant pages. First 4 inline, the rest under "More"; account menu with
   Dashboard, Account, Log out. Needs `COOKIE_DOMAIN=.scanzaa.in` in production so the landing host sees the session
   (in dev, browsers reject `.localhost` cookies, so the landing always shows the signed-out navbar).
2. **Hero** — headline in the centre ("Scan Discover Dine", no full stops, rises word by word), large square 1:1
   food photo cards floating on the left and right (xl+, width scales with the screen, scroll parallax); below xl
   they drift past in a strip under the text. Behind it: a generated photo of guests scanning table QR codes in a restaurant
   (`public/landing/hero-scene.webp`, 20 % opacity, radial fade, `.hero-scene`), then a faint 56 px grid (`.hero-grid`, ~6–7 % opacity, radial fade) sits
   behind it in both themes. No word-separator dots anywhere on the landing page.
3. **Marquee** and **Statement** (words light up one by one with scroll).
4. **How it works** (`landing/Journey.tsx`, `#how-it-works`) — an S-shaped path that starts inside card 1, passes
   cards 2 and 3 and ends inside card 4 (Scan → Discover → Dine → Pay). The path is a free-hand S, not a
   geometric one: smooth cubic curves (matching tangents at each card) that swoop out and back between portrait (3:4)
   cards stepping down the page on alternating sides, across the page width (up to 1680 px), with a thick round-capped
   line. Each card glides in from its own side (right-hand cards from the right) as it scrolls into view. The path
   draws with scroll (smoothed scrub); the moment its drawn edge first touches a card's box, the card flips from its photo to the step text and **shines**: a band of light sweeps across
   it and a highlight keeps running round its edge. Phones/tablets: a vertical rail, cards flip as they reach the
   middle of the screen. Without JS or with reduced motion the cards show the text side.
5. **Roles** (stacking cards) and **Ordering modes**. (The Features bento and a later "Made for every kind of
   place" section were both removed on 2026-12-12 at your request.)
6. **Team** (`landing/Team.tsx`) — round photos in a row; on desktop the section pins and the row scrolls sideways.
   Members come from `apps/web/src/config/team.ts` (currently **placeholders**: replace before launch).
7. **FAQ**, **Demo** (`#demo`), **Footer** (dark, logo, CTA, giant wordmark fill). **Pricing removed** (2026-12-12).

**Demo form → Lead:** `POST /api/v1/public/leads` (no auth) with `publicLeadSchema` (shared). Spam protection: 5 per
10 min per IP, honeypot field `website`, submissions faster than 2.5 s dropped silently, same phone within 24 h
de-duplicated; always answers `201 { received: true }`. Assigned to `PUBLIC_LEAD_ASSIGNEE_EMAIL` (active Sales Exec)
→ else the Sales Exec with the fewest open leads → else the oldest active Super Admin (503 if none). No ActivityLog
row (no actor, like guest QR orders). Toasts via react-hot-toast (`lib/toast.ts`).

**Backdrop** (`landing/LandingBackground.tsx`): one fixed layer behind every section — three soft radial lights
(teal, sky, mint; ~10–20 % opacity) that drift slowly and travel across the page with scroll, plus a fine grain texture
(~5–7 %). Sections stay transparent so it shows through everywhere; cards keep their own surface.
**Section photos** (`landing/SectionPhoto.tsx`): a few sections only carry a washed-out photo (8 % light, 9 % dark,
faded top and bottom, slow parallax): Statement (chef), Ordering modes (waiter), FAQ (thali).

All motion runs inside `gsap.matchMedia('(prefers-reduced-motion: no-preference)')`; GSAP (with SplitText and
MotionPathPlugin, `loadGsapExtras()`) loads when the browser is idle. Lenis smooths wheel scrolling and in-page
anchor links (`LandingMotion`), feeding ScrollTrigger; it is off for touch screens and reduced motion.

### Tenant theme shape (`Restaurant.theme` JSON)
```ts
type TenantTheme = {
  colors: { primary: string; secondary: string; accent: string; background: string;
            surface: string; text: string; mutedText: string };
  button: { radius: "none"|"sm"|"md"|"lg"|"full"; style: "solid"|"outline"|"soft"; shine: boolean };
  font: { heading: "Poppins"|"Playfair Display"|"Inter"|"Lora"|"Montserrat"|"Cormorant Garamond"|"Oswald";
          body: "Inter"|"Open Sans"|"Lato" };
  layout: { menuStyle: "grid"|"list"|"cards"; heroStyle: "image"|"split"|"minimal"; showVegFilter: boolean };
  hero: { title: string; subtitle: string; imageUrl?: string };
  logoUrl?: string;
  site?: SiteContent; // the website's sections (below); absent = defaultSite()
};
```

**Website sections (`theme.site`, decided 2026-12-11).** The public home page is built from sections the owner
(and the Scanzaa team: `RESTAURANT_THEME_EDIT`) edits at `/r/{id}/website`. No Prisma change: it lives in the theme
JSON, validated by `siteSchema` (`packages/shared/src/site.ts`).
```ts
type SiteContent = {
  template?: "fine-dining"|"modern-cafe"|"street-food"|"traditional";
  decor: "classic"|"elegant"|"airy"|"bold"|"warm";            // section-title style
  navbar: { variant: "solid"|"transparent"|"centered"; showLinks: boolean; ctaLabel: string };
  sections: Section[];                                       // order = page order, each type once
  footer: { variant: "simple"|"columns"; tagline: string;
            social: { instagram?, facebook?, youtube?, x?, google? } };
};
// every section: { type, enabled, title, subtitle, variant, ... }
// details  (strip|cards):   cuisine, priceRange (₹…₹₹₹₹), highlights[] (pure-veg, parking, card-upi, …)
// menu     (grid|carousel|list): source featured|all, limit 3–12 — dishes + photos come from the menu
// about    (image-left|image-right|centered): body, imageUrl, signatureName, signatureRole
// gallery  (grid|masonry|carousel): images [{ url, alt }] ≤ 24
// reviews  (cards|carousel|quote): items [{ name, text, rating 1–5, source }] ≤ 12 — entered by the restaurant,
//          never invented by Scanzaa
// visit    (split|stacked): hours (7 days, Monday first, close < open = past midnight), showMap, mapQuery,
//          email, whatsapp — address and phone come from the restaurant
```
Disabled sections and sections with nothing to show (no photos, no story…) are not rendered. Templates
(`SITE_TEMPLATES`, `applySiteTemplate`) set colours, fonts, buttons, hero/menu layout, decor, navbar/footer style
and section variants, and keep all text and photos. `PATCH /restaurants/:id/theme` keeps the stored `site` when a
body has none (the Settings wizard edits only the look).

Theme presets in the wizard: *Cyan Fresh, Spice Red, Café Brown, Midnight Gold, Leaf Green, Minimal Mono*
(`packages/shared/src/theme.ts` → `THEME_PRESETS`).
Contrast check runs on save; warn if < 4.5:1 for text/background, text/surface, mutedText/background,
mutedText/surface and the button label on `primary` (label = white or slate-900, whichever reads better).
Slugs: `a-z0-9` with single hyphens, not at the start/end (DNS label), 3–40 chars, reserved list in `packages/shared/src/slug.ts`.

---

## 9. Step-by-Step Build Prompts

Run these **in order, one per session/message**. After each one: run the app, test, commit, then go to the next.
Paste the prompt exactly; every prompt assumes `SCANZAA.md` is in the repo root.

---

### Phase A — Foundation

**Prompt 1 — Monorepo setup**
```
Read SCANZAA.md fully. Set up the monorepo exactly as in "Repo layout":
npm workspaces with packages/shared, apps/api, apps/web.
- Root: package.json (workspaces), .gitignore, .editorconfig, .prettierrc, eslint config, tsconfig.base.json (strict).
- packages/shared: TypeScript lib exporting enums (PlatformRole, RestaurantRole, OrderingMode, OrderStatus, …)
  and an empty permissions.ts. Build with tsup.
- apps/api: empty Express 5 + TS skeleton that starts on PORT from .env and returns {success:true,data:"ok"} on GET /api/v1/health.
- apps/web: Next.js 15 App Router + TS + Tailwind + src/ dir, default page only.
- Root scripts: dev (runs api+web concurrently), build, lint, typecheck.
- Add .env.example files per Part 11.
Do not build any features yet. At the end list every file created and the commands to run.
```

**Prompt 2 — Backend core**
```
Read SCANZAA.md (Rules 11-16). In apps/api build the core infrastructure only:
- src/config/env.ts: zod-validated env loader (fail fast on missing vars).
- src/lib/logger.ts (pino), src/lib/prisma.ts (singleton PrismaClient).
- Middlewares: helmet, cors (allow-list from env + regex for *.ROOT_DOMAIN), cookie-parser, express.json limit 1mb,
  hpp, pino-http, global rate limit, requestId.
- utils/AppError.ts, utils/asyncHandler.ts, utils/response.ts (ok(), fail()), middlewares/validate.ts (zod body/query/params),
  middlewares/errorHandler.ts and notFound.ts following the unified response shape.
- src/app.ts (express app) and src/server.ts (http server, graceful shutdown on SIGTERM/SIGINT).
- Route mounting at /api/v1 with a modules/ folder pattern; keep /health.
Write a short README in apps/api explaining the structure.
```

**Prompt 3 — Database schema on Neon**
```
Read SCANZAA.md Part 6. In apps/api:
- Install prisma + @prisma/client. Create prisma/schema.prisma exactly from Part 6 (you may add indexes, not remove fields).
- Configure DATABASE_URL (Neon pooled, with ?sslmode=require&connection_limit=5 — no pgbouncer=true, see Part 10) and DIRECT_DATABASE_URL.
- Create the first migration.
- prisma/seed.ts: create one SUPER_ADMIN from env (SEED_SUPERADMIN_EMAIL / PASSWORD, bcrypt cost 12) and
  one demo restaurant "Demo Bistro" (slug demo) with default Cyan Fresh theme, 3 categories, 8 dishes, 5 tables
  with nanoid(12) qrTokens, and one user per restaurant role (OWNER, MANAGER, WAITER, CHEF).
- Add npm scripts: db:migrate, db:deploy, db:seed, db:studio.
Explain how to get both Neon connection strings from the Neon console.
```

---

### Phase B — Backend features

**Prompt 4 — Auth & RBAC**
```
Read SCANZAA.md Parts 3 and 5. Build modules/auth and the guard middlewares:
- POST /auth/login (email+password) → sets httpOnly, Secure, SameSite=Lax cookies: access (15m) and refresh (7d),
  cookie domain = .ROOT_DOMAIN so all subdomains share it. Store hashed refresh tokens in RefreshToken; rotate on refresh;
  revoke on logout; detect reuse (revoke all user tokens).
- GET /auth/me returns user + platformRole + memberships [{restaurantId, restaurantName, slug, role}].
- POST /auth/change-password.
- Login rate limit: 5/min per IP+email. Update lastLoginAt.
- middlewares: authenticate, requirePlatformRole(...roles), requireRestaurantRole(...roles) (reads :rid param,
  SUPER_ADMIN and ADMIN always pass), requirePermission(permission).
- packages/shared/permissions.ts: implement the full matrix from Part 5 as typed constants + can(role, permission) helper.
- lib/activity.ts: logActivity(req, {action, entityType, entityId, restaurantId, meta}) helper.
Add tests with vitest + supertest for login, refresh rotation, and one guard.
```

**Prompt 5 — Platform users & activity monitoring**
```
Read SCANZAA.md. Build modules/users (platform users) and modules/activity:
- Super Admin only: CRUD for ADMIN and SALES_EXECUTIVE users (create with temp password, activate/deactivate,
  reset password, soft delete). Super Admin cannot delete themselves; there must always be ≥1 active SUPER_ADMIN.
- GET /platform/activity with filters (actorId, action, restaurantId, date range) + pagination. Admin sees only own.
- Every user mutation calls logActivity. Emit socket-ready event hook (just a function stub for now: emitPlatformActivity).
- Add modules/leads per the API map: sales exec sees/edits only leads assignedTo them; admins see all;
  POST /leads/:id/convert returns pre-filled data for the restaurant wizard (does not create the restaurant).
```

**Prompt 6 — Restaurants (websites)**
```
Read SCANZAA.md Parts 4 (Multi-tenancy) and 8 (Tenant theme). Build modules/restaurants:
- POST /restaurants (SUPER_ADMIN, ADMIN): name, slug, orderingMode, contact info, theme (zod-validated TenantTheme),
  owner {name,email,phone} → in one transaction create Restaurant, the OWNER user (or link existing by email) and membership.
  Return the owner's temporary password once.
- Slug rules: lowercase, a-z0-9-, 3-40 chars, reserved list (www, app, api, admin, mail, static, cdn, scanzaa). GET /restaurants/check-slug.
- GET list (search, status filter, pagination), GET one, PATCH info, PATCH /theme (OWNER allowed), PATCH /status
  (DRAFT/ACTIVE/SUSPENDED), DELETE (soft: set SUSPENDED + deletedAt; hard delete only for Super Admin with confirm flag).
- Theme presets defined in packages/shared/themePresets.ts (6 presets from Part 8) and a contrastRatio() util.
- Public: GET /public/restaurants/:slug returns only public fields + theme (404 if not ACTIVE). Add Cache-Control headers.
  (Decided 2026-12-11: a DRAFT answers 404 `RESTAURANT_NOT_PUBLISHED` and the site shows "Opening soon"; SUSPENDED
  answers 404 `RESTAURANT_UNAVAILABLE` → "Temporarily unavailable".)
- Log activity on every mutation.
```

**Prompt 7 — Staff management**
```
Read SCANZAA.md Part 5. Build modules/staff under /restaurants/:rid/staff:
- List members with role filter. Create member (name, email, phone, role, temp password).
  OWNER can create MANAGER/WAITER/CHEF; MANAGER can create WAITER/CHEF only. Nobody below OWNER can edit an OWNER.
- PATCH (role change respecting the same rules, activate/deactivate), DELETE (deactivate membership).
- GET /:memberId/stats?range=today|7d|30d for waiters: orders taken, orders served, avg time PLACED→SERVED,
  total value taken. Use efficient Prisma aggregate/groupBy queries.
- Log activity on all mutations.
```

**Prompt 8 — Menu (categories & dishes) + uploads**
```
Read SCANZAA.md. Build modules/menu and modules/uploads:
- Categories CRUD + reorder (array of ids). Dishes CRUD with fields from schema; soft delete; reorder within category;
  PATCH /dishes/:id/availability (CHEF also allowed).
- Permissions per matrix (OWNER, MANAGER, ADMIN, SUPER_ADMIN for CRUD).
- Every query scoped by restaurantId — add a test proving a manager of restaurant A cannot touch restaurant B's dish.
- Public GET /public/restaurants/:slug/menu: active categories with available + unavailable(sold out flag) dishes, sorted.
- POST /uploads/image: multer memory storage, max 2MB, mime check, convert to webp with sharp (max 1200px), save to
  UPLOAD_DIR/{restaurantId}/{nanoid}.webp, return public URL (UPLOAD_PUBLIC_URL).
```

**Prompt 9 — Tables & QR codes**
```
Read SCANZAA.md "QR codes". Build modules/tables:
- CRUD tables (label unique per restaurant, seats, isActive). Bulk create: {prefix:"T", from:1, to:20}.
- qrToken = nanoid(12). POST /:id/regenerate-qr (invalidates old QR, logs activity).
- GET /:id/qr.png and qr.svg using the `qrcode` package; URL = https://{slug}.{ROOT_DOMAIN}/t/{qrToken}
  (use TENANT_URL_TEMPLATE env so localhost dev works, e.g. http://{slug}.localhost:3000).
- GET /tables/qr-sheet.pdf: A4 PDF (pdfkit), 6 cards per page, each with restaurant name, logo if any, table label, QR, "Scan to order".
- Public GET /public/tables/:qrToken → {restaurant public info, table {id,label}, orderingMode, openSessionId}.
  Opens a TableSession if none open.
```

**Prompt 10 — Orders**
```
Read SCANZAA.md "Order lifecycle" and API map. Build modules/orders:
- Public POST /public/tables/:qrToken/orders: items [{dishId, quantity, note}], customerName?, customerPhone?, note?.
  Reject if orderingMode = WAITER_ONLY, table inactive, restaurant not ACTIVE, any dish unavailable/deleted.
  Recalculate prices server-side, snapshot name/price, compute tax from restaurant.taxPercent, assign daily orderNumber
  (transaction-safe, per restaurant per IST day). Rate limit 10/min per IP and per qrToken.
- Staff POST /restaurants/:rid/orders (waiter mode) with tableId: allowed only if mode is WAITER_ONLY or BOTH; source=WAITER, waiterId=current user.
- PATCH order status with a transition map (invalid transitions → 409). CHEF: ACCEPTED→PREPARING→READY.
  WAITER: READY→SERVED. MANAGER/OWNER: any valid transition + CANCELLED with reason.
- PATCH order-item status (chef). When all items READY → order auto READY.
- POST close-session: closes TableSession, marks its SERVED orders COMPLETED, returns bill summary.
- GET lists with filters (status, source, waiterId, date) + "active" shortcut (not COMPLETED/CANCELLED).
- Public GET /public/sessions/:id/orders for the customer's order tracking.
- POST /public/tables/:qrToken/call-waiter (rate limited 1/min per table).
Leave realtime emits as calls to an events.ts module with empty functions — wired up in the next prompt.
```

**Prompt 11 — Realtime with Socket.io**
```
Read SCANZAA.md "Realtime rooms" and the architecture diagram. Implement src/sockets:
- Socket.io server on the same HTTP server, path /socket, CORS same as REST.
- Auth: staff sockets authenticate from the access-token cookie (handshake); then client emits "join:restaurant" {restaurantId}
  and server checks membership → joins restaurant:{id}:staff and/or :kitchen depending on role.
- Customer sockets: emit "join:session" {sessionId, qrToken} → validated → joins session:{id}.
- Super admin joins platform:admins.
- Fill events.ts: order:created, order:updated, orderItem:updated, table:called, activity:new, dish:availability.
- Add @socket.io/redis-adapter using REDIS_URL (skip adapter if REDIS_URL empty, for local dev).
- Document in apps/api/README how sticky sessions must be configured in Nginx.
```

---

### Phase C — Frontend

**Prompt 12 — Frontend foundation & design system**
```
Read SCANZAA.md Parts 3 (Frontend rules) and 8. In apps/web:
- Tailwind theme with the Scanzaa tokens (brand-50…700), fonts via next/font (Plus Jakarta Sans + Inter).
- components/ui: Button (shine effect exactly as in Part 8, variants, sizes, loading spinner, asChild support),
  Input, Textarea, Select, Switch, Badge, Card, Modal (accessible), Drawer, Tabs, Skeleton, EmptyState, ConfirmDialog,
  DataTable (sortable, paginated), Avatar, ColorPicker.
- lib/toast.ts wrapping react-hot-toast (success/error/loading/promise) + <Toaster> in root layout styled cyan/white.
- lib/api.ts axios instance (withCredentials, baseURL from env, 401 → call /auth/refresh once then retry, else redirect to login).
- TanStack Query provider. lib/socket.ts singleton client.
- AuthProvider + useAuth() using /auth/me; usePermission(permission) using packages/shared permissions.
- A /ui-kit dev page showing every component.
```

**Prompt 13 — Landing page**
```
Read SCANZAA.md Part 8 "Landing page". Build app/(marketing) for scanzaa.in:
- Navbar and Footer exactly as described; fully responsive with a GSAP mobile drawer.
- All sections 2-10 from Part 8 as separate components in components/landing/.
- Hero: white background, cyan gradient blobs, headline, two shine buttons, and 6-8 floating food/restaurant images
  (use royalty-free images saved to /public/images/hero as WebP, or illustrative SVGs) animated with GSAP via useGSAP:
  infinite yoyo float with different durations/delays, slight rotation, and mouse-parallax on desktop only.
- ScrollTrigger reveals (fade-up stagger) for each section; animated line in How it works; live recolor demo in theme section.
- Pricing values come from one config file (config/pricing.ts) with placeholder numbers. *(Pricing section removed
  2026-12-12 — see Part 8.)*
- No invented testimonials or customer statistics.
- prefers-reduced-motion disables all GSAP animations. Lighthouse target ≥ 90 performance on mobile.
- SEO: metadata, Open Graph image, sitemap.ts, robots.ts.
```

**Prompt 14 — Auth pages & dashboard shell**
```
Read SCANZAA.md. Build:
- app/(auth)/login: clean cyan/white card, react-hook-form + zod, toast on error, redirect after login:
  platform users → /dashboard; restaurant-only users with 1 membership → /r/{restaurantId}; multiple → a restaurant picker.
- Change-password page; force password change on first login if a flag in /auth/me says so (add mustChangePassword to User and API if missing).
- Dashboard shell: collapsible sidebar + topbar with user menu, role-based nav items driven by the permission matrix,
  mobile bottom nav for staff roles. Breadcrumbs. Route guards in layouts (server-side check via /auth/me with cookies).
- middleware.ts host routing from SCANZAA.md Part 4 (marketing, app, tenant subdomain rewrite to /sites/[slug]) —
  support *.localhost in dev.
```

**Prompt 15 — Super Admin / Admin / Sales screens**
```
Read SCANZAA.md Part 5. Build platform pages under /dashboard:
- Overview: counts (restaurants by status, orders today across platform, active admins), recent activity.
- Admins & Sales Execs (Super Admin only): DataTable, create/edit modal, activate/deactivate, reset password with copyable temp password.
- Activity Log: filters (actor, action, restaurant, date range), live updates via socket activity:new, JSON meta viewer.
- Restaurants list: search, status filter, cards/table toggle, quick actions (open site, open dashboard, suspend, edit theme).
- Leads (Sales Exec + admins): kanban by LeadStatus with drag to change status, lead detail drawer, "Convert to website" button
  (admins only) that opens the Add Website wizard pre-filled.
Use toasts for every mutation result.
```

**Prompt 16 — "Add Website" wizard with live theme customizer**
```
Read SCANZAA.md Parts 4 and 8 (TenantTheme). Build /dashboard/restaurants/new (and reuse it for edit):
Step 1 Basics: name, slug (auto from name, live availability check, shows final URL), address, phone, tax %.
Step 2 Ordering mode: 3 selectable cards (Customer only / Waiter only / Both) with short explanation.
Step 3 Branding: logo upload, hero title/subtitle/image upload.
Step 4 Theme: preset picker + full customizer (all colors with ColorPicker, button radius/style/shine, fonts, menu layout,
  hero style). RIGHT SIDE: live preview of the tenant site (hero + 2 categories + dish cards + cart button) rendered with
  the same tenant components used in /sites, updating instantly; desktop/mobile preview toggle; contrast warnings.
Step 5 Owner account: name, email, phone → on submit show the owner's temp password + site URL + "Download QR sheet later" note.
Save as DRAFT or Publish (ACTIVE). Progress bar, back/next, validation per step, toast on success/error.
```

> Built (Prompt 16): `/dashboard/restaurants/new` and `/dashboard/restaurants/{id}/edit` (edit = steps 1–4).
> "Convert to website" stores the prefill with `saveLeadPrefill()` (`components/platform/leadPrefill.ts`) and opens
> `/new?lead={id}`; the wizard reads it with `takeLeadPrefill(id)` and calls `POST /leads/:id/convert` (read-only)
> only when nothing is stored. Logo and hero image are picked in step 3 but uploaded **after** the restaurant exists
> (`POST /uploads/image` needs its id), then attached with `PATCH /restaurants/:rid/theme` (+ `logoUrl`). The preview
> and the tenant site share `components/tenant/*` (theme → `--t-*` CSS variables, `TenantButton`, hero, menu parts);
> they lay out by **container** width, so a 375 px preview frame shows the phone layout.

**Prompt 17 — Restaurant dashboard: menu, tables, staff**
```
Read SCANZAA.md. Build /r/[restaurantId] pages (Owner/Manager; respect permissions):
- Overview: today's orders, revenue, active tables, top dishes, live order feed.
- Menu: categories sidebar with drag-reorder, dish grid with search/filter (veg, availability), create/edit dish drawer
  with image upload, quick sold-out toggle, drag reorder.
- Tables & QR: grid of tables, bulk create, regenerate QR (confirm dialog), download single PNG, download PDF sheet,
  live occupancy indicator (open session), close session → bill summary modal (printable).
- Staff: list by role, create/edit, deactivate, waiter performance cards (from /stats) with range selector.
- Settings (Owner): restaurant info, ordering mode, theme editor (reuse wizard Step 4 component).
```

> Built (Prompt 17): `/r/{id}` Overview, `/menu`, `/tables`, `/staff`, `/settings` (`components/restaurant/*`).
> Added `GET /restaurants/:rid/analytics/summary` from the API map (owners, managers, admins). Dish and category
> reorder use native drag and drop with a keyboard path (grip + arrow keys) and "Move" menu items for touch screens;
> dishes reorder only inside one category with no filters (the API takes the full list). Images upload when the
> dish is saved (`lib/uploads.ts`). Close session needs `order.markServed` (owner/manager/waiter), so admins see
> occupancy but no "Close & bill". Settings reuses the wizard in edit mode; "Save & publish" shows only to people
> with `restaurant.suspend` (the Scanzaa team), since owners can't change status.

**Prompt 18 — Tenant public site (customer QR ordering)**
```
Read SCANZAA.md Parts 4 and 8. Build app/sites/[slug]:
- Layout: fetch public restaurant, inject theme tokens as CSS variables, load chosen Google fonts, themed Button (shine if enabled).
- Home (/): hero per heroStyle, featured dishes, menu entry. If not reached via QR, show menu in browse mode with a
  "Scan the QR on your table to order" notice.
- /t/[qrToken]: resolves table, stores {qrToken, sessionId, tableLabel} in sessionStorage, shows "Table 4" chip.
- Menu page: sticky category tabs with scroll-spy, veg filter, search, dish cards per menuStyle, sold-out state,
  dish detail bottom-sheet with quantity + note.
- Cart (Zustand, persisted per qrToken): bottom floating bar, cart drawer, edit quantities, place order → toast →
  order tracking page that updates live via socket (session room) with a status stepper.
- If orderingMode = WAITER_ONLY: hide cart, show "Call waiter" button (rate-limited endpoint) instead.
- Mobile-first, fast: menu is server-rendered, images lazy-loaded, works on slow 3G.
```

> Built (Prompt 18): `app/sites/[slug]/{layout, page, menu, orders, t/[qrToken]}` + `components/site/*`.
> Tenant URLs: `/` home, `/menu`, `/t/{qrToken}` (scan → stores `{qrToken, tableLabel, sessionId}` in
> sessionStorage → `/menu`), `/orders` (tracking). The cart lives in localStorage keyed by qrToken and is
> re-priced by the API; lines whose dish sold out block "Place order". Adding a dish opens the sheet
> (quantity + note). "Call waiter" shows in WAITER_ONLY mode (instead of the cart) and on the tracking page;
> the button waits out the API's 1-per-minute limit. Browse mode (no QR) shows "Scan the QR on your table to
> order" and no Add buttons.

**Prompt 19 — Waiter app, Kitchen Display & live order board**
```
Read SCANZAA.md "Order lifecycle" and "Realtime rooms". Build staff live screens under /r/[restaurantId]:
- Waiter (/waiter): mobile-first. Table grid (free/occupied/needs attention), tap table → menu picker → cart → place order
  (only if mode allows). "My orders" list; READY orders highlighted with sound + vibration + toast; mark SERVED.
  Waiter-call alerts from customers.
- Chef Kitchen Display (/kitchen): full-screen, dark-friendly but cyan accents, columns NEW / PREPARING / READY,
  order cards with table, time elapsed (turns amber >10m, red >20m), item-level tap to toggle status, sold-out toggle.
  New order sound alert (with a user-gesture "Enable sound" button), auto-reconnect indicator.
- Manager live board (/orders): all active orders with filters, accept/cancel, reassign waiter, waiter activity panel.
All screens subscribe to socket rooms and update TanStack Query caches; show a toast for every new order.
```

---

### Phase D — Hardening & deployment

> Built (Prompt 19): `/r/[id]/waiter` (tables), `/r/[id]/waiter/orders` (my orders), `/r/[id]/kitchen`,
> `/r/[id]/orders` (live board) + `components/restaurant/live/*`. All share `useLiveOrders` (active orders in
> TanStack Query, updated from `order:created/updated` and `orderItem:updated`, refetch on reconnect).
> Sounds are Web Audio tones (no files), on only after a tap on "Enable sound" (remembered per device).
> Kitchen columns: New = PLACED + ACCEPTED (PLACED waits for a manager), Preparing, Ready. A waiter's "My
> orders" = orders assigned to them plus QR orders with no waiter. New permission `order.reassign` (Owner,
> Manager) for `PATCH /restaurants/:rid/orders/:id/waiter` (active orders, active waiters of the restaurant).

**Prompt 20 — Testing, security & performance pass**
```
Read SCANZAA.md Rules and Part 12. Do a hardening pass:
- Backend: vitest+supertest coverage for auth, tenant isolation (every module), order transitions, public order rejection rules.
- Check every route has validate() + correct guards; add any missing; add per-route rate limits for public endpoints.
- Add DB indexes for slow queries (explain analyze the order list and stats queries).
- Frontend: Playwright e2e for: admin creates website → owner adds dish → customer scans QR URL and orders →
  chef marks ready → waiter marks served.
- Lighthouse on landing and tenant menu (mobile) ≥ 90; fix issues.
- Produce a SECURITY.md summarizing protections and any known gaps.
```
*Decisions (Prompt 20):* Playwright runs on the installed Microsoft Edge (`channel: 'msedge'`, no browser download)
against the dev servers, with throwaway `@test.scanzaa.local` accounts created and deleted by its global setup/teardown.
Public restaurant and menu reads are limited to 120/min per IP **and** restaurant; the tenant site's server forwards the
guest's `X-Forwarded-For` on its fresh reads. A tiny local `@font-face` ("Scanzaa Rupee", U+20B9 only) leads every font
stack so ₹ doesn't pull Google's latin-ext files. Route policy (validate, guards, order, public limits) is enforced by
`apps/api/test/routes.test.ts`. See SECURITY.md.

### Phase E — Ordering channels, billing & kiosk (added 2026-12-14)

Decisions (2026-12-14, with the client): one ordering system for **Customer QR, Waiter and Kiosk** in any combination;
a **billing system without payments** (Scanzaa prints the bill; the guest pays the restaurant directly, e.g. the
manager types the amount into GPay and the guest scans; staff only *record* how it was paid); **Owner, Manager and a
new Cashier role** can bill; GSTIN/FSSAI entered once in billing settings, **printed even while unverified**, flagged
to platform admins until verified; each restaurant chooses whether **menu prices include GST**. Kiosk software is one
web app that runs on tablet, countertop and floor-standing kiosks; their payment terminals are not used.

**Prompt 21 — Ordering channels (QR / Waiter / Kiosk switches) + Cashier role**
```
Read SCANZAA.md Phase E decisions and Part 5. Schema migration (data-preserving):
- Restaurant: replace orderingMode with qrOrdering Boolean @default(true), waiterOrdering Boolean @default(true),
  kioskOrdering Boolean @default(false). Map CUSTOMER_ONLY → qr only, WAITER_ONLY → waiter only, BOTH → qr + waiter.
  Drop the OrderingMode enum. At least one channel must stay on (zod + service check).
- RestaurantRole: add CASHIER.
- @scanzaa/shared: channel helpers/schemas; permissions: BILLING_MANAGE (Owner, Manager, Cashier), BILLING_ADJUST
  (discounts, custom items, void: Owner, Manager), BILLING_SETTINGS (Owner), KIOSK_MANAGE (Owner, Manager); Cashier
  also gets ORDER_VIEW. Owner/Manager can add/remove Cashiers (same as waiters/chefs).
- API: create/update restaurant + wizard accept the three switches; QR order endpoints refuse when qrOrdering is off,
  waiter order creation when waiterOrdering is off (403 ORDERING_DISABLED, the existing code). Kiosk endpoints arrive
  in Prompt 26.
- Web: wizard + restaurant settings show three switches; tenant site shows QR ordering only when qrOrdering; waiter
  screens hidden when waiterOrdering is off; staff screen can add Cashiers; cashier sees Live orders (Billing in 24);
  landing "Choose how your tables order" shows QR / Waiter / Kiosk.
- Update every orderingMode use (API, seed, web, tests). Tests: migration mapping, channel guards, cashier permissions.
```

**Prompt 22 — Orders without a table: order type & new sources**
```
Schema: Order.sessionId becomes optional; enum OrderType { DINE_IN TAKEAWAY } (Order.orderType default DINE_IN);
OrderSource adds KIOSK and COUNTER. Existing rows keep their session and DINE_IN.
API: order lists/filters by type and source; totals and analytics include every source; tenant isolation unchanged.
Web: kitchen display, live board, order cards and waiter views label orders without a table ("Takeaway #27",
"Kiosk #31"); filters for source/type. Tests for table-less orders across kitchen/live/analytics.
```

**Prompt 23 — Billing settings & compliance (GSTIN / FSSAI)**
```
Schema: model RestaurantBilling (1:1 Restaurant): legalName?, billAddress?, billPhone?, gstin?, fssaiNumber?,
fssaiExpiresOn?, pricesIncludeTax Boolean @default(false), billPrefix?, billFooter?, paperWidth (MM_80 | MM_58,
default MM_80), complianceStatus (UNVERIFIED | VERIFIED | REJECTED, default UNVERIFIED), complianceNote?, verifiedAt?,
verifiedById?, gstCertUrl?, fssaiCertUrl?, timestamps. GST rate stays Restaurant.taxPercent (0 = not GST-registered:
no GSTIN, no tax lines).
Validation: GSTIN format + check character + state code; FSSAI 14 digits with a valid structure. Only the Owner (and
platform admins) edit GSTIN/FSSAI; a change resets complianceStatus to UNVERIFIED; ActivityLog keeps old → new.
Implementation note: billing settings also store `stateCode` (GST state code picked from a list), because restaurants
have no structured state; the GSTIN must start with it. A changed number without the declaration → 400
`DECLARATION_REQUIRED`. Admins verify on the restaurant's Billing settings page (`/r/{id}/billing/settings`).
Uploads: certificates as image or PDF (≤ 2 MB). Platform admins: "Unverified" badge + filter on Restaurants, a
Verify / Reject action with a note, and links to the public FoSCoS and GST lookups. Owners see a reminder when FSSAI
is missing and 30 days before fssaiExpiresOn. Numbers print on bills even while unverified.
```

**Prompt 24 — Billing core: bills, totals, professional printed bill**
```
Schema: enum BillStatus { OPEN PAID VOID }, enum PaymentMode { CASH UPI CARD OTHER }; model Bill (restaurantId,
financialYear "2026-27" (Apr–Mar, IST), billNumber (per restaurant per FY, transaction-safe, never reused; voids keep
their number), sessionId? @unique, orderType, tableLabel snapshot, subtotalPaise, discountPaise, discountReason?,
taxPaise, roundOffPaise, totalPaise, paymentMode?, paidAt?, paidById?, printedCount, voidReason?, createdById,
timestamps; @@unique([restaurantId, financialYear, billNumber])) and model BillItem (billId, name, quantity,
unitPricePaise, amountPaise, orderItemId?, isCustom).
Built 2026-12-18. Implementation notes (deviations from the sketch above): BillItem has `dishId` (not `orderItemId`):
lines are aggregated per dish and price across a session's orders; Bill has `orderId` (a bill is for a session OR one
table-less order), `placeLabel` ("T4" / "Kiosk #12", replaces tableLabel), `billPrefix`, `taxPercent` /
`pricesIncludeTax` / `cgstPaise` / `sgstPaise` snapshots, `discountKind` + `discountValue` (basis points or paise, so
a % discount follows the subtotal), `waiterName`, `voidedAt/By` and a `header` JSON (name, address, phone, GSTIN only
when GST is charged, FSSAI, logo, footer: refreshed while OPEN, frozen when PAID/VOID). `sessionId` is NOT unique:
one non-void bill per target is enforced in the service under an advisory lock, so a voided bill can be issued
again. Orders: with `pricesIncludeTax` the guest cart, waiter picker and `Order.taxPaise/totalPaise` follow it too
(`orderTotals` in shared). Paying a table's bill needs its orders SERVED or cancelled (409 otherwise), closes the
session and completes SERVED orders; orders without a table can be paid any time. Platform admins are not part of
billing. Printing: browser print of a `.print-bill` copy under `<body>`, 80 mm or 58 mm wide, black on white; the
paper size comes from the printer driver (Chrome ignores `@page size: 80mm auto`).
Rules: one bill per table session (all non-cancelled orders), or per takeaway/kiosk/counter order; an OPEN bill
refreshes when new orders arrive; tax exclusive or inclusive per RestaurantBilling (CGST/SGST = half each), round off
to the rupee, amount in words (Indian numbering). Discounts and custom items need BILLING_ADJUST.
Billing page (Owner, Manager, Cashier): Open (tables and orders waiting), Paid today, search by bill number; bill
screen with lines, totals, Print, Mark paid (Cash / UPI / Card / Other — record only, closes the table session),
reprint, void with reason (Owner/Manager). Printed bill: 80 mm / 58 mm thermal layout via browser print (header with
logo, name, address, phone, GSTIN, FSSAI; bill no., date/time, table or order no., type, served by; items; totals;
amount in words; paid by; footer). ActivityLog on every mutation; live updates via sockets. Tests: numbering under
concurrency, FY rollover, inclusive/exclusive tax maths, permissions, voids.
```

**Prompt 25 — Counter quick bill (POS) + day-end report**
```
Quick bill for walk-in / phone orders: search menu, quantities, custom items, Dine in (optional table) or Takeaway,
optional "send to kitchen"; creates a COUNTER order + bill → print. Day-end report for a chosen date: bills, sales,
tax, discounts, voids, split by payment mode and source; printable on 80 mm and A4.
```
Built 2026-12-18. Implementation notes: `POST /bills/quick` places a COUNTER order (`placeCounterOrder`: started
ACCEPTED when sent to the kitchen, SERVED when not, then COMPLETED when paid) and bills it with the normal bill code.
A table (dine in only) joins that table's open session and bill; custom items ("other item") need `billing.adjust`
(Owner, Manager; 403 for a Cashier, and then no order is placed). Cashiers have no menu permission, so
`GET /bills/menu` gives billing staff the available dishes. "Create bill & print" opens the bill with `?print=1`
(prints once). The day-end report (`/r/:id/billing/report`, Owner, Manager, Cashier): sales = bills marked paid that
day (IST, by payment time) and not voided; voids by the day they were voided (paid-then-voided ones are not sales);
open = billed that day, still unpaid; split by payment mode, source (table / kiosk / counter), dine in / takeaway,
GST rate, plus items sold. Printed as an 80 mm slip or A4 (`@page size: A4`, 12 mm margins). The bills list's
"Paid today" now also counts by payment time. `createBill` on a table that already has an open bill returns it
brought up to date.

**Prompt 26 — Kiosk ordering**
```
Schema: model KioskDevice (restaurantId, name, tokenHash @unique, pairingCodeHash?, pairingExpiresAt?, isActive,
lastSeenAt?, createdAt); Order.kioskDeviceId?.
Dashboard "Kiosks" (Owner, Manager; needs kioskOrdering): add a kiosk → 6-digit pairing code valid 10 minutes; list,
rename, disconnect, last seen.
Tenant site /kiosk: pairing screen → long-lived httpOnly device cookie → attract screen ("Tap to order") → Dine in /
Takeaway → menu → cart → Place order (source KIOSK, rate-limited per device, prices recalculated server-side) → big
order number → reset. Idle reset after 60 s (with a 10 s warning). Large touch targets; layouts for 10–13" tablets up
to 32" portrait kiosks. Orders reach the kitchen and Billing like any other.
Docs: KIOSK.md — tablet (Android kiosk browser / screen pinning, iPad Guided Access), countertop and floor-standing
(Chrome --kiosk, auto-start on boot), pairing steps.
```
Built 2026-12-18. Implementation notes (differences from the text above are on purpose):
- **Schema:** `KioskDevice` has no `isActive`: a kiosk is in use when `tokenHash` is set, and "Disconnect" clears the
  token, the code and `pairedAt` (the cookie stops working at once). `pairingCodeHash` is an HMAC of the code with the
  server secret and the restaurant id (a 6-digit code is guessable offline); `tokenHash` is a SHA-256 of a 256-bit
  random token. Neither the code nor the token is stored. `Order.kioskDeviceId` (set null if the kiosk is deleted).
- **Pairing:** staff make a code (10 minutes, one use; the dashboard shows it once). The tablet posts it to
  `/public/kiosk/:slug/pair` and gets an httpOnly `scanzaa_kiosk` cookie (5 years, path `/api/v1/public/kiosk`,
  SameSite Lax, Secure in production). Pairing a second tablet to the same kiosk replaces the first. Wrong tries are
  limited to 8 per 10 minutes per address and restaurant, and 40 per restaurant (successful pairings do not count).
- **Orders:** `POST /public/kiosk/:slug/orders` `{ orderType, items: [{ dishId, quantity }], customerName? }` → order
  number and totals (prices are always recalculated on the server). Source `KIOSK`, no table or session, status
  `PLACED` (staff accept it like a QR order, then the kitchen cooks it), `order:created` is emitted, and Billing bills
  it like any table-less order. 403 `ORDERING_DISABLED` when kiosk ordering is off; 409 for a sold-out dish. Limited to
  10 per minute **per device** (by cookie), so kiosks sharing a Wi-Fi address don't block each other.
- **Add / new code** need `kioskOrdering` on (409 `KIOSK_ORDERING_OFF`); at most 20 kiosks per restaurant.
- **Dashboard:** `/r/:id/kiosks` (nav "Kiosks"): add, rename, show a new code, disconnect, remove; status (Online,
  Not seen lately, Waiting for the code, Not connected) from the device's check-in (`GET …/session`, about once a
  minute, counted as online for 2.5 minutes). The device's calls skip the sign-in refresh (`/public/kiosk` in
  `NO_REFRESH`): a 401 there means "pair again".
- **Kiosk app:** `{slug}.scanzaa.in/kiosk` (noindex). The tenant layout was split: `app/sites/[slug]/layout.tsx` is
  only the theme root; the navbar, footer and skip link moved to the `(site)` route group, so `/kiosk` is a full-screen
  app. Screens: pair keypad → "Tap to order" → Dine in / Takeaway → menu (category chips, dish tiles, order panel at
  the side in landscape, a "View order" bar and full-screen sheet in portrait) → order number → reset. Idle: warning
  after 50 s, start over after 60 s (the number screen resets after 20 s); the order panel is optional "Name for the
  order". The page sets the root font size from the screen (`clamp(16px, 2.86vmin − 5px, 30px)`, about 18 px on an
  800 px tablet, 26 px on a 1080 px portrait kiosk), asks the browser to keep the screen awake, and refreshes the menu
  every minute. Shared constants in `packages/shared/src/kiosk.ts`.
- **Docs:** KIOSK.md at the repo root.

**Prompt 27 — Find a kiosk order by its number + printing note** *(scope reduced 2026-12-18, with the client)*
```
Decision (client): the kiosk shows the guest an order number; the guest says it to the owner / manager / cashier, who
bill it in Billing and take the payment. No printer on the kiosk, no slip, no "Now serving" TV screen. Bills print
from the dashboard through the browser's normal print window, so any printer works (80 mm / 58 mm thermal or A4).
Silent printing and a local print helper are NOT built (optional: Chrome --kiosk-printing, documented in KIOSK.md).
Built: Billing → To bill has "Find by order number": type 14 (or T4, "kiosk 14") and only the matching waiting orders
show; with exactly one match Enter creates / opens its bill. Digits match the number exactly (1 does not show #14),
falling back to "contains" when nothing has that number. `filterByPlaceLabel` in packages/shared (unit-tested).
Not built, only if the client asks later: "Now serving" screen, cash-drawer / auto-cut helper, kiosk slip printing.
```

### Phase G — Super Admin, menu, offers, feedback, insights, website (added 2026-12-21, with the user)

Decisions (2026-12-21): the **Super Admin** (only) can do everything in every restaurant, and everything anyone does
is in the activity log. Dish types are **tag + own price** (Special / Seasonal can have their own price and dates).
Offers must be **fully configurable**: price cuts, "buy X get Y free", combos; restaurants change them often. Built
**one prompt at a time**. Prompt 28 (deployment) stays postponed: "next" means the first unchecked prompt of Phase G.
The public website should look **professional and calm** (one or two colours), **mobile first** (guests scan a QR
on their phone), with a hub page (menu, feedback), a category grid, a dish list with veg filters and a dish sheet, as
in the user's reference screenshots.

**Prompt 29 — Super Admin can do everything (and it is recorded)**
```
Every permission includes SUPER_ADMIN; everything restaurant staff can do, the Super Admin can do in any restaurant
(take and move orders, kitchen, billing incl. discounts / voids, menu, tables, staff incl. owners, kiosks, settings).
Rules that look at the restaurant role treat the Super Admin like an Owner. Admin keeps today's access. The dashboard
shows a Super Admin every section of a restaurant. Each action is recorded with role SUPER_ADMIN (Rule 7).
```
Built 2026-12-21: the Super Admin got the seven permissions it lacked (take orders, kitchen item status, mark served,
cancel, reassign, billing, discounts / custom items / voids); `actingRestaurantRole()` (shared) makes it an Owner for
order moves in the API and on the Kitchen, Live orders, Tables and Waiter screens. Its sidebar badge reads "Super Admin
· full access". `test/permissions.test.ts` checks the Super Admin has every permission; `test/superadmin.test.ts` runs a
day as the Super Admin (order → kitchen → reassign → served, bills incl. discount / void / quick bill, menu, owners,
kiosks) and checks each record says SUPER_ADMIN, and that an Admin still can't take orders or bill.

**Prompt 30 — Dish options: portions, dry / gravy, dish type, two photos**
```
A dish has a pricing structure: single price; portions (e.g. Quarter / Half / Full, names and prices editable); or
Dry & Gravy (each with its price); a dish type: Standard, Regular, Special, Seasonal or Both (Special / Seasonal get
a tag, their own price and optional from–to dates; Both shows regular and special price); front and top photos. The
guest picks the option; orders, kitchen, bills, kiosk and quick bill show it ("Chicken Tikka · Half"). Owner and
Manager create / edit / delete (CRUD), Super Admin too. Prices always recalculated on the server.
```
Built 2026-12-21. Schema (additive, migration `20261221100000_dish_options`): `Dish.pricing` (SINGLE / PORTIONS /
DRY_GRAVY), `dishType` (STANDARD / REGULAR / SPECIAL / SEASONAL / BOTH), `typeTag`, `specialPriceInPaise` (BOTH),
`availableFrom` / `availableTo` (dates, special / seasonal only), `topImageUrl`; `DishOption` (name, price, order;
replaced as a list on save); `OrderItem.optionName`. Shared rules in `packages/shared/src/dishes.ts`: `dishChoices()`
(options, or Regular + the tag for BOTH), `dishFromPrice()`, `dishTag()`, `isInSeason()`, `lineName()`.
- An option dish's `priceInPaise` is its cheapest option ("from ₹X"). BOTH works with a single price only. Option names
  are unique per dish; 2–6 options.
- Orders send `option` (the option's name) per line; the server prices it, and `nameSnapshot` becomes
  "Chicken Tikka (Half)", so kitchen, bills and reports show it with no other change. Missing / unknown option: 400
  `INVALID_OPTION` (lists the choices); a special outside its dates: 409 `DISH_UNAVAILABLE`, and it is left out of the
  public, kiosk and counter menus. Bill lines merge by dish + name + price (Dry and Gravy at one price stay apart).
- Screens: dish form (pricing cards, option rows, dish-type cards, tag, special price, dates, front + top photo);
  guest dish sheet (choose one, nothing preselected; front / top photo switch; tag; "from" prices); cart keeps one line
  per dish + option + note; waiter picker and quick bill open a "Choose one" dialog (`OptionChooser`); kiosk shows a
  full-screen chooser with big buttons.

**Prompt 31 — Offers & combos (fully configurable)**
```
Offers page (Owner, Manager, Super Admin): create / edit / pause / delete offers. Types: price cut on dishes or a
category (amount or %); buy X get Y free (e.g. buy 2 parotta get 1 free); combo (several dishes at one price, shown
as a dish); whole-order discount (min amount). Optional start / end date, days and hours (happy hour). Shown to
guests (strike-through, offer tags), applied by the server to orders, kiosk and bills; the bill shows each offer.
```
Built 2026-12-22. Schema (additive, migration `20261222100000_offers`): `Offer` (name, kind PRICE_CUT / BUY_X_GET_Y /
ORDER_DISCOUNT, isActive, percent | amountPaise, dishIds, categoryIds, buyQty / getQty, minOrderPaise,
maxDiscountPaise, startsOn / endsOn, days, startTime / endTime); `Dish.comboItems` (JSON `[{ name, quantity }]`);
`OrderItem.listPricePaise`, `OrderItem.offerName`; `Bill.offerDiscountPaise`, `Bill.offerName`. Permission
`offers.manage` (Super Admin, Admin, Owner, Manager). The engine is shared (`packages/shared/src/offers.ts`):
`isOfferLive` (IST dates, weekdays, hours, also across midnight), `applyLineOffers`, `orderDiscountFor`,
`offerLabel`, `dishOffer`.
- **Where offers apply.** Price cuts (the best one per line) and then buy-X-get-Y (the cheapest units go free) are
  applied to each order's lines when it is placed (QR, waiter, quick bill, kiosk): the line keeps its list price and
  the offer's name, and free units become a ₹0 line "Parotta (free)", so kitchen, bills and reports need nothing
  extra. The whole-bill discount is applied on the bill (a table's bill covers several orders): the best offer for
  the bill's subtotal, judged at the bill's creation time; it comes off before the manual discount and before tax
  (`computeBillTotals({ offerDiscountPaise })`), shows on the bill screen and the printed bill, and counts as a
  discount in the day-end report.
- **Combos** are dishes with `comboItems`: shown on the menu and dish sheet, and named on orders as
  "Combo 1 (1× Biryani, 1× Coke)". Made in the dish form ("Combo / value meal").
- **Screens.** Dashboard → Offers (Owner / Manager / Super Admin): list with status (Running now, Not at this hour,
  Starts later, Paused, Ended), create / edit / pause / delete; the form shows what guests will read. Guests: dish
  cards and the dish sheet show struck-through prices and deal tags; the cart shows the savings and any bill offer.
  Quick bill and kiosk totals include the offers. The public and counter menus carry the offers that can run (not
  paused, not ended) so screens show what the server will charge; the server always decides.

**Prompt 32 — Guest feedback**
```
Public "Leave feedback" (anonymous; optional table): overall stars, food / service / cleanliness stars, liked and
improve chips, comment. No phone or email stored; rate-limited. Feedback page for Owner / Manager / Super Admin:
averages, trend, list, filters.
```
Built 2026-12-22. Schema (additive, migration `20261223100000_feedback`): `Feedback` (overall 1–5, food / service /
cleanliness 1–5 optional, liked / improve chips, comment ≤ 1000, tableLabel optional, createdAt). Nothing else is
stored: no name, phone, email or IP. Chip lists and limits are shared (`packages/shared/src/feedback.ts`).
- **Guests:** `{slug}.scanzaa.in/feedback` (a "Feedback" link in the site navigation and footer). Mobile-first form as
  in the reference: table number (filled in when opened from a table's QR), overall stars with a word (Poor →
  Excellent), three area ratings, "What did you like?" and "Anything to improve?" chips, comment, "Anonymous" note,
  thank-you screen. `POST /public/restaurants/:slug/feedback`: live restaurants only; 3 accepted per 10 minutes per
  address and restaurant (refused forms don't count); a hidden honeypot field drops bot posts quietly.
- **Staff:** Dashboard → Feedback (`feedback.view`: Super Admin, Admin, Owner, Manager): averages (overall, food,
  service, cleanliness), star breakdown, top liked / to-improve chips, rating by day, and the list (filters: dates,
  stars, with a comment). `GET /restaurants/:rid/feedback` returns the page plus `meta.summary` for the whole date
  range (the filters narrow the list only). Default range: the last 30 days. Refreshes every minute.

**Prompt 33 — Dish clicks and order counts (Super Admin only)**
```
The public menu records anonymous dish views (opening a dish), batched and rate-limited. Super Admin sees per
restaurant and per dish: views, orders, quantity sold, views → orders; date range; and can open the restaurant's
website from there. Nobody else sees these numbers.
```
Built 2026-12-22. Schema (additive, migration `20261224100000_dish_views`): `DishViewDay` (dishId + IST day →
views; counts only, nothing about the guest). Permission `insights.view` = Super Admin only.
- **Counting:** the website counts a view when a guest opens a dish (its name or Add; the same dish within a minute
  counts once). Views are queued and sent in batches (`POST /public/restaurants/:slug/views`, ≤ 50 ids, after ~4 s or
  when the page is hidden, `fetch` keepalive, no cookies; 30 batches / min per address and restaurant). Unknown,
  deleted or other restaurants' dishes are skipped; one SQL upsert per batch. Browsing guests (no table) can now open
  a dish's details too (read-only sheet). Kiosk taps are not counted.
- **Reading:** Dashboard → Insights (Super Admin): every restaurant with views, orders (not cancelled), units sold,
  order value and views → orders, over a date range (default 30 days, IST); a restaurant's page lists every dish
  (deleted ones that had activity too), sortable, with "Open website" and "Restaurant dashboard". APIs:
  `GET /platform/insights`, `GET /platform/insights/:rid`.

**Prompt 34 — Website redesign: mobile first, professional, more choices**
```
New public layout following the reference: hub (logo, open now, rating, address, highlights, View menu, Leave
feedback), category grid with item counts, dish list (search, veg / non-veg), dish sheet. Calm palette (1–2
colours). The website editor gets more fonts and text sizes, more colours, more images, more section types and card
styles; all of them render correctly on phones first. Every edit is recorded old → new (already in place).
```
Built 2026-12-22. No database change (the theme is JSON); new theme fields are optional, so saved sites keep working.
**Fonts (2026-12-24):** `SITE_FONTS`, 31 fonts usable for headings or body (Rubik, Inter, Poppins, Plus Jakarta Sans,
DM Sans, Manrope, Outfit, Figtree, Sora, Urbanist, Lexend, Work Sans, Montserrat, Raleway, Nunito, Mulish, Quicksand,
Open Sans, Lato, Josefin Sans, Space Grotesk, Bricolage Grotesque, Playfair Display, Lora, Fraunces, Merriweather,
EB Garamond, Cormorant Garamond, Roboto Slab, Oswald, Cinzel), labelled modern / classic serif / display in the
pickers. The create-website wizard also offers text size, home page style and card style (as the website editor does).
- **Hub home** (`layout.homeStyle`, default `hub`; `classic` keeps the big hero): cover photo, logo, name, cuisine
  and price range, **Open now / Closed now** from the opening hours (IST), the **guest rating** from the restaurant's
  own feedback (`PublicRestaurantDto.rating`, average and count; nothing invented, hidden until someone rates),
  address (opens Maps), tagline, highlights, then big "View menu (N categories)", "Leave feedback" and "Call us"
  cards; the table's "Order now · T4" button shows only at a table. The other sections follow below.
- **Menu:** a grid of categories (photo from a dish, item count) → a category's dishes (`?c=`, so the phone's back
  button returns), search (all dishes from the grid, the category's inside it), All items / Veg only / Non-veg. A menu
  with one category opens it directly. Dish names open the dish sheet for everyone.
- **More choices:** heading fonts + Plus Jakarta Sans, Outfit, Fraunces, Raleway, DM Sans; body fonts + Plus Jakarta
  Sans, DM Sans, Nunito, Manrope (variable Google fonts only, options written literally for next/font); text size
  (`font.scale` sm / md / lg = 93.75 / 100 / 106.25 % of the root size on the public site); cards (`layout.cardStyle`
  outline / flat / shadow, the `.t-card` class); four calm presets (Saffron Cream, Teal Calm, Navy Classic, Olive
  Bistro: one or two colours, shadow cards, hub); two new sections: **Offers** (the running offers, cards or a band)
  and **Feedback** (an invitation with the rating, card or band). Sites saved earlier get the new sections switched off
  (`siteOf`), so nothing changes until the owner turns them on.

**Prompt 35 — Sales Executive workspace (added 2026-12-24, with the user)**
```
The Sales Executive finds new restaurants (leads) and is the middle man between the restaurant owner and the Scanzaa
team. On each lead they fill a Website request: cuisine, address, ordering (QR / waiter / kiosk), tables, staff
counts, look and colours, offers, notes, and files (logo, menu PDF / photos). "Send to Scanzaa team" puts it in the
team's "Website requests" queue (Super Admin, Admin), who start setup and create the website pre-filled from it.
A notes thread on the lead lets sales and the team talk; every step is recorded. The Sales Executive's overview
shows their pipeline: drafts, waiting on the team, in setup, live.
```

### Phase F — Deployment

**Prompt 28 — Deployment to Hostinger VPS with load balancing**
```
Read SCANZAA.md Parts 4 and 10. Create deploy/ with:
- deploy/scripts/setup-server.sh for Ubuntu 24.04: create non-root user, ufw (22,80,443), fail2ban, Node 20 via nvm,
  PM2, Nginx, Redis (bind 127.0.0.1, password), certbot with Cloudflare DNS plugin for the wildcard cert *.scanzaa.in.
- deploy/pm2/ecosystem.config.cjs: scanzaa-api (cluster, instances: max) and scanzaa-web (next start, cluster, instances: 2),
  env from .env files, log rotation.
- deploy/nginx/scanzaa.conf:
    upstream scanzaa_api { ip_hash; server 127.0.0.1:4000; ... }  (ip_hash = sticky for Socket.io; for PM2 cluster
    run each API instance on its own port 4000-400N via NODE_APP_INSTANCE so Nginx balances them)
    upstream scanzaa_web { least_conn; server 127.0.0.1:3000; server 127.0.0.1:3001; }
    server blocks for scanzaa.in, app.scanzaa.in, *.scanzaa.in (proxy to web), api.scanzaa.in (proxy to api, websocket upgrade headers,
    /socket path), /uploads served from disk with long cache, gzip/brotli, security headers, client_max_body_size 3m.
- A second variant deploy/nginx/scanzaa-multi-vps.conf for 2 app VPS + 1 load-balancer VPS using private IPs.
- GitHub Actions workflow: on push to main → typecheck, test, build, ssh deploy (git pull, npm ci, prisma migrate deploy,
  build, pm2 reload --update-env) with zero downtime.
- Daily pg_dump of Neon to the VPS + upload of /uploads backups (cron). Health check endpoint monitored by UptimeRobot.
Write DEPLOY.md with step-by-step commands, including DNS records (A for @, app, api, and wildcard *).
```

---

## 10. Hosting, Load Balancing & Yearly Cost

*Prices checked 6 Dec 2026 on hostinger.com/in and neon.com. Hostinger INR prices exclude 18% GST and are the
promotional rates for a **24-month** term; a 12-month term is priced higher and renewals are higher. Always confirm at checkout.*

### Why a VPS (not Hostinger shared/cloud Node.js hosting)
- Scanzaa needs **wildcard subdomains** (`*.scanzaa.in`), **WebSockets** for live orders, **Redis**, PM2 cluster and Nginx
  load balancing. Hostinger's managed Node.js hosting doesn't give that level of control; a KVM VPS does.
- Hostinger has **no managed load-balancer product** — load balancing is done by you with **Nginx + PM2** on the VPS
  (or Nginx on a separate VPS in front of several app VPS).

### Hostinger KVM VPS (India pricing, ex-GST, 24-month promo)
| Plan | vCPU | RAM | NVMe | Bandwidth | Promo ₹/mo | Renewal ₹/mo |
|---|---|---|---|---|---|---|
| KVM 1 | 1 | 4 GB | 50 GB | 4 TB | 599 | 999 |
| KVM 2 | 2 | 8 GB | 100 GB | 8 TB | 779 | 1,199 |
| KVM 4 | 4 | 16 GB | 200 GB | 16 TB | 1,099 | 2,399 |
| KVM 8 | 8 | 32 GB | 400 GB | 32 TB | 2,199 | 4,399 |

### Recommended setups (frontend + backend, 1 year)
| Setup | What runs where | Load balancing | Year cost (promo ×12) | + 18% GST |
|---|---|---|---|---|
| **A. Starter** (launch, ~1–30 restaurants) | 1× KVM 2: Nginx + Next.js ×2 + API ×2 + Redis | Nginx across PM2 instances on one server | ₹9,348 | **≈ ₹11,031** |
| **B. Growth — recommended** (~30–150 restaurants) | 1× KVM 4: same as A with more instances | Nginx + PM2 cluster (4 cores) | ₹13,188 | **≈ ₹15,562** |
| **C. High availability** | 1× KVM 1 (Nginx LB) + 2× KVM 2 (web + API each), Redis on one app node | Real multi-server LB; one app VPS can die | ₹25,884 | **≈ ₹30,543** |

Notes: Setup A/B is a single server → if it goes down, everything goes down. Setup C removes that for the app tier
(the LB VPS is still a single point; add Cloudflare in front for DNS failover/caching later).
Budget separately for a domain (`scanzaa.in`).

### Neon Postgres (usage-based, billed in USD)
| Plan | Compute | Storage | Notes |
|---|---|---|---|
| Free | 100 CU-hours / project / month included, up to 2 CU | 1 GB / project | Dev & staging only; no SLA |
| **Launch** | $0.106 per CU-hour, up to 16 CU | $0.35 / GB-month | No monthly minimum — **recommended** |
| Scale | $0.222 per CU-hour | $0.35 / GB-month | Uptime SLA, compliance, private networking |

Yearly estimates (730 h/month; 1 CU ≈ 4 GB RAM):
| Scenario | Monthly | **Yearly** |
|---|---|---|
| Launch, 0.25 CU, ~16 h/day active (scale-to-zero at night), 5 GB | ≈ $14.6 | **≈ $175** |
| Launch, 0.25 CU always on, 5 GB | ≈ $21 | **≈ $253** |
| Launch, 1 CU always on (busy), 10 GB | ≈ $81 | **≈ $970** |
| Scale, 1 CU always on, 10 GB (SLA) | ≈ $166 | **≈ $1,990** |

Tip: keep **min compute 0.25 CU with scale-to-zero disabled during service hours** so the first order of the day
isn't slowed by a cold start; use the pooled connection string from the app.
Do **not** add `pgbouncer=true` to it: Neon's PgBouncer supports prepared statements, and the flag makes Prisma
re-prepare every query (measured 2026-12-06: 480 ms vs 109 ms per query from India).
**Region:** the Scanzaa Neon project is in **AWS ap-southeast-1 (Singapore)** (moved from us-east-1 on 2026-12-06).

### Year-1 budget (recommended = Setup B + Neon Launch always-on 0.25 CU)
≈ ₹15,562 (Hostinger, incl. GST) + ≈ $253 (Neon) + domain.

---

## 11. Environment Variables

**apps/api/.env**
```
NODE_ENV=development
PORT=4000
LOG_LEVEL=info
TRUST_PROXY=loopback
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=300
ROOT_DOMAIN=scanzaa.in
CORS_ORIGINS=http://localhost:3000,https://scanzaa.in,https://app.scanzaa.in
TENANT_URL_TEMPLATE=http://{slug}.localhost:3000
DATABASE_URL=postgresql://...-pooler.../scanzaa?sslmode=require&connection_limit=5   # no pgbouncer=true (see Part 10 tip)
DIRECT_DATABASE_URL=postgresql://.../scanzaa?sslmode=require
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
COOKIE_DOMAIN=                         # empty in dev (host-only cookies via the web proxy); .scanzaa.in in production
PUBLIC_LEAD_ASSIGNEE_EMAIL=            # optional: active Sales Exec who gets landing demo requests
REDIS_URL=
UPLOAD_DIR=./uploads
UPLOAD_PUBLIC_URL=http://localhost:4000/uploads
SEED_SUPERADMIN_EMAIL=
SEED_SUPERADMIN_PASSWORD=
SEED_DEMO_STAFF_PASSWORD=
```
**apps/web/.env**
```
NEXT_PUBLIC_API_URL=/api/v1             # production: https://api.scanzaa.in/api/v1
NEXT_PUBLIC_SOCKET_URL=                 # empty = same origin (dev proxy); production: https://api.scanzaa.in
NEXT_PUBLIC_ROOT_DOMAIN=localhost:3000
NEXT_PUBLIC_APP_HOST=app.localhost:3000
NEXT_PUBLIC_SHOW_UI_KIT=false          # true = serve /ui-kit in a production build (staging only)
API_INTERNAL_URL=http://localhost:4000  # server-only: session checks in layouts + the dev proxy
```

---

## 12. Definition of Done (check after every phase)

- [ ] `npm run typecheck && npm run lint && npm test` pass
- [ ] No restaurant-scoped query without `restaurantId` (grep check)
- [ ] Every mutation writes ActivityLog
- [ ] Every button uses `<Button>` with shine; every result uses toast
- [ ] Responsive at 360 / 768 / 1024 / 1440 px
- [ ] Reduced-motion respected
- [ ] Tenant site renders only with tenant theme tokens
- [ ] Customer order → kitchen → waiter → served works live across 3 devices
- [ ] `.env.example` updated, SCANZAA.md updated if any decision changed
