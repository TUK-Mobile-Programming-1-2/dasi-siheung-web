// Minimal MCP stdio client (newline-delimited JSON-RPC) for the pinned local @playwright/mcp.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')

export function startMcp() {
  const env = {
    ...process.env,
    npm_config_cache: path.join(root, '.cache/npm'),
    PLAYWRIGHT_BROWSERS_PATH: path.join(root, '.cache/ms-playwright'),
    TMPDIR: path.join(root, '.cache/tmp'),
    // Unix socket paths are capped near 104 bytes; keep it short but still inside the web root.
    PWTEST_SOCKETS_DIR: path.join(root, '.cache/s'),
  }
  const proc = spawn(process.execPath, [path.join(here, 'node_modules/@playwright/mcp/cli.js'), '--config', path.join(here, 'mcp.config.json')],
    { cwd: here, env, stdio: ['pipe', 'pipe', 'inherit'] })
  let buf = '', id = 0
  const pending = new Map()
  proc.stdout.on('data', (d) => {
    buf += d
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1)
      if (!line.trim()) continue
      const msg = JSON.parse(line)
      if (msg.id != null && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) }
    }
  })
  const request = (method, params = {}) => new Promise((resolve, reject) => {
    const myId = ++id
    pending.set(myId, (m) => (m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result)))
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: myId, method, params }) + '\n')
  })
  const notify = (method, params = {}) => proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
  const call = async (name, args = {}) => {
    const r = await request('tools/call', { name, arguments: args })
    const text = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n')
    if (r.isError) throw new Error(`${name} failed: ${text}`)
    return text
  }
  return { proc, request, notify, call, close: () => { proc.stdin.end(); proc.kill() } }
}
