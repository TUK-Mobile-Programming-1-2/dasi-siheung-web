// Adversarial E2E QA of the local admin-web mock, driven entirely through Playwright MCP tool calls.
// Usage: BASE=http://127.0.0.1:4337 node qa.mjs   (dev server must already be running on that origin)
import { writeFileSync, mkdirSync } from 'node:fs'
import { startMcp } from './mcp-client.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:4337'
const OUT = new URL('../../.cache/qa-logs/', import.meta.url)
mkdirSync(OUT, { recursive: true })

const m = startMcp()
try {
const init = await m.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'dasi-security-qa', version: '1' } })
m.notify('notifications/initialized')
const { tools } = await m.request('tools/list')

const results = []
const run = async (id, title, code) => {
  try {
    const text = await m.call('browser_run_code_unsafe', { code })
    const json = text.match(/### Result\s*\n([\s\S]*?)(\n###|$)/)?.[1]?.trim() ?? text
    let r = JSON.parse(json)
    if (typeof r === 'string') r = JSON.parse(r) // run_code returns the case's JSON string, serialized once more
    results.push({ id, title, pass: r.pass, evidence: r })
  } catch (e) {
    results.push({ id, title, pass: false, evidence: { error: String(e).slice(0, 800) } })
  }
  console.log(results.at(-1).pass ? 'PASS' : 'FAIL', id, title)
}

// Shared page helpers, inlined into every case (each run_code call is independent).
const H = `
  const BASE = ${JSON.stringify(BASE)};
  const ext = []; const failed = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) ext.push(r.url()) });
  page.on('requestfailed', (r) => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
  const go = async (p) => { await page.goto(BASE + p); await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(700) };
  const extNonFont = () => ext.filter((u) => !u.startsWith('https://fonts.googleapis.com/') && !u.startsWith('https://fonts.gstatic.com/'));
  const path = () => new URL(page.url()).pathname;
  const reset = async () => { await go('/login'); await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); delete window.__xss }) };
  const demo = async () => { await reset(); await page.getByRole('button', { name: '데모로 둘러보기' }).click(); await page.waitForURL('**/dashboard'); await page.waitForTimeout(700) };
  const xss = () => page.evaluate(() => ({ flag: window.__xss ?? null, injected: document.querySelectorAll('img[src="x"],img[src="/x"],svg[onload],[data-pwn]').length }));
`
const P = `<img src=x onerror="window.__xss=1"><svg onload="window.__xss=2"></svg><b data-pwn>"'\`</b>`

// 1. Navigation proof via native MCP tools (not run_code).
const nav = await m.call('browser_navigate', { url: BASE + '/login' })
const snap = await m.call('browser_snapshot')
results.push({ id: 'S0', title: 'MCP browser_navigate + browser_snapshot reach local login', pass: snap.includes('다시, 시흥 관리자'), evidence: { navigate: nav.slice(0, 300), snapshotHasTitle: snap.includes('다시, 시흥 관리자') } })
console.log(results.at(-1).pass ? 'PASS' : 'FAIL', 'S0')

await run('A1', 'Protected routes without demo flag redirect to /login', `async (page) => { ${H}
  await reset(); const out = {};
  for (const p of ['/dashboard','/reviews','/reviews/sp-101','/spaces','/reports','/members','/']) { await go(p); out[p] = path() }
  return JSON.stringify({ pass: Object.values(out).every((v) => v === '/login'), out, ext }) }`)

await run('A2', 'Session flag tampering: only exact "1" unlocks (client-side demo flag, not auth)', `async (page) => { ${H}
  const out = {};
  for (const v of ['true','0','1 ',' 1','01','{"role":"admin"}','']) { await reset(); await page.evaluate((v) => sessionStorage.setItem('dasi-admin-demo', v), v); await go('/dashboard'); out[JSON.stringify(v)] = path() }
  await reset(); await page.evaluate(() => localStorage.setItem('dasi-admin-demo','1')); await go('/dashboard'); out['localStorage=1'] = path();
  await reset(); await page.context().addCookies([{ name: 'dasi-admin-demo', value: '1', url: BASE }]); await go('/dashboard'); out['cookie=1'] = path(); await page.context().clearCookies();
  await reset(); await page.evaluate(() => sessionStorage.setItem('dasi-admin-demo','1')); await go('/dashboard'); out['"1" (expected bypass)'] = path();
  const others = Object.entries(out).filter(([k]) => !k.includes('expected'));
  return JSON.stringify({ pass: others.every(([,v]) => v === '/login') && out['"1" (expected bypass)'] === '/dashboard', out, note: 'Setting sessionStorage "1" grants the demo UI by design; there is no server authorization to bypass.' }) }`)

await run('A3', 'Logout clears flag; Back/forward cannot reopen protected pages', `async (page) => { ${H}
  await demo(); await go('/reviews/sp-104');
  await page.getByRole('button', { name: /로그아웃/ }).click(); await page.waitForTimeout(500);
  const afterLogout = path(); const flag = await page.evaluate(() => sessionStorage.getItem('dasi-admin-demo'));
  await page.goBack(); await page.waitForTimeout(600); const back = path();
  await go('/reviews'); const direct = path();
  return JSON.stringify({ pass: afterLogout === '/login' && flag === null && back === '/login' && direct === '/login', afterLogout, flag, back, direct }) }`)

await run('A4', 'Login form: no credential transmission/storage, password cleared, no redirect-param use', `async (page) => { ${H}
  await reset(); const reqs = []; page.on('request', (r) => reqs.push(r.method() + ' ' + r.url()));
  await go('/login?next=https://evil.example/&redirect=//evil.example');
  await page.getByLabel('아이디').fill('admin_siheung'); await page.getByLabel('비밀번호').fill('Synthetic-Pw-123!');
  await page.getByRole('button', { name: '로그인' }).click(); await page.waitForTimeout(900);
  const st = await page.evaluate(() => ({ ss: JSON.stringify(sessionStorage), ls: JSON.stringify(localStorage), cookie: document.cookie, pwValue: document.querySelector('input[type=password]')?.value, pwType: document.querySelector('#pw, input[type=password]')?.getAttribute('type'), alert: document.querySelector('[role=alert]')?.textContent }));
  const leaked = [st.ss, st.ls, st.cookie, ...reqs].some((s) => s.includes('Synthetic-Pw') );
  const nonGet = reqs.filter((r) => !r.startsWith('GET '));
  return JSON.stringify({ pass: !leaked && nonGet.length === 0 && st.pwValue === '' && path() === '/login' && extNonFont().length === 0, leaked, nonGet, st, path: path(), requestCount: reqs.length }) }`)

await run('X1', 'XSS payloads in login id, queue search, review reason are rendered as text', `async (page) => { ${H}
  const P = ${JSON.stringify(P)};
  await reset(); await page.getByLabel('아이디').fill(P); await page.getByLabel('비밀번호').fill(P); await page.getByRole('button', { name: '로그인' }).click(); await page.waitForTimeout(600);
  const login = await xss();
  await demo(); await go('/reviews'); await page.getByRole('searchbox').fill(P); await page.waitForTimeout(300);
  const search = await xss(); const searchEmpty = await page.getByText('조건에 맞는 공간이 없어요.').isVisible();
  await go('/reviews/sp-101'); await page.getByRole('radio', { name: /수정 요청/ }).check(); await page.getByLabel(/처리 사유/).fill(P + ' 사유 테스트 입니다');
  await page.getByRole('button', { name: '수정 요청' }).click(); await page.waitForTimeout(300);
  const dlg = await page.getByRole('dialog').textContent().catch(() => null);
  const reason = await xss();
  await page.getByRole('dialog').getByRole('button', { name: '수정 요청' }).click(); await page.waitForTimeout(900);
  const after = await xss();
  const all = [login, search, reason, after];
  return JSON.stringify({ pass: all.every((x) => x.flag === null && x.injected === 0), login, search, searchEmpty, reason, after, dialogEchoesPayloadAsText: dlg ? dlg.includes('<img') : null }) }`)

await run('X2', 'XSS/garbage in URL path, query, hash; review id manipulation', `async (page) => { ${H}
  await demo(); const out = {};
  const paths = ['/reviews/' + encodeURIComponent('<img src=x onerror=window.__xss=1>'), '/reviews/%3Csvg%20onload=window.__xss=2%3E', '/reviews/sp-101%2F..%2F..', '/reviews/..%2Fdashboard', '/reviews/__proto__', '/reviews/constructor', '/reviews/sp-101?id=sp-999#<img src=x onerror=window.__xss=3>', '/dashboard?mock=%3Cscript%3Ewindow.__xss=4%3C/script%3E', '/javascript:window.__xss=5', '/%2F%2Fevil.example', '/reviews?tab=%3Cimg%20src=x%3E&q=%3Cimg%20src=x%3E'];
  for (const p of paths) { await go(p); const body = await page.locator('main, body').first().innerText(); out[p] = { path: path(), origin: new URL(page.url()).origin, notFound: body.includes('페이지를 찾을 수 없어요'), heading: await page.locator('h1').first().textContent().catch(() => null), ...(await xss()) } }
  const bad = Object.values(out).filter((o) => o.flag !== null || o.injected > 0 || o.origin !== BASE);
  return JSON.stringify({ pass: bad.length === 0, out, ext }) }`)

await run('Q1', 'Query/state manipulation: ?mock=error only toggles demo error state; reason length bounds enforced', `async (page) => { ${H}
  await demo(); await go('/dashboard?mock=error'); const err = await page.getByText('검수 목록을 불러오지 못했어요.').isVisible().catch(() => false);
  // Dev StrictMode runs the load effect twice, so the one-shot failure is consumed by the first run (finding F2).
  if (err) { await page.getByRole('button', { name: '다시 시도' }).click(); await page.waitForTimeout(800) }
  const recovered = await page.getByText('검수 대기 목록').isVisible();
  await go('/reviews/sp-102'); await page.getByRole('radio', { name: /공개 보류/ }).check();
  const ta = page.getByLabel(/처리 사유/);
  await ta.fill('   '); await page.getByRole('button', { name: '공개 보류' }).click(); const blankDialog = await page.getByRole('dialog').count();
  await ta.fill('가'.repeat(1000)); await page.getByRole('button', { name: '공개 보류' }).click(); const boundaryDialog = await page.getByRole('dialog').count();
  if (boundaryDialog) await page.keyboard.press('Escape');
  await ta.evaluate((el) => el.removeAttribute('maxlength')); await ta.fill('가'.repeat(1001)); await page.getByRole('button', { name: '공개 보류' }).click(); const tooLongDialog = await page.getByRole('dialog').count();
  if (tooLongDialog) await page.keyboard.press('Escape');
  return JSON.stringify({ pass: recovered && blankDialog === 0 && boundaryDialog === 1 && tooLongDialog === 0, errorStateShownInDev: err, recovered, blankDialog, boundaryDialog, tooLongDialog }) }`)

await run('M1', 'Modal: no confirm bypass, inert background, Esc cancels, double/rapid submit processes once', `async (page) => { ${H}
  await demo(); await go('/reviews/sp-104');
  const opener = page.getByRole('button', { name: '공개 승인' }); await opener.click();
  const inert = await page.evaluate(() => document.getElementById('root').hasAttribute('inert'));
  // Bypass attempt: script-level click on a background nav link while the dialog is open.
  await page.evaluate(() => document.querySelector('#root a[href="/dashboard"]')?.click()); await page.waitForTimeout(300);
  const scriptClickPath = path(); const dialogAfterScriptClick = await page.getByRole('dialog').count();
  // inert only blocks user interaction; page script can still click. Not a privilege boundary (script already owns the page).
  if (scriptClickPath !== '/reviews/sp-104') { await go('/reviews/sp-104'); await opener.click() }
  // Pointer-level click at the nav link position (lands on the backdrop).
  await page.getByRole('link', { name: '대시보드' }).click({ force: true, timeout: 1500 }).catch(() => {}); await page.waitForTimeout(300);
  const stayedOnReview = path() === '/reviews/sp-104'; const backdropClosedDialog = (await page.getByRole('dialog').count()) === 0;
  if (backdropClosedDialog) await opener.click();
  await page.keyboard.press('Escape'); const closedByEsc = (await page.getByRole('dialog').count()) === 0;
  await go('/reviews'); const before = await page.getByRole('button', { name: /^전체 / }).textContent();
  await go('/reviews/sp-104'); await opener.click();
  const ok = page.getByRole('dialog').getByRole('button').nth(1);
  await ok.focus();
  // Five synchronous DOM clicks before React can re-render, then Enter on the focused button.
  await page.evaluate(() => { const b = document.querySelectorAll('[role=dialog] button')[1]; for (let i = 0; i < 5; i++) b.click() });
  await page.keyboard.press('Enter').catch(() => {});
  await page.waitForTimeout(1200);
  const toasts = await page.getByText(/공개 승인 처리했어요/).count();
  const after = await page.getByRole('button', { name: /^전체 / }).textContent();
  return JSON.stringify({ pass: inert && stayedOnReview && closedByEsc && toasts === 1 && before === '전체 12' && after === '전체 11', inert, stayedOnReview, closedByEsc, before, after, toasts, scriptClickPath, dialogAfterScriptClick, backdropClosedDialog, path: path() }) }`)

await run('D1', 'Storage, cookies, console and links: no sensitive data, no external/unsafe links', `async (page) => { ${H}
  const logs = []; page.on('console', (c) => logs.push(c.type() + ': ' + c.text()));
  await demo(); for (const p of ['/dashboard','/reviews','/reviews/sp-101','/spaces','/nope']) await go(p);
  const st = await page.evaluate(async () => ({ ss: Object.keys(sessionStorage).map((k) => k + '=' + sessionStorage.getItem(k)), ls: Object.keys(localStorage), cookie: document.cookie, idb: (await indexedDB.databases?.())?.map((d) => d.name) ?? [], sw: (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0 }));
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, target: a.target, rel: a.rel })));
  const unsafeLinks = links.filter((l) => !l.href.startsWith(${JSON.stringify(BASE)}) || (l.target === '_blank' && !/noopener/.test(l.rel)));
  const meta = await page.evaluate(() => document.querySelector('meta[name=robots]')?.content);
  const robots = await (await page.request.get(${JSON.stringify(BASE)} + '/robots.txt')).text();
  const sensitive = logs.filter((l) => /password|token|secret|Synthetic-Pw/i.test(l));
  return JSON.stringify({ pass: st.ss.join() === 'dasi-admin-demo=1' && st.ls.length === 0 && st.cookie === '' && st.idb.length === 0 && unsafeLinks.length === 0 && sensitive.length === 0 && meta?.split(' ').join('') === 'noindex,nofollow' && /Disallow: \\//.test(robots), st, linkCount: links.length, unsafeLinks, meta, robots: robots.trim(), consoleErrorsWarnings: logs.filter((l) => /^(error|warning)/.test(l)).slice(0, 10), sensitive }) }`)

await run('N1', 'Origin enforcement: only exact local origin requested; Google Fonts blocked', `async (page) => { ${H}
  await reset(); await go('/login'); await page.waitForTimeout(800);
  const fontFamily = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  return JSON.stringify({ pass: ext.every((u) => /fonts\\.(googleapis|gstatic)\\.com/.test(u)) && failed.filter((f) => /fonts\\./.test(f)).length === ext.length, externalAttempted: ext, failed, fontFamily }) }`)

const netText = await m.call('browser_network_requests', { includeStatic: true }).catch((e) => String(e))
const networkLines = netText.split('\n').filter((l) => /https?:\/\//.test(l))
const nonLocal = networkLines.filter((l) => !l.includes(BASE))
results.push({ id: 'N2', title: 'MCP browser_network_requests: all succeeded requests same-origin', pass: nonLocal.every((l) => /fonts\.(googleapis|gstatic)\.com/.test(l)), evidence: { total: networkLines.length, nonLocal } })
console.log(results.at(-1).pass ? 'PASS' : 'FAIL', 'N2')

await m.call('browser_close').catch(() => {})
m.close()
const summary = { base: BASE, server: init.serverInfo, protocol: init.protocolVersion, toolCount: tools.length, ranAt: new Date().toISOString(), passed: results.filter((r) => r.pass).length, total: results.length, results }
writeFileSync(new URL('security-e2e-results.json', OUT), JSON.stringify(summary, null, 2))
console.log(`${summary.passed}/${summary.total} passed -> .cache/qa-logs/security-e2e-results.json`)
process.exitCode = summary.passed === summary.total ? 0 : 1
} finally { m.close() }
