import { ConfirmDialog } from './ui'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ApiError, callApi, type FaqItem } from './adminApi'
import { mockApi } from './data'
import { DemoFaqs, FaqsView, FaqFormModal, LiveFaqs } from './Faqs'
import { SessionProvider } from './sessionContext'
import { FakeServer, json } from './testSupport'

const sampleFaqs: FaqItem[] = [
  {
    id: 1,
    category: 'APPLICATION',
    question: '결제는 어떻게 하나요?',
    answer: '앱에서는 결제하지 않습니다.\n대화로 정해 주세요.',
  },
  {
    id: 2,
    category: 'ACCOUNT',
    question: '회원 탈퇴는 어떻게 하나요?',
    answer: '마이페이지에서 탈퇴를 진행할 수 있습니다.',
  },
  {
    id: 3,
    category: 'SPACE',
    question: '공간 등록 가능한 지역은 어디인가요?',
    answer: '정왕동, 거북섬, 배곧 지역만 가능합니다.',
  },
]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  mockApi.resetFaqs()
})

describe('FaqsView component', () => {
  test('renders list with order badges, category badges, question and answer', () => {
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={vi.fn()}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onReorder={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: '자주 묻는 질문 관리' })).toBeInTheDocument()
    expect(screen.getByText('#1')).toBeInTheDocument()
    expect(screen.getByText('결제는 어떻게 하나요?')).toBeInTheDocument()
    expect(screen.getByText(/앱에서는 결제하지 않습니다/)).toBeInTheDocument()
    expect(screen.getByText('#2')).toBeInTheDocument()
    expect(screen.getByText('회원 탈퇴는 어떻게 하나요?')).toBeInTheDocument()
  })

  test('category filter chips filter items and show counts', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={vi.fn()}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onReorder={vi.fn()}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('tab', { name: '전체 3' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '회원 · 계정 1' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '신청 · 예약 1' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '공간 등록 · 관리 1' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '커뮤니티 · 신고 0' })).toBeInTheDocument()

    // Filter by ACCOUNT
    await user.click(screen.getByRole('tab', { name: '회원 · 계정 1' }))
    expect(screen.getByText('회원 탈퇴는 어떻게 하나요?')).toBeInTheDocument()
    expect(screen.queryByText('결제는 어떻게 하나요?')).not.toBeInTheDocument()

    // Filter by COMMUNITY (0 items)
    await user.click(screen.getByRole('tab', { name: '커뮤니티 · 신고 0' }))
    expect(screen.getByText('자주 묻는 질문이 없어요.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '필터 초기화' }))
    expect(screen.getByText('결제는 어떻게 하나요?')).toBeInTheDocument()
  })

  test('search box filters questions and answers', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={vi.fn()}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onReorder={vi.fn()}
        />
      </MemoryRouter>,
    )

    const searchInput = screen.getByRole('searchbox')
    await user.type(searchInput, '배곧')
    expect(screen.getByText('공간 등록 가능한 지역은 어디인가요?')).toBeInTheDocument()
    expect(screen.queryByText('결제는 어떻게 하나요?')).not.toBeInTheDocument()

    await user.clear(searchInput)
    await user.type(searchInput, '없는내용검색')
    expect(screen.getByText('자주 묻는 질문이 없어요.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '필터 초기화' }))
    expect(screen.getByText('결제는 어떻게 하나요?')).toBeInTheDocument()
  })

  test('adding FAQ validates inputs and submits trimmed values', async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn().mockResolvedValue(undefined)
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={onCreate}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onReorder={vi.fn()}
        />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: '새 질문 추가' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: '자주 묻는 질문 추가' })).toBeInTheDocument()

    // Click submit without entering values -> validation error
    await user.click(within(dialog).getByRole('button', { name: '추가하기' }))
    expect(within(dialog).getByText('질문을 입력해 주세요.')).toBeInTheDocument()
    expect(within(dialog).getByText('답변을 입력해 주세요.')).toBeInTheDocument()
    expect(onCreate).not.toHaveBeenCalled()

    // Fill fields
    await user.selectOptions(within(dialog).getByLabelText('분류'), 'COMMUNITY')
    await user.type(within(dialog).getByLabelText(/^질문/), '  비매너 사용자는 어떻게 하나요?  ')
    await user.type(within(dialog).getByLabelText(/^답변/), '  신고 버튼을 눌러주세요.  ')

    await user.click(within(dialog).getByRole('button', { name: '추가하기' }))
    expect(onCreate).toHaveBeenCalledWith({
      category: 'COMMUNITY',
      question: '비매너 사용자는 어떻게 하나요?',
      answer: '신고 버튼을 눌러주세요.',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test('editing FAQ pre-fills current data and submits update', async () => {
    const user = userEvent.setup()
    const onUpdate = vi.fn().mockResolvedValue(undefined)
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={vi.fn()}
          onUpdate={onUpdate}
          onDelete={vi.fn()}
          onReorder={vi.fn()}
        />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: '결제는 어떻게 하나요? 수정' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: '자주 묻는 질문 수정' })).toBeInTheDocument()

    const qInput = within(dialog).getByLabelText(/^질문/)
    expect(qInput).toHaveValue('결제는 어떻게 하나요?')
    await user.clear(qInput)
    await user.type(qInput, '대관료 결제는 언제 하나요?')

    await user.click(within(dialog).getByRole('button', { name: '수정 완료' }))
    expect(onUpdate).toHaveBeenCalledWith(1, {
      category: 'APPLICATION',
      question: '대관료 결제는 언제 하나요?',
      answer: '앱에서는 결제하지 않습니다.\n대화로 정해 주세요.',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test('deleting FAQ confirms and calls onDelete', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn().mockResolvedValue(undefined)
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={vi.fn()}
          onUpdate={vi.fn()}
          onDelete={onDelete}
          onReorder={vi.fn()}
        />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: '결제는 어떻게 하나요? 삭제' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: '자주 묻는 질문을 삭제할까요?' })).toBeInTheDocument()
    expect(within(dialog).getByText('결제는 어떻게 하나요?')).toBeInTheDocument()

    // Cancel closes dialog
    await user.click(within(dialog).getByRole('button', { name: '취소' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onDelete).not.toHaveBeenCalled()

    // Click delete again and confirm
    await user.click(screen.getByRole('button', { name: '결제는 어떻게 하나요? 삭제' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }))
    expect(onDelete).toHaveBeenCalledWith(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test('reordering moves items up and down and sends all IDs in new order', async () => {
    const user = userEvent.setup()
    const onReorder = vi.fn().mockResolvedValue(undefined)
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={vi.fn()}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onReorder={onReorder}
        />
      </MemoryRouter>,
    )

    // First item: move up is disabled
    expect(screen.getByRole('button', { name: '결제는 어떻게 하나요? 위로 이동' })).toBeDisabled()
    // Last item: move down is disabled
    expect(screen.getByRole('button', { name: '공간 등록 가능한 지역은 어디인가요? 아래로 이동' })).toBeDisabled()

    // Move first item down
    await user.click(screen.getByRole('button', { name: '결제는 어떻게 하나요? 아래로 이동' }))
    // original: [1, 2, 3] -> swap 0 and 1 -> [2, 1, 3]
    expect(onReorder).toHaveBeenCalledWith([2, 1, 3])

    // Move second item up
    await user.click(screen.getByRole('button', { name: '회원 탈퇴는 어떻게 하나요? 위로 이동' }))
    // swap 1 and 0 -> [2, 1, 3]
    expect(onReorder).toHaveBeenCalledWith([2, 1, 3])
  })

  test('reorder is disabled during category filter or search query', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={vi.fn()}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onReorder={vi.fn()}
        />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('tab', { name: '회원 · 계정 1' }))
    expect(screen.getByRole('button', { name: '회원 탈퇴는 어떻게 하나요? 위로 이동' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '회원 탈퇴는 어떻게 하나요? 아래로 이동' })).toBeDisabled()
    expect(screen.getByText(/순서 변경은/)).toBeInTheDocument()
  })

  test('escape key closes modal', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <FaqsView
          faqs={sampleFaqs}
          loading={false}
          error={null}
          onRetry={vi.fn()}
          onCreate={vi.fn()}
          onUpdate={vi.fn()}
          onDelete={vi.fn()}
          onReorder={vi.fn()}
        />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: '새 질문 추가' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('LiveFaqs integration with server responses', () => {
  const fakeSession = {
    getState: () => ({ status: 'authenticated' as const, member: { id: 1, email: 'admin@siheung.test', name: '관리자', role: 'ADMIN' as const } }),
    subscribe: () => () => {},
    request: (spec: any) => callApi({ ...spec, token: 'fake-token' }),
    login: vi.fn(),
    logout: vi.fn(),
    cancelLogin: vi.fn(),
  }

  test('loads FAQs from server, creates new item, updates, deletes and reorders', async () => {
    const user = userEvent.setup()
    let currentFaqs = [...sampleFaqs]

    const server = new FakeServer()
      .on('GET /api/v1/faqs', () => json({ success: true, data: currentFaqs }))
      .on('POST /api/v1/admin/faqs', (rec) => {
        const body = rec.body as any
        const newItem: FaqItem = { id: 10, category: body.category, question: body.question, answer: body.answer }
        currentFaqs.push(newItem)
        return json({ success: true, data: newItem }, 201)
      })
      .on('PUT /api/v1/admin/faqs/10', (rec) => {
        const body = rec.body as any
        const idx = currentFaqs.findIndex((f) => f.id === 10)
        currentFaqs[idx] = { ...currentFaqs[idx], ...body }
        return json({ success: true, data: currentFaqs[idx] })
      })
      .on('DELETE /api/v1/admin/faqs/10', () => {
        currentFaqs = currentFaqs.filter((f) => f.id !== 10)
        return json({ success: true })
      })
      .on('PUT /api/v1/admin/faqs/order', (rec) => {
        const { faqIds } = rec.body as any
        const map = new Map(currentFaqs.map((f) => [f.id, f]))
        currentFaqs = faqIds.map((id: number) => map.get(id)!)
        return json({ success: true, data: currentFaqs })
      })

    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveFaqs />
        </SessionProvider>
      </MemoryRouter>,
    )

    // Verify initial load
    expect(await screen.findByText('결제는 어떻게 하나요?')).toBeInTheDocument()

    // 1. Create FAQ
    await user.click(screen.getByRole('button', { name: '새 질문 추가' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('분류'), 'ETC')
    await user.type(within(dialog).getByLabelText(/^질문/), '새로운 질문')
    await user.type(within(dialog).getByLabelText(/^답변/), '새로운 답변')
    await user.click(within(dialog).getByRole('button', { name: '추가하기' }))

    expect(await screen.findByText('새로운 질문')).toBeInTheDocument()
    expect(screen.getByText('새로운 답변')).toBeInTheDocument()

    // 2. Update FAQ
    await user.click(screen.getByRole('button', { name: '새로운 질문 수정' }))
    const editDialog = screen.getByRole('dialog')
    const qInput = within(editDialog).getByLabelText(/^질문/)
    await user.clear(qInput)
    await user.type(qInput, '수정된 질문')
    await user.click(within(editDialog).getByRole('button', { name: '수정 완료' }))

    expect(await screen.findByText('수정된 질문')).toBeInTheDocument()

    // 3. Reorder FAQ
    // Move the last item ("수정된 질문") up
    await user.click(screen.getByRole('button', { name: '수정된 질문 위로 이동' }))
    await waitFor(() => {
      const orderCall = server.to('PUT /api/v1/admin/faqs/order')[0]
      expect(orderCall.body).toEqual({ faqIds: [1, 2, 10, 3] })
    })

    // 4. Delete FAQ
    await user.click(screen.getByRole('button', { name: '수정된 질문 삭제' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }))
    await waitFor(() => expect(screen.queryByText('수정된 질문')).not.toBeInTheDocument())
  })

  test('handles 400 INVALID_FAQ_ORDER on reorder by reloading list', async () => {
    const user = userEvent.setup()
    let getCallCount = 0

    const server = new FakeServer()
      .on('GET /api/v1/faqs', () => {
        getCallCount++
        return json({ success: true, data: sampleFaqs })
      })
      .on('PUT /api/v1/admin/faqs/order', json({
        success: false,
        error: {
          code: 'INVALID_FAQ_ORDER',
          message: '모든 자주 묻는 질문 ID 를 한 번씩 보내야 합니다. 목록을 새로 불러와 주세요.',
        },
      }, 400))

    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveFaqs />
        </SessionProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('결제는 어떻게 하나요?')).toBeInTheDocument()
    expect(getCallCount).toBe(1)

    // Trigger reorder which fails with 400 INVALID_FAQ_ORDER
    await user.click(screen.getByRole('button', { name: '결제는 어떻게 하나요? 아래로 이동' }))

    // Should display toast about concurrent update and reload list
    expect(await screen.findByText('다른 관리자가 질문을 추가하거나 삭제했어요. 최신 목록을 다시 불러옵니다.')).toBeInTheDocument()
    await waitFor(() => expect(getCallCount).toBeGreaterThanOrEqual(2))
  })

  test('handles 404 FAQ_NOT_FOUND on delete by reloading list', async () => {
    const user = userEvent.setup()
    let getCallCount = 0

    const server = new FakeServer()
      .on('GET /api/v1/faqs', () => {
        getCallCount++
        return json({ success: true, data: sampleFaqs })
      })
      .on('DELETE /api/v1/admin/faqs/1', json({
        success: false,
        error: {
          code: 'FAQ_NOT_FOUND',
          message: '자주 묻는 질문을 찾을 수 없습니다.',
        },
      }, 404))

    server.install()

    render(
      <MemoryRouter>
        <SessionProvider session={fakeSession as any}>
          <LiveFaqs />
        </SessionProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('결제는 어떻게 하나요?')).toBeInTheDocument()
    expect(getCallCount).toBe(1)

    await user.click(screen.getByRole('button', { name: '결제는 어떻게 하나요? 삭제' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }))

    expect(await screen.findByText('이미 삭제된 질문이에요. 목록을 새로고침합니다.')).toBeInTheDocument()
    await waitFor(() => expect(getCallCount).toBeGreaterThanOrEqual(2))
  })
})

describe('DemoFaqs works in demo mode', () => {
  test('renders demo items and supports adding, editing, deleting and reordering', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <DemoFaqs />
      </MemoryRouter>,
    )

    expect(await screen.findByText('이용자와 공간 제공자 역할을 바꿀 수 있나요?')).toBeInTheDocument()

    // Add demo question
    await user.click(screen.getByRole('button', { name: '새 질문 추가' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('분류'), 'ETC')
    await user.type(within(dialog).getByLabelText(/^질문/), '데모 질문')
    await user.type(within(dialog).getByLabelText(/^답변/), '데모 답변')
    await user.click(within(dialog).getByRole('button', { name: '추가하기' }))

    expect(await screen.findByText('데모 질문')).toBeInTheDocument()
    expect(screen.getByText('자주 묻는 질문을 추가했어요 (데모 모드).')).toBeInTheDocument()

    // Edit demo question
    await user.click(screen.getByRole('button', { name: '데모 질문 수정' }))
    const editDialog = screen.getByRole('dialog')
    const qInput = within(editDialog).getByLabelText(/^질문/)
    await user.clear(qInput)
    await user.type(qInput, '수정된 데모 질문')
    await user.click(within(editDialog).getByRole('button', { name: '수정 완료' }))

    expect(await screen.findByText('수정된 데모 질문')).toBeInTheDocument()

    // Delete demo question
    await user.click(screen.getByRole('button', { name: '수정된 데모 질문 삭제' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }))
    await waitFor(() => expect(screen.queryByText('수정된 데모 질문')).not.toBeInTheDocument())
  })
})

 test('unknown FAQ create outcome blocks resubmission', async () => {
 const user = userEvent.setup()
 const submit = vi.fn().mockRejectedValue(new ApiError('network', 'Lost response', {outcomeUnknown:true}))
 render(<FaqFormModal initial={null} busy={false} onClose={vi.fn()} onSubmit={submit} />)
 await user.type(screen.getByRole('textbox',{name:/^질문/}), '질문')
 await user.type(screen.getByLabelText(/^답변/), '답변')
 await user.click(screen.getByRole('button', {name:'추가하기'}))
 expect(screen.getByRole('button', {name:'추가하기'})).toBeDisabled()
 })

test('FAQ delete rejection is displayed in the confirmation dialog', async () => {
 const user=userEvent.setup()
 render(<MemoryRouter><FaqsView faqs={[sampleFaqs[0]]} loading={false} error={null} onRetry={vi.fn()} onCreate={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn().mockRejectedValue(new Error('failed'))} onReorder={vi.fn()}/></MemoryRouter>)
 await user.click(screen.getByRole('button',{name:/삭제/}))
 const dialog=screen.getByRole('dialog')
 await user.click(within(dialog).getByRole('button',{name:'삭제'}))
 expect(await within(dialog).findByRole('alert')).toHaveTextContent('삭제하지 못했어요')
})

test('unknown create locks the view until a successful list refresh replaces data', async () => {
 const user=userEvent.setup(), retry=vi.fn(), create=vi.fn().mockRejectedValue(new ApiError('network','lost',{outcomeUnknown:true}))
 const props={faqs:sampleFaqs,loading:false,error:null,onRetry:retry,onCreate:create,onUpdate:vi.fn(),onDelete:vi.fn(),onReorder:vi.fn()}
 const view=render(<MemoryRouter><FaqsView {...props}/></MemoryRouter>)
 await user.click(screen.getByRole('button',{name:'새 질문 추가'}))
 await user.type(screen.getByRole('textbox',{name:/^질문/}),'새 질문')
 await user.type(screen.getByLabelText(/^답변/),'새 답변')
 await user.click(screen.getByRole('button',{name:'추가하기'}))
 await user.click(screen.getByRole('button',{name:'취소'}))
 expect(screen.getByRole('button',{name:'새 질문 추가'})).toBeDisabled()
 await user.click(screen.getByRole('button',{name:'목록 새로고침'}))
 expect(retry).toHaveBeenCalledOnce()
 expect(screen.getByRole('button',{name:'새 질문 추가'})).toBeDisabled()
 view.rerender(<MemoryRouter><FaqsView {...props} faqs={[...sampleFaqs,{...sampleFaqs[0],id:99,question:'새 질문'}]}/></MemoryRouter>)
 expect(screen.getByRole('button',{name:'새 질문 추가'})).toBeEnabled()
 expect(create).toHaveBeenCalledOnce()
})

test('FAQ disabled submit keeps keyboard focus inside during busy and unknown outcome', async () => {
 const user=userEvent.setup(), close=vi.fn()
 const submit=vi.fn().mockRejectedValue(new ApiError('network','lost',{outcomeUnknown:true}))
 const props={initial:null,busy:false,onClose:close,onSubmit:submit}
 const view=render(<FaqFormModal {...props}/>)
 await user.type(screen.getByRole('textbox',{name:/^질문/}),'질문')
 await user.type(screen.getByRole('textbox',{name:/^답변/}),'답변')
 const button=screen.getByRole('button',{name:'추가하기'})
 button.focus()
 view.rerender(<FaqFormModal {...props} busy/>)
 expect(screen.getByRole('dialog')).toHaveFocus()
 await user.keyboard('{Escape}{Tab}')
 expect(close).not.toHaveBeenCalled()
 expect(screen.getByRole('dialog')).toHaveFocus()
 view.rerender(<FaqFormModal {...props}/>)
 await user.click(button)
 expect(button).toBeDisabled()
 expect(screen.getByRole('dialog')).toHaveFocus()
 await user.tab({shift:true})
 expect(screen.getByRole('button',{name:'취소'})).toHaveFocus()
 await user.tab()
 expect(screen.getByLabelText('분류')).toHaveFocus()
 await user.keyboard('{Escape}')
 expect(close).toHaveBeenCalledOnce()
})

test('FAQ deletion confirmation keeps focus through busy and result-unknown lock', async () => {
 const user=userEvent.setup(), cancel=vi.fn()
 const props={title:'삭제 확인',body:'내용',confirmLabel:'삭제',busy:false,onCancel:cancel,onConfirm:vi.fn()}
 const view=render(<ConfirmDialog {...props}/>)
 screen.getByRole('button',{name:'삭제'}).focus()
 view.rerender(<ConfirmDialog {...props} busy/>)
 expect(screen.getByRole('dialog')).toHaveFocus()
 await user.keyboard('{Escape}{Tab}')
 expect(cancel).not.toHaveBeenCalled()
 view.rerender(<ConfirmDialog {...props} confirmDisabled/>)
 await user.tab({shift:true})
 expect(screen.getByRole('button',{name:'취소'})).toHaveFocus()
 await user.keyboard('{Escape}')
 expect(cancel).toHaveBeenCalledOnce()
})
