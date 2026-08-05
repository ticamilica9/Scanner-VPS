import type { GitHubFinding, KeyStatus, ValidatedKey, ValidationResult } from '../types';
import { extractAndValidateKeys } from '../ai-discovery/ai-scanner';

/** Every validation request against a vendor API gets a hard 6s timeout. */
const VALIDATION_TIMEOUT_MS = 6000;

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

/* --------------------------------------------------------------------------
 * On-demand validation used by the /api/github-scan/validate endpoint.
 * Unlike `validateKeyType` (scan-time), this returns a verdict plus a
 * human-readable message. The key itself is never included in the result.
 * ------------------------------------------------------------------------ */

/**
 * Validate a full key against the real service based on its shape and vendor.
 * Order matters: sk-ant-* must be routed to Anthropic before the OpenAI sk-*
 * fallback, and AWS keys short-circuit to "unknown" (no safe validation).
 */
export async function validateKeyLive(
  key: string,
  vendor: string,
  type: string,
): Promise<ValidationResult> {
  const normalized = (vendor || '').toLowerCase();
  const keyType = (type || '').toLowerCase();

  // AWS access keys can't be verified without the paired secret key.
  if (keyType.includes('aws') || /^AKIA[A-Z0-9]{16,}$/.test(key)) {
    return {
      status: 'unvalidatable',
      message: 'Cannot validate an AWS access key without its secret key.',
    };
  }

  if (/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(key) || normalized.includes('telegram')) {
    return validateTelegramLive(key);
  }

  if (key.startsWith('sk-ant-') || normalized.includes('anthropic')) {
    return validateAnthropicKey(key);
  }

  if (key.startsWith('sk-') || key.startsWith('sk-proj-') || normalized.includes('openai')) {
    return validateOpenAILive(key);
  }

  if (key.startsWith('ghp_') || normalized.includes('github')) {
    return validateGitHubKey(key);
  }

  return {
    status: 'unvalidatable',
    message: `No validation method available for this key type (${type || vendor || 'unknown'}).`,
  };
}

async function validateOpenAILive(key: string): Promise<ValidationResult> {
  try {
    const res = await fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(VALIDATION_TIMEOUT_MS),
    });
    if (res.status === 200) return { status: 'active', message: 'Key is active (OpenAI /v1/models OK).' };
    if (res.status === 401) return { status: 'revoked', message: 'OpenAI rejected the key (401 Unauthorized).' };
    return {
      status: 'unvalidatable',
      message: `OpenAI returned an unexpected response (HTTP ${res.status}).`,
    };
  } catch {
    return { status: 'unvalidatable', message: 'OpenAI check timed out or failed to connect.' };
  }
}

async function validateAnthropicKey(key: string): Promise<ValidationResult> {
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-3-5-haiku-latest',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'ping' }],
      }),
      signal: AbortSignal.timeout(VALIDATION_TIMEOUT_MS),
    });
    if (res.status === 200) return { status: 'active', message: 'Key is active (Anthropic accepted it).' };
    if (res.status === 401) return { status: 'revoked', message: 'Anthropic rejected the key (401 invalid x-api-key).' };
    if (res.status === 400) {
      // Auth passes before request validation — a 400 means the key is valid.
      return { status: 'active', message: 'Key is active (Anthropic accepted it; request malformed).' };
    }
    return {
      status: 'unvalidatable',
      message: `Anthropic returned an unexpected response (HTTP ${res.status}).`,
    };
  } catch {
    return { status: 'unvalidatable', message: 'Anthropic check timed out or failed to connect.' };
  }
}

async function validateTelegramLive(token: string): Promise<ValidationResult> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      signal: AbortSignal.timeout(VALIDATION_TIMEOUT_MS),
    });
    if (res.status === 200) {
      const body = await res.json().catch(() => null);
      if (body?.ok === true) return { status: 'active', message: 'Bot token is active (getMe ok).' };
      return { status: 'invalid', message: 'Telegram answered but getMe did not return ok=true.' };
    }
    if (res.status === 401 || res.status === 404) {
      return { status: 'revoked', message: 'Telegram rejected the bot token (HTTP 401/404).' };
    }
    return {
      status: 'unvalidatable',
      message: `Telegram returned an unexpected response (HTTP ${res.status}).`,
    };
  } catch {
    return { status: 'unvalidatable', message: 'Telegram check timed out or failed to connect.' };
  }
}

async function validateGitHubKey(key: string): Promise<ValidationResult> {
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: { Authorization: `token ${key}`, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(VALIDATION_TIMEOUT_MS),
    });
    if (res.status === 200) return { status: 'active', message: 'Token is active (GitHub /user OK).' };
    if (res.status === 401) return { status: 'revoked', message: 'GitHub rejected the token (401 Unauthorized).' };
    if (res.status === 403) {
      return { status: 'unvalidatable', message: 'GitHub rate-limited the check (403). Try again later.' };
    }
    return {
      status: 'unvalidatable',
      message: `GitHub returned an unexpected response (HTTP ${res.status}).`,
    };
  } catch {
    return { status: 'unvalidatable', message: 'GitHub check timed out or failed to connect.' };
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
