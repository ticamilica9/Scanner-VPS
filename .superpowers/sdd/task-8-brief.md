# Task 8: Risk Analyzer + GeoIP

## Goal
Create `src/lib/risk-analyzer.ts` and `src/lib/geoip.ts`.

## Context
Working dir: C:\Users\activ\Projects\Scanner VPS
Types: DiscoveredPort, CredResult, Risk from src/lib/types.ts

## Step 1: Read the code from the plan

File: `docs/superpowers/plans/2025-08-05-scanner-vps-plan.md`

### risk-analyzer.ts
Search for `## Step 1: Write \`src/lib/risk-analyzer.ts\`` in the plan. Copy the complete function including the RISK_RULES array with all ~25 rules (SSH, RDP, MySQL, PostgreSQL, Redis, MongoDB, FTP, Telnet, Elasticsearch, Memcached, SMTP, SNMP, Ollama, vLLM, LM Studio, A1111, Open WebUI, ComfyUI, KoboldCPP).

### geoip.ts
Search for `## Step 2: Write \`src/lib/geoip.ts\`` in the plan. Copy the `lookupIP` and `getProviderFromIP` functions using geoip-lite.

## Step 2: Verify

```powershell
cd "C:\Users\activ\Projects\Scanner VPS"
npx tsc --noEmit
```

## Step 3: Commit

```bash
cd "/c/Users/activ/Projects/Scanner VPS"
git add src/lib/risk-analyzer.ts src/lib/geoip.ts
git commit -m "feat: add risk analyzer and GeoIP lookup"
```
