import { NextRequest, NextResponse } from 'next/server';
import { createScan, updateScan } from '@/lib/db';
import { startNmapScan } from '@/lib/scanner/nmap';
import { analyzeRisks } from '@/lib/risk-analyzer';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { target, portRange, scanType, speed, osDetection, versionDetection, scriptScan } = body;

  if (!target) {
    return NextResponse.json({ error: 'Target is required' }, { status: 400 });
  }

  const scan = createScan({
    target,
    port_range: portRange || '1-1000',
    scan_type: 'single',
  });

  // Start scan in background
  startNmapScan(target, {
    portRange: portRange || '1-1000',
    scanType: scanType || 'tcp',
    speed: speed || 'T4',
    osDetection: osDetection || false,
    versionDetection: versionDetection !== false,
    scriptScan: scriptScan || false,
    scanId: scan.id,
  })
    .then((result) => {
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
    })
    .catch((err) => {
      updateScan(scan.id, {
        status: 'error',
        raw_output: err.message,
        finished_at: new Date().toISOString(),
      });
    });

  return NextResponse.json({ id: scan.id, status: 'running' });
}
