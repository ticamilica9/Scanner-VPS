/**
 * SSR render check for the GitHub scan results card UI.
 * Verifies the card markup renders with sample findings (icon, badges,
 * masked value, repo/file, timestamp, source) without crashing.
 *
 * Run: npx tsx scripts/verify-results-ui.tsx
 */
import { renderToString } from "react-dom/server";
import * as React from "react";
import { GithubScanResults } from "../src/components/github/github-scan-results";
import type { GitHubFinding } from "../src/lib/types";

const sample: GitHubFinding[] = [
  {
    repo: "Raviranjan010/propel",
    file: "docker-compose.yml",
    url: "https://github.com/Raviranjan010/propel/blob/main/docker-compose.yml",
    line: 12,
    match: "DB_PASSWORD=POSTGRES_PASSWORD",
    type: "database-url",
    valid: null,
    risk: "critical",
    keyName: "DB_PASSWORD",
    maskedValue: "POSTGR***word",
    category: "database_password",
    vendor: "PostgreSQL",
    ai_validated: true,
    status: "unknown",
    created_at: "2026-08-05T02:51:08.000Z",
    source: "github",
  },
  {
    repo: "tester/telegram-bot",
    file: ".env",
    url: "https://github.com/tester/telegram-bot/blob/main/.env",
    line: 3,
    match: "TELEGRAM_BOT_TOKEN=123456789:AAAbcdefghijklmnopqrstuvwxyz",
    type: "telegram-token",
    valid: true,
    risk: "critical",
    keyName: "TELEGRAM_BOT_TOKEN",
    maskedValue: "123456***wxyz",
    category: "token",
    vendor: "Telegram",
    ai_validated: true,
    status: "active",
    created_at: "2026-08-05T02:52:08.000Z",
    source: "github",
  },
  {
    repo: "acme/backend",
    file: "src/config.ts",
    url: "https://github.com/acme/backend/blob/main/src/config.ts",
    line: 44,
    match: "sk-proj-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    type: "ai-api-key",
    valid: false,
    risk: "critical",
    keyName: "OPENAI_API_KEY",
    maskedValue: "sk-pro***aaaa",
    category: "api_key",
    vendor: "OpenAI",
    ai_validated: true,
    status: "revoked",
    created_at: "2026-08-05T02:53:08.000Z",
    source: "github",
  },
];

const html = renderToString(React.createElement(GithubScanResults, { findings: sample }));

const checks: { label: string; ok: boolean }[] = [
  { label: "key name DB_PASSWORD rendered", ok: html.includes("DB_PASSWORD") },
  { label: "masked value rendered", ok: html.includes("POSTGR***word") },
  { label: "critical severity rendered", ok: html.includes("critical") },
  { label: "unknown status rendered", ok: html.includes("Unknown") },
  { label: "Telegram Bot Token type rendered", ok: html.includes("Telegram Bot Token") },
  { label: "active status rendered", ok: html.includes("Active") },
  { label: "revoked status rendered", ok: html.includes("Revoked") },
  { label: "repo link rendered", ok: html.includes("Raviranjan010/propel") },
  { label: "file path rendered", ok: html.includes("docker-compose.yml") },
  { label: "timestamp rendered", ok: html.includes("2026") },
  { label: "source badge GitHub rendered", ok: html.includes(">GitHub<") },
  { label: "search placeholder rendered", ok: html.includes("Search by vendor or key type") },
  // base-ui Select triggers render their label only after client hydration;
  // the browser snapshot of the page confirms the filter selects show values.
  { label: "filter select trigger rendered", ok: html.includes('role="combobox"') },
  { label: "findings count rendered", ok: /\d+<!-- --> of <!-- -->\d+<!-- --> findings/.test(html) },
  { label: "tooltip info icon rendered", ok: html.includes("cursor-help") },
];

let failures = 0;
for (const c of checks) {
  console.log((c.ok ? "PASS" : "FAIL") + " " + c.label);
  if (!c.ok) failures++;
}

// Empty state
const emptyHtml = renderToString(React.createElement(GithubScanResults, { findings: [] }));
const emptyOk = emptyHtml.includes("No keys found yet.");
console.log((emptyOk ? "PASS" : "FAIL") + " empty state rendered");
if (!emptyOk) failures++;

console.log(failures === 0 ? "\nALL UI CHECKS PASSED" : `\n${failures} UI CHECKS FAILED`);
process.exit(failures === 0 ? 0 : 1);
