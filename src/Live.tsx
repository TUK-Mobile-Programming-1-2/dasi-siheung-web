// 실서버 관리자 화면(로그인한 ADMIN 세션 전용). 데모(App.tsx)와 데이터·상태를 공유하지 않고,
// 호출이 실패해도 예시 데이터로 대체하지 않는다. 서버가 지원하지 않는 기능(키워드 검색·재제출 구분·자동 증빙 대조)은 만들지 않았다.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  adminEndpoints,
  QUEUE_PAGE_SIZE,
  type Member,
  type PageOf,
  type SpaceStatus,
  type SpaceSummary,
} from './adminApi'
import { fmtDateTime, fmtMonthDay, label, REGION_LABEL, STATUS_LABEL } from './liveFormat'
import { Gate, LiveContext, useLive, useRequiredLive, type LiveCtx } from './LiveContext'
import { LiveReviewRoute } from './LiveReview'
import { useSession } from './sessionContext'
import { Badge, Icon, Shell, useTitle, useToast } from './ui'
import { useLoader } from './useLoader'

export { LiveContext, LiveReviewRoute, useLive, type LiveCtx }

// ---------- 레이아웃·공용 상태 ----------

export function LiveLayout({ member, children }: { member: Member; children: ReactNode }) {
  const session = useSession()
  const navigate = useNavigate()
  const api = useMemo(() => adminEndpoints(session.request), [session])
  const [version, setVersion] = useState(0)
  const invalidate = useCallback(() => setVersion((v) => v + 1), [])
  const { toast, region } = useToast()
  const { state: dashboard, reload: reloadDashboard } = useLoader((signal) => api.dashboard(signal), [api, version])
  const logout = useCallback(() => {
    navigate('/login')
    void session.logout()
  }, [navigate, session])
  const ctx = useMemo(
    () => ({ api, dashboard, reloadDashboard, version, invalidate, toast, logout }),
    [api, dashboard, reloadDashboard, version, invalidate, toast, logout],
  )
  const ready = dashboard.status === 'ready' ? dashboard.data : null
  return (
    <LiveContext.Provider value={ctx}>
      <Shell
        counts={{ queue: ready?.pendingReviewCount, reports: ready?.pendingReportCount }}
        who={{ name: member.name, sub: 'Admin · 실서버' }}
        onLogout={logout}
        banner={<p className="demo-banner live-banner">실서버 연결 · 관리자 세션은 이 탭 메모리에만 있어요. 처리 결과는 서버에 실제로 반영돼요.</p>}
      >
        {children}
      </Shell>
      {region}
    </LiveContext.Provider>
  )
}

// ---------- 목록 표 ----------

function SpaceTable({ items, full }: { items: SpaceSummary[]; full?: boolean }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th className="opt">등록일</th>
            <th>공간명</th>
            <th className="opt">지역</th>
            {full && <th className="opt">제공자</th>}
            <th className="opt">증빙</th>
            <th>상태</th>
            <th><span className="sr-only">동작</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => {
            const action = i.status === 'PENDING_REVIEW' ? '검수하기' : '상세 보기'
            return (
              <tr key={i.id}>
                <td className="sub opt">{fmtMonthDay(i.createdAt)}</td>
                <td className="strong">{i.title}</td>
                <td className="sub opt">{label(REGION_LABEL, i.region)}</td>
                {full && <td className="sub opt">{i.providerName}</td>}
                <td className="sub opt">{i.proofCount ? `${i.proofCount}건` : <span className="danger">증빙 없음</span>}</td>
                <td><Badge>{STATUS_LABEL[i.status]}</Badge></td>
                <td className="right">
                  <Link className="btn secondary sm" to={`/reviews/${i.id}`} aria-label={`${i.title} ${action}`}>{action}</Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ---------- ADM-01 대시보드 ----------

export function LiveDashboard() {
  useTitle('대시보드')
  const { api, dashboard, reloadDashboard, version } = useRequiredLive()
  const preview = useLoader((signal) => api.spaces({ status: 'PENDING_REVIEW', page: 0, size: 3 }, signal), [api, version])
  return (
    <>
      <header className="page-head">
        <h1 className="display">대시보드</h1>
        <p className="sub">{dashboard.status === 'ready' ? `서버 집계 ${fmtDateTime(dashboard.data.generatedAt)} 기준 (서버 표시 시각 그대로)` : '서버 집계를 불러오는 중이에요.'}</p>
      </header>
      <Gate state={dashboard} onRetry={reloadDashboard}>
        {(d) => (
          <>
            <section className="kpis" aria-label="운영 지표">
              <div className="card kpi"><span className="sub">검수 대기</span><b>{d.pendingReviewCount}</b><small className="sub">수정 요청 {d.spacesByStatus.REVISION_REQUESTED ?? 0} · 공개 보류 {d.spacesByStatus.ON_HOLD ?? 0}</small></div>
              <div className="card kpi"><span className="sub">공개 중인 공간</span><b>{d.spacesByStatus.PUBLISHED}</b><small className="sub">{Object.entries(d.publishedSpacesByRegion).map(([r, n]) => `${label(REGION_LABEL, r)} ${n}`).join(' · ') || '지역별 집계 없음'}</small></div>
              <div className="card kpi"><span className="sub">검토 중인 이용 신청</span><b>{d.pendingApplicationCount}</b><small className="sub">제공자 답변을 기다리는 신청</small></div>
              <div className="card kpi"><span className="sub">처리 대기 신고</span><b className="danger">{d.pendingReportCount}</b><small className="sub">신고 센터에서 검토 및 조치할 수 있어요</small></div>
            </section>
            <p className="caption sub">모든 수치는 서버가 집계한 값이에요. 예약 확정 수는 이번 API에 없어 표시하지 않고, 신고 상세 목록은 신고 센터에서 확인할 수 있어요.</p>
            <div className="dash-grid">
              <section className="card panel">
                <div className="panel-head">
                  <div>
                    <h2 className="title">검수 대기 목록</h2>
                    <p className="caption sub">오래 기다린 순이에요. 제출된 증빙을 직접 확인한 뒤 공개 여부를 정해요.</p>
                  </div>
                  <Link className="link" to="/reviews">전체 보기 <Icon name="chevron" /></Link>
                </div>
                <Gate state={preview.state} onRetry={preview.reload}>
                  {(page) => (page.content.length ? <SpaceTable items={page.content} /> : <p className="empty">검수할 공간이 없어요.</p>)}
                </Gate>
              </section>
              <section className="card panel">
                <div className="panel-head"><h2 className="title">최근 등록된 공간</h2></div>
                {d.recentSpaces.length ? (
                  <ul className="reports">
                    {d.recentSpaces.map((s) => (
                      <li key={s.id}>
                        <span className="report-icon"><Icon name="store" /></span>
                        <span><b>{s.title}</b><small className="sub">{label(REGION_LABEL, s.region)} · {STATUS_LABEL[s.status]} · {fmtMonthDay(s.createdAt)}</small></span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="empty">최근 등록된 공간이 없어요.</p>}
              </section>
            </div>
          </>
        )}
      </Gate>
    </>
  )
}

// ---------- ADM-04 공간 검수 대기 ----------

const TABS: SpaceStatus[] = ['PENDING_REVIEW', 'REVISION_REQUESTED', 'ON_HOLD']

export function LiveQueue() {
  useTitle('공간 검수 대기')
  const { api, version } = useRequiredLive()
  const [tab, setTab] = useState<SpaceStatus>('PENDING_REVIEW')
  const [page, setPage] = useState(0)
  const { state, reload } = useLoader((signal) => api.spaces({ status: tab, page, size: QUEUE_PAGE_SIZE }, signal), [api, tab, page, version])
  const data: PageOf<SpaceSummary> | null = state.status === 'ready' ? state.data : null

  // 처리로 마지막 쪽이 비었다면 존재하는 마지막 쪽으로 이동한다.
  useEffect(() => {
    if (data && data.content.length === 0 && data.totalElements > 0 && page > 0) setPage(Math.max(0, data.totalPages - 1))
  }, [data, page])

  const choose = (t: SpaceStatus) => { setTab(t); setPage(0) }
  return (
    <>
      <header className="page-head">
        <h1 className="display">공간 검수 대기</h1>
        <p className="sub">제공자가 제출한 공간과 권한 증빙을 확인해 공개 여부를 정해요.</p>
      </header>
      <div className="toolbar">
        <div className="chips" role="group" aria-label="상태 필터">
          {TABS.map((t) => (
            <button key={t} className="chip" aria-pressed={tab === t} onClick={() => choose(t)}>
              {STATUS_LABEL[t]}{tab === t && data ? ` ${data.totalElements}` : ''}
            </button>
          ))}
        </div>
      </div>
      <p className="caption sub">상태는 서버가 구분하는 값 그대로예요. 수정·보류 뒤 다시 제출된 공간은 별도 상태 없이 '검수 대기'로 돌아와요. 서버가 키워드 검색을 지원하지 않아 검색은 제공하지 않아요. 검수 대기는 오래 기다린 순이에요.</p>
      <Gate state={state} onRetry={reload}>
        {(p) => (
          <section className="card panel">
            {p.content.length ? (
              <SpaceTable items={p.content} full />
            ) : (
              <div className="state"><p className="state-title">{tab === 'PENDING_REVIEW' ? '검수할 공간이 없어요.' : `'${STATUS_LABEL[tab]}' 상태의 공간이 없어요.`}</p></div>
            )}
            <nav className="pager" aria-label="페이지 이동">
              <button className="btn secondary sm" disabled={p.page <= 0} onClick={() => setPage(p.page - 1)}>이전</button>
              <span className="sub" aria-live="polite">페이지 {p.page + 1} / {Math.max(p.totalPages, 1)} · 전체 {p.totalElements}건</span>
              <button className="btn secondary sm" disabled={!p.hasNext} onClick={() => setPage(p.page + 1)}>다음</button>
            </nav>
          </section>
        )}
      </Gate>
    </>
  )
}

// ---------- ADM-05 공간 등록 현황 ----------

const OVERVIEW_TABS: (SpaceStatus | undefined)[] = [undefined, 'PUBLISHED', 'REVISION_REQUESTED', 'ON_HOLD']
const STATUS_TONE: Partial<Record<SpaceStatus, string>> = { REVISION_REQUESTED: 'sub', ON_HOLD: 'danger', HIDDEN: 'danger' }

export function LiveSpaces() {
  useTitle('공간 등록 현황')
  const { api, dashboard, version } = useRequiredLive()
  const [tab, setTab] = useState<SpaceStatus | undefined>(undefined)
  const [page, setPage] = useState(0)
  const { state, reload } = useLoader((signal) => api.spaces({ status: tab, page, size: QUEUE_PAGE_SIZE }, signal), [api, tab, page, version])
  // 탭 숫자는 대시보드 집계(서버)에서 가져온다. 집계를 못 받았으면 숫자 없이 보여 준다.
  const byStatus = dashboard.status === 'ready' ? dashboard.data.spacesByStatus : null
  const countOf = (t: SpaceStatus | undefined) => (byStatus ? ` ${t ? byStatus[t] ?? 0 : Object.values(byStatus).reduce((a, b) => a + b, 0)}` : '')
  const choose = (t: SpaceStatus | undefined) => { setTab(t); setPage(0) }
  return (
    <>
      <header className="page-head">
        <h1 className="display">공간 등록 현황</h1>
        <p className="sub">등록된 공간의 공개 상태를 한눈에 봐요.</p>
      </header>
      <div className="toolbar">
        <div className="chips" role="group" aria-label="상태 필터">
          {OVERVIEW_TABS.map((t) => (
            <button key={t ?? 'ALL'} className="chip" aria-pressed={tab === t} onClick={() => choose(t)}>
              {t ? STATUS_LABEL[t] : '전체'}{countOf(t)}
            </button>
          ))}
        </div>
      </div>
      <p className="caption sub">최근 등록 순이에요. 공간별 대기 신청 수는 서버가 주지 않아 표시하지 않아요. 일시 중단·숨김 공간은 '전체'에서 볼 수 있어요.</p>
      <Gate state={state} onRetry={reload}>
        {(p) => (
          <section className="card panel">
            {p.content.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>공간명</th><th className="opt">지역</th><th className="opt">제공자</th><th>상태</th><th className="opt">최근 수정</th></tr></thead>
                  <tbody>
                    {p.content.map((i) => (
                      <tr key={i.id}>
                        <td className="strong"><Link to={`/reviews/${i.id}`}>{i.title}</Link></td>
                        <td className="sub opt">{label(REGION_LABEL, i.region)}</td>
                        <td className="sub opt">{i.providerName}</td>
                        <td><span className={`badge ${STATUS_TONE[i.status] ?? ''}`}>{STATUS_LABEL[i.status]}</span></td>
                        <td className="sub opt">{fmtMonthDay(i.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="state"><p className="state-title">{tab ? `'${STATUS_LABEL[tab]}' 상태의 공간이 없어요.` : '등록된 공간이 없어요.'}</p></div>
            )}
            <nav className="pager" aria-label="페이지 이동">
              <button className="btn secondary sm" disabled={p.page <= 0} onClick={() => setPage(p.page - 1)}>이전</button>
              <span className="sub" aria-live="polite">페이지 {p.page + 1} / {Math.max(p.totalPages, 1)} · 전체 {p.totalElements}건</span>
              <button className="btn secondary sm" disabled={!p.hasNext} onClick={() => setPage(p.page + 1)}>다음</button>
            </nav>
          </section>
        )}
      </Gate>
    </>
  )
}
