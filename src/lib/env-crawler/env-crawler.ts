import type { EnvFinding, ValidatedKey } from '../types';
import { extractAndValidateKeys } from '../ai-discovery/ai-scanner';

const ENV_PATHS = [
  '/.env', '/env', '/environment',
  '/.env.local', '/.env.production', '/.env.staging',
  '/.env.backup', '/.env.bak', '/.env.old', '/.env.save',
  '/.env.dev', '/.env.test', '/.env.prod',
  '/backend/.env', '/api/.env', '/server/.env',
  '/config/.env', '/app/.env', '/www/.env',
  '/public/.env', '/static/.env',
  '/wp-config.php', '/wp-config.bak',
  '/config.php', '/config.yml', '/config.yaml',
  '/settings.py', '/settings.local.py',
  '/application.properties', '/application.yml',
  '/appsettings.json', '/appsettings.Development.json',
  '/web.config', '/.aws/credentials', '/.aws/config',
  '/.docker/config.json', '/.npmrc', '/.pypirc',
  '/.git/config', '/.git-credentials',
  '/credentials.json', '/service-account.json',
];

const GIT_PATHS = ['/.git/config', '/.git/HEAD', '/.git/index'];
const BACKUP_EXTENSIONS = ['.bak', '.backup', '.old', '.save', '.swp', '~', '.tar', '.tar.gz', '.zip', '.sql', '.dump'];
const DIR_PATHS = ['/', '/admin/', '/api/', '/config/', '/backup/', '/uploads/', '/static/', '/logs/', '/debug/'];
const LOG_PATHS = ['/debug.log', '/error.log', '/app.log', '/server.log', '/logs/debug.log', '/logs/error.log',
  '/storage/logs/laravel.log', '/npm-debug.log', '/yarn-error.log'];

export async function crawlForEnvFiles(ip: string, port: number, ssl: boolean): Promise<EnvFinding[]> {
  const protocol = ssl ? 'https' : 'http';
  const findings: EnvFinding[] = [];

  // Phase 1: Path brute-force for env/config files
  for (const path of ENV_PATHS) {
    const url = `${protocol}://${ip}:${port}${path}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const content = await res.text().catch(() => null);
        const isEnv = path.includes('.env') || path.includes('config') || path.includes('credentials');
        const type = path.includes('.env') ? 'env-file' : 'config-file';
        const extractedKeys = content ? extractAndValidateKeys(content) : [];

        findings.push({
          url,
          type,
          content: content?.slice(0, 2000),
          extracted_keys: extractedKeys,
          risk: extractedKeys.length > 0 ? 'critical' :
                (isEnv ? 'high' : 'medium'),
        });
      }
    } catch { continue; }
  }

  // Phase 2: Git repository exposure
  for (const gitPath of GIT_PATHS) {
    const url = `${protocol}://${ip}:${port}${gitPath}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const content = await res.text().catch(() => '');
        findings.push({
          url,
          type: 'git-exposure',
          content: content.slice(0, 2000),
          extracted_keys: extractAndValidateKeys(content),
          risk: 'critical',
        });
      }
    } catch { continue; }
  }

  // Phase 3: Directory listing
  for (const dirPath of DIR_PATHS) {
    const url = `${protocol}://${ip}:${port}${dirPath}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      const text = await res.text().catch(() => '');
      // Detect Apache/Nginx directory listing
      if (text.includes('Index of') || text.includes('Directory Listing')) {
        findings.push({
          url,
          type: 'directory-listing',
          content: text.slice(0, 1000),
          extracted_keys: [],
          risk: 'medium',
        });
      }
    } catch { continue; }
  }

  // Phase 4: Log files
  for (const logPath of LOG_PATHS) {
    const url = `${protocol}://${ip}:${port}${logPath}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const content = await res.text().catch(() => '');
        const extractedKeys = extractAndValidateKeys(content);
        findings.push({
          url,
          type: 'log-file',
          content: content.slice(0, 2000),
          extracted_keys: extractedKeys,
          risk: extractedKeys.length > 0 ? 'high' : 'low',
        });
      }
    } catch { continue; }
  }

  return findings;
}
