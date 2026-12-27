# AGENTS.md — 다시, 시흥 관리자 웹 (`dasi-siheung-web`)

시흥 정왕동·거북섬·배곧의 빈 상가를 팝업·전시·체험 공간으로 연결하는 **다시, 시흥** 운영팀용 관리자 웹(SPA)입니다.
React 19, TypeScript 5.9, React Router 7, Vite 8, Vanilla CSS(Figma 디자인 토큰), Vitest 5 + Testing Library + jsdom으로 구성되어 있으며 Vercel(`vercel.json` SPA rewrite, CLI 수동 배포)에 배포합니다.

## 기존 작업 합의 및 참조 구조

이 파일이 모든 AI 에이전트(Antigravity·Claude·Gemini·Codex 등)의 단일 원본이며, `CLAUDE.md`와 `GEMINI.md`는 `@AGENTS.md`로 이 문서를 참조합니다. 워크플로·브랜치·모델 상세는 [docs/workflow/BRANCHING.md](docs/workflow/BRANCHING.md), [docs/workflow/AI_ORCHESTRA.md](docs/workflow/AI_ORCHESTRA.md), [docs/workflow/model-routing.json](docs/workflow/model-routing.json), [ANTIGRAVITY.md](ANTIGRAVITY.md)를 함께 읽습니다.

- **작업 소유권과 모델 운영**: Lee Woojin이 관리자 `ADM00–06`·상세·404 범위를 담당하며, 최신 기준은 `frontend-definition.txt`(2026-10-25)와 Figma v3(`twRqxJHU5E51kuZMdH6xjD`)입니다. 2026-10-27 6모델 오케스트라 정책이 과거 고정 작성자 역할을 대체하며, 단일 조정자가 작업·브랜치·증거 기록을 관리하고 Task별 단일 파일 소유자가 쓰기 권한을 가집니다. 보고서 전용 검토·조사 배정에서는 지정된 보고서 파일 외 소스를 수정하지 않습니다.
  - Claude: 공급자 확인 후 지정된 `Sonnet5.5`/`Opus5.5` 셀렉터·effort(일반 구현 `medium`, 고난도 `high`) 사용.
  - Google: `gemini-3.8-flash`(범위가 명확한 조사·초안)와 `gemini-4-argon`(사용자 표기 `agron`→Argon, 깊은 독립 검토) 사용. 공식 thinking level(`low`/`medium`/`high`)과 로컬 어댑터 실효 전달을 확인하며 CLI 플래그를 지어내지 않음.
  - 기존 문서의 전역 설정 변경 금지·무단 모델 전환 금지·비-Orca 서브에이전트 금지·별도 승인 없는 커밋/푸시/병합/삭제 금지 조항 중 아래 새 작업 규칙(1, 7, 8, 9, 10, 12, 13)과 충돌하는 항목은 삭제하지 않고 팀 합의로 정리합니다.
- **작업 경계와 디자인·패키지 원칙**: 할당된 웹 루트/하위 디렉터리 안에서만 작업합니다. 기존 미커밋 파일을 보존하고, 미커밋 변경이 다른 브랜치 스냅샷에 존재한다고 주장하지 않습니다. UI 수정 전 `figma-design-to-code`와 Figma 고해상도 레퍼런스(`docs/orchestration/admin-web-2026-10-26/design/`)·스크린샷을 참고하되 정적 에셋은 제공본을 그대로 씁니다. npm 작업은 로컬 캐시(`.npm-cache`)를 사용하며 호환 패키지 버전과 검사 결과를 사실대로 기록합니다.
- **보존된 과거 이력(현재 활성 권한 아님)**: 1차 마일스톤(`docs/orchestration/admin-web-2026-10-26/scope.md`, `implementation.md`) 및 2026-10-27 백엔드 ping 연동(`docs/orchestration/backend-integration-2026-10-27/plan.md`) 기록은 과거 이력이며, 현재 코드는 실서버 관리자 API 16개 경로까지 연동된 상태입니다.

## 구조와 의존 방향

`src/`는 단일 디렉터리 평면 구조이며 순환 의존이 없습니다(graphify AST 기준 확인).

- **진입·라우팅·데모**: `src/main.tsx` → `src/App.tsx` (`/login`, `/dashboard`, `/reviews`, `/reviews/:id`, `/spaces`, `/reports`, `/inquiries`, `/members`, `/faqs`, `*` 404). `Protected`와 `Pick`이 실서버(`Live*`)와 데모(`Demo*`/예시)를 분리합니다.
- **실서버·관리 화면**: `src/Live.tsx`(대시보드·공간 검수·등록 현황/상권 테마), `src/Reports.tsx`, `src/Members.tsx`, `src/Faqs.tsx`, `src/Inquiries.tsx`, `src/ServerConnection.tsx`
- **공용 UI·표시 보조**: `src/ui.tsx`(`Shell`, `ConfirmDialog`, `Badge`, `Icon`, `useToast`, `useTitle`, `Pending`, `NotFound`), `src/useModalFocus.ts`, `src/liveFormat.ts`, `src/styles.css`
- **세션·API·데이터**: `src/sessionContext.tsx` → `src/session.ts`(`AdminSession`) → `src/adminApi.ts`(`callApi`, `adminEndpoints`, 런타임 파서, `ApiError`, `safeHttpUrl`) → `src/systemApi.ts`(`apiBaseUrl`, `checkSystemConnection`). `src/data.ts`는 데모 전용 데이터와 공용 사유 검증 상수(`DECISIONS`, `REASON_MAX_LENGTH`, `validateReason`)를 제공합니다.
- **테스트 지원**: `src/testSupport.ts`(픽스처 `docs/orchestration/admin-api-2026-11-04/fixtures/` 참조), `src/setupTests.ts`
- **의존 방향**: 화면 → `sessionContext`/`ui`/`liveFormat`/`data` → `session`/`adminApi` → `systemApi`. (`src/Reports.tsx`는 대시보드 무효화를 위해 `src/Live.tsx`의 `useLive`를 참조합니다.)

## 설치 · 실행 · 테스트 · 린트 명령

잠긴 패키지(`package-lock.json`)의 실제 요구 Node 버전은 `^22.22.2 || ^24.15.0 || >=26.0.0`(`vitest 5.0.5`, `jsdom 30.1.3`)입니다.

- **실행해 확인한 명령** (Node `v26.8.2`, npm `11.19.1`):
  - `npm ci --cache .npm-cache` — 워크트리 내 의존성 설치 확인
  - `npm run typecheck` — `tsc --noEmit` 통과 (`strict`, `noUnusedLocals`, `noUnusedParameters`)
  - `npm test` — `vitest run` 통과 (테스트 파일 11개, 249건)
  - `npm run build` — `tsc --noEmit && vite build` 통과 (`dist/` 번들 생성)
  - `graphify extract . --code-only && graphify cluster-only . --no-label` — 로컬 AST 지식그래프 생성(유료 API 미사용)
- **실행하지 못한 명령 / 미설정 항목**:
  - `npm run dev` — 개발 서버(`http://localhost:5173`), 미실행
  - `vercel deploy --prod` — 수동 프로덕션 배포 명령(배포 금지로 미실행)
  - `qa/security-e2e/` 스크립트 — Playwright/MCP 브라우저 점검 도구, 미실행
  - **린트·포매터**: ESLint·Prettier 미설정(`package.json`에 `lint` 스크립트 없음; `src/Live.tsx`의 `eslint-disable` 주석은 현재 비활성)

## 지켜야 할 도메인 규칙

- **메모리 전용 세션**: 액세스/리프레시 토큰은 `AdminSession` private 필드에만 보관합니다. Web Storage·URL·로그·React state에 저장하지 않으며, 로그인 비밀번호는 제출 직후 비웁니다. `ADMIN` 역할만 세션을 허용합니다.
- **실서버·데모 완전 분리**: 실서버 세션과 데모(`sessionStorage['dasi-admin-demo']`)를 섞지 않습니다. 실서버 호출 실패 시 데모 데이터로 폴백하지 않습니다. 모의 데이터·로그인·민감 결정은 화면에 명시합니다.
- **변경 요청 안전성**: `ApiError.outcomeUnknown`인 변경 요청은 자동 재전송하지 않습니다. 401 재발급은 단일 비행(`refreshing`)으로 회전하며 안전이 확인된 경우에만 1회 재시도합니다.
- **공간 검수·메모 규칙**: 공개 승인(`APPROVE`)은 증빙 1건 이상 및 체크리스트 5개 모두 확인해야 가능합니다. 반려·보류 사유와 신고 처리 메모처럼 제공자/외부에 노출될 수 있는 입력에는 내부 정보나 신고자 정보를 적지 않습니다.
- **외부 URL·환경변수·보안**: 서버가 내려주는 링크·사진·증빙 URL은 `safeHttpUrl`로 `http:`/`https:`만 엽니다. `VITE_*` 변수에 비밀값을 넣지 않습니다. 로컬 실험 시 기본값(운영 API) 대신 `.env.local`에 로컬 백엔드를 지정합니다. 인증·권한·입력 검증·의존성·배포 설정을 바꿀 때는 보안 점검을 거칩니다.

## 건드리면 안 되는 것

- 형제 저장소(`dasi-siheung-backend`, `dasi-siheung-android`, `dasi-siheung-ios`, 인프라/문서 레포) 및 Android 워크트리, Figma/Notion/Google Docs는 읽기 전용입니다. 이용자 기능은 수정하지 않습니다.
- 부모/전역 설정 변경, 비밀값 복사, 심볼릭 링크 탈출을 금지합니다.
- `src/testSupport.ts`가 참조하는 `docs/orchestration/admin-api-2026-11-04/fixtures/`와 Figma 원본 SVG(`public/icons/{light,dark}/`), 과거 작업 기록(`docs/orchestration/`, `teams.json`)을 임의로 삭제·변조하지 않습니다.
- `main`·`test` 직접 푸시, force push, 기록 재작성, 별도 승인 없는 운영 배포(`vercel deploy --prod`)를 금지합니다.

## 알려진 문제 (코드 확인 기준)

- **응답 파서 제약**: `src/adminApi.ts`의 `parseReportItem`이 `targetSummary`, `ownerId`, `ownerName`, `ownerStatus`, `detail`을 non-null로 강제하고, `parseInquiryItem`이 `memberRole`을 `'USER' | 'PROVIDER'`만 허용해 해당 값이 다르거나 `null`인 항목이 섞이면 목록 전체가 실패합니다.
- **회원·신고 UI 결함**: `src/Members.tsx`의 실서버 이용 정지는 확인 창 없이 즉시 실행되며, 정지 해제 실패 오류가 `inert` 뒤 본문에만 표시됩니다. `src/Members.tsx`·`src/Reports.tsx`는 `outcomeUnknown` 재전송 잠금이 빠져 있습니다.
- **신고 화면 경쟁·포커스·집계**: `src/Reports.tsx`의 다시 시도가 `AbortSignal` 없이 호출돼 필터 전환 시 늦은 응답이 목록을 덮어쓸 수 있고, 조회 중 버튼 비활성화로 상세 모달 종료 후 포커스가 유실될 수 있으며, 상태별 건수는 현재 페이지 기준입니다.
- **검수·대시보드 표시 불일치**: `src/Live.tsx` 검수 상세에 제공자 ID가 없어 `src/Members.tsx` 안내와 불일치하며 사진은 첫 장만 표시합니다. `README.md`에는 대시보드에 답변 대기 문의 수가 적혀 있으나 `src/adminApi.ts`·`src/Live.tsx` 대시보드에는 없고, `src/Live.tsx`에 신고 목록이 API에 없다는 과거 안내 문구가 남아 있습니다.
- **문서·환경 불일치**: `README.md`는 Node 20 이상이라 적혀 있으나 잠긴 `vitest`/`jsdom`은 `^22.22.2 || ^24.15.0 || >=26.0.0`을 요구하며 `package.json`에 `engines`가 없습니다. `.env.example`과 `src/systemApi.ts`의 기본 `VITE_API_BASE_URL`이 운영 서버를 가리킵니다.

## 작업 규칙

1. 구현, 개선, 수정 등 작업 진행은 로컬과 원격에 브랜치/워크트리(반드시 프로젝트 폴더 `.worktrees` 밑에 만들 것) 개설 후 진행.
2. 모든 코드는 '클린아키텍처'와 'SOLID' 원칙을 절대 준수할 것. (아키텍처는 일류적 구성이어야 함.)
3. 설계상 필요한(타당한) 경우를 제외하고 중복구현을 절대 금지함.
4. advisor 및 code-review를 적극 활용해 2번 원칙과 코드 품질을 유지할 것. 리뷰는 변경 전체를 한 번에 하고, 지적 사항을 모두 고친 뒤 고친 부분만 다시 확인할 것. (600줄이 넘어가는 파일은 미준수 의심해볼 것.)
5. 작업 범위를 축소하거나 미루지 말 것. 발견한 결함은 모두 근본 수정. 새 기능은 추가하지 말고 보고.
6. 규칙은 메모리가 아닌 구조(테스트·훅·검사)로 강제할 것.
7. 해당 브랜치를 각 단계별로 커밋(커밋은 항상 원격도 함께)/푸시. (원격 레포가 없는 경우 private 레포 생성)
8. 끝나면, 전체 CI를 통과시킨 뒤 PR로 묶어 메인으로 머지 후 배포·검증. (배포 설정이 되어 있지 않으면 무시) 테스트 합격 여부를 시간·속도나 재실행에 기대지 말 것.
9. 마무리로 해당 브랜치와 워크트리를 로컬·원격 모두 제거(로컬 브랜치 폴더 포함). graphify 지식그래프 갱신.
10. 작업은 의존관계를 파악해 워크플로우 및 다중 에이전트를 활용할 것. (의미없는 대기 시간 최소화)
11. 스킬을 적절하게 활용할 것. (필수: graphify[`graphify-out`은 `.gitignore`에 추가] / 선택: hallmark, Impeccable, unslop, cloudflare/security-audit-skill)
12. 깃허브 CI 사용 금지. (배포를 위한 Caddy 정도만 허용)
13. Paseo Advisor(/paseo-advisor, [Advisor])는 사용자가 별도로 지정하지 않으면 Advisor(Claude)를 우선 사용한다. Claude 사용 불가·한도 초과·서비스 오류일 때만 동일한 요청으로 Advisor Fallback(GPT)을 한 번 호출하고 전환 사실을 알린다. 거절·취소·권한 대기 시에는 전환하지 않는다.

## 이 프로젝트에 적용할 때

- **계층 매핑 (규칙 2)**: 현재 `src/` 평면 구조에서 화면/UI(`App`, `Live`, `Reports`, `Members`, `Faqs`, `Inquiries`, `ServerConnection`, `ui`, `useModalFocus`, `liveFormat`) → 애플리케이션 세션(`sessionContext`, `session`) → 인프라/API·검증(`adminApi`, `systemApi`, `data`) 순으로 의존합니다. 새 기능이나 리팩터링 시 화면 파일에서 API 파싱·비즈니스 규칙·포맷팅을 분리하세요.
- **중복 정리 대상 (규칙 3)**: 모달 포커스 트랩 5곳(`src/ui.tsx`, `src/Faqs.tsx`, `src/Reports.tsx`, `src/Members.tsx`, `src/Inquiries.tsx`), 목록 로더(`src/Live.tsx`의 `useLoader` vs 각 화면 자체 구현), 날짜 포맷(`src/liveFormat.ts` vs `src/Reports.tsx`·`src/Members.tsx`), 정지 기간 선택지(`src/Reports.tsx`, `src/Members.tsx`).
- **600줄 초과 파일 (규칙 4)**: `src/Reports.tsx`(842), `src/Live.test.tsx`(813), `src/Members.tsx`(756), `src/Faqs.tsx`(722), `src/Live.tsx`(701), `src/adminApi.ts`(625), `src/Faqs.test.tsx`(601) — 수정 시 책임 분리를 우선 검토하세요.
- **로컬 검사 vs 미구축 검사 (규칙 6·8·12)**: 이 저장소에는 `.github/` GitHub Actions 워크플로가 없습니다(규칙 12 충돌 없음). "전체 CI"에 해당하는 로컬 검증 명령은 `npm run typecheck && npm test && npm run build`입니다. 아직 없는 검사는 ESLint/포매터, 파일 줄 수·의존 방향 가드, Git `pre-commit`/`pre-push` 훅, `package.json`의 `engines` 강제입니다.
- **브랜치·머지·배포 주의 (규칙 1·7·8·9)**: 기본 브랜치는 `develop`입니다(`docs/workflow/BRANCHING.md`는 `develop`→`test`→`main` 승격과 별도 승인 정책을 둡니다). Vercel은 Git 자동 배포가 아니므로 PR 머지만으로 배포되지 않습니다.
- **스킬 적용 (규칙 11)**: 필수 `graphify`(`graphify extract . --code-only && graphify cluster-only . --no-label`, `graphify-out/`은 `.gitignore` 등록). 웹 UI가 있으므로 `hallmark`, `Impeccable`, `unslop`이 해당합니다(단 Figma 시안 준수가 우선). 인증·권한·외부 URL·배포 설정 변경 시 `cloudflare/security-audit-skill`을 사용하세요.
