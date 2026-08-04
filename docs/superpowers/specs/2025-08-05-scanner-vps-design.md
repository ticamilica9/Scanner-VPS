# Scanner VPS — Design Spec

**Date:** 2025-08-05
**Status:** Draft — pending user review
**Stack:** Next.js 16 + React 19 + shadcn/ui + Tailwind CSS 4 + SQLite

---

## 1. Overview

Scanner VPS is a local web-based tool for network discovery, port scanning, service detection, credential auditing, and internet-wide IP discovery. It combines nmap/masscan with a clean dashboard UI, live progress streaming (SSE), and risk reporting.

### Core Capabilities

1. **Single Target Scan** — Scan one IP/domain with nmap, configurable port range
2. **Batch Scan** — Scan multiple targets or IP ranges
3. **Internet Discovery** — Generate random public IPs from known VPS provider ranges, scan in controlled batches
4. **Credential Audit** — Test weak/default credentials against discovered services (SSH, DBs, Redis, FTP, HTTP)
5. **Risk Report** — Auto-classify security risks with severity levels
6. **History & Export** — All scans saved to SQLite, exportable as JSON/CSV
7. **Live Progress** — SSE streaming of scan output in real-time

---

## 2. Architecture

```
┌─────────────────────────────────────────────────┐
│                    Next.js App                    │
│                                                   │
│  ┌──────────┐  ┌──────────┐  ┌────────────────┐ │
│  │  Scan UI  │  │ Discover │  │  History/Export │ │
│  │  (Form +  │  │   Page   │  │     Pages       │ │
│  │  Results) │  │          │  │                │ │
│  └────┬─────┘  └────┬─────┘  └───────┬────────┘ │
│       │              │                │           │
│  ┌────▼──────────────▼────────────────▼────────┐ │
│  │              API Routes (Route Handlers)     │ │
│  │  POST /api/scan   GET /api/scan/stream/[id] │ │
│  │  POST /api/scan/batch                       │ │
│  │  POST /api/discover   GET /api/discover/stream│ │
│  │  POST /api/credential-check                  │ │
│  │  GET  /api/history   GET /api/export/[fmt]   │ │
│  └────┬────────────────────────────────────────┘ │
│       │                                           │
│  ┌────▼────────────────────────────────────────┐ │
│  │              Core Library (lib/)             │ │
│  │  scanner/       discovery/    credential/    │ │
│  │  ├─ nmap.ts     ├─ ip-gen.ts  ├─ ssh.ts     │ │
│  │  ├─ masscan.ts  ├─ throttler  ├─ dbs.ts     │ │
│  │  └─ stream.ts   └─ classifier └─ redis.ts   │ │
│  │                                              │ │
│  │  risk-analyzer.ts    geoip.ts    export.ts   │ │
│  └────┬────────────────────────────────────────┘ │
│       │                                           │
│  ┌────▼─────────┐    ┌──────────────────────┐    │
│  │   SQLite DB   │    │  child_process.spawn  │    │
│  │  (scans,      │    │  (nmap, masscan)      │    │
│  │   discoveries)│    │                       │    │
│  └──────────────┘    └──────────────────────┘    │
└─────────────────────────────────────────────────┘
```

### Data Flow (Single Scan)

```
User submits form → POST /api/scan creates DB record
  → spawn('nmap', args)
  → stdout lines emitted via StreamManager (EventEmitter)
  → GET /api/scan/stream/[id] subscribes, sends SSE to client
  → on close: parse output, save ports/OS to DB, run risk analyzer, run credential check
  → SSE sends "complete" event with summary
```

### StreamManager (SSE)

A singleton EventEmitter that routes nmap stdout lines to the correct SSE connection by scan ID.

```typescript
// stream-manager.ts
class StreamManager extends EventEmitter {
  emitLine(scanId: string, line: string) { ... }
  getStream(scanId: string): ReadableStream { ... }
}
```

---

## 3. Database Schema (SQLite)

```sql
CREATE TABLE scans (
  id          TEXT PRIMARY KEY,
  target      TEXT NOT NULL,
  port_range  TEXT DEFAULT '1-1000',
  scan_type   TEXT DEFAULT 'single',   -- single, batch, discovery
  batch_id    TEXT,
  status      TEXT DEFAULT 'running',  -- running, done, error
  ports_json  TEXT,                    -- [{port, state, service, version}]
  os_detection TEXT,
  duration_ms INTEGER,
  raw_output  TEXT,
  risks_json  TEXT,                    -- [{port, level, message}]
  cred_results_json TEXT,              -- [{service, status, credentials?, message}]
  created_at  TEXT DEFAULT (datetime('now')),
  finished_at TEXT
);

CREATE TABLE batch_scans (
  id          TEXT PRIMARY KEY,
  name        TEXT,
  targets     TEXT NOT NULL,           -- JSON array of IPs
  status      TEXT DEFAULT 'running',
  total       INTEGER DEFAULT 0,
  completed   INTEGER DEFAULT 0,
  created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE discoveries (
  id          TEXT PRIMARY KEY,
  ip          TEXT NOT NULL,
  port        INTEGER NOT NULL,
  service     TEXT,
  version     TEXT,
  title       TEXT,                    -- HTML title if HTTP
  screenshot  TEXT,                    -- base64 or path
  risks_json  TEXT,
  cred_status TEXT,                    -- secured, vulnerable, unknown
  created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);
```

---

## 4. Modules

### 4.1 Scanner (`lib/scanner/`)

#### nmap.ts
```typescript
function startNmapScan(target: string, options: {
  portRange?: string,          // '1-1000', '1-65535', 'top-100', 'top-1000'
  scanType?: 'tcp' | 'udp' | 'both',
  speed?: 'T1' | 'T2' | 'T3' | 'T4' | 'T5',
  osDetection?: boolean,
  versionDetection?: boolean,   // -sV
  scriptScan?: boolean,         // --script default
  scanId: string
}): Promise<NmapResult>
```
- Spawns `nmap` with appropriate flags
- Pipes stdout line by line to StreamManager
- Parses final output into structured `NmapResult`
- Detects: open ports, service name/version, OS guess, scan duration

#### masscan.ts
```typescript
function startMasscan(targets: string[], options: {
  ports: string,                // '22,80,443,3306,6379,27017,8080,8443'
  rate: number,                 // packets/sec, default 1000
  scanId: string
}): Promise<MasscanResult>
```
- Used for discovery mode on wide IP ranges
- Much faster than nmap for port-only detection

### 4.2 Discovery (`lib/discovery/`)

#### ip-generator.ts
```typescript
function generateRandomIPs(count: number, options?: {
  provider?: 'all' | 'aws' | 'gcp' | 'azure' | 'do' | 'hetzner' | 'ovh',
  excludePrivate?: boolean       // default true
}): string[]

function getProviderRanges(provider: string): string[]
```
- Generates random public IPs from predefined provider CIDR ranges
- Excludes private/loopback/multicast ranges
- Can target specific providers

#### throttler.ts
```typescript
class Throttler {
  constructor(maxPerSecond: number, maxConcurrent: number)
  async add<T>(fn: () => Promise<T>): Promise<T>
  getStats(): { queued, running, completed, rate }
}
```
- Controls scan rate to avoid overwhelming targets
- Configurable concurrency and requests/second

#### classifier.ts
```typescript
function classifyTarget(ip: string, ports: DiscoveredPort[]): ClassifiedTarget
```
- Auto-categorizes discovered hosts:
  - `web_server` — port 80/443 open with HTTP response
  - `database` — 3306/5432/27017/6379 open
  - `ssh_only` — only port 22
  - `admin_panel` — cPanel, Plesk, phpMyAdmin, Webmin detected
  - `iot_device` — common IoT signatures
  - `unknown` — no clear classification

### 4.3 Credential Check (`lib/credential-check/`)

#### Built-in Dictionary (~50 entries)
```
root:root, root:toor, root:admin, root:password, root:123456, root:changeme
admin:admin, admin:password, admin:12345678, admin:administrator, admin:changeme
guest:guest, test:test, user:user, user:password, user:123456
postgres:postgres, pi:raspberry, ubuntu:ubuntu, debian:temppwd
mysql:mysql, oracle:oracle, admin:admin123
```

#### ssh.ts
```typescript
function checkSSH(ip: string, port: number, wordlist: string[]): Promise<CredResult>
```
- Uses `ssh2` npm package
- Tries each credential pair with timeout
- Returns first successful login or `null` if secured

#### databases.ts
```typescript
function checkMySQL(ip: string, port: number, wordlist: string[]): Promise<CredResult>
function checkPostgres(ip: string, port: number, wordlist: string[]): Promise<CredResult>
```
- Direct TCP connection with auth attempt
- Tests common usernames with various passwords

#### redis.ts
```typescript
function checkRedis(ip: string, port: number): Promise<CredResult>
```
- Connects and sends `PING` / `INFO` without AUTH
- If it succeeds → vulnerable (no password set)

#### ftp.ts
```typescript
function checkFTP(ip: string, port: number): Promise<CredResult>
```
- Tests anonymous login
- Tests common credentials via `basic-ftp` npm

#### http-basic.ts
```typescript
function checkHTTPBasic(ip: string, port: number, ssl: boolean): Promise<CredResult>
```
- Fetches common admin paths with Basic Auth dictionary
- Tests: `/admin`, `/wp-admin`, `/phpmyadmin`, `/cpanel`, `/webmin`, `/.env`

#### CredResult format
```typescript
interface CredResult {
  service: string;           // 'ssh', 'mysql', 'redis', etc.
  port: number;
  status: 'secured' | 'vulnerable' | 'error' | 'skipped';
  credentials?: { user: string; pass: string };  // only if vulnerable
  attempts: number;
  duration_ms: number;
}
```

### 4.4 Risk Analyzer (`lib/risk-analyzer.ts`)

```typescript
function analyzeRisks(ports: DiscoveredPort[], credResults?: CredResult[]): Risk[]
```

| Port | Service | Level | Criteria |
|------|---------|-------|----------|
| 22 | SSH | 🟢 Low | Always flagged — recommend key-only auth |
| 22 | SSH | 🔴 Critical | If credential check succeeded |
| 3389 | RDP | 🟡 Medium | Open to internet |
| 3306 | MySQL | 🔴 High | Exposed |
| 3306 | MySQL | 🔴 Critical | No password or weak credentials |
| 5432 | PostgreSQL | 🔴 High | Exposed |
| 6379 | Redis | 🔴 Critical | No AUTH required |
| 27017 | MongoDB | 🔴 Critical | No auth |
| 21 | FTP | 🟡 Medium | Open |
| 21 | FTP | 🔴 Critical | Anonymous login enabled |
| 23 | Telnet | 🔴 Critical | Plaintext protocol |
| 9200 | Elasticsearch | 🔴 High | Often unauthenticated |
| 11211 | Memcached | 🔴 High | No auth by default |
| 25 | SMTP | 🟡 Medium | Open relay potential |
| 161 | SNMP | 🟡 Medium | Information disclosure |

### 4.5 Export (`lib/export.ts`)

```typescript
function exportJSON(scanIds: string[]): string
function exportCSV(scanIds: string[]): string
function generateReport(scanId: string): ReportPDF
```

---

## 5. UI Pages & Components

### 5.1 Dashboard (`/`)
- Stat cards: total scans, vulnerabilities found, recent discoveries
- Quick scan form (single IP input + scan button)
- Recent scans list (last 10)
- Provider range distribution chart (if discovery used)

### 5.2 Scan Page (`/scan`)
- **Single scan form**: target input, port range select, options toggles
- **Batch scan form**: textarea for multiple IPs/IP ranges, file upload
- **Credential check toggle**: enable/disable, custom wordlist upload
- **Results panel**: live output terminal, port table, OS info, risk badges

### 5.3 Scan Detail (`/scan/[id]`)
- Full port table (port, state, service, version, risk)
- Raw nmap output (collapsible)
- Credential check results
- Export button

### 5.4 Discover Page (`/discover`)
- **Controls**: IP count, provider filter, port selection, throttle settings
- **Live stream**: cards appear as IPs are discovered (with port, service, title)
- **Auto-classification** tags on each discovered host
- **Screenshot** thumbnails for HTTP services
- **Bulk cred-check** button on filtered results

### 5.5 History (`/history`)
- Filterable table (by type, status, date range)
- Search by IP or service
- Bulk actions: delete, export, re-scan

### 5.6 Settings (`/settings`)
- Shodan API key
- Default port range
- Throttle defaults (max req/s, concurrency)
- Wordlist management
- Theme toggle

### Shared Components

| Component | Description |
|-----------|-------------|
| `PortTable` | Sortable table: port, state, service, version, risk badge |
| `RiskBadge` | Colored badge: green/yellow/red with icon |
| `ScanProgress` | Live terminal output with auto-scroll, ANSI color parsing |
| `LiveStream` | SSE-connected component showing real-time discoveries |
| `CredResultCard` | Shows credential check outcome per service |
| `TargetInput` | IP/domain input with validation |
| `ProviderSelector` | Multi-select for VPS providers |
| `StatsCard` | Dashboard stat card with icon and gradient |

---

## 6. API Routes

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/scan` | Start single scan |
| GET | `/api/scan/stream/[id]` | SSE stream for live output |
| GET | `/api/scan/[id]` | Get scan result |
| DELETE | `/api/scan/[id]` | Delete scan |
| POST | `/api/scan/batch` | Start batch scan |
| GET | `/api/scan/batch/stream/[id]` | SSE for batch progress |
| POST | `/api/discover` | Start internet discovery |
| GET | `/api/discover/stream` | SSE for live discoveries |
| POST | `/api/credential-check` | Run credential check on discovered ports |
| GET | `/api/history` | List scans (paginated, filtered) |
| GET | `/api/stats` | Dashboard statistics |
| GET | `/api/export/json` | Export as JSON |
| GET | `/api/export/csv` | Export as CSV |
| GET | `/api/settings` | Get settings |
| PUT | `/api/settings` | Update settings |

---

## 7. Implementation Notes

### Prerequisites (to install locally)
- **nmap** — `winget install nmap` or https://nmap.org/download.html
- **masscan** — optional, for discovery mode (or fallback to nmap)
- **Node.js 20+** — already installed for Smarty

### npm dependencies (new)
- `better-sqlite3` — SQLite
- `ssh2` — SSH credential testing
- `basic-ftp` — FTP testing
- `geoip-lite` — IP geolocation lookup
- `sharp` — screenshot thumbnails (optional)

### Constraints
- Nmap requires admin/sudo for certain scan types (SYN scan, OS detection). The UI will show a note when elevated privileges are needed.
- Masscan also requires admin/root. Without it, fallback to nmap connect() scan.
- Credential checking against IPs you don't own may be illegal. A disclaimer will be shown in the UI.

### Quick Start (after build)
```bash
cd "C:\Users\activ\Projects\Scanner VPS"
npm run dev
# Open http://localhost:3000
```

---

## 8. Self-Review Notes

- [x] No TBD/TODO placeholders
- [x] Architecture matches features (scan, discover, cred-check, history, export)
- [x] Scope is focused — single Next.js app, no microservices
- [x] All required dependencies listed
- [x] API surface defined
- [x] Database schema complete
- [x] UI pages and components enumerated
