# Actual browser smoke

Orca page 97630a16-f2f8-47ef-8387-cfa8183aa7dd, localhost4317. Local mock UI only; no remote mutation. Independent coordinator observations before followup fixes:

- Login displayed labelled inputs, unavailable real login plus explicit demo button. Demo button opened dashboard with loading skeleton then queue12.
- 1440 dark/light and1280 light dashboard screenshots captured;390 screenshot captured. Sidebar measured72 at390. Mobile document width588 is a reported defect, not accepted responsiveness.
- Dashboard `전체 보기` opened queue. Searching `없는공간` produced empty state; filter reset restored12.
- First queue record opened matching details;66㎡ vs62.4㎡ mismatch shown. Original screenshot captured1440.
- Approval button opened confirmation. Cancel left record intact. Tab twice escaped dialog to BODY, then Escape failed; reported for correction.
- Selecting 수정 요청 then submit empty reason showed `처리 사유를 입력해 주세요.`. Entered explanatory Korean reason; draft save toast appeared. Keyboard focus+Enter on submit opened reason confirmation. Confirming returned to queue; observed `전체 11`,11tbody rows and updated sidebar count. Snapshot browser-result.json.
- Pointer click on below-viewport submit did not activate through automation; focusing the same observed button then Enter did. No app defect inferred from this automation limitation.

Build/typecheck/test are separate evidence in check-results.json. Final fix acceptance will be recorded separately; screenshots here are not a pixel-perfect or full accessibility pass.

Correction to keyboard interpretation: subsequent instrumentation showed Orca `keypress Escape` returned success without emitting document keydown. Therefore earlier BODY/escape observations are not reliable native-keyboard reproduction; initial missing trap remains a source-confirmed issue, and final keyboard acceptance relies on owner Playwright and9/9 user-event tests. Coordinator browser confirmed new portal/root inert and a synthetic bubbling Escape closes it/restores inert; this is synthetic-event evidence, not physical keyboard evidence. Offscreen pointer clicks also occasionally required DOM click fallback; recorded separately rather than attributed to app failure.
