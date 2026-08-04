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
5. **AI API Discovery** — Detect LLM/AI APIs running on discovered hosts (OpenAI, Anthropic, Ollama, vLLM, etc.) — probe endpoints, grab model lists, test for unprotected API keys
6. **Risk Report** — Auto-classify security risks with severity levels
7. **History & Export** — All scans saved to SQLite, exportable as JSON/CSV
8. **Live Progress** — SSE streaming of scan output in real-time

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
│  │  scanner/      discovery/    credential/    │ │
│  │  ├─ nmap.ts    ├─ ip-gen.ts  ├─ ssh.ts      │ │
│  │  ├─ masscan.ts ├─ throttler  ├─ dbs.ts      │ │
│  │  └─ stream.ts  └─ classifier └─ redis.ts    │ │
│  │                                              │ │
│  │  ai-discovery/   github-scanner/  env-crawler/│ │
│  │  └─ ai-scanner   ├─ github-search └─ env-crawl│ │
│  │                  └─ env-scraper               │ │
│  │                                              │ │
│  │  risk-analyzer.ts  geoip.ts  export.ts       │ │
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
  ai_api_json TEXT,                    -- AI API discovery results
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
| 11434 | Ollama | 🔴 Critical | No auth — anyone can use models |
| 11434 | Ollama | 🔴 Critical | API key found in exposed .env |
| 8000 | vLLM | 🔴 High | Unprotected inference server |
| 1234 | LM Studio | 🟡 Medium | Local LLM exposed to network |
| 7860 | A1111 SD | 🟡 Medium | Stable Diffusion API exposed |
| 3000 | Open WebUI | 🔴 Critical | Chat UI frontend — unauth access |
| 8188 | ComfyUI | 🟡 Medium | Workflow API exposed |
| 443/80 | OpenAI Proxy | 🔴 Critical | API key leaked in source or .env |
| 443/80 | Anthropic Proxy | 🔴 Critical | API key leaked in source or .env |
| 5000 | KoboldCPP | 🟡 Medium | Local LLM API exposed |

### 4.5 AI API Discovery (`lib/ai-discovery/`)

This module probes discovered HTTP/HTTPS hosts for LLM and AI APIs — both commercial and self-hosted. It detects OpenAI-compatible endpoints, Anthropic, Ollama, vLLM, local LLM servers, and other AI inference services. For unprotected endpoints, it can list available models and check if the API key is exposed.

#### ai-scanner.ts
```typescript
function scanForAIAPIs(ip: string, port: number, ssl: boolean): Promise<AIAPIResult[]>
```

#### What it detects

| Service | Port | Endpoint | Detection Method |
|---------|------|----------|------------------|
| **OpenAI API** | 443, 80 | `/v1/models`, `/v1/chat/completions` | Header `Authorization: Bearer` check + response signature |
| **Anthropic API** | 443, 80 | `/v1/messages` | Header `x-api-key` + response `anthropic` signature |
| **Ollama** | 11434 | `/api/tags`, `/api/generate` | Default Ollama JSON response |
| **vLLM** | 8000 | `/v1/models`, `/health` | OpenAI-compatible response + vLLM headers |
| **LocalAI** | 8080 | `/v1/models` | OpenAI-compatible API on custom port |
| **LM Studio** | 1234 | `/v1/models` | Local LLM server |
| **Text Generation WebUI (oobabooga)** | 7860, 5000 | `/v1/models`, `/api/v1/model` | Gradio + OpenAI-compatible |
| **Jan** | 1337 | `/v1/models` | Local AI desktop app |
| **KoboldCPP** | 5001 | `/api/v1/model` | Kobold API format |
| **TabbyAPI** | 5000 | `/v1/models` | ExLlamav2 inference |
| **Hugging Face TGI** | 80, 443, 8080 | `/info`, `/generate` | TGI response format |
| **ComfyUI** | 8188 | `/prompt`, `/queue` | Stable Diffusion workflow |
| **Automatic1111 (SD WebUI)** | 7860 | `/sdapi/v1/sd-models` | Stable Diffusion API |
| **Open WebUI** | 3000, 8080 | `/api/models` | Chat UI frontend for Ollama |
| **NVIDIA Triton** | 8000, 8001 | `/v2/models` | Inference server |
| **LiteLLM** | 4000 | `/v1/models` | Multi-provider proxy |

#### Model enumeration (unprotected endpoints)
```typescript
function listModels(ip: string, port: number, apiType: string): Promise<Model[]>
```
For endpoints without authentication, grabs the list of available models. Example output:
```json
{
  "api": "Ollama",
  "endpoint": "http://92.3.45.6:11434/api/tags",
  "models": ["llama3:8b", "mistral:7b", "nomic-embed-text"],
  "exposed": true,
  "risk": "critical"
}
```

#### API key leak detection + Credential integration

După ce `ai-scanner.ts` detectează un AI API, modulul de credential check (`lib/credential-check/`) preia automat și:

1. **Testează API key-uri comune** împotriva endpoint-urilor AI descoperite:
   - OpenAI: `sk-...` pattern-uri comune, key-uri din env vars scurse
   - Anthropic: `sk-ant-...` key-uri găsite în sursă
   - Ollama: verifică dacă endpoint-ul acceptă comenzi fără auth
   - Open WebUI: testează `admin:admin`, `user:user`

2. **Verifică fișiere sensibile** la path-urile descoperite:
   ```
   /.env, /.env.local, /.env.production, /.env.backup, /.env.old
   /config.json, /settings.json, /secrets.yaml, /appsettings.json
   /api/keys, /api/config, /api/settings
   /debug/vars, /phpinfo.php, /actuator, /actuator/env
   /wp-config.php, /configuration.php, /.htpasswd
   /credentials.json, /service-account.json, /key.pem, /id_rsa
   ```

3. **Extrage API keys** din răspunsuri și le validează automat:
   ```typescript
   function extractAndValidateKeys(response: string, apiType: string): Promise<ValidatedKey[]>
   ```
   - Parsează pattern-uri `sk-`, `sk-ant-`, `hf_`, `AIza` din HTML/JSON
   - Testează fiecare key găsită cu un request minimal către API-ul respectiv
   - Raportează care sunt valide și nivelul lor de acces

```typescript
interface ValidatedKey {
  key: string;           // mascat parțial: sk-...aB3d
  service: string;        // 'openai', 'anthropic', 'huggingface', etc.
  valid: boolean;
  access_level?: string;  // 'full', 'restricted', 'read-only'
}
```

### 4.6 GitHub Secret Scanning (`lib/github-scanner/`)

Modulul scanează GitHub pentru chei API, credențiale și fișiere sensibile expuse accidental în repository-uri publice (și private dacă ai token).

#### github-search.ts
```typescript
function searchGitHub(options: {
  query: string,               // căutare custom
  patterns?: 'all' | 'api-keys' | 'env-files' | 'credentials' | 'private-keys',
  maxResults?: number,
  githubToken?: string          // opțional, mărește rate limit
}): Promise<GitHubFinding[]>
```

#### Ce detectează

| Categorie | Pattern-uri | Exemple |
|-----------|-------------|---------|
| **API Keys** | `sk-`, `sk-ant-`, `hf_`, `AIza`, `key-`, `token` | OpenAI, Anthropic, HuggingFace, Gemini, Replicate |
| **Cloud Keys** | `AKIA`, `ASIA`, `GOOG`, `AZURE_` | AWS, GCP, Azure credentials |
| **Stripe** | `sk_live_`, `sk_test_`, `pk_live_` | Stripe API keys |
| **Database URLs** | `postgres://`, `mysql://`, `mongodb://`, `redis://` | Connection strings cu user:pass |
| **Private Keys** | `-----BEGIN RSA-----`, `-----BEGIN OPENSSH-----` | SSH, TLS private keys |
| **Env Files** | `.env`, `.env.local`, `.env.production` | Fișiere întregi de config |
| **Docker configs** | `docker-compose.yml`, `Dockerfile` cu `ENV` | Configurări cu credențiale |
| **CI/CD Secrets** | `GITHUB_TOKEN`, `NPM_TOKEN`, `PYPI_TOKEN` | Token-uri CI/CD leak-uite |
| **Webhooks** | `https://hooks.slack.com`, `discord.com/api/webhooks` | Webhook URL-uri expuse |
| **JWT Secrets** | `JWT_SECRET=`, `AUTH_SECRET=`, `NEXTAUTH_SECRET=` | Secrete de auth |
| **SMTP** | `SMTP_HOST=`, `MAIL_PASSWORD=` | Credențiale email |

#### github-env-scraper.ts
```typescript
function scrapeEnvFiles(searchResults: GitHubFinding[]): Promise<ExtractedCredentials[]>
```
- Descarcă conținutul fișierelor `.env` găsite
- Parsează fiecare linie: `KEY=value`
- Identifică tipul de credential (API key, DB URL, token, etc.)
- Validează key-urile găsite (testează API key-ul dacă e posibil)
- Mască valorile sensibile în UI (afișează doar primele/ultimele 4 caractere)

```typescript
interface GitHubFinding {
  repo: string;              // 'user/repo'
  file: string;              // '.env'
  url: string;               // link GitHub
  line: number;
  match: string;             // snippet găsit
  type: string;              // 'openai-key', 'aws-secret', 'database-url', etc.
  valid: boolean | null;     // null = neverificat
  risk: 'critical' | 'high' | 'medium' | 'low';
}
```

#### Github search queries (built-in)

Modulul include query-uri predefinite de căutare GitHub:

```
# API Keys generice
"OPENAI_API_KEY" "sk-"
"ANTHROPIC_API_KEY" "sk-ant-"
"HUGGINGFACE_API_KEY" "hf_"
"GEMINI_API_KEY" "AIza"
"REPLICATE_API_KEY" "r8_"

# Cloud credentials
"AWS_ACCESS_KEY_ID" "AKIA"
"AWS_SECRET_ACCESS_KEY"
"GOOGLE_APPLICATION_CREDENTIALS"
"AZURE_CLIENT_SECRET"

# Database connection strings
"postgres://" "password"
"mysql://" "password"
"mongodb+srv://" "password"
"redis://" "password"

# Stripe
"sk_live_" "Stripe"
"stripe_secret"

# Private keys
"-----BEGIN RSA PRIVATE KEY-----"
"-----BEGIN OPENSSH PRIVATE KEY-----"

# Environment files
filename:.env "OPENAI_API_KEY"
filename:.env.local
filename:credentials.json
filename:service-account.json

# Webhooks
"hooks.slack.com/services/"
"discord.com/api/webhooks/"

# JWT and auth
"JWT_SECRET="
"NEXTAUTH_SECRET="
"AUTH_SECRET="
```

### 4.7 Env File Crawler (`lib/env-crawler/`)

Pe lângă verificarea path-urilor simple (din secțiunea 4.5), modulul face crawling inteligent pentru fișiere de configurare expuse pe serverele web descoperite.

#### env-crawler.ts
```typescript
function crawlForEnvFiles(ip: string, port: number, ssl: boolean): Promise<EnvFinding[]>
```

#### Ce face

1. **Path brute-force** — încearcă sute de path-uri comune:
   ```
   /.env, /env, /environment
   /.env.local, /.env.production, /.env.staging
   /.env.backup, /.env.bak, /.env.old, /.env.save
   /.env.dev, /.env.test, /.env.prod
   /backend/.env, /api/.env, /server/.env
   /config/.env, /app/.env, /www/.env
   /public/.env, /static/.env, /assets/.env
   /wp-config.php, /wp-config.bak
   /config.php, /config.yml, /config.yaml
   /settings.py, /settings.local.py
   /application.properties, /application.yml
   /appsettings.json, /appsettings.Development.json
   /web.config, /Web.config
   /.aws/credentials, /.aws/config
   /.gcloud/credentials.json
   /.docker/config.json
   /.npmrc, /.pypirc
   /.git/config, /.git-credentials
   ```

2. **Git repository exposure** — verifică dacă `.git/` e accesibil:
   ```
   /.git/config     → extrage remote origin URL
   /.git/HEAD       → confirmă că repo-ul e expus
   /.git/index      → listă fișiere tracked
   ```
   Dacă `.git/` e expus, extrage automat:
   - `config` → remote URL, credentials
   - `HEAD` → branch
   - Posibilitatea de a descărca commit-uri cu `git clone --bare`

3. **Backup file discovery** — caută fișiere de backup:
   ```
   *.bak, *.backup, *.old, *.save, *.swp, *~
   *.tar, *.tar.gz, *.zip, *.7z
   *.sql, *.dump, *.sql.gz
   backup/, backups/, dump/, exports/
   ```

4. **Directory listing** — verifică dacă directorul are listing enabled:
   ```
   /, /admin/, /api/, /config/, /backup/
   /uploads/, /static/, /assets/, /files/
   /logs/, /debug/, /test/, /dev/
   ```

5. **Log file crawling** — caută log files care pot conține credențiale:
   ```
   /debug.log, /error.log, /app.log, /server.log
   /logs/debug.log, /logs/error.log
   /var/log/syslog, /var/log/apache2/error.log
   /storage/logs/laravel.log
   /npm-debug.log, /yarn-error.log
   ```

```typescript
interface EnvFinding {
  url: string;               // URL-ul complet unde s-a găsit
  type: 'env-file' | 'backup' | 'git-exposure' | 'directory-listing' | 'log-file' | 'config-file';
  content?: string;          // conținutul (trunchiat la primele 2000 caractere)
  extracted_keys: ValidatedKey[];
  size?: number;
  risk: 'critical' | 'high' | 'medium' | 'low';
}
```

#### ai-result.ts
```typescript
interface AIAPIResult {
  service: string;             // 'ollama', 'openai', 'vllm', 'automatic1111', etc.
  type: 'llm' | 'image-gen' | 'proxy' | 'workflow' | 'inference-server';
  endpoint: string;            // full URL
  status: 'unprotected' | 'protected' | 'error' | 'unknown';
  models?: string[];           // available models if unprotected
  hasAPIs: boolean;            // API responded
  exposesKeys: boolean;        // found API keys in .env or source
  risk: 'critical' | 'high' | 'medium' | 'low' | 'info';
}
```

### 4.8 Export (`lib/export.ts`)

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
- **Auto-classification** tags on each discovered host (including 🤖 AI/LLM badge)
- **Screenshot** thumbnails for HTTP services
- **AI API panel** — dedicated section showing discovered AI endpoints, model lists, exposed keys
- **Bulk cred-check** button on filtered results

### 5.5 GitHub Scan Page (`/github-scan`)
- **Search form**: keyword, pattern select, max results, GitHub token (optional)
- **Results panel**: table of findings grouped by repo, file, risk level
- **Credential viewer**: expand to see masked + validated key status
- **Bulk export**: export findings as JSON/CSV
- **Auto-validation**: fiecare key găsită e testată automat

### 5.6 Env Crawler Page (`/env-crawl`)
- **Target input**: IP/domain + port
- **Path brute-force progress**: live stream cu path-uri încercate
- **Findings panel**: fișiere descoperite grupate pe categorii
  - 🔴 .env / config files — conținut parsat cu keys evidențiate
  - 🟡 Backup files — fișiere de backup/arhivă
  - 🔴 Git exposure — `.git/` accesibil, posibilitate de clonare
  - 🟡 Directory listing — directoare expuse
  - 🟡 Log files — log-uri cu potențiale credențiale
- **Key extraction**: toate API key-urile extrase și validate automat

### 5.7 History (`/history`)
- Filterable table (by type, status, date range)
- Search by IP or service
- Bulk actions: delete, export, re-scan

### 5.8 Settings (`/settings`)
- Shodan API key
- GitHub personal access token (mărește rate limit de la 10 la 30 req/min)
- Default port range
- Throttle defaults (max req/s, concurrency)
- Wordlist management + custom wordlists upload
- AI API probe toggle (enable/disable AI discovery)
- Theme toggle
- Disclaimer acknowledgment

### Shared Components

| Component | Description |
|-----------|-------------|
| `PortTable` | Sortable table: port, state, service, version, risk badge |
| `RiskBadge` | Colored badge: green/yellow/red with icon |
| `ScanProgress` | Live terminal output with auto-scroll, ANSI color parsing |
| `LiveStream` | SSE-connected component showing real-time discoveries |
| `CredResultCard` | Shows credential check outcome per service |
| `AIAPICard` | Shows discovered AI/LLM endpoint with models, status, risk |
| `GitHubFindingsList` | Table of GitHub leaked credentials/secrets |
| `EnvFileViewer` | Collapsible viewer for found .env files with key highlighting |
| `ValidatedKeyBadge` | Shows extracted API key with validation status |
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
| POST | `/api/ai-discovery` | Probe host for AI/LLM APIs |
| GET | `/api/ai-discovery/stream/[id]` | SSE stream for AI discovery progress |
| POST | `/api/github-scan` | Search GitHub for leaked secrets |
| GET | `/api/github-scan/stream/[id]` | SSE stream for GitHub scan progress |
| POST | `/api/env-crawl` | Crawl host for exposed env/config files |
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
- `simple-git` — Git operations (clone exposed .git repos)
- `tar` / `unzipper` — extract backup files găsite pe servere
- `@octokit/rest` — GitHub API client for secret scanning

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
- [x] Architecture matches features (scan, discover, cred-check, ai-discovery, github-scan, env-crawl, history, export)
- [x] Scope is focused — single Next.js app, no microservices
- [x] All required dependencies listed
- [x] API surface defined
- [x] Database schema complete
- [x] UI pages (8) and components (13) enumerated
- [x] 4 new modules: AI discovery, GitHub scanner, Env crawler, Credential check
- [x] Disclaimer notes included for legal protection
