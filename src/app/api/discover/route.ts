import { NextRequest, NextResponse } from 'next/server';
import { generateRandomIPs } from '@/lib/discovery/ip-generator';
import { Throttler } from '@/lib/discovery/throttler';
import { startMasscan } from '@/lib/scanner/masscan';
import { streamManager } from '@/lib/scanner/stream-manager';
import { createDiscovery } from '@/lib/db';
import { classifyTarget } from '@/lib/discovery/classifier';
import { analyzeRisks } from '@/lib/risk-analyzer';
import type { DiscoveredPort } from '@/lib/types';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { count, provider, ports, rate, throttleMax } = body;

  const ipCount = Math.min(count || 50, 500); // Cap at 500
  const ips = generateRandomIPs(ipCount, { provider: provider || 'all' });

  const throttler = new Throttler(throttleMax || 10, 5);
  const scanId = 'discover-' + Date.now();

  // Run discovery in background
  (async () => {
    const masscanResult = await startMasscan(ips, {
      ports: ports || '22,80,443,3306,5432,6379,27017,8080,8443,11434,8000,3000,8188',
      rate: rate || 1000,
      scanId,
    });

    for (const { ip, ports: openPorts } of masscanResult.discoveries) {
      const classification = classifyTarget(ip, openPorts);
      const risks = analyzeRisks(openPorts);

      for (const port of openPorts) {
        const id = createDiscovery({
          ip,
          port: port.port,
          service: port.service,
          version: port.version,
          risks_json: JSON.stringify(risks),
        });
        streamManager.emitLine(scanId, JSON.stringify({
          id, ip, port: port.port, service: port.service,
          classification: classification.classification,
          tags: classification.tags,
        }));
      }
    }

    streamManager.completeScan(scanId, { total: masscanResult.discoveries.length });
  })();

  return NextResponse.json({
    scanId,
    ipCount,
    ips: ips.slice(0, 10), // Show first 10 for preview
    status: 'running',
  });
}
