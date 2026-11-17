# 결함 수정 구현 · 2026-11-17

Task task_4b299f1fc75f / Dispatch ctx_ed35161ef8b4. 단일 작성자이며 추가 워커를 실행하지 않았다. 요청 selector는 codex 기본, 실제 모델/effort는 미확인이다. 독립 리뷰는 코디네이터가 별도 배정할 단계이며 이 문서는 출시 준비 또는 검증 완료 승인 문서가 아니다.

## 적용 범위

AGENTS.md, BRANCHING.md, AI_ORCHESTRA.md, 기존 reviewer.md를 기준으로 large 규모의 승인된 결함 수정만 수행했다. ecc-orch-fix-defect, orch-pipeline, verification-loop, security-review, frontend-a11y, 설치된 Ponytail 5.3.3 full 및 ponytail-audit를 적용했다. 감사 범위와 기존 조사 결과를 재사용하고 독립 리뷰/commit 단계는 이 워커에서 수행하지 않았다. figma-design-to-code를 읽고 로컬 보관 queue.txt의 상세 context 및 queue.png screenshot을 확인했다. 새 디자인/자산 변경 없이 기존 UI 컴포넌트와 스타일로 상태 안내·페이지 조작만 추가했다. 원격 Figma 재조회 및 새 screenshot 취득은 수행하지 않았다.

1. 신고: page/hasNext/totalElements 보존, 이전·다음 페이지, status/targetType 서버 필터 연결 및 필터 변경 시 page=0. 상태별 카드/탭 건수와 검색은 현재 페이지 기준임을 표시하고 서버 필터 결과 총 건수는 따로 표시한다. 조치 후에는 offset 이동을 고려해 첫 페이지를 재조회한다.
2. FAQ 결과 불명: 폼 재제출과 목록 변경 조작을 잠근다. 닫기 후 목록 새로고침을 제공하고 성공한 목록 데이터 교체 후 잠금을 해제한다. 조회 실패나 단순 닫기로 잠금을 해제하지 않는다. 재조회된 결과를 확인한 뒤 사용자가 재작성할 수 있으며 서버 idempotency 보장은 추가하지 않았다.
3. 문의: 답변 후 첫 페이지를 재조회하고 페이지 상태를 초기화한다. 21건 중 첫 문의 답변 후 21번째 항목을 놓치지 않는다.
4. 테마: PUT 이후 재조회 결과/key 변경과 무관하게 finally에서 저장 잠금을 해제한다.
5. 신고 상세: null/rejection을 목록 자료로 대체하지 않고 오류 표시, 상세 성공 전 조치 모달 차단.
6. FAQ 삭제: rejection을 catch하여 확인창에 오류를 표시한다. 결과 불명은 확인 버튼을 잠그고 목록 확인을 요구한다.
7. 보안 QA Q1: 공백/1000/1001 경계로 계약 수정, 열린 확인창은 케이스 사이 정리한다.
8. 로그인 목적지 허용 목록에 /inquiries 추가.
9. MCP: timeout, process error/exit, stdin error, close에서 pending 요청 정산 및 타이머 제거. probe/QA는 finally로 자식을 정리한다.
10. 모달: useModalFocus에 inert/원래 inert 상태/닫기 포커스 복원만 추출했다. 최초 포커스 selector, Tab 트랩, 사진 확대 Escape는 각 모달에 유지했다. 새 패키지/범용 Modal 계층은 추가하지 않았다.

## 회귀 및 실행 증거

증거 디렉터리: `.cache/code-audit-2026-11-17/`.

- `red.log`: 실제 수정 전 FAQ 결과 불명 재제출, 신고 상세 실패, 테마 기존 값 재조회 3개 실패(exit 1).
- `red-expanded.log`: 시작 snapshot 소스를 일시 복원해 회귀를 실행하고 finally로 구현 소스를 복원했다. 4파일 84테스트 중 7실패(exit 1): 위 3개와 신고 51번째 페이지, 문의 21건 offset, FAQ 삭제 실패, 문의 로그인 복귀. 기존 FAQ 삭제 rejection도 1개 unhandled error로 나타났다. 추가 FAQ 목록 잠금/재조회 복구 테스트는 green 단계에 보강했다.
- `green.log`: 최종 `npm test` exit 0, 11파일 247개 통과. 기존 모달 포커스/Tab/Escape 및 신고 사진 테스트 포함.
- `build.log`: 최종 `npm run build` exit 0; tsc --noEmit + Vite 8.3.5, 37모듈. 별도 lint 스크립트와 coverage 의존성이 없어 lint/coverage는 미실행; 설치하지 않았다.
- `mcp.log`: `node --test qa/security-e2e/check-mcp-client.mjs` exit 0, timeout/exit/close/spawn-error 4개 통과. 구버전 MCP 구현의 failing run은 별도 실행하지 않았다.
- `node --check qa/security-e2e/{qa,probe}.mjs` exit 0. Q1 경계는 기존 validateReason 회귀와 스크립트 정적 확인을 사용했고 전체 과거 security-e2e 스크립트는 실행하지 않았다(다른 과거 데모 가정까지 현재 계약 검증이라고 주장하지 않음).
- `npm ls --depth=0` exit 0, versions.log. React/DOM 19.3.1, router 7.18.4, TS 5.9.3, Vitest 5.0.5, jsdom 30.1.3, Vite 8.3.5. 설치/네트워크 audit 없음.
- 변경 경로 security grep(console.log, dangerouslySetInnerHTML, localStorage token) 일치 없음. 기존 인증/권한 계약 및 토큰 저장 방식은 유지했다. `git diff --check` exit 0.

초기 검사 실패를 숨기지 않는다: snapshot `.test.tsx` 파일이 Vitest에 수집돼 import 오류가 났으므로 snapshot 파일 확장자를 `.snapshot`으로 바꿨다. FAQ 테스트의 모호한 label query는 textbox role로 고쳤다. 문의 변경 후 사용하지 않는 updated 인자 TS6133을 제거했다. 기존 문의 fake가 답변 후에도 WAITING 항목을 반환하던 테스트를 실제 재조회 결과로 바꿨다. Node test를 `*.test.mjs`로 만들었을 때 Vitest가 수집하므로 `check-mcp-client.mjs`로 변경하고 Node 전용으로 실행했다. 모두 최종 검사에서 해결했다.

## 로컬 브라우저 관찰

직접 시작한 127.0.0.1:4338 Vite 및 Orca 전용 탭을 사용했다. 브라우저 fetch를 로컬 응답으로 대체하여 실제 인증/민감 조치 요청을 차단했고 로그인은 기존 login-admin fixture만 사용했다. /inquiries 직접 접근 → 로그인 → 문의 제목/빈 목록 복귀를 관찰했다. FAQ POST는 목록에 생성된 fixture를 남기고 응답 유실을 발생시켜 추가 버튼 disabled, 취소 후 새 질문 추가 disabled, 목록 새로고침 후 생성 항목 표시와 잠금 해제를 관찰했다. 요청 로그에 FAQ POST는 1회였다. 모달 종료 후 root inert=false를 확인했다.

신고 51건 fixture로 page=1의 신고51 표시 및 상세403 시 오류 표시/dialog=false를 확인했다. browser-reports.json, browser-page2.json, browser-detail-failure.json, browser-summary.json, reports-page2.png에 증거를 보존했다. 마지막 조치 후 첫 페이지 재조회 변경은 최종 테스트/빌드로 검사했으며 브라우저에서 조치 POST는 실행하지 않았다. 사용한 탭을 닫고 직접 시작한 Vite PID 21426만 종료했다.

문의 21건 답변·테마 후속 GET 실패 경로는 DOM 통합 테스트 중심이며 별도 실제 브라우저 전체 흐름 재현은 미실행이다. 테마 추가 회귀는 GET이 기존 값을 반환하는 경로를 검증한다. FAQ 결과 불명 직후 disabled submit에 포커스가 남은 상태에서 Orca Escape는 화면 변화가 없었고 취소 버튼은 정상 동작했다; 기존 key handler의 포커스 의존성과 도구 키 전달은 독립 접근성 리뷰에서 확인할 잔여 사항이다. 픽셀 전체 일치/색 대비 측정은 하지 않았다.

## 기존 WIP 및 소유권

시작 브랜치 feature/vercel-deploy, HEAD 20ebe0005bc048e4bf9678a9f2b5f09e3d1bf8c7 유지. 변경 전 관련 파일과 원래 git diff를 `before/`에 보존했다. adminApi.ts 및 message.svg 2개는 시작 snapshot과 byte 동일(wip-preservation.json). App/ui/Inquiries는 시작 snapshot 대비 구현 diff를 각각 보존했으며 기존 문의 route/nav/API 및 파일을 유지했다. teams.json과 reviewer.md는 수정하지 않았다. checkout/reset/stash/commit/push/merge/deploy 없음.

작성 파일: src/App.tsx, Faqs.tsx/test, Reports.tsx/test, Inquiries.tsx/test, Live.tsx/test, Members.tsx, ui.tsx, useModalFocus.ts; qa/security-e2e/qa.mjs, mcp-client.mjs, probe.mjs, check-mcp-client.mjs; 이 implementation.md. src/adminApi.ts/아이콘/teams.json의 Git 변경은 기존 WIP 또는 코디네이터 소유 변경이다.

남은 위험: 서버의 전역 상태별 집계 계약을 invent하지 않아 신고 상태별 카운트는 현재 페이지 값이다. 결과 불명 재조회는 서버 idempotency를 대체하지 않는다. 실서버 계약/인증/동시 관리자 동작, 실제 브라우저의 모든 장애 조합은 미검증이다. 독립 리뷰 및 지적 사항 처리 전 출시 준비로 해석하지 않는다.

## 독립 리뷰 R1 후속 수정 · task_4ab96eb3a695

Dispatch ctx_e30502e8ab02. 원 작성자로 단독 수정했으며 reviewer.md, fix-review.md, teams.json은 수정하지 않았다. ECC frontend-a11y 및 Ponytail full의 최소 수정 원칙을 적용했다. 기존 동작을 기준으로 `.cache/code-audit-2026-11-17/focus/`에 Faqs/ui와 테스트 snapshot을 보존한 뒤 회귀를 추가했다.

변경 파일은 src/Faqs.tsx, src/ui.tsx, src/useModalFocus.ts, src/Faqs.test.tsx 및 이 보고서다. FAQ 양식과 삭제 ConfirmDialog에서 busy/결과불명 잠금 전환 시 활성 요소가 모달 밖 또는 disabled이면 useLayoutEffect로 tabIndex=-1인 대화상자에 포커스를 옮긴다. 최초 mount의 일반 포커스/원래 opener 캡처를 바꾸지 않도록 잠금 상태에서만 수행한다. 대화상자 자체에 포커스가 있을 때 Tab은 첫 활성 요소, Shift+Tab은 마지막 활성 요소로 이동한다. busy 중 활성 요소가 없으면 Tab을 막고 Escape로 요청을 취소하지 않는다. 결과 불명 이후에도 submit 함수/버튼/목록 재제출 잠금은 유지하면서 Escape/취소로 닫는다.

일반 닫기에서는 활성 opener로 복귀한다. 결과 불명으로 opener도 disabled가 된 경우에는 focus()가 BODY에 남지 않도록 앱 루트의 첫 활성 링크/버튼/입력으로 복귀한다(현재 live FAQ에서는 본문으로 건너뛰기 링크). disabled opener에 강제로 복귀하거나 잠금을 해제하지 않는다. 범용 Modal 프레임워크나 새로운 의존성을 추가하지 않았다.

### 추가 회귀와 종료 코드

- `focus/red.log`: 수정 전 `npm test -- src/Faqs.test.tsx` exit 1, 16통과/1실패. 실제 submit에 포커스 후 busy 전환에서 dialog 포커스 기대가 실패했다. jsdom은 disabled 버튼에 activeElement를 유지하므로 실제 BODY 이동 자체는 Chromium으로 별도 검증한다.
- `focus/related.log`: 첫 수정 후 관련 테스트 exit 0, 17개 통과. 이후 ConfirmDialog 회귀 1개를 더했고 아래 전체 테스트로 확인했다.
- `focus/green.log`: 최종 `npm test` exit 0, 11파일 249테스트 통과. 양식 및 삭제 확인창 busy/결과불명 전환, busy Escape 차단, Tab/Shift+Tab, 결과불명 재제출 잠금을 검증한다.
- `focus/build.log`: 최종 `npm run build` exit 0, tsc --noEmit 및 Vite 빌드 37모듈 통과.
- `git diff --check` exit 0. 추가 npm 설치·실서버 요청·commit/push/deploy 없음. 모델 selector는 codex 기본, 실제 모델/effort 미확인이다.

### 실제 로컬 Chromium fixture

Aside guide는 업데이트 필요를 반환했다. 이번 Task는 설치/업데이트 금지이므로 업데이트하지 않고 설치된 Playwright/Chromium을 사용했다. 전용 Vite 127.0.0.1:4343과 브라우저는 각 실행의 finally에서 종료했다. 모든 fetch를 인메모리 응답으로 바꾸고 다른 origin의 네트워크는 abort했다. 기존 login-admin fixture만 사용했으며 FAQ POST는 가짜 Promise를 대기시킨 뒤 TypeError로 reject했다.

`focus/browser.mjs`와 `focus/browser.log`(exit 0): 일반 열기→Escape→원래 버튼 포커스 복귀, submit→busy의 dialog 포커스, busy Escape 무시/Tab 유지, 응답 유실 뒤 모달 내부 포커스 및 submit disabled, Shift+Tab 취소/Tab 분류 순환, Escape 닫기, inert=false, disabled opener 대신 skip-link 복귀를 assert했다. FAQ POST는 1회였다. `focus/browser-immediate.mjs` 및 로그(exit 0)는 응답 유실 뒤 Tab을 누르지 않고 즉시 Escape로 닫는 별도 실행이며 역시 POST 1회였다.

최초 브라우저 실행은 분류 label이 뒤쪽 tablist 이름과 중복돼 locator strict 오류(exit 1)가 났다. exact label로 fixture locator를 보정해 재실행했으며 제품 동작 실패로 숨기지 않는다. 포커스와 키보드 검증은 headless Chromium 한 종류에서 실행했다. 다른 엔진·스크린리더·모바일 키보드 검사는 하지 않았으며 독립 재검토가 남아 있다. 이전 보고서의 FAQ Escape 무동작 잔여 사항은 이 후속 수정/검사로 갱신한다.
