# CLAUDE.md — Quboor

Read this fully before making changes. It is the shared source of truth for both engineers and both AI agents.

> **Corrected to match the actual repo.** The original plan assumed Next.js. The repo is a pnpm monorepo
> (Vite + React SPA, Express API, Drizzle/Postgres, OpenAPI contract). Product rules, the demo path and the
> waves are unchanged. Stack, naming, paths and commands below describe what is really in the repo.
> Last reviewed: Thu night, Wave 1.

## What Quboor is

One page per person who has passed away, shared as one link.

- **Funeral mode (days 0–3):** janazah time, location + map link, family message, expenses link (LaunchGood).
- **Memorial mode (after):** photo, causes to give to in their name, "Make dua for them" button, public dua counter.
- **Nearby (graveside):** at a cemetery, see who is buried close by and be nudged to make dua for someone; the family is notified.
- **WhatsApp share card:** an auto-generated image (with QR + short link) replacing the manual screenshot people share today.

Pitch in one line: *Quboor turns a janazah announcement into a lasting memorial: one link for the funeral, the fundraiser, and the prayers that follow.*

Context: hackathon, deadline **Sunday**. Two engineers. We have about four days. Optimise for a flawless **4-minute demo**, not completeness.

## The tight-window rules

1. **The demo path is the product.** Anything not on the 4-minute path (see below) is optional until the path runs end to end on the deployed app.
2. **Required setup fields are only:** name, janazah date and time, location. Everything else is optional and can wait until after the page is shared.
3. **Sign-in comes last.** Phone number + 6-digit code, asked only when the creator taps Share or Submit. Demo uses a fixed test code (`123456`) so it never depends on SMS.
4. **Fake what you can.** Moderation auto-approves (`AUTO_APPROVE=true`), giving is a link-out, cemetery data is seeded, notifications are in-app.
5. **Hard gates:** Thu night skeleton works; Fri night full path runs on two phones; **Sat night feature freeze**, path runs 3× in a row, backup video recorded; Sunday = bug fixes, rehearsal, slides, submit with a buffer.
6. If something is not done by its gate, cut it (cut order below). Do not extend the gate.

## Tone and product principles

- Calm, respectful, quiet. This is about the dead and their families. No gamification, points, streaks or guilt.
- "Pray for them. Give in their name." Offer, never push.
- No sign-in to visit, browse or make dua. Sign-in is for creators and managers only.
- Photo is optional; a page must look complete without one.
- Mobile-first (graveside use). Web and mobile share the same screens.
- Never handle money. Giving is link-out to LaunchGood or charities only.
- Be honest in UI copy and slides about what is seeded/demo data.

## Stack (what the repo actually uses)

- **Monorepo:** pnpm workspaces, Node 24, TypeScript 5.9.
- **Web:** `artifacts/quboor`, Vite + React 18 SPA, wouter routing, TanStack Query, Tailwind, shadcn/ui, framer-motion.
- **API:** `artifacts/api-server`, Express 5, pino, esbuild bundle. Mounted at `/api`.
- **DB:** Postgres via Drizzle ORM. Schema in `lib/db/src/schema/`. Push with `pnpm --filter @workspace/db run push`.
- **Contract:** `lib/api-spec/openapi.yaml` is the source of truth for the API. Orval generates the Zod validators
  (`lib/api-zod`) and the React Query client (`lib/api-client-react`). Run `pnpm --filter @workspace/api-spec run codegen`
  after changing the spec.
  - `lib/api-client-react/src/manual.ts` holds hand-written hooks for endpoints added before codegen was re-run
    (`useRequestCode`, `useVerifyCode`, `useSwitchMemorialMode`, `trackEvent`). Once codegen has been re-run, delete that file and its export in `index.ts`.
- **Photos:** Replit object storage via signed upload URLs (`/api/storage/*`).
- **Auth:** phone + one-time code for creators/managers. Test mode with fixed code; real SMS (Twilio Verify / Firebase Auth) is roadmap. Sessions are signed cookies.
- **Link previews:** `GET /api/og/memorial/:id` serves per-page Open Graph tags (an SPA cannot do this itself) and forwards humans to the page.
- **Not yet built:** Google Places cemetery search, server-side share-card image + QR. Both still use the original plan (satori/`@vercel/og`-style image generation inside the Express API; Places proxied server-side).
- Deploy from `main` only.

### Environment variables

| Var | Purpose | Demo value |
|---|---|---|
| `DATABASE_URL` | Postgres | (provisioned) |
| `SESSION_SECRET` | Signs session cookies. **Set it**, or everyone is signed out on each restart | any long random string |
| `AUTO_APPROVE` | `true` publishes on Share, skipping review | `true` |
| `AUTH_TEST_CODE` | Fixed sign-in code | `123456` (default) |
| `REVIEWER_ACCESS_CODE` | Moderator sign-in code. No default in production | any |
| `PUBLIC_BASE_URL` | Public origin for share links / OG tags | the deployed URL |
| `EVENT_HASH_SALT` | Salt for hashed device ids in `events` | any |
| `ALLOW_SEED_RESET` | Needed to run the reset seed in production | only when intended |

## Naming: plan vs. repo

The repo predates this plan. Use the **repo** names in code; the plan names below stay valid in conversation.

| Plan (this file / pitch) | Repo |
|---|---|
| status `live` | status `published` |
| `name` | `fullName` |
| `gender` (dua wording) | `pronoun` (`male` / `female`) |
| `dateOfBirth`, `dateOfPassing` | `birthDate`, `passingDate` (+ `birthYear`, `passingYear`) |
| `deviceHash` (on Dua) | `deviceId` (on `dua_logs`); `deviceHash` is only used in `events`, salted |
| `day` | `duaDate` |
| `Dua` | `dua_logs` table |
| `Cause` table | `causes` JSON column on the memorial (max 3, validated) |
| Public lookup by `:slug` | by numeric `:id`. Slugs exist but are not used for routing yet |
| `/lib/...` and `/app/...` paths | see "Repo ownership" |

## Design tokens

- Deep green `#1F3A36` (primary action, headers)
- Sand `#EDE6D9` (backgrounds), lighter sand `#F6F3EC`
- Gold `#E8D3A2` with darker gold text `#6B5320` (key moments)
- Card white `#FDFCF7`; muted sage text `#5C7A6E`
- Headings: serif (EB Garamond or similar). Body: rounded sans (Nunito or similar).
- Primary button: pill, deep green, light text. Rounded cards, thin sage borders.

Define these once as Tailwind theme tokens (CSS variables in `artifacts/quboor/src/index.css`). Do not hard-code colours in components.

**Status:** the repo currently uses a navy primary with an amber accent and Cormorant Garamond / Figtree. Re-pointing the CSS variables to the palette above is a shared-file change (announce first); it should not require touching components.

## Data model (frozen after Wave 0; changes need both engineers' agreement)

Defined in `lib/db/src/schema/`. Fields below use the plan's vocabulary; see the naming table.

- **Memorial** (`memorials`): id, slug, name, dateOfBirth?, dateOfPassing?, photoUrl?, tribute?, gender? (for dua wording), mode (`funeral` | `memorial`), status (`draft` | `pending` | `published` | `changes_requested`), janazahAt, janazahTimezone, janazahLocationName, janazahMapUrl, extraJanazahNotes?, familyMessage?, expensesUrl?, expensesTarget?, expensesRaised? (self-reported/demo), nearbyOptIn (default false), cemeteryId?, burialSection?, burialRow?, burialPlot?, hiddenFromSearch (default true; set false for memorial-mode pages), createdAt, updatedAt, updatedBy. Photo framing: photoCropX/Y, photoZoom. Counter: duaCount.
- **Cemetery** (`cemeteries`): id, googlePlaceId?, name, address?, lat, lng, isDemoData
- **Cause**: name, url, max 3 per memorial (JSON on the memorial)
- **Dua** (`dua_logs`): id, memorialId, deviceId, duaDate, source (`page` | `nearby`), createdAt. Unique on (memorialId, deviceId, duaDate).
- **Notification** (`notifications`): id, memorialId, type (`dua_summary` | `dua_live`), count, periodStart, periodEnd, readAt
- **User** (`users`): id, phone, name, createdAt (phone is private; never shown publicly)
- **MemorialManager** (`memorial_managers`): memorialId, userId, role (`owner` | `manager`)
- **ManagerInvite** (`manager_invites`): id, memorialId, token, createdBy, acceptedBy?, createdAt
- **ReviewNote**: not a table. The latest note lives in `memorials.reviewNote`. Add a table only if history is needed.
- **Event** (`events`): id, name, memorialId?, deviceHash?, source?, createdAt

Legacy: `memorials.creatorEmail` is nullable and never returned by the API (kept only so old rows survive the migration).

## API contract (frozen after Wave 0)

The contract lives in `lib/api-spec/openapi.yaml`. Legend: ✅ built · 🟡 partly · ⬜ not built.

- Auth: ✅ `POST /api/auth/request-code`, ✅ `POST /api/auth/verify-code` (claims drafts started on this device), ✅ `GET /api/session`, ✅ `DELETE /api/session`
- Memorials: ✅ `POST /api/memorials` (create draft, **no auth needed**; tied to the device by a signed cookie until claimed), ✅ `PATCH /api/memorials/:id` (managers only), ✅ `POST /api/memorials/:id/submit` (signed-in manager; honours `AUTO_APPROVE`), ✅ `POST /api/memorials/:id/switch-mode` (owner only), ✅ `DELETE /api/memorials/:id` (owner only)
- Public: ✅ `GET /api/memorials?search=` (published, not hidden from search), ✅ `GET /api/memorials/random` (weighted to fewer duas), ✅ `GET /api/memorials/:id` (unpublished pages visible only to managers/reviewers)
- Dua: ✅ `POST /api/memorials/:id/dua` (body: deviceId, source) → returns new count; one per device/page/day; rate limited; live pages only. ✅ `GET /api/memorials/:id/dua-status/:deviceId`
- Nearby: ⬜ `GET /api/nearby?cemeteryId=&section=&plot=` (opt-in memorials only; tiers: same cemetery → same section → adjacent plot)
- Cemeteries: ⬜ `GET /api/cemeteries/search?q=` (proxy to Google Places; never expose the key to the client)
- Managers: ⬜ `POST /api/memorials/:id/invites`, ⬜ `POST /api/invites/:token/accept`
- Notifications: ⬜ `GET /api/notifications` (table exists; creating rows on dua is not wired yet)
- Share card: ⬜ `GET /api/memorials/:id/share-card.png` (name, photo, janazah details, QR + short link). 🟡 `GET /api/og/memorial/:id` is built: the share URL, with per-page link-preview tags. The QR/short link should point at it.
- Creator: ✅ `GET /api/creator/memorials`, ✅ `GET /api/creator/summary`
- Moderation (mock UI): 🟡 built as `GET /api/moderation/memorials`, `POST /api/moderation/memorials/:id/review` (approve | request_changes), behind a reviewer access code
- Metrics: ✅ `POST /api/events` (client events, allow-listed); server routes log their own events. ⬜ `GET /api/metrics`

## Business rules

- **Dua counter:** one dua per device, per page, per day. `deviceId` is an anonymous per-device id from localStorage; never personal data. The endpoint is rate limited (per IP and per device). Hashed (salted) before it reaches `events`.
- **Dua flow:** tap button → read dua (Arabic, transliteration, meaning, worded for him/her) → tap "Ameen" → counter +1 → family notified. After Ameen, show a gentle "You can also give in their name" with the page's causes.
- **Notifications:** daily/weekly summary by default; live in-app updates in Funeral mode. Sent to all managers.
- **Nearby:** only lists memorials with `nearbyOptIn = true`. "I'm at the cemetery" is a toggle in the demo (real GPS vs. cemetery lat/lng is a nice-to-have). Demo graves are **seeded** and labelled as demo data.
- **Funeral → Memorial:** manual switch by the owner for the demo (later: automatic after day 3). The expenses block becomes the causes block. Same link. Switching to memorial makes the page discoverable (`hiddenFromSearch = false`).
- **Managers:** owner invites by link; invitee verifies phone and becomes manager. Managers edit janazah details, post updates, generate the share card. Only the owner switches mode, deletes the page, or removes managers. Last-write-wins is fine.
- **Access control (server-enforced):** only the page's managers can edit, submit or see an unpublished page. Reviewers can see pending pages. Everyone else gets a 404 for unpublished pages. Never rely on the UI hiding a button.
- **Moderation:** demo auto-approves. Funeral pages are intended to have a fast-track review (target: under 2 hours). With `AUTO_APPROVE` off, a live page returns to review only if its photo or any link changes.
- **Links:** every external link (causes, map, expenses) must be `http(s)`; the API rejects anything else. Causes: max 3, each with name + URL, links open in a new tab (`rel="noopener noreferrer"`).
- **Share card:** the live page is the source of truth; the image is the front door. Set Open Graph tags on every public page so link previews show name, photo, janazah time. Share the `/api/og/memorial/:id` URL, not the SPA URL.
- **One standard dua** for the MVP; "random" is weighted towards pages with fewer duas.
- **Privacy:** burial place is only returned publicly if the family opts in to Nearby. Funeral pages are hidden from search engines and from browse/search by default. Phone numbers are never returned by any endpoint except to their own owner.

## Traction metrics (log from day one)

North star: **unique devices making dua per memorial page per week.**

Log these events server-side (table `events`, helper `artifacts/api-server/src/lib/events.ts`): `page_started`, `page_created`, `share_tapped`, `page_viewed`, `mode_switched`, `dua_started`, `dua_completed`, `nearby_opened`, `cause_clicked`, `expenses_clicked`, `invite_sent`, `invite_accepted`, `notification_read`.

Currently logged by the server: `page_started`, `share_tapped`, `page_created`, `mode_switched`, `dua_completed`. The rest are accepted from the client via `trackEvent(...)` but **no screen calls it yet**, so wire these as each screen is built: `page_viewed`, `dua_started`, `cause_clicked`, `expenses_clicked`, then `nearby_opened`, `notification_read`, `invite_*` with their features.

Metrics derived from them (proposed hackathon targets in brackets):
- Pages published [8+: 5 seeded, 3+ real test pages]
- Time to first share, median seconds from `page_started` to `share_tapped` [< 120]
- Share rate [70%+]
- Visits per page, unique devices [10+ on the demo page]
- Dua completion, `dua_completed` / `dua_started` [80%+]
- Duas made, unique device-page-day [50+ in testing]
- Nearby share of duas (source = nearby)
- Giving click-through, `cause_clicked` + `expenses_clicked` / duas (clicks only; donations cannot be verified)
- Funeral → memorial conversion
- Notification read rate
- Invite acceptance rate
- Median time to approve (when moderation is real)

Keep it simple: one `/admin/metrics` page or a few SQL queries. No third-party analytics.

## Repo ownership (avoid conflicts)

- **Engineer A (family side):** `artifacts/quboor/src/pages/create.tsx`, `my-memorials.tsx`, `components/sign-in-panel.tsx`; API `routes/auth.ts`, `routes/og.ts`, share-card route (when added), manager invites, funeral/memorial switch
- **Engineer B (visitor side):** `artifacts/quboor/src/pages/home.tsx`, `memorial.tsx`, `components/dua-overlay.tsx`, `memorial-view.tsx`, Nearby page (when added), notifications feed; API `lib/events.ts`, metrics route
- **Shared (one person at a time, announce first):** `lib/db/src/schema/*`, `lib/api-spec/openapi.yaml` (and regenerated `lib/api-zod`, `lib/api-client-react`), `artifacts/api-server/src/lib/seed.ts`, `artifacts/quboor/src/index.css` (tokens), `App.tsx`, this file

The schema and the OpenAPI spec are the point of contact between the two engineers: change them first, in one small PR, then build against them.

Do not edit files outside your area without asking the other engineer.

## Working rules for agents

- Work on a short-lived branch; small PRs; rebase on `main` at least twice a day.
- Do not add dependencies without asking the human first.
- Do not change the schema, API contract or design tokens unless the human says it has been agreed.
- Contract workflow: edit `openapi.yaml` → run codegen → implement the route → use the generated hook. Never call `fetch` for an API route by hand (except via `manual.ts` until codegen is re-run).
- Keep components small and mobile-first. Test at ~390px width first.
- Seed data lives in `artifacts/api-server/src/lib/seed.ts` and is re-runnable in one command: **`pnpm run seed`** (wipes all tables and re-seeds the known demo state; refuses to run in production without `ALLOW_SEED_RESET=true`).
- No real personal data anywhere. All names, photos and graves in seed data are fictional.
- Handle empty, loading and error states. The demo must never show a blank screen.
- Arabic and right-to-left text must render correctly (test long names too).
- After any merge to `main`, check the demo path on the deployed URL.
- Typecheck before merging: `pnpm run typecheck`.

## The 4-minute demo path (anything not on this path is optional)

| Time | Beat | Driver | Must work |
|---|---|---|---|
| 0:00–0:30 | Problem: WhatsApp janazah screenshot, fundraiser link sent separately | either | Screenshot slide |
| 0:30–1:30 | Family starts a page with no sign-in; signs in with phone + test code at Share; share card with QR goes to WhatsApp | A | Create, phone auth, share card |
| 1:30–2:00 | Second phone scans QR → funeral page; family switches to memorial; same link now shows memorial | A + B | Funeral page, mode switch, same link |
| 2:00–3:15 | At the cemetery: Nearby → Pray for someone nearby → Ameen → counter up → notification lands on family phone | B | Nearby, dua loop, notification |
| 3:15–3:45 | After Ameen: "Give in their name" → LaunchGood link opens | A | Giving prompt, link-out |
| 3:45–4:00 | Trust (one sentence), roadmap (one sentence), one-liner | either | Two slides |

Demo rules: two real devices on the deployed URL; one-command seed reset; recorded backup video of the exact run; say once that the cemetery data is seeded; do not show moderation, invites, search, random or the dashboard (managers get one spoken line). The notification landing on the family phone is the emotional peak.

## Waves

- **Wave 0 (Wed):** repo, stack, schema, tokens, seed, deploy (public), this file. Event logging helper.
- **Wave 1 (Thu):** walking skeleton: create → view → dua → counter. *Gate: one memorial from creation to first dua on the deployed app.*
- **Wave 2 (Fri):** share card + Open Graph, phone auth, funeral/memorial switch, Nearby. *Gate: full 4-minute path runs on two phones.*
- **Wave 3 (Sat):** causes + giving prompt, notifications feed, burial place (Google Places), manager invites, mobile polish, optional moderator mock, metrics page. *Gate (freeze): path runs 3× in a row, backup video recorded.*
- **Wave 4 (Sun):** bug fixes only, rehearse 3×, slides (pitch, trust, roadmap), submit with a buffer.

**Cut order if behind:** moderator mock → metrics page (keep event logging) → manager invites → notification polish → causes block.
**Never cut:** share card, funeral/memorial switch, dua loop, Nearby, phone sign-in at Share.

## Where we are (update at each gate)

Thu night, Wave 1.

| Item | Status |
|---|---|
| Create → view → dua → counter (Wave 1 gate) | 🟡 code is in place; **not yet run end to end on the deployed app**. Do that after `db push` |
| Dua loop (Arabic, Ameen, counter, one per device/day) | ✅ |
| Access control on edit / delete / submit / drafts | ✅ server-enforced (new) |
| Phone sign-in at Share (`123456`) | ✅ API + UI (new). Untested against a real database |
| Anonymous drafts claimed at sign-in | ✅ (new) |
| `AUTO_APPROVE` | ✅ (new) |
| One-command seed reset (`pnpm run seed`) | ✅ (new) |
| Schema: funeral fields, cemeteries, managers, invites, notifications, events | ✅ tables exist. Run `pnpm --filter @workspace/db run push` |
| Open Graph / share URL | 🟡 `/api/og/memorial/:id` built; QR and image not built |
| Funeral-mode create UI (janazah time, location, map link) | ⬜ fields exist in schema and API, no UI |
| Funeral page view + mode switch UI | 🟡 API built, no UI |
| Share card image + QR | ⬜ |
| Nearby | ⬜ (data model + seeded demo graves ready) |
| Notifications feed (family-phone moment) | ⬜ |
| Giving prompt after Ameen | ⬜ confirm; causes are stored and shown |
| Manager invites | ⬜ |
| Design tokens match the palette above | ⬜ |

### Known gaps and risks

- Test-mode auth means anyone can sign in as any phone number. Acceptable for the seeded demo only; never launch with it.
- Rate limiting and device ids are in-memory/client-side: fine for one instance and a demo, not for scale or a determined attacker.
- Seeded pages have no manager, so nobody can edit them (intentional for the demo). Use `pnpm run seed` to restore them.
- Existing databases need `pnpm --filter @workspace/db run push`; the old `creator_email NOT NULL` becomes nullable and `creator_name` gets a default.

## Out of scope for the MVP

In-app payments, real SMS delivery, real plot-level burial data, cemetery or funeral-home partnerships, in-app logistics, full roles/permissions for managers, reporting and takedown tooling (a mailto link is enough), multiple share-card templates, push notifications, translations beyond English + Arabic dua text.
