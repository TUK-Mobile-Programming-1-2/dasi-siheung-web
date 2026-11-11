# Admin API contract provenance — 2026-11-04

Applied skill: `ecc-contract-first` (no generator, no network install, no backend build/test). The web client in
`src/adminApi.ts` is **hand-written** from the backend source below and validated at runtime. It is **not** an official
generated schema, and no provider-side validation against these fixtures was performed.

## Pinned source

| Item | Value |
|---|---|
| Backend remote main (read-only `gh` compare by the coordinator) | `57ebad8ac3c32a526aad30ef27cd7625db0e3c23` |
| Local sibling read here (`dasi-siheung-backend`, read-only, `git rev-parse HEAD`) | `e2d387c642b58670274c67454d6b9ee619a93d69` |
| Relationship | coordinator verified: remote differs from local only in docs/script files; controller/DTO/service source identical |
| Static `openapi3.yaml` | ping-only and stale — **not used** as a contract |
| Live server | documented Cloudtype URL returned platform HTML 404 on 2026-11-04 — **not exercised** |

The files were read from the local sibling at `e2d387c` (`src/main/java/com/dasisiheung/…`):

| Contract area | Source files |
|---|---|
| Envelope | `dto/common/ApiResult.java` (`@JsonInclude(NON_NULL)`), `dto/common/ErrorResponse.java` (`@JsonInclude(NON_EMPTY)`, `FieldErrorDetail{field,reason}`) |
| Errors/status | `exception/ErrorCode.java`, `controller/advice/GlobalExceptionHandler.java`, `security/Json{AuthenticationEntryPoint,AccessDeniedHandler}.java`, `security/SecurityErrorResponseWriter.java` |
| Auth | `controller/AuthController.java`, `service/AuthService.java`, `dto/auth/{LoginRequest,TokenResponse,RefreshTokenRequest}.java`, `dto/member/MemberSummaryResponse.java`, `entity/member/Role.java` |
| Role gate | `config/SecurityConfig.java` (`/api/v1/admin/**` → `hasRole("ADMIN")`; `/api/v1/auth/**` public) |
| Dashboard | `controller/AdminDashboardController.java`, `service/AdminDashboardService.java`, `dto/admin/DashboardResponse.java` |
| Queue/detail/review | `controller/AdminSpaceController.java`, `service/AdminSpaceService.java`, `dto/admin/{AdminSpaceSummaryResponse,AdminSpaceDetailResponse,SpaceReviewRequest,SpaceReviewResponse}.java`, `dto/common/{PageQuery,PageResponse}.java`, `dto/space/{ProviderSpaceResponse,SpaceProofResponse,SpacePhotoResponse}.java`, `service/SpaceResponseMapper.java` |
| State rules | `entity/space/Space.java` (`review`, `resubmit`, `validateApprovable`), `entity/space/{SpaceStatus,ReviewDecision,ReviewChecklist,ProofType,Region,BuildingUse}.java` |

## Endpoints used (and only these)

| Method / path | Request | Success `data` | Notes |
|---|---|---|---|
| `POST /api/v1/auth/login` | `{email,password}` both `@NotBlank` | `TokenResponse` | 401 `INVALID_CREDENTIALS`, 403 `ACCOUNT_SUSPENDED`, 400 `INVALID_INPUT`+`fieldErrors`. Any role can log in; **the ADMIN gate is client-side** here plus server-side on `/admin/**` |
| `POST /api/v1/auth/refresh` | `{refreshToken}` | `TokenResponse` | old refresh token is deleted (rotation); 401 `INVALID_REFRESH_TOKEN` |
| `POST /api/v1/auth/logout` | `{refreshToken}` | none (`{"success":true}`) | idempotent |
| `GET /api/v1/admin/dashboard` | — | `DashboardResponse` | maps are zero-filled by enum |
| `GET /api/v1/admin/spaces?status=…&page=&size=` | `PageQuery` page≥0, size 1..100 | `PageResponse<AdminSpaceSummaryResponse>` | `PENDING_REVIEW` sorted by `updatedAt` ASC; no keyword param |
| `GET /api/v1/admin/spaces/{id}` | — | `AdminSpaceDetailResponse` | proof `url` = temporary, **10 min** per `@Schema` text and controller doc |
| `POST /api/v1/admin/spaces/{id}/reviews` | `SpaceReviewRequest` | `AdminSpaceDetailResponse` | see below |

Review request: `decision` ∈ `APPROVE|REQUEST_REVISION|HOLD` (`@NotNull`), `reason` `@Size(max=1000)` nullable, `checklist`
`@NotNull @Valid` with five `@NotNull Boolean` (`authorityVerified, addressMatched, buildingUnitMatched, areaMatched, usageMatched`).
Server rules (`Space.review`): only `PENDING_REVIEW` (else 409 `INVALID_SPACE_STATUS`); `APPROVE` needs ≥1 proof
(400 `SPACE_PROOF_REQUIRED`) and all five true (400 `REVIEW_CHECKLIST_INCOMPLETE`); the other two need a non-blank reason
(400 `REVIEW_REASON_REQUIRED`). Resulting status: `PUBLISHED`, `REVISION_REQUESTED`, `ON_HOLD`. `resubmit()` sets `PENDING_REVIEW`
— the backend has **no separate "resubmitted" state or counter**, and **no keyword filter**.

## Serialization facts the fixtures follow

* `ApiResult` is `NON_NULL`: success has no `error`; failure has no `data`; `logout` is exactly `{"success":true}`.
* `ErrorResponse` is `NON_EMPTY`: `fieldErrors` is absent when empty.
* Other records serialize `null` fields explicitly (e.g. `reviewComment`, `reviewedAt`, `provider.phone`, `proofs[].originalName` — the stored filename is nullable).
* `LocalDateTime` has **no offset** (`2026-11-03T14:05:22.123456`, fraction length varies); the UI shows it as written.
* Maps are keyed by enum constant name; `Long` ids are JSON numbers (assumed < 2^53, enforced by `Number.isInteger`; the client rejects non-integers).
* The `url` of a proof may be absolute (object-storage presigned) or a relative `/local-storage/...` path depending on the storage implementation — the client resolves relative paths against the configured API base and only opens `http(s)`.

## Fixtures — `fixtures/*.json`

Hand-built to the shapes above (fake tokens/hosts such as `fixture-access-1`, `*.fixture.invalid`); they are **not captured
live responses**. Field names, enums and omissions were cross-checked against the source files; nothing in them has been
verified against a running backend.

`login-admin`, `login-user-role`, `refresh-rotated`, `logout-ok`, `dashboard` (25 pending), `spaces-pending-size20-page0` (20 of 25, size 20, `hasNext` true),
`spaces-pending-size20-page1` (the other 5), `spaces-empty`, `spaces-on-hold`, `space-detail-pending` (two proofs incl. a relative URL, photos, one earlier
review, `phone: null`, four reference links), `space-detail-null-proof-name` (proof 1 `originalName: null`, proof 2 key omitted — backend `SpaceProof.original_name` is nullable), `review-approved`, and error envelopes: `error-invalid-credentials`,
`error-account-suspended`, `error-invalid-input` (400 + `fieldErrors`), `error-expired-token`, `error-invalid-refresh-token`,
`error-forbidden`, `error-invalid-space-status`, `error-checklist-incomplete`, `error-space-not-found`.

## Fields deliberately not consumed

`membersByRole`, `applicationsByStatus` (dashboard); `description, rules, latitude, longitude, commercialTheme, facilities,
activityTypes, availableDates` (space); `ThemeCorrectionRequest`/`PUT …/theme`, report and privacy admin endpoints are out of this
milestone. Extra fields are ignored (forward compatible); missing/malformed fields that the UI uses make the whole response fail
validation with an explicit error instead of rendering partial or invented data.

## Residual contract risks

* No official spec exists to diff against; any controller change after `57ebad8` is unseen.
* Whether the live server's `Clock`/zone is Asia/Seoul is unknown, so timestamps are labeled "서버 표시 시각".
* Whether a deployed proof URL really expires in 10 minutes is taken from source text, not observed.
