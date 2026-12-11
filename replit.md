# Quboor

> **Source of truth: `CLAUDE.md`** (plan, demo path, data model, API status, priorities). Read it first; if this file disagrees, CLAUDE.md wins.

Quboor helps Muslim families create and share memorial pages, including Janazah details and supported causes.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server using the workflow-provided `PORT`
- `pnpm run typecheck` — full typecheck across all packages
- `PORT=23554 BASE_PATH=/ pnpm --filter @workspace/quboor run build` — build the web app for its current root preview path
- `pnpm --filter @workspace/api-server run build` — build the API server
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm run seed` — wipe and reseed the demo state (refuses in production without `ALLOW_SEED_RESET=true`)
- Required secrets: `DATABASE_URL`, `SESSION_SECRET`
- Optional LaunchGood API secrets: `LAUNCHGOOD_CLIENT_ID`, `LAUNCHGOOD_CLIENT_SECRET` for an app with the `campaigns:read` scope

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (ESM bundle, `dist/*.mjs`)

## Where things live

- `artifacts/quboor` — React/Vite creator and public memorial experience
- `artifacts/api-server` — Express API, creator sessions, memorial routes, and LaunchGood proxy
- `lib/db` — Drizzle schema and database access
- `lib/api-spec/openapi.yaml` — API source of truth; regenerate client hooks and validation after edits
- `artifacts/quboor/src/index.css` — shared app theme tokens

## Architecture decisions

- New memorial drafts start in Funeral mode; existing pages remain memorials, and owners can switch Funeral to Memorial one way.
- Janazah date and time preserve the family's wall-clock input because the flow does not collect an event timezone.
- LaunchGood search and public story requests run server-side with `campaigns:read`; Quboor stores links and never processes donations. Public story text may be unavailable, so keep the direct campaign link visible.
- Creator phone sign-in uses a signed session and keyed digest; raw phone numbers do not enter memorial records.

## Product

- Creators collect Janazah details up front, create shareable memorial pages, and add up to three supported causes.
- Cause selection is optional: creators can use suggested topics, search directly, or add causes later from My Memorials.
- Public pages support visitor duas, QR sharing, and external LaunchGood campaign links.
- Review and moderation are demo talking points, not functional publishing gates.

## User preferences

- Keep sign-in at the end of the creator flow and make it easy.
- Do not use a randomized landing-page experience.
- Help creators who are unsure what to search with a few guided cause prompts.
- Mention the review process for the demo, but do not build it as a functional gate.

## Gotchas

- Keep LaunchGood credentials and OAuth tokens on the API server; manual cause links remain available if search is unavailable.
- Push database schema changes only to the development database unless explicitly asked otherwise.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
