import { NextRequest, NextResponse } from 'next/server';
import { checkSSH } from '@/lib/credential-check/ssh';
import { checkMySQL, checkPostgres } from '@/lib/credential-check/databases';
import { checkRedis } from '@/lib/credential-check/redis';
import { checkFTP } from '@/lib/credential-check/ftp';
import { checkHTTPBasic } from '@/lib/credential-check/http-basic';
import { parseWordlist } from '@/lib/credential-check/wordlist';
import { getSetting } from '@/lib/db';
import type { CredResult } from '@/lib/types';

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { ip, ports } = body;

  if (!ip || !ports) {
    return NextResponse.json({ error: 'IP and ports are required' }, { status: 400 });
  }

  const customWordlist = getSetting('wordlist_custom');
  const wordlist = parseWordlist(customWordlist || undefined);
  const results: CredResult[] = [];

  for (const portEntry of ports) {
    const { port, service } = portEntry;

    switch (service) {
      case 'ssh':
        results.push(await checkSSH(ip, port, wordlist));
        break;
      case 'mysql':
        results.push(await checkMySQL(ip, port, wordlist));
        break;
      case 'postgresql':
        results.push(await checkPostgres(ip, port, wordlist));
        break;
      case 'redis':
        results.push(await checkRedis(ip, port));
        break;
      case 'ftp':
        results.push(await checkFTP(ip, port, wordlist));
        break;
      case 'http':
      case 'https':
        results.push(await checkHTTPBasic(ip, port, service === 'https', wordlist));
        break;
      default:
        results.push({
          service,
          port,
          status: 'skipped',
          attempts: 0,
          duration_ms: 0,
        });
    }
  }

  return NextResponse.json({ ip, results });
}
