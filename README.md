# 다시시흥 · 관리자 웹

> 빈 상가를 짧은 판매·전시 공간으로 연결하는 서비스 — 운영팀용 관리자 웹

시흥 정왕동·거북섬·배곧의 빈 상가와 팝업·전시·체험 공간이 필요한 이용자를 잇는 **다시, 시흥**의 관리자 웹입니다.
운영팀이 공간 검수, 신고·회원 조치, FAQ, 1:1 문의 답변을 처리합니다. 관리자(ADMIN) 계정만 로그인할 수 있습니다.

| 주소 | |
| --- | --- |
| 관리자 웹 (Vercel) | https://dasi-siheung-web-develop.vercel.app |
| 백엔드 API | https://port-0-dasi-siheung-backend-mvi7gzqc5a140e65.sel3.cloudtype.app |
| Swagger UI | https://port-0-dasi-siheung-backend-mvi7gzqc5a140e65.sel3.cloudtype.app/swagger-ui.html |

> 백엔드는 Cloudtype 무료 플랜이라 하루 한 번 중지됩니다. 응답이 없으면 백엔드 담당자에게 알려주세요.

## 화면

| 경로 | 화면 | 주요 기능 | API (`/api/v1/admin/...`) |
| --- | --- | --- | --- |
| `/login` | 로그인 | 관리자 계정만 진입 | 인증 API |
| `/dashboard` | 대시보드 | 검수 대기·공개 공간·검토 중 신청·처리 대기 신고 수, 검수 대기 목록·최근 등록 공간 | `dashboard` |
| `/reviews`, `/reviews/:id` | 공간 검수 | 상태별 대기열(페이지네이션), 증빙·5개 확인 항목, 승인·수정 요청·공개 보류(사유 최대 1000자) | `spaces`, `spaces/{id}/reviews` |
| `/spaces` | 공간 등록 현황 | 등록 현황(ADM-05), 상권 테마 보정 | `spaces`, `spaces/{id}/theme` |
| `/reports` | 신고 관리 | 신고 목록·상세(증거 사진), 처리 | `reports`, `reports/{id}/resolve` |
| `/members` | 회원 관리 | 이용 정지·해제 | `members/{id}/suspend`, `unsuspend` |
| `/faqs` | FAQ 관리 | 추가·수정·삭제, 순서 변경 | `faqs`, `faqs/{id}`, `faqs/order` |
| `/inquiries` | 1:1 문의 | 목록·상세, 답변 등록(앱 푸시) | `inquiries`, `inquiries/{id}/answer` |

## 코드 구조

| 파일 | 역할 |
| --- | --- |
| `src/App.tsx` | 라우팅, 로그인, 관리자 전용 보호 라우트, 데모 모드 |
| `src/Live.tsx` | 대시보드, 검수 대기열, 검수 상세(증빙·체크리스트·결정) |
| `src/Reports.tsx`, `Members.tsx`, `Faqs.tsx`, `Inquiries.tsx` | 신고·회원·FAQ·1:1 문의 관리 |
| `src/adminApi.ts` | API 호출, 응답 검증(파서), 오류·`fieldErrors` 처리, 엔드포인트 |
| `src/session.ts`, `sessionContext.tsx` | 메모리 전용 세션: 로그인·ADMIN 확인·401 재발급(단일 요청)·로그아웃·늦은 응답 폐기 |
| `src/ui.tsx`, `styles.css`, `useModalFocus.ts` | 공용 화면 틀·모달, Figma 디자인 토큰, 모달 키보드 포커스 |
| `src/data.ts` | **데모 전용** 예시 데이터 |

## 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| 언어 · 프레임워크 | React 19, TypeScript 5.9, React Router 7 |
| 빌드 | Vite 8 |
| 스타일 | Vanilla CSS (디자인 토큰 · CSS 변수) |
| 테스트 | Vitest 5, Testing Library, jsdom — 테스트 249건 통과(2026-11-17 로컬 실행) |
| 배포 | Vercel (SPA rewrite: `vercel.json`) |

## 로컬 실행

Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`(22.22.2 이상 22.x, 24.15.0 이상 24.x, 또는 26.0.0 이상)과 npm 10 이상이 필요합니다(`package.json` `engines.node` 기준).

```sh
npm ci
cp .env.example .env.local   # 기본값: Cloudtype 운영 서버
npm run dev                  # http://localhost:5173
```

- 로그인과 검수 결정은 운영 서버에 실제로 요청합니다. 로컬 백엔드를 쓰려면 `VITE_API_BASE_URL=http://localhost:8080`.
- `VITE_*` 값은 브라우저 번들에 들어가므로 토큰·비밀번호를 넣지 마세요.
- 관리자 계정은 가입이 아니라 DB 승격으로 만듭니다(백엔드 `docs/ADMIN_GUIDE.md`).

### 로컬 검사 및 pre-push 훅

이 저장소는 GitHub Actions(`.github/workflows`) 대신 로컬 전체 검사와 `pre-push` 훅으로 검증합니다.

```sh
npm run check       # 전체 검사 (check:no-ci → typecheck → test → build)
npm run check:no-ci # .github/workflows 디렉터리 미존재 확인
npm run typecheck   # 타입 검사
npm test            # 단위·통합 테스트
npm run build       # 타입 검사 + 프로덕션 빌드
```

푸시 전에 `npm run check`를 자동 실행하려면 로컬 저장소에서 훅 경로를 한 번 설정하세요.

```sh
git config core.hooksPath .githooks
```

## 배포

- Vercel 프로젝트(`dasi-siheung-web-develop`)는 Git에 연결되어 있지 않고 CLI(`vercel deploy --prod`)로 배포합니다. 브랜치를 병합해도 자동 배포되지 않습니다.
- 새 배포 주소가 생기면 백엔드 CORS 허용 목록에 추가해야 합니다(백엔드 PR #67).
- 작업은 `feature/*`, `fix/*` 브랜치에서 하고 `develop`으로 PR을 올립니다. 검증된 `develop`은 `main`으로 병합합니다.

## 현재 상태 (2026-11-17)

- 실서버 관리자 API 16개 경로 연동: 대시보드, 공간 검수, 공간 등록 현황·상권 테마, 신고, 회원 조치, FAQ, 1:1 문의
- 1:1 문의 관리, 점검 결함 수정, 모달 키보드 포커스 유지, Vercel 배포 완료

## 관련 저장소

| 저장소 | 역할 |
| --- | --- |
| [backend](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-backend) | Spring Boot API · PostgreSQL/PostGIS(Supabase) · Cloudtype 배포 |
| [android](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-android) | 이용자·공간 제공자 Android 앱 |
| [ios](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-ios) | 이용자·공간 제공자 iOS 앱 (SwiftUI) |
| [web](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-web) | **관리자 웹** |
