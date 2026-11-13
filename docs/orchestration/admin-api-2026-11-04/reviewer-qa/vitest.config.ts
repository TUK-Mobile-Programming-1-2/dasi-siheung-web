import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: process.cwd(),
  cacheDir: 'docs/orchestration/admin-api-2026-11-04/reviewer-qa/.cache',
  plugins: [react()],
  test: {
    environment: 'jsdom', globals: true, setupFiles: ['src/setupTests.ts'],
    include: ['docs/orchestration/admin-api-2026-11-04/reviewer-qa/*.repro.tsx'],
    cache: false,
  },
})
