import original from './vitest.original.config'
export default {
  ...original,
  test: {
    ...original.test,
    include: ['src/Live.test.tsx', 'src/session.test.ts', 'src/adminApi.test.ts', 'docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/*.repro.tsx'],
  },
}
