import { NextRequest, NextResponse } from 'next/server';
import { getScan, deleteScan } from '@/lib/db';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = getScan(id);
  if (!scan) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(scan);
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  deleteScan(id);
  return NextResponse.json({ success: true });
}
