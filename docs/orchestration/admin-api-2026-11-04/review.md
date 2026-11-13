# Independent Codex review — admin API integration

**Verdict: changes-required.** Four confirmed findings: R1 high/P1; R2–R4 medium/P2. Review delivery is complete; corrections belong to the sole Claude writer. No source, configuration, README or fixture was changed by this reviewer.

Reviewer Task `task_9ccc4389f243`, Dispatch `ctx_7079f8c5769d`. Reviewed writer Task `task_378cd16d745f`, Dispatch `ctx_cd55fec03327`. Date: 2026-11-04.

## Scope and provenance

Baseline and current HEAD: `e9c1b95faae87009623324982bbcdf3075faa9e5`, branch `feature/admin-web-initial`. The implementation is **uncommitted**. I reviewed the actual working files, including all ten untracked source files; a tracked `git diff` alone omits half this implementation. File lists and SHA-256 hashes are in [reviewed-snapshot.json](reviewer-qa/reviewed-snapshot.json).

Tracked changes: `.env.example`, `README.md`, `src/App.tsx`, `src/App.test.tsx`, `src/ServerConnection.tsx`, `src/ServerConnection.test.tsx`, `src/data.ts`, `src/data.test.ts`, `src/styles.css`, `src/systemApi.ts`.

Untracked source: `src/Live.tsx`, `src/Live.test.tsx`, `src/adminApi.ts`, `src/adminApi.test.ts`, `src/liveFormat.ts`, `src/session.ts`, `src/session.test.ts`, `src/sessionContext.tsx`, `src/testSupport.ts`, `src/ui.tsx`. Also checked unchanged package/configuration files, 20 hand-built contract fixtures, provenance/implementation reports, test/build/dependency logs, and the browser interception harness.

Backend pins are the coordinator's remote `57ebad8ac3c32a526aad30ef27cd7625db0e3c23` / local `e2d387c642b58670274c67454d6b9ee619a93d69`. I independently read the relevant local controller, DTO, mapper, auth/admin service, security, entity, storage and test source without running backend builds/tests/services/Git operations. The snapshot records reference-file hashes; the remote/local implementation-equivalence comparison remains coordinator-provided evidence. Static OpenAPI is stale and ping-only. These consumer types/fixtures are **hand-derived**, with no generated official schema or provider validation.

Read `AGENTS.md`, `BRANCHING.md`, `AI_ORCHESTRA.md`, task plan/implementation/provenance and reviewer assignment. Applied `ecc-security-review`, `ecc-react-testing` and `vercel:react-best-practices` to the React SPA. Cookie/SSR/database/deployment examples do not add requirements to this bearer-token SPA review.

## Confirmed findings

### R1 — High / P1: refreshing changed review evidence preserves old attestations

**Location:** `src/Live.tsx:343` (`fetchDetail` installs new detail without invalidating `checks`); approval uses those checks at `src/Live.tsx:371` and sends them at `src/Live.tsx:403`.

**Trigger/reproduction:** Open pending space 101 and check all five manual verification boxes. Have the next detail response retain `PENDING_REVIEW` but change the address to `경기도 시흥시 정왕동 9999`, area to 120, `updatedAt`, and replace the proofs with a different proof ID/file; press 새로고침. The new address, area and proof appear, while **all five boxes remain checked**. The approval gate therefore still accepts attestations made against the previous evidence.

**Evidence:** Independent regression `R1` in [review-regressions.repro.tsx](reviewer-qa/review-regressions.repro.tsx), [regressions.log](reviewer-qa/regressions.log): expected zero checked boxes, observed five. This is a supported backend transition: `Space.update` at backend `entity/space/Space.java:180` permits editing pending spaces; `validateEditable` only rejects HIDDEN, and proof changes are permitted at `Space.java:329`. `Space.review` checks proof existence and boolean flags, so it cannot recognize these stale attestations.

**Impact:** A reviewer can approve newly changed registration information or replacement evidence without performing the five checks on that content. This finding is limited to changes actually returned by a refresh; it does not demand an unsupported version/ETag endpoint.

**Minimal fix:** Compare the previous and incoming reviewed fields, provider identity and proof identities/metadata. Clear affected checks (or all checks) and any open confirmation when that content changes, with a visible explanation. Preserve checks when only temporary proof URLs renew. The independent unchanged-content/new-URL control test passes on current source and should remain passing.

**Coverage gap:** The writer's “refreshing keeps the checks” test repeats identical detail, so it never distinguishes renewing URLs from replacing the evidence being attested.

### R2 — Medium / P2: failed reload after a confirmed conflict unlocks stale submission

**Location:** `src/Live.tsx:415` sets `needsRefresh` only for `outcomeUnknown`; `src/Live.tsx:416` starts the 409 reload; `src/Live.tsx:426` does not lock on an unresolved known-stale state or reload error.

**Trigger/reproduction:** Open pending detail and check all five items. Submit approval; return 409 `INVALID_SPACE_STATUS`. Fail the automatically triggered detail GET with a network error. The old PENDING_REVIEW form and checks remain, the error states that the displayed information is old, and **공개 승인 becomes enabled again**. The earlier message also says the latest state was loaded when that reload actually failed.

**Evidence:** Independent regression `R2`, same script/log: the second detail GET occurred and the stale-information alert appeared, but the approval button failed `toBeDisabled()`.

**Impact:** An already invalidated form can issue further review requests without obtaining the current state. The backend normally rejects those requests; this does not prove a duplicate committed review or server authorization bypass. It is broken conflict recovery and can also reuse old checks if the space subsequently returns to pending.

**Minimal fix:** Mark detail as requiring a successful reload whenever a submit error establishes stale state, including INVALID_SPACE_STATUS (and a vanished space). Keep checks/decisions/submission disabled across failed reloads; clear the lock only on a successful current detail response. Report reload success only after it succeeds. Provide the existing refresh action for recovery.

**Coverage gap:** The existing 409 test always returns a successful PUBLISHED detail reload; it does not cover the failed follow-up GET.

### R3 — Medium / P2: logout drops a known rotated refresh token without revoking it

**Location:** `src/session.ts:152` throws on a changed epoch before handling the newly returned token pair. `logout` at `src/session.ts:73` only captures the previously installed token.

**Trigger/reproduction:** An authenticated request receives EXPIRED_TOKEN and begins refresh. The refresh response body completes, then logout happens before the awaiting continuations finish. Local logout revokes refresh token 1; the refresh call still successfully yields token pair 2. `assertCurrent` discards it, but no logout request is made for refresh token 2.

**Evidence:** Independent regression `R3` uses the **real `callApi` and `AdminSession`**, an intercepted fetch and a controlled `response.text()` completion. It resolves the completed body before calling logout, modeling an abort that cannot undo an already resolved body read. Observed revocations contain only `fixture-refresh-1`, never `fixture-refresh-2`; the pending data request is cancelled and state remains anonymous. Backend `service/AuthService.java:70` onward deletes the old token and issues a new one; logout at line 86 deletes only the supplied token hash.

**Impact:** A refresh credential already known to the client escapes logout revocation and remains valid for its server lifetime (documented default 14 days). No local session resurrection or credential leak was observed; the defect is incomplete revocation of a known rotated credential, beyond the unavoidable case where a response is never received.

**Minimal fix:** Before rejecting a successful refresh response from an obsolete epoch, best-effort revoke its returned refresh token, analogous to stale-login cleanup. Keep the epoch guard and never install that token into the current/new session.

**Coverage gap:** The existing “logout during a refresh” test checks anonymous state and no retry, not revocation of the returned credential. Its FakeServer races the header request against abort, so that scenario rejects before exercising successful post-body refresh cleanup.

### R4 — Medium / P2: a nullable proof filename rejects the entire detail response

**Location:** `src/adminApi.ts:197` calls the non-null string parser for `originalName`; the `Proof` interface at `src/adminApi.ts:67` likewise requires a string.

**Trigger/reproduction:** Return an otherwise valid detail with `space.proofs[0].originalName: null`. `parseSpaceDetail` throws `ApiError ... (proof.originalName)` instead of accepting the backend-supported record.

**Evidence:** Independent regression `R4`, same script/log. Backend `entity/space/SpaceProof.java:41` and migration `V5__create_space_photo_and_proof.sql:20` make original_name nullable; the StoredProofFile constructor at `SpaceProof.java:73` explicitly allows null. `FileUploadService.upload` passes through `file.getOriginalFilename()`, and `SpaceProofResponse.of` copies that value without normalization or a non-null serialization rule. No live row with a null filename was queried; this is a confirmed consumer/source-contract mismatch, not a claim about current production data.

**Impact:** A supported proof record makes its entire space unreviewable. The same strict detail parser also handles successful review responses, so such a record can turn a valid 2xx submission response into an outcome-unknown error.

**Minimal fix:** Model/parse the filename as nullable, and use a stable visible/accessibility fallback such as the proof type/ID when absent. Include a null-filename fixture and parser/UI regression. Backend changes are not needed.

**Coverage gap:** Existing nullable-field tests cover reviewComment, reviewedAt, building/unit/phone/reason but omit proof.originalName.

## Other review conclusions

- Auth/admin paths, request bodies, five checklist keys, decision/status/role enums, reason omission on approval, required revision/hold reason and 1000 UTF-16-unit limit match the inspected source. PageQuery accepts page ≥0, size 1–100; the consumer sends size 20. LocalDateTime is displayed as supplied without inventing a time zone. Nullable phone/building/unit/comments are handled; R4 is the discovered nullability mismatch.
- Server `/api/v1/admin/**` requires ADMIN; the client role gate is UX, with no claim that it replaces server authorization. Token fields remain in the session object, not storage/URL/React member state; password is cleared from its input on submit. No production credential or secret was used. Error text suppresses arbitrary HTML/5xx bodies, and React renders server text without raw HTML insertion.
- The single-flight refresh and epoch scheme is coherent for simultaneous/late 401s, rotated-token reuse and stale data. GET retry is bounded; POST retry is limited to the inspected pre-controller auth-rejection codes. Unattributable 401, network/timeout, 5xx and unreadable success bodies do not cause blind POST replay. The review form guards duplicate clicks and locks an ambiguous outcome until a successful detail reload. R2 and R3 are the reproduced failure cases.
- Unknown refresh outcomes remain a limitation: if the server rotates but the response is lost, the client retains the old pair and a later rejected refresh sends it back to login. There is no persisted credential recovery; this is distinct from R3's received/known token. No live provider refresh behavior was established.
- Live and demo routes/data are explicitly separated; failure does not fall back to fixture data. Review route IDs are positive safe integers and keyed detail instances reset on ID changes. Loader cleanup prevents stale tab responses from replacing the active list. The queue uses server metadata and does not invent unsupported keyword/resubmission endpoints.
- Manual checks replace dummy comparisons in live mode. Proof/reference URLs are restricted to HTTP(S), relative storage paths resolve against the API base, external links use noopener/noreferrer, and photos use no-referrer. Reference domains originate in the inspected backend mapper; proof URLs originate in storage. This is protocol filtering, not a host allowlist or a claim that every HTTP(S) destination is trustworthy. No demonstrated domain bypass was found in the current producer path. Ten-minute expiry is a source/default assumption, not live verification.
- Form labels, checkbox names, fieldsets, modal labeling, inert background, focus trapping and error recovery were inspected. Shared dialog focus behavior has existing behavioral assertions. Mount loaders are cancelled, request dependencies are stable, and no additional material SPA rendering/performance issue was established. No SSR/cookie/DB changes are requested.

## Validation and evidence limits

Independent command (web root; no installs or real network):

```sh
node node_modules/vitest/vitest.mjs run \
  --config docs/orchestration/admin-api-2026-11-04/reviewer-qa/vitest.config.ts \
  --configLoader runner --reporter verbose
```

**Exit 1: four failing safety/contract expectations, one passing control.** Final output: [regressions.log](reviewer-qa/regressions.log); exit record: [exit-codes.txt](reviewer-qa/exit-codes.txt). The `.repro.tsx` filename is intentional: these review-only failing expectations are selected by the review configuration and do not join the ordinary test glob. Vite cache is directed inside reviewer-qa. Earlier exploratory iterations were replaced by this final reproducible suite; no product code was changed to make the regressions pass.

The writer's saved logs report `npm test` exit 0 / 173 tests, `npm run build` exit 0 (TypeScript + Vite), and `npm ls --depth=0` exit 0. I read those logs and corresponding assertions; I did **not** re-run the entire suite/build/dependency listing merely to repeat the existing checks. The focused failures demonstrate why those passing logs do not settle this review.

Browser evidence is **intercepted contract-fixture evidence, not live E2E**. I read `qa/flow-install.js` and visually inspected `qa/05-detail-desktop.png` and `qa/15-revision-confirm-mobile.png` using image tools. They show the human checklist/proofs and a readable mobile decision dialog. The retained harness is a fixture router, not a complete assertion/flow transcript; screenshots alone cannot prove exact request counts, token rotation or absence of storage writes. Existing fetch-level assertions establish portions of those claims, subject to the gaps above.

The pagination harness uses size-2 fixtures even when the consumer requests size 20, so it proves the UI responds to provided page metadata rather than validating actual PageQuery-to-PageResponse behavior for that query. A faithful future integration test should use >20 records with size 20. The HOLD test inspects the dialog; the named revision/hold body test actually submits REQUEST_REVISION only. No separate HOLD body submission was independently exercised here; generic handler code was inspected and no specific defect established.

**Remaining unavailable verification:** live login/ADMIN account, deployed authenticated endpoints, deployed-origin CORS, real proof files/expiry and provider-side fixture/schema validation. The plan records Cloudtype platform HTML 404; this review did not repeat production calls or perform any live auth/account/review write. No backend changes or services were requested. No new dev server/process was started. No full browser replay, axe engine, Safari/real-device run, dependency network audit, commit/push/merge/deploy or global configuration change was performed.

Only `review.md` and `reviewer-qa/**` were written. Coordinator owns task/plan/final records and should return R1–R4 to Claude for correction, followed by targeted re-review and appropriate final validation.
