# Key Validation + Result Sections — GitHub Scanner

Status: **DONE** — implemented, typechecked, built, and verified end-to-end against the live app (including real vendor API calls).

## What was built

### 1. Validation API endpoint — `src/app/api/github-scan/validate/route.ts` (NEW)
- `POST { keyType, value }` where `value` is the finding's **server-side id** — the full key is resolved from the server-side secret store and never travels to or from the client.
- Vendor routing (order matters):
  - **OpenAI** (`sk-…`): `GET https://api.openai.com/v1/models` — 200 → `active`, 401 → `revoked`
  - **Anthropic** (`sk-ant-…`): `POST https://api.anthropic.com/v1/messages` (minimal ping body) — 200/400 → `active`, 401 → `revoked`
  - **Telegram** (bot token): `GET https://api.telegram.org/bot<token>/getMe` — 200 ok=true → `active`, 401/404 → `revoked`
  - **GitHub** (`ghp_…`): `GET https://api.github.com/user` — 200 → `active`, 401 → `revoked`, 403 → `unvalidatable` (rate limit)
  - **AWS** (`AKIA…`): `unvalidatable` — "cannot validate without the secret key"
  - **Everything else**: `unvalidatable` with a reason
- Every request is hard-timed out at 6 s (`AbortSignal.timeout(6000)`). Response is `{ status: 'active'|'revoked'|'invalid'|'unvalidatable', message }`; the key itself is never returned.

### 2. Server-side secret store — `src/lib/github-scanner/secret-store.ts` (NEW)
- In-memory `Map<findingId, { secret, vendor, type }>`; bounded at 2000 entries (oldest evicted); cleared on "Delete All" / `liveScanManager.clearFindings()`.
- Findings are registered in `runSearchPass` **before** `rawSecret` is stripped, keyed by a new stable `id` field added to `GitHubFinding` (`buildFinding`). Fallback (unfetchable) findings get an id too, but no secret.

### 3. Result sections — `src/components/github/github-scan-results.tsx`
- Findings grouped into collapsible sections with emoji headers + count badges, in fixed order:
  `🤖 AI API Keys` → `🗄️ Database Credentials` → `🔑 Generic Secrets` (catch-all: JWT, tokens, passwords, Stripe, crypto, private keys) → `📧 Email & Messaging` (SMTP, email, Telegram, webhooks) → `☁️ Cloud Keys` (AWS/GCP/Azure).
- Classification is vendor/type/prefix based (`sectionForFinding`); empty sections are hidden; sections respect the existing filters.

### 4. Per-card "Validate" button
- Small ghost button on each card: spinner + "Checking…" while in flight; disabled when the finding has no server-side key.
- Verdict renders on the card: status badge flips to **Active ✅** (green) / **Revoked ❌** (red) / **Invalid** (gray) / Unknown, plus the human-readable message line under the header.
- `KeyStatus` extended with `'invalid'`; masked values remain masked in the UI.

### 5. Bulk validation
- "Validate All" button at the top of results + live progress (`Validating 5/21…`); validates all unchecked keys sequentially with 150 ms throttling; button disabled while running. State lives in `src/app/github-scan/page.tsx` (`validated` map, `validating` ids, `validationProgress`) and is passed to the results component; cleared on new scans / delete-all.

## Pre-existing bug found and fixed
`TOKEN_VALUE_RE` in `github-search.ts` was a **non-capturing** group `(?:…)` while `extractSecretParts` read `tokenMatch[1]` — every embedded token-shaped key (sk-…, gsk_…, telegram bot tokens, AKIA…, WIF keys) silently yielded `maskedValue: ""` and was never validated or registered. Changed to a capturing group; embedded tokens now extract, mask, and register correctly. (Verified: `"telegram_bot_token": "123456789:ASZFACFyZdgPAA-55-jqUU-Jimlql0NIlSC"` → masked `123456***IlSC`.)

## Verification performed
- `npx tsc --noEmit` — clean. `npm run build` — clean; `/api/github-scan/validate` registered.
- Integration smoke test (bundled with esbuild, then removed): secret-store roundtrip/eviction/clear; `validateKeyLive` against **real** APIs with fake keys — OpenAI/Anthropic/Telegram/GitHub all returned 401 → `revoked`; AWS/Groq → `unvalidatable`; `sk-ant-` routes to Anthropic, not OpenAI; verdict payloads never contain the key. 12/12 passed.
- Live app on `127.0.0.1:3001` (new build) driven via Playwright:
  - Real scan → sections rendered (`🔑 Generic Secrets 2`, `📧 Email & Messaging 19`) with count badges; collapse/expand works.
  - "Validate All" → `Validating 20/21…` progress, sequential calls, verdicts applied to all cards.
  - Per-card Validate on a finding with a real stored token → badge flipped to `Revoked ❌` with message "Telegram rejected the bot token (HTTP 401/404)." — full server-store → real Telegram API → UI round trip.
- User's server on `127.0.0.1:3000` was running a stale build (404 on the new route); restarted it against the new build — validate endpoint responds correctly there too.

## Files changed
- NEW `src/app/api/github-scan/validate/route.ts`
- NEW `src/lib/github-scanner/secret-store.ts`
- MOD `src/lib/types.ts` — `KeyStatus + 'invalid'`, `GitHubFinding.id`, `ValidationResult`
- MOD `src/lib/github-scanner/github-search.ts` — finding ids, secret registration, `clearFindings` clears store, token regex fix
- MOD `src/lib/github-scanner/github-env-scraper.ts` — `validateKeyLive` + Anthropic/GitHub/AWS validators
- MOD `src/components/github/github-scan-results.tsx` — sections, per-card validate, Validate All, props
- MOD `src/app/github-scan/page.tsx` — validation state, `validateFinding`, `validateAll`, props

## Notes / limitations
- Scan-time AI validation (`validateKeyType`) is unchanged and still only covers OpenAI/Telegram; the new endpoint is the richer on-demand path.
- The secret store is process-local: findings from a previous server run can't be validated ("Full key is not available…") — re-run the scan to re-register. Client handles this gracefully with an informative verdict.
- Live scans reuse the same registration path, so streamed findings are immediately validatable.
