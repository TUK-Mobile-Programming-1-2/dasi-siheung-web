# 다시시흥 — 공간 검수·승인용 관리자 웹

개발 운영: [브랜치 지침](docs/workflow/BRANCHING.md) · [AI 모델·effort·오케스트라 지침](docs/workflow/AI_ORCHESTRA.md) · [모델 라우팅 설정](docs/workflow/model-routing.json). 현재 초기 구현과 지침은 로컬 미커밋 상태이며 원격 반영·배포와 구분합니다.

새 개발자가 처음부터 구현합니다. 이전 앱·서버 코드와 일회성 실행 기록은 재사용하지 않습니다.

## 저장소 역할

| 저장소                                                                        | 역할                              |
| ----------------------------------------------------------------------------- | --------------------------------- |
| [backend](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-backend) | 서버 API·인증·도메인·데이터베이스 |
| [android](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-android) | 공통·이용자·제공자 Android 앱     |
| [web](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-web)         | 공간 검수·승인용 관리자 웹        |
| [infra](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-infra)     | 테스트·운영 환경 설정             |
| [docs](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-docs)       | 기획·디자인·QA·공통 결정          |

기존 dasi-siheung은 사용자 요청대로 main·develop의 예약 목적 README만 유지하고 이전 작업 브랜치·초안 PR을 정리합니다. 테스트·운영은 infra에서 구분합니다.

## 먼저 읽기

- [제품 범위](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-docs/blob/main/docs/product-scope.md)
- [미정 항목](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-docs/blob/main/docs/pending-decisions.md)
- [브랜치 운영](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-docs/blob/main/docs/branching.md)
- [개발 인계](docs/developer-brief.md)

main은 검토 기준, develop은 개발 통합 기준이며 직접 push 대신 PR로 반영합니다.

## 관리자 웹 데모 (2026-10-26 첫 구현)

Vite 8 · React 19 · TypeScript 5.9 · 일반 CSS. 로그인(ADM-00, 데모 입장만), 대시보드(ADM-01), 공간 검수 대기(ADM-04), 공간 검수 상세(ADM-02)가 들어 있습니다. **관리자 데이터는 `src/data.ts`의 예시이며 실제 인증·검수 API는 아직 없습니다.**

```sh
npm ci --cache .cache/npm
npm run dev        # http://localhost:5173 , ?mock=error 로 오류·재시도 상태 확인
npm test           # vitest + Testing Library
npm run build      # tsc 타입 검사 + 프로덕션 빌드
```

## 실제 백엔드 연결 확인 (2026-10-27)

백엔드 GitHub `main`·`docs/frontend-guide`의 `src/main/resources/static/docs/openapi3.yaml`과 운영 `/v3/api-docs`를 확인했습니다. 구현된 계약은 공개 `GET /api/v1/system/ping` 하나입니다. 로그인 화면의 **서버 연결 확인**은 이 API를 실제 호출해 `success:true`, `data.status:OK`, ISO8601 `serverTime`을 검사합니다. 서버 시각은 한국 시간으로 표시하며 오류·10초 시간 초과·재시도를 처리합니다. 페이지를 여는 것만으로는 호출하지 않습니다.

기본 주소는 백엔드 README의 Cloudtype 운영 주소입니다. 다른 테스트 서버를 사용하려면 `.env.example`을 `.env.local`로 복사하고 `VITE_API_BASE_URL`을 변경한 뒤 개발 서버를 재시작하거나 다시 빌드하세요. 기본 주소에는 `/api/v1/system/ping`을 붙이지 않습니다. `VITE_*`는 브라우저 번들에 포함되는 공개 설정이므로 비밀번호·토큰을 넣지 마세요. 별도 프록시/백엔드를 만들지 않으며 브라우저 직접 호출이므로 해당 웹 Origin을 백엔드 CORS에서 허용해야 합니다. 네트워크 실패와 CORS 거절은 브라우저에서 확실히 구분할 수 없어 함께 안내합니다.

연결 성공은 서버가 응답했다는 의미만 있으며 관리자 인증이나 권한을 부여하지 않습니다. 요청에는 쿠키·인증 헤더·로그인 입력값이 포함되지 않습니다. 데모 로그인·검수·승인·보류는 기존대로 메모리에서만 동작하고 새로고침 시 초기화됩니다. 관리자 API가 명세에 추가되면 해당 계약에 맞춰 별도 연동해야 합니다.
