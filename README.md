# 다시시흥 — 공간 검수·승인용 관리자 웹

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

main은 검토 기준, develop은 개발 통합 기준이며 직접 push 대신 PR로 반영합니다. 현재 구현·실행 환경은 없습니다.
