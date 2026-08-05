# Review Fixes Report

Commit: `7c329ff` — "fix: credential check accuracy, network binding, batch bugs, dead code cleanup, README" (single commit, 22 files)

## Verification

- `npx tsc --noEmit` — PASS, 0 errors
- `npm run build` — PASS, 0 errors (all 22 routes compile; dead SSE routes confirmed gone from route list)

## Fix 1: Credential check accuracy

- `src/lib/credential-check/databases.ts` — `checkMySQL` and `checkPostgres` no longer fabricate `vulnerable` results or fake credentials. They keep the port-connect + protocol greeting checks and return `status: 'error'` with the exact messages from the brief ("…requires mysql2 driver…" / "…requires pg driver…"), creds field removed.
- `src/lib/credential-check/http-basic.ts` — rewritten: probes each admin path without credentials; only attempts the wordlist when the server returns `401` with a `WWW-Authenticate` header (Basic Auth actually enabled); `vulnerable` only when a wordlist credential then returns 200; auth-challenge-without-success reports `secured`; 200-with-login-form-body and all other outcomes default to `status: 'error'` with message "HTTP service detected — credential verification requires response body analysis. Not verified."
- `src/lib/types.ts` — added `message?: string` to `CredResult` so the honest messages are surfaced.
- `src/components/shared/cred-result-card.tsx` — renders `result.message` when present.

## Fix 2: Network exposure + validation

- `package.json` — `dev` and `start` scripts now bind to `127.0.0.1`.
- `src/app/api/scan/route.ts` — target validation via `TARGET_REGEX` (IP/hostname/CIDR), rejects targets starting with `-` (nmap flag injection), rejects `maxConcurrent` outside 1–10 with 400.
- `src/app/api/scan/batch/route.ts` — server-side caps: max 200 targets, `maxConcurrent` clamped to max 10; also validates/filters each target against `TARGET_REGEX`.
- `src/app/api/settings/route.ts` — GET masks `github_token` and `shodan_api_key` as `****` + last 4 chars.

## Fix 3: Batch bugs + StreamManager

- `src/app/api/scan/batch/route.ts` — replaced `completed: targets.indexOf(target) + 1` with an atomic `let counter = 0; counter++; updateBatchScan(batchId, { completed: counter })` inside the throttler callback (correct with duplicate targets and out-of-order completion).
- `src/app/scan/page.tsx` — batch progress polling changed from global `/api/history?scan_type=batch&limit=200` to `/api/history?batch_id=<batchId>` (scoped to the active batch only). Supporting changes: `listScans` in `src/lib/db.ts` gained a `batch_id` filter + new `getBatchScan()`; `/api/history` accepts `batch_id`.
- `src/lib/scanner/stream-manager.ts` — `getStream()` now returns a stream with a `cancel()` callback that removes all four per-scan listeners and clears the buffer on client disconnect (prevents listener leaks).

## Fix 4: Dead code + README

- `src/app/settings/page.tsx` — Shodan API key field removed (no consumer); GitHub token kept; added a guard so a masked token loaded from GET (`****abcd`) is never written back over the real one (user must type a new token). Throttle defaults, wordlist, AI discovery toggle, disclaimer unchanged.
- `src/app/github-scan/page.tsx` — keyword no longer required; when empty, the request sends `patterns` (not `query`), so the "Built-in patterns" select (incl. "All built-in patterns") now actually works server-side. UI copy updated ("(optional)").
- `src/app/api/github-scan/route.ts` — wired the Settings-stored GitHub token as a server-side fallback (`githubToken || getSetting('github_token')`) so the kept setting is actually consumed.
- Deleted unused SSE routes: `src/app/api/ai-discovery/stream/[id]/route.ts`, `src/app/api/github-scan/stream/[id]/route.ts`, `src/app/api/scan/batch/stream/[id]/route.ts` (grep confirmed zero EventSource consumers; active streams `/api/scan/stream/[id]` and `/api/discover/stream` untouched).
- `src/lib/geoip.ts` — not imported anywhere; kept with a comment marking it available for future use.
- `README.md` — created: what the tool does, features, prerequisites (nmap, optional masscan, Windows Npcap for `-sS`), install/run (with the 127.0.0.1 binding note), quick start, legal disclaimer.

## Notes

- `npx tsc --noEmit` initially reported stale errors from `.next/` generated validators referencing the deleted SSE routes; clearing `.next` resolved them (artifacts regenerate at build).
- `credential-check` routes still pass the wordlist into `checkMySQL`/`checkPostgres` — signatures kept unchanged even though the drivers are no longer attempted.
