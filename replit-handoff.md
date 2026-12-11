# Quboor Replit Handoff

> **Superseded by `CLAUDE.md` (Wave 2, 11 Dec).** The LaunchGood story-preview tasks below are **parked** until the demo path runs end to end; Nearby, notifications and the post-Ameen giving prompt come first. Kept for history.

**Updated:** December 11, 2026  
**Focus:** LaunchGood campaign story previews

## Current project direction

Quboor helps Muslim families create and share memorial pages with Janazah information, duas, and links to causes. The app uses the existing React/Vite/TypeScript frontend, Express API, PostgreSQL, and Drizzle stack.

Current product decisions from the latest project work:

- Keep the existing stack and complete the demo path by Wave 3; the deadline is Sunday.
- Collect Janazah information up front and ask creators to sign in at the end of the flow.
- Cause selection is optional; creators can use guided search prompts or add causes later.
- Search for existing active LaunchGood campaigns. Quboor stores campaign links and does not process donations.
- Mention review as a demo talking point only; it is not a functional publishing gate.

## Task #1 — Finish LaunchGood campaign story previews

**Current tracker status:** Merging; blocked by `WAITING_FOR_LOCK`. The task record is separate from Git history.

### Achieved

- Added guided LaunchGood campaign search and active-campaign results.
- Made cause selection skippable and let creators add another cause after adding one.
- Closed the campaign picker after a creator adds a result.
- Added an expandable details control and a server endpoint for campaign details.
- Kept campaign text server-side and rendered as plain text.

### Blocker and current behavior

The tested REST search and detail responses returned `null` for both `tagline` and `description`, so the expandable panels currently show that no description is available. LaunchGood documents an MCP `get_campaign_content` tool, but the existing `campaigns:read` client-credentials token received HTTP 401. A resource-scoped token attempt did not return campaign story text. The public REST documentation describes client-credentials as its only grant and does not document the MCP token audience or tool schema.

No MCP fallback code remains in the app. Do not expose OAuth tokens in the browser or scrape LaunchGood campaign pages as an undocumented workaround.

### Done looks like

- A campaign with a public story shows its text in the expanded row.
- A campaign without a preview shows a clear link to its LaunchGood page instead of an empty-description message.
- Story text is fetched server-side, sanitized, and never exposes OAuth tokens to the browser.
- Adding a cause still closes the picker; creators can reopen it to add another.

### Out of scope

- Donation processing, donor data, or campaign creation in Quboor.
- Changing the guided-search topics or cause-selection flow.

## Planned follow-up tasks

These are the current follow-ups in the project task tracker. Both depend on Task #1.

### Task #2 — Confirm LaunchGood’s campaign story access contract

**Status:** Proposed.

Confirm whether the existing app credentials can call `get_campaign_content`, what resource/audience value is required, and the tool’s exact input/output schema. Verify that a public campaign story can be fetched server-side without exposing tokens.

### Task #3 — Verify previews with real stories and empty campaigns

**Status:** Proposed.

After access is resolved, test one campaign with story text and one without. Confirm plain-text rendering, truncation, the link-out fallback, and the add-and-close behavior.

## Recommended next steps

1. Confirm the MCP authentication and `get_campaign_content` contract with LaunchGood.
2. Implement only the supported server-side authentication/content request.
3. Replace the empty-description panel with a direct LaunchGood link when story text is absent.
4. Verify both populated and empty campaign cases, then recheck the creator flow.

## Relevant documents and code

- `replit.md` — current architecture, product constraints, and commands.
- `attached_assets/CLAUDE_1796949069024.md` — original product brief, demo waves, and four-minute demo path. Later decisions above supersede its sign-in-at-start and functional-review assumptions.
- `attached_assets/Quboor_–_User_Flows-1_1796784094348.pdf` — first-draft setup and visitor flows; use as background, not as the latest product decisions.
- `.local/tasks/launchgood-campaign-story-previews.md` — full plan text for Task #1. The `.local/` directory is Git-ignored.
- `.agents/memory/launchgood-campaign-links.md` — durable LaunchGood integration constraints.
- `artifacts/quboor/src/components/launchgood-campaign-search.tsx` — search, guided prompts, campaign rows, and details disclosure.
- `artifacts/api-server/src/lib/launchgood.ts` — server-side LaunchGood REST search and details handling.
- `artifacts/api-server/src/routes/launchgood.ts` — LaunchGood API routes.
- `lib/api-spec/openapi.yaml` — API contract for search and campaign details.
- LaunchGood REST docs: <https://developers.launchgood.com/llms-full.txt>
- LaunchGood MCP endpoint: <https://mcp.launchgood.com/mcp>

## Original roadmap reference

The original brief listed Wave 3/4 items including family notifications, Google Places cemetery search, manager invites, metrics, mobile polish, rehearsal, and slides. Check the current app and task tracker before treating any of these as unfinished; the two explicit open follow-ups above are the LaunchGood story-access tasks.
