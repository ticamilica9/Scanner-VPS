import type { CredResult } from '../types';

const ADMIN_PATHS = ['/admin', '/wp-admin', '/phpmyadmin', '/cpanel', '/webmin', '/.env'];

// Heuristic for login-page indicators in a 200 response body. A 200 on an
// admin path usually means a login form rendered — not that auth is broken.
const LOGIN_FORM_RE = /<(?:input|form)[^>]*(?:type=["']password["']|name=["'](?:user|username|pass|password|login|signin)["'])|(?:login|signin|log in|password)/i;

export async function checkHTTPBasic(ip: string, port: number, ssl: boolean, wordlist: string[]): Promise<CredResult> {
  const startTime = Date.now();
  const protocol = ssl ? 'https' : 'http';
  let attempts = 0;

  for (const path of ADMIN_PATHS) {
    const url = `${protocol}://${ip}:${port}${path}`;

    try {
      // Probe without credentials first. A bare 200/301/302 is NOT proof of
      // weak auth — it usually just means a login page was served.
      const probe = await fetch(url, { signal: AbortSignal.timeout(5000) });

      if (probe.status === 401 && probe.headers.get('www-authenticate')) {
        // Basic Auth is actually enabled — now test the wordlist against it.
        for (const entry of wordlist.slice(0, 10)) {
          const [user, pass] = entry.split(':');
          attempts++;
          const auth = Buffer.from(`${user}:${pass}`).toString('base64');
          const response = await fetch(url, {
            headers: { Authorization: `Basic ${auth}` },
            signal: AbortSignal.timeout(5000),
          });
          if (response.status === 200) {
            return {
              service: 'http-basic',
              port,
              status: 'vulnerable',
              credentials: { user: user || 'admin', pass: pass || '' },
              attempts,
              duration_ms: Date.now() - startTime,
            };
          }
        }
        // Auth challenge present and no wordlist credential succeeded.
        return { service: 'http-basic', port, status: 'secured', attempts, duration_ms: Date.now() - startTime };
      }

      // No auth challenge — check whether the body looks like a login form.
      attempts++;
      const body = await probe.text();
      if (LOGIN_FORM_RE.test(body)) {
        return {
          service: 'http-basic',
          port,
          status: 'error',
          message: 'HTTP service detected — credential verification requires response body analysis. Not verified.',
          attempts,
          duration_ms: Date.now() - startTime,
        };
      }
    } catch {
      continue;
    }
  }

  // No path produced a verifiable result.
  return {
    service: 'http-basic',
    port,
    status: 'error',
    message: 'HTTP service detected — credential verification requires response body analysis. Not verified.',
    attempts,
    duration_ms: Date.now() - startTime,
  };
}
