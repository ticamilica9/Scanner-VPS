# Tasks 15+16+17: All UI Pages + Polish

## Goal
Create all remaining pages and make the project production-ready.

## Context
- All API routes are live (18 routes under src/app/api/)
- All library modules complete
- Shared components available: RiskBadge, TargetInput, StatsCard, ProviderSelector
- shadcn/ui components: button, input, select, textarea, badge, card, table, dialog, tabs, separator, scroll-area, tooltip, sonner, switch
- Lucide icons available
- src/lib/utils.ts has cn()

## Pages to Create

### 1. Dashboard (`src/app/page.tsx`) — overwrite existing
- 3 StatsCards at top: Total Scans, Discoveries, Critical Risks (fetch from /api/stats)
- Quick scan form: TargetInput + port range select + "Scan" button → POST /api/scan → navigate to /scan/[id]
- Recent scans list (last 10, fetch from /api/history?limit=10)
- Each scan row: target, status badge, port count, timestamp, clickable → /scan/[id]

### 2. Scan Page (`src/app/scan/page.tsx`)
- Single scan form: target input, port range (select: top-100 / top-1000 / 1-1000 / 1-65535 / custom), speed (T1-T5), toggles for OS detection, version detection, script scan
- Credential check toggle with wordlist textarea
- On submit: POST /api/scan → get scanId → connect SSE /api/scan/stream/[id] → show live output
- ScanProgress component (terminal-like output with auto-scroll)
- When complete: show PortTable (sortable, with risk badges)
- Batch scan tab: textarea for targets + file upload

### 3. Scan Detail (`src/app/scan/[id]/page.tsx`)
- Fetch /api/scan/[id] for scan data
- Display: target, port range, status, duration, OS detection
- Ports table with RiskBadge for each
- Raw nmap output (collapsible scroll-area)
- Credential check results (CredResultCard)
- Export button (download JSON/CSV)

### 4. Discover Page (`src/app/discover/page.tsx`)
- Controls: IP count slider (10-500), provider selector, port selection, throttle rate
- "Start Discovery" button → POST /api/discover → connect SSE stream
- Live cards appearing as hosts discovered
- Each card: IP, open ports, classification tag, risk badges
- Filter by classification

### 5. GitHub Scan Page (`src/app/github-scan/page.tsx`)
- Search form: keyword input, pattern select (all/api-keys/env-files/credentials/private-keys), max results, GitHub token input
- Results table: repo, file, line, match (truncated), type, risk badge
- Expandable rows to see full match

### 6. Env Crawl Page (`src/app/env-crawl/page.tsx`)
- Target input + port + SSL toggle
- "Crawl" button → POST /api/env-crawl → shows results
- Results grouped by type: env-files, config-files, git-exposure, directory-listing, log-files
- Each finding: URL, type badge, risk badge, extracted keys count
- Expandable to see file content and extracted keys

### 7. History Page (`src/app/history/page.tsx`)
- Fetch /api/history with filters
- Filter bar: status, scan type, date range
- Table: target, type, status, ports count, risks, date, actions (view, delete, export)
- Search by IP
- Select all / bulk delete / bulk export

### 8. Settings Page (`src/app/settings/page.tsx`)
- Form fields: Shodan API key, GitHub token, default port range, throttle max/s, max concurrent, AI discovery toggle
- Wordlist management: textarea for custom wordlist
- Save button → PUT /api/settings for each field
- Theme toggle (already handled by next-themes)
- Disclaimer acknowledgment checkbox

## Component Files to Create

- `src/components/scan/scan-form.tsx` — single target scan form
- `src/components/scan/batch-form.tsx` — batch scan form  
- `src/components/scan/scan-progress.tsx` — live terminal output (SSE EventSource)
- `src/components/scan/port-table.tsx` — sortable ports table with risk badges
- `src/components/discover/discover-controls.tsx` — discovery config
- `src/components/discover/discover-card.tsx` — discovered host card
- `src/components/ai/ai-api-card.tsx` — AI API endpoint result card
- `src/components/github/github-findings-list.tsx` — GitHub findings table
- `src/components/env/env-file-viewer.tsx` — env file content viewer
- `src/components/shared/cred-result-card.tsx` — credential check result
- `src/components/shared/validated-key-badge.tsx` — validated API key badge

## SSE Pattern for Live Progress

```tsx
"use client";
import { useState, useEffect } from "react";

// Hook for SSE stream
function useScanStream(scanId: string | null) {
  const [lines, setLines] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  useEffect(() => {
    if (!scanId) return;
    const es = new EventSource(`/api/scan/stream/${scanId}`);
    es.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'line') setLines(prev => [...prev, data.data]);
      if (data.type === 'progress') { /* update progress bar */ }
      if (data.type === 'complete') { setSummary(data.data); setDone(true); es.close(); }
      if (data.type === 'error') { setDone(true); es.close(); }
    };
    es.onerror = () => { es.close(); setDone(true); };
    return () => es.close();
  }, [scanId]);

  return { lines, done, summary };
}
```

## Polish Tasks

1. Add `data/` to .gitignore
2. Run `npm run build` — must pass with zero errors
3. Verify all pages render (at minimum, no build errors on any route)

## Steps

1. Create all component files
2. Create/update all page files
3. Run `npx tsc --noEmit` → fix all errors
4. Run `npm run build` → fix all errors
5. Commit everything

Report: C:\Users\activ\Projects\Scanner VPS\.superpowers\sdd\task-15-16-17-report.md
