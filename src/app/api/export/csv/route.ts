import { NextRequest, NextResponse } from 'next/server';
import { exportCSV } from '@/lib/export';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get('ids')?.split(',') || [];
  const csv = exportCSV(ids);
  return new NextResponse(csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename=scans.csv' },
  });
}
