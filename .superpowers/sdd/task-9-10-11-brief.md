# Tasks 9+10+11: AI Discovery + GitHub Scanner + Env Crawler

## Goal
Create 4 files across 3 new directories:

1. `src/lib/ai-discovery/ai-scanner.ts` — AI/LLM API detection (16 services)
2. `src/lib/github-scanner/github-search.ts` — GitHub code search for leaked secrets
3. `src/lib/github-scanner/github-env-scraper.ts` — Parse .env files from repos
4. `src/lib/env-crawler/env-crawler.ts` — Path brute-force + git exposure detection

## Code Reference

Read from: `docs/superpowers/plans/2025-08-05-scanner-vps-plan.md`

### ai-scanner.ts
Search for `## Step 1: Write \`src/lib/ai-discovery/ai-scanner.ts\`` in the plan. Copy the complete file with:
- `AI_ENDPOINTS` array (16 services: Ollama, OpenAI, Anthropic, vLLM, LocalAI, LM Studio, TextGen WebUI, Jan, KoboldCPP, TabbyAPI, HuggingFace TGI, ComfyUI, A1111, Open WebUI, NVIDIA Triton, LiteLLM)
- `scanForAIAPIs()`, `detectAIResponse()`, `tryListModels()`, `checkForExposedKeys()`, `extractAndValidateKeys()` functions

### github-search.ts
Search for `## Step 1: Write \`src/lib/github-scanner/github-search.ts\``. Copy:
- `BUILT_IN_QUERIES` object with 9 query categories
- `searchGitHub()` function using @octokit/rest
- Helper functions: `getSearchTerms()`, `classifyFinding()`

### github-env-scraper.ts
Search for `## Step 2: Write \`src/lib/github-scanner/github-env-scraper.ts\``. Copy:
- `scrapeEnvFiles()` function
- `parseEnvContent()`, `isAPIPattern()`, `identifyService()` helpers

### env-crawler.ts
Search for `## Step 1: Write \`src/lib/env-crawler/env-crawler.ts\``. Copy:
- `ENV_PATHS`, `GIT_PATHS`, `DIR_PATHS`, `LOG_PATHS` arrays
- `crawlForEnvFiles()` function with all 4 phases

## Steps

### 1. Create directories
```powershell
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\lib\ai-discovery"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\lib\github-scanner"
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\lib\env-crawler"
```

### 2. Write all 4 files with code from plan

### 3. Verify
```powershell
cd "C:\Users\activ\Projects\Scanner VPS"
npx tsc --noEmit
```
Fix any type errors. Known type constraints:
- AIAPIResult, ValidatedKey, GitHubFinding, EnvFinding are in src/lib/types.ts
- `extractAndValidateKeys` is in ai-scanner.ts (imported by github-env-scraper.ts and env-crawler.ts)

### 4. Commit
```bash
cd "/c/Users/activ/Projects/Scanner VPS"
git add src/lib/ai-discovery/ src/lib/github-scanner/ src/lib/env-crawler/
git commit -m "feat: add AI discovery, GitHub scanner, and env crawler modules"
```
