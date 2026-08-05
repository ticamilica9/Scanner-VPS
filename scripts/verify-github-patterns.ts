/**
 * Pipeline verification for the EnvScanner-level GitHub scanner.
 * Mocks the GitHub search/content APIs via global fetch and exercises
 * searchGitHub() end-to-end: query selection, line matching, enrichment,
 * masking and AI validation.
 *
 * Run: npx tsx scripts/verify-github-patterns.ts
 */
import { searchGitHub } from "../src/lib/github-scanner/github-search";

const ENV_CONTENT = [
  "TELEGRAM_BOT_TOKEN=1234567890:AAH4r8K9xZvQwErTyUiOpAsDfGhJkLzXcVbNm",
  "GROQ_API_KEY=gsk_1234567890abcdefghijklmnopqrstuvwxyzABCDE",
  "JWT_SECRET=supersecretjwtvalue123",
  "EMAIL_PASSWORD=emailpass123",
  "ZAI_API_KEY=zai_live_1234567890abcdef",
  "OPENAI_API_KEY=sk-proj-abcdefghijklmnopqrstuvwxyz1234567890",
  "BITCOIN_PRIVATE_KEY=L1xY2zW3vU4tS5rQ6pO7nM8lK9jI0hGfEdCbAaZzXcVvBbNnMm",
  "mongodb+srv://admin:dbpass123@cluster0.example.net/db?retryWrites=true",
  "USERNAME=admin",
  "PASSWORD=sup3rSecretPass",
  "API_TOKEN=generic-token-value-12345",
].join("\n");

const QUERIES: { q: string; expectType: string; expectCategory: string; expectVendor: string }[] = [
  { q: '"TELEGRAM_BOT_TOKEN"', expectType: "telegram-token", expectCategory: "token", expectVendor: "Telegram" },
  { q: '"GROQ_API_KEY"', expectType: "groq-key", expectCategory: "api_key", expectVendor: "Groq" },
  { q: '"JWT_SECRET="', expectType: "jwt-secret", expectCategory: "secret_key", expectVendor: "JWT" },
  { q: '"EMAIL_PASSWORD"', expectType: "email-credential", expectCategory: "credentials", expectVendor: "Email" },
  { q: '"BITCOIN_PRIVATE_KEY"', expectType: "bitcoin-key", expectCategory: "crypto", expectVendor: "Bitcoin" },
  { q: '"ZAI_API_KEY"', expectType: "zai-key", expectCategory: "api_key", expectVendor: "Z.AI" },
  { q: '"mongodb+srv://" "password"', expectType: "mongo-uri", expectCategory: "database_password", expectVendor: "MongoDB" },
  { q: '"TOKEN ="', expectType: "generic-token", expectCategory: "token", expectVendor: "Unknown" },
  { q: '"USERNAME=" "PASSWORD="', expectType: "login-credential", expectCategory: "credentials", expectVendor: "Unknown" },
  { q: '"OPENAI_API_KEY" "sk-"', expectType: "ai-api-key", expectCategory: "api_key", expectVendor: "OpenAI" },
];

let searchCalls = 0;
let contentCalls = 0;
let telegramCalls = 0;
let openaiCalls = 0;

(globalThis as any).fetch = async (url: string | URL, init?: RequestInit) => {
  const u = String(url);

  if (u.includes("api.github.com/search/code")) {
    searchCalls++;
    return new Response(
      JSON.stringify({
        total_count: 1,
        items: [
          {
            repository: { full_name: "test/leaked-env" },
            path: "config/.env",
            html_url: "https://github.com/test/leaked-env/blob/main/config/.env",
            url: "https://raw.githubusercontent.com/test/leaked-env/main/config/.env",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  if (u.includes("raw.githubusercontent.com")) {
    contentCalls++;
    return new Response(ENV_CONTENT, { status: 200 });
  }

  if (u.includes("api.telegram.org")) {
    telegramCalls++;
    return new Response(JSON.stringify({ ok: true, result: { id: 12345, username: "test_bot" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (u.includes("api.openai.com")) {
    openaiCalls++;
    return new Response(JSON.stringify({ error: { message: "Invalid key" } }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response("not mocked: " + u, { status: 404 });
};

let failures = 0;

async function run() {
  for (const { q, expectType, expectCategory, expectVendor } of QUERIES) {
    const { findings } = await searchGitHub({
      query: q,
      maxResults: 5,
      githubToken: "ghp_mocktoken123",
    });

    // A query can match several lines of the env file (OR-matched terms), so
    // find the finding of the expected type rather than assuming findings[0].
    const f = findings.find((x) => x.type === expectType);
    const ok =
      !!f &&
      f.type === expectType &&
      f.category === expectCategory &&
      f.vendor === expectVendor;

    if (!ok) {
      failures++;
      console.log(`FAIL query=${q}`);
      console.log(`  expected type=${expectType} category=${expectCategory} vendor=${expectVendor}`);
      console.log(`  got      ${JSON.stringify(findings, null, 2)}`);
      continue;
    }

    // Extra assertions for specific findings.
    if (expectType === "telegram-token") {
      const statusOk = f.status === "active" && f.ai_validated === true;
      const maskedOk = f.maskedValue === "123456***VbNm";
      if (!statusOk || !maskedOk) {
        failures++;
        console.log(`FAIL telegram validation/masking status=${f.status} validated=${f.ai_validated} masked=${f.maskedValue}`);
        continue;
      }
    }
    if (expectType === "ai-api-key") {
      if (f.status !== "revoked" || f.ai_validated !== true) {
        failures++;
        console.log(`FAIL openai validation status=${f.status} validated=${f.ai_validated}`);
        continue;
      }
    }
    if (expectType === "mongo-uri") {
      if (f.maskedValue !== "dbpa***") {
        failures++;
        console.log(`FAIL mongo masking masked=${f.maskedValue}`);
        continue;
      }
      if (f.keyName !== undefined) {
        failures++;
        console.log(`FAIL mongo keyName should be undefined, got ${f.keyName}`);
        continue;
      }
    }
    if (expectType === "generic-token") {
      if (f.keyName !== "API_TOKEN" || f.maskedValue !== "generi***2345") {
        failures++;
        console.log(`FAIL generic token extraction keyName=${f.keyName} masked=${f.maskedValue}`);
        continue;
      }
    }
    if (expectType === "bitcoin-key") {
      if (f.maskedValue !== "L1xY2z***NnMm") {
        failures++;
        console.log(`FAIL bitcoin masking masked=${f.maskedValue}`);
        continue;
      }
    }

    console.log(`PASS ${q} -> type=${f.type} category=${f.category} vendor=${f.vendor} risk=${f.risk} status=${f.status} masked=${f.maskedValue}`);
  }

  console.log("\n--- counters ---");
  console.log(`search calls: ${searchCalls} (expected ${QUERIES.length})`);
  console.log(`content calls: ${contentCalls} (expected ${QUERIES.length})`);
  console.log(`telegram validation calls: ${telegramCalls} (expected >= 1)`);
  console.log(`openai validation calls: ${openaiCalls} (expected >= 1)`);

  // The 'TOKEN =' query can also match the TELEGRAM_BOT_TOKEN line, which
  // legitimately triggers a second Telegram getMe validation.
  if (
    searchCalls !== QUERIES.length ||
    contentCalls !== QUERIES.length ||
    telegramCalls < 1 ||
    openaiCalls < 1
  ) {
    failures++;
    console.log("FAIL: unexpected call counts");
  }

  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECKS FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

run().catch((e) => {
  console.error("Script error:", e);
  process.exit(1);
});
