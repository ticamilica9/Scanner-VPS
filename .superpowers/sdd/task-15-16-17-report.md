# Task 15+16+17 Report: All UI Pages + Polish

**Status:** Complete

## What was done

### Pages (8)

| File | Description |
|---|---|
| `src/app/page.tsx` (overwritten) | Dashboard: 3 StatsCards (Total Scans, Discoveries, Critical Risks from `/api/stats`), quick scan form (TargetInput + port range select → POST `/api/scan` → redirect to `/scan/[id]`), recent scans list (last 10 from `/api/history?limit=10`) with target, status badge, open-port count, timestamp; clickable rows; loading skeletons and empty states. |
| `src/app/scan/page.tsx` | Tabs (Single / Batch). Single: `ScanForm` → POST → `ScanProgress` live SSE terminal → on complete fetch persisted record → `PortTable` + risk analysis + collapsible raw output + credential check section (auto-runs if enabled in the form). Batch: `BatchForm` → POST `/api/scan/batch` → progress bar via history polling (2.5s interval, stops at completion/60 polls). |
| `src/app/scan/[id]/page.tsx` | Scan detail: header (target, status badge, type, port range, created), 4 meta cards (duration, OS detection, open ports, critical risks), `PortTable` with `RiskBadge`s, raw nmap output in a `ScrollArea`, on-demand credential check (`CredResultCard`s), AI API discovery section (port select + HTTPS toggle → `AiApiCard`s), JSON/CSV export links, delete with confirm. Loading skeleton, 404 state, error states. |
| `src/app/discover/page.tsx` | `DiscoverControls` (IP count slider 10–500, `ProviderSelector`, ports, masscan rate, throttle) → POST `/api/discover` → SSE stream via `/api/discover/stream?scanId=` → hosts grouped by IP into `DiscoverCard` grid, live as events arrive; classification filter chips with per-class counts; complete/error/empty states. |
| `src/app/github-scan/page.tsx` | Search form (keyword, pattern select all/api-keys/env-files/credentials/private-keys, max results 10–100, optional token) → POST `/api/github-scan` → `GithubFindingsList`; loading skeleton, error card, empty state. Verified against the live GitHub API. |
| `src/app/env-crawl/page.tsx` | Target + port + HTTPS toggle → POST `/api/env-crawl`; findings grouped by type (env-files, config-files, git-exposure, directory-listing, log-files, backups) with summary badges (findings/critical/keys); each finding is an expandable `EnvFileViewer`. |
| `src/app/history/page.tsx` | Filter bar (search by IP/domain client-side, status, scan type via API, date range client-side), table (checkbox, target, type, status, ports, critical risks, duration, created, view/export/delete actions), select-all, bulk delete (parallel DELETEs), bulk JSON/CSV export links, load-more pagination, empty state. |
| `src/app/settings/page.tsx` | Five cards: API keys (Shodan + GitHub, per-field save), scan defaults (port range select, throttle max/s, max concurrent — one save), AI discovery toggle (saves on change), credential wordlist textarea, legal disclaimer acknowledgment (persisted to localStorage). All values load from GET `/api/settings` and save via PUT. |

### Components (11 + 1)

- `src/components/scan/scan-form.tsx` — target, port range (top-100/top-1000/1-1000/1-65535/custom), speed T1–T5, scan type TCP/UDP/both, OS/version/script toggles, credential-check toggle with custom wordlist textarea (persisted to settings so the credential-check API can use it).
- `src/components/scan/batch-form.tsx` — targets textarea + .txt/.csv file upload, port range, max concurrent; dedupes and caps at 200 targets.
- `src/components/scan/scan-progress.tsx` — `useScanStream` SSE hook (EventSource): terminal-style live output with syntax-ish coloring (warn/error/open lines), progress bar (indeterminate while running, % from progress events), auto-scroll, complete/error handling, line counter.
- `src/components/scan/port-table.tsx` — sortable (port/state/service/risk) ports table, summary badges (open/total/critical), per-port highest-risk `RiskBadge`, empty state.
- `src/components/discover/discover-controls.tsx` — IP count slider, provider multi-select, ports input, masscan rate, throttle; validated submit.
- `src/components/discover/discover-card.tsx` — host card: IP, classification badge, tags, port chips, known-port risk badges (redis/mongo/ollama → critical etc.).
- `src/components/ai/ai-api-card.tsx` — AI endpoint card: service, type badge, unprotected/protected status, risk, endpoint (mono), model chips, "exposes keys" flag.
- `src/components/github/github-findings-list.tsx` — findings table with expandable rows (full match in mono block), repo links, summary badges, empty state.
- `src/components/env/env-file-viewer.tsx` — expandable finding card: URL, type badge, risk badge, key count, size; content in `ScrollArea` with secret values masked (`KEY = abcd…xyz`); extracted keys as `ValidatedKeyBadge`s.
- `src/components/shared/cred-result-card.tsx` — credential check result: service:port, vulnerable/secured/error/skipped badge, found credentials in red mono chip, attempts + duration.
- `src/components/shared/validated-key-badge.tsx` — masked key + service + validation-state badge (validated / unvalidated / pending variant).
- `src/components/shared/scan-status-badge.tsx` (extra) — running/done/error badge with spinner/check/x icons, used by dashboard, history and scan detail.

### Polish

- `.gitignore` — added `data/` (local SQLite DB).
- `src/lib/utils.ts` — added `formatDuration(ms)` and `formatDate(iso)` helpers.
- `src/lib/scanner/stream-manager.ts` — **fixed an SSE race**: events emitted before a client connects (e.g. a scan that fails instantly because nmap isn't installed) were dropped, leaving the UI stuck on "Scanning…". The manager now buffers events per scanId (capped at 5000) and replays them when a stream connects; buffers are cleared on complete/error.

## Verification

- `npx tsc --noEmit` — **zero errors**.
- `npm run build` — **zero errors**, all routes compile (`/` static; `/scan/[id]` dynamic).
- Live smoke test against `npm start` with Playwright, all flows exercised end-to-end:
  - Dashboard renders stats/quick-scan/empty state; scan started from the page.
  - Scan page: form → live terminal → graceful failure path shown when nmap is absent (`spawn nmap ENOENT` surfaced in terminal and in the persisted record), error record rendered on the results card and in History.
  - Batch: 2 targets queued, progress poller reached 100% (2/2).
  - Detail page: meta cards, empty ports state, "Scan reported an error" hint, cred-check disabled button, AI discovery port select + probe.
  - Discover: ran against real IP generation; completed gracefully with 0 hosts (no masscan) and correct empty state.
  - GitHub scan: real unauthenticated API search executed; empty-results state rendered.
  - Env crawl: served a test site with an exposed `.env`; crawler found it, flagged critical, extracted 1 key, and the viewer masked secret values (`OPENAI_API_KEY = sk-p…234`) — full end-to-end pass.
  - Settings: wordlist saved via PUT and confirmed persisted in SQLite.
- Test data cleaned up; test servers stopped.

## Notes / deviations

- The project's shadcn/ui uses **Base UI** primitives: `Button` has no `asChild` (link-styled buttons use exported `buttonVariants()` + `cn()`), and `Select`'s `onValueChange` yields `string | null` (all handlers coerce with `?? default`).
- The batch SSE endpoint (`/api/scan/batch/stream/[id]`) never receives events because per-scan output is keyed by individual scan IDs, so the batch tab uses history polling for progress instead.
- The credential-check API reads its wordlist from settings, so the scan form's wordlist textarea saves to `wordlist_custom` on scan start.
- nmap/masscan are not installed on this host; graceful failure paths were verified. With nmap installed, the same SSE path streams real output.

## Commit

`d092911` — "feat: add all UI pages and shared components with polish" (46 files, +5704)
