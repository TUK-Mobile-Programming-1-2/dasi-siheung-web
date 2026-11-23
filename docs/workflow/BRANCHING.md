# 웹 레포 브랜치 운영 지침

적용: `dasi-siheung-web`만. 2026-10-27 사용자가 브랜치 분리와 AI 오케스트라 구성을 요청했다. 이 요청은 로컬 브랜치 생성·작업 브랜치 이동·지침 작성까지 허용한다. 기존 미커밋 파일을 보존한다. 커밋·원격 push·PR 생성/병합·배포·원격 보호 설정 변경은 별도 요청이 있어야 실행한다.

## 역할

| 브랜치 | 역할 | 시작점 / 반영 대상 |
|---|---|---|
| `main` | 검토·QA를 통과한 릴리스 기준 | 검증된 `test` 후보를 승인 후 반영 |
| `develop` | 다음 버전 개발 통합 | `feature/*`, 일반 `fix/*`의 검토 결과를 통합 |
| `test` | QA 후보를 고정하는 통합 테스트 브랜치 | 검토된 `develop`의 특정 커밋으로 후보 구성 |
| `feature/<기능>` | 기능별 실제 개발 | `develop`에서 분기, `develop`으로 PR |
| `fix/<문제>` | 개발·QA에서 발견된 일반 오류 수정 | `develop`에서 분기, `develop`으로 PR |
| `hotfix/<문제>` | 배포 버전 긴급 수정 | `main`에서 분기, 승인·검증 후 `main`, 이어 `develop`과 진행 중인 QA 후보에 동기화 |

`feature`, `fix`, `hotfix`라는 이름의 공유 장기 브랜치는 만들지 않는다. 접두어 아래에 작업별 브랜치를 만든다. 버그가 발생한 정확한 커밋을 기록하고 수정 브랜치에 재현 테스트를 둔다.

## 기본 흐름

1. 작업 범위·파일 소유자·완료 조건을 기록하고 `feature/*` 또는 `fix/*`에서 구현한다.
2. 구현자 외 검토자가 diff와 증거를 검토한다. 코드 변경은 관련 `npm test`, `npm run build`(타입 검사 포함), 변경 기능 브라우저 검증을 수행한다. 문서/보고서만 바뀌면 링크·JSON·규칙 일관성·관련 Git 참조를 검사하고 빌드/브라우저 생략 이유를 기록한다. 릴리스 후보는 해당 제품 플로우의 통합 검사를 생략하지 않는다. 변경과 무관한 검사는 반복하지 않는다.
3. 승인된 PR을 `develop`에 통합한다. 통합 결과의 CI/검사를 확인한다.
4. `develop`의 검증할 커밋을 `test` 후보로 승격하고 후보 SHA를 기록한다. QA 중에는 새 기능을 계속 섞지 않는다.
5. QA 오류는 `fix/*` → `develop`에서 수정하고 새 후보로 `test`에 반영한다. `test`에서만 고쳐 원인 브랜치를 잃지 않는다. 승인된 cherry-pick이 필요하면 원본 SHA와 대상 SHA를 모두 기록한다.
6. 승인된 후보만 `main`으로 반영한다. 최종 반영 SHA/tree와 검사한 SHA/tree의 관계를 확인하고, 병합으로 코드 결과가 바뀌면 변경된 최종 결과를 재검증한다. 브랜치 이름만으로 QA 통과를 판단하지 않는다.

`test`는 테스트 파일 보관 장소가 아니다. 단위·통합 테스트 코드는 기능 코드와 같은 브랜치에서 함께 관리한다. `main` 반영과 운영 배포는 다른 작업이며, 배포 권한·환경 설정을 확인하기 전 자동 연결하지 않는다.

승격 전에 후보와 `develop`/`test`/`main`의 ancestry와 tree를 비교한다(`git merge-base --is-ancestor`, `git rev-parse <ref>^{tree}` 등 읽기 전용 검사). `test`의 독자 이력이나 main 전용 hotfix 때문에 비후손 관계가 생기면 force reset/push로 덮어쓰지 않는다. 승인된 비파괴 병합/릴리스 브랜치 전략으로 이력을 통합하고 바뀐 결과 tree를 다시 검증한다. main 전용 변경은 다음 develop 후보에도 승인된 방식으로 포함해야 한다. 이번 시작점의 main과 develop은 SHA가 다르지만 tree가 같은 상태이며, 이것을 일반 규칙으로 가정하지 않는다. 커밋·PR 생성·병합·push·배포 각각은 해당 행위에 대한 별도 사용자 승인 범위를 확인한다.

## 현재 로컬 구성

| 브랜치 | 생성 기준 | 현재 의미 |
|---|---|---|
| `main` | 기존 `origin/main` `aa5341c18a2845daf246774e4dbf1edec20e4ae1` | 원격 main의 로컬 추적 브랜치 |
| `develop` | 기존 로컬 `d02f543f07f89195a2d1963d184e1f6f737fb9b9` | 개발 통합 기준 유지 |
| `test` | 위 `develop` | QA용 로컬 브랜치 준비, 아직 QA 승인 후보 아님 |
| `feature/admin-web-initial` | 위 `develop` | 현재 작업 브랜치, 기존 미커밋 웹 구현·지침 유지 |
| `fix/admin-web-followup` | 위 `develop` | 후속 수정용 로컬 시작점, 수정 완료·승인 의미 아님 |

초기 구현은 아직 커밋되지 않았다. 브랜치 생성만으로 구현이 각 브랜치에 저장되거나 `test`·`main`에 반영되는 것은 아니다. 현재 작업 트리의 미커밋 파일은 `feature/admin-web-initial`에서 보존 중이다. 원격 브랜치는 새로 만들거나 수정하지 않았다. `hotfix/*`는 실제 긴급 수정 발생 시에만 만든다.

## 권장 원격 보호 정책 — 아직 적용하지 않음

GitHub에서 별도 요청을 받으면 `main`, `develop`, `test`에 PR 필수·force push/삭제 금지·필수 검사·검토자 승인을 설정한다. 배포 비밀값은 원격 환경별로 분리한다. 현재 로컬 문서만 작성했으며 GitHub 보호 규칙/Actions가 설치되었다고 주장하지 않는다.

## AI 작업 경계

다른 worktree에서는 미커밋 파일이 보이지 않는다. 커밋 없이 새 worktree로 구현을 옮겼다고 주장하지 않는다. 같은 worktree를 공유하면 한 파일에는 한 작성자만 배정한다. checkout/reset/stash/clean/병합으로 다른 작성자의 변경을 밀어내지 않는다. 원격 작업 승인 전에는 로컬 검사·검토·문서화까지 완료한다.

## Orca 작업공간 카드 — 2026-10-27 생성 확인

사용자 요청으로 브랜치별 별도 작업공간을 실제 생성했다. 기존 개발 공간을 포함해 5개이며, Git worktree와 Orca 등록의 브랜치 일치를 확인했다.

| 카드 | 체크아웃 브랜치 | 경로 |
|---|---|---|
| 개발 · feature/admin-web-initial | `feature/admin-web-initial` | `/Users/woojin/orca/projects/Dasi Siheung Org/dasi-siheung-web` |
| 통합 · develop | `develop` | `/Users/woojin/orca/workspaces/dasi-siheung-web/develop` |
| 수정 · fix/admin-web-followup | `fix/admin-web-followup` | `/Users/woojin/orca/workspaces/dasi-siheung-web/fix` |
| 메인 · main | `main` | `/Users/woojin/orca/workspaces/dasi-siheung-web/main` |
| 테스트 · test | `test` | `/Users/woojin/orca/workspaces/dasi-siheung-web/test` |

새 4개 공간은 커밋된 기준만 포함하는 대기 공간이다. 구현·지침의 미커밋 파일은 기존 개발 공간에만 있다. 자동 에이전트나 설치 훅은 실행하지 않았다. Orca가 생성 과정에서 만든 `dldnwls07/{develop,test,fix,main}` 참조는 보존했으며 카드들은 위 역할 브랜치로 전환했다. 커밋·병합·push·배포는 하지 않았다. 실제 ID/SHA/경로 증거: `docs/orchestration/workflow-2026-10-27/workspaces.json`. 다음 파일 소유자는 기존 개발 공간의 코디네이터다.
