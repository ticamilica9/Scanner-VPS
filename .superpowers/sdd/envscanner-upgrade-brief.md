# EnvScanner-Level Upgrade for GitHub Scanner

## Goal
Upgrade the GitHub secret scanner to match EnvScanner capabilities: live scanning with real-time stats, 30+ key pattern categories, AI validation, rich results UI with filters, and dashboard stats.

## Changes Required

### 1. github-search.ts — More patterns + live stats
Add to BUILT_IN_QUERIES:
- Bitcoin private keys: `"BITCOIN_PRIVATE_KEY"`, `"L" "5" "K" "bitcoin"`
- Telegram bot tokens: `"TELEGRAM_BOT_TOKEN"`, `"bot" "AA"`
- JWT secrets: `"JWT_SECRET="`, `"jwt_secret"`
- Email credentials: `"EMAIL_PASSWORD"`, `"MAIL_PASSWORD="`, `"SMTP_PASSWORD"`
- MongoDB URIs: `"mongodb+srv://" "password"`, `"mongodb://" "password"`
- Generic tokens: `"TOKEN ="`, `"token ="`
- Login credentials: `"username" "password"`, `"USERNAME" "PASSWORD"`
- Groq API keys: `"GROQ_API_KEY"`, `"gsk_"`
- Z.AI keys: `"ZAI_API_KEY"`

Add a LiveScanManager class that:
- Tracks stats: events, files_scanned, keys_found, ai_validated, patterns_used, repos_scanned
- Emits progress via StreamManager SSE
- Supports start/stop
- Runs queries in a loop until stopped

### 2. github-env-scraper.ts — AI validation
Add `validateKeyType(key: string, service: string): Promise<{valid: boolean, status: 'active' | 'revoked' | 'unknown'}>` that:
- For OpenAI keys: makes a lightweight API call to check if key is valid
- For Telegram tokens: calls getMe endpoint
- For other keys: marks as 'unknown' (can't validate without using the key)
- Returns validation status

### 3. Scan result enrichment
After finding a match, add metadata:
- `category`: 'database_password' | 'api_key' | 'secret_key' | 'token' | 'private_key' | 'credentials' | 'webhook' | 'crypto'
- `vendor`: e.g. 'PostgreSQL', 'OpenAI', 'Telegram', 'Bitcoin'
- `ai_validated`: boolean
- `status`: 'active' | 'revoked' | 'unknown'

### 4. GitHub scan page UI — Redesign
Match the EnvScanner look:
- Top bar: Live stats counters (Events, Files, Found, AI validated, Patterns, Repos)
- Start/Stop Scan button + Delete All button
- Stats cards row: Total Keys, Active/At Risk, Revoked/Safe, Categories
- Search bar: "Search by vendor or key type..."
- Filter chips/dropdowns: All Severities, All Statuses, All Categories
- Results list (NOT a table — cards/list items):
  ```
  ┌──────────────────────────────────────────────────────────┐
  │ 🔴 Database Password ⓘ  CRITICAL  Unknown               │
  │ DB_PASSWORD                                              │
  │ POSTGR***pass                                            │
  │ Raviranjan010/propel — docker-compose.yml                │
  │ 8/5/2026, 2:51:08 AM                          GitHub    │
  └──────────────────────────────────────────────────────────┘
  ```
- Each result shows: icon, key type, info tooltip, severity badge, status badge, masked value, repo/file path, timestamp, source badge
- Keys with masked values (show first 6 + last 4 chars)

### 5. API route — Live scan SSE
Update `src/app/api/github-scan/route.ts` to support:
- `mode: 'live'` — continuous scanning with SSE streaming
- Each found key is streamed as an SSE event immediately
- Stats are streamed periodically
- `mode: 'once'` — one-time scan (current behavior)

### 6. Dashboard — GitHub stats
Add a 4th stats card or section showing GitHub scan stats from the live mode

## Implementation Priority
1. github-search.ts + github-env-scraper.ts (backend)
2. API route updates  
3. UI redesign (github-scan/page.tsx + components)
4. Dashboard stats

## Verification
```powershell
npx tsc --noEmit && npm run build
```
Must pass with zero errors.
