# Security — Scanzaa

What protects Scanzaa today, how it is tested, and the gaps we know about. Written in the Prompt 20 hardening pass
(2026-12-12); update it whenever a protection or a known gap changes.

**Reporting a problem:** please email the Scanzaa team rather than opening a public issue.

---

## 1. Accounts and sessions

| Protection | Where |
| --- | --- |
| Passwords hashed with bcrypt (cost 12). Login runs a dummy hash for unknown emails, so timing doesn't reveal which emails exist; wrong password and unknown email give the same 401. | `apps/api/src/modules/auth/auth.service.ts` |
| Passwords: 8–128 characters. New accounts get a temporary password and must choose their own at first sign-in (`mustChangePassword`). | `packages/shared/src/schemas/auth.ts` |
| Access token: HS256 JWT, 15 min, issuer + audience + `typ: access` checked, algorithm pinned (`alg: none` and other algorithms refused). | `apps/api/src/lib/tokens.ts` |
| Refresh token: 256 random bits, only its HMAC is stored, 7 days, rotated on every use. Replaying a rotated token (after a short grace for parallel tabs) is treated as theft and signs that user out everywhere. | `auth.service.ts` |
| Both tokens live in `httpOnly`, `SameSite=Lax` cookies (`Secure` in production), never in JS-readable storage. | `apps/api/src/lib/cookies.ts` |
| A disabled or deleted account can't sign in or refresh. Restaurant guards re-check membership, user and restaurant state on **every** request, so removing someone from a restaurant takes effect at once. | `middlewares/guards.ts` |
| Login is limited to 5 attempts a minute per IP + email. | `middlewares/rateLimit.ts` |

## 2. Authorization and tenant isolation

- Every route runs `authenticate → requirePlatformRole / requireRestaurantRole → requirePermission`, then validates
  the body and query (SCANZAA.md Rule 14). Permissions come from one shared matrix (`packages/shared/src/permissions.ts`).
- Every restaurant query is scoped by `restaurantId` (Rule 6). An id from another restaurant is a 404, never a
  leak or a write.
- Platform admins can view a restaurant's orders but not change them. Restaurant status and deletion are for the
  Scanzaa team only.
- Realtime: socket rooms use the same membership check as the HTTP guards. Guests can only join their own table
  session, and only by presenting its QR token. They get a reduced order view: no phone number, staff names or
  source.
- Every change is written to the activity log (actor, restaurant, action, entity, IP).

**Enforced by tests** (`apps/api/test/routes.test.ts`): the test reads every mounted route's middleware chain and fails if any route:
- is missing validation;
- is non-public without sign-in plus a role/permission guard;
- has its guards in the wrong order;
- checks a body or query before the guards;
- is a public route without its own rate limit.

It then calls every non-public route without a session and expects 401. It also calls every `/restaurants/:rid/*` route as another restaurant's owner and expects 403. `hardening.test.ts` checks real foreign ids (404 and nothing changed) and the full order-status matrix.

## 3. Input and output

- Every request is validated with zod (`validate()`, shared schemas): unknown shapes get a 400 with field details.
  JSON bodies are capped at 1 MB; repeated query parameters are collapsed (`hpp`).
- Guest orders: the server takes only dish ids, quantities and notes. Prices, totals and status always come from
  the database. Dishes that are sold out, deleted, hidden or from another restaurant are refused (409). The
  ordering mode, table and restaurant state are checked too.
- Errors use one envelope, `{ success: false, error: { code, message, details? } }`. Stack traces, SQL and Prisma
  messages are never sent to the client.
- Uploads: images only (JPEG/PNG/WebP), 2 MB, 1 file per request. Each upload is decoded and re-encoded to WebP by
  sharp, with a pixel limit, so whatever the client claims about the file, only a clean image is stored. Only staff
  with menu or theme permissions can upload, 30 a minute.
- Certificates (`POST /uploads/document`, Prompt 23): PDF or image, 2 MB, Owner / platform admins only. A PDF is kept
  only if its real header is `%PDF-` (the MIME type is just a hint); images are re-encoded to WebP like other uploads.
  Files get unguessable names under the restaurant's folder and are served like other uploads (`nosniff`). GSTIN and
  FSSAI certificates are public-register documents, so link secrecy is enough; billing settings only accept links to
  the restaurant's own uploads.
- Bills (Prompt 24): every amount is computed on the server from prices stored on the orders (never sent by the
  browser); only the Owner and Manager discount, add custom lines or void (reason required, in the activity log); a
  Cashier can bill, print and record payment only. A paid bill can't be edited, only voided with a reason. Bill
  numbers are gap-free per financial year under a database lock. Scanzaa never handles money: it records how a bill
  was paid.
- GSTIN / FSSAI numbers: format + GSTIN check character + state checks; only the Owner and platform admins change
  them, with a declaration; every change (old → new) and every verify / reject is in the activity log.
- React escapes all rendered text. Restaurant-supplied links (website editor) must be `http(s)` URLs without spaces.

## 4. Abuse and rate limits

| Limit | Scope |
| --- | --- |
| 300 requests / min | every API route, per IP (health check exempt) |
| 120 / min | public restaurant + menu reads, per IP **and** restaurant |
| 10 / min per IP and 10 / min per QR code | guest orders |
| 1 / min | "call waiter", per table |
| 60 / min | QR scans and order tracking |
| 30 / min | image uploads |
| 5 / min | login, per IP + email |
| 8 wrong tries / 10 min per IP and restaurant (40 per restaurant) | kiosk pairing code; successful pairings do not count |
| 30 / min per IP and restaurant | dish-view batches (anonymous daily counts only) |
| 3 accepted / 10 min per IP and restaurant | guest feedback (anonymous; honeypot field; nothing identifying is stored) |
| 10 / min per kiosk device (its cookie) | kiosk orders; kiosks sharing one Wi-Fi address don't block each other |
| 5 / 10 min | landing demo form `POST /public/leads`, per IP; plus a honeypot field, a 2.5 s minimum fill time and same-phone de-duplication for 24 h |

The tenant site's server forwards the guest's `X-Forwarded-For` on its fresh reads. The API only trusts that header
from the proxy in front of it (`TRUST_PROXY`, default loopback), so a client can't spoof its address.

Kiosks (Prompt 26): a kiosk is a device, not a person. Staff with `kiosk.manage` make a 6-digit pairing code (one use,
10 minutes, stored only as an HMAC keyed with the server secret and the restaurant). The screen swaps it for a 256-bit
random token in an httpOnly cookie (path `/api/v1/public/kiosk`, SameSite Lax, Secure in production); only the SHA-256
of the token is stored, so a database leak does not let anyone act as a kiosk. A kiosk can only read its own
restaurant's public menu and place orders there (prices always recalculated on the server); it has no staff
permissions. "Disconnect" and "Remove" end a device at once, and the cookie is checked against the restaurant in the
URL on every call.

## 5. Transport and browser

- API: helmet defaults (strict CSP for JSON, HSTS, `nosniff`, frame and referrer policies) and a CORS allow-list:
  configured origins plus the root domain's subdomains, and `*.localhost` only outside production. Credentials are
  sent only to allowed origins.
- Web: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options` /
  CSP `frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`, a restrictive `Permissions-Policy`, and no
  `X-Powered-By` (`apps/web/next.config.ts`).
- Secrets come from `.env` (git-ignored). `.env.example` lists every variable with no real values. Each commit is
  scanned for connection strings and keys before it is made.

## 6. Known gaps

| Gap | Risk | Plan |
| --- | --- | --- |
| **No full script CSP on the web app.** Next's inline bootstrap scripts need per-request nonces. | An XSS bug would not be contained by CSP (React escaping is the main defence). | Add nonce-based CSP via middleware after launch; measure the caching cost on tenant pages first. |
| **Rate limits are kept in memory**, per API process. | With several API processes (PM2 cluster), each limit is multiplied by the process count. | Prompt 21: run one API process, or move the limiter store to the Redis already used by sockets. |
| **The tenant site's cached menu refreshes** reach the API from the site server's own address, without a guest IP. | At roughly 150+ busy restaurants these could hit the 300 / min global limit on that address. | Exempt the internal server with a shared secret header, or raise the limit for it, before that scale. |
| **No CSRF token.** Cookies are `SameSite=Lax` and the API only accepts JSON, so a cross-site form can't send a valid request. | A browser that ignores SameSite, or a compromised subdomain (all tenant sites share the root domain). | Add an Origin check on mutating API routes, and consider a double-submit token. |
| **No 2FA, account lockout or breached-password check.** | Password guessing is held back only by the per-IP + email limit. | 2FA for platform admins first. |
| **npm audit, 2026-12-12: 7 open advisories (5 high, 1 moderate, 1 low)**, none reachable at runtime: <br>• `postcss` inside Next: build-time only, fixed in Next 16 (major); <br>• `deepmerge-ts` / `effect` through the Prisma CLI config loader: development tool only, npm's "fix" is a Prisma downgrade; <br>• `esbuild` 0.27 through tsx/tsup: affects only esbuild's own `serve` dev server, which we don't run. <br>`ws` (socket.io client) was fixed with `npm audit fix`. | Low: none of these run in the production request path. | Re-check on every dependency update; move to Next 16 / Prisma 7 as planned upgrades, not under `--force`. |
| **Uploaded images are served by the API in development** (`/uploads`). | None in production, where Nginx serves the folder. | Prompt 21 Nginx config. |
| **Guest phone numbers are stored in plain text.** | Exposure if the database leaks. | Retention policy and field encryption once real guest data exists. |
