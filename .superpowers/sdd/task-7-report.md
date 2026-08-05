# Task 7 Report: Credential check modules

## Status: DONE

## What was done

Created all 6 files in `src/lib/credential-check/` with code copied from the plan (`docs/superpowers/plans/2025-08-05-scanner-vps-plan.md`, Task 7, Steps 1-6):

1. `src/lib/credential-check/wordlist.ts` — `DEFAULT_WORDLIST` array + `parseWordlist(custom?)` function (Step 1)
2. `src/lib/credential-check/ssh.ts` — `checkSSH(ip, port, wordlist)` using `ssh2` Client, sequential credential attempts with 5s timeout per try (Step 2)
3. `src/lib/credential-check/databases.ts` — `tcpConnect` helper + `checkMySQL(ip, port, wordlist)` + `checkPostgres(ip, port, wordlist)` (Step 3)
4. `src/lib/credential-check/redis.ts` — `checkRedis(ip, port)` PING/INFO test over raw TCP (Step 4)
5. `src/lib/credential-check/ftp.ts` — `checkFTP(ip, port, wordlist)` anonymous login test + wordlist attempts via `basic-ftp` (Step 5)
6. `src/lib/credential-check/http-basic.ts` — `checkHTTPBasic(ip, port, ssl, wordlist)` with `ADMIN_PATHS` array, HTTP Basic auth on admin paths via `fetch` (Step 6)

## Deviation from plan (1, required for compilation)

- `src/lib/credential-check/redis.ts`: the plan's code used `status: 'unknown'` in the "unexpected response" branch, but `CredResult.status` (`src/lib/types.ts`) only allows `'secured' | 'vulnerable' | 'error' | 'skipped'`. Changed to `status: 'error'` (closest semantic fit — server responded but outcome could not be determined). Verified the plan's Task 8 API route (line 2553+) passes statuses through without special-casing, so any valid union value is safe. All other code is verbatim from the plan.

## Verification

- `npx tsc --noEmit` passes with exit code 0 (after the one fix above).
- Dependencies confirmed present in `package.json`: `ssh2 ^1.16.0`, `@types/ssh2 ^1.15.0`, `basic-ftp ^5.0.0`.

## Commit

- `88a2d2b` — `feat: add credential check modules (SSH, DB, Redis, FTP, HTTP)` (6 files, 344 insertions)

## Notes for later tasks

- Types come from `../types` (`CredResult` at `src/lib/types.ts`) as required.
- The API route (`src/app/api/credential-check/route.ts`) from Task 13 imports these modules with `@/lib/credential-check/*` paths — imports will resolve since files are under `src/lib/credential-check/`.
- `checkMySQL`/`checkPostgres` are intentionally simplified per plan comments (flag exposed ports as vulnerable rather than full driver-based auth).
