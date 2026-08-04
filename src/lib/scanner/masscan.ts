import { spawn } from 'child_process';
import { streamManager } from './stream-manager';
import type { MasscanResult, DiscoveredPort } from '../types';

export interface MasscanOptions {
  ports: string;
  rate: number;
  scanId: string;
}

export function startMasscan(targets: string[], options: MasscanOptions): Promise<MasscanResult> {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    let output = '';
    const args = [
      ...targets, '-p', options.ports, '--rate', String(options.rate),
      '--open-only', '-oJ', '-',
    ];

    const proc = spawn('masscan', args, { stdio: ['ignore', 'pipe', 'pipe'] });

    proc.stdout.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n').filter(Boolean);
      for (const line of lines) {
        output += line + '\n';
        streamManager.emitLine(options.scanId, line);
      }
    });

    proc.on('close', (code: number) => {
      const durationMs = Date.now() - startTime;
      if (code !== 0 && output.trim().length === 0) {
        streamManager.emitLine(options.scanId, '[warn] masscan failed or not installed — falling back to nmap');
        const empty: MasscanResult = { targets, discoveries: [], durationMs };
        streamManager.completeScan(options.scanId, empty);
        resolve(empty);
        return;
      }
      const discoveries = parseMasscanOutput(output);
      const result: MasscanResult = { targets, discoveries, durationMs };
      streamManager.completeScan(options.scanId, result);
      resolve(result);
    });

    proc.on('error', () => {
      streamManager.emitLine(options.scanId, '[warn] masscan not found — skipping');
      const empty: MasscanResult = { targets, discoveries: [], durationMs: Date.now() - startTime };
      streamManager.completeScan(options.scanId, empty);
      resolve(empty);
    });
  });
}

function parseMasscanOutput(output: string): { ip: string; ports: DiscoveredPort[] }[] {
  const results: Map<string, DiscoveredPort[]> = new Map();
  const lines = output.split('\n').filter(Boolean);
  for (const line of lines) {
    try {
      const entry = JSON.parse(line);
      if (entry.ip && entry.ports) {
        const ip = entry.ip;
        const ports: DiscoveredPort[] = entry.ports.map((p: any) => ({
          port: p.port, state: 'open' as const, service: p.service || 'unknown', version: p.version || '',
        }));
        results.set(ip, ports);
      }
    } catch { /* skip non-JSON lines */ }
  }
  return Array.from(results.entries()).map(([ip, ports]) => ({ ip, ports }));
}
