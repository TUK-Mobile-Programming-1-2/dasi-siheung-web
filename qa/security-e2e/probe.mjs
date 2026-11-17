import { startMcp } from './mcp-client.mjs'
const m = startMcp()
try {
const init = await m.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'dasi-qa', version: '1' } })
console.log('INIT', JSON.stringify(init.serverInfo), init.protocolVersion)
m.notify('notifications/initialized')
const { tools } = await m.request('tools/list')
console.log('TOOLS', tools.length, tools.map((t) => t.name).join(','))
console.log(JSON.stringify(tools.find((t) => t.name.includes('run_code'))?.inputSchema))
} finally { m.close() }
