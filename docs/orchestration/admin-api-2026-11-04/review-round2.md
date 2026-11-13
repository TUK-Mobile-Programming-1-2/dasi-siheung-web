# Independent Codex re-review — admin API corrections

**Verdict: PASS for the recorded uncommitted source snapshot. R1–R4 are resolved; no confirmed remaining product finding was established within this review's scope.** This does not establish live backend readiness. Generated test-cache housekeeping remains with the coordinator/task owner, as detailed below.

Reviewer Task `task_2f84c34100ed`, Dispatch `ctx_a272fb54da6e`; reviewed Claude correction Task `task_a77ff786b6fd`, Dispatch `ctx_467edf310ff7`. Date: 2026-11-04. Codex made no product source corrections.

## Snapshot and scope

Branch `feature/admin-web-initial`, HEAD/baseline `e9c1b95faae87009623324982bbcdf3075faa9e5`. The implementation remains uncommitted. I inspected the baseline tracked diff, current untracked integration files, original review/reproductions, correction instructions, updated implementation/provenance, permanent regression assertions, saved test/build/dependency logs, fixtures and browser harness. I read `AGENTS.md`, `BRANCHING.md`, `AI_ORCHESTRA.md` and the task plan, applying the project-bounded `ecc-security-review`, `ecc-react-testing` and `vercel:react-best-practices` checklists. No agents were delegated.

Comparison against `reviewer-qa/reviewed-snapshot.json` finds eight changed source/test files: `Live.tsx`, `Live.test.tsx`, `adminApi.ts`, `adminApi.test.ts`, `liveFormat.ts`, `session.ts`, `session.test.ts`, `testSupport.ts`. All other originally recorded source/config hashes match round one. The ten untracked integration source/test files were included; tracked Git diff alone is insufficient. The tracked baseline diff is retained in [baseline.diff](reviewer-round2-qa/baseline.diff).

The final [SHA-256 manifest](reviewer-round2-qa/final-snapshot.json) records 28 source/config files, all 21 current fixtures, original reviewer artifacts, saved writer evidence, and this review's validation artifacts. Source/config, fixtures and original reviewer artifacts remained unchanged throughout this review. The manifest's source-map fingerprint is `168f215bb72a97f301f7e89d04f59374c349307f205c0d15bd5e7881e4d56141`; the manifest file SHA-256 is `0674d38aca9f4f4f971c4ade629eceda4844691054287bf16d06a22059517b9c`. The fingerprint is SHA-256 of the sorted compact JSON source/hash map; individual file hashes are authoritative for comparison.

Backend references remain pinned by the coordinator to remote `57ebad8ac3c32a526aad30ef27cd7625db0e3c23` / local `e2d387c642b58670274c67454d6b9ee619a93d69`. Every backend reference-file hash recorded in round one still matches. I additionally read the relevant proof entity/DTO, refresh/logout service and page-response source, without backend Git operations, builds, tests or services. Remote/local implementation equivalence remains coordinator-provided evidence. The static OpenAPI is stale and ping-only; these consumer types and fixtures are hand-derived, without official generation/provider validation.

## Finding dispositions

| Finding | Disposition | Current fix and independent evidence |
|---|---|---|
| **R1 — high/P1, stale manual attestations** | **Resolved** | `src/liveFormat.ts:57` fingerprints reviewed registration fields, provider identity and proof identity/metadata; `src/Live.tsx:343` compares the incoming detail, clears every check, closes confirmation and announces the reset on change. Original reproduction passes. Permanent changed-evidence tests and additional independent UI cases pass; see below. |
| **R2 — medium/P2, conflict reload failure unlocks stale form** | **Resolved** | `src/Live.tsx:278` marks status conflicts, vanished spaces and ambiguous outcomes stale; `src/Live.tsx:427` establishes the lock. Only a successful current detail load clears it (`:356`); controls use it at `:438`. Original conflict/failing-reload reproduction passes. Permanent tests independently pass for repeated failed reloads, successful recovery, non-pending replacement and vanished-space recovery. |
| **R3 — medium/P2, received obsolete refresh credential escapes revocation** | **Resolved** | `src/session.ts:152` revokes the returned refresh token before rejecting an obsolete epoch, without installing it or touching current session state. Original real-`callApi` completed-body/logout race passes. Permanent tests and an independent delayed cleanup-failure/new-login overlap pass. |
| **R4 — medium/P2, nullable proof filename rejects detail** | **Resolved** | `src/adminApi.ts:68` models the filename as nullable and `:198` uses the nullable parser. `src/liveFormat.ts:48` supplies a stable proof-ID fallback; `src/Live.tsx:483` uses it in visible and accessible names. Original null parser reproduction, permanent null/omitted/blank parser/UI cases and independent nullable review-response parsing pass. |

R1's fingerprint includes space ID/title/region/address/building name/unit/area/building use, provider ID/name, and each proof's ID/type/original filename/MIME/size/creation time, sorted by proof ID. This covers the five displayed manual verification subjects and supporting proof identities. Provider email/phone are contact fields, not the authority comparison's identity key; prices, photos, unrelated descriptive fields, history, `updatedAt` and temporary URLs are also outside those five attestations. These exclusions do not invalidate the fix: unchanged reviewed evidence retains checks even if incidental fields change, while a URL renewal alone cannot erase valid checks. No unsupported version/ETag or server-side concurrent-edit guarantee is claimed.

The independent expanded cases change provider ID and name separately, building name, title, region, proof type, MIME, creation time and proof addition, without changing `updatedAt`. Each clears all checks and prevents a review POST. A control reverses proof ordering and renews URLs while preserving checks. A defensive confirmation test triggers a detail load behind an already open dialog, resolves changed evidence, and observes dialog closure, cleared checks, removed inert state and zero review POSTs. That test deliberately dispatches the load callback programmatically; it does not claim users can interact with the inert background. The permanent nine change cases additionally cover address, area, unit, use, proof replacement/removal, same-ID filename and size changes.

R2's tests establish that both the first and a second failed follow-up GET preserve the lock and prevent another POST. A successful unchanged pending detail unlocks without clearing valid checks; a successful changed detail also goes through R1 invalidation. The conflict text no longer claims that a reload already succeeded. A confirmed missing space stays locked if reload fails, then becomes a 404 when reload confirms absence.

R3 retains epoch checks and bounded request retry behavior. The independent overlap receives the old refresh body before logout, starts a new login, delays obsolete-token revocation, then returns a 500 for that cleanup. The current session remains authenticated with `Bearer fixture-access-3`, and refresh token 3 is never revoked. This establishes local isolation and a best-effort revocation attempt, not successful server revocation during an outage.

R4 keeps wrong filename types and malformed required proof metadata rejected. Null and absent names normalize to null; blank names receive the same UI fallback. Visible names include `증빙 #21 (파일명 없음)` and accessible links include `등기사항증명서 증빙 #21 열기`. The successful-response parser also accepts nullable filenames, avoiding the original false outcome-unknown classification.

## Test and evidence validation

Exact invocations/exits are in [commands.json](reviewer-round2-qa/commands.json). All commands ran from this web root, using installed packages and intercepted/in-memory fixtures only.

| Check | Exit / result | Evidence |
|---|---|---|
| Original unchanged reproduction file, isolated reviewer config, module cache disabled | **0; 5/5 passed** | [original-repro.log](reviewer-round2-qa/original-repro.log) |
| Selected permanent corrections, HOLD/paging assertions, and independent expanded checks | **0; 37 passed, 100 deliberately unselected** | [targeted.log](reviewer-round2-qa/targeted.log), [independent cases](reviewer-round2-qa/round2.repro.tsx) |
| Full ordinary product test selection, inheriting `vite.config.ts`, module cache disabled | **0; 7 files / 195 passed** | [full-suite.log](reviewer-round2-qa/full-suite.log) |
| Same full suite repeated at the user's “다시” request | **0; 7 files / 195 passed** | [full-suite-rerun.log](reviewer-round2-qa/full-suite-rerun.log) |
| Saved browser fixture router executed against an in-memory fake page | **0**; 21 embedded fixtures match disk; requested size 20 yields 20/5, preview size 3 yields 3 | [fixture-harness.log](reviewer-round2-qa/fixture-harness.log), [checker](reviewer-round2-qa/check-fixture-harness.mjs) |
| Remove each R1–R4 correction individually by a reviewer-only in-memory transform | **1 expected for each**; corresponding permanent regression fails for the original safety/contract assertion | `mutation-R1.log` through `mutation-R4.log` in reviewer-round2-qa |

Full-suite invocation (the product config's default ordinary test selection is preserved; `.repro.tsx` review files do not join it):

```sh
node node_modules/vitest/vitest.mjs run --config docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/vitest.full.config.ts --configLoader runner --reporter verbose
```

Original suite invocation:

```sh
node node_modules/vitest/vitest.mjs run --config docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/vitest.original.config.ts --configLoader runner --reporter verbose
```

The wrapper retains the original reproduction file and behavior while redirecting cache paths and setting Vitest 5's separate `fsModuleCache: false`. Hashes confirm the original reviewer files were not edited. The independent expanded harness initially had two reviewer-only mistakes (using a nonexistent deferred rejection helper and treating `FakeServer.install()` as returning the server); these were corrected solely in the new reviewer file. The failed attempt remains in `targeted-attempt1.log`; final unmodified checks are green.

The first environment-selected mutation experiment reused cached transforms, so its R2–R4 results were invalid; those logs are retained as `mutation-*-cached-attempt.log`. After disabling the separate module cache, all four mutations fail as required: R1 leaves five checks, R2 enables the stale submit, R3 lacks refresh-token-2 revocation, R4 rejects null. Subsequent original, targeted and full-suite runs use unmodified source with the module cache disabled. The full-suite config imports only product configuration, not the mutation plugin. This removes the cache uncertainty for this final reviewed snapshot.

The saved writer logs also support 195 tests, successful TypeScript/Vite build, and `npm ls --depth=0` exit 0 with the recorded installed versions; package/lock/config hashes remain unchanged. I independently repeated tests as above. I did not repeat build/dependency listing because no source change or specific build concern justified it; build success remains saved writer evidence.

HOLD now has a real POST assertion at `src/Live.test.tsx:721`: one submission with `decision: HOLD`, trimmed reason, and exactly two true/three false checklist flags, after double-clicking confirmation. This independently passed. The generic test/browser review responder still returns the approved detail for all decisions; this assertion establishes the outbound HOLD contract and duplicate guard, not a faithful simulated ON_HOLD server transition. The actual transition remains source-derived.

Pagination assertions at `src/Live.test.tsx:231` now validate requested `page=0/1&size=20`, 20 then 5 rows, correct next/previous state and total 25. `pageOf` agrees with backend `PageResponse.from(Page)` for these valid queries, including the size-3 preview. Independent checks also confirm 25 unique records in `updatedAt` order, consistent metadata, and final fixture bytes embedded in the router. It is fixture logic, not provider-side paging validation.

I visually inspected screenshots **17–20**: page 2 has five rows/25 total with next disabled; changed evidence shows 0/5 and reset explanation; failed conflict reload shows locked controls and refresh recovery; nullable filenames show stable fallback labels. Screenshots 01–16 are historical, size-2 fixture evidence and are not pagination proof for this snapshot. No new browser session was run. Screenshots alone do not establish exact request counts, storage behavior or refresh rotation; the fetch-level assertions supply those portions of evidence.

## Cache housekeeping and boundaries

Pre-existing untracked **`.vitest/json/output.json`** was observed before this review and was not changed or deleted. Its SHA-256 remains `9cfc9ee5a3da551bcce6898e1a253d2b8d29a556174d3771cc62bd722e753826` (66,308 bytes). It is generated test output, not product source; the coordinator/task owner should exclude it from the intended source handoff and decide its cleanup.

The initial reviewer runs also generated/updated Vitest's ignored **`node_modules/.vitest-cache/`** despite `cache: false` and a redirected Vite `cacheDir`: Vitest 5 has a separate default filesystem module cache. This was an unintended generated-output write outside the review-artifact directory. The [observed cache inventory](reviewer-round2-qa/observed-module-cache.json) records 261 entries, 108 with mtimes since reviewer start; this is an observation, not proof every such entry was newly created. Some contain exploratory mutation transforms. I deleted nothing. The coordinator was notified via Orca message `msg_2a3ffa406311`; the task owner should clean the generated module cache or explicitly disable it before trusting future ordinary runs. No further changes to that cache occurred after disabling it; final preservation checks verify this. Product source/config, fixtures and prior reviewer artifacts stayed unchanged.

Intentional deliverables are only this report and `reviewer-round2-qa/**`. No installs, branch switch, commit, push, merge, deployment, backend services/mutations, live account/review requests, design/document writes or global configuration changes were performed.

## Verification limitations

Live login/ADMIN credentials, deployed refresh/logout, authenticated dashboard/queue/review flows, deployed-origin CORS, real proof files/expiry and provider-side schema validation remain unavailable and unverified. The plan records a Cloudtype platform 404; this reviewer made no production request. Ten-minute proof expiry remains a source-text assumption. The SPA's ADMIN gate is UX in addition to backend authorization, not a substitute for it. No server edit-version contract exists, so changes not returned by a detail refresh cannot be detected by this fix.

The React/security checklist found no additional confirmed material regression in the changed paths: memory-only tokens, epoch isolation, bounded retries, sensitive POST handling, safe text rendering, proof URL protocol filtering, accessible labels and mode separation remain consistent with round one. No axe engine, fresh browser replay, Safari/real-device run, network dependency audit or deployment/header validation was performed. Those limits are not new backend or deployment change requests. The coordinator owns final task/evidence records and generated-cache cleanup; Claude remains the product writer for any later corrections.
