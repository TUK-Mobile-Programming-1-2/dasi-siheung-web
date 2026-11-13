# Implementation report (Claude, task_2ac39fa84900)

## Built
- Vite 8.3.5, React 19.3.1, react-router-dom 7.18.4, TypeScript 5.9.3 (chose 5.9 over 7.0 for stable tsc), vitest 5.0.5, jsdom 30.1.3, Testing Library. Node 26.8.2 / npm 11.19.1, cache `.cache/npm` only.
- `src/App.tsx` routes: `/login` ADM-00, `/dashboard` ADM-01, `/reviews` ADM-04, `/reviews/:id` ADM-02, `/spaces` `/reports` `/members` honest "아직 구현되지 않았어요" pages, `*` ADM-404 (대시보드로 가기 · 이전 페이지). Unknown review id also 404.
- Login: required/format validation; submit never authenticates (shows "인증 서버가 아직 연결되지 않았어요", clears password, stores nothing). Explicit "데모로 둘러보기" sets a sessionStorage demo flag only. Persistent demo banner on every page; user shown as "Admin · 데모".
- Data: `src/data.ts` fixture of 12 items (9 검수 대기 / 3 보완 제출, matching Figma chips), in-memory mock API with delay; `?mock=error` fails first load. No remote endpoints.
- States: skeleton loading, error + 다시 시도, empty/filter-empty + 필터 초기화, submitting (확인 중… / 처리 중…), toast.
- Review: decision radios (공개 승인/수정 요청/공개 보류), reason required ≥10 / ≤500 chars for 수정 요청·보류, confirm dialog (scrim, Esc, focus on 취소), resolves item → removed from queue, sidebar badge/KPI/chip counts update. 임시 저장 keeps draft in memory. Evidence lookup buttons disabled with "서버 연동 후" note.
- Design: tokens from frontend-definition v3 light/dark via prefers-color-scheme; Noto Sans KR (Google Fonts); 240px sidebar → 72px icon rail with badges above icons at ≤1280px; grids collapse ≤1100/≤640, tables scroll horizontally. Figma SVG icons and AppIcon PNG downloaded unchanged into `public/icons/`, `public/logo.png`; icons rendered as CSS masks so geometry is exact and color follows tokens. Titles "화면명 · 다시시흥 관리자"; `noindex,nofollow` meta + `public/robots.txt` Disallow: /. Skip link, focus-visible rings, labelled fields with aria-invalid/describedby.

## Checks (actual)
- `npm run typecheck` → pass (no output).
- `npm test` → 1 file, 6 tests passed (filters/validation units; login validation + no-auth + demo entry + title; queue chips/search/empty/reset; load error → retry; review reason validation → confirm cancel → confirm → item removed, counts 11; 404 routes).
- `npm run build` → pass, JS 280.31 kB (88.66 kB gzip), CSS 11.05 kB.
- Browser (Playwright, vite preview): /dashboard at 1440×900 and 1280×900 visually compared with design/dashboard.png and narrow.png — layout matches; collapsed rail correct.

## Limitations
- No backend: OpenAPI has only ping (and live ping/api-docs 404 per parent). No real auth, authorization, lockout, or persistence; reload resets decisions.
- Dashboard KPIs other than 검수 대기/미처리 신고 and recent reports are static example values; dashboard rows show fixture's newest 3 (Figma sample dates differ between frames).
- Not done: ADM-03/05/06/detail screens, favicon size set (uses 4096px AppIcon PNG), GA4, privacy-policy link, manual dark-mode toggle, full a11y audit, dark-mode/queue/review browser screenshots.

## Follow-up fixes (task_417b2cc21284, after independent review)
1. Icons: CSS-mask rendering removed. `<picture>` + `<img>` show unmodified Figma SVGs at root size (20/18/16). Light files from frames 802:13169/13170; dark files downloaded from Figma dark frames 802:13194 (ADM-01 Dark) and 802:13195 (ADM-04 Dark) into `public/icons/dark/`, chosen with `prefers-color-scheme`. Active variants exist only for home/shield (the only ones drawn active in Figma); other nav items keep the default icon when active.
2. Confirm dialog: rendered in a portal; app root gets `inert` while open; Tab/Shift+Tab cycle within dialog; Esc and scrim cancel when not busy; focus returns to the opener; a ref guard blocks double submit.
3. Nav: each link has explicit `aria-label`/`title` "메뉴명" or "메뉴명 N건"; visible label/count are aria-hidden to avoid duplication.
4. KPI: 공개 중인 공간 = 48 + demo approvals in this tab (subtitle shows "예시 48 + 데모 승인 N건"); other KPIs and recent reports are labeled 고정 예시, with a caption under the KPI row.
5. Login: lockout copy rewritten as planned server policy not present in the demo; states real login is unavailable and inputs are not stored/sent.
6. Overflow: `.sr-only` uses clip-path within a positioned `th`; `min-width:0`/wrapping on content; at <=1280px tables hide 접수일/지역/제공자/증빙 and keep 공간명·상태·작업 with wrapping.

### Checks (actual, follow-up)
- `npm run typecheck` pass; `npm test` 9/9 pass (6 existing + dialog focus-trap/Esc/focus-restore/inert/double-submit regression, nav names + KPI coherence, login copy).
- `npm run build` pass (JS ~282 kB / 89 kB gzip).
- Playwright against preview :4317: document.scrollWidth equals viewport for /dashboard, /reviews, /reviews/sp-101 at 390, 1280, 1440; all table-wrap overflow 0 at 390/1280. Dark /reviews loads dark/*.svg at 20/18 px. Nav aria-labels: 대시보드, 공간 검수 12건, 공간 등록 현황, 신고 센터 3건, 회원 관리.

### Still incomplete
ADM-03/05/06, detail screens, ADMIN result/lookup popups, favicon size set, GA4, privacy link; no backend/API (OpenAPI only ping; live 404), no real auth/lockout/persistence.

## Final CSS follow-up (task_961978707747): 1280 column conflict
- Conflict: the general Figma memo (711:32432) says "at <=1280 keep only core columns (공간명·상태·작업)", but the specific frame 812:7072 (design/narrow.png, 1280 collapsed sidebar) visibly keeps 접수일/지역/증빙 because they fit.
- Choice: the specific frame is the visual target. At <=1280 every designed column stays (72px sidebar, wrapping allowed). Optional columns (`.opt`) are hidden only at <=900px. Korean `keep-all` wrapping for space names applies only above 640px, so narrow phones can break names instead of overflowing.
- Only src/styles.css changed (no TS changes, so the 9 tests were not rerun). `npm run build` passes.
- Playwright on a fresh dist (own temporary preview :4327, stopped afterwards, because the reviewer preview :4317 was no longer reachable): document.scrollWidth equals the viewport and table-wrap overflow is 0 for /dashboard, /reviews and /reviews/sp-101 at 390, 1280 and 1440. Visible th counts at 1280: dashboard 6, queue 7, review 4 (same as 1440); at 390: 3/3/4. 1280 screenshot: .playwright-mcp/dash1280-final.png matches narrow.png columns.
