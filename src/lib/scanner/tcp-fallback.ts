import * as net from 'net';
import { streamManager } from './stream-manager';
import type { NmapResult, DiscoveredPort } from '../types';

const COMMON_PORTS: Record<number, string> = {
  7: 'echo', 21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'domain',
  80: 'http', 110: 'pop3', 135: 'msrpc', 139: 'netbios', 143: 'imap', 443: 'https',
  445: 'smb', 993: 'imaps', 995: 'pop3s', 1433: 'mssql', 1723: 'pptp',
  3000: 'open-webui', 3306: 'mysql', 3389: 'rdp', 4000: 'litellm',
  5000: 'koboldcpp', 5432: 'postgresql', 5900: 'vnc', 6379: 'redis',
  8000: 'vllm', 8080: 'http-alt', 8188: 'comfyui', 8443: 'https-alt',
  8888: 'http-alt', 9200: 'elasticsearch', 11211: 'memcached', 11434: 'ollama',
  27017: 'mongodb',
};

function getPortList(range: string): number[] {
  if (range === 'top-100') {
    return [7,9,13,21,22,23,25,26,37,53,79,80,81,88,106,110,111,113,119,135,139,143,144,179,199,389,427,443,444,445,465,513,514,515,543,544,548,554,587,631,646,873,990,993,995,1025,1026,1027,1028,1029,1110,1433,1720,1723,1755,1900,2000,2001,2049,2121,2717,3000,3128,3306,3389,3986,4899,5000,5009,5051,5060,5101,5190,5357,5432,5631,5666,5800,5900,6000,6001,6379,6646,7070,8000,8008,8009,8080,8081,8443,8888,9100,9200,9999,10000,11211,11434,27017,32768,49152,49153,49154,49155,49156,49157];
  }
  if (range === 'top-1000') {
    const extra: number[] = [];
    for (let p = 1; p <= 1000; p++) extra.push(p);
    return [...new Set(extra)];
  }
  const ports: number[] = [];
  for (const part of range.split(',')) {
    const m = part.match(/^(\d+)-(\d+)$/);
    if (m) { for (let p = +m[1]; p <= Math.min(+m[2], 65535); p++) ports.push(p); }
    else { const p = parseInt(part); if (p >= 1 && p <= 65535) ports.push(p); }
  }
  return ports;
}

function probePort(host: string, port: number, timeout: number): Promise<DiscoveredPort | null> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    sock.setTimeout(timeout);
    sock.on('connect', () => { sock.destroy(); resolve({ port, state: 'open', service: COMMON_PORTS[port] || 'unknown', version: '' }); });
    sock.on('timeout', () => { sock.destroy(); resolve(null); });
    sock.on('error', () => { sock.destroy(); resolve(null); });
    sock.connect(port, host);
  });
}

export async function tcpFallbackScan(target: string, portRange: string, scanId: string): Promise<NmapResult> {
  const start = Date.now();
  const ports = getPortList(portRange);
  let out = `[Scanner VPS] Built-in TCP scanner (nmap not installed)\nScanning ${target} [${ports.length} ports]\n\n`;
  streamManager.emitLine(scanId, `[info] nmap not found — using built-in TCP scanner`);
  streamManager.emitLine(scanId, `[info] Scanning ${target} (${ports.length} ports)`);

  const results: DiscoveredPort[] = [];
  const BATCH = 50;

  for (let i = 0; i < ports.length; i += BATCH) {
    const batch = ports.slice(i, i + BATCH);
    const res = await Promise.all(batch.map(p => probePort(target, p, 2000)));
    for (const r of res) {
      if (r) {
        results.push(r);
        const line = `${r.port}/tcp open ${r.service}`;
        out += line + '\n';
        streamManager.emitLine(scanId, line);
      }
    }
    const pct = Math.round((i + batch.length) / ports.length * 100);
    streamManager.emitProgress(scanId, { percent: pct, phase: 'tcp-connect' });
  }

  const ms = Date.now() - start;
  out += `\nDone: ${results.length} open ports in ${(ms / 1000).toFixed(1)}s\n`;
  const result: NmapResult = { target, ports: results, osDetection: null, durationMs: ms, rawOutput: out };
  streamManager.completeScan(scanId, result);
  return result;
}
