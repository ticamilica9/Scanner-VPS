import { NextRequest, NextResponse } from 'next/server';
import { searchGitHub } from '@/lib/github-scanner/github-search';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { query, patterns, maxResults, githubToken } = body;

  try {
    const findings = await searchGitHub({
      query,
      patterns,
      maxResults: maxResults ? Number(maxResults) : undefined,
      githubToken,
    });
    return NextResponse.json({ scanId: 'github-' + Date.now(), findings });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'GitHub search failed' }, { status: 500 });
  }
}
