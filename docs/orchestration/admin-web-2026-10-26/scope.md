# Initial milestone and acceptance

Clean initial status; branch develop; no existing framework, assets or instructions. README and developer brief inspected; old scope is superseded by current source. Read-only Android snapshot and work-plan inspected. Full source ADM00–06 plus detail/404 remains future roadmap; initial implementation ADM00 login, ADM01 dashboard, ADM04 queue, ADM02 review and responsive sidebar only.

Choose minimal local Vite/React/TypeScript with ordinary CSS because no framework exists; verify package engines/peer versions against installed Node/npm before installing. Local cache only. Claude owns implementation files; coordinator owns this directory except implementation-report.md and review-report.md. Antigravity owns review-report.md only. teams.json records actual child receipts.

Acceptance: Figma high fidelity references and screenshots obtained before UI edits; static assets local and geometrically correct; explicit mock mode without real auth or remote writes; useful login validation/demo entry, dashboard-to-queue-to-review navigation, search/status filters, review reason validation and state updates; loading/error/retry/empty/submitting states; responsive collapsed sidebar at <=1280px and usable narrow layout. Build, typecheck and meaningful interaction checks with exact logs. Do not claim all screens or remote integrations complete.

Backend contracts remain unverified; only ping was previously confirmed. Inspect current OpenAPI read-only if accessible, never infer admin endpoints from prose. No credentials or authorization bypass. Child lifecycle must settle and be released/reused explicitly before parent completion.
