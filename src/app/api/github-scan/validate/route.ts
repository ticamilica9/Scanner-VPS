import { NextRequest, NextResponse } from 'next/server';
import { getSecret } from '@/lib/github-scanner/secret-store';
import { validateKeyLive } from '@/lib/github-scanner/github-env-scraper';

/**
 * On-demand key validation for GitHub scan findings.
 *
 * POST { keyType: string, value: string }
 *   - keyType — the finding's type (e.g. 'ai-api-key', 'aws-key').
 *   - value   — the finding's server-side id. The full unmasked key is resolved
 *               from the server-side secret store — the client never sends it.
 *
 * Response: { status: 'active' | 'revoked' | 'invalid' | 'unvalidatable',
 *             message: string }
 *
 * The full key is never returned in the response and never logged.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const { keyType, value } = body as { keyType?: string; value?: string };

  if (typeof value !== 'string' || !value.trim()) {
    return NextResponse.json(
      { status: 'unvalidatable', message: 'Missing finding reference.' },
      { status: 400 },
    );
  }

  const stored = getSecret(value.trim());
  if (!stored) {
    return NextResponse.json({
      status: 'unvalidatable',
      message: 'Full key is not available for server-side validation (findings are stored masked). Re-run the scan to re-register it.',
    });
  }

  try {
    const result = await validateKeyLive(stored.secret, stored.vendor, keyType ?? stored.type);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({
      status: 'unvalidatable',
      message: `Validation failed: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}
