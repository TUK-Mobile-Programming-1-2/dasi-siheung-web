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
| 심사 결과 결정 | 심사 승인 / 반려 / 보류 처리 및 반려 사유(최대 500자) 입력 |
| 공간 검수 대기열 관리 | 대기/보류 목록 실시간 검색, 상태별 필터링, 우선순위 정렬 |
| 대시보드 통계 | 심사 대기/승인/반려 건수 및 신규 등록 요청 실시간 모니터링 |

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

실선은 현재 코드의 실제 통신 및 저장 관계, 점선은 모의(Mock) 동작입니다.  
관리자 웹은 백엔드의 유일한 확정 계약인 `GET /api/v1/system/ping`을 직접 호출해 연결 상태를 확인하며, 관리자 인증 및 심사 데이터는 백엔드 배포 전까지 격리된 메모리 상태로 모의 동작합니다.

```mermaid
flowchart LR
    subgraph WEB["관리자 웹 · React 19 / TypeScript 5.9"]
        direction TB
        LOGIN["로그인 화면<br/>ADM-00 · ServerConnection"]
        DASH["대시보드<br/>ADM-01 · 현황 통계"]
        QUEUE["검수 대기열<br/>ADM-04 · 목록/필터"]
        REVIEW["검수 상세<br/>ADM-02 · 증빙/심사 모달"]
        STORE[("인메모리 상태<br/>src/data.ts")]
        API_CLIENT["시스템 API 클라이언트<br/>src/systemApi.ts"]
    end
    API["Spring Boot API<br/>Cloudtype 운영 서버"]
    PING["GET /api/v1/system/ping<br/>서버 시각·상태 핑"]
    MOCK["모의 데이터 / 세션<br/>src/data.ts"]

    LOGIN --> API_CLIENT
    API_CLIENT -->|실제 CORS 통신 (유일한 확정 API)| PING
    PING --> API
    LOGIN -.->|데모 인증| MOCK
    DASH --> STORE
    QUEUE --> STORE
    REVIEW --> STORE
    STORE -.->|초기화 및 목 데이터| MOCK

    classDef web fill:#172554,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px
    classDef data fill:#083344,stroke:#22d3ee,color:#ecfeff,stroke-width:1.5px
    classDef external fill:#052e16,stroke:#4ade80,color:#f0fdf4,stroke-width:1.5px
    classDef mock fill:#292524,stroke:#a8a29e,color:#fafaf9,stroke-dasharray:5 5
    class LOGIN,DASH,QUEUE,REVIEW web
    class STORE,API_CLIENT data
    class API,PING external
    class MOCK mock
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
| `src/App.tsx` | 전체 SPA 라우팅, 인증 가드(Protected Route), 화면 전환 및 심사 모달 | `App`, `ProtectedLayout`, `LoginView`, `DashboardView`, `QueueView`, `ReviewView` |
| `src/ServerConnection.tsx` | 로그인 화면의 백엔드 핑 호출 UI, 로딩·재시도·KST 시각 렌더링 | `ServerConnection` |
| `src/systemApi.ts` | 백엔드 `GET /api/v1/system/ping` 호출, 10초 타임아웃, 응답 유효성 검증 | `fetchPing`, `SystemPingEnvelope`, `SystemPingData` |
| `src/data.ts` | 공간 검수 도메인 모델, 증빙 서류 정합성 검증 데이터, 인메모리 상태 갱신 함수 | `SpaceReviewItem`, `EvidenceDocument`, `getInitialQueue`, `updateReviewItem` |
| `src/styles.css` | Figma v3 기반 디자인 토큰, 반응형 레이아웃, 모달, 접근성 스타일 | CSS Variables, Utility Classes |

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
- 기본값: 백엔드 Cloudtype 운영 서버
- 로컬 백엔드를 연동하려면 `VITE_API_BASE_URL=http://localhost:8080`으로 변경합니다.
- `VITE_*`는 브라우저 번들에 포함되는 공개 설정이므로 토큰·비밀번호를 입력하지 마세요.

### 3. 개발 서버 실행
```sh
npm run dev        # http://localhost:5173
# 모의 에러 상태 테스트: http://localhost:5173/?mock=error
```

### 4. 테스트 및 빌드 검증
```sh
npm test           # Vitest 단위·통합 테스트 실행 (72개 전체 통과)
npm run typecheck  # TypeScript 정적 타입 검사 (tsc --noEmit)
npm run build      # 타입 검사 + 프로덕션 빌드 (dist/ 생성)
```

---

## 현재 상태 (2026-10-27)

- **유일한 확정 백엔드 연동 API**: `GET /api/v1/system/ping`
  - 로그인 화면의 "서버 연결 확인"에서 실제 운영 백엔드를 호출합니다.
  - 응답 Envelope(`success: true`, `data.status: "OK"`, `serverTime`)와 10초 타임아웃, 네트워크/CORS 에러 핸들링을 정상 지원합니다.
  - 서버 시각은 KST(한국 표준시)로 변환되어 표시됩니다.
- **관리자 비즈니스 기능 (In-Memory Mock)**:
  - 백엔드에 관리자 전용 인증 및 검수 API가 아직 배포되지 않아, 로그인 및 검수 데이터는 `src/data.ts`의 Mock 데이터 기반으로 메모리에서 안전하게 동작합니다.
  - 새로고침 시 초기화되며, 백엔드 API 명세 추가 시 교체 가능하도록 클라이언트 구조가 분리되어 있습니다.
- **품질 검증 통과 (72 tests)**:
  - `src/App.test.tsx` (14 tests): 라우팅 보호, 로그인 폼 유효성, 검수 승인/반려/보류 모달 상호작용
  - `src/data.test.ts` (15 tests): 검수 항목별 증빙 서류 매핑, ID 고유성, 통계 집계 정합성
  - `src/ServerConnection.test.tsx` (4 tests): 서버 핑 UI, 로딩 및 재시도 상태
  - `src/systemApi.test.ts` (39 tests): 핑 파싱, ISO8601 시각 검증, AbortController 타임아웃 및 네트워크 오류 핸들링
  - Strict TypeScript 및 Vite 프로덕션 빌드 통과.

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
