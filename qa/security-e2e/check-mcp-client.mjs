import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startMcp } from './mcp-client.mjs'
for (const [label, script, pattern] of [
 ['timeout', 'setInterval(()=>{},1000)', /timed out/],
 ['exit', 'setTimeout(()=>process.exit(7),30)', /exited/],
]) test(label, async () => {
 const m=startMcp({command:process.execPath,args:['-e',script],timeoutMs:100})
 try { await assert.rejects(m.request('missing'),pattern) } finally {m.close()}
})
test('close settles every pending request', async () => {
 const m=startMcp({command:process.execPath,args:['-e','setInterval(()=>{},1000)']})
 const a=assert.rejects(m.request('a'),/closed/), b=assert.rejects(m.request('b'),/closed/)
 m.close(); await Promise.all([a,b])
})

test('spawn error rejects pending requests', async () => {
 const m=startMcp({command:'/nonexistent-dasi-qa-command',args:[],timeoutMs:100})
 try {await assert.rejects(m.request('missing'),/ENOENT/)} finally {m.close()}
})
