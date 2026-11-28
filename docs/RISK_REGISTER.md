# Risk Register

| ID | Risk | Severity | Likelihood | Mitigation Strategy |
| :--- | :--- | :---: | :---: | :--- |
| R1 | Misleading real estate legal clearance claims | Critical | Medium | Separate partner verification from property document review; display explicit verification limitations and prevent unconditional legal-clearance labels. |
| R2 | Non-RERA compliant property published | Critical | Medium | Enforce mandatory RERA number + validity + document review checks in API and UI before `published` transition; block admin one-click bypass. |
| R3 | Inaccurate or stale gold prices perceived as guaranteed final quotes | High | High | Store explicit rate source and timestamp; compute estimates transparently; state clearly that the jeweller issues the final invoice. |
| R4 | Unauthorized cross-tenant data access (customer/partner/rep leaks) | Critical | Medium | Enforce ownership and RBAC checks in every API handler AND PostgreSQL Row Level Security policies; test cross-role access in automated suite. |
| R5 | Real money collected or held prematurely without compliance | Critical | Low | Hard-disable real payment gateways (`NEXT_PUBLIC_ENABLE_REAL_PAYMENTS=false`); allow authorized mock/offline payment reference logging only. |
| R6 | Zero-cost architecture violated by paid services | High | Low | Use zero-cost open-source dependencies, embedded PGlite / Supabase Free Tier, OpenStreetMap, and admin-managed rates. |
| R7 | Unassigned leads silently dropped when reps are busy/unavailable | High | Medium | Deterministic assignment engine keeps lead `unassigned` and logs an admin notification whenever no eligible rep has capacity. |
| R8 | Commercial hosting constraints on Vercel Hobby | Medium | Medium | Document Vercel Hobby non-commercial restriction in `ZERO_COST_ARCHITECTURE.md`; ensure standard `next build && next start` portability. |
| R9 | Fake inventory shown in non-operational Odisha districts | Medium | Medium | Seed only realistic pilot data clearly flagged as development seed data; render clean empty states for unserved cities. |
