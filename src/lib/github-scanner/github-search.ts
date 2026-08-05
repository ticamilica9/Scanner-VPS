import { Octokit } from '@octokit/rest';
import type { GitHubFinding, GitHubScanStats, KeyCategory, KeyStatus } from '../types';
import { validateKeyType } from './github-env-scraper';
import { registerSecret, clearSecrets } from './secret-store';
import { streamManager } from '../scanner/stream-manager';

/**
 * Built-in GitHub code-search queries, grouped by pattern category.
 * Each category maps to one or more search queries — the "all" scan runs
 * every query across all categories.
 */
const BUILT_IN_QUERIES: Record<string, string[]> = {
  'api-keys': [
    '"OPENAI_API_KEY" "sk-"',
    '"ANTHROPIC_API_KEY" "sk-ant-"',
    '"HUGGINGFACE_API_KEY" "hf_"',
    '"GEMINI_API_KEY" "AIza"',
  ],
  'cloud-keys': [
    '"AWS_ACCESS_KEY_ID" "AKIA"',
    '"GOOGLE_APPLICATION_CREDENTIALS"',
    '"AZURE_CLIENT_SECRET"',
  ],
  'stripe': [
    '"sk_live_"',
    '"stripe_secret"',
  ],
  'databases': [
    '"postgres://" "password"',
    '"mysql://" "password"',
    '"redis://" "password"',
  ],
  'private-keys': [
    '"-----BEGIN RSA PRIVATE KEY-----"',
    '"-----BEGIN OPENSSH PRIVATE KEY-----"',
  ],
  'env-files': [
    'filename:.env "OPENAI_API_KEY"',
    'filename:.env.local',
    'filename:credentials.json',
  ],
  'webhooks': [
    '"hooks.slack.com/services/"',
    '"discord.com/api/webhooks/"',
  ],
  'jwt': [
    '"JWT_SECRET="',
    '"jwt_secret"',
    '"JWT_SECRET_KEY"',
    '"NEXTAUTH_SECRET="',
    '"AUTH_SECRET="',
  ],
  'smtp': [
    '"SMTP_HOST="',
    '"SMTP_PASSWORD="',
    '"SMTP_PASS"',
  ],
  'crypto': [
    '"BITCOIN_PRIVATE_KEY"',
    '"BTC_PRIVATE_KEY"',
    '"bitcoin" "private key" "5K"',
  ],
  'telegram': [
    '"TELEGRAM_BOT_TOKEN"',
    '"TELEGRAM_TOKEN"',
    '"telegram" "bot" "AA"',
  ],
  'email': [
    '"EMAIL_PASSWORD"',
    '"EMAIL_PASS"',
    '"MAIL_PASSWORD="',
    '"MAIL_PASS"',
  ],
  'mongo': [
    '"mongodb+srv://" "password"',
    '"mongodb://" "password"',
    '"MONGODB_URI" "password"',
  ],
  'generic-tokens': [
    '"API_TOKEN="',
    '"ACCESS_TOKEN="',
    '"TOKEN ="',
    '"token ="',
  ],
  'login-creds': [
    'filename:.env "username" "password"',
    '"USERNAME=" "PASSWORD="',
    '"DB_USERNAME" "DB_PASSWORD"',
  ],
  'groq': [
    '"GROQ_API_KEY"',
    '"gsk_"',
  ],
  'zai': [
    '"ZAI_API_KEY"',
    '"ZAI_TOKEN"',
  ],
};

export const PATTERN_CATEGORIES = Object.keys(BUILT_IN_QUERIES);

/** Number of GitHub search queries executed per scan pass (rate-limit safety). */
const QUERIES_PER_PASS = 5;
/** How many findings get a real API validation call per scan pass. */
const VALIDATIONS_PER_PASS = 3;
const VALIDATIONS_ONCE_LIMIT = 10;
/** Delay between queries so unauthenticated GitHub rate limits are respected. */
const QUERY_DELAY_MS = 2000;

const ENV_LINE_RE = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+?)\s*$/;
const URL_CRED_RE = /\/\/([^/@\s:]+):([^/@\s]+)@/;
// Capturing alternation — the group is read back via tokenMatch[1] in
// extractSecretParts. A non-capturing (?:…) group here silently produced
// undefined captures and every embedded token was dropped.
const TOKEN_VALUE_RE =
  /(sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9_-]{20,}|hf_[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|[0-9]{6,}:[A-Za-z0-9_-]{30,}|L[1-9A-HJ-NP-Za-km-z]{50,}|5[HJ-NP-Za-km]{50,})/;

const TYPE_CATEGORY: Record<string, KeyCategory> = {
  'ai-api-key': 'api_key',
  'aws-key': 'api_key',
  'stripe-key': 'api_key',
  'groq-key': 'api_key',
  'zai-key': 'api_key',
  'database-url': 'database_password',
  'mongo-uri': 'database_password',
  'private-key': 'private_key',
  'jwt-secret': 'secret_key',
  'webhook-url': 'webhook',
  'smtp-credential': 'credentials',
  'email-credential': 'credentials',
  'login-credential': 'credentials',
  'telegram-token': 'token',
  'generic-token': 'token',
  'bitcoin-key': 'crypto',
  'api-key': 'api_key',
  'potential-secret': 'secret_key',
  'unknown': 'secret_key',
};

const TYPE_LABELS: Record<string, string> = {
  'ai-api-key': 'AI API Key',
  'aws-key': 'AWS Access Key',
  'stripe-key': 'Stripe Secret Key',
  'groq-key': 'Groq API Key',
  'zai-key': 'Z.AI API Key',
  'database-url': 'Database Password',
  'mongo-uri': 'MongoDB URI',
  'private-key': 'Private Key',
  'jwt-secret': 'JWT Secret',
  'webhook-url': 'Webhook URL',
  'smtp-credential': 'SMTP Credential',
  'email-credential': 'Email Credential',
  'login-credential': 'Login Credentials',
  'telegram-token': 'Telegram Bot Token',
  'generic-token': 'Generic Token',
  'bitcoin-key': 'Bitcoin Private Key',
  'api-key': 'API Key',
  'potential-secret': 'Potential Secret',
  'unknown': 'Unknown',
};

export interface SearchRunStats {
  filesScanned: number;
  reposScanned: Set<string>;
  patternsUsed: number;
  queriesAttempted: number;
}

export interface SearchGitHubOptions {
  query?: string;
  patterns?: 'all' | string;
  maxResults?: number;
  githubToken?: string;
  /** Starting cursor into the query list (live mode rotates through patterns). */
  queryCursor?: number;
  /** Max number of findings that get a live API validation call. */
  validationLimit?: number;
}

export interface SearchGitHubResult {
  findings: GitHubFinding[];
  stats: SearchRunStats;
  nextCursor: number;
}

export async function searchGitHub(options: SearchGitHubOptions): Promise<SearchGitHubResult> {
  const runStats: SearchRunStats = {
    filesScanned: 0,
    reposScanned: new Set(),
    patternsUsed: 0,
    queriesAttempted: 0,
  };
  const findings: GitHubFinding[] = [];
  await runSearchPass(options, runStats, findings);
  return { findings, stats: runStats, nextCursor: (options.queryCursor ?? 0) + QUERIES_PER_PASS };
}

/**
 * One scan pass: runs a window of queries, fetches matching files and extracts
 * credentials. Findings are enriched (category/vendor/masked value) and — up to
 * `validationLimit` per pass — validated against the vendor API.
 */
async function runSearchPass(
  options: SearchGitHubOptions,
  runStats: SearchRunStats,
  outFindings: GitHubFinding[],
  onFinding?: (finding: GitHubFinding) => void,
): Promise<void> {
  const octokit = options.githubToken ? new Octokit({ auth: options.githubToken }) : new Octokit();
  const maxResults = options.maxResults || 50;
  const validationLimit = options.validationLimit ?? VALIDATIONS_PER_PASS;
  const maxValidations = validationLimit <= 0 ? 0 : validationLimit;
  let validationsUsed = 0;

  const queries = getQueries(options);
  const start = (options.queryCursor ?? 0) % Math.max(queries.length, 1);
  const window = [];
  for (let i = 0; i < Math.min(QUERIES_PER_PASS, queries.length); i++) {
    window.push(queries[(start + i) % queries.length]);
  }

  for (const query of window) {
    if (outFindings.length >= maxResults) break;
    runStats.queriesAttempted++;
    runStats.patternsUsed++;

    try {
      const result = await octokit.rest.search.code({
        q: query,
        per_page: Math.min(30, maxResults - outFindings.length),
        sort: 'indexed',
        order: 'desc',
      });

      for (const item of result.data.items) {
        if (outFindings.length >= maxResults) break;
        runStats.reposScanned.add(item.repository.full_name);

        try {
          const content = await fetch(item.url, {
            headers: {
              Accept: 'application/vnd.github.v3.raw',
              ...(options.githubToken ? { Authorization: `token ${options.githubToken}` } : {}),
            },
          }).then((r) => r.text());
          runStats.filesScanned++;

          const lines = content.split('\n');
          const searchTerms = getSearchTerms(query);
          for (let i = 0; i < lines.length; i++) {
            if (searchTerms.some((t) => lines[i].toLowerCase().includes(t.toLowerCase()))) {
              const line = lines[i].trim();
              if (line.length > 10 && line.length < 500) {
                const finding = buildFinding(item.repository.full_name, item.path, item.html_url, i + 1, line);

                // Keep the full secret server-side for on-demand validation
                // (keyed by finding id) BEFORE it is stripped for the client.
                if (finding.id && finding.rawSecret) {
                  registerSecret(finding.id, {
                    secret: finding.rawSecret,
                    vendor: finding.vendor ?? '',
                    type: finding.type,
                  });
                }

                // Validate the real secret before it is masked (only a few per pass).
                if (maxValidations > 0 && validationsUsed < maxValidations && finding.rawSecret) {
                  validationsUsed++;
                  try {
                    const result = await validateKeyType(finding.rawSecret, finding.vendor ?? '');
                    finding.valid = result.valid;
                    finding.status = result.status;
                    finding.ai_validated = true;
                  } catch {
                    finding.status = 'unknown';
                    finding.ai_validated = true;
                  }
                }

                delete finding.rawSecret; // Never ship the real secret to the client.
                outFindings.push(finding);
                onFinding?.(finding);
              }
            }
          }
        } catch {
          // Can't fetch content — emit a lightweight finding from the query itself.
          const fallback: GitHubFinding = {
            id: findingIdFor(item.repository.full_name, item.path, 1, 'unknown', undefined, undefined),
            repo: item.repository.full_name,
            file: item.path,
            url: item.html_url,
            line: 1,
            match: query,
            type: 'unknown',
            valid: null,
            risk: 'medium',
            category: 'secret_key',
            vendor: 'Unknown',
            ai_validated: false,
            status: 'unknown',
            created_at: new Date().toISOString(),
            source: 'github',
          };
          outFindings.push(fallback);
          onFinding?.(fallback);
        }

        if (outFindings.length >= maxResults) break;
      }

      await new Promise((r) => setTimeout(r, QUERY_DELAY_MS));
    } catch (err: any) {
      if (err?.status === 403 || err?.message?.includes('rate limit')) {
        break; // Rate limited — stop this pass.
      }
      // Continue with the next query.
    }
  }
}

function getQueries(options: SearchGitHubOptions): string[] {
  if (options.query) return [options.query];
  if (options.patterns && options.patterns !== 'all') {
    return BUILT_IN_QUERIES[options.patterns] || [];
  }
  return Object.values(BUILT_IN_QUERIES).flat();
}

function getSearchTerms(query: string): string[] {
  return query
    .replace(/"/g, '')
    .replace(/filename:\S+/g, '')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && /[A-Za-z0-9]/.test(t));
}

/**
 * Build an enriched finding from a matched source line. The real secret is kept
 * on `rawSecret` for server-side validation only and stripped before emission.
 */
function buildFinding(
  repo: string,
  file: string,
  url: string,
  lineNo: number,
  line: string,
): GitHubFinding & { rawSecret?: string } {
  const type = classifyFinding(line);
  const parts = extractSecretParts(line, type);
  const finding: GitHubFinding & { rawSecret?: string } = {
    id: findingIdFor(repo, file, lineNo, type, parts.keyName, parts.maskedValue),
    repo,
    file,
    url,
    line: lineNo,
    match: line.slice(0, 200),
    type,
    valid: null,
    risk: riskForType(type),
    keyName: parts.keyName,
    maskedValue: parts.maskedValue,
    category: TYPE_CATEGORY[type] ?? 'secret_key',
    vendor: identifyVendor(line, type, parts.keyName),
    ai_validated: false,
    status: 'unknown',
    created_at: new Date().toISOString(),
    source: 'github',
  };
  if (parts.value) finding.rawSecret = parts.value;
  return finding;
}

function extractSecretParts(line: string, type: string): { keyName?: string; value?: string; maskedValue?: string } {
  const envMatch = line.match(ENV_LINE_RE);
  if (envMatch) {
    let value = envMatch[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    return { keyName: envMatch[1], value, maskedValue: maskValue(value) };
  }

  // URL-style credentials: postgres://user:pass@host, mongodb+srv://user:pass@...
  const urlMatch = line.match(URL_CRED_RE);
  if (urlMatch) {
    const pass = urlMatch[2];
    return { value: pass, maskedValue: maskValue(pass) };
  }

  // Embedded token-shaped values (sk-…, gsk_…, telegram bot tokens, WIF keys…).
  const tokenMatch = line.match(TOKEN_VALUE_RE);
  if (tokenMatch) {
    return { value: tokenMatch[1], maskedValue: maskValue(tokenMatch[1]) };
  }

  return { maskedValue: undefined };
}

/**
 * Stable server-side handle for a finding. The client references a key by this
 * id when asking for on-demand validation; the full value is resolved
 * server-side from the secret store.
 */
function findingIdFor(
  repo: string,
  file: string,
  line: number,
  type: string,
  keyName?: string,
  maskedValue?: string,
): string {
  return `${repo}#${file}#${line}#${type}#${keyName ?? ''}#${maskedValue ?? ''}`;
}

export function maskValue(value: string): string {
  if (!value) return '';
  if (value.length <= 12) return value.slice(0, 4) + '***';
  return value.slice(0, 6) + '***' + value.slice(-4);
}

export function findingLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

function classifyFinding(line: string): string {
  if (line.includes('sk-ant-') || line.includes('ANTHROPIC')) return 'ai-api-key';
  if (line.includes('sk-')) return 'ai-api-key';
  if (line.includes('gsk_') || line.includes('GROQ_API_KEY')) return 'groq-key';
  if (line.includes('ZAI_API_KEY') || line.includes('ZAI_TOKEN')) return 'zai-key';
  if (line.includes('AKIA') || line.includes('ASIA')) return 'aws-key';
  if (line.includes('sk_live_') || line.includes('pk_live_') || line.includes('STRIPE')) return 'stripe-key';
  if (line.includes('mongodb+srv://') || line.includes('mongodb://') || line.includes('MONGODB_URI')) {
    return 'mongo-uri';
  }
  if (line.includes('postgres://') || line.includes('mysql://') || line.includes('redis://')) {
    return 'database-url';
  }
  if (line.includes('TELEGRAM_BOT') || line.includes('TELEGRAM_TOKEN') || /[0-9]{6,}:[A-Za-z0-9_-]{30,}/.test(line)) {
    return 'telegram-token';
  }
  if (line.includes('BITCOIN_PRIVATE_KEY') || line.includes('BTC_PRIVATE_KEY')) return 'bitcoin-key';
  if (line.includes('-----BEGIN')) return 'private-key';
  if (line.includes('JWT_SECRET') || line.includes('AUTH_SECRET') || line.includes('NEXTAUTH_SECRET')) {
    return 'jwt-secret';
  }
  if (line.includes('hooks.slack.com') || line.includes('discord.com/api/webhooks')) return 'webhook-url';
  if (line.includes('SMTP_PASS') || line.includes('SMTP_HOST')) return 'smtp-credential';
  if (line.includes('EMAIL_PASS') || line.includes('MAIL_PASS')) return 'email-credential';
  if (line.includes('USERNAME') || line.includes('PASSWORD') || (line.includes('user') && line.includes('pass'))) {
    return 'login-credential';
  }
  if (line.includes('API_KEY') || line.includes('SECRET')) return 'api-key';
  if (line.includes('TOKEN') || line.includes('ACCESS_TOKEN') || line.includes('CLIENT_SECRET')) {
    return 'generic-token';
  }
  return 'potential-secret';
}

function riskForType(type: string): GitHubFinding['risk'] {
  switch (type) {
    case 'ai-api-key':
    case 'aws-key':
    case 'stripe-key':
    case 'groq-key':
    case 'zai-key':
    case 'private-key':
    case 'bitcoin-key':
    case 'jwt-secret':
    case 'webhook-url':
    case 'database-url':
    case 'mongo-uri':
    case 'telegram-token':
      return 'critical';
    case 'smtp-credential':
    case 'email-credential':
    case 'login-credential':
      return 'high';
    default:
      return 'medium';
  }
}

function identifyVendor(line: string, type: string, keyName?: string): string {
  const key = (keyName || '').toUpperCase();

  if (key.includes('OPENAI') || line.includes('OPENAI')) return 'OpenAI';
  if (key.includes('ANTHROPIC') || line.includes('sk-ant-')) return 'Anthropic';
  if (key.includes('HUGGINGFACE') || line.includes('hf_')) return 'HuggingFace';
  if (key.includes('GEMINI') || line.includes('AIza')) return 'Google';
  if (key.includes('GROQ') || line.includes('gsk_')) return 'Groq';
  if (key.includes('ZAI') || line.includes('Z.AI')) return 'Z.AI';
  if (key.includes('TELEGRAM') || type === 'telegram-token') return 'Telegram';
  if (key.includes('BITCOIN') || key.includes('BTC') || type === 'bitcoin-key') return 'Bitcoin';
  if (key.includes('MONGODB') || line.includes('mongodb')) return 'MongoDB';
  if (key.includes('POSTGRES') || line.includes('postgres://')) return 'PostgreSQL';
  if (key.includes('MYSQL') || line.includes('mysql://')) return 'MySQL';
  if (key.includes('REDIS') || line.includes('redis://')) return 'Redis';
  if (key.includes('AWS') || line.includes('AKIA')) return 'AWS';
  if (key.includes('STRIPE') || line.includes('sk_live_') || line.includes('pk_live_')) return 'Stripe';
  if (key.includes('SLACK') || line.includes('hooks.slack.com')) return 'Slack';
  if (key.includes('DISCORD') || line.includes('discord.com/api/webhooks')) return 'Discord';
  if (key.includes('JWT') || key.includes('AUTH_SECRET') || key.includes('NEXTAUTH')) return 'JWT';
  if (key.includes('SMTP')) return 'SMTP';
  if (key.includes('EMAIL') || key.includes('MAIL')) return 'Email';
  return 'Unknown';
}

/* --------------------------------------------------------------------------
 * LiveScanManager — continuous scanning with real-time stats over SSE.
 * ------------------------------------------------------------------------ */

interface LiveScanOptions {
  query?: string;
  patterns?: 'all' | string;
  maxResults?: number;
  githubToken?: string;
  /** Milliseconds between passes. */
  intervalMs?: number;
  scanId: string;
}

class LiveScanManager {
  private running = false;
  private stopRequested = false;
  private options: LiveScanOptions | null = null;
  private cursor = 0;
  private loopPromise: Promise<void> | null = null;
  private lastFindings: GitHubFinding[] = [];

  private stats: Omit<GitHubScanStats, 'scanId' | 'running'> = {
    events: 0,
    files_scanned: 0,
    keys_found: 0,
    ai_validated: 0,
    patterns_used: 0,
    repos_scanned: 0,
    active: 0,
    revoked: 0,
    unknown: 0,
    categories: 0,
    started_at: null,
  };

  private categoriesSeen = new Set<string>();

  get scanId(): string {
    return this.options?.scanId ?? 'github-live';
  }

  get isRunning(): boolean {
    return this.running;
  }

  getStats(): GitHubScanStats {
    return { scanId: this.scanId, running: this.running, ...this.stats };
  }

  getFindings(): GitHubFinding[] {
    return this.lastFindings;
  }

  /** Clear collected findings and finding-derived counters (keeps the scan running). */
  clearFindings(): void {
    this.lastFindings = [];
    this.categoriesSeen.clear();
    clearSecrets();
    this.stats.keys_found = 0;
    this.stats.active = 0;
    this.stats.revoked = 0;
    this.stats.unknown = 0;
    this.stats.categories = 0;
    this.stats.repos_scanned = 0;
    this.stats.events++;
    streamManager.emitEvent(this.scanId, 'stats', this.getStats());
  }

  /** Start a live scan. No-op when one is already running. */
  start(options: LiveScanOptions): { started: boolean } {
    if (this.running) return { started: false };
    this.options = options;
    this.stopRequested = false;
    this.running = true;
    this.cursor = 0;
    this.stats = {
      events: 0,
      files_scanned: 0,
      keys_found: 0,
      ai_validated: 0,
      patterns_used: 0,
      repos_scanned: 0,
      active: 0,
      revoked: 0,
      unknown: 0,
      categories: 0,
      started_at: new Date().toISOString(),
    };
    this.categoriesSeen.clear();
    this.lastFindings = [];
    this.loopPromise = this.runLoop();
    return { started: true };
  }

  /** Request the scan to stop; the loop finishes its current query and exits. */
  stop(): void {
    this.stopRequested = true;
  }

  async waitForStop(): Promise<void> {
    if (this.loopPromise) await this.loopPromise;
  }

  private async runLoop(): Promise<void> {
    const interval = Math.max(5000, this.options?.intervalMs ?? 30000);
    try {
      while (!this.stopRequested) {
        await this.runOnePass();
        if (this.stopRequested) break;
        await new Promise((r) => setTimeout(r, interval));
      }
    } finally {
      this.running = false;
      streamManager.completeScan(this.scanId, this.getStats());
    }
  }

  private async runOnePass(): Promise<void> {
    const passFindings: GitHubFinding[] = [];
    const passStats: SearchRunStats = {
      filesScanned: 0,
      reposScanned: new Set(),
      patternsUsed: 0,
      queriesAttempted: 0,
    };

    await runSearchPass(
      {
        query: this.options?.query,
        patterns: this.options?.patterns,
        maxResults: this.options?.maxResults ?? 20,
        githubToken: this.options?.githubToken,
        queryCursor: this.cursor,
        validationLimit: VALIDATIONS_PER_PASS,
      },
      passStats,
      passFindings,
      (finding) => {
        this.stats.keys_found++;
        this.stats.events++;
        if (finding.ai_validated) this.stats.ai_validated++;
        if (finding.status === 'active') this.stats.active++;
        else if (finding.status === 'revoked') this.stats.revoked++;
        else this.stats.unknown++;
        if (finding.category) {
          this.categoriesSeen.add(finding.category);
          this.stats.categories = this.categoriesSeen.size;
        }
        this.lastFindings.unshift(finding);
        this.lastFindings = this.lastFindings.slice(0, 500);
        streamManager.emitEvent(this.scanId, 'finding', finding);
      },
    );

    this.stats.files_scanned += passStats.filesScanned;
    this.stats.patterns_used += passStats.patternsUsed;
    this.stats.repos_scanned = this.uniqueRepos().size;
    this.cursor = (this.cursor + QUERIES_PER_PASS) % this.totalQueries();
    this.stats.events++;
    streamManager.emitEvent(this.scanId, 'stats', this.getStats());
  }

  private uniqueRepos(): Set<string> {
    const repos = new Set<string>();
    for (const f of this.lastFindings) repos.add(f.repo);
    return repos;
  }

  private totalQueries(): number {
    const opts = this.options;
    if (!opts) return 1;
    if (opts.query) return 1;
    if (opts.patterns && opts.patterns !== 'all') {
      return (BUILT_IN_QUERIES[opts.patterns] || []).length || 1;
    }
    return Object.values(BUILT_IN_QUERIES).flat().length || 1;
  }
}

export const liveScanManager = new LiveScanManager();
