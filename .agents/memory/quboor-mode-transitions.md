---
name: Quboor mode transitions
description: Demo behavior for Funeral and Memorial page modes.
---

Keep existing pages in Memorial mode when adding mode support so their current memorial content remains visible. New creator drafts start in Funeral mode; only the owner can manually switch a published page to Memorial mode, and the demo transition is one-way while preserving the page URL.

**Why:** Existing pages were created before modes existed, while new pages should follow the demo path from Funeral announcement to lasting Memorial.

**How to apply:** Treat the server as the authority for mode transitions, keep mode out of general page updates, and never expose the switch to public visitors or non-owners.
