import { NextResponse } from 'next/server';
import { liveScanManager } from '@/lib/github-scanner/github-search';

/** Current live-scan stats (used by the dashboard). */
export async function GET() {
  return NextResponse.json({ stats: liveScanManager.getStats() });
}
