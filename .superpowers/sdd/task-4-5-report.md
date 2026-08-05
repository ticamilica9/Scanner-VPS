# Task 4+5 Report: Nmap + Masscan scanner wrappers

## Status: COMPLETE

## What was done
Created both scanner wrappers exactly as specified in the brief:

1. **`src/lib/scanner/nmap.ts`** — child_process wrapper around `nmap`
   - `NmapOptions` interface (portRange, scanType, speed, osDetection, versionDetection, scriptScan, scanId)
   - `startNmapScan(target, options)` — spawns `nmap`, streams stdout lines via `streamManager.emitLine`, emits errors on failure with no output, parses result and completes the scan via `streamManager.completeScan`
   - `buildNmapArgs` — maps options to CLI args (speed `-T4` default, `--top-ports` for `top-100`/`top-1000`, `-sS`/`-sU`, `-sV` default on, `-O`, `--script default`)
   - `parseNmapOutput` — regex-parses open/closed/filtered ports and OS detection into `NmapResult`

2. **`src/lib/scanner/masscan.ts`** — child_process wrapper around `masscan` with graceful fallback
   - `MasscanOptions` interface (ports, rate, scanId)
   - `startMasscan(targets, options)` — spawns `masscan` with `--open-only -oJ -` (JSON lines output), emits a `[warn] masscan failed or not installed — falling back to nmap` line and resolves an empty result when masscan exits non-zero without output, and resolves an empty result on spawn `error` (not installed)
   - `parseMasscanOutput` — parses JSON-lines format into `{ ip, ports }[]` discoveries

## Dependencies verified
- `src/lib/scanner/stream-manager.ts` exists and exports `streamManager` (EventEmitter singleton with `emitLine`, `completeScan`, `emitError`) — matches usage.
- `src/lib/types.ts` defines `DiscoveredPort`, `NmapResult`, `MasscanResult` — all type imports resolve.

## Verification
- `npx tsc --noEmit` — **passed with no errors** (in `C:\Users\activ\Projects\Scanner VPS`).

## Commit
- `621864c` — `feat: add nmap and masscan scanner wrappers`
- Only the two new files staged (159 insertions, 2 files changed).
- Note: local branch is `master` (pre-existing), not `main`.
