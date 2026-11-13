# 다시시흥 · 관리자 웹 (feature/admin-web-initial)

> 빈 상가를 짧은 판매·전시 공간으로 연결하는 서비스 — 공간 검수·심사·승인 관리자 웹

시흥 정왕동·거북섬·배곧의 유휴 상가와 팝업·전시·체험 공간이 필요한 이용자를 연결하는 **다시시흥** 플랫폼의 공간 심사 및 승인용 관리자 웹 콘솔입니다. 호스트가 제출한 공간 정보 및 증빙 서류를 검토하고 승인·반려·보류 결정을 처리합니다.

| 운영 서버 / 사이트 | 주소 |
| --- | --- |
| 백엔드 API 기본 주소 | https://port-0-dasi-siheung-backend-mvi7gzqc5a140e65.sel3.cloudtype.app |
| 백엔드 연결 확인 (Ping) | https://port-0-dasi-siheung-backend-mvi7gzqc5a140e65.sel3.cloudtype.app/api/v1/system/ping |
| Swagger UI | https://port-0-dasi-siheung-backend-mvi7gzqc5a140e65.sel3.cloudtype.app/swagger-ui.html |
| 로컬 관리자 웹 | http://localhost:5173 |

| 핵심 관리 업무 (P0) | 관리자 웹 책임 |
| --- | --- |
| 공간 검수 및 심사 | 호스트 제출 정보(위치, 면적, 대여료) 및 증빙 서류(사업자등록증, 임대차계약서 등) 교차 검증 |
| 심사 결과 결정 | 공개 승인 / 수정 요청 / 공개 보류 처리. 사유는 수정 요청·공개 보류에 필수(최대 1000자), 승인은 증빙 1건 이상 + 확인 항목 5개 필수 |
| 공간 검수 대기열 관리 | 서버 페이지네이션(page/size)과 상태별 목록(검수 대기 · 수정 요청 · 공개 보류). 서버가 키워드 검색을 지원하지 않아 검색은 제공하지 않음 |
| 대시보드 통계 | 서버가 집계한 검수 대기·공개 공간·검토 중 신청·처리 대기 신고 수와 최근 등록 공간 |

---

## 목차

1. [브랜치 흐름](#브랜치-흐름)
2. [시스템 구성](#시스템-구성)
3. [모듈 및 컴포넌트 구조 (Graphify)](#모듈-및-컴포넌트-구조-graphify)
4. [기술 스택](#기술-스택)
5. [로컬 실행 및 빌드·검증](#로컬-실행-및-빌드검증)
6. [현재 상태 (2026-10-27)](#현재-상태-2026-10-27)
7. [참고 및 관련 저장소](#참고-및-관련-저장소)

---

## 브랜치 흐름

웹 저장소는 [브랜치 운영 지침](docs/workflow/BRANCHING.md)을 준수합니다. 현재 구현 작업은 `feature/admin-web-initial`에서 진행되며, 검증 후 PR을 통해 순차 통합됩니다.

```mermaid
flowchart LR
    F["feature/admin-web-initial<br/>관리자 초기 구현"] -->|PR · 리뷰| D["develop<br/>개발 통합 기준"]
    FX["fix/*<br/>오류 수정"] -->|PR · 리뷰| D
    D -->|후보 승격| T["test<br/>QA 통합 검증"]
    T -->|승인 후 반영| M["main<br/>릴리스 기준"]
    classDef feature fill:#172554,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef dev fill:#083344,stroke:#22d3ee,color:#ecfeff,stroke-width:1.5px
    classDef test fill:#431407,stroke:#fb923c,color:#fff7ed,stroke-width:2px
    classDef release fill:#2e1065,stroke:#c084fc,color:#faf5ff,stroke-width:1.5px
    class F,FX feature
    class D dev
    class T test
    class M release
```

---

## 시스템 구성

**실서버 모드**와 **데모 모드**는 서로 섞이지 않습니다. 로그인 화면에서 이메일·비밀번호로 직접 로그인하면 실서버 모드, "데모로 둘러보기"를 직접 누르면 데모 모드입니다. 실서버 호출이 실패해도 데모 데이터로 자동 대체하지 않습니다.

- 계약 출처: 백엔드 컨트롤러/DTO/서비스 소스(main `57ebad8`)를 손으로 옮긴 타입과 런타임 검증입니다. 정적 `openapi3.yaml`은 ping만 있어 사용하지 않으며 **공식 생성 스키마가 아닙니다**. 출처·직렬화 규칙·픽스처는 [contract-provenance.md](docs/orchestration/admin-api-2026-11-04/contract-provenance.md).
- 로그인 세션(액세스·리프레시 토큰)은 **이 탭의 메모리에만** 있습니다. 새로고침하면 다시 로그인해야 하며 localStorage/sessionStorage/URL/로그에 남기지 않습니다.
- `member.role`이 `ADMIN`이 아니면 세션을 만들지 않고 방금 받은 리프레시 토큰을 폐기합니다.

```mermaid
flowchart LR
    subgraph WEB["관리자 웹 · React 19 / TypeScript 5.9"]
        direction TB
        LOGIN["로그인<br/>ADM-00 · 이메일/비밀번호"]
        LIVE["실서버 화면<br/>src/Live.tsx · 대시보드/대기열/검수"]
        DEMO["데모 화면<br/>src/App.tsx · src/data.ts"]
        SESSION["메모리 세션<br/>src/session.ts<br/>401 단일 비행 갱신 · 로그아웃 정리"]
        CLIENT["API 클라이언트<br/>src/adminApi.ts<br/>봉투·오류·런타임 검증"]
        SYS["핑 확인<br/>src/systemApi.ts"]
    end
    API["Spring Boot API<br/>/api/v1/auth · /api/v1/admin"]

    LOGIN -->|직접 로그인| SESSION
    LIVE --> SESSION --> CLIENT -->|Bearer · HTTPS| API
    LOGIN -->|서버 연결 확인| SYS --> API
    LOGIN -.->|"데모로 둘러보기 (명시 선택)"| DEMO

    classDef web fill:#172554,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef external fill:#052e16,stroke:#4ade80,color:#f0fdf4,stroke-width:1.5px
    classDef mock fill:#292524,stroke:#a8a29e,color:#fafaf9,stroke-dasharray:5 5
    class LOGIN,LIVE,SESSION,CLIENT,SYS web
    class API external
    class DEMO mock
```

---

## 모듈 및 컴포넌트 구조 (Graphify)

컴포넌트 의존 관계와 데이터 흐름을 도식화했습니다. `App.tsx`가 전체 라우팅과 관리자 전역 네비게이션을 통제하며, 비즈니스 상태는 `data.ts`, 외부 통신은 `systemApi.ts`로 관심사를 분리했습니다.

```mermaid
flowchart TB
    subgraph ENTRY["엔트리포인트"]
        M["main.tsx<br/>React Root"]
    end
    subgraph ROUTER["라우팅 및 레이아웃"]
        A["App.tsx<br/>라우팅 · 네비게이션 · 모달 관리"]
    end
    subgraph VIEWS["화면 컴포넌트"]
        L["LoginView<br/>(ADM-00 데모 로그인)"]
        D["DashboardView<br/>(ADM-01 통계/현황)"]
        Q["QueueView<br/>(ADM-04 검수 대기열)"]
        R["ReviewView<br/>(ADM-02 검수 상세/증빙)"]
    end
    subgraph SYSTEM["외부 연동"]
        SC["ServerConnection.tsx<br/>서버 핑 확인 UI"]
        SA["systemApi.ts<br/>fetchPing · AbortController"]
    end
    subgraph MODEL["데이터 모델 및 저장소"]
        DATA["data.ts<br/>SpaceReviewItem · getInitialQueue · updateReviewItem"]
    end

    M --> A
    A --> L
    A --> D
    A --> Q
    A --> R
    L --> SC
    SC --> SA
    D --> DATA
    Q --> DATA
    R --> DATA

    classDef entry fill:#431407,stroke:#fb923c,color:#fff7ed,stroke-width:2px
    classDef router fill:#1e1b4b,stroke:#818cf8,color:#e0e7ff,stroke-width:1.5px
    classDef views fill:#172554,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef system fill:#052e16,stroke:#4ade80,color:#f0fdf4,stroke-width:1.5px
    classDef model fill:#083344,stroke:#22d3ee,color:#ecfeff,stroke-width:1.5px
    class M entry
    class A router
    class L,D,Q,R views
    class SC,SA system
    class DATA model
```

### 주요 모듈 및 심볼

| 모듈 / 파일 | 역할 및 내용 | 주요 심볼 / 컴포넌트 |
| --- | --- | --- |
| `src/main.tsx` | 애플리케이션 진입점 및 React 루트 렌더링 | `createRoot` |
| `src/App.tsx` | 라우팅, 로그인(실서버), 보호 라우트(실서버 세션 또는 명시적 데모), 데모 화면 | `App`, `Login`, `Protected`, `Pick` |
| `src/Live.tsx` | 실서버 대시보드·검수 대기열·검수 상세(증빙·체크리스트·결정 확인) | `LiveLayout`, `LiveDashboard`, `LiveQueue`, `LiveReviewRoute` |
| `src/adminApi.ts` | 계약 타입, 런타임 검증(파서), 봉투/오류/fieldErrors, HTTP 호출, 엔드포인트 | `callApi`, `adminEndpoints`, `ApiError`, `parse*` |
| `src/session.ts`, `src/sessionContext.tsx` | 메모리 전용 세션: 로그인·ADMIN 게이트·401 갱신(회전·단일 비행)·로그아웃·오래된 응답 폐기 | `AdminSession` |
| `src/liveFormat.ts` | 서버 enum 한글 표기, 결정별 실제 서버 효과 문구, 시각 표시 | `STATUS_LABEL`, `DECISION_EFFECT` |
| `src/ui.tsx` | 데모·실서버 공용 Figma UI(셸, 모달, 아이콘, 404) | `Shell`, `ConfirmDialog` |
| `src/ServerConnection.tsx`, `src/systemApi.ts` | 공개 핑 확인 UI와 클라이언트, 공용 API 기본 주소 검증 | `ServerConnection`, `apiBaseUrl` |
| `src/data.ts` | **데모 전용** 메모리 데이터와 사유 검증(최대 1000자) | `FIXTURE`, `mockApi`, `validateReason` |
| `src/styles.css` | Figma v3 디자인 토큰, 반응형, 모달, 접근성 스타일 | CSS Variables |

---

## 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| **언어 · 프레임워크** | React 19, TypeScript 5.9 |
| **빌드 · 번들러** | Vite 8 |
| **라우팅** | React Router v7 |
| **스타일링** | Semantic HTML5, Vanilla CSS (Design Tokens & CSS Variables) |
| **테스트** | Vitest 5, Testing Library (React, Jest-DOM, User-Event), JSDOM |
| **협업 · 형상 관리** | Git, GitHub (PR 기반 리뷰), AI 오케스트라 워크플로우 |

---

## 로컬 실행 및 빌드·검증

### 준비물
- Node.js `20.x` 이상
- npm `10.x` 이상

### 1. 패키지 설치
```sh
npm ci --cache .cache/npm
```

### 2. 환경 변수 설정
```sh
cp .env.example .env.local
```
- 기본값: 백엔드 Cloudtype 운영 서버. **로그인 버튼과 검수 결정은 이 서버에 실제 요청을 보냅니다**(자동 로그인·저장된 자격 증명 없음). 로컬 검증은 계약 픽스처를 가로채는 브라우저 QA(`docs/orchestration/admin-api-2026-11-04/qa/`)를 사용하세요.
- 로컬 백엔드를 연동하려면 `VITE_API_BASE_URL=http://localhost:8080`으로 변경합니다.
- `VITE_*`는 브라우저 번들에 포함되는 공개 설정이므로 토큰·비밀번호를 입력하지 마세요.

### 3. 개발 서버 실행
```sh
npm run dev        # http://localhost:5173
# 데모 모드 오류 상태 확인: 로그인 화면에서 데모 진입 전 http://localhost:5173/?mock=error
```

### 4. 테스트 및 빌드 검증
```sh
npm test           # Vitest 단위·통합 테스트 실행
npm run typecheck  # TypeScript 정적 타입 검사 (tsc --noEmit)
npm run build      # 타입 검사 + 프로덕션 빌드 (dist/ 생성)
```

---

## 현재 상태 (2026-11-04)

- **구현**: 백엔드 소스(main `57ebad8`)의 관리자 계약에 맞춘 로그인·대시보드·서버 페이지네이션 대기열·검수 상세·결정 등록. 데모 모드는 별도로 보존.
- **검증한 것**: 백엔드 모양의 fetch 픽스처에 대한 `npm test`(단위·통합), `npm run build`, 계약 픽스처를 가로챈 데스크톱/모바일 브라우저 흐름.
- **검증하지 못한 것**: 실제 서버의 로그인·승인. 2026-11-04 문서화된 Cloudtype 주소가 플랫폼 HTML 404를 반환해 실서버 호출은 하지 않았습니다. **실서버 인증·검수 동작은 검증되지 않았습니다.**
- **서버에 없어 만들지 않은 것**: 키워드 검색, '재제출' 별도 상태/건수(재제출은 서버에서 `PENDING_REVIEW`로 돌아옴), 자동 증빙 대조, 예약 확정 수·신고 목록(이번 API에 없음), 임시 저장.
- 자세한 변경·검사 결과·제한: [implementation.md](docs/orchestration/admin-api-2026-11-04/implementation.md)

---

## 참고 및 관련 저장소

- [브랜치 운영 지침](docs/workflow/BRANCHING.md) · [AI 모델·오케스트라 지침](docs/workflow/AI_ORCHESTRA.md) · [개발 인계](docs/developer-brief.md)
- [제품 범위](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-docs/blob/main/docs/product-scope.md) · [미정 항목](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-docs/blob/main/docs/pending-decisions.md) · [공통 브랜치 운영](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-docs/blob/main/docs/branching.md)

| 저장소 | 역할 |
| --- | --- |
| [backend](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-backend) | Spring Boot API 서버 · DB(PostgreSQL/PostGIS) · 인증 · 백엔드 도메인 |
| [android](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-android) | 공통·이용자·제공자(호스트) 전용 Android 모바일 앱 (Kotlin / Compose) |
| [web](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-web) | **공간 검수·심사·승인용 관리자 웹 (React 19 / TypeScript / Vite)** |
| [infra](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-infra) | 클라우드 인프라(Cloudtype, Supabase) 및 테스트·운영 배포 환경 |
| [docs](https://github.com/TUK-Mobile-Programming-1-2/dasi-siheung-docs) | 기획·디자인 시스템·QA·공통 아키텍처 및 요구사항 정의 |
