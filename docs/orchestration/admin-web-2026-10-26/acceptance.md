# Review matrix

Status: functional slice verified; final1280 source/screenshot correction verified. Initial slice is a local demonstration, not production admin access.

| Area | Observable acceptance | Evidence |
| --- | --- | --- |
| Login | Empty/invalid fields show accessible errors; explicit mock/demo entry; submitting feedback; logout returns to login | Pass:9tests, source and reviewer/browser smoke |
| Dashboard | Four KPI cards, queue/report panels and navigation; metrics reconcile with demo fixtures or clearly marked source sample | Pass: count/approval coherence tests; final desktop capture |
| Queue | Search matches space/provider; status filters update results; clear filters restores list; empty state available | Pass: tests + actual empty/reset/result snapshots |
| Review | Selected queue record opens its own details; evidence is explicitly mock; approval/request changes/hold selectable; reason required where appropriate; confirmation/submission/result visible; list and counts update | Pass: tests + browser result12to11; modal native keyboard caveat in report |
| Draft | Draft saving has actual local effect and feedback, or clearly indicates unavailable action | Pass: in-memory save and toast; reload resets documented |
| Failure | Local loading/error/retry and submitting states are testable without inventing server responses | Pass: loading/error/retry tests and reviewer rendered observation |
| Responsive | 240px sidebar wide, observed narrow 72px sidebar at <=1280; small screens usable with horizontal table scrolling and accessible nav | Pass:390 document overflow fixed;1280 all columns restored, source+owner screenshot rechecked |
| Accessibility | Labelled form controls, semantic buttons/table/headings, focus visibility, keyboard access, status announcements | Bounded pass:9tests+source/reviewer; no exhaustive/native-key audit claim |
| Assets | Every referenced static asset exists locally; correct source slot and rendered geometry; no remote temporary URLs | Pass:26nonempty files, natural geometry and theme reload evidence |
| Build | Reproducible local install, typecheck/build and meaningful behavioral checks | Pass: independent buildexit0/tests9exit0, logs+lockfile |
| Boundary | No backend/admin-auth claims, no external writes or deployment, no all-screen completion claim | Pass: mock/unavailable actions labelled, no backend/deployment |

Full roadmap deferred: ADM03 report processing; ADM05 registration overview/detail/publication suspension; ADM06 member overview/detail/sanctions; remaining 404 design implementation and remote contracts/auth/evidence-access integration.
