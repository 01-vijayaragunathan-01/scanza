# @renza/web

Next.js 15 (App Router) + Tailwind v4 front end for Renza: the landing page, the platform and restaurant dashboards,
and every restaurant's public site. Full spec: `RENZA.md` (Parts 3, 4 and 8).

## Run

From the repo root: `npm run dev` (shared + API + web). The web app is on http://localhost:3000 and talks to the API
at `NEXT_PUBLIC_API_URL` (see `.env.example`; copy it to `.env`).

- `npm run typecheck -w @renza/web` · `npm run lint -w @renza/web`
- `next build` uses the same `.next` folder as `next dev`: **stop dev before building**, and delete `apps/web/.next`
  afterwards (a production build left there breaks the dev server).

## Design system — `src/components/ui`

Import everything from `@/components/ui`. The live showcase is **http://localhost:3000/ui-kit** (dev only; a
production build serves it only with `NEXT_PUBLIC_SHOW_UI_KIT=true`).

| Component | Notes |
|---|---|
| `Button` | The only button (Rule 18). `variant` primary/secondary/outline/ghost/danger, `size` sm/md/lg/icon, `loading`, `leftIcon`/`rightIcon`, `asChild` (e.g. wrap a `<Link>`). Hover shine from RENZA.md Part 8 (`.btn-shine` in `globals.css`). |
| `Input`, `Textarea`, `Select` | `label`, `hint`, `error` (sets `aria-invalid` + `aria-describedby`); pass a `ref` so react-hook-form `register()` works. `Select` is a styled native select. |
| `Switch` | `role="switch"`, controlled (`checked`, `onCheckedChange`). |
| `Badge`, `Card` (+ `CardHeader/Body/Footer`), `Avatar`, `Skeleton`, `SkeletonText`, `EmptyState`, `Spinner` | Presentational. |
| `Modal`, `Drawer` | Native `<dialog>` + `showModal()`: focus trap, Esc, inert page, scroll lock, focus returns to the trigger. Focus starts on `[data-autofocus]` or the first form field. |
| `ConfirmDialog`, `useConfirm()` | `if (await confirm({ title, description, danger: true })) …` — focus starts on Cancel. |
| `Tabs` | WAI-ARIA tabs (arrow keys, Home/End). |
| `DataTable` | Typed `columns`; client-side sort + pagination by default; pass `pagination` and `sort` to let the API do it (server mode). `aria-sort` on headers, horizontal scroll and `hideOnMobile` columns on phones. |
| `ColorPicker` | Colour well + hex field + swatches; `contrastWith` shows the WCAG ratio (warns under 4.5:1). Always emits `#RRGGBB`. |

Tokens (`brand-50…950`, `surface`, `ink`, `muted`, `line`, `danger`…, `font-heading`) are in `src/app/globals.css`.
**White text goes on brand-700 or darker** — brand-500/600 fail 4.5:1 and are for accents only.

## Landing page — `src/app/(marketing)`, `src/components/landing`

- Sections: `Hero` (+ `HeroPhone`, `HeroMotion`, `art/FoodArt`), `Features`, `HowItWorks`, `OrderingModes`, `Roles`,
  `ThemeShowcase`, `Pricing`, `Faq`, `CtaBand`; `Navbar` and `Footer` come from `(marketing)/layout.tsx`.
- Edit content in `src/config/site.ts` (contact, socials, "Get a demo" link) and `src/config/pricing.ts` (plans).
- Motion: `lib/gsap.ts` → `useIdleGsap(scopeRef, setup)` loads GSAP + ScrollTrigger only once the page is idle and
  reverts everything on unmount. Wrap animations in `gsap.matchMedia().add(MOTION_OK, …)` so reduced-motion users get
  none; `<Reveal>` fades `[data-reveal]` children in on scroll (content already on screen is left alone).
- SEO: page metadata in `(marketing)/page.tsx` (+ FAQ JSON-LD), `(marketing)/opengraph-image.tsx`, `app/sitemap.ts`,
  `app/robots.ts`. Origins come from `NEXT_PUBLIC_ROOT_DOMAIN` / `NEXT_PUBLIC_APP_HOST` (`publicEnv.siteUrl/appUrl`).
- Colour maths in the browser: import from `@renza/shared/color` (the package root pulls in zod and every schema).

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
  and reconnects. React hooks: `useSocketRoom(event, payload)` and `useSocketEvent(name, handler)`.
- `auth.tsx` — `AuthProvider` (GET `/auth/me`; signed out = `null`, no redirect), `useAuth()` (`user`, `login`,
  `logout`, `membership(restaurantId)`), `usePermission(permission, restaurantId?)` using the shared matrix from
  `@renza/shared`. Mount `AuthProvider` in dashboard layouts only, so tenant sites never call `/auth/me`.
- `cn.ts` (clsx + tailwind-merge), `env.ts` (public env values).
