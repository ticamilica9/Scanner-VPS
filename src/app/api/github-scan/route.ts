import { NextRequest, NextResponse } from 'next/server';
import { searchGitHub, liveScanManager } from '@/lib/github-scanner/github-search';
import { getSetting } from '@/lib/db';

/**
 * GitHub scan API.
 *
 * POST { mode: 'once'  } — one-time scan (default), returns findings as JSON.
 * POST { mode: 'live'  } — starts the continuous LiveScanManager; findings and
 *                          stats are streamed over /api/github-scan/stream.
 * POST { mode: 'stop'  } — stops the running live scan.
 * POST { mode: 'clear' } — clears findings collected by the live scan.
 * GET                     — current live scan stats + findings.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const { query, patterns, maxResults, githubToken, mode } = body;

  const token = githubToken || getSetting('github_token') || undefined;

  try {
    if (mode === 'live') {
      const scanId = 'github-' + Date.now();
      const { started } = liveScanManager.start({
        scanId,
        query,
        patterns,
        maxResults: maxResults ? Number(maxResults) : undefined,
        githubToken: token,
      });
      return NextResponse.json({
        scanId,
        live: true,
        started,
        stats: liveScanManager.getStats(),
      });
    }

    if (mode === 'stop') {
      liveScanManager.stop();
      await liveScanManager.waitForStop();
      return NextResponse.json({ stopped: true, stats: liveScanManager.getStats() });
    }

    if (mode === 'clear') {
      // Reset the manager's collected findings (kept in memory), scan keeps running.
      liveScanManager.clearFindings();
      return NextResponse.json({ cleared: true });
    }

    // mode === 'once' (default) — one-time scan.
    const { findings } = await searchGitHub({
      query,
      patterns,
      maxResults: maxResults ? Number(maxResults) : undefined,
      githubToken: token,
    });
    return NextResponse.json({ scanId: 'github-' + Date.now(), findings });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'GitHub search failed' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    stats: liveScanManager.getStats(),
    findings: liveScanManager.getFindings(),
  });
}
