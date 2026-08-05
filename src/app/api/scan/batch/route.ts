import { NextRequest, NextResponse } from 'next/server';
import { createBatchScan, createScan, updateScan, updateBatchScan } from '@/lib/db';
import { startNmapScan } from '@/lib/scanner/nmap';
import { analyzeRisks } from '@/lib/risk-analyzer';
import { Throttler } from '@/lib/discovery/throttler';

// IP addresses, hostnames, or CIDR blocks — but never nmap flag injection.
const TARGET_REGEX = /^[a-zA-Z0-9]([a-zA-Z0-9\-\.\/]*[a-zA-Z0-9])?$/;

const MAX_TARGETS = 200;
const MAX_CONCURRENT = 10;

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { targets, name, portRange, maxConcurrent } = body;

  if (!targets || !Array.isArray(targets) || targets.length === 0) {
    return NextResponse.json({ error: 'Targets array is required' }, { status: 400 });
  }
  if (targets.length > MAX_TARGETS) {
    return NextResponse.json({ error: `Too many targets (max ${MAX_TARGETS})` }, { status: 400 });
  }

  const validTargets = targets
    .filter((t: unknown): t is string => typeof t === 'string')
    .map((t: string) => t.trim())
    .filter((t: string) => TARGET_REGEX.test(t) && !t.startsWith('-'));
  if (validTargets.length === 0) {
    return NextResponse.json({ error: 'No valid targets (invalid format or nmap flags are rejected)' }, { status: 400 });
  }

  const concurrency = Math.min(Math.max(Number(maxConcurrent) || 3, 1), MAX_CONCURRENT);

  const batchId = createBatchScan({
    name: name || 'Batch Scan',
    targets: validTargets,
    total: validTargets.length,
  });

  const throttler = new Throttler(5, concurrency);

  // Atomic completion counter — targets.indexOf(target) is wrong for
  // duplicate targets and doesn't reflect actual finish order.
  let counter = 0;

  // Scan all targets with throttling
  Promise.all(
    validTargets.map((target: string) =>
      throttler.add(async () => {
        const scan = createScan({ target, port_range: portRange || '1-1000', scan_type: 'batch', batch_id: batchId });
        try {
          const result = await startNmapScan(target, {
            portRange: portRange || '1-1000',
            scanType: 'tcp',
            speed: 'T4',
            versionDetection: true,
            scanId: scan.id,
          });
          const risks = analyzeRisks(result.ports);
          updateScan(scan.id, {
            status: 'done',
            ports_json: JSON.stringify(result.ports),
            os_detection: result.osDetection,
            duration_ms: result.durationMs,
            raw_output: result.rawOutput.slice(-10000),
            risks_json: JSON.stringify(risks),
            finished_at: new Date().toISOString(),
          });
        } catch (err: any) {
          updateScan(scan.id, { status: 'error', raw_output: err.message, finished_at: new Date().toISOString() });
        }
        counter++;
        updateBatchScan(batchId, { completed: counter });
      })
    )
  ).finally(() => {
    updateBatchScan(batchId, { status: 'done' });
  });

  return NextResponse.json({ batchId, total: validTargets.length, status: 'running' });
}
