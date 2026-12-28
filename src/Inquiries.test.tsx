import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ApiError, callApi, parseInquiryItem, type InquiryItem } from './adminApi'
import { LiveInquiries } from './Inquiries'
import { SessionProvider } from './sessionContext'
import { FakeServer, json, pageOf } from './testSupport'

const waiting: InquiryItem = {
  id: 12, memberId: 1, memberName: '이이용', memberRole: 'USER', memberStatus: 'ACTIVE', category: 'ACCOUNT',
  content: '비밀번호를 바꿨는데 로그인이 안 돼요.', status: 'WAITING', answer: null, answeredAt: null,
  photoCount: 1, photos: null, createdAt: '2026-10-20T21:00:00',
}
const detail: InquiryItem = { ...waiting, photos: [{ id: 1, url: 'https://example.com/a.jpg' }] }
const answered: InquiryItem = { ...detail, status: 'ANSWERED', answer: '앱을 다시 실행해 주세요.', answeredAt: '2026-10-20T23:00:00' }
const page = (content: InquiryItem[]) => json({ success: true, data: { content, page: 0, size: 20, totalElements: content.length, totalPages: 1, hasNext: false } })

function renderScreen() {
  const session = {
    getState: () => ({ status: 'authenticated' as const, member: { id: 3, email: 'admin@siheung.go.kr', name: 'admin', role: 'ADMIN' as const } }),
    subscribe: () => () => {},
    request: (spec: any) => callApi({ ...spec, token: 'fake-token' }),
    login: vi.fn(), logout: vi.fn(), cancelLogin: vi.fn(),
  }
  return render(
    <MemoryRouter>
      <SessionProvider session={session as any}>
        <LiveInquiries />
      </SessionProvider>
    </MemoryRouter>,
  )
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('LiveInquiries', () => {
  test('lists waiting inquiries first, then answers one and drops it from the waiting tab', async () => {
    const user = userEvent.setup()
    const server = new FakeServer()
      .on('GET /api/v1/admin/inquiries', page([waiting]), page([]))
      .on('GET /api/v1/admin/inquiries/12', json({ success: true, data: detail }))
      .on('POST /api/v1/admin/inquiries/12/answer', json({ success: true, data: answered }))
    server.install()
    renderScreen()

    expect(await screen.findByText('비밀번호를 바꿨는데 로그인이 안 돼요.')).toBeInTheDocument()
    expect(server.to('GET /api/v1/admin/inquiries')[0].query.get('status')).toBe('WAITING')

    await user.click(screen.getByRole('button', { name: '답변하기' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByAltText('첨부 사진 1')).toBeInTheDocument()

    // 빈 답변은 서버에 보내지 않는다.
    await user.click(within(dialog).getByRole('button', { name: '답변 등록' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('답변 내용을 입력해 주세요.')
    expect(server.to('POST /api/v1/admin/inquiries/12/answer')).toHaveLength(0)

    await user.type(within(dialog).getByLabelText('답변 내용'), '앱을 다시 실행해 주세요.')
    await user.click(within(dialog).getByRole('button', { name: '답변 등록' }))

    await waitFor(() => expect(within(dialog).getByText('앱을 다시 실행해 주세요.')).toBeInTheDocument())
    expect(server.to('POST /api/v1/admin/inquiries/12/answer')[0].body).toEqual({ answer: '앱을 다시 실행해 주세요.' })
    expect(screen.getByText('답변을 등록했어요.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: '답변 등록' })).not.toBeInTheDocument()
    expect(screen.getByText('답변을 기다리는 문의가 없어요.')).toBeInTheDocument()
  })

  test('shows the existing answer when another admin answered first (409)', async () => {
    const user = userEvent.setup()
    new FakeServer()
      .on('GET /api/v1/admin/inquiries', page([waiting]))
      .on('GET /api/v1/admin/inquiries/12', json({ success: true, data: detail }), json({ success: true, data: answered }))
      .on('POST /api/v1/admin/inquiries/12/answer', json({ success: false, error: { code: 'INQUIRY_ALREADY_ANSWERED', message: '이미 답변이 등록된 문의입니다.' } }, 409))
      .install()
    renderScreen()

    await user.click(await screen.findByRole('button', { name: '답변하기' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(await within(dialog).findByLabelText('답변 내용'), '내 답변')
    await user.click(within(dialog).getByRole('button', { name: '답변 등록' }))

    await waitFor(() => expect(within(dialog).getByText('앱을 다시 실행해 주세요.')).toBeInTheDocument())
    expect(within(dialog).queryByLabelText('답변 내용')).not.toBeInTheDocument()
  })

  test('the all tab omits the status filter', async () => {
    const user = userEvent.setup()
    const server = new FakeServer().on('GET /api/v1/admin/inquiries', page([]))
    server.install()
    renderScreen()

    expect(await screen.findByText('답변을 기다리는 문의가 없어요.')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: '전체' }))
    await waitFor(() => expect(server.to('GET /api/v1/admin/inquiries')).toHaveLength(2))
    expect(server.to('GET /api/v1/admin/inquiries')[1].query.has('status')).toBe(false)
    expect(await screen.findByText('문의가 없어요.')).toBeInTheDocument()
  })

  test('shows a forbidden message instead of an empty list', async () => {
    new FakeServer().on('GET /api/v1/admin/inquiries', json({ success: false, error: { code: 'FORBIDDEN', message: '접근 권한이 없습니다.' } }, 403)).install()
    renderScreen()
    expect(await screen.findByRole('alert')).toHaveTextContent('1:1 문의를 처리할 권한이 없어요.')
  })
})

describe('parseInquiryItem', () => {
  test('accepts the contract example including ADMIN role and rejects an unknown category or role', () => {
    expect(parseInquiryItem(waiting).id).toBe(12)
    expect(parseInquiryItem({ ...waiting, memberRole: 'ADMIN' }).memberRole).toBe('ADMIN')
    expect(() => parseInquiryItem({ ...waiting, category: 'NOPE' })).toThrow(ApiError)
    expect(() => parseInquiryItem({ ...waiting, memberRole: 'SUPERUSER' })).toThrow(ApiError)
  })
})

test('#8: displays inquiries authored by ADMIN role members in both list and detail dialog', async () => {
  const user = userEvent.setup()
  const adminInquiry: InquiryItem = { ...waiting, id: 77, memberId: 3, memberName: '시흥관리자', memberRole: 'ADMIN', content: '승격 이전 문의' }
  const adminDetail: InquiryItem = { ...adminInquiry, photos: [] }
  new FakeServer()
    .on('GET /api/v1/admin/inquiries', page([adminInquiry]))
    .on('GET /api/v1/admin/inquiries/77', json({ success: true, data: adminDetail }))
    .install()
  renderScreen()

  expect(await screen.findByText('승격 이전 문의')).toBeInTheDocument()
  expect(screen.getByText('#3 · 관리자')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: '답변하기' }))
  const dialog = await screen.findByRole('dialog')
  expect(await within(dialog).findByText(/시흥관리자 \(#3\) · 관리자/)).toBeInTheDocument()
})

test('answering one of 21 waiting inquiries restarts the offset and keeps last inquiry', async () => {
 const user = userEvent.setup()
 let records = Array.from({length:21}, (_,i) => ({...waiting,id:i+12,content:'문의'+(i+12)}))
 const server = new FakeServer()
 .on('GET /api/v1/admin/inquiries', r => json(pageOf(records,r.query)))
 .on('GET /api/v1/admin/inquiries/12', json({success:true,data:detail}))
 .on('POST /api/v1/admin/inquiries/12/answer', () => {records=records.slice(1);return json({success:true,data:answered})})
 server.install(); renderScreen()
 await user.click((await screen.findAllByRole('button',{name:'답변하기'}))[0])
 const dialog = await screen.findByRole('dialog')
 await user.type(await within(dialog).findByLabelText('답변 내용'),'답변')
 await user.click(within(dialog).getByRole('button',{name:'답변 등록'}))
 await waitFor(() => expect(server.to('GET /api/v1/admin/inquiries')).toHaveLength(2))
 expect(server.to('GET /api/v1/admin/inquiries')[1].query.get('page')).toBe('0')
 expect(await screen.findByText('문의32')).toBeInTheDocument()
})
