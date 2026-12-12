# @scanzaa/web

Next.js 15 (App Router) + Tailwind v4 front end for Scanzaa: the landing page, the platform and restaurant dashboards,
and every restaurant's public site. Full spec: `SCANZAA.md` (Parts 3, 4 and 8).

## Run

From the repo root: `npm run dev` (shared + API + web). Hosts in dev (all port 3000, no hosts-file edits needed):

| Host | What |
|---|---|
| http://localhost:3000 | Landing page (dashboard paths redirect to the app host) |
| http://app.localhost:3000 | Login, dashboards (`/` → `/home` → your start page) |
| http://{slug}.localhost:3000 | A restaurant's public site (rewritten to `app/sites/[slug]`) |

The browser calls the API through the Next server (`NEXT_PUBLIC_API_URL=/api/v1`, proxied to `API_INTERNAL_URL` by
`next.config.ts`), so the API's httpOnly cookies belong to the page's host — `*.localhost` hosts are separate sites
to the browser and would never see cookies set by `localhost:4000`. The API's `COOKIE_DOMAIN` must be **empty** in dev.
Copy `.env.example` to `.env`.

- `npm run typecheck -w @scanzaa/web` · `npm run lint -w @scanzaa/web`
- `npm run e2e -w @scanzaa/web` (Prompt 20): Playwright drives the whole order flow (admin creates the website → owner
  adds a dish → guest orders by QR on a phone → owner accepts → chef → waiter → guest sees "Served"). Start
  `npm run dev` first. It uses the installed **Microsoft Edge** (`E2E_BROWSER_CHANNEL=chrome` for Chrome), so no
  browser download; global setup creates throwaway `@test.scanzaa.local` accounts and teardown deletes them with
  everything they made. Failure traces go to `e2e/.results/` (git-ignored).
- `npm run dev` uses **Turbopack** (`next dev --turbopack`): pages compile several times faster on first visit and
  edits rebuild less. `next build` still uses webpack. The first visit to a page in dev always compiles it once;
  production builds don't.
- `next build` uses the same `.next` folder as `next dev`: **stop dev before building**, and delete `apps/web/.next`
  afterwards (a production build left there breaks the dev server).

## Design system — `src/components/ui`

Import everything from `@/components/ui`. The live showcase is **http://localhost:3000/ui-kit** (dev only; a
production build serves it only with `NEXT_PUBLIC_SHOW_UI_KIT=true`).

| Component | Notes |
|---|---|
| `Button` | The only button (Rule 18). `variant` primary/secondary/outline/ghost/danger, `size` sm/md/lg/icon, `loading`, `leftIcon`/`rightIcon`, `asChild` (e.g. wrap a `<Link>`). Hover shine from SCANZAA.md Part 8 (`.btn-shine` in `globals.css`). |
| `Input`, `Textarea`, `Select` | `label`, `hint`, `error` (sets `aria-invalid` + `aria-describedby`); pass a `ref` so react-hook-form `register()` works. `Select` is a styled native select. |
| `Switch` | `role="switch"`, controlled (`checked`, `onCheckedChange`). |
| `Badge`, `Card` (+ `CardHeader/Body/Footer`), `Avatar`, `Skeleton`, `SkeletonText`, `EmptyState`, `Spinner` | Presentational. |
| `Modal`, `Drawer` | Native `<dialog>` + `showModal()`: focus trap, Esc, inert page, scroll lock, focus returns to the trigger. Focus starts on `[data-autofocus]` or the first form field. |
| `ConfirmDialog`, `useConfirm()` | `if (await confirm({ title, description, danger: true })) …` — focus starts on Cancel. |
| `Tabs` | WAI-ARIA tabs (arrow keys, Home/End). |
| `Menu` | Dropdown menu button (WAI-ARIA menu pattern): items are links or actions; ↑/↓/Home/End, Esc returns focus. Fixed to the viewport so it isn't clipped inside tables; opens upwards near the bottom edge and closes on scroll. |
| `Pagination` | Prev / Next pager for server-paged lists that aren't tables (e.g. the restaurant cards). |
| `DataTable` | Typed `columns`; client-side sort + pagination by default; pass `pagination` and `sort` to let the API do it (server mode). `aria-sort` on headers, horizontal scroll and `hideOnMobile` columns on phones. |
| `ColorPicker` | Colour well + hex field + swatches; `contrastWith` shows the WCAG ratio (warns under 4.5:1). Always emits `#RRGGBB`. |

Tokens (`brand-50…950`, `surface`, `ink`, `muted`, `line`, `danger`…, `font-heading`) are in `src/app/globals.css`.
**White text goes on brand-700 or darker** — brand-500/600 fail 4.5:1 and are for accents only.

## Auth & dashboard shell — `src/middleware.ts`, `src/app/(auth)`, `(platform)`, `(restaurant)`

- `middleware.ts`: host routing (above), trailing-slash redirect, and the `x-scanzaa-path` header guards use for `?next=`.
- Guards run in layouts/pages on the server: `requireUser()` from `lib/server-session.ts` (`/auth/me` with the
  cookie; no/expired token → `/refresh`, rejected → `/login`, `mustChangePassword` → `/change-password`).
  `homePathFor(me)` (`lib/session.ts`): platform team → `/dashboard`; one restaurant → `/r/{id}`; several or none →
  `/select-restaurant`. Restaurant pages allow members plus Super Admin / Admin; others get a 404.
- `components/dashboard/nav.ts` lists every section with the permission that shows it (Part 5 matrix via
  `canAny`); the same list drives the sidebar, the waiter/chef bottom bar, breadcrumbs and the server-side 403 in the
  `[...section]` placeholder pages. A real page added later (e.g. `r/[restaurantId]/menu/page.tsx`) replaces the
  placeholder automatically — guard it with `restaurantAccess` + `canSee` the same way.
- `DashboardShell`: collapsible sidebar (state in the `scanzaa_sidebar` cookie, so the first paint is right), drawer
  menu below 1024 px, account `Menu` in the top bar. Wrap the shell in `<AuthProvider initialUser={me}>`.
- Logging out: `signOut()` from `lib/auth.tsx` (calls the API, then a full reload on `/login`).
- Import UI components on the landing page by file (`@/components/ui/Button`), not from the barrel: the barrel pulls
  every component into the landing bundle.

## Platform screens — `src/app/(platform)/dashboard`, `src/components/platform`

| Route | Who | What |
|---|---|---|
| `/dashboard` | all platform roles | `PlatformOverview`: counts from `GET /platform/overview` + recent activity (Super Admin / Admin). Sales Execs see their own leads and restaurants. |
| `/dashboard/team` | Super Admin | `TeamManager`: server-paged `DataTable`, search / role / status filters, add & edit modal (`TeamMemberModal`), activate / deactivate, reset password. New accounts and resets show the temporary password once (`TempPasswordModal`, copy buttons). |
| `/dashboard/activity` | Super Admin (everyone), Admin (own) | `ActivityLog`: filters who / what (action prefix groups) / restaurant / IST date range, details drawer with a coloured JSON viewer (`JsonView`). Super Admins get live rows over `activity:new` (the server sends it only to the `platform:admins` room): new rows appear on the unfiltered first page with a "New" badge, otherwise a "N new actions — Refresh" bar. |
| `/dashboard/restaurants` | all platform roles | `RestaurantsList`: search, status filter, cards / table toggle (remembered in `localStorage`), open site, open dashboard (Super Admin / Admin), publish / suspend / reactivate (`RESTAURANT_SUSPEND`, confirmed), "Edit theme & details" → `/dashboard/restaurants/{id}/edit` (Prompt 16). |
| `/dashboard/leads` | Super Admin, Admin, Sales Exec | `LeadsBoard`: kanban by stage. Drag a card to another column, or use its "Move to" menu (keyboard, touch); the move is optimistic and snaps back if the API refuses. New-lead modal and detail drawer share `LeadForm` (admins choose the sales executive). "Convert to website" (admins) hands the prefill to the Prompt 16 wizard via `leadPrefill.ts`. |

Pages check the permission on the server (`requirePlatformPermission` in `lib/server-session.ts`) and show
"You don't have access" otherwise; the API enforces the same matrix. Dates show in IST (`lib/format.ts`).

## Tenant site — `src/app/sites/[slug]`, `src/components/site`

`{slug}.localhost:3000` (prod `{slug}.scanzaa.in`) is rewritten here by `middleware.ts`; `/sites/…` itself is a 404.

- `layout.tsx`: restaurant via `getSiteRestaurant` (`site/data.ts`, read fresh each view — see SCANZAA.md Part 4),
  theme on `<TenantRoot>` (CSS variables, fonts, `TenantButton` style + shine), `SiteNavbar` (solid / transparent
  over a photo hero / centred; phone menu; table chip) and `SiteFooter` (columns / simple; hours, contact, social).
  Unknown slug → 404; draft → "Opening soon"; suspended → "Temporarily unavailable".
- `/` home: `SiteHome` = hero + the sections of `theme.site` in order (`site/sections/*`: details, menu highlights,
  about, gallery with lightbox, reviews, hours/map/contact). The same components render the editor's preview, so
  they lay out by container width (`@3xl:`…), never by viewport. Sliders use `sections/Scroller`; "Open now" is
  computed in IST after mount (`sections/hours.ts`).
- `/menu`: server-rendered, then `SiteMenu` hydrates: sticky category tabs with scroll-spy, search, veg filter
  (when the theme enables it), `join:menu` for live sold-out, `DishSheet` (quantity + note) → `CartSheet`
  (`POST /public/tables/:qrToken/orders`) → toast → `/orders`.
- `/t/[qrToken]`: `ScanTable` calls `GET /public/tables/:qrToken`, saves the table for this tab, goes to `/menu`.
- `/orders`: `OrderTracker` loads `/public/sessions/:id/orders` once, then merges `order:*` / `orderItem:updated`
  from the `join:session` room into the query cache (no refetch per event: the endpoint is rate-limited per IP and
  a restaurant's guests often share one Wi-Fi). Status stepper, bill so far, Order more, Call waiter.
- `site/store.ts`: table context (sessionStorage) and the Zustand cart (localStorage, one cart per QR).
- Testing locally: make a restaurant Live, then Tables & QR → ⋯ → Open customer page (it opens
  `http://{slug}.localhost:3000/t/{qrToken}`, what the QR encodes).

## Restaurant dashboard — `src/app/(restaurant)/r/[restaurantId]`, `src/components/restaurant`

- **Website** (`/website`, `components/restaurant/website`): tabs Sections (cover + drag-to-reorder sections with
  on/off switch and per-section form, photo uploads straight to `POST /uploads/image`), Design (4 templates,
  colours with contrast hints, fonts, buttons, title style, menu-page layout) and Header & footer (logo, navbar,
  footer, social links). Live Desktop / Phone preview scrolls to the section being edited. Save validates with
  `tenantThemeSchema` first and lists problems by section; it sends the whole theme (and the logo when it changed).

- Pages check the nav item's permission server-side with `restaurantSection(id, segment)` (`lib/server-session.ts`):
  404 outside the restaurant, `<NoAccess />` without permission. Owner, manager and admins see everything; the
  Settings item is owner + admins.
- **Overview** (`RestaurantOverview`): `GET /analytics/summary` (range picker) + today's orders. Joins the staff
  room; `order:created/updated` update the feed at once and refresh the numbers 1.5 s later.
- **Menu** (`menu/*`): categories sidebar (add, rename, hide, delete when empty, reorder), dish grid with search /
  veg / availability filters, sold-out switch (optimistic), `DishDrawer` (price typed in rupees → paise; photo
  uploads on save). `SortableList` is the shared drag-to-reorder list (HTML5 DnD + grip arrow keys + aria-live).
- **Tables & QR** (`tables/*`): grid with live occupancy (socket + 30 s poll) and "Calling waiter" badges
  (`table:called`, 3 min), add / bulk add / edit / take out of use / delete (falls back to "take out of use" when the
  table has history), new QR (confirm), PNG download, PDF sheet for all or selected tables, Close & bill →
  `BillModal`. Printing a bill prints only the bill (portalled `.print-bill` + a print rule in `globals.css`).
- **Staff** (`staff/*`): grouped by role, add (temporary password shown once) / edit / deactivate / activate.
  Roles offered come from `assignableRestaurantRoles`; rows you can't manage (and your own) have no menu.
  `WaiterPerformance` loads `/staff/:id/stats` per active waiter for the chosen range.
- **Settings**: the restaurant wizard in edit mode.
- `PageHeader` takes `actions`; `formatPrice` moved to `lib/format.ts` (tenant `theme.ts` re-exports it);
  `plural(n, word, pluralWord?)` handles irregular plurals.

## Live screens — `src/components/restaurant/live` (Prompt 19)

- `useLiveOrders(rid, onChange)`: active orders (`['r', rid, 'orders', 'live']`), joined to the restaurant room;
  `order:created/updated` upsert (stale `updatedAt` ignored, finished orders dropped), `orderItem:updated` patches
  the item, a reconnect refetches. `onChange` gets `{ order, previous, isNew }` for toasts and alerts.
  `useTableCalls` keeps "Call waiter" alerts for 3 minutes. `alerts.ts`: Web Audio tones + vibration, sound only
  after a tap ("Enable sound", remembered in localStorage).
- **Waiter** `/waiter` (`WaiterTables`): tables as Free / Occupied / Needs attention (calling, ready or waiting
  orders); a table's drawer shows its orders (Mark served) and "Take order" → `OrderPicker` (hidden in Customer-only
  mode). `/waiter/orders` (`WaiterOrders`): Mine / All, ready first; my orders turning READY → toast + sound + buzz.
- **Kitchen** `/kitchen` (`KitchenBoard`): dark board, New / Preparing / Ready (one column at a time on phones), tap
  an item to move it on, Start all / All ready, elapsed badge amber > 10 min and red > 20 min, `SoldOutDrawer`,
  full screen, live indicator.
- **Live board** `/orders` (`LiveBoard`): filters (search, status, source, waiter), Accept / Mark served / Cancel
  (reason) / Assign, and "Waiters today" (active, served, taken, last served).

## Add Website wizard — `src/components/restaurant-wizard`, `src/components/tenant`

- Routes: `/dashboard/restaurants/new` (`RESTAURANT_CREATE_DELETE`; `?lead={id}` pre-fills from a lead) and
  `/dashboard/restaurants/{id}/edit` (`RESTAURANT_THEME_EDIT`; same wizard without the Owner step).
  `/dashboard/restaurants/{id}` redirects to the editor.
- One react-hook-form form (`model.ts`: shared create schema with form-friendly optional fields); "Next" validates
  only the current step's fields; a full validation on save jumps to the first step with an error.
- Web address: follows the name until edited by hand; `SlugField` checks availability 400 ms after typing stops
  (`GET /restaurants/check-slug`). Changing an existing restaurant's address asks first (printed QR codes break).
- Images (`ImagePicker`): JPG/PNG/WebP ≤ 2 MB, previewed from a blob URL and uploaded after save — a failed upload
  doesn't undo the restaurant; the result screen says which image to add again from the editor.
- Edit saves only what changed (`PATCH /restaurants/:rid` diff; theme compared with sorted keys because `jsonb`
  reorders them).
- **Tenant components** (`components/tenant`, reused by `/sites` in Prompt 18): `TenantRoot` (theme → `--t-*` CSS
  variables + fonts, a CSS container), `TenantButton` (theme style / radius / shine via `.t-btn` in `globals.css`),
  `TenantHeader`, `TenantHero` (image / split / minimal), `CategoryNav`, `DishCard` / `MenuSection` (cards / grid /
  list), `CartBar`, `VegMark`. They use container queries (`@3xl:` …), not viewport breakpoints, so
  `TenantPreview` can show desktop (1024 px, scaled to fit) and phone (375 px) side by side with the form. Fonts:
  all seven theme fonts via `next/font` with `preload: false`, so a page only downloads the ones its theme uses.

## Landing page — `src/app/(marketing)`, `src/components/landing`

- Sections: `Hero` (+ `HeroPhone`, `HeroMotion`, `art/FoodArt`), `Features`, `HowItWorks`, `OrderingModes`, `Roles`,
  `ThemeShowcase`, `Pricing`, `Faq`, `CtaBand`; `Navbar` and `Footer` come from `(marketing)/layout.tsx`.
- Edit content in `src/config/site.ts` (contact, socials, "Get a demo" link) and `src/config/pricing.ts` (plans).
- Motion: `lib/gsap.ts` → `useIdleGsap(scopeRef, setup)` loads GSAP + ScrollTrigger only once the page is idle and
  reverts everything on unmount. Wrap animations in `gsap.matchMedia().add(MOTION_OK, …)` so reduced-motion users get
  none; `<Reveal>` fades `[data-reveal]` children in on scroll (content already on screen is left alone).
- SEO: page metadata in `(marketing)/page.tsx` (+ FAQ JSON-LD), `(marketing)/opengraph-image.tsx`, `app/sitemap.ts`,
  `app/robots.ts`. Origins come from `NEXT_PUBLIC_ROOT_DOMAIN` / `NEXT_PUBLIC_APP_HOST` (`publicEnv.siteUrl/appUrl`).
- Colour maths in the browser: import from `@scanzaa/shared/color` (the package root pulls in zod and every schema).

## Client libraries — `src/lib`

- `toast.ts` — `toast.success / error / loading / info / promise / dismiss`. `toast.error(err)` accepts any thrown
  value and shows the API's message. The `<Toaster>` (cyan/white) is mounted once in `app/providers.tsx`, inside a
  top-layer popover so toasts stay above open modals.
- `api.ts` — axios instance (`withCredentials`, base URL from env). On a 401 it calls `POST /auth/refresh` once
  (single-flight: parallel 401s share one refresh) and retries; if that fails it sends the browser to
  `/login?next=…` unless the request passed `{ skipAuthRedirect: true }`. Errors are `ApiError`
  (`status`, `code`, `message`, `details`, `requestId`). Helpers `apiGet/apiGetPage/apiPost/apiPatch/apiPut/apiDelete`
  unwrap `{ success, data }`.
- `query.ts` — TanStack Query client (30 s stale time, no retries on 4xx). Provider in `app/providers.tsx`.
- `socket.ts` — one Socket.io connection per tab (`path: /socket`, cookie auth). `joinRoom('join:restaurant', {…})`
  remembers rooms and re-joins them after every reconnect; on the server's `auth:expired` it refreshes the session
  and reconnects. React hooks: `useSocketRoom(event, payload)` and `useSocketEvent(name, handler)`, plus `useSocketConnected()`
  (connects for screens that only use rooms the server joins at handshake, and reports the connection state).
- `auth.tsx` — `AuthProvider` (GET `/auth/me`; signed out = `null`, no redirect), `useAuth()` (`user`, `login`,
  `logout`, `membership(restaurantId)`), `usePermission(permission, restaurantId?)` using the shared matrix from
  `@scanzaa/shared`. Mount `AuthProvider` in dashboard layouts only, so tenant sites never call `/auth/me`.
- `cn.ts` (clsx + tailwind-merge), `env.ts` (public env values).
- `format.ts` — IST date/time, relative time, `en-IN` numbers, `plural`, `istDayBound` (date input → UTC bound for API
  filters). `hooks.ts` — `useDebouncedValue` (search boxes).
