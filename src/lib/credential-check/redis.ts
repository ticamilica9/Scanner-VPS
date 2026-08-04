import * as net from 'net';
import type { CredResult } from '../types';

export function checkRedis(ip: string, port: number): Promise<CredResult> {
  const startTime = Date.now();

  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(3000);

    socket.on('connect', () => {
      socket.write('PING\r\n');
    });

    socket.on('data', (data: Buffer) => {
      const response = data.toString().trim();
      if (response.includes('PONG')) {
        // No auth required — try INFO to confirm
        socket.write('INFO\r\n');
        socket.once('data', () => {
          socket.destroy();
          resolve({
            service: 'redis',
            port,
            status: 'vulnerable',
            credentials: { user: '', pass: '(no password set)' },
            attempts: 1,
            duration_ms: Date.now() - startTime,
          });
        });
      } else if (response.includes('NOAUTH') || response.includes('ERR AUTH')) {
        socket.destroy();
        resolve({
          service: 'redis',
          port,
          status: 'secured',
          attempts: 1,
          duration_ms: Date.now() - startTime,
        });
      } else {
        socket.destroy();
        resolve({
          service: 'redis',
          port,
          status: 'error',
          attempts: 1,
          duration_ms: Date.now() - startTime,
        });
      }
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ service: 'redis', port, status: 'error', attempts: 1, duration_ms: Date.now() - startTime });
    });

    socket.on('error', () => {
      resolve({ service: 'redis', port, status: 'error', attempts: 1, duration_ms: Date.now() - startTime });
    });

    socket.connect(port, ip);
  });
}
