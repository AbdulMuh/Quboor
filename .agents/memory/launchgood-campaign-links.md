---
name: LaunchGood campaign links
description: Server-side LaunchGood campaign search and the no-payment boundary for Quboor.
---

Search public LaunchGood campaigns through the server REST API using the `campaigns:read` client-credentials scope. Cache the short-lived token server-side, expose only active campaign name and link data to the browser, and keep credentials in Replit Secrets. Quboor stores selected campaign links and sends visitors to LaunchGood; it does not process donations.

The REST API can return `null` for both `tagline` and `description` on active campaigns. LaunchGood's MCP offers `get_campaign_content`, but the REST client-credentials token receives HTTP 401 there; full story text requires a user OAuth connection.

**Why:** The demo only needs supported cause links, not payment processing or donor data inside Quboor.

**How to apply:** Keep OAuth and LaunchGood requests in the API server, preserve manual link entry as a fallback, and never expose LaunchGood credentials or access tokens to the frontend. If the demo needs campaign stories, add a user-authenticated MCP connection; don't assume the REST service token can access MCP.
