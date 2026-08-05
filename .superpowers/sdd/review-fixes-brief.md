# Review Fixes: Credential + Security + Bugs + Cleanup

## Fix 1: Credential check accuracy

### databases.ts
Change `checkMySQL` and `checkPostgres` to report honest status instead of fabricated "vulnerable":
- `checkMySQL`: Return `status: 'error'` with message "MySQL exposed — real auth check requires mysql2 driver. Port is reachable but credentials NOT verified."
- `checkPostgres`: Return `status: 'error'` with message "PostgreSQL exposed — real auth check requires pg driver. Port is reachable but credentials NOT verified."
- Remove the fabricated credentials field and the false-positive "vulnerable" return.
- Keep the port-connect check (it confirms the service is reachable).

### http-basic.ts
- Instead of treating any 200 as "vulnerable", check for `WWW-Authenticate` header in 401 responses, or inspect body for login-form indicators.
- Change default result to `status: 'error'` with message "HTTP service detected — credential verification requires response body analysis. Not verified."
- Only report `vulnerable` if server returns 401 with WWW-Authenticate header (meaning Basic Auth is actually enabled).

## Fix 2: Network exposure + validation

### package.json
Change scripts:
```json
"dev": "next dev -H 127.0.0.1",
"start": "next start -H 127.0.0.1"
```

### scan route validation
In `src/app/api/scan/route.ts`:
- Add target validation: must match IP address regex or hostname regex
- Reject targets that look like nmap flags (start with `-`)
- Add server-side maxConcurrent cap of 10

```typescript
const TARGET_REGEX = /^[a-zA-Z0-9]([a-zA-Z0-9\-\.]*[a-zA-Z0-9])?$/;
if (!TARGET_REGEX.test(target) || target.startsWith('-')) {
  return NextResponse.json({ error: 'Invalid target format' }, { status: 400 });
}
```

### Batch route
Add server-side cap on targets array (max 200) and maxConcurrent (max 10).

### Settings route
Mask sensitive values in GET response:
```typescript
if (key === 'github_token' || key === 'shodan_api_key') {
  return value ? '****' + value.slice(-4) : '';
}
```

## Fix 3: Batch bugs + StreamManager

### Batch counter
In `src/app/api/scan/batch/route.ts`:
Replace `completed: targets.indexOf(target) + 1` with an atomic counter:
```typescript
let counter = 0;
// inside the throttler callback:
counter++;
updateBatchScan(batchId, { completed: counter });
```

### Batch polling
Fix `src/app/scan/page.tsx` to poll by batchId instead of globally.

### StreamManager listener cleanup
In `src/lib/scanner/stream-manager.ts`, add a `cancel` callback to `getStream()`:
```typescript
cancel() {
  manager.removeListener(`scan:${scanId}:line`, onLine);
  manager.removeListener(`scan:${scanId}:progress`, onProgress);
  manager.removeListener(`scan:${scanId}:complete`, onComplete);
  manager.removeListener(`scan:${scanId}:error`, onError);
  // Clear buffer
  manager.clearBuffer(scanId);
}
```

## Fix 4: Dead code + README

### Dead settings
In `src/app/settings/page.tsx`:
- Remove Shodan API key field (no consumer)
- Keep GitHub token (wire it up if used by github-scan page)
- Keep throttle defaults, wordlist, AI discovery toggle, disclaimer

### GitHub pattern presets
Fix `src/app/github-scan/page.tsx` so the "Built-in patterns" select actually works:
- When pattern is selected, don't require keyword
- Pass `patterns` to the API instead of `query`
- Or add an "All built-in patterns" mode

### Dead SSE routes
Remove these unused files:
- `src/app/api/ai-discovery/stream/[id]/route.ts`
- `src/app/api/github-scan/stream/[id]/route.ts`
- `src/app/api/scan/batch/stream/[id]/route.ts`

Or keep them but note they work if needed later.

### Remove unused geoip.ts import
Check if geoip.ts is imported anywhere. If not, either remove or add a comment that it's available for future use.

### README.md
Create a README with:
- What Scanner VPS does
- Prerequisites (nmap, optional masscan, Windows Npcap for -sS)
- How to install and run
- ⚠️ Legal disclaimer
- Quick start

## Verification

```powershell
cd "C:\Users\activ\Projects\Scanner VPS"
npx tsc --noEmit
npm run build
```

Both must pass with zero errors.

## Commit

```bash
git add -A
git commit -m "fix: credential check accuracy, network binding, batch bugs, dead code cleanup, README"
```
