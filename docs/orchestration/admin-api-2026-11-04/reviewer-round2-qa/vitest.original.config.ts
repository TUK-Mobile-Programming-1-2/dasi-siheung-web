// Original suite/behavior unchanged; isolate caches and disable Vitest 5's separate transformed-module cache.
import original from '../reviewer-qa/vitest.config'
export default {
  ...original,
  cacheDir: 'docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/.cache',
  test: { ...original.test, fsModuleCache: false, fsModuleCachePath: 'docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/.module-cache' },
}
