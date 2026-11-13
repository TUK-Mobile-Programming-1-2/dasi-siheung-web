# Admin web: background security E2E QA (Playwright MCP)

Date: 2026-10-26. Owner: web Claude, in the current session. This was a background handoff with no supervised Run or Task. Product source was not edited.

## Bottom line

- **12 of 12 checks pass** against the local admin-web mock: ADM00 login and demo entry, ADM01 dashboard, ADM04 queue and ADM02 review.
- **No exploitable issue was reproduced.**
- The protected-route "guard" is a client-side demo flag (sessionStorage `dasi-admin-demo === "1"`), by design. Anyone can set it. That is expected for a demo, and it is not authorization. There is no backend, real data or credential behind it.
- Two Low or Info findings and one functional finding are listed below.

## Setup proof

**Packages and browser**

| Item | Value |
|---|---|
| MCP server | `@playwright/mcp` **0.0.83**, official (`npm view`: latest 0.0.83; repository github.com/microsoft/playwright-mcp). Pinned with `--save-exact` in `qa/security-e2e/package.json`. |
| Playwright | `playwright` / `playwright-core` 1.64.0-alpha-1790635538000, the version bundled by the MCP package |
| Browser | Chrome Headless Shell 155.0.8059.12 (chromium-headless-shell v1247). Installed to `.cache/ms-playwright` with `PLAYWRIGHT_BROWSERS_PATH`. |
| App server | vite 8.3.5, Node 26.8.2 |

**Project-local paths**

All of these sit under this web root:
- `npm_config_cache=.cache/npm`
- `PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright`
- `TMPDIR=.cache/tmp`
- `PWTEST_SOCKETS_DIR=.cache/s`, because the default socket path was over the roughly 104-byte Unix socket limit
- MCP output in `.cache/playwright-mcp-out`
- QA logs in `.cache/qa-logs`

No global or user configuration was changed.

**MCP configuration**

- `qa/security-e2e/mcp.config.json`:
  - `browserName: chromium`, `isolated: true` (an in-memory profile with no personal cookies or profile)
  - headless; service workers blocked
  - `allowedOrigins: ["http://127.0.0.1:4337"]`
  - blocked origins: Google Fonts and `localhost:8080` / `127.0.0.1:8080`
- `.mcp.json` is new; no project `.mcp.json` existed, so there were no entries to preserve. It adds a `playwright-local-qa` stdio server with the same local environment variables.

**Connection proof**

The server was not connected from configuration alone. `qa/security-e2e/mcp-client.mjs` is a minimal stdio JSON-RPC client that spawns the pinned server. Results:
- `initialize` returned serverInfo `Playwright 1.64.0-alpha-1790635538000` with protocol `2025-06-18`.
- `tools/list` returned 25 tools.
- Native `browser_navigate` and `browser_snapshot` reached `/login` (check S0).
- `browser_run_code_unsafe` ran every adversarial check.
- `browser_network_requests` audited the traffic.
- `browser_close` closed the browser.

**Disclosure:** the server is invoked through this project-local harness. It is **not** a hot-loaded native connector in this running agent session. `.mcp.json` takes effect only in a newly started Claude Code session in this directory, and no session was restarted.

**Dev server**

- Started with `npx vite --host 127.0.0.1 --port 4337 --strictPort`.
- Port 4337 was confirmed free first with `lsof`.
- URL: `http://127.0.0.1:4337`.
- PIDs: npm exec wrapper 68001, vite node 68032.
- Both were verified by command line and stopped at the end; the port was confirmed closed.
- The isolated browser and the MCP server were also confirmed gone.

## Reproduce

```sh
cd qa/security-e2e
npm_config_cache=../../.cache/npm PLAYWRIGHT_BROWSERS_PATH=../../.cache/ms-playwright npm ci   # once
PLAYWRIGHT_BROWSERS_PATH=../../.cache/ms-playwright npx playwright install chromium           # once
(cd ../.. && npx vite --host 127.0.0.1 --port 4337 --strictPort) &                            # app
BASE=http://127.0.0.1:4337 npm test     # -> .cache/qa-logs/security-e2e-results.json, exit 0 if all pass
```

The final run was at 2026-10-26T08:09:47Z: 12/12 passed with exit code 0. The full evidence is the JSON in `.cache/qa-logs/`. That file is git-ignored local evidence; rerun the suite to regenerate it.

## Test cases and results

**Session and authentication**
- **S0 (pass):** native MCP `browser_navigate` and `browser_snapshot` render the login heading.
- **A1 (pass):** without the flag, these routes all redirect to `/login`: `/dashboard`, `/reviews`, `/reviews/sp-101`, `/spaces`, `/reports`, `/members` and `/`.
- **A2 (pass, by design):**
  - These session values do not unlock: `"true"`, `"0"`, `"1 "`, `" 1"`, `"01"`, a JSON role object, and an empty string.
  - Setting the flag in localStorage instead, or as a cookie, does not unlock either.
  - Exact `"1"` unlocks the demo UI. That is the documented demo flag, not a bypass of real authorization.
- **A3 (pass):** logout clears the flag and lands on `/login`. Neither browser Back nor a direct URL reopens `/reviews`.
- **A4 (pass):** a synthetic login (`admin_siheung` / `Synthetic-Pw-123!`) makes:
  - 0 non-GET requests and no external requests apart from the blocked fonts
  - no copy of the password in sessionStorage, localStorage, cookies or any request URL
  - an empty password field after submit, with the field kept as `type=password`
  - The "server not connected" message is shown. `?next=https://evil.example/&redirect=//evil.example` is ignored and the page stays on `/login`.

**Injected input**
- **X1 (pass):** this payload was entered in the login ID and password, the queue search, and the review reason:

  ```
  <img src=x onerror="window.__xss=1"><svg onload="window.__xss=2"></svg><b data-pwn>"'`</b>
  ```

  - Nothing executed: `window.__xss` stayed null, and no `img[src=x]`, `svg[onload]` or `[data-pwn]` element was injected. This held before, during and after the confirm dialog and the submit.
  - The search shows its empty state.
  - The dialog echoes the payload as plain text only.
- **X2 (pass):** injected or traversal paths all render the 404 page with nothing executed and the origin unchanged. Tried: `/reviews/<img…>`, `/reviews/<svg…>`, `sp-101%2F..%2F..`, `..%2Fdashboard`, `__proto__`, `constructor`, `/javascript:…` and `/%2F%2Fevil.example`. A hash payload, a `?mock=<script>` query and `?tab=`/`?q=` with HTML also do nothing.

**State and dialog**
- **Q1 (pass):**
  - A 9-character reason and a 501-character reason both fail the reason check (no `maxlength` was found on the field), so no dialog opens.
  - `?mock=` triggers only demo behaviour; see finding F2.
- **M1 (pass):**
  - While the dialog is open, `#root` is `inert`.
  - A pointer click on the background nav lands on the backdrop and closes the dialog without navigating.
  - Esc cancels.
  - Rapid submit fires once: five synchronous DOM clicks plus Enter produce exactly 1 toast, and the queue goes from 12 to 11 items.

**Data exposure and network**
- **D1 (pass):** after visiting the dashboard, queue, review, `/spaces` and a 404:
  - Storage holds only `dasi-admin-demo=1`. localStorage, cookies and IndexedDB are empty, and there are no service workers.
  - No console line matches password, token or secret.
  - Links are same-origin with no unsafe `target=_blank`.
  - The `robots` meta is `noindex, nofollow` and `/robots.txt` disallows `/`.
- **N1 (pass):** the only cross-origin attempts were `fonts.googleapis.com`, each failing with `ERR_BLOCKED_BY_CLIENT`. The page falls back to system fonts.
- **N2 (pass):** MCP `browser_network_requests` lists only those blocked font attempts as non-local (66 entries, one unique URL). No other origin, and nothing on `:8080`, was contacted.

## Findings

| ID | Severity | Finding | Reproduction / evidence | Suggested owner action |
|---|---|---|---|---|
| F1 | Info (by design) | The route guard is a client-only demo flag. `sessionStorage['dasi-admin-demo']='1'` opens every ADM screen. | A2 | This must not be shipped as auth. Real authorization needs server-issued sessions and server-side checks once a backend exists. |
| F2 | Low (functional, dev-only) | `?mock=error` never shows the error state in `vite dev`. React `StrictMode` runs the load effect twice; the first call uses up the one-shot failure and the second succeeds. | Q1 `errorStateShownInDev: false`. `src/main.tsx` uses `StrictMode`; `src/data.ts` `failNextLoad` is one-shot. | Make the flag survive a repeated effect, or test the error state on a production build. The unit test is unaffected. Not fixed, because product source was out of scope for this QA. |
| F3 | Info | `inert` blocks user interaction only. A script `element.click()` on a background link still navigates. | M1 `scriptClickPath: "/dashboard"` | Not a privilege boundary, since script already controls the page. No action needed. |
| F4 | Info (dev configuration only) | Dev responses have no CSP, `X-Frame-Options`, `X-Content-Type-Options` or `Referrer-Policy`. `/.env` returns the SPA `index.html` with status 200; no `.env` file exists. `/@fs/etc/passwd` is denied with 403, but the 403 body shows the project's absolute path. A spoofed `Host` header gets 403. | `curl -sI http://127.0.0.1:4337/login` | Production headers are not proven by this test. Set CSP and the other headers at the hosting layer. Self-hosting the font would let `font-src`/`style-src` stay `'self'`. |

## Not applicable or not tested

- **Not implemented, so not applicable:** upload (no upload UI), CSRF (no server, cookies or state-changing requests), rate limiting and lockout (no server; the login copy states lockout is not in the demo), backend authorization and IDOR.
- **Not tested:** production hosting headers, real authentication, multi-tab or session sharing beyond sessionStorage scope, other browsers (Chromium only), and the out-of-milestone screens (`/spaces`, `/reports` and `/members` are placeholders).
- **Untouched by policy:** `localhost:8080`, backend, any public or production endpoint, Google, Figma, Notion, real accounts and cloud services. Fonts were blocked deliberately.
- **Request budget:** about 11 browser cases, run 6 times during harness development, all to `127.0.0.1:4337`, plus 7 single `curl` requests for headers and dev exposure. No load testing.
- **Origin restriction is not a sandbox:** Playwright documents that `allowedOrigins` "does not serve as a security boundary" and does not cover redirects. Origin confinement is therefore also verified from the recorded requests (N1, N2), not assumed from configuration.

## Files written

- `.mcp.json` (new)
- `qa/security-e2e/package.json` and `package-lock.json`, with `node_modules` git-ignored
- `qa/security-e2e/mcp.config.json`
- `qa/security-e2e/mcp-client.mjs`
- `qa/security-e2e/qa.mjs`
- this report
- local evidence and caches under `.cache/`, which is git-ignored

No product source, other report or orchestration record was modified. Nothing was committed.
