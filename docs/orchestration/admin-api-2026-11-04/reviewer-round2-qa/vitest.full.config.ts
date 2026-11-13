// The product's full ordinary test selection, with cache output isolated to reviewer ownership.
import product from '../../../../vite.config'
export default {
  ...product,
  cacheDir: 'docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/.cache',
  test: {
    ...product.test,
    cache: false,
    fsModuleCache: false,
    fsModuleCachePath: 'docs/orchestration/admin-api-2026-11-04/reviewer-round2-qa/.module-cache',
  },
}
