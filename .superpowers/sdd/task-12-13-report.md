# Task 12+13 Report: All API Routes

## Status: COMPLETE

## What was done

### 18 route files created in `src/app/api/`
- `scan/route.ts` — POST start single scan (exact code from plan)
- `scan/stream/[id]/route.ts` — GET SSE stream (exact code from plan)
- `scan/[id]/route.ts` — GET scan / DELETE scan (exact code from plan)
- `scan/batch/route.ts` — POST throttled batch scan (exact code from plan)
- `scan/batch/stream/[id]/route.ts` — GET SSE batch stream (exact code from plan)
- `discover/route.ts` — POST internet discovery (exact code from plan)
- `discover/stream/route.ts` — GET SSE discovery stream (exact code from plan)
- `credential-check/route.ts` — POST credential checks (exact code from plan)
- `ai-discovery/route.ts` — POST probes 16 AI services, returns `{ scanId, results }`
- `ai-discovery/stream/[id]/route.ts` — GET SSE (same pattern as scan/stream)
- `github-scan/route.ts` — POST GitHub code search, returns `{ scanId, findings }`
- `github-scan/stream/[id]/route.ts` — GET SSE (same pattern)
- `env-crawl/route.ts` — POST env file crawl, returns `{ findings }`
- `history/route.ts` — GET scans with `limit`/`offset`/`status`/`scan_type` filters
- `stats/route.ts` — GET dashboard stats
- `settings/route.ts` — GET all settings (7 keys from AppSettings), PUT `{ key, value }`
- `export/json/route.ts` — GET JSON export with download headers
- `export/csv/route.ts` — GET CSV export with download headers

### Supporting file
- `src/lib/export.ts` — `exportJSON()` / `exportCSV()` (exact code from plan Task 17 Step 1; needed by export routes)

### Two fixes required for the routes to build/work (both committed with the routes)

1. **`next.config.ts`** — `serverExternalPackages: ['ssh2', 'better-sqlite3', 'geoip-lite']`
   - Turbopack failed to bundle ssh2's native crypto binding (`non-ecmascript placeable asset` error at build).
   - Marking these native/binary packages as server externals fixes the build.

2. **`src/lib/scanner/stream-manager.ts`** — enqueue initial `: connected\n\n` SSE comment in `getStream()`.
   - Next.js 16 holds the route-handler response until the first body chunk is available; a stream that never emits produces no headers and hangs the connection.
   - The comment forces an immediate header flush (EventSource ignores SSE comments). Verified: headers now return instantly and events flow.

## Verification

- `npx tsc --noEmit` — 0 errors (run before and after all changes)
- `npm run build` — passes; all 18 routes listed as `ƒ (Dynamic)` server-rendered
- Runtime smoke test (`next start` production server):
  - GET `/api/stats` → `{"totalScans":0,...}`
  - GET `/api/history` → `{"scans":[],"total":0}`
  - GET `/api/settings` → `{}`; PUT `{key,value}` → `{"success":true}`; round-trip verified
  - GET `/api/scan/<nonexistent>` → 404 `{"error":"Not found"}`
  - All POST validation paths return 400 with proper error messages
  - POST `/api/scan` (valid) → `{"id":"...","status":"running"}`; scan row persisted to SQLite with `status:"error"` (`spawn nmap ENOENT` — nmap is not installed on this machine)
  - SSE: `curl /api/scan/stream/<id>` returns `200`, `content-type: text/event-stream`, and streams `: connected`
  - Deterministic event delivery test (ran the real `stream-manager.ts` in Node): `: connected` → `data:{"type":"line",...}` → `data:{"type":"complete",...}` → stream closes. Full chain works.

## Notes / Caveats

- **nmap and masscan are not installed** on this machine — scans fail fast with `spawn nmap ENOENT` and are persisted as `status:"error"` (route logic handles this correctly; the plan requires nmap installed on the host).
- **SSE connect race**: for scans that fail *instantly* (like missing nmap), the error event can fire before the client connects to the stream. For real scans (seconds/minutes long) the client connects in time. The DB row (pollable via GET `/api/scan/[id]`) is the fallback for status — this is inherent to the plan's design, not a regression.
- The `data/scanner.db` created during smoke testing was deleted; `.gitignore` does not cover `data/`, so note that a new DB will be created at runtime.
- `next dev` auto-generated `AGENTS.md` and `CLAUDE.md` in the repo root during testing — these are untracked and were NOT committed (not part of this task).

## Commit

`d404a1a feat: add all API routes (scan, discover, cred-check, AI, GitHub, env, history, stats, settings, export)`
