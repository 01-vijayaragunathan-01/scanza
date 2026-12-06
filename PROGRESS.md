# Renza — Build Progress

> Claude Code: read this file at the start of every session. The first unchecked prompt is the next one to build.
> Build ONLY that prompt (full text is in RENZA.md → Part 9), then update this file and STOP.

**Current prompt:** 2
**Last updated:** 2026-12-06

---

## Phase A — Foundation
- [x] Prompt 1 — Monorepo setup
- [ ] Prompt 2 — Backend core
- [ ] Prompt 3 — Database schema on Neon  *(you: create Neon project + paste both connection strings into apps/api/.env first)*

## Phase B — Backend features
- [ ] Prompt 4 — Auth & RBAC
- [ ] Prompt 5 — Platform users & activity monitoring
- [ ] Prompt 6 — Restaurants (websites)
- [ ] Prompt 7 — Staff management
- [ ] Prompt 8 — Menu (categories & dishes) + uploads
- [ ] Prompt 9 — Tables & QR codes
- [ ] Prompt 10 — Orders
- [ ] Prompt 11 — Realtime with Socket.io

## Phase C — Frontend
- [ ] Prompt 12 — Frontend foundation & design system
- [ ] Prompt 13 — Landing page
- [ ] Prompt 14 — Auth pages & dashboard shell
- [ ] Prompt 15 — Super Admin / Admin / Sales screens
- [ ] Prompt 16 — "Add Website" wizard with live theme customizer
- [ ] Prompt 17 — Restaurant dashboard: menu, tables, staff
- [ ] Prompt 18 — Tenant public site (customer QR ordering)
- [ ] Prompt 19 — Waiter app, Kitchen Display & live order board

## Phase D — Hardening & deployment
- [ ] Prompt 20 — Testing, security & performance pass
- [ ] Prompt 21 — Deployment to Hostinger VPS with load balancing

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
  RENZA.md: Tailwind v4 decision recorded.
- How to test: `npm install` → `npm run typecheck` → `npm run lint` → `npm run dev`, then open
  http://localhost:4000/api/v1/health (expect `{"success":true,"data":"ok"}`) and http://localhost:3000 (Next default page).
  `npm run build` also builds all three packages.
- Notes / follow-ups: `npm run dev` builds shared once, then runs shared (tsup --watch), api and web via concurrently.
  Local `.env` files were copied from `.env.example` (git-ignored). `npm audit` reports high-severity advisories in esbuild
  (build tooling via tsup/tsx) and postcss (via Next) — not yet assessed; review in Prompt 20. Work is on branch
  `phase-a-foundation`; `main` has only the spec docs.

## Open Questions / Blockers
<!-- Claude Code writes anything it needs from you here instead of guessing. -->

### Needed from you (accounts / keys) — not blocking until the prompt shown
- [ ] **Neon**: create project + database `renza`, paste pooled `DATABASE_URL` and direct `DIRECT_DATABASE_URL` into `apps/api/.env` *(before Prompt 3)*.
- [ ] **Seed super admin** email + password for `SEED_SUPERADMIN_EMAIL/PASSWORD` in `apps/api/.env` *(before Prompt 3)*.
- [ ] **Domain `renza.in`**: confirm you own it and which DNS provider. Wildcard SSL via certbot needs **Cloudflare** DNS + an API token *(before Prompt 21)*.
- [ ] **Hostinger VPS** plan choice (Setup A / B / C from Part 10) + SSH access *(before Prompt 21)*.
- [ ] **GitHub repo** URL for the Actions deploy workflow + deploy SSH key as a repo secret *(before Prompt 21)*.
- [ ] **Landing page content**: real pricing for Starter/Growth/Pro (placeholders until then), contact email/phone, social links *(Prompt 13 uses placeholders)*.

### Spec gaps / contradictions — please confirm (proposed answer in *italics*)
1. **Schema fields referenced by prompts but missing in Part 6** (CLAUDE.md says don't change schema without asking). *Proposed additions in Prompt 3:*
   - `Restaurant.deletedAt DateTime?` (Prompt 6 soft delete).
   - `User.deletedAt DateTime?` (Prompt 5 soft delete) and `User.mustChangePassword Boolean @default(true)` (Prompt 14).
   - `Lead` ↔ `Restaurant` relation via `Restaurant.leadId`, and `Lead.assignedTo` relation to `User`.
   - `TableSession.restaurantId` (Rule 6: every restaurant-scoped query filters by `restaurantId`; sessions currently can only be scoped through `Table`).
   - `Order.waiter` relation to `User`, `OrderItem.dish` relation, `@@unique([restaurantId, orderNumber, <IST day>])` — needs an `orderDate` (IST date) column to make the daily counter safe.
   - `@@index([status])` on Restaurant; `@@index([assignedToId, status])` on Lead.
2. **Tailwind version**: Part 2 says "pick one in Prompt 11" (should read Prompt 12), but Prompt 1 already installs Tailwind. *Decision taken in Prompt 1: Tailwind **v4** (Next.js 15 default); RENZA.md updated.*
3. **Next.js version**: latest create-next-app is now past 15. *Pinned to Next.js 15 per the locked stack.*
4. **Git branching (Rule 26)**: *`main` holds only the spec docs; Phase A work happens on branch `phase-a-foundation` and merges after the Phase A DoD.*
5. **Admin in restaurant flows**: Part 5 says Super Admin/Admin cannot take orders or update item status, but `requireRestaurantRole` lets them pass. *Assumption: they pass the role guard but `requirePermission` still blocks those actions.*
6. **Sales Exec "view restaurants they onboarded"** (Part 1) has no row in the permission matrix and no `onboardedBy` link except via `Lead.assignedToId → Restaurant.leadId`. *Assumption: derived through the converted lead.*
7. **Uploads location vs PM2 cluster / multi-VPS (Setup C)**: `/uploads` on local disk won't be shared between two app VPS. *Fine for Setup A/B; Setup C needs S3/R2 or a shared volume — decide before Prompt 21.*
