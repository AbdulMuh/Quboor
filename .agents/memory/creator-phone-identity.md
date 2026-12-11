---
name: Creator phone identity
description: Privacy and compatibility rules for Quboor's demo phone verification.
---

The demo phone code is not SMS authentication. The server validates the fixed code, then keeps only a signed session and a keyed phone digest as the memorial owner identity. Raw phone numbers are not stored in memorial records or returned in public memorial data.

**Why:** the hackathon plan requires a fixed code and a frozen database schema; the existing creator owner column can hold an opaque ID without adding a migration or storing phone numbers.

**How to apply:** keep the fixed code clearly labeled demo-only, never log or persist submitted phone numbers, and use the same `SESSION_SECRET` for signed sessions and stable owner digests.
