# Coordinator final evidence — admin API integration

Implementation is present on `feature/admin-web-initial`, baseline HEAD `e9c1b95faae87009623324982bbcdf3075faa9e5`, uncommitted. Claude was sole source writer, Codex reviewed independently. No commit, push, merge or deploy was performed. All code changes remain in this web root.

Implemented: explicit actual email/password login and ADMIN gate; memory-only token/session with refresh rotation/logout; real-contract dashboard; server-paged queue; detail/proof links and manual checklist; approve/revision/hold submission with confirmation, duplicate protection and uncertain-outcome handling; separate explicit demo. Contract is hand-derived from backend pinned `57ebad8`/`e2d387c`; official static OpenAPI is stale, not used as a generated contract.

Initial Codex review delivered changes-required with R1–R4. Claude then corrected evidence-change/checklist invalidation, known-stale reload locking, stale refresh-token revocation, nullable proof filename fallback, plus HOLD submission and faithful size20 pagination coverage. See implementation.md, review.md and fix-task.md.

## Verification evidence

- Claude full suite: 195 passed; build and dependency version listing exit0, task qa logs.
- Independent Codex re-review: unchanged initial reproduction 5/5 pass; targeted final checks37 pass; ordinary full suite195 pass, exit0. All final runs explicitly disable filesystem module caching. Exact commands/exits in reviewer-round2-qa/commands.json; full-suite.log is the final ordinary-suite evidence.
- Independent reviewer removed each R1–R4 fix via an in-memory transform only; each corresponding permanent regression failed with expected exit1. Product files were not changed by those experiments. Earlier default-cache mutation experiments are explicitly invalid/superseded and are not evidence.
- Reviewer fixture harness verified21 fixtures, 20 items/page0 +5/page1 of25, size20, preview3, nullable/omitted names, no network. fixture-harness.log.
- Browser evidence is intercepted local contract fixtures only; Claude retained desktop/mobile screenshots01–20, with17–20 validating corrected behavior.01–16 include historical size2 data and do not prove current pagination. See implementation.md for exact limits.
- Coordinator checked current source/config/docs/fixtures/initial reviewer artifact hashes against independent re-review start snapshot; exact counts/mismatches and final source hashes in final-snapshot.json. No mismatches observed when final evidence was written.

## Final independent review and lifecycle

The second Codex reviewer initially stopped at an explicit usage limit after a cache-independent195-test pass. The coordinator fenced the assignment and retained the terminal. Afterwards the reviewer delivered [review-round2.md](review-round2.md) with **PASS for the recorded uncommitted snapshot**, R1–R4 resolved and no confirmed remaining product finding in scope. It includes the final reviewer SHA-256 manifest and a second cache-independent full195-test pass. The coordinator verified current28 source/config,21 fixture,5 prior-reviewer and1 pre-existing test-output hashes against the reviewer snapshot; none changed. The report is an independent review artifact, not a coordinator-authored substitute.

Orca rejected the late worker_done because the dispatch/task was already settled (inactive_dispatch). Its administrative lifecycle remains abandoned/fenced; it was not reopened or rewritten as a successful runtime completion. Review artifact delivery and PASS are recorded separately. No additional model/account or quota retry was launched by the coordinator. No source changes accompanied the late report.

Live authenticated login/refresh/admin calls, real proof files/expiry and deployed-origin CORS remain unverified. Earlier read-only calls returned Cloudtype HTML404. No production auth, account or review writes were made during implementation/review. No claim of deploy readiness/live success.

Pre-existing untracked `.vitest/json/output.json` is preserved and hash-unchanged. Reviewer exploratory tests generated ignored `node_modules/.vitest-cache` entries; caches were preserved, not purged. Final tests bypassed that cache through reviewer-round2-qa/vitest.full.config.ts. Use that recorded cache-disabled invocation for trustworthy repeat verification until task-owned cache handling is addressed. No source/config change was made to alter test caching.

Next ownership: no active source writer. Existing changes and evidence are ready for user inspection; independent review is now delivered as PASS for the recorded source snapshot, and real-server validation still requires reachable service/ADMIN access. Future source corrections remain Claude-only unless user changes that instruction. Coordinator owns this evidence and teams.json only.

## Later public live check — 2026-11-04 11:51 KST

A later reviewer-supplied read-only evidence file, `reviewer-round2-qa/live-public-check-2026-11-04.json`, records ping HTTP200 with expected success/status/serverTime envelope and a separate GET with `Origin: http://localhost:5173` returning matching allow-origin. This supersedes the earlier platform404 observation **for public ping at that time only**. `/v3/api-docs` timed out. It does not establish authenticated admin endpoints, refresh, browser preflight/production-origin CORS or review mutation success. No login/account/review mutation was made. Coordinator supplied no credentials or live mutation authorization and instructed the settled worker to stop; any later authenticated test needs a fresh bounded assignment and secure test access.
