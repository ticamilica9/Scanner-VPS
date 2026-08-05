import { NextRequest, NextResponse } from 'next/server';
import { listScans } from '@/lib/db';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const limit = searchParams.get('limit') ? Number(searchParams.get('limit')) : undefined;
  const offset = searchParams.get('offset') ? Number(searchParams.get('offset')) : undefined;
  const status = searchParams.get('status') || undefined;
  const scanType = searchParams.get('scan_type') || undefined;
  const batchId = searchParams.get('batch_id') || undefined;

  const scans = listScans({ limit, offset, status, scan_type: scanType, batch_id: batchId });
  return NextResponse.json({ scans, total: scans.length });
}
