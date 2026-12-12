# CLAUDE.md — Instructions for Claude Code

## Source of truth
- **SCANZAA.md** holds the full spec: stack, rules, architecture, roles, schema, APIs, design system and the build prompts (Part 9).
- **PROGRESS.md** tracks which prompt is next.
- Read both at the start of every session before doing anything.

## How to work
1. Open PROGRESS.md and find the **first unchecked prompt**.
2. Open SCANZAA.md → Part 9 and read that prompt's full text. Build **only that prompt**.
3. Follow every rule in SCANZAA.md Part 3 (TypeScript strict, tenant isolation by `restaurantId`, ActivityLog on mutations,
   shared `<Button>` with shine, toasts via `lib/toast.ts`, responsive, reduced motion, etc.).
4. When finished:
   - Run `npm run typecheck` and `npm run lint` (and `npm test` once tests exist). Fix all errors.
   - Make sure the app starts (`npm run dev`).
   - In PROGRESS.md: tick the prompt `[x]`, update "Current prompt" and "Last updated", and append a Session Log entry
     (files changed, how to test, notes).
   - Commit with a conventional message, e.g. `feat(api): prompt 4 auth & rbac`.
   - Reply with a short summary + exact steps for me to test it.
5. **STOP and wait.** Do not start the next prompt until I say **"next"**.

## Never
- Never build more than one prompt per turn, or "get ahead" on later prompts.
- Never change the tech stack or the Prisma schema's existing fields without asking.
- Never hardcode secrets; use `.env` and keep `.env.example` updated.
- Never rewrite working code from earlier prompts unless the current prompt requires it.
- Never invent testimonials, customer stats or reviews on the landing page.

## When unsure
- If SCANZAA.md is unclear, contradicts itself, or something needs my action (accounts, API keys, DNS),
  write it under "Open Questions / Blockers" in PROGRESS.md, tell me, and stop instead of guessing.
- If a decision changes, update SCANZAA.md in the same commit.

## Commands I'll use
- **"start"** → begin the first unchecked prompt.
- **"next"** → begin the next unchecked prompt.
- **"status"** → summarize PROGRESS.md (done / next / blockers). Don't write code.
- **"fix: <problem>"** → fix only that problem in the current prompt's scope, then stop.
