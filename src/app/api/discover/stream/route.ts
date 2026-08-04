import { NextRequest } from 'next/server';
import { streamManager } from '@/lib/scanner/stream-manager';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const scanId = searchParams.get('scanId') || 'discover';

  // Find the actual scan in streamManager
  const stream = streamManager.getStream(scanId);
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
