import type { GitHubFinding, KeyStatus, ValidatedKey } from '../types';
import { extractAndValidateKeys } from '../ai-discovery/ai-scanner';

/**
 * Lightweight live validation of an exposed key against the vendor API.
 * The key value is never returned — only the verdict.
 *
 * - OpenAI: GET /v1/models with the key as Bearer auth.
 * - Telegram: GET getMe with the token.
 * - Everything else: cannot be validated without using the key → 'unknown'.
 */
export async function validateKeyType(
  key: string,
  service: string,
): Promise<{ valid: boolean; status: KeyStatus }> {
  const normalized = (service || '').toLowerCase();

  if (normalized.includes('telegram') || /^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(key)) {
    return validateTelegramToken(key);
  }

  if (
    normalized.includes('openai') ||
    ((key.startsWith('sk-') || key.startsWith('sk-proj-')) && !key.startsWith('sk-ant-'))
  ) {
    return validateOpenAIKey(key);
  }

  // No safe way to check other vendors without actually using the key.
  return { valid: false, status: 'unknown' };
}

async function validateTelegramToken(token: string): Promise<{ valid: boolean; status: KeyStatus }> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      signal: AbortSignal.timeout(6000),
    });
    if (res.status === 200) {
      const body = await res.json().catch(() => null);
      if (body?.ok === true) return { valid: true, status: 'active' };
      return { valid: false, status: 'revoked' };
    }
    if (res.status === 401 || res.status === 404) {
      return { valid: false, status: 'revoked' };
    }
    return { valid: false, status: 'unknown' };
  } catch {
    return { valid: false, status: 'unknown' };
  }
}

async function validateOpenAIKey(key: string): Promise<{ valid: boolean; status: KeyStatus }> {
  try {
    const res = await fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(6000),
    });
    if (res.status === 200) return { valid: true, status: 'active' };
    if (res.status === 401) return { valid: false, status: 'revoked' };
    return { valid: false, status: 'unknown' };
  } catch {
    return { valid: false, status: 'unknown' };
  }
}

export async function scrapeEnvFiles(findings: GitHubFinding[]): Promise<ValidatedKey[]> {
  const allKeys: ValidatedKey[] = [];

  for (const finding of findings) {
    try {
      // Fetch raw content
      const rawUrl = finding.url
        .replace('github.com', 'raw.githubusercontent.com')
        .replace('/blob/', '/');

      const response = await fetch(rawUrl);
      if (!response.ok) continue;

      const content = await response.text();

      // Parse KEY=VALUE format
      const parsed = parseEnvContent(content);
      for (const { key, value } of parsed) {
        if (isAPIPattern(value)) {
          const masked = value.slice(0, 7) + '...' + value.slice(-4);
          allKeys.push({
            key: masked,
            service: identifyService(key, value),
            valid: false,
          });
        }
      }

      // Also try regex extraction for API keys not in KEY=VALUE format
      const extracted = extractAndValidateKeys(content);
      allKeys.push(...extracted);
    } catch {
      continue;
    }
  }

  return allKeys;
}

function parseEnvContent(content: string): Array<{ key: string; value: string }> {
  const result: Array<{ key: string; value: string }> = [];
  const lines = content.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || trimmed.length === 0) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    // Remove surrounding quotes
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key && value) result.push({ key, value });
  }
  return result;
}

function isAPIPattern(value: string): boolean {
  return /^sk-[A-Za-z0-9]{20,}/.test(value) ||
    /^sk-ant-[A-Za-z0-9]{20,}/.test(value) ||
    /^hf_[A-Za-z0-9]{20,}/.test(value) ||
    /^AIza[A-Za-z0-9_-]{20,}/.test(value) ||
    /^AKIA[A-Z0-9]{16,}/.test(value) ||
    /^r8_[A-Za-z0-9]{20,}/.test(value) ||
    /^pk_live_[A-Za-z0-9]{20,}/.test(value) ||
    /^sk_live_[A-Za-z0-9]{20,}/.test(value);
}

function identifyService(key: string, value: string): string {
  if (key.includes('OPENAI') || value.startsWith('sk-') && !value.includes('ant-')) return 'openai';
  if (key.includes('ANTHROPIC') || value.startsWith('sk-ant-')) return 'anthropic';
  if (key.includes('HUGGINGFACE') || value.startsWith('hf_')) return 'huggingface';
  if (key.includes('GEMINI') || value.startsWith('AIza')) return 'gemini';
  if (key.includes('AWS') || value.startsWith('AKIA')) return 'aws';
  if (key.includes('STRIPE') || value.startsWith('sk_live_') || value.startsWith('pk_live_')) return 'stripe';
  if (key.includes('REPLICATE') || value.startsWith('r8_')) return 'replicate';
  return 'unknown';
}
