# @scanzaa/api

Express 5 + TypeScript REST API for Scanzaa. Spec: `SCANZAA.md` in the repo root (Rules 11–16).

## Run

```bash
cp .env.example .env      # then fill values
npm run dev               # tsx watch, http://localhost:4000/api/v1
npm run build && npm start
npm run typecheck && npm run lint
```

## Database (Neon + Prisma 6)

### Getting the two Neon connection strings
1. Neon console → your project → **Connect** (top right). Pick branch `main`, your database and its owner role.
2. **Connection pooling ON** → copy. Host contains `-pooler`. Put it in `DATABASE_URL` and append
   `&connection_limit=5`. **Don't add `pgbouncer=true`**: Neon's PgBouncer supports prepared statements, and the
   flag disables Prisma's statement cache (measured: 480 ms vs 109 ms per query from India to Singapore).
3. **Connection pooling OFF** → copy. Host has no `-pooler`. Put it in `DIRECT_DATABASE_URL`
   (Prisma Migrate needs a direct session connection).
4. Pick a region close to users. Scanzaa uses **AWS ap-southeast-1 (Singapore)**.
5. **Idle suspend**: Neon suspends an idle compute after ~5 min and drops its connections (the API logs
   `Error in PostgreSQL connection: Closed`); the next request then waits 1–2 s. `DB_KEEPALIVE_SECONDS` pings the
   database to keep it awake: 240 by default in development, off otherwise. On the free plan don't keep production
   awake 24/7 (it uses more compute hours than included); on a paid plan set it, or turn off autosuspend in Neon.

### Commands (run from repo root with `-w @scanzaa/api`, or inside apps/api)
| Script | What it does |
|---|---|
| `npm run db:migrate` | `prisma migrate dev` — create + apply a migration in development |
| `npm run db:deploy` | `prisma migrate deploy` — apply pending migrations (production / CI) |
| `npm run db:seed` | seed super admin + Demo Bistro (idempotent) |
| `npm run db:studio` | open Prisma Studio |
| `npm run db:generate` | regenerate the client (also runs on `npm install`) |

Seed env vars: `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD`, `SEED_DEMO_STAFF_PASSWORD`
(demo users: `owner|manager|waiter|chef@demo.scanzaa.in`).

## Auth & RBAC (Prompt 4)

- `POST /auth/login` → sets two httpOnly, SameSite=Lax cookies (Secure in production, `Domain=COOKIE_DOMAIN`):
  `scanzaa_at` access JWT (HS256, 15 min, path `/`) and `scanzaa_rt` refresh token (opaque, 7 days, path `/api/v1/auth`).
  Rate limit: 5/min per IP + email. Returns the same payload as `GET /auth/me`.
- Refresh tokens are random 32-byte values; only `HMAC-SHA256(JWT_REFRESH_SECRET, token)` is stored.
  `POST /auth/refresh` rotates: the old row gets `revokedAt`, a new row is issued.
  Replaying a rotated token within 30 s = benign multi-tab race → `200 {rotated:false}`, no cookies.
  Replaying it later = theft → **all** the user's refresh tokens are deleted, `auth.refreshReuse` logged, 401.
  Logout, password change and disabled accounts **delete** rows (never hit the grace path).
- `GET /auth/me` → user, `platformRole`, `mustChangePassword`, active `memberships[]`.
- `POST /auth/change-password` → verifies current password, signs out all other sessions, issues new cookies.
- Guards (Rule 14 order): `authenticate` → `requirePlatformRole(...)` / `requireRestaurantRole(...)` → `requirePermission(p)`.
  `requireRestaurantRole` reads `:rid`, checks an active membership in the DB on every request (SUPER_ADMIN/ADMIN pass),
  and sets `req.auth.restaurantId/restaurantRole`. The matrix lives in `packages/shared/src/permissions.ts`;
  "own" cells (`OWN_SCOPED`, `isOwnScoped()`) must still be filtered in services.
- Access tokens are stateless: a platform-role change or deactivation applies within 15 min (or at the next refresh).
- `logActivity(req, { action, entityType, entityId, restaurantId, meta }, tx?)` in `lib/activity.ts`. For a change pass
  `meta: { name, diff: diffOf(before, input) }` (old → new per field; `{ whole: true }` when the input replaces
  everything, like the theme). Add the route to `RECORDED` in `test/routes.test.ts`.

## Platform users, activity, leads (Prompt 5)

- Lists return `{ success, data: [...], meta: { page, limit, total, totalPages } }` (`?page=&limit=`, max 100).
- `/platform/users` — Super Admin only. Creates ADMIN / SALES_EXECUTIVE users (SUPER_ADMINs come from the seed) with a
  12-char temp password returned **once** and `mustChangePassword = true`. PATCH name/phone/role/isActive,
  `POST /:id/reset-password`, DELETE = soft delete. Deactivate, role change, reset and delete sign the user out
  (refresh tokens deleted). You can't deactivate/delete yourself or change your own role; demoting, deactivating or
  deleting a SUPER_ADMIN requires another active one.
- `/platform/activity` — SUPER_ADMIN sees all, ADMIN only their own (actorId is forced). Filters: who (name /
  email), role (at the time; older records: the role now), actorId,
  action (prefix), entityType, restaurantId, from, to.
- `/leads` — sales execs only see/edit leads assigned to them (others' leads are 404); they can't reassign.
  Admins see all and must assign to an active sales exec. `POST /leads/:id/convert` (admins) returns the Add Website
  wizard pre-fill (name, suggested slug, owner contact) and creates nothing.
- Every mutation writes ActivityLog and calls `emitPlatformActivity()` (`src/sockets/events.ts`, stub until Prompt 11).

## Restaurants (Prompt 6)

- `POST /restaurants` (SUPER_ADMIN, ADMIN) — one transaction: Restaurant + OWNER user + membership.
  An existing restaurant-only user with the owner email is linked instead (no temp password); a Scanzaa team,
  deleted or disabled account is refused (409). With `leadId`, the lead is linked and marked WON. Returns the
  restaurant, the owner, `tempPassword` (once, or null) and theme contrast `warnings`. `status`: DRAFT (default) or ACTIVE.
- `GET /restaurants/check-slug?slug=` → `{ available, reason: invalid|reserved|taken|null, siteUrl }`.
  Soft-deleted restaurants keep their slug.
- `GET /restaurants` — admins: all; sales execs: restaurants created from their own leads. Search (name/slug), status, pagination.
- `GET /restaurants/:rid` — any active member or platform admin. `PATCH /:rid` (info, ordering mode, tax) and
  `PATCH /:rid/theme` — OWNER + admins; only admins may change the slug (it breaks printed QR codes).
  Theme saves always succeed and return contrast `warnings`. The theme may carry `site` (website sections,
  SCANZAA.md Part 8); a body without `site` keeps the stored one.
- `PATCH /:rid/status` (DRAFT/ACTIVE/SUSPENDED) — admins. `DELETE /:rid` — admins, soft (SUSPENDED + deletedAt);
  `?hard=true&confirm=<slug>` — Super Admin only, removes everything except activity logs.
- `GET /public/restaurants/:slug` — no auth; public fields + theme; `Cache-Control: public, max-age=60, swr=300`.
  404 `NOT_FOUND` (unknown/deleted) or 404 `RESTAURANT_NOT_PUBLISHED` (DRAFT → "Opening soon" page) or 404 `RESTAURANT_UNAVAILABLE` (SUSPENDED →
  "Temporarily unavailable" page).

## Staff (Prompt 7)

- `/restaurants/:rid/staff` — OWNER, MANAGER and platform admins (`staff.crewManage`); per-target rules in the service:
  only admins add/promote an OWNER; an OWNER manages MANAGER/WAITER/CHEF and co-owners; a MANAGER only WAITER/CHEF.
- `POST` creates the account with a temp password (once, `mustChangePassword`) or links an existing restaurant-only
  account. Team, deleted or disabled emails and existing members are refused (409, existing `memberId` in details).
- `PATCH /:memberId` name/phone/role/isActive. No self role change or self deactivation; at least one active OWNER must
  remain; name/phone only for accounts that belong to this restaurant alone. `DELETE /:memberId` deactivates the membership.
- `GET /:memberId/stats?range=today|7d|30d` (IST days): ordersTaken, ordersCancelled, takenValuePaise (by `waiterId`),
  ordersServed and avgServeMinutes (by `servedById`/`servedAt`). Waiters may only read their own.

## Menu & uploads (Prompt 8)

- `/restaurants/:rid/categories` and `/restaurants/:rid/dishes`: any active member (and admins) can read; create, update,
  delete and reorder need `menu.manage` (OWNER, MANAGER, admins); `PATCH /dishes/:id/availability` (sold out) also
  allows CHEF. An id from another restaurant is a 404 (every query filters by `restaurantId`).
- Category names are unique per restaurant (case-insensitive). `DELETE` soft-deletes; a category with live dishes → 409
  `{ dishCount }`. Dishes are soft-deleted (old orders stay valid). New items go to the end; moving a dish to another
  category puts it at the end there.
- Reorder: `PATCH /categories/reorder { ids }` and `PATCH /dishes/reorder { categoryId, ids }` take the full list in
  the new order (400 if any id is missing, unknown or repeated); one SQL `UPDATE … FROM unnest(…) WITH ORDINALITY`.
- `GET /dishes` filters: `categoryId`, `isAvailable`, `isVeg`, `search`, pagination. `imageUrl` must be an image
  uploaded for the same restaurant.
- `GET /public/restaurants/:slug/menu` (no auth): active categories that have dishes, dishes sorted, sold-out dishes
  included with `isAvailable: false`. `Cache-Control: public, max-age=30, swr=120`. Same 404 rules as the restaurant.
- `POST /uploads/image?restaurantId=…` (multipart field `file`, OWNER/MANAGER/admins, 30/min): guards run before the
  body is read; multer memory storage, 2 MB (413), JPG/PNG/WebP. sharp decodes it (the MIME type is only a hint),
  applies EXIF rotation, resizes to fit 1200 px, strips metadata and saves `UPLOAD_DIR/{restaurantId}/{nanoid}.webp`.
  Returns `{ url, width, height, bytes }`. Outside production the API serves `/uploads` itself
  (`Cross-Origin-Resource-Policy: cross-origin`, 30-day immutable cache); Nginx does it in production.
- `POST /uploads/document?restaurantId=…` (Prompt 23; Owner / platform admins): GSTIN / FSSAI certificate, PDF (kept
  if its header is `%PDF-`) or image (WebP, up to 2400 px), 2 MB. Returns `{ url, kind: 'pdf' | 'image', bytes }`.

## Bills (Prompt 24)

All under `/restaurants/:rid/bills`. Owner, Manager and Cashier (`billing.manage`) create, read, print and pay;
Owner and Manager (`billing.adjust`) add custom items, set discounts and void. Platform admins have no access.

- `GET /waiting` — tables with orders, orders without a table (last 48 h) and bills not paid yet, each with
  `estimatedTotalPaise`, `inProgressCount` and its bill if one exists. `GET /?date=&status=&search=&page=` — bills of an
  IST day; `meta.summary` = `{ paidCount, paidPaise, openCount }` for that day.
- `POST /` `{ sessionId } | { orderId }` — idempotent per target (an OPEN or PAID bill is returned, not duplicated); 409
  when there is nothing to bill. Numbers: per restaurant per financial year (Apr–Mar IST), `pg_advisory_xact_lock` +
  max+1, unique index as the last defence; `SG/2026-27/00127` with the billing-settings prefix, snapshotted.
- `GET /:id` — an OPEN bill is first recomputed from its orders (lines, header, totals); PAID / VOID bills are frozen.
- `POST /:id/items`, `DELETE /:id/items/:itemId` (custom lines only), `PUT /:id/discount` `{ percent | amountPaise,
  reason }`, `DELETE /:id/discount` — OPEN only (409 otherwise).
- `POST /:id/print` — counts a print, returns the bill. `POST /:id/pay` `{ paymentMode }` — records CASH / UPI / CARD /
  OTHER; a table's bill needs its orders served or cancelled (409 `CONFLICT` with the orders), then closes the session
  and completes served orders. `POST /:id/void` `{ reason }` — OPEN or PAID; the number is kept.
- Maths (shared `computeBillTotals`): discount before tax; CGST = SGST = half; exclusive prices add tax, inclusive prices
  extract it; total rounded to the rupee with the round off shown. Realtime: `bill:updated` to the staff room.
- Activity log: `bill.create`, `bill.item.add/remove`, `bill.discount`, `bill.discount.clear`, `bill.print`,
  `bill.pay`, `bill.void`.

## Dish insights (Prompt 33)

- `POST /public/restaurants/:slug/views` `{ dishIds: string[] }` (≤ 50, repeats count) → 202 `{ counted }`. Anonymous
  daily counts in `DishViewDay`; 30 / min per address and restaurant.
- `GET /platform/insights?from&to` and `GET /platform/insights/:rid?from&to` (`insights.view`, Super Admin only):
  views, orders, quantity, revenuePaise per restaurant / per dish; `meta.range` (default the last 30 days, IST).

## Guest feedback (Prompt 32)

- `POST /public/restaurants/:slug/feedback` `{ overall, food?, service?, cleanliness?, liked?, improve?, comment?,
  tableLabel? }` → 201. Anonymous; 3 accepted per 10 min per address and restaurant; `website` is a honeypot.
- `GET /restaurants/:rid/feedback?from&to&stars&withComment&page&limit` (`feedback.view`) → the list, with
  `meta.summary` (count, averages, star distribution, chip counts, daily trend) and `meta.range`.

## Offers and combos (Prompt 31)

- `GET / POST /restaurants/:rid/offers`, `PATCH / DELETE /restaurants/:rid/offers/:id` (`offers.manage`): `name`,
  `kind` (PRICE_CUT | BUY_X_GET_Y | ORDER_DISCOUNT), `isActive`, `percent` or `amountPaise`, `dishIds` /
  `categoryIds`, `buyQty` / `getQty`, `minOrderPaise` / `maxDiscountPaise`, `startsOn` / `endsOn`, `days` (0 = Sunday),
  `startTime` / `endTime` (HH:MM, IST). Logged as `offer.create`, `offer.update`, `offer.pause`, `offer.resume`,
  `offer.delete`.
- Orders apply line offers on placement (`OrderItem.listPricePaise`, `offerName`; free units as "(free)" lines).
  Bills apply the best whole-bill discount: `BillDto.offer = { name, paise }`.
- Dishes take `comboItems: [{ name, quantity }] | null`. `GET /public/restaurants/:slug/menu` and
  `GET /restaurants/:rid/bills/menu` include `offers`.

## Dish options (Prompt 30)

- Dishes (`POST` / `PATCH /restaurants/:rid/dishes`) also take `pricing` (SINGLE | PORTIONS | DRY_GRAVY),
  `options: [{ name, priceInPaise }]` (2–6, replaced as a list), `dishType` (STANDARD | REGULAR | SPECIAL | SEASONAL |
  BOTH), `typeTag`, `specialPriceInPaise` (BOTH), `availableFrom` / `availableTo` (YYYY-MM-DD) and `topImageUrl`.
  Dish responses and the public / counter menus include them.
- Every order line (QR, waiter, quick bill, kiosk) takes `option` (the option's name). Required for dishes with
  choices: 400 `INVALID_OPTION` otherwise.

## Kiosks (Prompt 26)

Staff (Owner, Manager: `kiosk.manage`), under `/restaurants/:rid/kiosks`:

- `GET /` list (name, status `WAITING | PAIRED | NOT_CONNECTED`, `isOnline`, last seen). `POST /` `{ name }` → the
  kiosk plus a one-time 6-digit `pairingCode` (valid 10 minutes); needs kiosk ordering on (409 `KIOSK_ORDERING_OFF`),
  max 20 per restaurant (409 `KIOSK_LIMIT`).
- `PATCH /:id` `{ name }`, `POST /:id/pairing-code` (a new code), `POST /:id/disconnect` (cookie stops working now),
  `DELETE /:id` (its orders stay).

The device, no sign-in, under `/public/kiosk/:slug` (its httpOnly cookie `scanzaa_kiosk` is the credential):

- `POST /pair` `{ code }` → sets the cookie, returns the session (400 `INVALID_PAIRING_CODE`; 8 wrong tries / 10 min per
  address). `GET /session` (also the check-in; 401 `KIOSK_NOT_PAIRED`). `POST /forget` clears the cookie.
- `POST /orders` `{ orderType: DINE_IN | TAKEAWAY, items: [{ dishId, quantity }], customerName? }` → `{ orderId,
  orderNumber, totals }`; source `KIOSK`, status `PLACED`, no table; 403 `ORDERING_DISABLED`; 409 sold-out dish;
  10 per minute per device. The menu is the normal `GET /public/restaurants/:slug/menu`.

## Counter quick bill and day-end report (Prompt 25)

- `GET /restaurants/:rid/bills/menu` (billing staff): active categories with available dishes
  (`id, name, priceInPaise, isVeg`). Cashiers have no menu permission, so this is their menu.
- `POST /restaurants/:rid/bills/quick` `{ orderType: DINE_IN | TAKEAWAY, items: [{ dishId, quantity }], tableId?,
  sendToKitchen = true, customItems?, customerName?, customerPhone?, note? }` → the bill (201). Places a `COUNTER` order
  (status `ACCEPTED` when sent to the kitchen, `SERVED` when not) and bills it. `tableId` (dine in) joins that table's
  session and bill; takeaway with a table is 400; unavailable dish 409 `DISH_UNAVAILABLE`. `customItems` need
  `billing.adjust` (else 403 and no order is created). Logged as `order.create` + `bill.create` + `bill.quick`.
- `GET /restaurants/:rid/bills/report?date=YYYY-MM-DD` (default today, IST): `sales` (bills paid that day and not
  voided: count, subtotal, discount, taxable value, CGST, SGST, round off, total), `byPayment`, `bySource` (TABLE /
  KIOSK / COUNTER), `byType`, `byTaxRate`, `voided` (by void day, with reasons), `open`, `items` (top 25).

## Billing settings (Prompt 23)

- `GET /restaurants/:rid/billing` (Owner, Manager, Cashier, platform admins): settings with defaults when never saved,
  plus the restaurant's name / address / phone / logo / `taxPercent` (bill fallbacks).
- `PATCH /restaurants/:rid/billing` (Owner, platform admins): any subset; `null` clears. GSTIN (format, check
  character, must match `stateCode`) and FSSAI (14 digits, structure) are validated; changing either needs
  `declaration: true` (else 400 `DECLARATION_REQUIRED`) and resets `complianceStatus` to `UNVERIFIED`. Certificate
  links must be this restaurant's uploads. Logged as `billing.update` with old → new numbers.
- `POST /restaurants/:rid/billing/verify` (Super Admin, Admin): `{ status: VERIFIED | REJECTED, note? }`; 409 when
  there is no number yet. Logged as `billing.verify` / `billing.reject`.
- `GET /restaurants?compliance=UNVERIFIED|VERIFIED|REJECTED|MISSING`; list items carry `compliance`.

## Tables & QR codes (Prompt 9)

- `/restaurants/:rid/tables`: any active member can list (natural label order, `openSession` shows occupied tables;
  default limit 100); everything else needs `tables.manage` (OWNER, MANAGER, admins).
- Labels are unique per restaurant (case-insensitive). `POST /bulk { prefix, from, to, seats }` creates up to 100
  (`prefix` isn't trimmed: `"Patio "` → `Patio 1`) and returns `{ created, skipped }` for labels that exist.
- `DELETE` only for tables that were never used; with order history → 409 (disable it with `isActive: false`).
- `qrToken = nanoid(12)`; the QR encodes `{TENANT_URL_TEMPLATE}/t/{qrToken}`. `POST /:id/regenerate-qr` issues a new
  token (old prints stop working). `GET /:id/qr.png` (600 px) and `qr.svg`, `?download=true` for an attachment;
  `Cache-Control: private, no-cache`.
- `GET /qr-sheet.pdf[?ids=a,b]` (pdfkit): A4, 6 cards per page with dashed cut lines; restaurant name, logo (only
  this restaurant's own uploads are read, from disk), table label, QR, "Scan to order". Default: every active table.
  Uses the built-in Helvetica font, so names in non-Latin scripts won't render yet.
- `GET /public/tables/:qrToken` (no auth, 60/min per IP, `no-store`): `{ restaurant, table {id,label}, orderingMode,
  openSessionId }`. Opens a `TableSession` if none is open — a per-table Postgres advisory lock makes simultaneous
  scans share one session. In `WAITER_ONLY` mode a scan doesn't open a session (view-only menu). Errors: unknown or
  regenerated token → 404 `NOT_FOUND`; restaurant rules as `/public/restaurants/:slug`; disabled table → 404
  `TABLE_UNAVAILABLE`. `ensureOpenSession()` is exported for waiter orders (Prompt 10).

## Orders (Prompt 10)

- **Customer** `POST /public/tables/:qrToken/orders` `{ items:[{dishId, quantity, note?}], customerName?, customerPhone?,
  note? }` — 10/min per IP and 10/min per table QR. Refused: unknown/regenerated QR (404), restaurant not ACTIVE
  (404 `RESTAURANT_NOT_PUBLISHED` for a draft, `RESTAURANT_UNAVAILABLE` when suspended), disabled table (404 `TABLE_UNAVAILABLE`), `WAITER_ONLY` (403 `ORDERING_DISABLED`),
  any dish sold out / deleted / in a hidden category / from another restaurant (409 `DISH_UNAVAILABLE`, `details.dishIds`).
  Prices come from the DB (client prices are ignored), name + price are snapshotted, tax = round(subtotal ×
  taxPercent / 100). Starts `PLACED`.
- **Waiter** `POST /restaurants/:rid/orders` `{ tableId, items, … }` — `order.take` (OWNER, MANAGER, WAITER); not in
  `CUSTOMER_ONLY`; starts `ACCEPTED` with `waiterId` = the waiter.
- **Numbering**: one transaction takes the table lock (joins or opens the session), then a per-restaurant-per-IST-day
  advisory lock, then `max(orderNumber)+1` for that `orderDate`; the unique index backs it up. Numbers restart at 1
  each IST day.
- **Status** `PATCH /orders/:id/status { status, reason? }`: transition map in `packages/shared/src/orders.ts`
  (invalid → 409, wrong role → 403). Compare-and-set on the old status (simultaneous taps → one 409). READY marks all
  items READY; SERVED sets `servedAt`/`servedById` (waiter stats); CANCELLED needs a reason.
- **Kitchen** `PATCH /order-items/:id/status` (`orderItem.status`: OWNER, MANAGER, CHEF): PENDING → PREPARING → READY
  (or PENDING → READY), only while the order is ACCEPTED/PREPARING; drives the order to PREPARING / READY.
- **Reassign** `PATCH /orders/:id/waiter { waiterId | null }` (`order.reassign`: OWNER, MANAGER; Prompt 19): active
  orders only (409), the waiter must be an active WAITER of the restaurant (422 `INVALID_WAITER`), same value = no-op.
  Logs `order.reassign` `{ from, to }` and emits `order:updated`.
- **Close** `POST /tables/:id/close-session` (OWNER, MANAGER, WAITER): 409 while orders are PLACED…READY; SERVED →
  COMPLETED, session closed, returns the bill (`orders`, `cancelledCount`, `totals` without cancelled orders).
- **Lists** `GET /orders` filters: status, source, waiterId, tableId, sessionId, date (IST day), from/to, `active=true`,
  `sort`; `GET /orders/:id`.
- **Tracking** `GET /public/sessions/:id/orders?qrToken=` — the table's current token must match; no phone numbers or
  staff names; closed bills stay visible for 2 hours. **Call waiter** `POST /public/tables/:qrToken/call-waiter` → 202,
  once a minute per table.
- Realtime: `emitOrderCreated/Updated`, `emitOrderItemUpdated`, `emitTableCalled`, `emitDishAvailability` in
  `src/sockets/events.ts` are still empty (Prompt 11).

## Landing demo requests (2026-12-12)

- `POST /public/leads` (no auth, 5 per 10 min per IP) `{ restaurantName, contactName, phone, email?, city?, message?,
  website (honeypot, must be empty), formMs }` → always `201 { received: true }`. Bots (honeypot filled, or form sent
  in under 2.5 s) are dropped silently; the same phone within 24 h is not saved twice.
- Assignee: `PUBLIC_LEAD_ASSIGNEE_EMAIL` (an active Sales Exec) → the Sales Exec with the fewest open leads → the
  oldest active Super Admin → 503. Code: `src/modules/leads/publicLeads.service.ts`.

## Realtime (Prompt 11)

Socket.io on the API's HTTP server, path **`/socket`**, same CORS allow-list as REST. Contract in
`packages/shared/src/realtime.ts` (`rooms`, `ServerToClientEvents`, `ClientToServerEvents`, `SocketAck`).

- **Auth**: at the handshake the `scanzaa_at` cookie (if any) identifies the user; there is no other login. Guests
  (customers) connect without it. A staff socket is disconnected when its access token expires, after an
  `auth:expired` event: the client calls `POST /auth/refresh` and reconnects (the new cookie is sent on reconnect).
- **Joining** (all with an ack `{ ok: true, rooms } | { ok: false, error: { code, message } }`, max 30 joins/socket):
  - `join:restaurant { restaurantId }` — checks the membership in the DB like `requireRestaurantRole`:
    OWNER/WAITER → `restaurant:{id}:staff`; CHEF → `:kitchen`; MANAGER and SA/ADMIN → both.
  - `leave:restaurant { restaurantId }`.
  - `join:session { sessionId, qrToken }` — same rule as `GET /public/sessions/:id/orders` → `session:{id}`.
  - `join:menu { slug }` — live restaurants only → `restaurant:{id}:menu` (sold-out updates on the tenant site).
  - SUPER_ADMIN sockets join `platform:admins` automatically.
- **Events** (`src/sockets/events.ts`, called by services after commit): `order:created`, `order:updated`
  (staff/kitchen get `{ restaurantId, order }`, the session room gets `{ order }` without phone/staff names),
  `orderItem:updated`, `table:called`, `dish:availability`, `activity:new`.
- **Redis adapter**: with `REDIS_URL` set, `@socket.io/redis-adapter` (node-redis pub/sub) fans events out to every API
  instance; without it events only reach clients of the instance that emitted them (fine for one instance / local dev).

### Nginx: sticky sessions for Socket.io

Socket.io starts with HTTP long-polling and then upgrades to WebSocket; every request of one client must hit the
**same** Node process, or the handshake fails ("Session ID unknown").

```nginx
upstream scanzaa_api {
    ip_hash;                       # sticky: one client IP → one API process
    server 127.0.0.1:4000;
    server 127.0.0.1:4001;         # second instance (PM2 fork mode, PORT=4001)
    keepalive 32;
}

map $http_upgrade $connection_upgrade { default upgrade; '' close; }

server {
    server_name api.scanzaa.in;
    # … TLS …
    location /socket/ {
        proxy_pass http://scanzaa_api;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 75s;    # > Socket.io pingInterval + pingTimeout (25 s + 20 s)
    }
    location / {
        proxy_pass http://scanzaa_api;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

- Run API instances on **separate ports** (PM2 `exec_mode: fork`, one app entry per port) so Nginx's `ip_hash` decides
  stickiness. PM2 **cluster** mode shares one port and round-robins inside Node, which breaks polling unless you add
  `@socket.io/sticky`; avoid it for the API.
- Set `REDIS_URL` whenever more than one instance runs (Setup A runs two), so events reach clients on any instance.
- Clients behind one NAT share an IP and land on the same instance — fine. If you need cookie-based stickiness instead,
  use `hash $cookie_io consistent;` or force `transports: ['websocket']` on the client.

## Analytics (Prompt 17)

- `GET /restaurants/:rid/analytics/summary?range=today|7d|30d` — the restaurant Overview. Owners and managers of
  the restaurant plus Super Admins / Admins (`requireRestaurantRole('OWNER','MANAGER')`); waiters and chefs get 403.
- Ranges are IST calendar days (same `rangeStart` as staff stats). `orders` / `revenuePaise` count the range's
  non-cancelled orders, including ones still in progress (revenue = totals incl. tax); `cancelledOrders` separately.
  `activeOrders` (PLACED…READY) and `tables {total, occupied}` (active tables / open sessions) are "right now".
  `topDishes`: top 5 by quantity, then revenue (`TOP_DISHES_LIMIT`). Read-only, no ActivityLog.

## Tests

`npm test` (vitest + supertest) runs against the database in `.env.test` if present, else `.env`.
Tests create users with emails ending `@test.scanzaa.local` and delete them (and their restaurants/logs) afterwards.
Recommended: create a Neon **branch** named `test` and put its URLs in `.env.test`.

- `test/routes.test.ts` (Prompt 20) reads every mounted router (`MOUNTS` in `src/routes.ts`) and fails when a route
  lacks `validate()`, sign-in or a role/permission guard, checks a body before its guards, or is public without its own
  rate limit; then calls every route as a stranger (401) and as another restaurant's owner (403). Middleware made by
  factories is named with `utils/named.ts` so the test can read the chain: a new factory needs the same.
- `test/hardening.test.ts`: forged tokens, disabled accounts, the full order-status matrix, foreign ids, public order
  rules.
- `test/e2e-accounts.ts` (`npm run e2e:accounts -w @scanzaa/api -- create|cleanup`) makes/deletes the throwaway
  accounts for the web Playwright flow. Security overview: `/SECURITY.md`.

## Structure

```
src/
├─ server.ts            HTTP server, listen, graceful shutdown (SIGTERM/SIGINT, 10s force-exit)
├─ app.ts               createApp(): middleware pipeline + /api/v1 router + 404 + error handler
├─ routes.ts            mounts every module router under /api/v1
├─ config/env.ts        zod-validated env; exits on invalid config
├─ config/auth.ts       token TTLs, cookie names, bcrypt cost, reuse grace window
├─ types/express.d.ts   req.auth typing
├─ lib/
│  ├─ tokens.ts         sign/verify access JWT, generate/hash refresh tokens
│  ├─ cookies.ts        set/clear/read auth cookies
│  ├─ activity.ts       logActivity() (+ emitPlatformActivity)
│  ├─ password.ts       generateTempPassword()
│  ├─ tenantUrl.ts      tenantSiteUrl(slug) from TENANT_URL_TEMPLATE
│  ├─ uploads.ts        upload folder / public URL helpers, isRestaurantUploadUrl()
│  ├─ qr.ts             qrPng() / qrSvg() (qrcode) and qrSheetPdf() (pdfkit)
│  ├─ logger.ts         pino (pretty in dev, JSON in prod), redacts cookies/passwords/tokens
│  ├─ prisma.ts         PrismaClient singleton (schema arrives in Prompt 3)
│  └─ shutdown.ts       onShutdown(name, fn): resources register their own cleanup
├─ middlewares/
│  ├─ authenticate.ts   access cookie → req.auth
│  ├─ guards.ts         requirePlatformRole / requireRestaurantRole / requirePermission
│  ├─ requestId.ts      X-Request-Id (reuses a safe incoming one), res.locals.requestId
│  ├─ httpLogger.ts     pino-http, level by status code
│  ├─ cors.ts           CORS_ORIGINS allow-list + https://*.ROOT_DOMAIN (+ *.localhost in dev)
│  ├─ rateLimit.ts      createRateLimiter() + global per-IP limit (health exempt)
│  ├─ materializeQuery  makes Express 5's getter req.query writable (needed by hpp/validate)
│  ├─ validate.ts       validate({ body, query, params }) with zod; replaces with parsed values
│  ├─ notFound.ts       404 → AppError
│  └─ errorHandler.ts   AppError / ZodError / bad JSON / payload too large / Prisma P2002,P2025 / 500
├─ utils/
│  ├─ AppError.ts       new AppError(status, code, message, details?) + helpers
│  ├─ asyncHandler.ts   wraps async handlers
│  ├─ pagination.ts     pageArgs() / pageMeta()
│  ├─ time.ts           startOfIstDay() / rangeStart() (IST day boundaries, Rule 10)
│  └─ response.ts       ok(res, data, status?, meta?) / fail(res, status, code, message, details?)
├─ sockets/events.ts    realtime emit hooks (stubs until Prompt 11)
└─ modules/<name>/      one folder per feature
   ├─ <name>.routes.ts      Router: guards → validate() → controller
   ├─ <name>.controller.ts  thin: read req, call service, ok(res, …)
   ├─ <name>.service.ts     business logic + Prisma (always filter by restaurantId)
   └─ <name>.schema.ts      zod schemas (shared ones live in packages/shared)
```

Pipeline order: requestId → pino-http → helmet → cors → global rate limit → json (1 MB) →
cookie-parser → materializeQuery → hpp → `/api/v1` routes → notFound → errorHandler.

## Response shape

```json
{ "success": true, "data": … }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [], "requestId": "…" } }
```

Throw `AppError` (or let zod/Prisma errors bubble); never send raw errors. 500s hide the message in production.

## Adding a module

1. Create `src/modules/<name>/` with the four files above.
2. Export `<name>Routes` from `<name>.routes.ts`.
3. Mount it in `src/routes.ts`: `apiRouter.use('/<path>', <name>Routes)`.
4. Every mutation calls `logActivity()`.
