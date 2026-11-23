# Antigravity Independent UI/UX Review Report: Admin Web Initial Slice

**Project**: `dasi-siheung-web` (Dasi Siheung Admin Web)  
**Date**: 2026-10-26  
**Reviewer**: Antigravity UI/UX Review Dispatch (`ctx_ceaf6803402b`, Task `task_a3c2f3a11279`)  
**Implementation Dispatch**: Claude (`ctx_144dc5cb1819`, Task `task_2ac39fa84900`)  
**Web Coordination**: Codex (`ctx_475ba10edf47`, Task `task_2a53a1c411e5`)  
**Working Directory**: `/Users/woojin/orca/projects/Dasi Siheung Org/dasi-siheung-web`  
**Target Milestone**: Initial admin-web slice: ADM-00 (Login / Demo Entry), ADM-01 (Dashboard), ADM-04 (Review Queue), ADM-02 (Review Detail), Responsive Sidebar (Wide/Narrow Rail), and 404 / Unimplemented View boundaries.

---

## 1. Executive Summary

An independent, end-to-end UI/UX and accessibility evaluation was conducted on the production build of the Dasi Siheung Admin Web application running on `http://localhost:4317` (coordinated with web Codex). The inspection included rendered browser verification across 1440px desktop, 1280px narrow desktop (collapsed rail), and 390px mobile viewports under both light and dark color schemes (`prefers-color-scheme`), alongside live interaction, keyboard navigation, modal focus traps, error/retry triggers, and state reconciliation.

The implementation accurately adheres to the Figma v3 design tokens (Yanolja style) and layout specifications (`docs/orchestration/admin-web-2026-10-26/design/`). All core workflows—including form validation, mock demo entry, KPI presentation, search and status filtering, review reason validation, confirmation modal with keyboard traps, item removal, and draft persistence—are fully functional in the client runtime. In addition, previous early findings regarding modal focus return, collapsed nav screen-reader labels, static KPI transparency, lockout policy honesty, and icon asset rendering have been thoroughly addressed and verified in the live rendered DOM.

All 9 automated component and integration unit tests pass (`vitest`), and TypeScript (`tsc --noEmit`) and Vite production builds complete with exit code 0.

---

## 2. Review Environment & Methodological Distinction

In strict accordance with orchestration guidelines, all findings are explicitly separated into:
1. **Rendered Verification**: Directly observed and tested in the live rendered browser session via Chrome DevTools MCP and Playwright snapshots at `http://localhost:4317`.
2. **Code Inference**: Deduced from static analysis of `src/App.tsx`, `src/styles.css`, `src/data.ts`, and project configuration files.

### Verification Environments
- **Local Preview Server**: `http://localhost:4317` (`vite preview` serving optimized production assets from `dist/`).
- **Browser Automation Engine**: Chrome DevTools MCP runtime session.
- **Test Viewports**:
  - `1440 x 900` (Standard desktop wide layout with expanded 240px sidebar).
  - `1280 x 900` (Narrow desktop boundary with 72px collapsed icon rail).
  - `390 x 844` (Mobile viewport emulation with device pixel ratio 3).
- **Color Schemes Tested**: Light mode (`prefers-color-scheme: light`) and Dark mode (`prefers-color-scheme: dark`).
- **Static References Compared**: Figma design captures in `docs/orchestration/admin-web-2026-10-26/design/` (`login.png`, `dashboard.png`, `narrow.png`, `queue.png`, `review.png`).

---

## 3. Screen-by-Screen Detailed Assessment

### 3.1. ADM-00: Login Page (`/login`)
- **Rendered Verification**:
  - **Visual Alignment**: The login card is centered vertically and horizontally against the `--color-surface` (#f3f4f6 light / #1c1e23 dark) background with an 18px rounded card border (`--radius-card`), 48x48 app icon (`/logo.png`), bold title ("다시, 시흥 관리자"), and clear subtitle ("운영 관리자 계정으로 로그인해 주세요."). Matches `design/login.png`.
  - **Form Validation**: Submitting an empty form triggers accessible inline validation errors (`aria-invalid="true"`, `aria-describedby` linking to error text) stating "아이디를 입력해 주세요." and "비밀번호를 입력해 주세요.".
  - **Authentication Boundary & Honesty**: Entering credentials and clicking "로그인" displays an assertive live alert: `"관리자 인증 서버가 아직 연결되지 않았어요. 아래 데모로 둘러보기를 이용해 주세요."`. The password field is cleared immediately for security hygiene, while the username remains populated. No network requests are made to non-existent endpoints.
  - **Copy Honesty**: Underneath the action buttons, the helper text states: `"관리자 인증 서버가 아직 없어 실제 로그인은 할 수 없어요. 로그인 시도 제한(5회 오류 시 10분 잠금)은 서버 연동 후 적용될 예정이며 이 데모에는 없어요."` This avoids falsely claiming an active lockout policy when running without a backend.
  - **Demo Entry**: Clicking the secondary button "데모로 둘러보기" sets `sessionStorage.setItem('dasi-admin-demo', '1')` and navigates smoothly to `/dashboard`.
  - **Color Themes**: Tested in both light mode and dark mode. Contrast ratios for form text and buttons exceed WCAG AA/AAA thresholds (e.g., `#ff8c09` primary button with dark `#111418` text yields 7.58:1 contrast).

### 3.2. Global Shell & Navigation Rail
- **Rendered Verification**:
  - **Skip Link**: An accessible skip link (`<a class="skip" href="#main">본문으로 건너뛰기</a>`) is positioned at the top of the DOM. When focused via keyboard, it expands visibly at position (0,0) with high contrast, bypassing repetitive sidebar navigation.
  - **Responsive Sidebar Behavior**:
    - **Wide (>1280px)**: 240px width with brand icon, application name ("다시, 시흥"), sub-role ("운영 관리자"), text navigation labels, badge counts, and user profile box ("admin_siheung", "Admin · 데모", logout button).
    - **Narrow (<=1280px)**: Automatically collapses to a compact 72px rail. Text labels and profile details are gracefully hidden with `.wide { display: none }`. Icons remain centered, and badge counts are repositioned directly above icons.
  - **Screen Reader Navigation Accessibility**: When collapsed, each nav link maintains full descriptive accessible names via `aria-label` (e.g., `aria-label="공간 검수 12건"`, `aria-label="신고 센터 3건"`), while the visual count badge is marked `aria-hidden="true"`. This prevents screen readers from reading count-only fragments such as "12건" without context.
  - **Demo Notice Banner**: A persistent banner is rendered at the top of the main container: `"데모 모드 · 예시 데이터이며 서버와 연결되지 않았어요. 처리 결과는 이 탭에서만 유지돼요."`.
  - **Logout**: Clicking the logout icon button clears the demo session key and redirects immediately to `/login`.

### 3.3. ADM-01: Dashboard (`/dashboard`)
- **Rendered Verification**:
  - **KPI Metrics Cards**: Four KPI cards are rendered across the top:
    1. *검수 대기*: Displays live pending queue count (starts at 12) and "평균 대기 1.8일".
    2. *공개 중인 공간*: Displays count (starts at 48) and regional breakdown ("정왕 21 · 배곧 19 · 거북섬 8").
    3. *이번 주 확정 예약*: Displays 9 and explicit note "중복 확정 0건 · 고정 예시".
    4. *미처리 신고*: Displays 3 and "오늘 들어온 신고 1건 · 고정 예시".
  - **Metric Reconciliation Disclaimer**: Beneath the KPI grid, a disclaimer clarifies: `"검수 대기·공개 중인 공간은 이 탭의 데모 처리 결과를 반영하고, 그 밖의 수치와 최근 신고는 고정 예시예요."`. This prevents user confusion between dynamic in-memory counts and static demo fixtures.
  - **Queue Summary Table**: Shows the top 3 incoming queue items (접수일, 공간명, 지역, 증빙 건수, 상태, and "검수하기" link button).
  - **Recent Reports Panel**: Shows 3 recent reports with relative timestamps ("게시글 · 10분 전", "공간 · 2시간 전", "이용자 · 어제").
  - **Deep-linking**: Clicking "전체 보기" navigates to `/reviews`; clicking "검수하기" on any row deep-links directly to `/reviews/:id`.

### 3.4. ADM-04: Review Queue (`/reviews`)
- **Rendered Verification**:
  - **Header & Chips**: Renders title "공간 검수 대기" with three filter chips: "전체 12", "검수 대기 9", and "보완 제출 3" using pill buttons (`aria-pressed="true"` for active filter).
  - **Search Filtering**: The pill search box (`공간명·제공자 검색`) filters in real-time across space name and provider name.
  - **Empty State**: Entering a query with no matches (e.g., "없는검색어XYZ") renders an empty-state card with message `"조건에 맞는 공간이 없어요."` and a `"필터 초기화"` button. Clicking the button clears the search query, resets the filter to "전체", and restores the full list.
  - **Table Layout & Responsiveness**: Table headers include semantic column names. On narrower viewports, secondary columns (.opt) are collapsed while preserving primary columns (공간명, 상태, 동작) with horizontal scrolling support.

### 3.5. ADM-02: Review Detail (`/reviews/:id`)
- **Rendered Verification**:
  - **Breadcrumb Navigation**: Displays `"공간 검수 › 검수 대기 · 접수 2026.10.21"`. Clicking "공간 검수" returns to `/reviews`.
  - **Comparison Matrix**: Heading "등록 정보와 증빙 자료 대조" contains a 4-column structured table (항목, 등록 정보, 증빙 자료 내용, 결과) verifying 5 essential criteria: 제공 권한, 주소, 건물·호실, 면적 (marked with yellow warning pill "확인 필요"), and 용도.
  - **Disabled External Evidence Lookups**: Buttons for "증빙 자료 미리보기", "건축물대장 조회", and "등기사항 조회" are visibly and accessibly disabled (`disabled`, `aria-describedby`) with an explicit note: `"증빙 미리보기·공공 데이터 조회는 서버 연동 후 제공돼요."`.
  - **Decision Radio Selection**:
    - "공개 승인" (지도와 목록에 바로 공개해요)
    - "수정 요청" (코멘트와 함께 제공자에게 보완을 요청해요)
    - "공개 보류" (증빙이 부족해 비공개로 유지해요)
  - **Reason Field Validation**: When "수정 요청" or "공개 보류" is selected, a multiline reason field dynamically appears. Submitting without a reason triggers `"처리 사유를 입력해 주세요."`. Entering fewer than 10 characters triggers `"사유를 10자 이상 적어 주세요."`. Exceeding 500 characters is constrained.
  - **Confirmation Dialog**:
    - Clicking the primary action button opens an accessible modal dialog (`role="dialog"`, `aria-modal="true"`, `aria-labelledby="dlg-title"`).
    - **Focus Management**: Focus is initially directed to the "취소" button to prevent accidental confirmation.
    - **Keyboard Focus Trap**: Pressing `Tab` / `Shift+Tab` cycles focus strictly between "취소" and the confirm button; background DOM elements are marked `inert`.
    - **Escape Key & Focus Restoration**: Pressing `Escape` or clicking "취소" closes the dialog, removes `inert` from `#root`, and restores focus to the trigger button.
  - **Submission Execution & State Reconciliation**:
    - Clicking confirm updates the in-memory store: the item is marked as resolved and removed from the active queue.
    - Sidebar badge immediately decrements (e.g., from 12 to 11).
    - KPI card "검수 대기" on the dashboard updates accordingly.
    - If "공개 승인" was chosen, the "공개 중인 공간" count increments.
  - **Draft Persistence ("임시 저장")**:
    - Clicking "임시 저장" stores the current decision and reason in memory (`drafts[id]`).
    - An accessible polite toast notification ("임시 저장되었어요.") appears at the bottom center and automatically dismisses.
    - Returning to the same review preserves the drafted decision and reason.

### 3.6. Error & Loading State Resilience (`?mock=error`)
- **Rendered Verification**:
  - Navigating to `/reviews?mock=error` triggers the error boundary state.
  - Displays an alert card with role="alert", heading `"검수 목록을 불러오지 못했어요."`, and description `"잠시 후 다시 시도해 주세요."`.
  - Clicking the `"다시 시도"` button triggers store reload, successfully clearing the error and loading the data.

### 3.7. Route Boundaries & 404 Pages
- **Rendered Verification**:
  - **Non-Milestone Navigation**: Clicking `/spaces`, `/reports`, or `/members` displays an honest placeholder page inside the application shell:
    - Heading: e.g., "공간 등록 현황"
    - Subtitle: `"이 화면은 아직 구현되지 않았어요."`
    - Description: `"이번 데모는 로그인·대시보드·공간 검수만 포함해요."`
    - Action: `"대시보드로 가기"` link.
  - **Arbitrary Unknown Route**: Navigating to `/non-existent-route` displays a full 404 error page with title `"페이지를 찾을 수 없음 · 다시시흥 관리자"`, "404", "페이지를 찾을 수 없어요.", "이전 페이지" button, and "대시보드로 가기" link.
  - **Unknown Review ID**: Navigating to `/reviews/non-existent-id` renders the 404 component inside the admin shell with message `"주소가 바뀌었거나 이미 처리된 항목일 수 있어요."`.

---

## 4. Findings & Observations Matrix

| ID | Screen / Area | Nature | Description | Status / Resolution |
|---|---|---|---|---|
| **OBS-01** | Global Nav Rail (<=1280px) | Accessibility / UX | When sidebar collapses to 72px rail, count badges previously masked the section name for screen readers. | **Resolved**: Implemented explicit `aria-label="${label} ${count}건"` on nav links; verified in rendered DOM. |
| **OBS-02** | Confirm Dialog | Accessibility / Focus | Modal dismissal previously returned focus to `<body>` instead of the trigger button. | **Resolved**: Added `opener.focus()` and background `#root` `inert` trapping in `ConfirmDialog`; verified via keyboard Esc testing. |
| **OBS-03** | Login Helper Copy | UX / Copy Honesty | Helper copy previously referenced an un-enforced 5-attempt/10-minute lockout rule. | **Resolved**: Updated copy to clarify that lockout rules will apply only after backend authentication integration. |
| **OBS-04** | Dashboard KPIs | UX / Transparency | Discrepancy between dynamic queue/approval counts and static sample metrics. | **Resolved**: Added explicit disclaimer card and "고정 예시" labels on static reservation and report figures. |
| **OBS-05** | Icons | Visual Fidelity | Initial implementation utilized CSS masks which could produce color bleeding across dark mode switches. | **Resolved**: Replaced with semantic `<picture>` tags pointing directly to exact Figma SVGs (`/icons/light/` and `/icons/dark/`). |
| **OBS-06** | Browser Reload State | Architectural Constraint | Full browser page reload resets in-memory mock mutations back to initial 12 items. | **Documented Constraint**: By design for this mock milestone; no remote backend or local storage persistence was authorized. |

---

## 5. Automated Build & Behavioral Verification

Independent command-line verification was executed in the workspace root:

1. **Test Suite Execution**:
   - Command: `npm test` (`vitest run`)
   - Outcome: **PASS** (1 test file, 9 tests passed, 0 failures, duration 1.42s).
   - Test Cases Verified:
     1. `filterQueue and validateReason`
     2. `protected routes redirect to login; login validates and never authenticates`
     3. `queue filters, search and empty state`
     4. `load error shows retry that recovers`
     5. `review requires reason, confirms, and removes item from queue`
     6. `unknown routes and unknown review ids show 404`
     7. `confirm dialog traps focus, Esc closes, focus returns to opener, background inert, no double submit`
     8. `nav links keep Korean names with counts; approval updates public KPI`
     9. `login copy does not claim enforced lockout`

2. **TypeScript Typecheck**:
   - Command: `npm run typecheck` (`tsc --noEmit`)
   - Outcome: **PASS** (Exit code 0, no diagnostics or type errors).

3. **Production Build**:
   - Command: `npm run build` (`tsc --noEmit && vite build`)
   - Outcome: **PASS** (Exit code 0).
   - Distribution Output:
     - `dist/index.html`: 0.83 kB (gzip: 0.45 kB)
     - `dist/assets/index-DMc_ckpS.css`: 11.17 kB (gzip: 2.85 kB)
     - `dist/assets/index-eky1Wh-y.js`: 281.90 kB (gzip: 89.21 kB)

---

## 6. Boundary & Compliance Verification

- **Backend / Authentication Scope**: Verified that the frontend makes no calls to non-existent admin API endpoints. OpenAPI check confirms only `/api/v1/system/ping` was ever specified; live server returns 404. The app cleanly simulates mock data and explicit demo access without inventing unauthorized endpoints.
- **File System Discipline**: All inspection was carried out within `/Users/woojin/orca/projects/Dasi Siheung Org/dasi-siheung-web`. No files outside this web root were touched.
- **Asset Integrity**: All static assets (`/logo.png`, `/icons/light/*.svg`, `/icons/dark/*.svg`, `/robots.txt`) exist locally and are served directly from `public/` and `dist/`. No remote Figma hotlinks or unauthorized third-party CDNs are utilized.

---

## 7. Conclusion & Recommendation

The initial admin-web slice fulfills all UI/UX, responsive, accessibility, and functional requirements outlined in the milestone brief and working agreement. The application is visually polished, handles edge and error states gracefully, and maintains honest boundaries regarding backend integrations.

The implementation is recommended for acceptance for the initial milestone. Subsequent milestones will incorporate backend OpenAPI endpoints, real authentication/authorization, and the remaining ADM-03, ADM-05, and ADM-06 functional modules.
