# EnvScanner-Level Upgrade — GitHub Scanner — Report

Date: 2026-08-05
Status: COMPLETE — `npx tsc --noEmit` and `npm run build` both pass with zero errors.

## What was delivered

### 1. `src/lib/github-scanner/github-search.ts` — patterns + live scan
- **17 pattern categories / 54 queries** (up from 9 categories / ~30 queries). New categories:
  `crypto` (BITCOIN_PRIVATE_KEY, BTC_PRIVATE_KEY, WIF), `telegram` (TELEGRAM_BOT_TOKEN, `"telegram" "bot" "AA"`),
  `email` (EMAIL_PASSWORD, EMAIL_PASS, MAIL_PASSWORD=, MAIL_PASS), `mongo` (mongodb+srv://, mongodb://, MONGODB_URI),
  `generic-tokens` (API_TOKEN=, ACCESS_TOKEN=, TOKEN =), `login-creds` (USERNAME= PASSWORD=, DB_USERNAME DB_PASSWORD),
  `groq` (GROQ_API_KEY, gsk_), `zai` (ZAI_API_KEY, ZAI_TOKEN). Existing jwt/smtp categories extended.
- **Enriched findings**: every match now carries `keyName`, `maskedValue` (first 6 + last 4 chars, e.g. `POSTGR***word`),
  `category` (database_password | api_key | secret_key | token | private_key | credentials | webhook | crypto),
  `vendor` (PostgreSQL, OpenAI, Telegram, Bitcoin, Groq, Z.AI, …), `ai_validated`, `status` (active/revoked/unknown),
  `created_at`, `source: 'github'`. Raw secrets are stripped before findings leave the server — only masked values ship.
- **`LiveScanManager`** (singleton, exported as `liveScanManager`): start/stop, rotates through all queries across
  passes (cursor advances by 5 per pass), tracks stats `{events, files_scanned, keys_found, ai_validated, patterns_used,
  repos_scanned, active, revoked, unknown, categories, running, started_at}`, emits `finding` + `stats` events via
  StreamManager SSE, emits `complete` on stop, `clearFindings()` for Delete All.

### 2. `src/lib/github-scanner/github-env-scraper.ts` — AI validation
- `validateKeyType(key, service)` → `{valid, status}`:
  - **Telegram**: `GET https://api.telegram.org/bot<token>/getMe` — 200/ok → `active`, 401/404 → `revoked`, else `unknown`.
  - **OpenAI** (`sk-`/`sk-proj-`, excluding `sk-ant-`): `GET /v1/models` — 200 → `active`, 401 → `revoked`, else `unknown`.
  - Everything else → `unknown` (no safe check without using the key). 6s timeouts; network failure → `unknown`.
- Live mode validates up to 3 keys per pass; once mode up to 10.

### 3. `src/lib/scanner/stream-manager.ts` — generic SSE events
- Added `emitEvent(scanId, type, data)` + listener wiring in `getStream()`; listeners are now detached when the
  controller closes on complete/error (fixes "Invalid state: Controller is already closed" on post-complete emits).

### 4. API routes
- `POST /api/github-scan`: `mode: 'live'` (starts LiveScanManager, returns `{scanId, live, started, stats}`),
  `mode: 'once'` (default, one-time scan), `mode: 'stop'`, `mode: 'clear'`. `GET` returns current stats + findings.
- `GET /api/github-scan/stream?scanId=` — SSE stream (finding/stats/complete/error events, buffered replay).
- `GET /api/github-scan/stats` — live stats for the dashboard.

### 5. `src/app/github-scan/page.tsx` — EnvScanner-style redesign
- Header with **Start Live Scan / Stop Scan / Search Once / Delete All** buttons.
- **Live stats counter bar**: Events, Files, Found, AI validated, Patterns, Repos + running/idle pulse + scan id.
- **Stats cards row**: Total Keys, Active / At Risk, Revoked / Safe, Categories.
- Compact scan configuration (keyword, pattern, max results/pass, GitHub token).
- State restore on mount (re-fetches stats/findings, re-attaches EventSource if a scan is still running server-side).

### 6. `src/components/github/github-scan-results.tsx` — rich result cards (new)
- Search bar ("Search by vendor or key type…") + **filter dropdowns: All Severities / All Statuses / All Categories**.
- **Styled cards, not a table**: category icon (Database/KeyRound/Lock/Ticket/FileKey/User/Webhook/Bitcoin),
  key-type label + info tooltip (category/vendor/type/validation), severity badge, status badge
  (Active green / Revoked red / Unknown gray), key name, masked value, repo (link) — file path, timestamp,
  source badge ("GitHub"). Critical findings get a red-tinted card border.

### 7. `src/app/page.tsx` — dashboard
- 4th stats card **"GitHub Keys Found"** (value from live-scan stats; trend shows active/repos/live status,
  falls back to "Run a GitHub live scan").

### 8. `src/lib/types.ts`
- `GitHubFinding` extended (keyName, maskedValue, category, vendor, ai_validated, status, created_at, source);
  added `KeyCategory`, `KeyStatus`, `GitHubScanStats`.

## Verification

- `npx tsc --noEmit` — 0 errors. `npm run build` — success, all 24 routes/pages compile (incl. new
  `/api/github-scan/stats`, `/api/github-scan/stream`).
- **Pattern pipeline test** (`scripts/verify-github-patterns.ts`, mocked GitHub API, `npx tsx`): 10 queries
  (Telegram, Groq, JWT, Email, Bitcoin, Z.AI, MongoDB, generic token, login creds, OpenAI) — ALL PASS, including
  classification, category, vendor, risk, masking (`123456***VbNm`, `dbpa***`, `L1xY2z***NnMm`), and live
  validation (Telegram → active via getMe, OpenAI → revoked via 401).
- **Results UI test** (`scripts/verify-results-ui.tsx`, react-dom/server render): 16 checks — ALL PASS
  (icon row, badges, masked value, repo/file, timestamp, source badge, filters, empty state).
- **Live lifecycle over HTTP** (fresh `next start` on :3001): start → `live:true`; SSE delivered `stats` +
  `complete` events; stop → `stopped:true`; stats endpoint reflects counters (patterns_used=5 after one pass);
  clear-after-complete works (regression fixed).
- **Browser walkthrough** (Playwright): github-scan page renders full UI (counters bar, cards, config, filters);
  Start Live Scan → "Live scan running" pulse + new scanId; Stop Scan → returns to idle with persisted counters.
  Dashboard renders the 4th GitHub Keys Found card. Only console noise: pre-existing favicon 404.

## Notes / caveats

- **GitHub code-search API now requires authentication** (401 without a token). The scanner needs a real
  `github_token` (Settings → GitHub token) to return results; unauthenticated runs complete with 0 findings.
  The stored token is a placeholder (`ghp_test123456` — invalid).
- Live-scan stats are **in-memory** (per server process); the dashboard shows the current process's stats.
- Your running server on port **3000** (`next start`, PID from before this work) still serves the old build —
  **restart it** to pick up the upgrade.
- New untracked files: `scripts/verify-github-patterns.ts`, `scripts/verify-results-ui.tsx` (regression tests, run via `npx tsx`).

## Files changed
- `src/lib/github-scanner/github-search.ts` (rewritten)
- `src/lib/github-scanner/github-env-scraper.ts` (validateKeyType added)
- `src/lib/scanner/stream-manager.ts` (emitEvent + listener cleanup)
- `src/lib/types.ts` (GitHubFinding enrichment, KeyCategory, KeyStatus, GitHubScanStats)
- `src/app/api/github-scan/route.ts` (live/once/stop/clear modes, GET)
- `src/app/api/github-scan/stream/route.ts` (new — SSE)
- `src/app/api/github-scan/stats/route.ts` (new — dashboard stats)
- `src/app/github-scan/page.tsx` (redesigned)
- `src/components/github/github-scan-results.tsx` (new — result cards)
- `src/app/page.tsx` (dashboard GitHub stats card)
