What this repo does: This is a browser console for administrators to review spaces, handle reports and inquiries, manage FAQs, and suspend accounts. Live mode calls the backend; demo mode uses local sample data. I assumed a small operations team with several admins working at once, and lists that can grow past 20 inquiries and 50 reports; these are audit assumptions, not measured traffic.

# 독립 코드 감사 · 2026-11-17

Production audit: 62/100, Risky. 운영 신고 누락과 변경 요청의 불확실한 결과 복구를 먼저 해결해야 한다. 점수는 로컬 증거 기반의 우선순위 판단이며 인증·실서버 검증 또는 릴리스 승인이 아니다.

## 범위와 권한

Task task_671ba9af4f6b / Dispatch ctx_b805abe6ed17. report-only 독립 검토자로 이 보고서만 작성했다. 소스·설정·테스트 수정, 설치, 커밋/push/배포, 외부 서버 쓰기는 하지 않았다. 테스트/빌드 캐시는 허용 범위다. 요청 모델 codex 기본, 실제 제공사 모델/effort attestation은 미확인이다. 추가 에이전트 없음; lifecycle은 Orca 자동 종료 소유다.

AGENTS.md, docs/workflow/BRANCHING.md, AI_ORCHESTRA.md 및 .agents/skills/ecc-production-audit/SKILL.md를 읽어 적용했다. 후속 Task task_2f717d76c8e0 / Dispatch ctx_e6c9af4352e9에서 **Ponytail 5.3.3 full 및 ponytail-audit를 추가 적용**했다. 읽은 원문은 `/Users/woojin/.codex/plugins/cache/ponytail/ponytail/5.3.3/skills/ponytail/SKILL.md`와 `/Users/woojin/.codex/plugins/cache/ponytail/ponytail/5.3.3/skills/ponytail-audit/SKILL.md`다. 사용자가 요청한 설치는 코디네이터의 선행 작업이며 이 검토자는 추가 설치·훅 신뢰 승인·에이전트 실행을 하지 않았다. 원 감사 당시 미적용 상태는 이 후속 적용으로 갱신한다.

실제 현재 브랜치는 feature/vercel-deploy, HEAD 20ebe0005bc048e4bf9678a9f2b5f09e3d1bf8c7 이다. 지침의 역사적 feature/admin-web-initial과 다르며 체크아웃은 변경하지 않았다. 시작 시 미커밋 src/App.tsx, src/adminApi.ts, src/ui.tsx 및 신규 src/Inquiries.tsx, src/Inquiries.test.tsx, public/icons/{dark,light}/message.svg를 현재 작업 트리 기준으로 포함·보존했다.

## Must fix

정적 제어 흐름으로 확인한 결함/조건부 위험이다. 현재 서비스에서 발생했다는 관찰이나 브라우저 재현 증거는 아니다. 1~7은 해당 기능을 운영할 때 먼저 수정한다.

### 1. P1 · 신고 51번째 이후를 조회할 수 없다
- **역할:** 운영 신고 전체를 조회하고 상태별로 처리하는 목록이다.
- 위치: src/Reports.tsx:714 및 425(클라이언트 필터), 422(건수).
- **문제 / 발생 조건:** 서버 전체 신고가 50건을 초과한다. page=0,size=50만 요청하고 page.hasNext/totalElements를 버린다.
- **미수정 영향:** 51번째 이후 신고는 상태·대상·검색 필터 어디에서도 나타나지 않는다. 화면의 전체/대기 건수도 첫 페이지 기준이어서 운영자가 미처리 신고를 놓친다.
- **최소 수정:** 기존 adminEndpoints.reports의 page/status/targetType 인자와 LiveQueue의 페이지 패턴을 재사용한다. page/hasNext를 버리지 말고 페이지 이동을 제공하며 검색·카운트가 현재 페이지 기준인지 명시한다. 정확한 전체 상태별 카운트가 필요하면 그 계약을 별도 확인한다. 51건 이상에서 후속 페이지의 대기 신고를 찾는 검증이 필요하다.

### 2. P1 · FAQ 추가의 결과 불명 상태에서 중복 생성을 허용한다
- **역할:** 사용자 앱에 노출할 질문과 답변을 생성하는 변경 요청이다.
- 위치: src/Faqs.tsx:554, 566, 273 및 src/adminApi.ts:484.
- **문제 / 발생 조건:** POST 생성이 서버에서 완료됐지만 응답이 네트워크/타임아웃/파싱 오류로 사라진다.
- **미수정 영향:** 클라이언트는 outcomeUnknown=true를 제공하지만 화면은 일반 실패만 표시하고 busy를 풀어 같은 폼을 재제출할 수 있다. 사용자가 다시 누르면 동일 질문이 추가될 수 있다. 자동 재전송은 없지만 수동 재전송의 안전 장치도 없다.
- **최소 수정:** 결과 불명 시 생성을 잠그고 목록 재조회/결과 확인을 요구하거나 서버의 idempotency 계약을 마련한다. 문의/제재/신고도 결과 불명 복구 안내가 일관되지 않으므로 별도 확인한다.

### 3. P2 · 대기 문의 답변 후 다음 페이지에서 항목이 빠진다
- **역할:** 대기 문의 목록에서 답변한 항목을 제거하고 다음 페이지를 붙인다.
- 위치: src/Inquiries.tsx:226, 229, 230, 209.
- **문제 / 발생 조건:** 대기 문의가 21건 이상이고 첫 20건을 불러온 뒤 하나에 답변하고 더 보기를 누른다.
- **미수정 영향:** 서버 대기 목록에서 항목이 삭제돼 offset이 이동하는데 next=1은 유지된다. 예: 1~21 중 1에 답하면 서버 page1 offset20은 비고 21번 문의를 건너뛴다. 전체를 다시 열기 전까지 미답변 문의가 누락된다.
- **최소 수정:** 답변 후 첫 페이지부터 재조회하고 paging을 초기화하거나 서버 cursor 계약을 사용한다. 21건/답변/더 보기 순서로 검증한다.

### 4. P2 · 테마 저장 성공 후 재조회 실패 시 편집이 계속 잠긴다
- **역할:** 검수 화면에서 테마를 저장하고 서버 값을 다시 읽는다.
- 위치: src/Live.tsx:379, 397, 645.
- **문제 / 발생 조건:** theme PUT 성공 뒤 onSaved의 GET 실패 또는 이전 테마가 반환된다.
- **미수정 영향:** 성공 경로는 busy를 풀지 않고 key 변경에만 의존한다. key가 기존 값 그대로이면 같은 컴포넌트가 유지돼 '저장 중…'과 disabled가 남는다. 상위 새로고침이 성공하여 key가 바뀌거나 화면을 다시 열어야 복구된다.
- **최소 수정:** PUT 반환 상세를 즉시 반영하거나 후속 GET 결과와 무관하게 안전한 잠금 해제/재조회 복구 상태를 둔다. 기존 Live.test.tsx:426은 PUT 성공+GET 성공 및 PUT 오류만 검증한다.

### 5. P2 · 신고 상세 실패를 조용히 목록 자료로 대체한다
- **역할:** 목록에서 선택한 신고의 증거와 최신 상태를 확인한다.
- 위치: src/Reports.tsx:443, 449.
- **문제 / 발생 조건:** 상세 GET이 403/네트워크/404로 실패하나 목록에 PENDING 자료가 있다.
- **미수정 영향:** 오류 안내 없이 사진 없는 이전 목록 자료로 조치 양식을 열어 최신 상세 확인이 된 것처럼 보인다. 서버 권한 우회가 증명된 것은 아니지만 운영 판단에 필요한 증거 확인 실패가 가려진다.
- **최소 수정:** 상세 오류를 표시하고 재조회 성공 전 조치를 막는다. 목록 요약과 상세 데이터 상태를 구분한다.

### 6. P2 · FAQ 삭제 실패 Promise가 처리되지 않는다
- **역할:** 삭제 확인 버튼이 API 실패를 화면에 전달해야 하는 경로다.
- 위치: src/Faqs.tsx:288, 293 및 src/ui.tsx:153.
- **문제 / 발생 조건:** deleteFaq가 일반 네트워크/서버 오류로 reject한다.
- **미수정 영향:** handleDeleteConfirm은 finally만 있고 catch가 없어 ConfirmDialog 이벤트에서 rejection이 처리되지 않는다. 컨테이너 toast는 있지만 모달 내 실패/복구 상태 없이 재실행 가능해진다.
- **최소 수정:** 삭제 핸들러에서 오류를 잡아 모달에 표시하고 결과 불명이면 목록 확인을 요구한다.

### 7. P2 · 기존 보안 QA의 사유 길이 판정이 현재 계약과 다르다
- **역할:** 브라우저 QA가 사유 입력의 유효 범위를 판정한다.
- 위치: qa/security-e2e/qa.mjs:111, 114; src/data.ts:460.
- **문제 / 발생 조건:** Q1 실행 시 9자 사유로 보류한다. 현재는 비어 있지 않으면 허용되고 최대 1000자다.
- **미수정 영향:** Q1은 9자 및 501자를 거부해야 통과하므로 정상 구현을 FAIL로 판정한다. 첫 확인 대화상자가 열린 뒤 다음 동작에도 영향을 줄 수 있다.
- **최소 수정:** 공백/1000자/1001자 경계로 바꾸고 케이스마다 대화상자를 정리한다. 이번에는 해당 브라우저 스크립트를 실행하지 않았다.

## Should fix

### 8. P3 · 문의 직접 URL이 로그인 후 보존되지 않는다
- **역할:** 로그인 전 원래 목적지를 복원하는 허용 경로 목록이다.
- 위치: src/App.tsx:123, 162, 511.
- **문제 / 발생 조건:** 로그아웃 상태에서 /inquiries 접근 후 로그인한다.
- **미수정 영향:** 보호 라우트는 from=/inquiries를 저장하지만 SAFE_DESTINATION에 inquiries가 없어 대시보드로 간다.
- **최소 수정:** 허용 경로에 inquiries를 추가하고 직접 URL 로그인 복귀를 검증한다.

### 9. P3 · MCP 응답 누락 시 요청이 정산되지 않는다
- **역할:** QA 스크립트가 MCP 자식 프로세스의 응답을 기다리는 통신 도구다.
- 위치: qa/security-e2e/mcp-client.mjs:27, 31.
- **문제 / 발생 조건:** 자식 프로세스가 응답 전에 종료하거나 RPC 응답을 주지 않는다.
- **미수정 영향:** pending Promise에 timeout/error/exit rejection이 없다. 프로세스가 살아서 응답만 누락되면 계속 대기하고, 프로세스 종료로 이벤트 루프까지 비면 Node가 미완료 top-level await로 종료할 수도 있다. 항상 무한 대기한다는 이전 표현은 과도했다.
- **최소 수정:** 프로세스 error/exit와 요청 timeout에서 pending을 reject하고 finally로 정리한다.

### 10. 모달 포커스 처리 5곳의 중복 (P3 · 유지보수)
- **역할:** `src/ui.tsx:116`, `src/Faqs.tsx:44`, `src/Members.tsx:36`, `src/Reports.tsx:51`, `src/Inquiries.tsx:59`가 앱 루트를 inert로 잠그고, Tab을 모달 안에 두고, 닫을 때 포커스를 복원한다.
- **문제:** 같은 정리·복원 코드가 5곳에 복제돼 있다. 예를 들어 링크도 포함하는 문의 모달의 `a[href]` 규칙과 버튼만 찾는 확인 모달의 규칙이 다르므로 포커스 버그 수정 때 한 곳만 고치면 다른 모달에 남을 수 있다. 현재 모든 모달이 고장났다는 주장은 아니다.
- **최소 수정:** 다음 접근성 수정 시 inert/복원 부분부터 ui.tsx의 작은 공용 훅으로 옮긴다. 최초 포커스 대상과 사진 확대 Escape 동작은 각 모달에 남기고, 거대한 범용 Modal 프레임워크나 새 패키지는 추가하지 않는다.
- **미수정 영향:** 당장 데이터 손상은 없지만 동일 수정과 테스트를 여러 파일에서 유지해야 한다. 공용화할 경우 기존 Escape/Tab/복원 테스트를 보존하고 링크가 있는 문의와 사진 확대가 있는 신고를 별도로 확인한다.

## Ponytail 재검토: 반증과 확신

| 번호 | 반증을 위해 확인한 것 | 최종 확신 / 경계 |
|---|---|---|
| 1 | adminEndpoints가 페이지를 지원해도 LiveReports가 후속 요청을 하는지 확인 | 높음: 화면이 page=0만 호출. 전체 신고가 50건 이하인 동안은 드러나지 않는다. |
| 2 | callApi/세션이 자체 재전송을 막고 폼이 오류를 잡는지 확인 | UI 복구 누락은 높음, 실제 중복 생성은 조건부: 서버 중복 방지 계약은 미확인. busy는 요청 중만 보호하고 결과 불명 뒤에는 보호하지 않는다. |
| 3 | requestSeq가 삭제 후 offset 이동까지 해결하는지 확인 | 높음: seq는 늦은 응답만 버리며 next는 유지된다. 정상 offset 서버와 21건 가정에서 재현 가능. |
| 4 | 부모 disabled 또는 key가 busy를 풀어주는지 확인 | 높음: GET 성공으로 테마 key가 바뀌면 정상 복구한다. GET 실패/기존 값이면 key가 유지돼 해당 경로에서만 잠긴다. |
| 5 | 상세 fallback이 데모 전용인지, 폼을 막는지 확인 | 높음: LiveReports에도 공통 적용. 유효한 목록이 있다고 해도 상세 오류가 가려지는 사실은 남는다. 보안 권한 우회 증거는 없다. |
| 6 | LiveFaqs가 toast 후 오류를 삼키는지 확인 | 높음: FAQ_NOT_FOUND는 예외적으로 정상 처리하지만 일반 실패는 rethrow하고 클릭 핸들러까지 catch가 없다. React가 이벤트 Promise를 오류 UI로 처리한다고 가정하지 않는다. |
| 7 | validateReason 및 DOM maxLength가 500자 규칙인지 확인 | 높음: 현재 최대 1000/최소 비공백이다. Q1은 정상 입력을 거부해야 통과하는 옛 판정이다. |
| 8 | 실제 /inquiries 라우트와 from 보존을 함께 확인 | 높음: 라우트는 있고 SAFE_DESTINATION에만 빠짐. 외부 redirect 취약점으로 확대하지 않는다. |
| 9 | 자식 종료 시 Node 실행 특성으로 반증 | 높음: 요청 미정산은 확인, 항상 hang이라는 결과는 철회. 종료 방식은 열린 핸들 유무에 달림. |
| 10 | 각 모달의 서로 다른 필드/사진 동작 확인 | 중복 존재는 높음, 추출 가치 판단은 보통. 다른 업무 양식을 합칠 이유는 없으며 현재 실패 결함과 구분한다. |

## 주요 흐름과 규모 판단

- `main.tsx → App → Protected → Pick`에서 세션 또는 명시적 demo 선택으로 화면을 고른다. 인증 토큰은 AdminSession 메모리에만 두고 demo 표식만 sessionStorage에 둔다. 실서버 실패 시 demo로 자동 대체하지 않는다.
- 로그인 폼 → session.login → callApi → token/member 파서 → ADMIN 게이트 순서다. 인증 요청은 POST JSON이며 토큰은 이후 Authorization 헤더로 보낸다. 로그아웃은 즉시 로컬 상태·진행 요청을 정리하고 refresh 폐기는 최선 노력이다.
- 대시보드/큐/공간 목록 → adminEndpoints → session.request → 서버 페이지/런타임 파서 → UI 순서다. 검수는 상세 GET과 증빙 URL 확인 → 5개 체크 → 결정 확인 → POST → 목록/집계 갱신이다. 테마 PUT은 별도 경로이며 #4의 복구 차이가 있다.
- 신고/문의는 목록 → 상세 → 조치/답변 POST → 로컬 목록 갱신이다. 동시 관리자 변경은 서버 409 등 계약이 최종 결정하며 #3/#5처럼 로컬 목록과 최신 상세를 혼동하지 않아야 한다. FAQ는 공개 목록 GET에 관리자 POST/PUT/DELETE를 더하고 회원 조치는 ID 입력으로 suspend/unsuspend POST를 보낸다.
- 이 규모에서 페이지 20/50건의 렌더링이나 FAQ의 filter/map은 병목 증거가 없다. 먼저 보이는 데이터 누락을 고친다. 모든 데이터를 브라우저로 한꺼번에 모으는 해결책은 신고가 커질 때 잘못되므로 페이지 UI를 우선한다. 여러 탭 세션을 공유해야 한다는 요구가 없으므로 전역 토큰 저장소를 추가하지 않는다.

## 테스트 누락과 불필요한 복잡성 판단

- `Reports.test.tsx:340`의 live fixture는 `hasNext:false`라 #1을 잡지 못한다. 51건을 가진 가짜 서버에서 2페이지 항목을 찾아 처리할 수 있는 테스트 하나가 필요하다.
- `Inquiries.test.tsx:16`의 page helper도 항상 page=0/hasNext=false다. 21건에서 답변 후 마지막 한 건이 계속 조회되는 테스트가 #3에 직접 대응한다.
- `Faqs.test.tsx:331,446`은 정상 CRUD 및 이미 삭제된 항목 복구를 다루지만 생성 완료 뒤 응답 유실과 일반 삭제 rejection을 다루지 않는다. 서버 기록은 생성됐는데 fetch는 실패하는 가짜 응답으로 #2를, 삭제 rejection을 내고 모달 오류가 보이는 검증으로 #6을 확인한다.
- `Live.test.tsx:426`에 PUT 성공 후 GET 실패를 추가하면 #4를 잡을 수 있다. 기존 정상 성공/PUT 409 검증을 그대로 유지한다. #5는 상세 GET reject 뒤 조치 양식이 활성화되지 않는 검증이 필요하다.
- 세션의 epoch(이전 로그인 응답 구분), 단일 refresh 공유, 제한적 401 재전송 및 런타임 파서는 보안/중복 쓰기를 막는 역할이 있다. 길다는 이유로 없애지 않는다. SessionDeps/Requester는 FakeServer 및 세션 테스트에서 쓰이는 경계이므로 구현 하나라는 이유로 삭제하지 않는다.
- UI의 `key` 변경을 저장 잠금 해제 수단으로 쓰는 #4는 불필요하게 생명주기에 의존하는 복잡성이다. 반환 상세 반영 또는 명시적 완료 상태가 더 직접적이다. 모달 #10을 제외한 다른 공용 상태관리·HTTP 프레임워크 도입 근거는 없다.
- `systemApi`와 `adminApi`는 둘 다 fetch를 하지만 공개 ping의 계약/오류와 인증 API의 결과불명 처리가 다르다. 단순 중복이라는 이유로 합치지 않는다. demo와 live 업무 저장소도 서버 쓰기 경계를 분리하므로 유지한다.

## 실행 증거

| 명령 | 종료 코드 | 결과 |
|---|---:|---|
| npm test | 0 | 11 파일, 239 테스트 통과, 7.68초 |
| npm run build | 0 | tsc --noEmit 및 Vite 8.3.5 빌드 통과, 36 모듈 |
| npm ls --depth=0 | 0 | 로컬 React/DOM 19.3.1, router 7.18.4, TypeScript 5.9.3, Vitest 5.0.5, jsdom 30.1.3 확인 |
| node docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/check-fixture-harness.mjs | 0 | 로컬 fixture 21개 일치, 20+5 페이지·3건 preview 확인; 네트워크 없음 |
| node -v | 0 | v26.8.2 |
| 초기 wc -l src/* qa/security-e2e/* | 1 (하위 명령) | node_modules 디렉터리를 파일로 읽으려 한 목록 명령 오류. 검사 실패/제품 결함 아님. 후속 목록은 rg --files 사용 |

초기 wc가 포함된 복합 shell의 마지막 cat/git 명령은 0이어서 전체 도구 종료 코드는 0이었다. 테스트·빌드 비제로는 없었다. 설치, npm audit(네트워크), 실서버 로그인/변경, 브라우저 QA는 실행하지 않았다. 초록 테스트는 위 결함 부재나 실서버 계약 일치를 증명하지 않는다.

## 검토 범위와 누락 증거

앱 실행 코드 전체를 대상으로 라우팅/세션/네트워크/파서/모달/목록·변경 흐름을 정적 검토했다. 테스트 파일은 전체 실행과 테스트명·mock·주요 경계 시나리오 중심의 검토이며 모든 assertion을 줄 단위로 완전 검토했다는 의미는 아니다. 큰 파일 묶음의 도구 출력 일부가 잘려 중요한 경로는 재조회했으나 전 행을 빠짐없이 독립 재검증했다고 주장하지 않는다. CSS는 토큰·입력·반응형·모달 구조 정적 검토이며 실제 뷰포트/대비 측정은 미실행이다. docs 내 과거 QA 스크립트도 인벤토리에 포함하되 과거 보고서를 현재 실행 증거로 사용하지 않았다.

대상 코드 인벤토리 (파일별 범위):

- `docs/orchestration/admin-api-2026-11-04/qa/flow-install.js` — 설정/실행 경로 정적 검토
- `docs/orchestration/admin-api-2026-11-04/reviewer-qa/review-regressions.repro.tsx` — 과거 QA 정적/선택 경로 검토; 재현 테스트는 실행하지 않음
- `docs/orchestration/admin-api-2026-11-04/reviewer-qa/vitest.config.ts` — 설정/실행 경로 정적 검토
- `docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/check-fixture-harness.mjs` — 설정/실행 경로 정적 검토
- `docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/round2.repro.tsx` — 과거 QA 정적/선택 경로 검토; 재현 테스트는 실행하지 않음
- `docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/vitest.full.config.ts` — 설정/실행 경로 정적 검토
- `docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/vitest.mutation.config.ts` — 설정/실행 경로 정적 검토
- `docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/vitest.original.config.ts` — 설정/실행 경로 정적 검토
- `docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/vitest.targeted.config.ts` — 설정/실행 경로 정적 검토
- `docs/orchestration/backend-integration-2026-10-27/browser-check.mjs` — 설정/실행 경로 정적 검토
- `qa/security-e2e/mcp-client.mjs` — 설정/실행 경로 정적 검토
- `qa/security-e2e/probe.mjs` — 설정/실행 경로 정적 검토
- `qa/security-e2e/qa.mjs` — 설정/실행 경로 정적 검토
- `src/App.test.tsx` — 테스트 실행 및 경계/fixture 중심 검토
- `src/App.tsx` — 앱 정적 검토
- `src/Faqs.test.tsx` — 테스트 실행 및 경계/fixture 중심 검토
- `src/Faqs.tsx` — 앱 정적 검토
- `src/Inquiries.test.tsx` — 테스트 실행 및 경계/fixture 중심 검토
- `src/Inquiries.tsx` — 앱 정적 검토
- `src/Live.test.tsx` — 테스트 실행 및 경계/fixture 중심 검토
- `src/Live.tsx` — 앱 정적 검토
- `src/Members.test.tsx` — 테스트 실행 및 경계/fixture 중심 검토
- `src/Members.tsx` — 앱 정적 검토
- `src/Reports.test.tsx` — 테스트 실행 및 경계/fixture 중심 검토
- `src/Reports.tsx` — 앱 정적 검토
- `src/ServerConnection.test.tsx` — 테스트 실행 및 경계/fixture 중심 검토
- `src/ServerConnection.tsx` — 앱 정적 검토
- `src/adminApi.test.ts` — 테스트 실행 및 경계/fixture 중심 검토
- `src/adminApi.ts` — 앱 정적 검토
- `src/data.test.ts` — 테스트 실행 및 경계/fixture 중심 검토
- `src/data.ts` — 앱 정적 검토
- `src/liveFormat.ts` — 앱 정적 검토
- `src/main.tsx` — 앱 정적 검토
- `src/session.test.ts` — 테스트 실행 및 경계/fixture 중심 검토
- `src/session.ts` — 앱 정적 검토
- `src/sessionContext.tsx` — 앱 정적 검토
- `src/setupTests.ts` — 앱 정적 검토
- `src/styles.css` — 앱 정적 검토
- `src/systemApi.test.ts` — 테스트 실행 및 경계/fixture 중심 검토
- `src/systemApi.ts` — 앱 정적 검토
- `src/testSupport.ts` — 앱 정적 검토
- `src/ui.tsx` — 앱 정적 검토
- `src/vite-env.d.ts` — 앱 정적 검토

설정: package.json/package-lock.json, vite.config.ts, tsconfig.json, vercel.json, .env.example, index.html, .gitignore, qa/security-e2e/package.json/package-lock.json/mcp.config.json을 로컬 실행·엔진·rewrite·네트워크 경계 관점으로 검토했다. lock 전체의 보안 취약점 검증은 하지 않았다. public 정적 자산은 코드 실행 대상이 아니며 신규 message.svg는 보존했다. 외부 서비스/DB/백엔드/인프라 소스는 이 감사의 수정·실행 범위가 아니다. 결제/webhook/AI 실행/DB migration은 앱 코드에 없으므로 해당 취약점이 있다고 추정하지 않는다.

추측/추가 확인: 서버가 401 코드에 대해 쓰기를 전혀 수행하지 않는다는 가정, 서버 제재 재시도 시 만료 연장 여부, 문의 endpoint의 최신 backend 계약 일치는 로컬 코드만으로 확정할 수 없다. 세션 메모리 보관과 ADMIN 검사, 변경 POST의 제한적 자동 retry는 확인했지만 서버 권한 보장을 검증한 것은 아니다. 실서버 상태, 배포 CI, rollback, Figma 시각 일치, 전체 키보드 접근성은 증거가 없다.

다음 작업: 작성자에게 P1 신고 페이지와 FAQ 결과 불명 복구를 배정하고 각 발생 조건의 회귀 검증을 추가한다. 이후 문의 offset과 테마 잠금 복구를 수정 검증한다. 이 보고서 자체는 수정 권한이나 출시 승인을 부여하지 않는다.

## 후속 적용 검증과 판정

후속 작업에서는 스킬 읽기와 위 경로의 정적 재검토, 기존 테스트의 시나리오 검색만 수행했다(읽기 명령 종료코드 0). 제품 코드가 바뀌지 않아 npm test/build 및 fixture harness를 반복하지 않았으며 위 표는 최초 감사의 실행 증거다. 소스 변경은 없고 기존 미커밋 파일은 그대로 보존했다.

Verdict: 신고의 다음 페이지와 쓰기 결과 불명 복구를 먼저 고친다. 기존 9개는 위 반증 경계로 유지하며, 10번은 유지보수 개선이다. 근거 없는 속도/스타일 지적은 추가하지 않았다.

Lean: 삭제 줄 수는 실측하지 않아 산정하지 않음; 제거할 의존성은 확인되지 않았다. 모달 공통화는 후보지만 안전성 보존 전에는 절감량을 제시하지 않는다.

Not checked: 실서버의 중복 방지·권한 계약, 실제 동시 관리자 부하, 새 브라우저 재현과 전체 assertion 행별 감사는 수행하지 않았다. 보고서의 62점은 최초 로컬 평가를 유지한 것이며 Ponytail 설치가 제품 결함을 수정하거나 출시 준비도를 높인 것은 아니다.
