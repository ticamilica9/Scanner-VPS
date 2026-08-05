import { spawn } from 'child_process';
import { streamManager } from './stream-manager';
import { tcpFallbackScan } from './tcp-fallback';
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

    let fallbackTriggered = false;

    const doFallback = async () => {
      if (fallbackTriggered) return;
      fallbackTriggered = true;
      try {
        const result = await tcpFallbackScan(target, options.portRange || 'top-100', options.scanId);
        resolve(result);
      } catch (fallbackErr) {
        streamManager.emitError(options.scanId, String(fallbackErr));
        reject(fallbackErr);
      }
    };

    nmap.on('close', (code: number) => {
      const durationMs = Date.now() - startTime;
      // If nmap exited with error and produced no output, fall back
      if (code !== 0 && output.trim().length === 0) {
        doFallback();
        return;
      }
      const result = parseNmapOutput(target, output, durationMs);
      streamManager.completeScan(options.scanId, result);
      resolve(result);
    });

    nmap.on('error', (err: Error) => {
      // If nmap is not installed or can't start, fall back to built-in TCP scanner
      if ((err as any).code === 'ENOENT' || (err as any).code === 'ENOTFOUND') {
        doFallback();
      } else {
        streamManager.emitError(options.scanId, err.message);
        reject(err);
      }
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
