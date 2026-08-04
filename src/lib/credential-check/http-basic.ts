import type { CredResult } from '../types';

const ADMIN_PATHS = ['/admin', '/wp-admin', '/phpmyadmin', '/cpanel', '/webmin', '/.env'];

export async function checkHTTPBasic(ip: string, port: number, ssl: boolean, wordlist: string[]): Promise<CredResult> {
  const startTime = Date.now();
  const protocol = ssl ? 'https' : 'http';
  let attempts = 0;

  for (const path of ADMIN_PATHS) {
    for (const entry of wordlist.slice(0, 10)) {
      const [user, pass] = entry.split(':');
      attempts++;

      try {
        const auth = Buffer.from(`${user}:${pass}`).toString('base64');
        const url = `${protocol}://${ip}:${port}${path}`;
        const response = await fetch(url, {
          headers: { Authorization: `Basic ${auth}` },
          signal: AbortSignal.timeout(5000),
        });

        if (response.status === 200 || response.status === 302 || response.status === 301) {
          return {
            service: 'http-basic',
            port,
            status: 'vulnerable',
            credentials: { user: user || 'admin', pass: pass || '' },
            attempts,
            duration_ms: Date.now() - startTime,
          };
        }
      } catch {
        continue;
      }
    }
  }

  return { service: 'http-basic', port, status: 'secured', attempts, duration_ms: Date.now() - startTime };
}
