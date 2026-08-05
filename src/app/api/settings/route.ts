import { NextRequest, NextResponse } from 'next/server';
import { getSetting, setSetting } from '@/lib/db';
import type { AppSettings } from '@/lib/types';

const SETTING_KEYS: (keyof AppSettings)[] = [
  'shodan_api_key',
  'github_token',
  'default_port_range',
  'throttle_max_per_second',
  'throttle_max_concurrent',
  'ai_discovery_enabled',
  'wordlist_custom',
];

export async function GET() {
  const settings: Partial<AppSettings> = {};
  for (const key of SETTING_KEYS) {
    const value = getSetting(key);
    if (value !== undefined) {
      if (key === 'github_token' || key === 'shodan_api_key') {
        (settings as any)[key] = value ? '****' + value.slice(-4) : '';
      } else {
        (settings as any)[key] = value;
      }
    }
  }
  return NextResponse.json(settings);
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const { key, value } = body;

  if (!key) {
    return NextResponse.json({ error: 'Key is required' }, { status: 400 });
  }

  setSetting(String(key), String(value ?? ''));
  return NextResponse.json({ success: true, key, value: String(value ?? '') });
}
