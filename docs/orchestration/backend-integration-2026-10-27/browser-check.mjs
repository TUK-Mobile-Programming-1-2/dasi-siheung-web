import { chromium } from '../../../qa/security-e2e/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const out = new URL('./', import.meta.url)
const backend = 'https://port-0-dasi-siheung-backend-mvi7gzqc5a140e65.sel3.cloudtype.app'
const browser = await chromium.launch({ headless: true })
const report = { actualLivePing: false, backendRequests: [], consoleErrors: [], checks: {} }
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' })
  await context.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort())
  const page = await context.newPage()
  page.on('pageerror', e => report.consoleErrors.push(e.message))
  page.on('request', request => {
    if (request.url().startsWith(backend)) {
      const headers = request.headers()
      report.backendRequests.push({ url: request.url(), method: request.method(), body: request.postData(), hasCookie: 'cookie' in headers, hasAuthorization: 'authorization' in headers })
    }
  })
  await page.goto('http://localhost:5173/login')
  await page.getByRole('button', { name: '서버 연결 확인', exact: true }).waitFor()
  assert.equal(report.backendRequests.length, 0)
  await page.getByLabel('아이디', { exact: true }).fill('contract_check')
  await page.getByLabel('비밀번호', { exact: true }).fill('not_sent_to_backend')
  const responsePromise = page.waitForResponse(r => r.url() === `${backend}/api/v1/system/ping`)
  await page.getByRole('button', { name: '서버 연결 확인', exact: true }).click()
  const response = await responsePromise
  report.liveHttp = response.status()
  report.liveResponse = await response.json()
  await page.getByText('서버 연결 정상 · OK', { exact: true }).waitFor({ timeout: 15000 })
  assert.equal(report.liveHttp, 200)
  assert.equal(await page.evaluate(() => sessionStorage.getItem('dasi-admin-demo')), null)
  assert.equal(await page.getByLabel('비밀번호', { exact: true }).inputValue(), 'not_sent_to_backend')
  assert.equal(report.backendRequests.length, 1)
  assert.deepEqual(report.backendRequests[0], { url: `${backend}/api/v1/system/ping`, method: 'GET', body: null, hasCookie: false, hasAuthorization: false })
  report.actualLivePing = true
  report.checks.pingDoesNotAuthenticateOrSendCredentials = true
  await page.screenshot({ path: fileURLToPath(new URL('live-login-1280.png', out)), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  report.mobileGeometry = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }))
  assert.equal(report.mobileGeometry.document, 390)
  await page.screenshot({ path: fileURLToPath(new URL('live-login-390.png', out)), fullPage: true })
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: '인증 서버가 아직 연결되지 않았어요' }).waitFor()
  assert.equal(report.backendRequests.length, 1)
  await page.getByRole('button', { name: '데모로 둘러보기', exact: true }).click()
  await page.getByRole('heading', { name: '대시보드', exact: true }).waitFor()
  await page.getByRole('link', { name: '공간 검수 12건', exact: true }).waitFor()
  assert.equal(report.backendRequests.length, 1)
  report.checks.existingDemoRemainsMock = true

  // Controlled HTTP failure and retry: these two responses are stubbed, not live evidence.
  let requests = 0
  await context.route(`${backend}/api/v1/system/ping`, route => {
    requests += 1
    return route.fulfill(requests === 1 ? { status: 503, body: 'unavailable' } : {
      status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { status: 'OK', serverTime: '2026-10-27T21:00:00+09:00' } }),
    })
  })
  await page.goto('http://localhost:5173/login')
  await page.getByRole('button', { name: '서버 연결 확인', exact: true }).click()
  await page.getByText(/HTTP 503/).waitFor()
  await page.getByRole('button', { name: '다시 연결 확인', exact: true }).click()
  await page.getByText('서버 연결 정상 · OK', { exact: true }).waitFor()
  report.checks.stubbedHttpFailureAndRetry = true
  assert.equal(report.consoleErrors.length, 0)
  await context.close()
} catch (error) {
  report.failure = String(error)
  process.exitCode = 1
} finally {
  await writeFile(new URL('browser-result.json', out), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
  console.log(JSON.stringify(report, null, 2))
}
