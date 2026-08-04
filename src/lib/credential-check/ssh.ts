import { Client } from 'ssh2';
import type { CredResult } from '../types';

export function checkSSH(ip: string, port: number, wordlist: string[]): Promise<CredResult> {
  const startTime = Date.now();
  let attempts = 0;

  return new Promise((resolve) => {
    let currentIndex = 0;
    let resolved = false;

    function tryNext() {
      if (resolved || currentIndex >= wordlist.length) {
        if (!resolved) {
          resolved = true;
          resolve({
            service: 'ssh',
            port,
            status: 'secured',
            attempts,
            duration_ms: Date.now() - startTime,
          });
        }
        return;
      }

      const [user, pass] = wordlist[currentIndex].split(':');
      currentIndex++;
      attempts++;

      const conn = new Client();

      const timeout = setTimeout(() => {
        conn.destroy();
        tryNext();
      }, 5000);

      conn.on('ready', () => {
        clearTimeout(timeout);
        conn.end();
        if (!resolved) {
          resolved = true;
          resolve({
            service: 'ssh',
            port,
            status: 'vulnerable',
            credentials: { user, pass },
            attempts,
            duration_ms: Date.now() - startTime,
          });
        }
      });

      conn.on('error', () => {
        clearTimeout(timeout);
        tryNext();
      });

      conn.connect({
        host: ip,
        port,
        username: user || 'root',
        password: pass || '',
        readyTimeout: 5000,
      });
    }

    tryNext();
  });
}
