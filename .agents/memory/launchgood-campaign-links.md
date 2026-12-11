---
name: LaunchGood campaign links
description: Server-side LaunchGood campaign search and the no-payment boundary for Quboor.
---

Search public LaunchGood campaigns through the server REST API using the `campaigns:read` client-credentials scope. Cache the short-lived token server-side, expose only active campaign name and link data to the browser, and keep credentials in Replit Secrets. Quboor stores selected campaign links and sends visitors to LaunchGood; it does not process donations.

**Why:** The demo only needs supported cause links, not payment processing or donor data inside Quboor.

**How to apply:** Keep OAuth and LaunchGood requests in the API server, preserve manual link entry as a fallback, and never expose LaunchGood credentials or access tokens to the frontend.
