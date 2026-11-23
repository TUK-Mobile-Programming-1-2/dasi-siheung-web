# 독립 수정 리뷰 · 2026-11-17

Task task_ccefe04c1511 / Dispatch ctx_6b1bb11fe1bf. ECC security-review, verification-loop, frontend-a11y와 앞서 읽은 Ponytail 5.3.3 full/ponytail-audit를 적용했다. 요청 codex 기본; 실제 모델/effort는 미확인이다. 단독 report-only 검토이며 추가 에이전트 없음.

What this repo does: 관리자 웹은 실서버 로그인 뒤 공간 검수·신고·문의·FAQ·회원 조치를 수행한다. 데모는 별도 예시 저장소를 사용한다. 소수 운영자가 동시에 작업하고 문의 20건/신고 50건을 넘길 수 있다고 가정했다.

**최종 판정: 로컬 수정 독립검토 승인.** R1 후속 수정과 추가 회귀를 검토하고 FAQ 추가·삭제 두 경로를 실제 로컬 Chromium fixture로 독립 검증했다. 기존 감사 1~9와 R1에서 이번 범위의 승인 차단 결함은 더 확인되지 않았다. 실제 서버 동작·배포 승인은 포함하지 않는다.

아래 최초 리뷰의 R1 재현·수정 필요 기록은 이력으로 보존하며, 최종 상태는 문서 끝의 후속 재검토가 우선한다.

## 최초 리뷰의 확정 지적 · R1 후속에서 해결

### R1 · P2 · FAQ 결과 불명 후 포커스 상실로 Escape가 동작하지 않는다
- **역할:** `src/Faqs.tsx:47`, `:51`, `:84`, `:190`은 초기 포커스와 모달 내부 키보드 처리, 결과 불명 후 추가 제출 잠금을 담당한다. `src/useModalFocus.ts:4`는 열고 닫을 때 inert와 원래 포커스만 관리한다.
- **문제:** 추가 버튼에 포커스를 두고 제출한 뒤 해당 버튼이 disabled가 되면 실제 Chromium의 activeElement가 BODY로 이동한다. 결과 불명 상태에서도 모달은 열려 있고 root는 inert이지만, keydown이 모달 자식에서 발생하지 않아 즉시 Escape가 무동작한다. 일반 최초 모달 포커스 테스트로 잡을 수 없는 동적 상태 전이다.
- **관찰:** 로컬 FAQ POST를 응답 유실 오류로 바꾼 뒤 `active=BODY, dialogs=1, inert=true`; Escape 후 그대로다. Tab을 누르면 SELECT로 진입하고 그 뒤 Escape는 `dialogs=0, inert=false`로 닫힌다. 작성자 보고서의 관찰을 독립 재현했으며 도구 키 전달 실패만으로 설명되지 않는다.
- **최소 수정:** 결과 불명 전환 시 활성 가능한 모달 내부 요소(오류 요약 또는 취소 버튼)로 포커스를 옮긴다. 비동기 제출이 버튼을 비활성화하는 동안도 포커스가 모달 안에 있도록 같은 원칙을 적용한다. 공용 훅을 범용 모달 프레임워크로 확장할 필요는 없다.
- **미수정 영향:** 키보드 사용자가 닫기 직전에 길을 잃는다. Tab으로 회복할 수 있으므로 영구 갇힘/권한 우회는 아니다. FAQ 삭제 확인의 disabled 버튼에서도 같은 상황을 점검하되 이번 실행에서 별도로 재현했다고 주장하지 않는다.
- **다음 검증:** 실제 버튼에 포커스를 둔 상태에서 submit → 응답 유실 → 포커스가 dialog 내부인지 확인 → Escape로 종료 → root inert 해제와 가능한 opener 복원을 확인한다. busy 중 Escape로 실제 쓰기를 취소시켜 중복 조치를 만들면 안 된다.

## 감사 1~9 재판정

| 기존 번호 | 실제 변경과 반례 확인 | 판정/한계 |
|---|---|---|
| 1 신고 50건 제한 | Reports.tsx:704~778이 page/hasNext/totalElements를 유지하고 서버 status/targetType 및 필터 변경 page=0을 연결한다. 조치 완료도 새 query 객체로 page=0 재조회한다. | 해결. 검색/상태별 숫자는 현재 페이지 기준으로 명시됐다. 전역 검색 API를 새로 발명하지 않았다. 테스트 서버는 필터 값 전송을 확인하지만 실제 필터를 적용하지 않으므로 서버 필터 결과 정확성은 실서버 증거가 아니다. |
| 2 FAQ 결과 불명 재제출 | FaqFormModal은 unknownOutcome으로 버튼 및 submit 함수를 막고 FaqsView는 mutationUnknown으로 다른 변경도 막는다. 취소만으로 목록 잠금은 풀리지 않는다. | 핵심 해결; R1 필요. 성공한 list GET의 새 faqs 배열로 잠금을 해제하며 GET 실패는 이전 배열을 유지하므로 잠금이 유지된다. |
| 3 문의 offset 누락 | Inquiries.tsx:222의 onAnswered는 paging을 초기화하고 load(0,tab)으로 첫 페이지를 교체한다. | 해결. 21건 회귀가 첫 답변 후 마지막 항목을 다시 표시한다. 여러 페이지 읽은 위치를 보존하는 기능은 추가하지 않았으며 불필요한 cursor 도입도 없다. |
| 4 테마 잠금 | Live.tsx:380의 finally가 busy를 명시적으로 해제한다. key 변경에만 기대지 않는다. | 해결. 기존 값 GET 회귀에 더해 본 리뷰에서 PUT 성공 후 GET 실패를 브라우저 확인: 버튼 enabled=true, 이전 데이터 경고=true. |
| 5 신고 상세 fallback | Reports.tsx:443의 null/reject는 오류를 표시하고 모달을 열지 않는다. | 해결. 새 실패 회귀 및 코드 경로 일치. 서버 쓰기 권한을 증명하는 검사는 아니다. |
| 6 FAQ 삭제 rejection | Faqs.tsx:296의 catch가 오류를 확인창에 표시하고 결과 불명 시 confirmDisabled를 둔다. | 해결. 기존 unhandled rejection red와 현재 green 증거가 대응한다. 결과 불명 때는 삭제된 항목 재조회 확인이 필요하다. |
| 7 QA 옛 길이 기준 | qa.mjs Q1이 공백/1000/1001자로 바뀌고 열린 대화상자를 Escape로 정리한다. | 정적 해결. 전체 과거 security-e2e는 재실행하지 않았으며 다른 가정까지 검증됐다는 뜻은 아니다. |
| 8 문의 로그인 복귀 | App.tsx:123 SAFE_DESTINATION에 inquiries 추가. | 해결. 허용 경로만 확장하며 외부 redirect를 허용하지 않는다. direct inquiries 회귀 red/green 대응. |
| 9 MCP 미정산 | pending의 resolve/reject가 타이머와 Map 항목을 정리한다. timeout/process error/exit/stdin error/close를 처리하고 호출자는 finally로 close한다. | 해결. 저장된 Node 테스트 4개 성공 확인. malformed JSON, 정상 다중 응답 등 모든 조합을 실행했다는 의미는 아니다. |

## FAQ 새로고침의 정확한 의미

목록 GET 성공은 지금 조회된 결과를 사용자가 다시 확인할 기회이며 서버의 멱등성(같은 요청이 여러 번 와도 한 번만 처리됨) 보장이 아니다. 원 POST가 아직 처리 중일 때 GET이 먼저 끝나는 경우까지 중복 생성 불가능이라고 말할 수 없다. 현재 문구와 보고서는 결과 확인 뒤 수동 재작성하는 운영 복구로 설명하며 이 제한을 공개한다. 이 리뷰에서 '한 번 새로고침하면 중복이 절대 없다'는 승인은 하지 않는다.

`useEffect([faqs])` 잠금 해제는 LiveFaqs의 성공 GET이 새 배열을 전달하는 현재 구조와 맞는다. 새 참조를 보내는 것만으로 성공 조회를 표현하는 결합은 향후 다른 호출자를 추가할 때 보존해야 한다. 조회 성공 확인 없이 단순 close로 풀거나 폼만 재마운트해 우회하는 코드는 현재 live 흐름에서 확인하지 않았다.

## 최소 모달 훅·보안 검토

- useModalFocus는 inert/원래 inert 상태 보존/연결된 opener 복원만 옮겼다. 각 양식 최초 selector, Tab trap, 신고 사진 Escape 처리는 원래 파일에 남아 있다. 원래 inert를 무조건 제거하던 동작을 보완했다.
- 이 훅은 동적 포커스 회복이나 여러 독립 모달의 참조 횟수 관리까지 제공하지 않는다. 이번 실행의 단일 모달 종료에서는 inert=false를 확인했다. 중첩 독립 모달을 지원한다고 새로 주장하지 않는다.
- 토큰 저장/세션/권한 판정 코드는 스냅샷 대비 바뀌지 않았다. adminApi.ts는 기존 WIP와 byte 동일하다. FAQ 메시지와 오류 UI는 React 텍스트 렌더링이며 인증 정보/응답 원문을 새로 로그하는 변경은 없다. 변경 파일의 console.log/dangerouslySetInnerHTML/localStorage 검색 일치 없음.
- 서버 인증·DB·CSRF·rate limit 검증은 이 프런트 수정으로 대신할 수 없다. 안전 장치 축소나 새 패키지 도입 없이 기존 패턴을 재사용한 점은 Ponytail 기준에 맞다. 삭제 줄 수나 의존성 절감량은 산정하지 않았다.

## diff·red/green 및 WIP 증거

비교 기준은 HEAD가 아니라 `.cache/code-audit-2026-11-17/before/**/*.snapshot`이다. 모든 존재하는 텍스트 스냅샷과 현재 경로의 unified diff를 생성해 검토했다. App의 기존 inquiries route와 ui의 nav는 유지하면서 허용 경로/모달 로직만 바뀌었다. 신규 Inquiries도 before 스냅샷이 있어 이번 구현 diff와 기존 WIP를 구분했다.

직접 byte 비교 결과 `src/adminApi.ts`, `public/icons/light/message.svg`, `public/icons/dark/message.svg` 모두 before와 동일했다. Members는 modal helper 추출만 변경됐다. teams.json은 코디네이터 소유로 읽기 결과 외 수정하지 않았다. 보고서 작성 외 소스·테스트·설정·원본 WIP 쓰기는 없다.

저장된 red-expanded.log에서 네 파일 84개 중 7개 실패와 삭제 unhandled error를 확인했다. 실패명은 FAQ 재제출/삭제, 문의 21건, inquiries 로그인 복귀, 테마 기존 값, 신고 상세 실패/51번째 페이지로 실제 수정과 대응한다. green.log의 247/247 및 build.log의 37모듈/tsc 성공과 MCP 4개 성공을 읽었으며, 원본 실행 종료코드는 implementation.md에 각각 red=1, green/build/MCP=0으로 기록돼 있다. 본 리뷰가 그 종료코드를 독립 재실행으로 수집한 것은 아니다.

## 독립 추가 검사와 종료 코드

| 검사 | 결과 |
|---|---|
| 스냅샷 diff 생성 및 3개 WIP byte 비교 | exit 0; 동일 여부 직접 확인 |
| Aside guide | exit 0; 구버전 업데이트 요구. 업데이트 금지에 따라 실행하지 않고 설치된 로컬 Playwright로 대체 |
| 최초 격리 브라우저 fixture | exit 1; 테마 selector 대기 30초 timeout. StrictMode의 초기 중복 GET을 실패로 바꾼 시험 fixture 오류로 최종 제품 실패로 분류하지 않음 |
| 보정한 격리 브라우저 fixture | exit 0; PUT 이후에만 GET 실패, 테마 enabled/경고 확인; FAQ BODY→Escape 무동작→Tab SELECT→Escape 닫기 재현 |
| 변경 코드 security rg | 첫 명령 exit 2: 존재하지 않는 useModalFocus.tsx를 포함한 경로 오기. 올바른 7개 경로로 후속 검색 exit 1(일치 없음), 정상적으로 정산 |

로컬 브라우저는 직접 만든 Vite 127.0.0.1:4341 및 headless Chromium만 사용했다. fetch를 전부 인메모리 fixture로 대체하고 같은 로컬 origin 외 네트워크는 abort했다. 가짜 로그인/POST/GET만 사용했으며 실서버 인증/변경은 없다. 두 시도 모두 finally에서 브라우저 및 Vite를 닫았다. 새 fixture 파일/스크린샷은 쓰지 않고 이 보고서에 관찰 값을 보존했다.

기존 247 tests/build는 코드 변경 없이 반복하지 않았다. lint 스크립트 및 coverage 의존성 부재도 유지하며 설치하지 않았다. 전체 스킬 예제의 npm audit/공급망/원격 보안 스캐너는 실행하지 않았다.

최초 Verdict(후속 판정으로 대체): 작성자에게 R1의 동적 포커스 복구와 회귀를 반환한다. 테마 GET 실패 공백은 이번 독립 브라우저 증거로 좁혔으며 영구 회귀 추가는 작성자가 판단한다.

Not checked: 실제 backend 동시 처리/FAQ 멱등성, 배포 환경, 모든 뷰포트·대비·스크린리더와 전체 장애 조합은 미검증이다. 승인/커밋/배포는 수행하지 않았다.

## R1 후속 독립 재검토 · 최종 상태

Task task_3064a3bbe5a0 / Dispatch ctx_eba8910b8963. 원 작성자 task_4ab96eb3a695의 implementation.md 후속 기록과 `.cache/code-audit-2026-11-17/focus/`를 검토했다. 이전에 읽은 ECC security-review/verification-loop/frontend-a11y 및 Ponytail 5.3.3 기준을 유지했다. 이 검토자는 fix-review.md만 수정하고 소스·teams.json·테스트·설정을 쓰지 않았다.

### 코드 변경과 추가 2개 회귀

- focus/Faqs.tsx.snapshot 및 ui.tsx.snapshot 대비 실제 diff를 직접 생성했다(exit 0). 두 모달이 busy 또는 결과 불명 전환 시 모달 밖/disabled 활성 요소를 감지해 useLayoutEffect에서 dialog로 포커스를 옮긴다. dialog는 tabIndex=-1이므로 프로그램 포커스를 받을 수 있다.
- dialog에 포커스가 있을 때 Tab/Shift+Tab이 각각 첫/마지막 활성 요소로 이동한다. busy 중에는 모든 양식 요소가 disabled라 Tab을 막고 Escape는 닫기 콜백을 호출하지 않는다. 결과 불명에서는 busy=false이므로 Escape로 닫되 submit 버튼/함수와 목록의 mutationUnknown 잠금은 그대로다.
- useModalFocus의 cleanup은 기존 inert 상태를 보존하고, 연결되어 활성인 opener에 복귀한다. opener가 disabled/분리됐으면 root의 첫 활성 링크/버튼/입력으로 복귀한다. 현재 FAQ 셸에서는 본문으로 건너뛰기 링크다. 이 변경은 결과 불명 잠금을 풀거나 disabled 버튼으로 억지 복귀시키지 않는다.
- 추가 테스트 2개는 FAQ 양식 및 ConfirmDialog의 busy/confirmDisabled 전환, 모달 포커스, busy Escape 차단, Tab/Shift+Tab, unknown submit 잠금을 검증한다. jsdom의 disabled activeElement 특성과 실제 Chromium BODY 이동을 혼동하지 않으며 실제 생성/삭제 컨테이너와 훅 복귀는 아래 독립 브라우저로 보완했다.
- 작성자 focus/red.log의 실패와 green.log의 249/249, build.log의 tsc/Vite 37모듈 성공을 확인했다. 종료코드 red=1, green/build=0은 작성자 implementation.md의 실행 기록이며 본 리뷰가 전체 테스트/빌드를 다시 돌린 것은 아니다.

### 독립 추가 검사 (직접 실행)

`PLAYWRIGHT_BROWSERS_PATH="$PWD/.cache/ms-playwright" node --input-type=module` 인라인 스크립트 **exit 0**. Vite createServer의 strictPort 127.0.0.1:4345 및 설치된 headless Chromium을 사용했다. 새 파일을 쓰지 않고 두 페이지에서 create/delete를 각각 검증했다.

| 관찰/assert | FAQ 추가 | FAQ 삭제 |
|---|---|---|
| 일반 Escape 닫기 → 활성 opener 복귀 | 통과 | 통과 |
| 실제 제출 뒤 busy에서 dialog 포커스 | 통과 | 통과 |
| busy에서 Escape 무시·Tab 포커스 유지 | 통과 | 통과 |
| 인메모리 변경 응답을 유실시킨 후 confirm disabled | 통과 | 통과 |
| Tab 없이 즉시 Escape로 닫기 | 통과 | 통과 |
| root inert=false | 통과 | 통과 |
| 기존 opener disabled 상태 유지 | 통과 | 통과 |
| disabled opener 대신 skip-link 복귀 | 통과 | 통과 |
| 변경 호출 수 | 1회 | 1회 |

모든 fetch를 인메모리 fixture로 대체하고 다른 origin의 네트워크는 abort했다. 삭제도 실제 DELETE 대신 reject 가능한 가짜 Promise였다. 브라우저와 Vite는 finally에서 종료했으며 실서버 쓰기·설치·에이전트·커밋·배포는 없다. 별도 전체 테스트/MCP 재실행 없이 동적 포커스 공백만 검증했다.

추가 Python byte 비교 **exit 0**: src/adminApi.ts와 message.svg 2개는 최초 before snapshot과 계속 동일하다. 후속 Faqs/ui/test diff도 이슈에 국한되며 기존 inquiries route/nav/API WIP가 사라진 변경은 확인하지 않았다.

### 모든 기존 항목의 최종 판정

1. 신고 50건 제한: 해결, 페이지/서버 필터/조치 후 재조회 유지. 검색과 상태별 숫자는 현재 페이지 기준이라는 공개 제한 유지.
2. FAQ 결과 불명 재제출: 해결, 폼·목록 변경 잠금 및 성공 GET 데이터 교체 뒤 확인 절차 유지. 서버 멱등성 보장은 아님.
3. 문의 offset 누락: 해결, 답변 뒤 첫 페이지 재조회 유지.
4. 테마 잠금: 해결, finally 해제 및 이전 독립 리뷰의 후속 GET 실패 브라우저 확인 유지.
5. 신고 상세 실패 fallback: 해결, 상세 실패 시 조치 모달을 열지 않음.
6. FAQ 삭제 rejection: 해결, 모달 오류 처리와 결과불명 잠금 유지. 이번 실제 컨테이너 삭제 fixture에서도 키보드 종료 확인.
7. QA 사유 길이: 정적 해결, 전체 과거 security-e2e 재실행은 여전히 미실행.
8. 문의 로그인 목적지: 해결, 허용 경로 추가 및 기존 회귀 증거 유지.
9. MCP 미정산: 해결, 앞선 timeout/exit/close/spawn-error 증거 유지. 이번 모달 수정과 무관해 반복하지 않음.
10. 모달 중복 개선: 수용. 공통 inert/복귀만 추출하고 양식별 키 동작은 유지한 최소 범위다. 중첩 독립 모달 전체 지원을 보장하는 구조는 아니다.
R1. 동적 disabled 후 Escape 무동작: **해결**, 추가·삭제 모두 독립 Chromium 검증 통과.

Verdict: **로컬 수정 독립검토 승인**. 이 범위에서 확인된 승인 차단 결함은 남지 않았다. 최초 수정 필요 판정을 위 후속 증거로 갱신한다.

Not checked: 실제 backend 동시 관리자/FAQ 중복 방지, 배포 환경·실제 인증, 다른 브라우저 엔진·모바일 키보드·스크린리더·모든 색 대비는 미검증이다. 목록 GET 재확인은 서버 멱등성을 대체하지 않으며 로컬 승인으로 커밋/push/배포 권한을 부여하지 않는다.
