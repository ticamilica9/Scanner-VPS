# Task 7: Credential check modules

## Goal
Create 6 files in `src/lib/credential-check/`:
1. `wordlist.ts` — built-in credential wordlist
2. `ssh.ts` — SSH credential testing via ssh2
3. `databases.ts` — MySQL + PostgreSQL auth checks
4. `redis.ts` — Redis no-AUTH check
5. `ftp.ts` — FTP anonymous + dictionary login test
6. `http-basic.ts` — HTTP Basic Auth on common admin paths

## Code Reference

Read the following sections of the plan for the EXACT code to write:
File: `docs/superpowers/plans/2025-08-05-scanner-vps-plan.md`

### wordlist.ts
Search for `## Step 1: Write \`src/lib/credential-check/wordlist.ts\`` — copy the DEFAULT_WORDLIST array and parseWordlist function exactly.

### ssh.ts
Search for `## Step 2: Write \`src/lib/credential-check/ssh.ts\`` — copy the full checkSSH function with ssh2 Client import.

### databases.ts
Search for `## Step 3: Write \`src/lib/credential-check/databases.ts\`` — copy checkMySQL and checkPostgres functions with tcpConnect helper.

### redis.ts
Search for `## Step 4: Write \`src/lib/credential-check/redis.ts\`` — copy the checkRedis function (PING/INFO test).

### ftp.ts
Search for `## Step 5: Write \`src/lib/credential-check/ftp.ts\`` — copy the checkFTP function using basic-ftp.

### http-basic.ts
Search for `## Step 6: Write \`src/lib/credential-check/http-basic.ts\`` — copy the checkHTTPBasic function with ADMIN_PATHS.

## Steps

### 1. Create directory
```powershell
mkdir -p "C:\Users\activ\Projects\Scanner VPS\src\lib\credential-check"
```

### 2. Write all 6 files
Copy the exact code from the plan. Each file imports types from `../types` (CredResult, etc.).

### 3. Verify TypeScript
```powershell
cd "C:\Users\activ\Projects\Scanner VPS"
npx tsc --noEmit
```

### 4. Commit
```bash
cd "/c/Users/activ/Projects/Scanner VPS"
git add src/lib/credential-check/
git commit -m "feat: add credential check modules (SSH, DB, Redis, FTP, HTTP)"
```

## Global Constraints
- All imports use `../types` for type imports
- Each function returns Promise<CredResult>
- CredResult is defined in src/lib/types.ts
