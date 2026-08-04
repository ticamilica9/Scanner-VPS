import { NextRequest, NextResponse } from 'next/server';
import { createBatchScan, createScan, updateScan, updateBatchScan } from '@/lib/db';
import { startNmapScan } from '@/lib/scanner/nmap';
import { analyzeRisks } from '@/lib/risk-analyzer';
import { Throttler } from '@/lib/discovery/throttler';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { targets, name, portRange, maxConcurrent } = body;

  if (!targets || !Array.isArray(targets) || targets.length === 0) {
    return NextResponse.json({ error: 'Targets array is required' }, { status: 400 });
  }

  const batchId = createBatchScan({
    name: name || 'Batch Scan',
    targets,
    total: targets.length,
  });

  const throttler = new Throttler(5, maxConcurrent || 3);

  // Scan all targets with throttling
  Promise.all(
    targets.map((target: string) =>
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
        updateBatchScan(batchId, { completed: targets.indexOf(target) + 1 });
      })
    )
  ).finally(() => {
    updateBatchScan(batchId, { status: 'done' });
  });

  return NextResponse.json({ batchId, total: targets.length, status: 'running' });
}
