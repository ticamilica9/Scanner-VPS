import { NextRequest, NextResponse } from 'next/server';
import { exportJSON } from '@/lib/export';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get('ids')?.split(',') || [];
  const json = exportJSON(ids);
  return new NextResponse(json, {
    headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename=scans.json' },
  });
}
