import * as net from 'net';
import type { CredResult } from '../types';

function tcpConnect(ip: string, port: number, timeout = 3000): Promise<net.Socket | null> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeout);
    socket.on('connect', () => resolve(socket));
    socket.on('timeout', () => { socket.destroy(); resolve(null); });
    socket.on('error', () => resolve(null));
    socket.connect(port, ip);
  });
}

export async function checkMySQL(ip: string, port: number, wordlist: string[]): Promise<CredResult> {
  const startTime = Date.now();

  const socket = await tcpConnect(ip, port, 3000);
  if (!socket) {
    return { service: 'mysql', port, status: 'error', attempts: 0, duration_ms: Date.now() - startTime };
  }

  // Wait for server greeting to confirm it's MySQL
  const greeting = await new Promise<string>((res) => {
    socket.once('data', (d) => res(d.toString()));
    setTimeout(() => res(''), 2000);
  });

  socket.destroy();

  if (!greeting.includes('mysql') && !greeting.includes('MariaDB')) {
    return { service: 'mysql', port, status: 'error', attempts: 1, duration_ms: Date.now() - startTime };
  }

  // Port is reachable and the greeting confirms MySQL, but a real auth check
  // requires the mysql2 driver (full handshake + credential negotiation).
  // Reporting "vulnerable" here would be fabricated — we only know it's exposed.
  return {
    service: 'mysql',
    port,
    status: 'error',
    message: 'MySQL exposed — real auth check requires mysql2 driver. Port is reachable but credentials NOT verified.',
    attempts: 1,
    duration_ms: Date.now() - startTime,
  };
}

export async function checkPostgres(ip: string, port: number, wordlist: string[]): Promise<CredResult> {
  const startTime = Date.now();
  const socket = await tcpConnect(ip, port, 3000);

  if (!socket) {
    return { service: 'postgresql', port, status: 'error', attempts: 0, duration_ms: Date.now() - startTime };
  }

  // Send a simple startup message to check if PostgreSQL responds
  // A full auth check would require pg driver with protocol negotiation
  const buf = Buffer.alloc(8);
  buf.writeInt32BE(8, 0);
  buf.writeInt32BE(196608, 4); // Protocol 3.0

  const response = await new Promise<boolean>((res) => {
    socket.write(buf);
    socket.once('data', (d) => res(d.length > 0));
    setTimeout(() => res(false), 2000);
  });

  socket.destroy();

  if (response) {
    // The server answered the startup message, so PostgreSQL is exposed — but
    // the handshake result is not a credential finding. Report honestly.
    return {
      service: 'postgresql',
      port,
      status: 'error',
      message: 'PostgreSQL exposed — real auth check requires pg driver. Port is reachable but credentials NOT verified.',
      attempts: 1,
      duration_ms: Date.now() - startTime,
    };
  }

  return { service: 'postgresql', port, status: 'error', attempts: 1, duration_ms: Date.now() - startTime };
}
