export interface DiscoveredPort {
  port: number;
  state: 'open' | 'closed' | 'filtered';
  service: string;
  version: string;
}

export interface CredResult {
  service: string;
  port: number;
  status: 'secured' | 'vulnerable' | 'error' | 'skipped';
  credentials?: { user: string; pass: string };
  message?: string;
  attempts: number;
  duration_ms: number;
}

export interface Risk {
  port: number;
  service: string;
  level: 'critical' | 'high' | 'medium' | 'low' | 'info';
  message: string;
}

export interface Scan {
  id: string;
  target: string;
  port_range: string;
  scan_type: 'single' | 'batch' | 'discovery';
  batch_id: string | null;
  status: 'running' | 'done' | 'error';
  ports_json: string | null;
  os_detection: string | null;
  duration_ms: number | null;
  raw_output: string | null;
  risks_json: string | null;
  cred_results_json: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface BatchScan {
  id: string;
  name: string;
  targets: string;
  status: 'running' | 'done' | 'error';
  total: number;
  completed: number;
  created_at: string;
}

export interface Discovery {
  id: string;
  ip: string;
  port: number;
  service: string | null;
  version: string | null;
  title: string | null;
  screenshot: string | null;
  ai_api_json: string | null;
  risks_json: string | null;
  cred_status: string | null;
  created_at: string;
}

export interface NmapResult {
  target: string;
  ports: DiscoveredPort[];
  osDetection: string | null;
  durationMs: number;
  rawOutput: string;
}

export interface MasscanResult {
  targets: string[];
  discoveries: { ip: string; ports: DiscoveredPort[] }[];
  durationMs: number;
}

export interface AIAPIResult {
  service: string;
  type: 'llm' | 'image-gen' | 'proxy' | 'workflow' | 'inference-server';
  endpoint: string;
  status: 'unprotected' | 'protected' | 'error' | 'unknown';
  models?: string[];
  hasAPIs: boolean;
  exposesKeys: boolean;
  risk: 'critical' | 'high' | 'medium' | 'low' | 'info';
}

export interface ValidatedKey {
  key: string;
  service: string;
  valid: boolean;
  access_level?: string;
}

export type KeyCategory =
  | 'database_password'
  | 'api_key'
  | 'secret_key'
  | 'token'
  | 'private_key'
  | 'credentials'
  | 'webhook'
  | 'crypto';

export type KeyStatus = 'active' | 'revoked' | 'unknown';

export interface GitHubFinding {
  repo: string;
  file: string;
  url: string;
  line: number;
  match: string;
  type: string;
  valid: boolean | null;
  risk: 'critical' | 'high' | 'medium' | 'low';
  /** Env-style key name (e.g. DB_PASSWORD) when the match line is KEY=VALUE. */
  keyName?: string;
  /** Masked secret value (first 6 + last 4 chars). */
  maskedValue?: string;
  /** Category used for filtering, e.g. 'api_key' | 'database_password' | 'crypto'. */
  category?: KeyCategory;
  /** Vendor, e.g. 'PostgreSQL', 'OpenAI', 'Telegram', 'Bitcoin'. */
  vendor?: string;
  /** True when the key was run through AI validation. */
  ai_validated?: boolean;
  status?: KeyStatus;
  /** When the finding was detected (ISO string). */
  created_at?: string;
  /** Where the finding came from, e.g. 'github'. */
  source?: string;
}

export interface GitHubScanStats {
  scanId: string;
  running: boolean;
  /** Total number of SSE events emitted. */
  events: number;
  files_scanned: number;
  keys_found: number;
  ai_validated: number;
  patterns_used: number;
  repos_scanned: number;
  /** Breakdown of validation status. */
  active: number;
  revoked: number;
  unknown: number;
  /** Number of distinct key categories hit. */
  categories: number;
  started_at: string | null;
}

export interface EnvFinding {
  url: string;
  type: 'env-file' | 'backup' | 'git-exposure' | 'directory-listing' | 'log-file' | 'config-file';
  content?: string;
  extracted_keys: ValidatedKey[];
  size?: number;
  risk: 'critical' | 'high' | 'medium' | 'low';
}

export interface AppSettings {
  shodan_api_key: string;
  github_token: string;
  default_port_range: string;
  throttle_max_per_second: number;
  throttle_max_concurrent: number;
  ai_discovery_enabled: boolean;
  wordlist_custom: string | null;
}
