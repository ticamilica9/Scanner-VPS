import { NextRequest, NextResponse } from 'next/server';
import { searchGitHub } from '@/lib/github-scanner/github-search';
import { getSetting } from '@/lib/db';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { query, patterns, maxResults, githubToken } = body;

  // Fall back to the GitHub token stored in Settings when the request does not
  // carry one (the page can also send its own token per request).
  const token = githubToken || getSetting('github_token') || undefined;

  try {
    const findings = await searchGitHub({
      query,
      patterns,
      maxResults: maxResults ? Number(maxResults) : undefined,
      githubToken: token,
    });
    return NextResponse.json({ scanId: 'github-' + Date.now(), findings });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'GitHub search failed' }, { status: 500 });
  }
}
