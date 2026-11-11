import { FIXTURE, REASON_MAX_LENGTH, validateReason } from './data'

test('reason validation accepts the UI limit and rejects longer reasons', () => {
  for (const decision of ['request', 'hold'] as const) {
    expect(validateReason(decision, '가'.repeat(REASON_MAX_LENGTH))).toBeNull()
    expect(validateReason(decision, '가'.repeat(REASON_MAX_LENGTH + 1))).toBe('사유는 1000자 이내로 적어 주세요.')
  }
})

test.each(FIXTURE)('$id evidence labels, counts and comparisons match submitted documents', (item) => {
  expect(item.evidenceCount).toBe(item.evidenceDocuments.length)
  expect(item.evidenceType).toBe(item.evidenceDocuments.join(' · '))
  expect(item.evidenceType).not.toContain('보완 제출')
  for (const comparison of item.comparisons) {
    if (comparison.evidenceSource) {
      expect(item.evidenceDocuments).toContain(comparison.evidenceSource)
      expect(comparison.evidence).toContain(comparison.evidenceSource)
    } else {
      expect(comparison.match).toBe(false)
      expect(comparison.evidence).toContain('추가 확인 필요')
    }
    for (const type of ['등기사항증명서', '건축물대장', '임대차계약서']) {
      if (comparison.evidence.includes(type)) expect(item.evidenceDocuments).toContain(type)
    }
  }
})

test('lease-only fixtures use lease evidence and tenant permission', () => {
  const leases = FIXTURE.filter((item) => item.evidenceDocuments.includes('임대차계약서'))
  expect(leases).toHaveLength(4)
  for (const item of leases) {
    expect(item.evidenceCount).toBe(1)
    expect(item.comparisons.every((row) => row.evidenceSource === '임대차계약서')).toBe(true)
    expect(item.comparisons.find((row) => row.item === '제공 권한')?.registered).toContain('임차인')
  }
})

test('registry-only fixture does not claim building-ledger checks', () => {
  const item = FIXTURE.find((item) => item.id === 'sp-110')!
  for (const label of ['건물·호실', '면적', '용도']) {
    expect(item.comparisons.find((row) => row.item === label)).toMatchObject({ match: false, evidence: '해당 항목 증빙 미제출 · 추가 확인 필요' })
  }
})
