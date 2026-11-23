// Executes only the saved route installer against an in-memory fake page, no browser/network.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const task = 'docs/orchestration/admin-api-2026-11-04'
const install = vm.runInNewContext(`(${fs.readFileSync(`${task}/qa/flow-install.js`, 'utf8')})`, { URL })
let handler
const page = { unroute: async () => {}, route: async (_pattern, fn) => { handler = fn } }
await install(page)
for (const [name, fixture] of Object.entries(page.__qa.F)) {
  assert.deepEqual(JSON.parse(JSON.stringify(fixture)), JSON.parse(fs.readFileSync(`${task}/fixtures/${name}.json`, 'utf8')), name)
}
async function request(path) {
  let response
  await handler({
    request: () => ({ url: () => `http://127.0.0.1:4337${path}`, method: () => 'GET', headers: () => ({}), postData: () => null }),
    fulfill: async r => { response = JSON.parse(r.body) },
  })
  assert.equal(response.success, true)
  return response.data
}
const base = '/api/v1/admin/spaces?status=PENDING_REVIEW'
const page0 = await request(`${base}&page=0&size=20`), page1 = await request(`${base}&page=1&size=20`)
const preview = await request(`${base}&page=0&size=3`)
for (const [p, pageIndex, size, length, totalPages, hasNext] of [[page0, 0, 20, 20, 2, true], [page1, 1, 20, 5, 2, false], [preview, 0, 3, 3, 9, true]]) {
  assert.equal(p.page, pageIndex); assert.equal(p.size, size); assert.equal(p.content.length, length)
  assert.equal(p.totalElements, 25); assert.equal(p.totalPages, totalPages); assert.equal(p.hasNext, hasNext)
}
assert.equal(new Set([...page0.content, ...page1.content].map(r => r.id)).size, 25)
assert.equal((await request('/api/v1/admin/dashboard')).pendingReviewCount, 25)
const nullName = page.__qa.F['space-detail-null-proof-name'].data.space.proofs
assert.equal(nullName[0].originalName, null); assert.equal(Object.hasOwn(nullName[1], 'originalName'), false)
console.log(JSON.stringify({ embeddedFixturesMatchDisk: Object.keys(page.__qa.F).length, page0: 20, page1: 5, total: 25, size: 20, preview: 3, nullableName: true, omittedName: true, noNetwork: true }))
