import {
  adminEndpoints,
  ApiError,
  callApi,
  parseDashboard,
  parseFaqItem,
  parseFaqList,
  parseInquiryItem,
  parseMemberStatus,
  parseReportItem,
  parseReportPhoto,
  parseSpaceDetail,
  parseSpaceSummary,
  parseTokenPair,
  safeHttpUrl,
} from './adminApi'
import { DEFAULT_API_BASE_URL } from './systemApi'
import { clone, fx, FakeServer, html404, json } from './testSupport'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const data = (envelope: { data?: unknown }) => envelope.data
const ping = { method: 'GET' as const, path: '/api/v1/admin/dashboard', parse: parseDashboard }

describe('request construction', () => {
  test('login: POST JSON to the contract path with no credentials mode, no auth header and no secrets in the URL', async () => {
    const server = new FakeServer().on('POST /api/v1/auth/login', json(fx.loginAdmin))
    server.install()
    const result = await callApi({ method: 'POST', path: '/api/v1/auth/login', body: { email: 'a@b.test', password: 'pw-secret' }, parse: parseTokenPair })
    expect(result.member.role).toBe('ADMIN')
    const [url, init] = server.fetch.mock.calls[0]
    expect(url).toBe(`${DEFAULT_API_BASE_URL}/api/v1/auth/login`)
    expect(String(url)).not.toContain('pw-secret')
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error' })
    expect(init?.headers).toEqual({ Accept: 'application/json', 'Content-Type': 'application/json' })
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'a@b.test', password: 'pw-secret' })
  })

  test('endpoints send the documented paths, query and body; bearer goes in the header only', async () => {
    const server = new FakeServer()
      .on('GET /api/v1/admin/dashboard', json(fx.dashboard))
      .on('GET /api/v1/admin/spaces', json(fx.pendingPage0))
      .on('GET /api/v1/admin/spaces/101', json(fx.detailPending))
      .on('POST /api/v1/admin/spaces/101/reviews', json(fx.reviewApproved))
    server.install()
    const api = adminEndpoints((spec) => callApi({ ...spec, token: 'tok-1' }))
    await api.dashboard()
    await api.spaces({ status: 'PENDING_REVIEW', page: 2 })
    await api.space(101)
    const checklist = { authorityVerified: true, addressMatched: true, buildingUnitMatched: true, areaMatched: true, usageMatched: true }
    await api.review(101, { decision: 'APPROVE', checklist })
    const spaces = server.to('GET /api/v1/admin/spaces')[0]
    expect(Object.fromEntries(spaces.query)).toEqual({ status: 'PENDING_REVIEW', page: '2', size: '20' })
    const review = server.to('POST /api/v1/admin/spaces/101/reviews')[0]
    expect(review.body).toEqual({ decision: 'APPROVE', checklist }) // reason omitted for APPROVE
    for (const call of server.calls) {
      expect(call.headers.Authorization).toBe('Bearer tok-1')
      expect(`${call.path}?${call.query}`).not.toContain('tok-1')
    }
  })

  test('base URL: configuration errors are raised before any fetch', async () => {
    const server = new FakeServer()
    server.install()
    for (const baseUrl of ['invalid', 'ftp://x.test', 'https://u:p@x.test', 'https://x.test?token=1']) {
      await expect(callApi({ ...ping, baseUrl })).rejects.toMatchObject({ kind: 'configuration' })
    }
    expect(server.fetch).not.toHaveBeenCalled()
  })
})

describe('envelope and error handling', () => {
  test('400 INVALID_INPUT keeps code, status, message and fieldErrors', async () => {
    new FakeServer().on('GET /api/v1/admin/dashboard', json(fx.errInvalidInput, 400)).install()
    const err = await callApi(ping).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ kind: 'http', status: 400, code: 'INVALID_INPUT', outcomeUnknown: false })
    expect(err.fieldErrors).toEqual([{ field: 'reason', reason: '크기가 0에서 1000 사이여야 합니다' }])
  })

  test('error envelope without fieldErrors (NON_EMPTY omission) yields an empty list', async () => {
    new FakeServer().on('GET /api/v1/admin/dashboard', json(fx.errForbidden, 403)).install()
    expect(await callApi(ping).catch((e) => e)).toMatchObject({ status: 403, code: 'FORBIDDEN', fieldErrors: [] })
  })

  test('platform HTML 404 and 5xx never expose response text; 5xx on POST is outcome-unknown', async () => {
    new FakeServer().on('GET /api/v1/admin/dashboard', html404()).install()
    const notFound = await callApi(ping).catch((e) => e)
    expect(notFound).toMatchObject({ kind: 'http', status: 404, code: undefined })
    expect(notFound.message).toBe('서버가 HTTP 404 오류를 반환했어요.')
    new FakeServer().on('POST /api/v1/x', json({ success: false, error: { code: 'INTERNAL_SERVER_ERROR', message: 'SQL: select * from members' } }, 500)).install()
    const post = await callApi({ method: 'POST', path: '/api/v1/x', body: {}, parse: () => 1 }).catch((e) => e)
    expect(post.message).toBe('서버가 HTTP 500 오류를 반환했어요.')
    expect(post.message).not.toContain('SQL')
    expect(post.outcomeUnknown).toBe(true)
  })

  test('200 with a non-envelope body is a payload error (and outcome-unknown for POST)', async () => {
    new FakeServer().on('GET /api/v1/admin/dashboard', json({ hello: 'world' })).on('POST /api/v1/y', new Response('not json')).install()
    expect(await callApi(ping).catch((e) => e)).toMatchObject({ kind: 'payload', outcomeUnknown: false })
    expect(await callApi({ method: 'POST', path: '/api/v1/y', body: {}, parse: () => 1 }).catch((e) => e)).toMatchObject({ kind: 'payload', outcomeUnknown: true })
  })

  test('network failure and timeout: outcome unknown only for state-changing methods', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    expect(await callApi(ping).catch((e) => e)).toMatchObject({ kind: 'network', outcomeUnknown: false })
    expect(await callApi({ method: 'POST', path: '/api/v1/y', body: {}, parse: () => 1 }).catch((e) => e)).toMatchObject({ kind: 'network', outcomeUnknown: true })
    vi.stubGlobal('fetch', vi.fn((_u: unknown, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('a', 'AbortError'))))))
    expect(await callApi({ method: 'POST', path: '/api/v1/y', body: {}, parse: () => 1, timeoutMs: 5 }).catch((e) => e)).toMatchObject({ kind: 'timeout', outcomeUnknown: true })
  })

  test('caller abort is reported as cancelled', async () => {
    const server = new FakeServer().on('GET /api/v1/admin/dashboard', () => new Promise<Response>(() => {}))
    server.install()
    const ctrl = new AbortController()
    const p = callApi({ ...ping, signal: ctrl.signal })
    ctrl.abort()
    await expect(p).rejects.toMatchObject({ kind: 'cancelled' })
  })

  test('a 2xx logout body {"success":true} is accepted when no data is expected', async () => {
    new FakeServer().on('POST /api/v1/auth/logout', json(fx.logoutOk)).install()
    await expect(callApi({ method: 'POST', path: '/api/v1/auth/logout', body: { refreshToken: 'r' }, parse: () => undefined, emptyData: true })).resolves.toBeUndefined()
  })
})

describe('runtime validation of backend payloads', () => {
  test('valid fixtures parse', () => {
    expect(parseTokenPair(data(fx.loginAdmin)).member).toEqual({ id: 1, email: 'admin@fixture.invalid', name: '관리자', role: 'ADMIN' })
    const d = parseDashboard(data(fx.dashboard))
    expect(d).toMatchObject({ pendingReviewCount: 25, pendingApplicationCount: 5, pendingReportCount: 1 })
    expect(d.spacesByStatus.PUBLISHED).toBe(48)
    expect(parseSpaceSummary(fx.pendingPage0.data.content[0]).proofCount).toBe(2)
    const detail = parseSpaceDetail(data(fx.detailPending))
    expect(detail.space.proofs).toHaveLength(2)
    expect(detail.provider.phone).toBeNull()
    expect(detail.space.reviewComment).toBeNull()
    expect(detail.reviews[0].checklist.buildingUnitMatched).toBe(false)
  })

  test('null and omitted nullable fields are accepted; unknown extra fields and unknown display enums pass through', () => {
    const d = clone(data(fx.detailPending)) as any
    delete d.space.buildingName
    d.space.unitNumber = null
    d.space.region = 'NEW_REGION'
    d.space.proofs[0].proofType = 'NEW_PROOF_TYPE'
    d.space.surprise = { nested: true }
    d.reviews[0].reason = null
    const parsed = parseSpaceDetail(d)
    expect(parsed.space.buildingName).toBeNull()
    expect(parsed.space.region).toBe('NEW_REGION')
    expect(parsed.space.proofs[0].proofType).toBe('NEW_PROOF_TYPE')
    expect(parsed.reviews[0].reason).toBeNull()
  })

  test('R4: proof originalName is nullable — null, absent and blank parse; other proof fields stay strict', () => {
    for (const mutate of [(p: any) => { p.originalName = null }, (p: any) => { delete p.originalName }, (p: any) => { p.originalName = '' }]) {
      const d = clone(data(fx.detailPending)) as any
      mutate(d.space.proofs[0])
      const parsed = parseSpaceDetail(d)
      expect(parsed.space.proofs[0].originalName === null || parsed.space.proofs[0].originalName === '').toBe(true)
    }
    expect(parseSpaceDetail(data(fx.detailNullProofName)).space.proofs.map((p) => p.originalName)).toEqual([null, null])
    const d = clone(data(fx.detailPending)) as any
    d.space.proofs[0].originalName = 42
    expect(() => parseSpaceDetail(d)).toThrow(ApiError)
    const e = clone(data(fx.detailPending)) as any
    delete e.space.proofs[0].contentType
    expect(() => parseSpaceDetail(e)).toThrow(ApiError)
  })

  type Mutation = [string, (d: any) => void]
  const detailMutations: Mutation[] = [
    ['space missing', (d) => { delete d.space }],
    ['provider null', (d) => { d.provider = null }],
    ['status not in enum', (d) => { d.space.status = 'DELETED' }],
    ['id not integer', (d) => { d.space.id = 1.5 }],
    ['id as string', (d) => { d.space.id = '101' }],
    ['createdAt malformed', (d) => { d.space.createdAt = '2026-13-45T25:61:61' }],
    ['areaSqm string', (d) => { d.space.areaSqm = '66' }],
    ['proofs not array', (d) => { d.space.proofs = 'none' }],
    ['proof url missing', (d) => { delete d.space.proofs[0].url }],
    ['proof size negative', (d) => { d.space.proofs[0].fileSize = -1 }],
    ['review decision unknown', (d) => { d.reviews[0].decision = 'REJECT' }],
    ['review checklist flag not boolean', (d) => { d.reviews[0].checklist.areaMatched = 'true' }],
    ['review checklist missing', (d) => { delete d.reviews[0].checklist }],
    ['referenceLinks missing', (d) => { delete d.referenceLinks }],
    ['provider email missing', (d) => { delete d.provider.email }],
  ]
  test.each(detailMutations)('detail rejects: %s', (_name, mutate) => {
    const d = clone(data(fx.detailPending)) as any
    mutate(d)
    expect(() => parseSpaceDetail(d)).toThrow(ApiError)
    try { parseSpaceDetail(d) } catch (e) { expect(e).toMatchObject({ kind: 'payload' }) }
  })

  const dashMutations: Mutation[] = [
    ['PUBLISHED count missing', (d) => { delete d.spacesByStatus.PUBLISHED }],
    ['count negative', (d) => { d.pendingReviewCount = -1 }],
    ['count as string', (d) => { d.pendingReportCount = '1' }],
    ['spacesByStatus array', (d) => { d.spacesByStatus = [] }],
    ['map value not integer', (d) => { d.publishedSpacesByRegion.BAEGOT = 1.2 }],
    ['recentSpaces missing', (d) => { delete d.recentSpaces }],
    ['recent status unknown', (d) => { d.recentSpaces[0].status = 'X' }],
    ['generatedAt missing', (d) => { delete d.generatedAt }],
  ]
  test.each(dashMutations)('dashboard rejects: %s', (_name, mutate) => {
    const d = clone(data(fx.dashboard)) as any
    mutate(d)
    expect(() => parseDashboard(d)).toThrow(ApiError)
  })

  const tokenMutations: Mutation[] = [
    ['role unknown', (d) => { d.member.role = 'SUPERUSER' }],
    ['tokenType not Bearer', (d) => { d.tokenType = 'Basic' }],
    ['accessToken empty', (d) => { d.accessToken = '' }],
    ['refreshToken missing', (d) => { delete d.refreshToken }],
    ['expiresIn negative', (d) => { d.accessTokenExpiresIn = -5 }],
    ['member missing', (d) => { delete d.member }],
  ]
  test.each(tokenMutations)('token response rejects: %s', (_name, mutate) => {
    const d = clone(data(fx.loginAdmin)) as any
    mutate(d)
    expect(() => parseTokenPair(d)).toThrow(ApiError)
  })

  test('page rejects malformed pagination metadata and bad items', async () => {
    for (const mutate of [
      (p: any) => { p.content = null }, (p: any) => { delete p.totalElements }, (p: any) => { p.hasNext = 'yes' }, (p: any) => { p.page = -1 },
      (p: any) => { p.content[0].status = 'ARCHIVED' },
    ]) {
      const page = clone(data(fx.pendingPage0)) as any
      mutate(page)
      new FakeServer().on('GET /api/v1/admin/spaces', json({ success: true, data: page })).install()
      await expect(adminEndpoints((s) => callApi(s)).spaces({ status: 'PENDING_REVIEW', page: 0 })).rejects.toMatchObject({ kind: 'payload' })
    }
  })

  test('empty page parses', async () => {
    new FakeServer().on('GET /api/v1/admin/spaces', json(fx.spacesEmpty)).install()
    const page = await adminEndpoints((s) => callApi(s)).spaces({ status: 'PENDING_REVIEW', page: 0 })
    expect(page).toMatchObject({ content: [], totalElements: 0, totalPages: 0, hasNext: false })
  })
})

describe('pagination fixtures are faithful to PageQuery', () => {
  test('size-20 fixtures: 25 records, 20 on page 0, 5 on page 1, metadata consistent', () => {
    const p0 = fx.pendingPage0.data, p1 = fx.pendingPage1.data
    expect([p0.size, p0.page, p0.content.length, p0.totalElements, p0.totalPages, p0.hasNext]).toEqual([20, 0, 20, 25, 2, true])
    expect([p1.size, p1.page, p1.content.length, p1.totalElements, p1.totalPages, p1.hasNext]).toEqual([20, 1, 5, 25, 2, false])
    expect(new Set([...p0.content, ...p1.content].map((c) => c.id)).size).toBe(25)
  })
})

describe('safeHttpUrl', () => {
  test('keeps http(s), resolves relative storage paths against the API base, rejects other schemes', () => {
    expect(safeHttpUrl('https://files.test/a.pdf?sig=1')).toBe('https://files.test/a.pdf?sig=1')
    expect(safeHttpUrl('/local-storage/x.png', 'http://localhost:8080')).toBe('http://localhost:8080/local-storage/x.png')
    for (const bad of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'file:///etc/passwd', 'blob:https://x/1']) expect(safeHttpUrl(bad)).toBeNull()
  })
})

describe('faq parsing and endpoints', () => {
  const sampleFaq = {
    id: 1,
    category: 'APPLICATION',
    question: '결제는 어떻게 하나요?',
    answer: '앱에서는 결제하지 않습니다.\n대화로 정해 주세요.',
  }

  test('parseFaqItem validates contract fields and rejects invalid payload', () => {
    expect(parseFaqItem(sampleFaq)).toEqual(sampleFaq)
    expect(() => parseFaqItem({ ...sampleFaq, id: -1 })).toThrow(ApiError)
    expect(() => parseFaqItem({ ...sampleFaq, category: 'INVALID' })).toThrow(ApiError)
    expect(() => parseFaqItem({ ...sampleFaq, question: 123 })).toThrow(ApiError)
    expect(() => parseFaqItem({ ...sampleFaq, answer: null })).toThrow(ApiError)
  })

  test('parseFaqList parses arrays and rejects non-arrays', () => {
    expect(parseFaqList([sampleFaq])).toEqual([sampleFaq])
    expect(parseFaqList([])).toEqual([])
    expect(() => parseFaqList(null)).toThrow(ApiError)
    expect(() => parseFaqList({})).toThrow(ApiError)
  })

  test('endpoints: GET, POST, PUT, DELETE, reorder send correct methods, headers and bodies', async () => {
    const server = new FakeServer()
      .on('GET /api/v1/faqs', json({ success: true, data: [sampleFaq] }))
      .on('POST /api/v1/admin/faqs', json({ success: true, data: sampleFaq }, 201))
      .on('PUT /api/v1/admin/faqs/1', json({ success: true, data: sampleFaq }))
      .on('DELETE /api/v1/admin/faqs/1', json({ success: true }))
      .on('PUT /api/v1/admin/faqs/order', json({ success: true, data: [sampleFaq] }))
    server.install()

    const api = adminEndpoints((s) => callApi({ ...s, token: 'faq-tok' }))

    // 1. GET /api/v1/faqs with query
    const list = await api.faqs('APPLICATION')
    expect(list).toEqual([sampleFaq])
    const getCall = server.to('GET /api/v1/faqs')[0]
    expect(getCall.query.get('category')).toBe('APPLICATION')
    expect(getCall.headers.Authorization).toBe('Bearer faq-tok')

    // 2. POST /api/v1/admin/faqs
    const created = await api.createFaq({
      category: 'APPLICATION',
      question: '결제는 어떻게 하나요?',
      answer: '앱에서는 결제하지 않습니다.\n대화로 정해 주세요.',
    })
    expect(created).toEqual(sampleFaq)
    const postCall = server.to('POST /api/v1/admin/faqs')[0]
    expect(postCall.method).toBe('POST')
    expect(postCall.body).toEqual({
      category: 'APPLICATION',
      question: '결제는 어떻게 하나요?',
      answer: '앱에서는 결제하지 않습니다.\n대화로 정해 주세요.',
    })

    // 3. PUT /api/v1/admin/faqs/1
    const updated = await api.updateFaq(1, {
      category: 'APPLICATION',
      question: '수정 질문',
      answer: '수정 답변',
    })
    expect(updated).toEqual(sampleFaq)
    const putCall = server.to('PUT /api/v1/admin/faqs/1')[0]
    expect(putCall.method).toBe('PUT')
    expect(putCall.body).toEqual({
      category: 'APPLICATION',
      question: '수정 질문',
      answer: '수정 답변',
    })

    // 4. DELETE /api/v1/admin/faqs/1
    await api.deleteFaq(1)
    const deleteCall = server.to('DELETE /api/v1/admin/faqs/1')[0]
    expect(deleteCall.method).toBe('DELETE')

    // 5. PUT /api/v1/admin/faqs/order
    const reordered = await api.reorderFaqs([1])
    expect(reordered).toEqual([sampleFaq])
    const orderCall = server.to('PUT /api/v1/admin/faqs/order')[0]
    expect(orderCall.method).toBe('PUT')
    expect(orderCall.body).toEqual({ faqIds: [1] })
  })

  test('parseReportPhoto, parseReportItem and parseMemberStatus validate schema and fail on bad payload', () => {
    const photo = parseReportPhoto({ id: 10, url: 'https://example.com/p1.jpg' })
    expect(photo).toEqual({ id: 10, url: 'https://example.com/p1.jpg' })
    expect(() => parseReportPhoto({ id: -1, url: 'invalid' })).toThrow(ApiError)

    const rawReport = {
      id: 1,
      targetType: 'SPACE',
      targetId: 10,
      targetSummary: '정왕역 앞 1층 상가',
      targetVisible: true,
      ownerId: 2,
      ownerName: '김제공',
      ownerStatus: 'ACTIVE',
      reporterName: '이이용',
      reason: 'FALSE_INFORMATION',
      detail: '사진과 실제 공간이 전혀 다릅니다.',
      photoCount: 1,
      photos: [{ id: 10, url: 'https://example.com/p1.jpg' }],
      status: 'PENDING',
      action: null,
      adminNote: null,
      createdAt: '2026-10-20T21:00:00',
      resolvedAt: null,
    }
    const report = parseReportItem(rawReport)
    expect(report.id).toBe(1)
    expect(report.targetType).toBe('SPACE')
    expect(report.photos?.[0].id).toBe(10)

    expect(() => parseReportItem({ ...rawReport, targetType: 'UNKNOWN' })).toThrow(ApiError)
    expect(() => parseReportItem({ ...rawReport, reason: 'INVALID_REASON' })).toThrow(ApiError)

    // #1: 삭제된 대상 및 상세 내용 누락(null/omitted) 신고를 정상 파싱한다.
    const deletedTargetReport = parseReportItem({
      ...rawReport,
      targetSummary: null,
      targetVisible: false,
      ownerId: null,
      ownerName: null,
      ownerStatus: null,
      detail: null,
    })
    expect(deletedTargetReport).toMatchObject({
      targetSummary: null,
      ownerId: null,
      ownerName: null,
      ownerStatus: null,
      detail: null,
    })

    const omittedFieldsReport = { ...rawReport } as Record<string, unknown>
    delete omittedFieldsReport.targetSummary
    delete omittedFieldsReport.ownerId
    delete omittedFieldsReport.ownerName
    delete omittedFieldsReport.ownerStatus
    delete omittedFieldsReport.detail
    expect(parseReportItem(omittedFieldsReport)).toMatchObject({
      targetSummary: null,
      ownerId: null,
      ownerName: null,
      ownerStatus: null,
      detail: null,
    })

    // null 허용 필드라도 잘못된 타입이 들어오면 여전히 거부한다.
    expect(() => parseReportItem({ ...rawReport, ownerId: 'bad' })).toThrow(ApiError)
    expect(() => parseReportItem({ ...rawReport, ownerId: -1 })).toThrow(ApiError)
    expect(() => parseReportItem({ ...rawReport, ownerStatus: 'BOGUS' })).toThrow(ApiError)
    expect(() => parseReportItem({ ...rawReport, targetSummary: 123 })).toThrow(ApiError)
    expect(() => parseReportItem({ ...rawReport, detail: 123 })).toThrow(ApiError)

    // #8: 문의 응답은 ADMIN 역할을 허용하고 미정의 역할은 거부한다.
    const rawInquiry = {
      id: 1,
      memberId: 9,
      memberName: '운영자',
      memberRole: 'ADMIN',
      memberStatus: 'ACTIVE',
      category: 'ACCOUNT',
      content: '승격 전 등록한 문의',
      status: 'WAITING',
      answer: null,
      answeredAt: null,
      photoCount: 0,
      photos: null,
      createdAt: '2026-10-20T21:00:00',
    }
    expect(parseInquiryItem(rawInquiry).memberRole).toBe('ADMIN')
    expect(() => parseInquiryItem({ ...rawInquiry, memberRole: 'SUPERUSER' })).toThrow(ApiError)

    const rawMemberStatus = {
      memberId: 2,
      name: '김제공',
      status: 'SUSPENDED',
      suspendedUntil: '2026-10-27T21:00:00',
    }
    const memberStatus = parseMemberStatus(rawMemberStatus)
    expect(memberStatus.memberId).toBe(2)
    expect(memberStatus.status).toBe('SUSPENDED')
    expect(memberStatus.suspendedUntil).toBe('2026-10-27T21:00:00')

    expect(() => parseMemberStatus({ ...rawMemberStatus, status: 'UNKNOWN' })).toThrow(ApiError)
  })

  test('reports and member moderation endpoints match openapi contracts', async () => {
    const sampleReport = {
      id: 1,
      targetType: 'SPACE',
      targetId: 10,
      targetSummary: '정왕역 앞 1층 상가',
      targetVisible: true,
      ownerId: 2,
      ownerName: '김제공',
      ownerStatus: 'ACTIVE',
      reporterName: '이이용',
      reason: 'FALSE_INFORMATION',
      detail: '사진과 실제 공간이 전혀 다릅니다.',
      photoCount: 1,
      photos: [{ id: 1, url: 'https://example.com/p.jpg' }],
      status: 'PENDING',
      action: null,
      adminNote: null,
      createdAt: '2026-10-20T21:00:00',
      resolvedAt: null,
    }
    const samplePage = {
      content: [sampleReport],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    }
    const sampleMemberStatus = {
      memberId: 2,
      name: '김제공',
      status: 'SUSPENDED',
      suspendedUntil: '2026-10-27T21:00:00',
    }

    const server = new FakeServer()
      .on('GET /api/v1/admin/reports', json({ success: true, data: samplePage }))
      .on('GET /api/v1/admin/reports/1', json({ success: true, data: sampleReport }))
      .on('POST /api/v1/admin/reports/1/resolve', json({ success: true, data: { ...sampleReport, status: 'RESOLVED', action: 'HIDE' } }))
      .on('POST /api/v1/admin/members/2/suspend', json({ success: true, data: sampleMemberStatus }))
      .on('POST /api/v1/admin/members/2/unsuspend', json({ success: true, data: { ...sampleMemberStatus, status: 'ACTIVE', suspendedUntil: null } }))
    server.install()

    const api = adminEndpoints((spec) => callApi({ ...spec, token: 'rep-tok' }))

    // 1. GET /api/v1/admin/reports
    const page = await api.reports({ status: 'PENDING', targetType: 'SPACE', page: 0, size: 20 })
    expect(page.content[0].targetSummary).toBe('정왕역 앞 1층 상가')
    const reportsCall = server.to('GET /api/v1/admin/reports')[0]
    expect(reportsCall.query.get('status')).toBe('PENDING')
    expect(reportsCall.query.get('targetType')).toBe('SPACE')
    expect(reportsCall.query.get('page')).toBe('0')

    // 2. GET /api/v1/admin/reports/1
    const detail = await api.report(1)
    expect(detail.id).toBe(1)
    expect(detail.photos?.[0].url).toBe('https://example.com/p.jpg')

    // 3. POST /api/v1/admin/reports/1/resolve
    const resolved = await api.resolveReport(1, { action: 'HIDE', note: '숨김 처리' })
    expect(resolved.status).toBe('RESOLVED')
    const resolveCall = server.to('POST /api/v1/admin/reports/1/resolve')[0]
    expect(resolveCall.body).toEqual({ action: 'HIDE', note: '숨김 처리' })

    // 4. POST /api/v1/admin/members/2/suspend
    const suspended = await api.suspendMember(2, 7)
    expect(suspended.status).toBe('SUSPENDED')
    const suspendCall = server.to('POST /api/v1/admin/members/2/suspend')[0]
    expect(suspendCall.body).toEqual({ days: 7 })

    // 5. POST /api/v1/admin/members/2/unsuspend
    const unsuspended = await api.unsuspendMember(2)
    expect(unsuspended.status).toBe('ACTIVE')
    const unsuspendCall = server.to('POST /api/v1/admin/members/2/unsuspend')[0]
    expect(unsuspendCall.method).toBe('POST')
  })
})
