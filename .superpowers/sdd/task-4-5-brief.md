# Task 4+5: Nmap + Masscan scanner wrappers

## Goal
Create `src/lib/scanner/nmap.ts` (nmap child_process wrapper) and `src/lib/scanner/masscan.ts` (masscan wrapper with graceful fallback).

## Context
- Working dir: C:\Users\activ\Projects\Scanner VPS
- Existing: src/lib/scanner/stream-manager.ts (exports `streamManager`), src/lib/types.ts

## Part A: nmap.ts

Create `src/lib/scanner/nmap.ts`:

```typescript
import { spawn } from 'child_process';
import { streamManager } from './stream-manager';
import type { NmapResult, DiscoveredPort } from '../types';

export interface NmapOptions {
  portRange?: string;
  scanType?: 'tcp' | 'udp' | 'both';
  speed?: 'T1' | 'T2' | 'T3' | 'T4' | 'T5';
  osDetection?: boolean;
  versionDetection?: boolean;
  scriptScan?: boolean;
  scanId: string;
}

export function startNmapScan(target: string, options: NmapOptions): Promise<NmapResult> {
  return new Promise((resolve, reject) => {
    const args = buildNmapArgs(target, options);
    const startTime = Date.now();
    let output = '';
    let errorOutput = '';

    const nmap = spawn('nmap', args, { stdio: ['ignore', 'pipe', 'pipe'] });

    nmap.stdout.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n').filter(Boolean);
      for (const line of lines) {
        output += line + '\n';
        streamManager.emitLine(options.scanId, line);
      }
    });

    nmap.stderr.on('data', (data: Buffer) => {
      errorOutput += data.toString();
    });

    nmap.on('close', (code: number) => {
      const durationMs = Date.now() - startTime;
      if (code !== 0 && output.trim().length === 0) {
        streamManager.emitError(options.scanId, errorOutput || `nmap exited with code ${code}`);
        reject(new Error(errorOutput || `nmap exited with code ${code}`));
        return;
      }
      const result = parseNmapOutput(target, output, durationMs);
      streamManager.completeScan(options.scanId, result);
      resolve(result);
    });

    nmap.on('error', (err: Error) => {
      streamManager.emitError(options.scanId, err.message);
      reject(err);
    });
  });
}

function buildNmapArgs(target: string, options: NmapOptions): string[] {
  const args: string[] = [];
  if (options.speed) { args.push(`-${options.speed}`); } else { args.push('-T4'); }
  if (options.portRange) {
    if (options.portRange === 'top-100') { args.push('--top-ports', '100'); }
    else if (options.portRange === 'top-1000') { args.push('--top-ports', '1000'); }
    else { args.push('-p', options.portRange); }
  } else { args.push('-p', '1-1000'); }
  if (options.scanType === 'udp') { args.push('-sU'); }
  else if (options.scanType === 'both') { args.push('-sS', '-sU'); }
  else { args.push('-sS'); }
  if (options.versionDetection !== false) { args.push('-sV'); }
  if (options.osDetection) { args.push('-O'); }
  if (options.scriptScan) { args.push('--script', 'default'); }
  args.push(target);
  return args;
}

export function parseNmapOutput(target: string, output: string, durationMs: number): NmapResult {
  const ports: DiscoveredPort[] = [];
  let osDetection: string | null = null;
  const portRegex = /^(\d+)\/(tcp|udp)\s+(open|closed|filtered)\s+(\S+)\s*(.*)$/gm;
  let match;
  while ((match = portRegex.exec(output)) !== null) {
    ports.push({
      port: parseInt(match[1]),
      state: match[3] as 'open' | 'closed' | 'filtered',
      service: match[4],
      version: match[5]?.trim() || '',
    });
  }
  const osMatch = output.match(/OS details?:\s*(.+)/i);
  if (osMatch) { osDetection = osMatch[1].trim(); }
  return { target, ports, osDetection, durationMs, rawOutput: output };
}
```

## Part B: masscan.ts

Create `src/lib/scanner/masscan.ts`:

```typescript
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
```

## Verification

```powershell
cd "C:\Users\activ\Projects\Scanner VPS"
npx tsc --noEmit
```

Expected: no errors.

## Commit

```bash
cd "/c/Users/activ/Projects/Scanner VPS"
git add src/lib/scanner/nmap.ts src/lib/scanner/masscan.ts
git commit -m "feat: add nmap and masscan scanner wrappers"
```
