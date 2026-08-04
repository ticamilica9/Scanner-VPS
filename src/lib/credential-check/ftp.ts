import type { CredResult } from '../types';
// Using basic-ftp for FTP testing
import { Client as FTPClient } from 'basic-ftp';

export async function checkFTP(ip: string, port: number, wordlist: string[]): Promise<CredResult> {
  const startTime = Date.now();
  let attempts = 0;

  // Test anonymous login first
  const client = new FTPClient();
  client.ftp.verbose = false;

  try {
    await client.access({
      host: ip,
      port,
      user: 'anonymous',
      password: 'anonymous@',
      secure: false,
    });
    client.close();
    return {
      service: 'ftp',
      port,
      status: 'vulnerable',
      credentials: { user: 'anonymous', pass: 'anonymous@' },
      attempts: 1,
      duration_ms: Date.now() - startTime,
    };
  } catch {
    // Anonymous failed, try wordlist
  }

  for (const entry of wordlist) {
    const [user, pass] = entry.split(':');
    attempts++;

    try {
      const c = new FTPClient();
      c.ftp.verbose = false;
      await c.access({ host: ip, port, user: user || 'admin', password: pass || '', secure: false });
      c.close();
      return {
        service: 'ftp',
        port,
        status: 'vulnerable',
        credentials: { user: user || 'admin', pass: pass || '' },
        attempts,
        duration_ms: Date.now() - startTime,
      };
    } catch {
      continue;
    }
  }

  return { service: 'ftp', port, status: 'secured', attempts, duration_ms: Date.now() - startTime };
}
