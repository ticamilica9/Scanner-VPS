import { NextRequest } from 'next/server';
import { streamManager } from '@/lib/scanner/stream-manager';

/**
 * SSE stream for live GitHub scans. Connect after POST /api/github-scan
 * with mode 'live' using the returned scanId. Events:
 *   { type: 'finding', data: GitHubFinding } — a key found during scanning
 *   { type: 'stats',   data: GitHubScanStats } — periodic live counters
 *   { type: 'complete', data: GitHubScanStats } — scan stopped/finished
 *   { type: 'error',   data: string }
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const scanId = searchParams.get('scanId') || 'github-live';

  const stream = streamManager.getStream(scanId);
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
