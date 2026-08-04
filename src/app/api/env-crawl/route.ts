import { NextRequest, NextResponse } from 'next/server';
import { crawlForEnvFiles } from '@/lib/env-crawler/env-crawler';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { ip, port, ssl } = body;

  if (!ip || !port) {
    return NextResponse.json({ error: 'IP and port are required' }, { status: 400 });
  }

  try {
    const findings = await crawlForEnvFiles(ip, Number(port), Boolean(ssl));
    return NextResponse.json({ findings });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Env crawl failed' }, { status: 500 });
  }
}
