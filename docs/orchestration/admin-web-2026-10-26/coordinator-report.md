# Admin web initial milestone

Initial functional implementation exists for ADM00 login/demo, ADM01 dashboard, ADM04 queue and ADM02 review. The full latest source scope remains ADM00–06 plus detail/404; future screens are not claimed complete. Existing develop kept local; no commit/push/merge/deployment or backend implementation.

## Ownership and source

English AGENTS.md, CLAUDE.md and ANTIGRAVITY.md, teams.json, scope and acceptance records were written before implementation. Clean repository initially held README/developer brief only. Latest Android-hosted read-only source snapshot supersedes the old narrow admin brief. Figma high fidelity context and screenshots obtained for exact login/dashboard/queue/review/narrow nodes before UI edits and stored in design/. No existing component library/assets/framework existed; minimal Vite8/React19/TypeScript5.9 with CSS selected, actual installed Node26/npm11 and package compatibility checked; package lock records selected versions. No global installs/config changes by coordinator; caches local.

Orca denied nested worker creation before effects. Parent launched the single Claude implementation terminal and single Antigravity report-only terminal and owns their lifecycle; no non-Orca subagents or extra Codex coordinators. teams.json contains actual task/dispatch/terminal records. All source fixes routed to sole Claude writer; coordinator made no UI edits.

## Verified behavior and checks

Independent build includes tsc and passed exit0;9 behavioral tests passed exit0 after six source corrections. Logs coordinator-build-final.log/coordinator-test-final.log. Initial typecheck errors were resolved, and earlier6test run was superseded. `git diff --check` passed. Local asset inventory26 files all nonempty; exact light/dark SVGs rendered as picture/img, observed20px nav/18px logout/search/16px chevrons. Logo remains source PNG at48px login.

Actual browser: explicit demo entry, loading dashboard, queue search empty/reset, matching selected details and66/62.4㎡ mismatch, reason required validation, draft-save feedback, confirm/cancel and request result reducing12to11 rows/counts. Final mobile dashboard/queue/review measured document390 at viewport390; nav names retain full names/counts. Final dark reload observed /icons/dark files loading at expected sizes. Source confirms mock approval increments public count; other fixed KPIs clearly labelled. Real login submits no credentials and reports unavailable auth; lockout is explicitly future policy.

Modal implementation now portals outside inert root with focus trap/return; user-event regression tests pass and owner reports Playwright verification. Coordinator confirmed portal/inert and synthetic bubbling Escape dismissal. Native Orca keypress success did not reliably emit keydown during instrumentation, so it is not independent native-keyboard proof. Initial raw keyboard observations were corrected in browser-smoke.md. Occasional offscreen pointer automation required DOM click fallback; no app failure inferred.

## Independent review and errata

Read Antigravity's original antigravity-review.md: recommends initial acceptance and reports rendered workflows/themes/viewports plus9tests/typecheck/build. Its blanket all-accessibility/fidelity claim is not adopted as exhaustive evidence. Its no-third-party-CDN statement is incorrect: index.html requests Google Fonts; fallback system fonts apply offline. Reviewer did not flag the1280 table-column regression found in coordinator final-1280.png; that was routed for one bounded same-owner CSS correction. Do not edit reviewer original or repeat its overbroad claims.

## Remaining limits and next owners

No verified admin endpoints/auth/evidence-access contract: read-only OpenAPI snapshot only ping; parent reports live ping/api-docs404. Demo flag is not authorization, credentials are unsaved/untransmitted, evidence lookup buttons are explicitly unavailable, drafts/decisions reset on reload.10–500char reasons are local demo validation, not confirmed server policy. ADM03/05/06/detail flows and design-specific404 polish remain backlog; current generic404 is only a functional fallback. No full accessibility audit or offline-font/optimized favicon delivery is claimed.

Preview is task-owned PID23745 PPID23695, `node .../node_modules/.bin/vite preview --port 4317`, started by reviewer. Parent is exact next owner for cleanup after final observation; coordinator does not kill unrelated agent/runtime ports. Final CSS correction and targeted1280 recheck are recorded below when complete.

## Final narrow correction and settlement

Parent accepted same-Claude final CSS task_961978707747 / ctx_eb3c9002278f. Source now hides optional table columns only<=900;1280 keeps all original columns and72px rail. Coordinator visually inspected actual owner screenshot `.playwright-mcp/dash1280-final.png`: receipt date, space, region, evidence, status and action all present. This resolves the regression; no further cosmetic expansion. Owner reports document=viewport for390/1280/1440 across dashboard/queue/review; coordinator had independently measured390 before this CSS-only adjustment. Independent last `npm run build` exit0, unchanged TypeScript9/9tests evidence retained. Log coordinator-build-last.log.

Final independent browser recapture attempt on coordinator-owned4347 preview hit Orca runtime_timeout; do not claim that attempt passed. Used source+owner-rendered-screenshot inspection for final1280 instead. Coordinator stopped own preview exec session85153 with Ctrl-C exit130 and terminated its own stalled CLI checks. Final `orca ports` shows only coordinator runtime58084, no4347/4317/4327 preview. Parent already released reviewer and accepted final Claude settlement; no stale PID was killed. Child lifecycle authority and any terminal release final confirmation remain parent-owned.

Initial functional milestone is ready with bounded limitations above. Next implementation owner remains the same Claude role for future explicitly assigned API-backed auth/evidence and remaining ADM screens; current task does not authorize those integrations or deployment.
