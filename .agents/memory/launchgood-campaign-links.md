---
name: LaunchGood campaign links
description: Server-side LaunchGood campaign search and the no-payment boundary for Quboor.
---

Search public LaunchGood campaigns through the server REST API using the `campaigns:read` client-credentials scope. Cache the short-lived token server-side, expose campaign name/link and sanitized public story text to the browser, and keep credentials in Replit Secrets. Quboor stores selected campaign links and sends visitors to LaunchGood; it does not process donations.

The REST campaign detail contract documents `description` as the public story in plain text, but tested active campaigns returned it as `null`. Keep a direct campaign link as the fallback. LaunchGood's MCP lists `get_campaign_content`, but its public docs do not publish that tool's schema. MCP discovery identifies `https://mcp.launchgood.com` as the resource and `https://api.launchgood.com` as the authorization server; a `campaigns:read` client-credentials token requested with that resource still received HTTP 401 from MCP. Do not assume a token that can read the REST API is accepted by MCP.

**Why:** The demo only needs supported cause links, not payment processing or donor data inside Quboor.

**How to apply:** Keep OAuth and LaunchGood requests in the API server, preserve direct campaign links when story text is empty or unavailable, and never expose LaunchGood credentials or access tokens to the frontend. Do not add an MCP token flow until LaunchGood documents or confirms why its resource-scoped client-credentials token is rejected and publishes the tool contract.
