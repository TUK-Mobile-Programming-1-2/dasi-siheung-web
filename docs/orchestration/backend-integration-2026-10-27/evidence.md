# Read-only backend inspection

Checked2026-10-27 via GitHub API without git fetch/checkout/mutation in backend. Current remote branches: main e7d90be67a62c8dfff39aab7a0a0017a1d609e75; docs/frontend-guide4bbbbfd645437ac28a880322c3dc1f53b2a4ef9f; dependabot/gradle/gradle-wrapper-8.14.6 f9b3b5daa480542c031259f9c258000ffc0c56e7; dependabot/gradle/test-6c19bb4b66 0cdcefce97d8fcdf946bc1037be451f6a7417d73. Open PR9/10 are dependency updates. Local develop is older2026-10-16, so remote source used.

Source YAML main and frontend-guide are saved here; actual path src/main/resources/static/docs/openapi3.yaml. Both expose only GET /api/v1/system/ping. Remote main source tree has SystemController and no admin controllers. SecurityConfig permits /api/v1/system/** and requires authentication on other routes; form/basic login disabled. README explicitly says JWT planned. No real login/admin contract can be inferred.

Verified production base from current main README. Actual curl GET ping HTTP200, documented success:true/status:OK/serverTime envelope saved ping-body.json and ping-headers.txt. GET with Origin:http://localhost:5173 HTTP200 and access-control-allow-origin:http://localhost:5173 saved cors-body.json/cors-headers.txt. These are server HTTP/CORS-header observations; actual browser CORS remains to be checked.

Live /v3/api-docs HTTP200; saved live-openapi.json has exactly one path:/api/v1/system/ping. No admin endpoints hidden by stale generated YAML in this live server.

New user-owned continuation uses run_86af1fde8bb7, implementation task_2c62c2ec0227/ctx_807ea23b7373/term_6932b54c-e954-447c-8df0-2ff07ee2c383. Old2026-10-26 worker lifecycle is settled and not reused. Codex coordinates, Claude owns implementation files. Existing qa/ and .mcp.json preserved.
