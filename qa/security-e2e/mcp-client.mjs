// Minimal MCP stdio client (newline-delimited JSON-RPC) for the pinned local @playwright/mcp.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')

export function startMcp({ timeoutMs = 30000, command = process.execPath, args = [path.join(here, 'node_modules/@playwright/mcp/cli.js'), '--config', path.join(here, 'mcp.config.json')] } = {}) {
  const env = {
    ...process.env,
    npm_config_cache: path.join(root, '.cache/npm'),
    PLAYWRIGHT_BROWSERS_PATH: path.join(root, '.cache/ms-playwright'),
    TMPDIR: path.join(root, '.cache/tmp'),
    // Unix socket paths are capped near 104 bytes; keep it short but still inside the web root.
    PWTEST_SOCKETS_DIR: path.join(root, '.cache/s'),
  }
  const proc = spawn(command, args,
    { cwd: here, env, stdio: ['pipe', 'pipe', 'inherit'] })
  let buf = '', id = 0
  const pending = new Map()
  let failure = null
  const fail = (error) => {
    failure = error
    for (const entry of pending.values()) entry.reject(error)
    pending.clear()
  }
  proc.on('error', fail)
  proc.on('exit', (code, signal) => fail(new Error(`MCP exited (${code ?? signal})`)))
  proc.stdin.on('error', fail)
  proc.stdout.on('data', (d) => {
    buf += d
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1)
      if (!line.trim()) continue
      let msg
      try { msg = JSON.parse(line) } catch { fail(new Error('Invalid MCP JSON')); return }
      if (msg.id != null && pending.has(msg.id)) { pending.get(msg.id).resolve(msg) }
    }
  })
  const request = (method, params = {}) => new Promise((resolve, reject) => {
    if (failure) { reject(failure); return }
    const myId = ++id
    const finish = (fn, value) => { clearTimeout(timer); pending.delete(myId); fn(value) }
    const timer = setTimeout(() => finish(reject, new Error(`MCP request timed out: ${method}`)), timeoutMs)
    pending.set(myId, {
      resolve: (m) => m.error ? finish(reject, new Error(JSON.stringify(m.error))) : finish(resolve, m.result),
      reject: (e) => finish(reject, e),
    })
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: myId, method, params }) + '\n', (e) => { if (e) fail(e) })
  })
  const notify = (method, params = {}) => proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
  const call = async (name, args = {}) => {
    const r = await request('tools/call', { name, arguments: args })
    const text = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n')
    if (r.isError) throw new Error(`${name} failed: ${text}`)
    return text
  }
  return { proc, request, notify, call, close: () => { fail(new Error('MCP closed')); proc.stdin.end(); proc.kill() } }
}
