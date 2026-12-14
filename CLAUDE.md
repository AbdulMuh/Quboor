# CLAUDE.md — Quboor

Read this fully before making changes. It is the shared source of truth for both engineers and every AI agent
(Claude Code and the Replit Agent). `replit.md` and `replit-handoff.md` point here; if they disagree, this file wins.

> **Wave 2 rewrite (Fri 11 Dec).** Two lines of work existed with no shared git history: the Replit line (`annas-v1`)
> and a Claude Code line (`claude-wave1`). **`wave2` is built on `annas-v1`** (further along the demo path) with the
> demo-critical backend from `claude-wave1` ported in (Nearby schema, notifications/events tables, event logging, rate
> limits, seed reset). Not ported on purpose: users/managers/invites tables, moderation queue, anonymous server drafts.
> `claude-wave1` stays on GitHub as a reference; do not merge it.
> **`wave2` is being merged into `main` (PR `wave2` → `main`).** After that, `main` is the base again: short branches off
> `main`, small PRs. `annas-v1` and `claude-wave1` are reference only. (`main`'s old history is recorded as merged; its
> code is fully superseded by `wave2`.)

## What Quboor is

One page per person who has passed away, shared as one link.

- **Funeral mode (days 0–3):** janazah time, location + Directions. (The family map link and extra notes fields were
  removed from Create and the page; the `janazahMapUrl`/`extraJanazahNotes` columns stay in the schema, unused.)
- **Memorial mode (after):** photo, causes to give to in their name (LaunchGood campaigns), "Make dua for them". No public dua count.
- **Burial fund (both modes, optional):** one fundraiser for the funeral/burial costs, shown as its own card above "Make dua".
- **Nearby (graveside):** at a cemetery, see who is buried close by and be nudged to make dua for someone; the family is notified.
- **Share card:** an auto-generated image with a QR code, replacing the manual screenshot people share on WhatsApp today.

Pitch in one line: *Quboor turns a janazah announcement into a lasting memorial: one link for the funeral, the causes, and the prayers that follow.*

Context: hackathon, deadline **Sunday**. Two engineers. Optimise for a flawless **4-minute demo**, not completeness.

## The tight-window rules

1. **The demo path is the product.** Anything not on the 4-minute path (below) is optional until the path runs end to end on the deployed app.
2. **Required setup fields are only:** name and janazah location. Janazah date/time is optional (families often publish
   before it is set; the page says "Time to be confirmed"). Everything else is optional.
3. **Sign-in comes last.** The draft lives in the browser (localStorage) until the creator taps Publish; then phone + 6-digit code. Demo code is fixed (`123456`) so it never depends on SMS.
4. **Fake what you can.** No review gate (pages publish immediately), cemetery data is seeded, notifications are in-app, giving is a link-out.
5. **Hard gates:** Fri night full path runs on two phones; **Sat night feature freeze**, path runs 3× in a row, backup video recorded; Sunday = bug fixes, rehearsal, slides, submit with a buffer.
6. If something is not done by its gate, cut it (cut order below). Do not extend the gate.

## Tone and product principles

- Calm, respectful, quiet. This is about the dead and their families. No gamification, points, streaks or guilt.
- **Somber, not social.** No public numbers: no dua counts, no "N memorials" stats, no leaderboards or "most prayed for".
  A dua is between the visitor and Allah; only the family hears that someone prayed (in-app notification).
- **No browsing strangers' memorials.** A page is reached by its link, its QR code, or Nearby at the graveside, never by
  scrolling a public directory. The home page explains Quboor and starts a page; it does not list memorials.
- "Pray for them. Give in their name." Offer, never push.
- No sign-in to visit a page or make dua. Sign-in is for creators only.
- Photo is optional; a page must look complete without one.
- Mobile-first (graveside use). Test at ~390px width first.
- Never handle money. Giving is a link-out to LaunchGood; Quboor stores campaign links only.
- Be honest in UI copy and slides about what is seeded/demo data.
- **Review/moderation is a talking point only** ("in production, every page is read by a person"). Do not build a functional review gate, and do not claim in the UI that a person reviewed the page.

## LaunchGood integration (keep it, show it)

Searching real, active LaunchGood campaigns while creating a page is a deliberate demo highlight: it uses one of the
hackathon's available tools. Treat it as on the demo path.

- Server-side only: `artifacts/api-server/src/lib/launchgood.ts` gets a `campaigns:read` client-credentials token (cached) and calls the LaunchGood REST API. Credentials and tokens never reach the browser.
- `GET /api/launchgood/campaigns?q=` (search active campaigns), `GET /api/launchgood/campaigns/:id` (details).
- UI: `components/launchgood-campaign-search.tsx`, with guided topic prompts, add-to-causes, and the picker closing after an add.
- Each result row shows a flag + location (or the country name), the organiser ("by …") and a "Zakat eligible" tag, from fields
  LaunchGood's search already returns (`location`, `creatorName`, `zakatEligible`). Expanding a row calls the details endpoint
  for the campaign's **tagline** (search results never include it; ~95% of campaigns have one).
- Known limit: `description` (the full story) is `null` for every campaign we've sampled, and the MCP `get_campaign_content`
  tool rejects our token (401). **Parked:** the row links to the campaign on LaunchGood for the story. Do not scrape LaunchGood pages or expose tokens to work around it.
- We deliberately don't show "% funded" or "days left": keep the tone calm.
- If credentials are missing, search fails gracefully and manual cause links still work.
- Docs: <https://developers.launchgood.com/llms-full.txt>.

## Stack (what the repo actually uses)

- **Monorepo:** pnpm workspaces, Node 24, TypeScript 5.9. Developed and deployed on Replit.
- **Web:** `artifacts/quboor`, Vite + React SPA, wouter routing, TanStack Query, Tailwind, shadcn/ui, framer-motion.
- **API:** `artifacts/api-server`, Express 5, pino, esbuild bundle (ESM, `dist/*.mjs`). Mounted at `/api`.
- **DB:** Postgres via Drizzle ORM. Schema in `lib/db/src/schema/`. Push with `pnpm --filter @workspace/db run push`.
- **Contract:** `lib/api-spec/openapi.yaml` is the source of truth. Orval generates Zod validators (`lib/api-zod`) and the React Query client (`lib/api-client-react`): `pnpm --filter @workspace/api-spec run codegen`.
- **Photos:** Replit object storage via signed upload URLs (`/api/storage/*`).
- **Auth:** phone + fixed demo code. Session = signed cookie holding an HMAC digest of the phone (`phone:<hex>`); the raw number is never stored.
- **Share card + previews:** `GET /api/share/:id` serves Open Graph tags and forwards humans to `/memorial/:id`. The card (name, photo, janazah details, QR) is built as SVG in `routes/share.ts`; `GET /api/share/:id/card.png` renders it server-side with `@resvg/resvg-js` (`lib/shareCardPng.ts`) and is what `og:image` and the share panel's download use. Fonts ship in `artifacts/api-server/assets/fonts` (EB Garamond, Nunito, Amiri; OFL) because the server has no system fonts. The photo is inlined (same-origin only, 3s timeout). PNGs are cached in memory per page + `updatedAt`.
- `artifacts/mockup-sandbox` is Replit's component preview sandbox: not part of the product; ignore it. `scripts/` holds the post-merge hook.
- Deploy from `main` only.

### Commands

| What | Command |
|---|---|
| Typecheck everything (do before merging) | `pnpm run typecheck` |
| Run the API (uses `PORT`) | `pnpm --filter @workspace/api-server run dev` |
| Build the web app | `PORT=5173 BASE_PATH=/ pnpm --filter @workspace/quboor run build` |
| Push schema (dev DB only) | `pnpm --filter @workspace/db run push` |
| **Reset to the demo state** (wipes all tables) | `pnpm run seed` |
| Regenerate client + validators | `pnpm --filter @workspace/api-spec run codegen` |
| **End-to-end tests** (do before opening a PR) | `pnpm run e2e` |

`push`, `start` and `seed` read the repo-root `.env` when present; a `DATABASE_URL` already in the shell always wins.
The API also seeds automatically on startup **if the memorials table is empty**.

### Environment variables

| Var | Purpose | Demo value |
|---|---|---|
| `DATABASE_URL` | Postgres | (provisioned) |
| `SESSION_SECRET` | **Required.** Signs cookies and the phone digest. The server throws without it; changing it orphans existing owners | long random string |
| `LAUNCHGOOD_CLIENT_ID`, `LAUNCHGOOD_CLIENT_SECRET` | LaunchGood app with `campaigns:read` | (Replit Secrets) |
| `PRIVATE_OBJECT_DIR`, `PUBLIC_OBJECT_SEARCH_PATHS` | Object storage for photos | (provisioned by Replit) |
| `EVENT_HASH_SALT` | Salt for hashed device ids in `events` | any |
| `ALLOW_SEED_RESET` | Needed for `pnpm run seed` when `NODE_ENV=production` | only when intended |
| `LOG_LEVEL` | pino level | `info` |
| `DEMO_FAMILY_PHONE` | Phone the demo "family phone" signs in with; the seed makes it the owner of Amina Al-Mansoor's page | `(555) 010-0001` (default) |

The demo code `123456` is hard-coded in `routes/auth.ts`. Public URLs are derived from the request host (`x-forwarded-host`), so no base-URL variable is needed.

### Running locally (macOS)

1. **Postgres:** Homebrew Postgres running locally (`brew services start postgresql@18`, or your version).
2. **`.env`** at the repo root: `DATABASE_URL`, `SESSION_SECRET`, `LAUNCHGOOD_CLIENT_ID`, `LAUNCHGOOD_CLIENT_SECRET`. Never commit it (it is git-ignored).
3. **Schema + demo data** (after schema changes, or for a clean demo state): `pnpm --filter @workspace/db run push`, then `pnpm run seed`.
4. **API** (terminal 1): `PORT=8080 pnpm --filter @workspace/api-server run dev`. Check: `curl localhost:8080/api/healthz` → `{"status":"ok"}`.
5. **Web** (terminal 2): `PORT=5173 BASE_PATH=/ pnpm --filter @workspace/quboor run dev`, open <http://localhost:5173>.
   Vite proxies `/api` to `localhost:$API_PORT` (default 8080), which **must match the API's `PORT`**. `ECONNREFUSED` in the Vite
   log means they don't match (or the API isn't running). Opening the API port in a browser shows a 404: that's expected.
6. **Phone testing:** `http://<your-Mac's-LAN-IP>:5173` (Vite listens on all interfaces). Sign in with any number + `123456`;
   the demo family phone is `(555) 010-0001`.

Caveats:
- **Never delete `node_modules` or do a clean `pnpm install` on macOS.** The lockfile's overrides strip the darwin binaries for
  rollup, lightningcss and tailwind oxide (Replit is Linux-only), so a fresh install can't build the web app. Typecheck still works.
- Photo uploads need Replit object storage: they fail locally. Pages without photos are fine.
- WhatsApp/link previews need a public URL: test them on the deployed app.

## End-to-end tests (Playwright)

The safety net for two people changing things at once. `e2e/` is its own workspace package. **CI is paused:**
`.github/workflows/e2e.yml` only runs when triggered by hand (its PR triggers are commented out until its GitHub failures
are fixed), so **run `pnpm run e2e` locally before opening a PR.**

- **Run:** `pnpm run e2e` (about 2 min). It starts its own API (port 8091) and web app (5191), so it doesn't clash with
  your dev servers, and uses its own database, **`<your DATABASE_URL db>_e2e`**, which it resets (schema push + seed) every run.
  Your dev data is never touched; the setup refuses to reset a database whose name lacks `e2e`.
- **One-time setup on a Mac:** `pnpm --filter @workspace/e2e run install-browsers`, and create the database once if your
  DB user can't: `psql -d postgres -c 'create database quboor_e2e owner quboor'`.
- **Debug:** `pnpm --filter @workspace/e2e run test:ui`, or open `e2e/test-results/*/trace.zip` with `pnpm --filter @workspace/e2e exec playwright show-trace <file>`.
  In CI, download the `playwright-report` artifact from the failed run.
- **Projects:** `android` (Pixel 7, Chromium) runs everything; `iphone` (WebKit) runs only tests tagged `@ios`.
- LaunchGood is **mocked** in the browser (`mockLaunchGood`); tests never call the real API. Sign-in is rate limited per IP,
  so each browser context gets its own fake client IP (`uniqueClientIp`).
- **What's covered:** create (signed out) → LaunchGood cause → sign in at Publish → share card; required fields; share
  card PNG size + OG tags; funeral page + Directions (Google/Apple); mode switch on the same link; server access control
  (stranger/anon get 404, no phone numbers returned); dua loop + give after Ameen; one dua per device/day; family bell gets
  a visitor's dua; notifications private; no public dua count; no sideways scrolling at 390px; burial fund (create via
  LaunchGood, both modes, http(s) only, removable) and the "Get updates" placeholder; owner edits a live page (from the
  page and My Memorials), required fields can't be blanked, visitors see no edit button; home page has no browse/counts,
  and its "Near you" placeholders (janazah Directions, cemetery note) and "Start a page" all work.
- **Placeholders (`test.fixme`):** Nearby.
- **When you change a flow, update its test in the same PR.** Target `data-testid`s, not text or CSS. New demo-path
  features get a test before the feature freeze.

## Naming: plan vs. repo

| Plan / pitch | Repo |
|---|---|
| status `live` | status `published` |
| `name` | `fullName` |
| `gender` (dua wording) | `pronoun` (`male` / `female`) |
| owner of a page | `memorials.creatorEmail` holds the owner's `phone:<digest>` (legacy column name; never returned) |
| `Dua` | `dua_logs` table |
| `Cause` | `causes` JSON column on the memorial (max 3) |
| public lookup by slug | by numeric `:id` (slugs exist, unused for routing) |

## Data model (changes need both engineers' agreement)

Defined in `lib/db/src/schema/`.

- **memorials:** id, slug, fullName, pronoun, mode (`funeral` | `memorial`, new drafts start `funeral`), birthYear/passingYear, birthDate/passingDate, **janazahAt (text, wall-clock `YYYY-MM-DDTHH:mm`, no timezone; never convert it)**, janazahLocationName, janazahMapUrl, extraJanazahNotes, relationship, tribute, photoUrl + photoCropX/Y + photoZoom, causes (JSON, max 3), **burialFundName/burialFundUrl** (optional fundraiser for funeral costs; URL must be http(s), checked by the server), status (`draft` | `published`; `pending`/`changes_requested` are legacy), reviewNote (legacy), creatorName, creatorEmail (= owner id), duaCount, createdAt/updatedAt/publishedAt. **Nearby:** nearbyOptIn (default false), cemeteryId, burialSection, burialRow, burialPlot.
- **dua_logs:** id, memorialId, deviceId, duaDate, source (`page` | `nearby`), createdAt. Unique on (memorialId, deviceId, duaDate).
- **cemeteries:** id, googlePlaceId?, name, address?, lat, lng, isDemoData.
- **notifications:** id, memorialId, type (`dua_live` | `dua_summary`), count, source (`page` | `nearby`, latest dua), periodStart, periodEnd (summaries: time of the latest dua), readAt, createdAt. One summary row per page per UTC day (partial unique index). Written by `lib/notifications.ts` on every counted dua.
- **events:** id, name, memorialId (not an FK), deviceHash (salted), source, createdAt.

Not in the model (cut for the hackathon): users, memorial managers, manager invites. One owner per page.

## API contract

Legend: ✅ built · 🟡 partly · ⬜ not built.

- Auth: ✅ `POST /api/auth/request-code`, ✅ `POST /api/auth/verify-code` (rate limited), ✅ `GET /api/session`, ✅ `DELETE /api/session`
- Memorials: ✅ `POST /api/memorials` (signed-in; called at Publish), ✅ `PATCH /api/memorials/:id` (owner), ✅ `POST /api/memorials/:id/submit` (owner; publishes immediately; needs name + janazah location; time optional), ✅ `POST /api/memorials/:id/switch-mode` (owner; one way, funeral → memorial), ✅ `DELETE /api/memorials/:id` (owner)
- Public: 🟡 `GET /api/memorials?search=` and `GET /api/memorials/stats` exist but **must not be used by the UI** (no public browse or counts; keep for Nearby/admin or remove), ✅ `GET /api/memorials/:id` (unpublished → 404 unless owner)
- Dua: ✅ `POST /api/memorials/:id/dua` (body: deviceId, source `page`|`nearby`; one per device/page/day; rate limited; published only), ✅ `GET /api/memorials/:id/dua-status/:deviceId`
- Creator: ✅ `GET /api/creator/memorials`, ✅ `GET /api/creator/summary`
- Sharing: ✅ `GET /api/share/:id` (OG tags + forward), ✅ `GET /api/share/:id/card.png` (link previews + download, ~50–200 KB), ✅ `GET /api/share/:id/card.svg` (in-app preview)
- LaunchGood: ✅ `GET /api/launchgood/campaigns?q=`, ✅ `GET /api/launchgood/campaigns/:id`
- Metrics: ✅ `POST /api/events` (client events, allow-listed); server routes log their own. ⬜ metrics page/queries
- Nearby: ⬜ `GET /api/nearby?cemeteryId=&section=&plot=` (opt-in only; tiers: same cemetery → same section → adjacent plot)
- Notifications: ✅ written on each counted dua, ✅ `GET /api/notifications` (owner's feed + unread count; signed-out → empty), ✅ `POST /api/notifications/read` (all or `ids`; logs `notification_read`)
- Cemeteries: ⬜ `GET /api/cemeteries/search?q=` (Google Places, server-side). Optional: demo uses the seeded cemetery.

## Business rules

- **Dua count (internal only):** one per device, per page, per day. `duaCount` is still stored and drives the family's notifications and our metrics, but is never shown publicly. `deviceId` is an anonymous localStorage id, never personal data; hashed (salted) before it reaches `events`.
- **Dua flow:** tap button → read dua (Arabic, transliteration, meaning, worded for him/her) → "Ameen" → family notified → gentle "You can also give in their name" with the page's causes.
- **Notifications:** in-app only (no push). **Live** row per dua for graveside duas (`source = nearby`) and for every dua in Funeral mode; otherwise one **daily summary** per page that counts up and turns unread again. The family's phone polls every 4 s (`NOTIFICATION_POLL_MS`): header bell with unread badge + a quiet toast on new activity (`components/notification-bell.tsx`), and a "Recent duas" list on My Memorials. Opening the bell marks all read.
- **Nearby:** only memorials with `nearbyOptIn = true`. "I'm at the cemetery" is a toggle/picker in the demo (no GPS needed). Seeded graves are labelled demo data.
- **Funeral → Memorial:** manual, owner only, one way, same link. Funeral details hide; causes show.
- **Access control (server-enforced):** only the owner edits, publishes, switches, deletes or sees an unpublished page. Everyone else gets 404. Never rely on the UI hiding a button.
- **Sharing (culturally central):** the **card image with its QR code** is what families forward on WhatsApp, not just a link. "Share card" (`components/share-panel.tsx`) attaches the PNG (`/api/share/:id/card.png`) through the Web Share API with the message and link as its caption; the PNG is fetched when the panel mounts because iOS only opens the share sheet directly from a tap. Where files can't be shared (desktop, or `http` during LAN testing), it saves the card and opens WhatsApp (`wa.me`) with the message. Funeral messages carry the janazah time and place. Keep the card the primary action.
- **Directions:** the janazah location shows a "Directions" button: Apple Maps on iPhone/iPad, Google Maps elsewhere (`directionsUrl()` in `lib/quboor.ts`, both https).
- **Editing a live page:** the owner sees "Edit page" on the page (`components/owner-edit-link.tsx`) and on My Memorials;
  both open `/create/:id`. For a published page every step is reachable, edits autosave straight to the live page, a
  save that would drop the name or janazah location is held back, and "Done" returns to the page. The server still
  enforces ownership on every PATCH.
- **Burial fund:** optional, offered as its own card in step 1 of Create ("Raising money for the janazah or burial?"): search LaunchGood
  (burial/funeral prompts) or paste any http(s) fundraiser link. Shown in **both** modes as a card above "Make dua"
  ("Contribute in his/her name", "Opens <host>"). Link-out only; clicks log `expenses_clicked` (source = page mode). Clearing the URL removes it.
- **Get updates (placeholder):** funeral pages show a quiet "Get updates" link under the janazah details that says honestly
  that update alerts are coming soon and the link always shows the latest details. No contact is collected. The real
  feature is on the roadmap (needs a messaging channel + privacy review).
- **Links:** every external link (causes, map) must be `http(s)`; open in a new tab with `rel="noopener noreferrer"`.
- **Privacy:** phone numbers are never stored or returned (digest only). Burial place is public only with Nearby opt-in. Pages are reachable by link/QR (and Nearby, if opted in) only; there is no public list.

## Traction metrics

North star: **unique devices making dua per memorial page per week.**

Helper: `artifacts/api-server/src/lib/events.ts` (`logEvent`, fire-and-forget). Logged by the server today:
`page_created`, `share_tapped` (on publish), `mode_switched`, `dua_completed` (with source).
Client events go through `POST /api/events` via `track()` in `artifacts/quboor/src/lib/track.ts` (fire-and-forget).
Wired: `page_started` (new create flow), `page_viewed` (public page), `cause_clicked` (memorial page cause links).
Not yet wired: `dua_started`, `nearby_opened`, `notification_read`.

Keep it simple: a few SQL queries or one `/admin/metrics` page. No third-party analytics.

## Repo ownership (avoid conflicts)

- **Engineer A (family side):** `pages/create.tsx`, `my-memorials.tsx`, `components/owner-edit-link.tsx`, `components/sign-in-panel.tsx`, `share-panel.tsx`, `mode-switch-control.tsx`, `launchgood-campaign-search.tsx`; API `routes/auth.ts`, `share.ts`, `launchgood.ts`, `lib/launchgood.ts`
- **Engineer B (visitor side):** `pages/home.tsx`, `memorial.tsx`, `components/dua-overlay.tsx`, `memorial-view.tsx`, Nearby page (new); API `lib/events.ts`, nearby/metrics routes. (Notifications were built on the family side in Wave 2: `lib/notifications.ts`, `routes/notifications.ts`, `components/notification-bell.tsx`.)
- **Shared (one person at a time, announce first):** `lib/db/src/schema/*`, `lib/api-spec/openapi.yaml` (+ regenerated `lib/api-zod`, `lib/api-client-react`), `artifacts/api-server/src/lib/seed.ts`, `routes/memorials.ts`, `artifacts/quboor/src/index.css`, `App.tsx`, this file

Change the schema and the OpenAPI spec first, in one small PR, then build against them.

## Working rules for agents

- Short-lived branches off `main` (until the `wave2` → `main` PR merges: off `wave2`); small PRs; rebase at least twice a day.
- Do not add dependencies without asking the human first.
- Do not change the schema, API contract or design tokens unless the human says it has been agreed.
- Contract workflow: edit `openapi.yaml` → codegen → implement the route → use the generated hook. Never `fetch` an API route by hand (the signed-URL photo upload in `create.tsx` and the share-card image fetch are fine).
- Seed data: `artifacts/api-server/src/lib/seed.ts`, all fictional. Reset with `pnpm run seed`.
- Run `pnpm run e2e` before opening a PR; CI blocks on it. Keep `data-testid`s stable (tests depend on them).
- Handle empty, loading and error states. The demo must never show a blank screen.
- Arabic / right-to-left text must render correctly (test long names too).
- Never push schema to production unless explicitly asked. Never commit `.env`.
- After any merge to `main`, check the demo path on the deployed URL.

## Design tokens

Deep green `#1F3A36` (primary), sand `#EDE6D9` / `#F6F3EC` (backgrounds), gold `#E8D3A2` with text `#6B5320`, card `#FDFCF7`,
sage text `#5C7A6E`. Serif headings, rounded sans body. Pill primary buttons; rounded cards with thin sage borders.
Tokens live as CSS variables in `artifacts/quboor/src/index.css`; don't hard-code colours in components.
Status: ⬜ the app still uses the original navy/amber palette. Re-pointing the variables is a shared-file change.

## The 4-minute demo path (anything not on this path is optional)

| Time | Beat | Driver | Must work |
|---|---|---|---|
| 0:00–0:30 | Problem: WhatsApp janazah screenshot, fundraiser link sent separately | either | Slide |
| 0:30–1:30 | Family starts a page with no sign-in (name, janazah time, place); **picks a cause by searching LaunchGood**; signs in with phone + `123456` at Publish; share card with QR goes to WhatsApp | A | Create, LaunchGood search, phone sign-in, share card + preview |
| 1:30–2:00 | Second phone scans QR → funeral page; family switches to memorial; same link now shows memorial | A + B | Funeral page, mode switch |
| 2:00–3:15 | At the cemetery: Nearby → pray for someone nearby → Ameen → notification lands on family phone | B | Nearby, dua loop, notification |
| 3:15–3:45 | After Ameen: "Give in their name" → LaunchGood campaign opens | A | Giving prompt, link-out |
| 3:45–4:00 | Trust (review is a production policy), roadmap, one-liner | either | Two slides |

Demo rules: two real devices on the deployed URL; `pnpm run seed` before each run; recorded backup video; say once that
cemetery data is seeded. The notification landing on the family phone is the emotional peak.

**Family phone setup:** sign in as `(555) 010-0001` with `123456`. The seed makes that number the owner of the seeded
**Amina Al-Mansoor** page (Nearby grave A-2-4), so a graveside dua for her shows up on that phone within ~5 s. The family
phone creates the beat-1 page while signed in as the same number, so My Memorials shows both. Keep the app open with the
screen on (no push notifications). **Run `pnpm run seed` with the same `SESSION_SECRET` as the deployed server** (the owner
id is a digest keyed by it); on Replit, run it from the Shell where the secrets are set.

## Waves

- **Wave 2 (Fri):** share card + preview, phone auth, funeral/memorial switch, Nearby, notifications. *Gate: full path on two phones.*
- **Wave 3 (Sat):** giving prompt, mobile polish, design tokens, metrics queries. *Gate (freeze): path runs 3× in a row, backup video recorded.*
- **Wave 4 (Sun):** bug fixes only, rehearse 3×, slides, submit with a buffer.

**Cut order if behind:** metrics page (keep logging) → design-token repaint → notification polish → Google Places search.
**Never cut:** share card, funeral/memorial switch, dua loop, Nearby, phone sign-in at Publish, LaunchGood cause search.

## Next up for Engineer B: Nearby (never cut)

**Already there:**
- Schema: `memorials.nearbyOptIn` (default false), `cemeteryId`, `burialSection`, `burialRow`, `burialPlot`; `cemeteries` table (`isDemoData`).
- Seed: one cemetery, **"Garden of Peace Cemetery (demo)"**, with opted-in graves A-2-4 Amina Al-Mansoor, A-2-5 Dr. Yusuf Ibrahim,
  A-3-1 Khadija Siddiqui, B-1-2 Tariq Haddad (section-row-plot).
- `POST /api/memorials/:id/dua` accepts `source: "page" | "nearby"`; notifications and the family toast are wired to it.
- `nearby_opened` is already an allowed client event (`track("nearby_opened", …)` from `artifacts/quboor/src/lib/track.ts`).

**To build:**
1. Contract first: add `GET /api/nearby?cemeteryId=&section=&plot=` to `openapi.yaml`, run codegen. Return only published pages with
   `nearbyOptIn = true`, tiered: same cemetery → same section → adjacent plot. Never return burial place for pages that haven't opted in.
2. A Nearby page (route in `App.tsx`, a shared file: announce it) with an "I'm at the cemetery" toggle/picker (no GPS needed), the
   seeded cemetery clearly labelled as demo data, and "Pray for someone nearby". Log `nearby_opened`.
3. Reuse `components/dua-overlay.tsx`, but **the dua must be posted with `source: "nearby"`**. Today the overlay sends no source
   (the API defaults to `"page"`) and logs `dua_started` with source `"page"`; add a `source` prop. Without it the family toast reads
   "On her page" instead of **"At her graveside"**.

**Demo peak:** the family phone is signed in as `(555) 010-0001`, which owns Amina's page (seeded). Praying for Amina from Nearby
makes the toast land on that phone within ~5 s.

## Where we are (update at each gate)

Fri 11 Dec, Wave 2, branch `wave2`. Typecheck + web build pass. API verified against a local Postgres: sign-in → create →
publish → share page/card → dua (nearby) → one-per-day → switch mode → stranger gets 404 → events logged.

| Item | Status |
|---|---|
| Create with janazah details up front, sign-in at Publish | ✅ |
| LaunchGood campaign search for causes | ✅ (story text parked; link fallback) |
| Publish immediately (no review gate) | ✅ |
| Funeral page + one-way mode switch | ✅ |
| Share page with OG tags; card with QR (SVG + server PNG); PNG download | ✅ |
| **Share the card itself** (PNG with QR attached via the share sheet, message + link as caption; fallback saves the card and opens WhatsApp) + WhatsApp message, Copy link, Save card | ✅ built; not yet tried on a phone against the deployed URL |
| WhatsApp link preview image | 🟡 PNG `og:image` built and checked locally (long names, Arabic, photo/no photo); confirm in WhatsApp on the deployed URL |
| Dua loop (Arabic, Ameen, one per device/day, source); public counter removed from UI (`c194294`) | ✅ |
| Nearby schema + seeded demo cemetery/graves | ✅ (ported) |
| Nearby API + page | ⬜ |
| Notifications (write on dua + owner feed + toast) | ✅ API verified (live/summary, read, other owners isolated); UI built, not yet seen on a phone |
| "Give in their name" after Ameen | ✅ (causes fade in under "Ameen."; `cause_clicked` source `after_ameen`) |
| Event logging (server) / client `track()` calls | ✅ / 🟡 (page_started, page_viewed, cause_clicked) |
| Rate limits (sign-in, dua, events) | ✅ (in-memory) |
| One-command seed reset | ✅ |
| Burial fund card (both modes) + "Get updates" placeholder | ✅ (branch `burial-fund`; e2e 09) |
| Full path on two phones (deployed) | ⬜ |
| Design tokens match palette | ⬜ |

### Known gaps and risks

- **Home page "Near you" is placeholder demo data** (`pages/home.tsx`): the janazah list is a static `DEMO_JANAZAHS` (fictional,
  labelled "Demo data", Directions only), and "I'm at a cemetery" shows a note instead of linking. Point that button at `/nearby`
  once the Nearby route exists.
- Fixed demo code means anyone can sign in as any phone number. Demo only; never launch with it.
- Rate limits and device ids are in-memory/client-side: fine for one instance and a demo.
- Existing databases need `pnpm --filter @workspace/db run push` for the new columns/tables (additive). A DB that was ever pushed from `claude-wave1` also has `users`/`memorial_managers`/`manager_invites`; drizzle will offer to drop them. That's fine, they're unused.

## Roadmap (after the hackathon)

- **Subscribe to a memorial.** Let visitors follow a page: janazah updates while it's in Funeral mode (time or place changes),
  then gentle reminders to make dua on meaningful days (the anniversary of passing, Ramadan, Jumu'ah, Eid) and family updates.
  Principles: always optional (never required to visit or make dua), explicit consent and one-tap unsubscribe, the family
  can turn it off for their page, calm wording with no guilt or streaks. Needs a real messaging channel (WhatsApp Business /
  SMS / email / push) and storing a contact for subscribers, so it needs a privacy review first. Not for the MVP; one line on the roadmap slide.

- **Subscribe: today it's a placeholder** ("Get updates" on funeral pages explains alerts are coming soon). Replace it
  with the real opt-in once a channel is chosen; keep the `button-get-updates` test id.
- **Subscribe also covers schedule changes:** a janazah time set or moved later, a burial time, or a later memorial
  service (e.g. a gathering or Quran khatm). Needs a "service/event" concept on the page (time + place), not just janazah.
- **Google Places for janazah and burial locations.** Autocomplete the masjid and the cemetery (server-side, API key in
  secrets), storing place id + coordinates for exact directions and for Nearby. Needs a Google key and probably a dependency.
- **Janazahs near you.** A real version of the home page's placeholder list: upcoming janazahs (Funeral mode, time set) that
  the family opted in to list, by location. Name, time and masjid only. Needs an opt-in flag, an API route and Google Places
  for location.
- **Janazah time relative to prayer times** ("after Dhuhr", "after Jumu'ah"). Most janazahs are announced this way.
  Idea that stays simple: a toggle between "exact time" and "after [prayer] on [date]", stored as text and shown as-is;
  optionally resolve to a clock time from the masjid's coordinates with a prayer-times calculation. Avoid a clunky picker.

## Out of scope for the MVP

In-app payments, real SMS, real plot-level burial data, partnerships, managers/roles, functional moderation,
takedown tooling (a mailto link is enough), multiple share-card templates, push notifications, translations beyond English + Arabic dua text.
