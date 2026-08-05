# Tasks 12+13: All API Routes

## Goal
Create all API route handlers for the Scanner VPS app. These connect the UI to the library modules.

## Context
- Working dir: C:\Users\activ\Projects\Scanner VPS
- All lib modules are complete: db.ts, scanner/, discovery/, credential-check/, ai-discovery/, github-scanner/, env-crawler/, risk-analyzer.ts, geoip.ts
- Types: all in src/lib/types.ts
- New Next.js 16 App Router: route handlers use `export async function GET/POST(request: NextRequest, { params }: { params: Promise<{ id: string }> })` pattern

## API Routes to Create

### 1. Scan routes
- `src/app/api/scan/route.ts` — POST: receives {target, portRange, scanType, ...}, calls createScan + startNmapScan, returns {id, status}
- `src/app/api/scan/stream/[id]/route.ts` — GET: returns SSE stream from streamManager.getStream(id)
- `src/app/api/scan/[id]/route.ts` — GET: return scan by id; DELETE: delete scan
- `src/app/api/scan/batch/route.ts` — POST: receives {targets[], name, portRange}, creates batch, throttled scan of all
- `src/app/api/scan/batch/stream/[id]/route.ts` — GET: SSE for batch progress

### 2. Discovery routes
- `src/app/api/discover/route.ts` — POST: {count, provider, ports, rate}, generates IPs, runs masscan, streams discoveries
- `src/app/api/discover/stream/route.ts` — GET: SSE stream for discovery results

### 3. Credential check
- `src/app/api/credential-check/route.ts` — POST: {ip, ports[{port, service}]}, runs appropriate checkers, returns results

### 4. AI Discovery
- `src/app/api/ai-discovery/route.ts` — POST: {ip, port, ssl}, calls scanForAIAPIs, returns results
- `src/app/api/ai-discovery/stream/[id]/route.ts` — GET: SSE stream

### 5. GitHub Scan
- `src/app/api/github-scan/route.ts` — POST: {query?, patterns?, maxResults?, githubToken?}, calls searchGitHub
- `src/app/api/github-scan/stream/[id]/route.ts` — GET: SSE stream

### 6. Env Crawl
- `src/app/api/env-crawl/route.ts` — POST: {ip, port, ssl}, calls crawlForEnvFiles, returns findings

### 7. History, Stats, Settings, Export
- `src/app/api/history/route.ts` — GET: list scans with query params for filtering
- `src/app/api/stats/route.ts` — GET: returns dashboard stats
- `src/app/api/settings/route.ts` — GET/PUT: get/set settings
- `src/app/api/export/json/route.ts` — GET: export scans as JSON
- `src/app/api/export/csv/route.ts` — GET: export scans as CSV

## Code Reference

Read from: `docs/superpowers/plans/2025-08-05-scanner-vps-plan.md`

### Exact code provided in plan
Search for these sections in the plan for the COMPLETE code to copy:

- Task 12 Step 1: `POST /api/scan` route (`## Step 1: Write \`src/app/api/scan/route.ts\``)
- Task 12 Step 2: SSE stream route (`## Step 2: Write \`src/app/api/scan/stream/[id]/route.ts\``)
- Task 12 Step 3: GET/DELETE scan (`## Step 3: Write \`src/app/api/scan/[id]/route.ts\``)
- Task 12 Step 4: Batch scan POST (`## Step 4: Write \`src/app/api/scan/batch/route.ts\``)
- Task 13 Step 1: Discover route (`## Step 1: Write \`src/app/api/discover/route.ts\``)
- Task 13 Step 2: Discover stream (`## Step 2: Write \`src/app/api/discover/stream/route.ts\``)
- Task 13 Step 3: Credential check route (`## Step 3: Write \`src/app/api/credential-check/route.ts\``)

### Routes to implement from spec (plan has pattern, no full code)
For these routes, follow the same pattern as the scan routes above — parse body, call lib, return JSON:

- `src/app/api/ai-discovery/route.ts` — body: {ip, port, ssl}, calls `scanForAIAPIs(ip, port, ssl)` from lib/ai-discovery/ai-scanner
- `src/app/api/ai-discovery/stream/[id]/route.ts` — same SSE pattern as scan/stream
- `src/app/api/github-scan/route.ts` — body: {query, patterns, maxResults, githubToken}, calls `searchGitHub(options)` from lib/github-scanner/github-search
- `src/app/api/github-scan/stream/[id]/route.ts` — same SSE pattern
- `src/app/api/env-crawl/route.ts` — body: {ip, port, ssl}, calls `crawlForEnvFiles(ip, port, ssl)` from lib/env-crawler/env-crawler
- `src/app/api/history/route.ts` — GET: reads searchParams for limit/offset/status, calls `listScans(opts)`
- `src/app/api/stats/route.ts` — GET: calls `getStats()`, returns JSON
- `src/app/api/settings/route.ts` — GET: reads all settings from db; PUT: body {key, value}, calls `setSetting(key, value)`
- `src/app/api/export/json/route.ts` — GET: reads searchParams ids, calls exportJSON, returns JSON with download headers
- `src/app/api/export/csv/route.ts` — GET: reads searchParams ids, calls exportCSV, returns CSV with download headers

## Steps

### 1. Create directory structure
```powershell
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\scan\stream\[id]"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\scan\batch\stream\[id]"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\scan\[id]"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\discover\stream"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\credential-check"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\ai-discovery\stream\[id]"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\github-scan\stream\[id]"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\env-crawl"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\history"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\stats"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\settings"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\export\json"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\app\api\export\csv"
```

### 2. Write all route files
Copy exact code where provided in plan. Implement the remaining routes following the same pattern.

### 3. Verify TypeScript
```powershell
cd "C:\Users\activ\Projects\Scanner VPS"
npx tsc --noEmit
```

### 4. Verify build
```powershell
npm run build
```

### 5. Commit
```bash
cd "/c/Users/activ/Projects/Scanner VPS"
git add src/app/api/
git commit -m "feat: add all API routes (scan, discover, cred-check, AI, GitHub, env, history, stats, settings, export)"
```
