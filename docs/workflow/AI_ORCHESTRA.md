# 웹 AI 오케스트라 · 모델과 effort 운영

2026-10-27 기준. 사용자 지정 모델 여섯 개를 허용 목록으로 사용한다. `effect`는 이 문서에서 **effort(추론 강도)**로 해석한다. `gemini4 agron`은 공식 모델명 **Gemini 4 Argon**(`gemini-4-argon`)의 사용자 표기로 보존·매핑한다. 다른 모델로 자동 대체하지 않는다.

## 모델별 강점과 배정

아래 역할은 공식 제품 설명을 참고한 **이 레포의 운영 선택**이며 모델 간 실측 우열이나 정확도 보장은 아니다. 공식 출시 여부와 이 계정/Orca에서의 실행 가능 여부는 다르다.

| 모델 / 공식 ID | 공식 설명의 요점 | 이 레포의 우선 역할 | 시작 강도 / 상향 조건 |
|---|---|---|---|
| OpenAI GPT-6.1 Sol / `gpt-6.1-sol` | 복잡한 코딩·도구 작업의 품질/비용 균형 | 조정자 선호 모델, OpenAPI 계약 분석, 통합 판단·일반 구현 대체 | `medium`; 권한·상태 전이·교차 모듈 문제 `high` |
| OpenAI GPT-6.1 Terra / `gpt-6.1-terra` | 빠른 시각 추론·정밀 컴퓨터 사용·명료한 글쓰기 | 브라우저 QA·접근성·스크린샷 비교·독립 검토 | `medium`; 복잡한 다중 화면 회귀 `high` |
| Google Gemini 3.8 Flash / `gemini-3.8-flash` | Flash의 속도/효율과 장기 소프트웨어·에이전트 작업 | 범위가 명확한 조사·문서 요약·테스트 초안·반복적 작은 작업 | `low` 조사/정리, `medium` 코드 분석; 재현이 어려운 문제 `high` |
| Google Gemini 4 Argon / `gemini-4-argon` | 어려운 문제·복잡한 코딩을 위한 깊은 추론 | 독립 아키텍처/계약 검토, 모델 간 판단 충돌 해소 | `medium`; 복잡한 동시성·보안 설계 `high` |
| Anthropic Claude Sonnet 5.5 / `claude-sonnet-5-5` | 속도와 지능 균형, 빠른 코딩 작업 | 일상 React/TypeScript 구현·API 연결·일반 버그 수정의 기본 작성자 | 명확한 에이전트 코딩 `medium`; 여러 파일·어려운 디버깅 `high` |
| Anthropic Claude Opus 5.5 / `claude-opus-5-5` | 깊은 판단과 복잡한 작업에 배정하는 상위 역할 | 어려운 상태/권한 설계, 반복 실패 원인 분석·큰 리팩터링 | `medium` 검토, 고위험/복잡한 문제 `high`; 긴 작업은 근거가 있을 때 `xhigh` |

근거: [OpenAI 모델](https://developers.openai.com/api/docs/models), [Sol/Terra와 effort](https://developers.openai.com/api/docs/guides/latest-model), [Flash](https://ai.google.dev/gemini-api/docs/whats-new-gemini-3.8), [Argon](https://ai.google.dev/gemini-api/docs/latest-model), [Sonnet](https://platform.claude.com/docs/en/models/sonnet-5-5/overview), [Opus](https://platform.claude.com/docs/en/models/opus-5-5/overview). 성능·지연·비용은 작업/도구/계정에 따라 달라지므로 검증 결과로 배정을 조정한다.

## 강도는 제공사별로 설정한다

| 제공사/모델 | 확인한 공식 값 | 이 레포의 기본 |
|---|---|---|
| Sol | `low`, `medium`, `high`, `xhigh`, `max` (`none` 미지원) | `medium` |
| Terra | `none`, `low`, `medium`, `high`, `xhigh`, `max` | `medium`; 단순 확인 `low` |
| Gemini 3.8 Flash / 4 Argon | thinking level `low`, `medium`, `high`; 기본 `medium`, `minimal` 미지원 | 작업 표에 따라 `low`/`medium` |
| Opus/Sonnet 5.5 | `low`, `medium`, `high`, `xhigh`, `max`; API 기본은 Opus `medium`, Sonnet `high` | 명시적 `medium`에서 시작, 복잡도에 따라 상향 |

근거: [OpenAI effort](https://developers.openai.com/api/docs/guides/latest-model), [Gemini Flash thinking](https://ai.google.dev/gemini-api/docs/whats-new-gemini-3.8), [Argon thinking](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-argon), [Claude effort](https://platform.claude.com/docs/en/build-with-claude/effort). 같은 `high`라도 제공사·모델별 계산량은 같지 않다. `effort`는 권한·테스트 생략·답변 길이·동시 작업 수 설정이 아니다.

### 작업별 적용 규칙

| 상황 | 권장 배정 / 강도 | 필요한 증거 |
|---|---|---|
| 문구·문서·작은 스타일 수정 | Flash `low` 또는 Sonnet `medium` | 관련 diff/화면 확인, 불필요한 전체 검사 반복 금지 |
| 일반 폼·필터·OpenAPI DTO/클라이언트 | Sonnet 또는 Sol `medium` | 타입·행동 테스트, 계약 필드/오류 상태 |
| API 재시도·취소·중복 제출·상태 동기화 | Sonnet/Sol `high` | 실패 재현, 타이밍/중복 부작용 검증 |
| 실제 관리자 권한·증빙 접근·제재 기능 | Sol/Opus `high` + 다른 모델 독립 검토 | 서버 권한 계약, 401/403, 민감 데이터 노출/권한 경계 |
| Figma 비교·반응형·접근성 QA | Terra `medium`, 복잡하면 `high` | 실제 뷰포트/스크린샷·키보드/DOM, 추측과 관찰 구분 |
| 원인 불명의 다중 파일 회귀·설계 충돌 | Opus 또는 Argon `high` | 가설·재현·대안·검사 결과 |
| 장기 고난도 분석 | 지원 모델 `xhigh`, Gemini는 `high` | 먼저 작업 분해, 더 낮은 강도 실패/품질 차이 근거 |

`max`는 기본값으로 쓰지 않는다. `high/xhigh`로 해결되지 않는 구체적 난제와 추가 계산의 기대 이득을 기록할 때만 지원 모델에 제한적으로 적용한다. 짧은 검토에 무조건 최고 강도를 쓰지 않는다. 같은 실패가 반복되면 강도만 올리지 말고 계약·재현·도구·환경을 먼저 확인한다. 정상 완료 후 낮은 강도로 내려 비용/시간과 품질을 비교한다.

## 팀 구조와 파일 소유권

```text
사용자
  └─ 조정자 (Sol 선호; 현재 세션 실제 모델은 별도 확인)
       ├─ 구현 작성자: Sonnet 기본 / Opus 복잡한 작업
       ├─ 조사 보조: Flash (읽기/명시적 문서 파일만)
       ├─ 독립 설계 검토: Argon (보고서만)
       └─ 브라우저 QA·검토: Terra (보고서/검증 산출물만)
```

여섯 모델을 상시 동시에 실행하지 않는다. 기본은 조정자+작성자+독립 검토자이며, 조사/설계 모델은 실제 독립 하위 작업이 있을 때만 켠다. 허용 동시 슬롯은 Orca가 제공하는 한도를 따르고, 같은 파일/기능에 병렬 작성자를 두지 않는다. 검토자는 자기 검토 보고서 외 소스를 고치지 않는다. 수정은 원래 작성자에게 돌린다. 조정자가 직접 수정할 경우 기존 작성자의 배정을 먼저 종료·차단하고 소유권 변경을 기록한다.

이 문서가 기존의 영구적인 “Claude만 소스 작성” 규칙을 대체한다. **현재 Task의 파일 소유자**가 기준이다. 모델/제공사보다 단일 작성자와 검증이 우선한다. 이전 날짜의 teams/task 기록은 이력이며 실행 중인 작업으로 취급하지 않는다.

### 대체·제한 상황

사용량 제한/인증 실패/모델 미지원이 확인되면 현재 Dispatch를 안전하게 정리하고 요청 모델·실효 모델·실패 이유를 기록한다. 이 허용 목록 안에서 같은 역할에 적합한 모델로 재배정할 수 있지만 변경을 사용자에게 알리고 manifest에 남긴다. Sonnet 구현 대체는 Sol, 복잡한 Opus 분석 대체는 Argon 또는 Sol `high`, Terra QA 대체는 도구가 있는 다른 허용 모델을 선택한다. 근거 없는 API 모델 ID 추측, 자동 모델 업그레이드, 계정/전역 기본값 변경, 무제한 재시도는 하지 않는다. 사용자 소유 터미널은 강제로 종료하지 않는다.

## Orca 실행 규칙

모든 위임은 Orca orchestration으로 수행한다. 비-Orca subagent를 섞지 않는다. 매 작업 전에 해당 버전 `orca skills get orchestration`을 읽는다. 각 Task는 목표·파일·금지 범위·완료 조건·모델·강도·정리 책임자를 가진다. 실제 Task/Dispatch/터미널 핸들을 teams.json에 기록한다. 시작 성공은 완료가 아니다.

공식 API ID가 Orca provider의 selector와 같다고 가정하지 않는다. Codex/Claude/Antigravity 어댑터가 모델 및 effort를 전달하는지 실제 launch receipt와 provider 상태를 확인한다. 특히 Gemini thinking level을 CLI `--effort`로 무조건 전달하지 않는다. 어댑터가 노출하지 않으면 “공식 지원 / 로컬 전달 미검증”으로 기록하고 지원 경로를 확인한다. 호출 요청값과 실효값을 구분하고 실제 모델이 증명되지 않으면 미확인으로 둔다. 현재 세션 모델을 문서만으로 Sol로 바꾸었다고 주장하지 않는다.

selector 검증에 사용할 실행 요청 예(명령 문자열 자체는 실행 증거가 아님):

```sh
orca orchestration worker-start --worktree current --agent codex --model gpt-6.1-terra --effort medium --spec '<대상·범위·완료 조건>' --json
```

이번 설정 작업의 [launch evidence](../orchestration/workflow-2026-10-27/launch-evidence.json)는 Orca가 Terra/medium을 requested/effective로 보고하고 turn_started를 관찰한 기록이다. 검토자 자신에게는 이 receipt가 없어 미확인이라고 보고했으며, 독립적인 제공사 내부 모델 attestation까지 증명한 것은 아니다. 다른 모델/계정/후속 실행은 다시 확인한다.

사용자 요청 없는 백그라운드 무기한 실행은 하지 않는다. 완료/실패 보고를 읽고, 질문에 답한 다음 inbox 배치를 ack한다. heartbeat는 주입된 preamble 주기를 지킨다. 확인된 정산 후 **lifecycle 소유자만** 적격 작업 터미널을 재사용/release한다. 사용자 소유·이미 보유 처리된 터미널은 보존하며 강제 종료하지 않는다. abandon/fence는 배정 차단이지 프로세스 종료 증거가 아니다. 파일을 새 작성자에게 넘기기 전에 이전 배정을 차단하고 소유권을 기록한다. 미확인 liveness를 종료로 추측하지 않는다. 같은 실패 세 번의 회로 차단은 우회하지 않는다.

## 웹 개발의 고정 경계

변경은 이 web 레포의 할당 파일만. backend/Android/infra/docs 별도 레포와 Figma/Docs/Notion은 읽기 전용이다. 실제 관리자 API는 최신 OpenAPI에 있는 것만 연동한다. 현재 확인된 실제 계약은 공개 ping이며 관리자 데모와 권한을 혼동하지 않는다. 브랜치 전환·커밋·원격 반영은 [브랜치 지침](BRANCHING.md)에 따른다. 모델 강도를 높여도 이 경계는 바뀌지 않는다.

각 결과는 변경 내용·검증한 SHA/파일·명령 종료 코드·해당 변경에 필요한 브라우저 증거·미실행 검사와 사유·남은 제한을 포함한다. 문서 전용 작업은 링크/구조/규칙/참조 검증으로 충분하며 무관한 앱 빌드나 브라우저 검증을 요구하지 않는다. 코드/릴리스 작업은 실제 관련 사용자 플로우를 확인한다. 모델의 자기평가를 독립 검증 통과로 기록하지 않는다. 다음 소유자/정리 상태까지 기록해야 완료다.
