import { NextRequest, NextResponse } from 'next/server';
import { scanForAIAPIs } from '@/lib/ai-discovery/ai-scanner';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { ip, port, ssl } = body;

  if (!ip || !port) {
    return NextResponse.json({ error: 'IP and port are required' }, { status: 400 });
  }

  try {
    const results = await scanForAIAPIs(ip, Number(port), Boolean(ssl));
    return NextResponse.json({ scanId: 'ai-' + Date.now(), results });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'AI discovery failed' }, { status: 500 });
  }
}
